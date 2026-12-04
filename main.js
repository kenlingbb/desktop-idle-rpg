const { app, BrowserWindow, ipcMain, globalShortcut, screen, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { LanRoom, MAX_PLAYERS } = require('./main-net');
const { EncStore } = require('./main-save');
const updater = require('./main-update');

/** 窗口高度不变 */
const WIN_H = 340;
/** 窗口宽度默认 460（正好等于画布宽，右侧侧栏贴屏幕右边；以前 1200 导致左侧 740px 全是透明空白） */
let WIN_W = 460;

/** 可选停靠位置：只有左上 / 左下 / 右下三个角（右上容易和关闭按钮等窗口控件打架，不做） */
const CORNERS = ['bottom-right', 'bottom-left'];

/** 当前布局配置：corner 停靠角（默认右下）/ width 窗口宽 / margin 离屏幕边缘的距离 */
let layout = { corner: 'bottom-right', width: 460, margin: 0 };

/**
 * 配置文件路径：
 * - 开发运行：项目根目录 config.json（方便边调边改）
 * - 打包安装后：app.getPath('userData')，因为安装目录（Program Files / asar）是只读的
 */
function configPath() {
  const base = app.isPackaged ? app.getPath('userData') : __dirname;
  return path.join(base, 'config.json');
}

/** 读 config.dat（渲染进程那份用户配置：AI 开关 / API Key / HUD 位置），读不到就当空对象 */
function readUserConfig() {
  try {
    const r = store().read('config');
    if (r && r.ok && r.data && typeof r.data === 'object') return r.data;
  } catch (err) {
    console.warn('[idle-rpg] config.dat 读取失败，使用默认配置：', err.message);
  }
  return {};
}

/** 把 patch 合并进 config.dat（保留渲染进程写的 AI 开关 / API Key，不整份覆盖） */
function writeUserConfig(patch) {
  try {
    const next = Object.assign({}, readUserConfig(), patch || {});
    store().write('config', next);
    return next;
  } catch (err) {
    console.warn('[idle-rpg] config.dat 写入失败：', err.message);
    return null;
  }
}

function loadConfig() {
  const defaults = { corner: 'bottom-right', width: 460, margin: 0 };
  // HUD 位置以 config.dat 为准（设置面板写的就是它，重启不重置）
  const userCfg = readUserConfig();
  let corner = defaults.corner;
  // 老配置里如果存过已下线的 top-left，按"左侧布局"归一到左下角
  const storedCorner = userCfg.hudCorner === 'top-left' ? 'bottom-left' : userCfg.hudCorner;
  if (HUD_CORNERS.includes(storedCorner)) corner = storedCorner;
  // width / margin 仍兼容项目根的 config.json（这两个是开发期的窗口尺寸调试项）
  try {
    const cfg = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return {
      corner: HUD_CORNERS.includes(cfg.corner) && !HUD_CORNERS.includes(storedCorner) ? cfg.corner : corner,
      width: Number.isFinite(Number(cfg.width)) ? Math.max(460, Math.round(Number(cfg.width))) : defaults.width,
      margin: Number.isFinite(Number(cfg.margin)) ? Math.max(0, Math.round(Number(cfg.margin))) : defaults.margin
    };
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[idle-rpg] config.json 读取失败，使用默认布局：', err.message);
    return { corner, width: defaults.width, margin: defaults.margin };
  }
}

function saveConfig(cfg) {
  try {
    fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2), 'utf8');
  } catch (err) {
    console.warn('[idle-rpg] config.json 写入失败：', err.message);
  }
}

/**
 * 计算窗口位置：按 corner 贴到主显示器对应角落
 * - 横向按整块屏幕（bounds），纵向按可用工作区（workArea，不含任务栏），
 *   这样窗口底边正好压在任务栏上沿，不会用透明区盖住状态栏
 * - 两个角：bottom-right 右下（默认）/ bottom-left 左下
 */

