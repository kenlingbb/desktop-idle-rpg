/* 渲染进程入口：读取存档 → 计算离线收益 → 启动 Phaser → 定时/退出存档 */
(function () {
  const RPG = (window.RPG = window.RPG || {});

  // 版本号：主进程用 app.getVersion()（= package.json 的 version）从查询串传进来。
  // 别再在别处硬编码版本，界面上显示的就是这个值。
  try {
    RPG.version = new URLSearchParams(location.search).get('version') || 'dev';
  } catch (e) {
    RPG.version = 'dev';
  }

  // 浏览器直接打开时（无 Electron）退化为 localStorage 存档，方便调试
  const fallback = {
    load: async () => {
      try {
        const raw = localStorage.getItem('idle-rpg-save');
        return { ok: true, data: raw ? JSON.parse(raw) : null };
      } catch (e) {
        return { ok: true, data: null };
      }
    },
    save: async (data) => {
      try {
        localStorage.setItem('idle-rpg-save', JSON.stringify(data));
      } catch (e) {
        /* ignore */
      }
      return true;
    },
    loadConfig: async () => {
      try {
        const raw = localStorage.getItem('idle-rpg-config');
        return { ok: true, data: raw ? JSON.parse(raw) : null };
      } catch (e) {
        return { ok: true, data: null };
      }
    },
    saveConfig: async (cfg) => {
      try {
        localStorage.setItem('idle-rpg-config', JSON.stringify(cfg || {}));
      } catch (e) {
        /* ignore */
      }
      return true;
    },
    saveAndQuit: null,
    // 浏览器调试态没有"重置存档"的主进程确认弹窗，直接拒绝
    quit: () => {},
    getInteractive: async () => false,
    onInteractive: () => () => {}
  };

  const api = window.rpgAPI || fallback;
  RPG.api = api;

  // 画布可见底部：窗口贴在屏幕某个角上，画布底通常就是屏幕底，
  // 但底部会被任务栏压住。窗口 top 相对屏幕是 window.screenY，
  // 所以任务栏顶相对画布 = 工作区高度 - 窗口 top。
  // HUD 面板底部、勇者/小怪脚底都用这个值对齐，保证严丝合缝贴在任务栏上沿。
  RPG.screenBottom = function (canvasH) {
    try {
      const sh = window.screen && window.screen.availHeight;
      const sy = Math.round(window.screenY || 0);
      if (sh) return Math.min(canvasH, Math.round(sh - sy));
    } catch (e) {
      /* ignore */
    }
    return canvasH - 40;
  };

  // 只保存"纯数据"，不保存 Phaser 对象
  RPG.snapshot = () => {
    const s = RPG.state;
    return {
      level: s.level,
      xp: s.xp,
      gold: s.gold,
      kills: s.kills,
      hp: s.hp,
      startedAt: s.startedAt,
      lastSave: s.lastSave,
      lastQuitTime: s.lastQuitTime || 0,
      playerName: s.playerName || '无名侠客',
      characterId: String(s.characterId || ''),
      sp: Math.max(0, Math.floor(Number(s.sp) || 0)),
      inventory: Array.isArray(s.inventory)
        ? s.inventory.map((it) => ({
            type: it.type,
            setId: it.setId,
            count: it.count,
            baseAtk: it.baseAtk,
            baseHp: it.baseHp,
            baseSp: it.baseSp,
            lv: Math.max(0, Math.floor(Number(it.lv) || 0))
          }))
        : [],
      equippedSet: String(s.equippedSet || ''),
      equippedSetBase: s.equippedSetBase
        ? {
            atk: Math.max(0, Math.floor(Number(s.equippedSetBase.atk) || 0)),
            hp: Math.max(0, Math.floor(Number(s.equippedSetBase.hp) || 0)),
            sp: Math.max(0, Math.floor(Number(s.equippedSetBase.sp) || 0)),
            lv: Math.max(0, Math.floor(Number(s.equippedSetBase.lv) || 0))
          }
        : null,
      currentStage: Math.max(1, Math.floor(Number(s.currentStage)) || 1),
      stageKillProgress: Math.max(0, Math.floor(Number(s.stageKillProgress)) || 0),
      stageAffix: String(s.stageAffix || '无'),
      // BOSS 词条（数组，0~2 条）：进关时滚定，和关卡进度一起存，退出重进 BOSS 不会换词条
      bossAffixes: Array.isArray(s.bossAffixes) ? s.bossAffixes.map((w) => String(w || '').trim()).filter(Boolean).slice(0, 2) : [],
      // API Key 只进加密的 config.dat（见 RPG.saveConfig）；存档里这个字段保留只为读老档兜底，
      // 落盘时一律写空，避免 Key 在 save.dat 里再存一份、清 Key 时清不干净
      aiApiKey: '',
      aiModelEndpoint: String(s.aiModelEndpoint || ''),
      aiModelName: String(s.aiModelName || '')
    };
  };

  RPG.saveNow = () => {
    if (!RPG.state) return Promise.resolve(false);
    RPG.state.lastSave = Date.now();
    // 每次落盘都刷新"最后不在运行的时间点"，下次启动据此结算离线
    RPG.state.lastQuitTime = Date.now();
    try {
      return Promise.resolve(api.save(RPG.snapshot()));
    } catch (e) {
      return Promise.resolve(false);
    }
  };

  /** 用户配置落盘：AI 开关 + API Key + HUD 位置 + 自动喝药 单独进 config.dat（不跟游戏进度混在一起） */
  RPG.saveConfig = () => {
    const ai = (RPG.CONFIG && RPG.CONFIG.ai) || {};
    const payload = {
      enableAi: !!ai.enableAi,
      apiKey: String(ai.apiKey || ''),
      hudCorner: String(RPG.hudCorner || 'bottom-right'),
      skipUpdateVersion: String(RPG.skipUpdateVersion || '')
    };
    try {
      return Promise.resolve(api.saveConfig ? api.saveConfig(payload) : false);
    } catch (e) {
      return Promise.resolve(false);
    }
  };

  /**
   * 切换 HUD 位置：右下角 / 左下角 / 左上角
   * 主进程负责写 config.dat + 把窗口挪到新角；渲染层重载页面让 HUD/战斗区按新布局重排
   * （重排是全场景重建，重载最稳；存档会先同步落一次，不会丢进度）
   */
  RPG.setHudCorner = async (corner) => {
    const allowed = ['bottom-right', 'bottom-left'];
    const next = allowed.includes(corner) ? corner : 'bottom-right';
    if (next === RPG.hudCorner) return true;
    RPG.hudCorner = next;
    try {
      if (api.setHudCorner) {
        const r = await Promise.resolve(api.setHudCorner(next));
        if (r && r.ok === false) console.warn('[idle-rpg] HUD 位置保存失败：', r.error);
      }
      // 先把进度落盘，再重载（重载期间不会重复结算离线收益）
      await RPG.saveNow();
    } catch (e) {
      console.warn('[idle-rpg] 切换 HUD 位置失败：', e);
    }
    location.reload();
    return true;
  };

  const config = {
    // 透明窗口里用 WebGL 时，窗口从"穿透"切到"可点击"（或重新合成）会有一帧黑底，
    // 换 Canvas 渲染器后透明通道由 2D 上下文直出，不会有这个闪黑问题；画布只有 460×340，性能足够
    type: Phaser.CANVAS,
    parent: 'game',
    width: 460,
    height: 340,
    transparent: true,
    backgroundColor: 'rgba(0,0,0,0)',
    disableContextMenu: true,
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: 460,
      height: 340
    },
    scene: [RPG.BattleScene, RPG.HudScene]
  };

  function bindDragBar() {
    const bar = document.getElementById('dragbar');
    if (!bar) return;
    const setBar = (v) => {
      bar.classList.toggle('on', !!v);
    };
    try {
      if (api.onInteractive) api.onInteractive(setBar);
      if (api.getInteractive) {
        Promise.resolve(api.getInteractive()).then(setBar).catch(() => {});
      }
    } catch (e) {
      /* ignore */
    }
  }

  function applyCorner(corner) {
    const game = document.getElementById('game');
    if (!game) return;
    const allowed = ['bottom-right', 'bottom-left'];
    const pos = allowed.includes(corner) ? corner : 'bottom-right';
    game.className = 'pos-' + pos;
    // 停靠角被外部改了（Ctrl+Alt+P 之类的快捷键）：HUD 面板与战斗区要一起重排，重载最稳
    if (RPG.game && RPG.hudCorner && pos !== RPG.hudCorner) {
      RPG.hudCorner = pos;
      try {
        if (RPG.saveNow) RPG.saveNow();
      } catch (e) {
        /* ignore */
      }
      location.reload();
    }
  }

  async function bindLayout() {
    try {
      if (api.getLayout) {
        const corner = await Promise.resolve(api.getLayout());
        applyCorner(corner);
      }
      if (api.onLayout) api.onLayout(applyCorner);
    } catch (e) {
      applyCorner('bottom-right');
    }
  }

  async function boot() {
    // 临时调试开关：URL 带 ?hoverdebug=1 时打印悬停判定
    if (location.search.includes('hoverdebug')) window.RPG_DEBUG_HOVER = true;
    let raw = null;
    try {
      const loaded = await Promise.resolve(api.load());
      // 主进程返回 { ok, data }；ok=false 表示存档被判定为篡改，或玩家在"存档损坏"弹窗里点了【关闭】
      if (loaded && loaded.ok === false) {
        console.warn('[idle-rpg] 存档不可用（篡改/关闭），退出程序');
        if (api.quit) api.quit();
        return;
      }
      raw = loaded && Object.prototype.hasOwnProperty.call(loaded, 'data') ? loaded.data : loaded;
    } catch (e) {
      console.warn('[idle-rpg] 读取存档失败，使用新档', e);
    }

    // 先对齐画布停靠角，再建游戏，避免首帧闪一下错位
    await bindLayout();

    // 角色抽取记录（防刷）：本机第一次抽到的角色写死；删掉 save.dat 建新档时也沿用它，
    // 隐藏角色（隐龙）不会因为删档被反复重抽。记录加密存在 roll.dat，另有一份影子副本。
    let rollRec = null;
    try {
      rollRec = api.loadRoll ? await Promise.resolve(api.loadRoll()) : null;
    } catch (e) {
      console.warn('[idle-rpg] 读取角色抽取记录失败：', e);
    }
    const forcedChar = raw && raw.characterId ? '' : (rollRec && rollRec.activeChar) || '';
    if (forcedChar) console.log(`[idle-rpg] 存档缺失，按本机抽取记录锁定角色：${forcedChar}`);

    const state = RPG.State.sanitize(raw, { forcedCharacter: forcedChar });
    RPG.offline = RPG.State.applyOffline(state, Date.now());
    RPG.state = state;

    if (api.saveRoll) {
      const drawn = Array.isArray(rollRec && rollRec.drawn) ? rollRec.drawn.slice() : [];
      if (!drawn.includes(state.characterId)) drawn.push(state.characterId);
      api.saveRoll({
        v: 1,
        firstAt: (rollRec && rollRec.firstAt) || Date.now(),
        activeChar: state.characterId,
        drawn
      });
    }

    // 用户配置（config.dat）：AI 开关 + API Key 回灌到 CONFIG，保证设置面板和 AI 定时器读同一份
    const aiCfg = RPG.CONFIG.ai;
    let userCfg = null;
    try {
      const r = api.loadConfig ? await Promise.resolve(api.loadConfig()) : null;
      if (r && r.ok) userCfg = r.data;
    } catch (e) {
      /* 读不到配置就当默认 */
    }
    if (userCfg && typeof userCfg === 'object') {
      if (typeof userCfg.enableAi === 'boolean') aiCfg.enableAi = userCfg.enableAi;
      if (typeof userCfg.apiKey === 'string') aiCfg.apiKey = userCfg.apiKey;
      if (['bottom-right', 'bottom-left', 'top-left'].includes(userCfg.hudCorner)) {
        // 已下线的左上角按左侧布局归一到左下角
        RPG.hudCorner = userCfg.hudCorner === 'top-left' ? 'bottom-left' : userCfg.hudCorner;
      }
      // 「忽略此版本」的版本号：主进程自动检查时据此不再亮红点
      if (typeof userCfg.skipUpdateVersion === 'string') {
        RPG.skipUpdateVersion = userCfg.skipUpdateVersion;
      }
    }
    RPG.hudCorner = RPG.hudCorner || 'bottom-right';
    // 老存档里若还留着 aiApiKey，兼容回灌一次（满足"老档能继续用"）
    if (!String(aiCfg.apiKey || '') && state.aiApiKey) aiCfg.apiKey = state.aiApiKey;
    state.aiApiKey = String(aiCfg.apiKey || '');
    if (state.aiModelEndpoint) aiCfg.modelEndpoint = state.aiModelEndpoint;
    if (state.aiModelName) aiCfg.modelName = state.aiModelName;
    if (RPG.offline) {
      const o = RPG.offline;
      console.log(
        `[idle-rpg] 离线结算：离线 ${o.elapsed}s（结算 ${o.capped}s${o.cappedOut ? '，已封顶' : ''}）` +
          ` ×${o.rate} → +${o.gold} 金币 / +${o.xp} 经验 / 击杀 ${o.kills}${o.ups ? ` / 升 ${o.ups} 级` : ''}`
      );
    }

    // 美术素材位探测：assets/ 下有哪些 PNG（缺的全部走纯色占位，不影响任何逻辑）
    if (RPG.Assets) {
      try {
        await RPG.Assets.probe();
      } catch (e) {
        /* 探测失败 = 全占位 */
      }
    }

    RPG.game = new Phaser.Game(config);
    bindDragBar();

    // 首次启动 / 新档 / config.dat 还没生成：立刻落一次盘，保证两个 dat 都存在
    if (RPG.saveNow) RPG.saveNow();
    if (RPG.saveConfig) RPG.saveConfig();

    // AI 策略代理：本机逻辑固定，高层战术按动态频率调用（未填 Key 时保持关闭）
    if (RPG.AI) RPG.AI.init();

    // 自动喝药：独立于 AI 开关，背包里有红/蓝就按阈值自己喝
    if (RPG.AutoPotion) RPG.AutoPotion.start();

    // 局域网组队：订阅主进程的 net-event，维护房间状态
    if (RPG.Party) RPG.Party.init();

    // 关窗前补存一次（顺便写入关闭时间戳；同步写保证退出前一定落盘）
    window.addEventListener('beforeunload', () => {
      if (RPG.state) {
        const now = Date.now();
        RPG.state.lastSave = now;
        RPG.state.lastQuitTime = now;
        try {
          if (api.saveSync) api.saveSync(RPG.snapshot());
          else api.save(RPG.snapshot());
        } catch (e) {
          /* ignore */
        }
      }
    });
  }

  window.addEventListener('DOMContentLoaded', boot);
})();