/** hudCorner 合法值（与设置面板下拉框一一对应） */
const HUD_CORNERS = ['bottom-right', 'bottom-left'];
function computeBounds() {
  const display = screen.getPrimaryDisplay();
  const bounds = display.bounds;
  const area = display.workArea; // 去掉任务栏后的可用区域
  const m = layout.margin;
  const right = bounds.x + bounds.width - WIN_W - m;
  const bottom = area.y + area.height - WIN_H - m;

  let x;
  let y;
  switch (layout.corner) {
    case 'top-left':
      x = bounds.x + m;
      y = bounds.y + m;
      break;
    case 'bottom-left':
      x = bounds.x + m;
      y = bottom;
      break;
    default: // bottom-right
      x = right;
      y = bottom;
      break;
  }

  return { x: Math.round(x), y: Math.round(y), displayWidth: bounds.width, displayHeight: bounds.height };
}

/** 应用当前布局：移动窗口 + 通知渲染进程把画布对齐到同一个角 */
function applyLayout() {
  if (!win || win.isDestroyed()) return;
  const { x, y } = computeBounds();
  win.setBounds({ x, y, width: WIN_W, height: WIN_H });
  win.webContents.send('layout-changed', layout.corner);
  console.log(`[idle-rpg] 停靠位置切换为 ${layout.corner}，窗口 ${WIN_W}x${WIN_H} @ (${x}, ${y})`);
}

let win = null;
let interactive = null; // null = 还没设置过（首次 setInteractive 一定要真正生效）

/** 加密存档：save.dat / config.dat 都放在 Electron 的 userData 目录（惰性创建，app ready 之后才取路径） */
let encStore = null;
function store() {
  if (!encStore) encStore = new EncStore(app.getPath('userData'));
  return encStore;
}

function setInteractive(value) {
  if (!win || win.isDestroyed()) return;
  const next = !!value;
  if (next === interactive) return; // 状态没变就不重复发事件
  interactive = next;
  applyMouseMode();
  if (interactive) win.focus();  win.webContents.send('interactive-changed', interactive);
}

/* 穿透模式下鼠标离开窗口收不到 leave 事件，这里直接轮询系统光标位置，
   把"光标在窗口内的局部坐标"发给渲染进程，由它判断是否压在画布上 */
let cursorTimer = null;

// ---------- 热区：渲染进程上报"可点击区域"，仅当光标压在上面时才临时取消穿透 ----------
let hotRects = []; // 屏幕坐标 {x,y,w,h}
let hotzoneHovered = false;

function applyMouseMode() {
  if (!win || win.isDestroyed()) return;
  // 交互模式 or 光标压在热区上 → 不穿透；否则保持穿透
  const ignore = !(interactive === true || hotzoneHovered === true);
  win.setIgnoreMouseEvents(ignore, { forward: true });
}

function startCursorWatch() {
  if (cursorTimer) clearInterval(cursorTimer);
  let lastKey = '';
  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const pt = screen.getCursorScreenPoint();
    const b = win.getBounds();

    // 热区判定每次都算：按钮可能在光标不动时出现/消失
    const hover =
      hotRects.length > 0 &&
      hotRects.some((r) => pt.x >= r.x && pt.x < r.x + r.w && pt.y >= r.y && pt.y < r.y + r.h);
    if (hover !== hotzoneHovered) {
      hotzoneHovered = hover;
      applyMouseMode();
    }

    const x = pt.x - b.x;
    const y = pt.y - b.y;
    const key = `${x},${y}`;
    if (key === lastKey) return;
    lastKey = key;
    const inside = x >= 0 && y >= 0 && x < b.width && y < b.height;
    if (!win.webContents.isDestroyed()) win.webContents.send('cursor-move', { inside, x, y });
  }, 90);
}

function createWindow() {
  const { x, y, displayWidth, displayHeight } = computeBounds();
  console.log(
    `[idle-rpg] 主显示器 ${displayWidth}x${displayHeight}，停靠 ${layout.corner}，窗口 ${WIN_W}x${WIN_H} 定位到 (${x}, ${y})`
  );

  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x,
    y,
    show: false,
    transparent: true,
    frame: false,
    resizable: false,
    thickFrame: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  // 置顶到最高层级，并在所有虚拟桌面 / 全屏应用之上可见
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // 透明窗口在切换"可否点击"时，未设置透明背景可能被 DWM 画一帧黑底
  try { win.setBackgroundColor('#00000000'); } catch (e) {}

  // 调试：把渲染进程的日志/崩溃信息输出到终端，方便排查白屏
  win.webContents.on('console-message', (...args) => {
    const e = args[0];
    if (e && typeof e === 'object' && 'message' in e) {
      console.log(`[renderer:${e.level}] ${e.message} (${e.sourceId}:${e.lineNumber})`);
    } else {
      console.log(`[renderer] ${args[2]} (${args[4]}:${args[3]})`);
    }
  });
  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[idle-rpg] 页面加载失败：', code, desc, url);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('[idle-rpg] 渲染进程退出：', details);
  });
  win.webContents.on('preload-error', (_e, path, err) => {
    console.error('[idle-rpg] preload 出错：', path, err);
  });

  // 版本号来自 package.json（electron-builder 打包时用的也是它），通过查询串交给渲染层显示，
  // 保证界面上看到的版本 = 安装包文件名里的版本，不会两处对不上
  const pageQuery = { version: app.getVersion() };
  if (process.env.RPG_HOVER_DEBUG === '1') pageQuery.hoverdebug = '1';
  win.loadFile(path.join(__dirname, 'index.html'), { query: pageQuery });

  // 页面就绪后开始轮询光标位置（供"悬停显示模式文字"用）
  win.webContents.once('did-finish-load', startCursorWatch);

  // 【重置存档】→ location.reload() 之后，新页面重新 boot 并抽角色/落新档，这时才允许写盘
  win.webContents.on('did-finish-load', () => {
    pendingReset = false;
  });

  // 调试用：设置 RPG_DEBUG_CAPTURE=1 时把窗口画面截图存盘，验证渲染是否正常
  if (process.env.RPG_DEBUG_CAPTURE === '1') {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          const out = path.join(app.getPath('temp'), 'idle-rpg-debug-capture.png');
          fs.writeFileSync(out, img.toPNG());
          console.log('[idle-rpg] 调试截图已保存：', out, img.getSize());
        } catch (err) {
          console.error('[idle-rpg] 调试截图失败：', err);
        }
      }, 4000);
    });
  }

  win.once('ready-to-show', () => {
    win.showInactive(); // 不抢焦点
    setInteractive(false);
  });

  win.on('closed', () => {
    if (cursorTimer) clearInterval(cursorTimer);
    cursorTimer = null;
    win = null;
  });
}

function registerShortcuts() {
  // Ctrl+Alt+Q：退出；Ctrl+Alt+H：喝红瓶；Ctrl+Alt+P：切换停靠角
  // （设置面板已改成从背包底部【设置】按钮进入，不再占用 Ctrl+Alt+D）
  const okQuit = globalShortcut.register('Control+Alt+Q', () => app.quit());
  // Ctrl+Alt+H：手动嗑一瓶血瓶（穿透模式下也能按键生效，不用先开面板）
  const okPotion = globalShortcut.register('Control+Alt+H', () => {
    if (win && !win.isDestroyed()) win.webContents.send('potion-use');
  });
  // 循环切换停靠角：bottom-right → bottom-left → 回到起点（与设置面板下拉框同一份配置）
  const okCorner = globalShortcut.register('Control+Alt+P', () => {
    const idx = CORNERS.indexOf(layout.corner);
    layout.corner = CORNERS[(idx + 1) % CORNERS.length];
    writeUserConfig({ hudCorner: layout.corner });
    applyLayout();
  });
  if (!okPotion) console.warn('[idle-rpg] 快捷键 Control+Alt+H 注册失败（可能被其他程序占用）');
  if (!okQuit) console.warn('[idle-rpg] 快捷键 Control+Alt+Q 注册失败（可能被其他程序占用）');
  if (!okCorner) console.warn('[idle-rpg] 快捷键 Control+Alt+P 注册失败（可能被其他程序占用）');
}

// ---------- 局域网组队（UDP socket 固定在主进程，渲染层只通过 IPC 交互） ----------
const lanRoom = new LanRoom(
  (payload) => {
    if (win && !win.isDestroyed()) win.webContents.send('net-event', payload);
  },
  // 握手时带上本机版本，两端不一致直接拒绝入房
  { version: app.getVersion() }
);

// ---------- IPC：加密存档 ----------
// 读存档：把两类失败分开处理
//   场景 A：GCM tag 校验不过 = 数据被篡改 → 只给【关闭】，备份 save_bad.dat，不进游戏
//   场景 B：IO 异常 / 空文件 / JSON 坏 = 意外损坏 → 【新建存档】【关闭】
let pendingReset = false; // 【重置存档】后到页面重载完成这段窗口里，拒绝任何回写，避免旧进度复活

ipcMain.handle('rpg:load', async () => {
  const st = store();
  // 老明文存档迁移（一次性）：把 idle-rpg-save.json 加密成 save.dat，原文件改名留底
  const mig = st.migrateLegacyJson();
  if (mig.migrated) console.log('[idle-rpg] 已把旧的明文存档迁移为加密 save.dat');
  else if (mig.error) console.warn('[idle-rpg] 旧存档迁移失败：', mig.error);

  const r = st.read('save');
  if (r.ok) return { ok: true, data: r.data };

  // —— 场景 A：判定为篡改。只提供【关闭】，没有任何"新建存档"入口 ——
  if (r.reason === 'tampered') {
    console.error(
      '[idle-rpg] 存档校验失败（判定为篡改）：',
      r.error,
      r.backup ? `（已备份 ${path.basename(r.backup)}）` : ''
    );
    await dialog.showMessageBox(win && !win.isDestroyed() ? win : null, {
      type: 'error',
      title: '存档校验失败',
      message: '存档校验失败，检测到数据被篡改，禁止加载此存档',
      detail:
        (r.backup ? `可疑文件已备份为：${path.basename(r.backup)}\n\n` : '') +
        '如果这不是你自己改的，请检查磁盘或杀毒软件是否改动过存档。\n' +
        '程序将退出，不会进入游戏。',
      buttons: ['关闭'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    });
    app.quit();
    return { ok: false, cancel: true, tampered: true };
  }

  // —— 场景 B：意外损坏，可以重建存档 ——
  console.error('[idle-rpg] 存档文件损坏：', r.error, r.backup ? `（已备份 ${path.basename(r.backup)}）` : '');
  const detail =
    `save.dat 无法正常读取（${r.error}）。\n` +
    (r.backup ? `损坏文件已自动备份为：${path.basename(r.backup)}\n` : '') +
    `\n可以「新建存档」重新开始，或「关闭」退出程序。`;
  const choice = await dialog.showMessageBox(win && !win.isDestroyed() ? win : null, {
    type: 'warning',
    title: '存档文件损坏',
    message: '存档文件损坏，无法正常读取',
    detail,
    buttons: ['新建存档', '关闭'],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  });
  if (choice.response === 0) {
    const moved = st.discardBroken('save');
    if (moved) console.log('[idle-rpg] 损坏存档已归档：', path.basename(moved));
    return { ok: true, data: null, reset: true };
  }
  return { ok: false, cancel: true };
});

ipcMain.handle('rpg:save', (_event, data) => {
  if (pendingReset) return false; // 重置后、页面重载前的在途保存一律丢弃
  try {
    store().write('save', data);
    return true;
  } catch (err) {
    console.error('[idle-rpg] 写入加密存档失败：', err);
    return false;
  }
});

// 用户配置（AI 开关 / API Key）：config.dat 损坏时备份后按空配置继续，不打断游戏
ipcMain.handle('rpg:load-config', () => {
  const r = store().read('config');
  if (r.ok) return { ok: true, data: r.data };
  console.warn('[idle-rpg] config.dat 校验失败，按空配置继续：', r.error, r.backup ? `（已备份 ${path.basename(r.backup)}）` : '');
  return { ok: true, data: null, corrupted: true };
});

ipcMain.handle('rpg:save-config', (_event, cfg) => {
  try {
    store().write('config', cfg || {});

    return true;
  } catch (err) {
    console.error('[idle-rpg] 写入 config.dat 失败：', err);
    return false;
  }
});

// ---------- 角色抽取记录（防刷）：删档后仍沿用本机第一次抽到的角色，隐藏角色不会被重抽 ----------
const rollShadowDir = path.join(app.getPath('appData'), '.didr');
function rollStores() {
  const list = [store()];
  try {
    fs.mkdirSync(rollShadowDir, { recursive: true });
    list.push(new EncStore(rollShadowDir));
  } catch (e) {
    /* 影子目录建不出来就只写主记录 */
  }
  return list;
}
function normalizeRoll(r) {
  if (!r || typeof r !== 'object') return null;
  const id = String(r.activeChar || '');
  if (!id) return null;
  const drawn = Array.isArray(r.drawn) ? r.drawn.filter((x) => typeof x === 'string').slice(0, 64) : [];
  return {
    v: 1,
    firstAt: Number(r.firstAt) || Date.now(),
    activeChar: id,
    drawn: Array.from(new Set(drawn.concat([id])))
  };
}
ipcMain.handle('rpg:load-roll', () => {
  let best = null;
  for (const st of rollStores()) {
    const r = st.read('roll');
    const rec = r && r.ok ? normalizeRoll(r.data) : null;
    if (!rec) continue;
    if (!best) best = rec;
    else {
      // 两份都在：取最早建档时间，角色以较早的那份为准（防止删一份后重抽）
      if (rec.firstAt < best.firstAt) best = { ...best, firstAt: rec.firstAt, activeChar: rec.activeChar };
      best.drawn = Array.from(new Set(best.drawn.concat(rec.drawn)));
    }
  }
  return best;
});
ipcMain.on('rpg:save-roll', (_event, rec) => {
  const clean = normalizeRoll(rec);
  if (!clean) return;
  for (const st of rollStores()) {
    try {
      st.writeSync('roll', clean);
    } catch (e) {
      console.error('[idle-rpg] 写角色抽取记录失败：', e && e.message);
    }
  }
});

// HUD 位置切换：写 config.dat（重启不重置）+ 立刻把窗口挪到新角 + 通知渲染层重排
ipcMain.handle('rpg:set-hud-corner', (_event, corner) => {
  if (!HUD_CORNERS.includes(corner)) return { ok: false, error: '非法的 HUD 位置' };
  layout.corner = corner;
  const saved = writeUserConfig({ hudCorner: corner });
  applyLayout();
  return { ok: !!saved, corner };
});

ipcMain.handle('rpg:get-interactive', () => !!interactive);ipcMain.on('rpg:set-interactive', (_e, value) => setInteractive(!!value));

// 渲染进程上报可点击热区（canvas 内坐标 + canvas 相对窗口的偏移），换算成屏幕矩形
ipcMain.on('rpg:set-hotzone', (_e, payload) => {
  if (!win || win.isDestroyed() || !payload || !Array.isArray(payload.rects)) {
    hotRects = [];
  } else {
    const b = win.getBounds();
    const c = payload.canvas || { left: 0, top: 0 };
    hotRects = payload.rects.map((r) => ({
      // 往外扩 3px：光标压在按钮边缘也能点，避免"看着点上了其实没点上"
      x: Math.round(b.x + (c.left || 0) + r.x) - 3,
      y: Math.round(b.y + (c.top || 0) + r.y) - 3,
      w: Math.round(r.w) + 6,
      h: Math.round(r.h) + 6
    }));
  }
  // 热区变了立刻重算一次，避免要等下一个轮询周期
  if (win && !win.isDestroyed()) {
    const pt = screen.getCursorScreenPoint();
    const hover =
      hotRects.length > 0 &&
      hotRects.some((r) => pt.x >= r.x && pt.x < r.x + r.w && pt.y >= r.y && pt.y < r.y + r.h);
    if (hover !== hotzoneHovered) {
      hotzoneHovered = hover;
      applyMouseMode();
    }
  }
});

// 同步存档：渲染进程关窗前调用，保证退出前一定写盘
ipcMain.on('rpg:save-sync', (event, data) => {
  if (pendingReset) {
    event.returnValue = false; // 重置后旧进度不许复活
    return;
  }
  try {
    store().writeSync('save', data);
    event.returnValue = true;
  } catch (err) {
    console.error('[idle-rpg] 同步存档失败：', err);
    event.returnValue = false;
  }
});

/** 查询当前光标在窗口内的局部坐标（渲染进程初始化时补一次状态） */
function currentCursor() {
  if (!win || win.isDestroyed()) return { inside: false, x: -1, y: -1 };
  const pt = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const x = pt.x - b.x;
  const y = pt.y - b.y;
  return { inside: x >= 0 && y >= 0 && x < b.width && y < b.height, x, y };
}
ipcMain.handle('rpg:get-cursor', () => currentCursor());
ipcMain.handle('rpg:get-layout', () => layout.corner);
// 美术素材位：只报告 assets/ 下真实存在的 PNG，渲染层据此决定加载还是用占位
ipcMain.handle('rpg:asset-scan', (_e, list) => {
  const out = {};
  try {
    const fs = require('fs');
    const dir = path.join(__dirname, 'assets');
    (Array.isArray(list) ? list : []).forEach((it) => {
      const key = it && it.key;
      const file = it && it.file;
      if (!key || !file) return;
      // 只认 assets/ 下的纯文件名，挡住 ../ 之类的越界写法
      if (String(file).includes('/') || String(file).includes('\\') || String(file).includes('..')) return;
      out[key] = fs.existsSync(path.join(dir, String(file)));
    });
  } catch (e) {
    /* 扫描失败就当没有素材，全部走占位 */
  }
  return out;
});
// 本地 Ollama 模型列表：渲染层下拉框用（拉取失败就返回空数组，设置面板显示「未检测到」）
ipcMain.handle('rpg:ollama-models', async () => {
  const base = String(process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(`${base}/api/tags`, { signal: ctrl.signal });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json && json.models) ? json.models : [];
    return list
      .map((m) => String((m && m.name) || '').trim())
      .filter(Boolean)
      .sort();
  } catch (e) {
    return [];
  } finally {
    clearTimeout(to);
  }
});
ipcMain.on('rpg:toggle-interactive', () => setInteractive(!interactive));
ipcMain.on('rpg:quit', () => app.quit());

// ---------- 局域网组队 IPC ----------
ipcMain.handle('rpg:net-snapshot', () => lanRoom.snapshot());
ipcMain.handle('rpg:net-create', (_e, opts) => lanRoom.createRoom(opts || {}));
ipcMain.handle('rpg:net-scan', () => lanRoom.scan());
ipcMain.handle('rpg:net-join', (_e, opts) => lanRoom.join(opts || {}));
ipcMain.handle('rpg:net-leave', () => lanRoom.leave());
ipcMain.handle('rpg:net-kick', (_e, id) => lanRoom.kick(String(id || '')));
ipcMain.handle('rpg:net-disband', () => lanRoom.disband());
ipcMain.handle('rpg:net-start', (_e, payload) => lanRoom.startStage(payload || {}));
ipcMain.on('rpg:net-update', (_e, patch) => lanRoom.updateSelf(patch || {}));
ipcMain.handle('rpg:net-max-players', () => MAX_PLAYERS);
ipcMain.on('rpg:save-and-quit', (_e, data) => {
  if (pendingReset) {
    app.quit(); // 重置后立刻退出：别把旧进度写回去
    return;
  }
  try {
    store().writeSync('save', data);
  } catch (err) {
    console.error('[idle-rpg] 退出前存档失败：', err);
  }
  app.quit();
});

// ---------- 更新检查（B 方案：检查 + 一键下载 + 玩家确认安装） ----------
// 只负责"发现新版 + 下载好安装包"，安装永远由玩家点按钮触发，不做静默更新。
const UPDATE_FIRST_DELAY_MS = 8000; // 启动后 8 秒查一次（避开启动高峰）
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000; // 之后每 6 小时一次
let updateTimer = null;
let lastUpdateResult = null; // 最近一次检查结果（设置面板要显示）
let pendingInstaller = null; // 已下载并通过校验的安装包路径
let downloading = false;

/** 更新信息地址：RPG_UPDATE_URL 用于本地联调，打包后走仓库里的 update.json */
function updateUrl() {
  return process.env.RPG_UPDATE_URL || updater.DEFAULT_UPDATE_URL;
}

/** 免安装版（electron-builder portable）会注入这个环境变量，它没法替换自身 */
function isPortableBuild() {
  return !!process.env.PORTABLE_EXECUTABLE_FILE || !!process.env.PORTABLE_EXECUTABLE_DIR;
}

function sendUpdate(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/**
 * 检查更新
 * @param {{manual?:boolean}} opts manual=true 时：忽略"已忽略版本"、并且无论有没有新版都回报结果
 */
async function checkUpdateNow(opts = {}) {
  const manual = !!opts.manual;
  const res = await updater.checkUpdate({ currentVersion: app.getVersion(), url: updateUrl() });
  const portable = isPortableBuild();
  lastUpdateResult = {
    ok: res.ok,
    current: res.current || app.getVersion(),
    update: res.update || null,
    forced: !!res.forced,
    error: res.error || '',
    portable,
    at: Date.now(),
    manual
  };

  if (!res.ok) {
    // 网络不通：静默，只有玩家手动点的时候才回一句"检查失败"
    if (manual) sendUpdate('update-check-result', lastUpdateResult);
    return lastUpdateResult;
  }

  if (!res.update) {
    if (manual) sendUpdate('update-check-result', lastUpdateResult);
    return lastUpdateResult;
  }

  // 「忽略此版本」：自动检查时不再打扰，手动检查仍会显示
  const skipped = String(readUserConfig().skipUpdateVersion || '');
  if (!manual && skipped && skipped === res.update.version) return lastUpdateResult;

  sendUpdate('update-available', {
    update: res.update,
    current: res.current,
    forced: !!res.forced,
    portable
  });
  return lastUpdateResult;
}

function startUpdateTimer() {
  if (updateTimer) return;
  // 开发时不自动查（除非显式指了测试地址），免得每次 npm start 都去打 GitHub
  if (!app.isPackaged && !process.env.RPG_UPDATE_URL) return;
  setTimeout(() => {
    checkUpdateNow().catch(() => {});
  }, UPDATE_FIRST_DELAY_MS);
  updateTimer = setInterval(() => {
    checkUpdateNow().catch(() => {});
  }, UPDATE_INTERVAL_MS);
  updateTimer.unref && updateTimer.unref();
}

ipcMain.handle('rpg:check-update', () => checkUpdateNow({ manual: true }));

// 渲染层启动时补拉一次：自动检查可能比 HUD 就绪更早，事件会丢，这里给它兜底
ipcMain.handle('rpg:get-update-state', () => {
  if (!lastUpdateResult) return null;
  return lastUpdateResult;
});

ipcMain.handle('rpg:download-update', async (_e, info) => {
  if (downloading) return { ok: false, error: '正在下载中' };
  const target = info && typeof info === 'object' ? info : lastUpdateResult && lastUpdateResult.update;
  if (!target || !target.url) return { ok: false, error: '没有可下载的新版本' };
  if (isPortableBuild()) return { ok: false, error: 'portable', message: '免安装版请手动下载覆盖' };

  downloading = true;
  const destPath = updater.defaultDestPath(target.version);
  try {
    const r = await updater.downloadUpdate({
      // 主源（OSS）失败自动换 update.json 里配的备用源（GitHub）
      urls: [target.url].concat(Array.isArray(target.backupUrls) ? target.backupUrls : []),
      destPath,
      sha256: target.sha256,
      size: target.size,
      onProgress: (p) => sendUpdate('update-progress', Object.assign({ phase: 'downloading' }, p))
    });
    if (!r.ok) {
      sendUpdate('update-progress', { phase: 'error', error: r.error || '下载失败' });
      return { ok: false, error: r.error || '下载失败' };
    }
    pendingInstaller = r.path;
    sendUpdate('update-progress', { phase: 'done', percent: 100, path: r.path });
    return { ok: true, path: r.path };
  } finally {
    downloading = false;
  }
});

/** 玩家点「立即安装」：先存档（渲染层会先调 saveSync）再拉起安装包退出 */
ipcMain.handle('rpg:install-update', () => {
  if (!pendingInstaller) return { ok: false, error: '安装包还没下载好' };
  const r = updater.runInstaller(pendingInstaller);
  if (!r.ok) return r;
  // 给渲染层 300ms 把确认提示刷出来，再退出让安装器接管
  setTimeout(() => app.quit(), 300);
  return { ok: true };
});

ipcMain.on('rpg:open-update-page', (_e, url) => {
  const target = /^https?:\/\//i.test(String(url || '')) ? String(url) : 'https://github.com/kenlingbb/desktop-idle-rpg/releases';
  shell.openExternal(target).catch(() => {});
});

// ---------- App 生命周期 ----------
// RPG_ALLOW_MULTI=1 时跳过单实例锁，方便在同一个桌面开两个实例做组队联调
const allowMulti = process.env.RPG_ALLOW_MULTI === '1';
if (!allowMulti && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      win.showInactive();
      setInteractive(false);
    }
  });

  app.whenReady().then(() => {
    layout = loadConfig();
    WIN_W = layout.width;
    createWindow();
    registerShortcuts();
    startUpdateTimer();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}




