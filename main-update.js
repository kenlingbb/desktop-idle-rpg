'use strict';

/**
 * 更新检查模块（B 方案：半自动更新）
 *
 * 职责边界：
 *   1. 读远端 update.json，和本地版本比一比，只负责"告诉渲染层有没有新版"
 *   2. 玩家点「立即更新」时把安装包下到临时目录，边下边回报进度，下完校验 sha256
 *   3. 校验通过后拉起安装包，由调用方负责先存档再退出
 *
 * 明确不做：静默安装、增量更新、自动回滚。所有网络失败一律静默（不弹错误框），
 * 挂机小游戏的更新检查绝不该打断玩家。
 */

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

/** 默认更新信息地址（仓库根目录的 update.json，仓库已公开，可匿名读） */
const DEFAULT_UPDATE_URL =
  'https://raw.githubusercontent.com/kenlingbb/desktop-idle-rpg/master/update.json';

/**
 * 主源 + 兜底源：raw.githubusercontent 在国内时通时不通，失败就换 jsDelivr。
 * jsDelivr 读的是同一个仓库文件（@master），加时间戳查询串避免拿到旧缓存。
 * 两条线路走的是不同 CDN，被墙的节奏不同步，能互相救场。
 */
function fallbackMetaUrl() {
  return `https://cdn.jsdelivr.net/gh/kenlingbb/desktop-idle-rpg@master/update.json?t=${Date.now()}`;
}
/**
 * 第三层：自家的阿里云 OSS（公共读 + 默认域名），国内访问最稳。
 * 放在最后一位，避免 OSS 忘记同步时把玩家挡在旧版本上（前面两条都失败才用它）。
 * 加时间戳查询串绕过对象缓存。
 */
const OSS_UPDATE_URL = 'https://didr-update.oss-cn-beijing.aliyuncs.com/update.json';

function ossMetaUrl() {
  return `${OSS_UPDATE_URL}?t=${Date.now()}`;
}
function defaultMetaUrls() {
  return [DEFAULT_UPDATE_URL, fallbackMetaUrl(), ossMetaUrl()];
}

/** 拉 update.json 的超时：8 秒拿不到就当没网 */
const META_TIMEOUT_MS = 8000;
/** 下载安装包的连接空闲超时：60 秒没有任何数据才算断 */
const DOWNLOAD_TIMEOUT_MS = 60000;
/** update.json 体积上限（正常几 KB，超过 256KB 说明下错了东西） */
const META_MAX_BYTES = 256 * 1024;
/** 最多跟随几次 301/302（GitHub 下载会跳好几次） */
const MAX_REDIRECTS = 5;

// ---------- 版本号 ----------

/**
 * 解析版本号：'1.0.10' / 'v1.2.3' / '1.2.3-beta.1' 都能认
 * 返回 [major, minor, patch]，认不出来返回 null
 */
function parseVersion(input) {
  if (typeof input !== 'string') return null;
  const m = input.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/i);
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3])];
  return nums.every((n) => Number.isInteger(n) && n >= 0) ? nums : null;
}

/**
 * 比较版本：a > b 返回 1，相等 0，a < b 返回 -1
 * 任何一边解析失败都抛错，交给调用方当作"不可比"，绝不默认成"有更新"
 */
function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) throw new Error(`版本号无法比较：${a} / ${b}`);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

// ---------- 网络 ----------

/** 带超时和重定向的 GET，resolve(Buffer)，reject(Error) */
function httpGetBuffer(url, timeoutMs, maxBytes, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, buf) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(buf);
    };

    let req;
    try {
      const u = new URL(url);
      const mod = u.protocol === 'http:' ? http : https;
      req = mod.get(
        url,
        {
          headers: {
            // GitHub raw 拒绝空 UA，带上项目名便于日后排查
            'User-Agent': 'desktop-idle-rpg-updater',
            Accept: 'application/json, application/octet-stream, */*'
          }
        },
        (res) => {
          const code = res.statusCode || 0;
          if (code >= 300 && code < 400 && res.headers.location) {
            res.resume();
            if (redirectsLeft <= 0) return done(new Error('重定向次数过多'));
            const next = new URL(res.headers.location, url).toString();
            return httpGetBuffer(next, timeoutMs, maxBytes, redirectsLeft - 1).then(
              (b) => done(null, b),
              (e) => done(e)
            );
          }
          if (code !== 200) {
            res.resume();
            return done(new Error(`HTTP ${code}`));
          }
          const chunks = [];
          let total = 0;
          res.on('data', (c) => {
            total += c.length;
            if (total > maxBytes) {
              req.destroy(new Error('响应体积超出上限'));
              return;
            }
            chunks.push(c);
          });
          res.on('end', () => done(null, Buffer.concat(chunks)));
          res.on('error', (e) => done(e));
        }
      );
    } catch (err) {
      return done(err);
    }

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('请求超时'));
    });
    req.on('error', (err) => done(err));
  });
}

/**
 * 读 update.json：url 可以是单个地址，也可以是按优先级排好的数组。
 * 前一个失败（超时 / 被墙 / 内容坏）就换下一个，全部失败才返回 {ok:false}。
 * 任何异常都不抛，挂机游戏不能被更新检查打断。
 */
async function fetchUpdateMeta(url) {
  const list = (Array.isArray(url) ? url : [url || DEFAULT_UPDATE_URL]).filter(Boolean);
  const tried = [];
  for (const one of list) {
    try {
      const buf = await httpGetBuffer(one, META_TIMEOUT_MS, META_MAX_BYTES);
      const raw = JSON.parse(buf.toString('utf8'));
      const meta = normalizeMeta(raw);
      if (meta.ok) {
        if (tried.length) meta.source = one;
        return meta;
      }
      tried.push(`${one} → ${meta.error}`);
    } catch (err) {
      tried.push(`${one} → ${err.message || String(err)}`);
    }
  }
  return { ok: false, error: tried.join(' | ') || '没有可用的更新地址' };
}

/** 校验 update.json 字段，缺关键字段一律判为无效（防止半截配置把玩家带沟里） */
function normalizeMeta(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'update.json 不是对象' };
  const version = String(raw.version || '').trim();
  if (!parseVersion(version)) return { ok: false, error: 'update.json 版本号无效' };

  const url = String(raw.url || '').trim();
  if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'update.json 下载地址无效' };

  // 备用下载源：可以是数组，也可以是单个字符串；只留合法 http(s) 地址
  const backupUrls = (Array.isArray(raw.urlBackup) ? raw.urlBackup : raw.urlBackup ? [raw.urlBackup] : [])
    .map((x) => String(x || '').trim())
    .filter((x) => /^https?:\/\//i.test(x) && x !== url)
    .slice(0, 4);

  const sha256 = String(raw.sha256 || '').trim().toLowerCase();
  const info = {
    version,
    url,
    backupUrls,
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 2000) : '',
    size: Number.isFinite(Number(raw.size)) && Number(raw.size) > 0 ? Number(raw.size) : 0,
    sha256: /^[a-f0-9]{64}$/.test(sha256) ? sha256 : '',
    // minVersion 预留给"低于此版本必须更新"的极端情况，本期不发强制更新
    minVersion: parseVersion(String(raw.minVersion || '')) ? String(raw.minVersion).trim() : '',
    pubDate: typeof raw.pubDate === 'string' ? raw.pubDate.trim() : '',
    // 免安装版只能给个下载页，指向仓库 Releases
    page: /^https?:\/\//i.test(String(raw.page || '')) ? String(raw.page).trim() : ''
  };
  return { ok: true, info };
}

/**
 * 检查更新
 * @returns {Promise<{ok:boolean, update?:object|null, current:string, error?:string, forced?:boolean}>}
 */
/**
 * 三个源并行去问，最多等 waitMs 毫秒；谁先回来先用，最后取版本号最高的那个。
 * 这样既能享受 OSS 的百毫秒级响应，又不会被某个源的旧缓存挡住新版本。
 */
async function fetchBestMeta(urls, waitMs = 1800) {
  const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
  const got = [];
  let pending = list.length;
  for (const one of list) {
    fetchUpdateMeta([one])
      .then((r) => {
        if (r && r.ok) got.push({ ...r, source: one });
      })
      .catch(() => {})
      .finally(() => {
        pending -= 1;
      });
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline && pending > 0 && !got.length) await sleep(50);
  // 已经拿到至少一个，再给其它源一点时间补齐（多等 600ms 或无人在跑就返回）
  if (got.length) {
    const grace = Date.now() + 600;
    while (Date.now() < grace && pending > 0) await sleep(50);
  } else {
    // 一个都没回来：最多再等 8 秒（与单源超时一致）
    const hard = Date.now() + 8000;
    while (Date.now() < hard && pending > 0) await sleep(100);
  }

  if (!got.length) return { ok: false, error: '所有更新源都失败' };
  got.sort((a, b) => {
    try {
      return compareVersions(b.info.version, a.info.version);
    } catch (e) {
      return 0;
    }
  });
  return got[0];
}

async function checkUpdate({ currentVersion, url } = {}) {
  const current = String(currentVersion || '').trim();
  const meta = url ? await fetchUpdateMeta(url) : await fetchBestMeta(defaultMetaUrls());
  if (!meta.ok) return { ok: false, current, error: meta.error };

  const latest = meta.info.version;
  let cmp;
  try {
    cmp = compareVersions(latest, current);
  } catch (err) {
    return { ok: false, current, error: err.message };
  }
  if (cmp <= 0) return { ok: true, current, update: null };

  const forced = !!meta.info.minVersion && (() => {
    try { return compareVersions(current, meta.info.minVersion) < 0; } catch (e) { return false; }
  })();

  return { ok: true, current, update: meta.info, forced };
}

// ---------- 下载 ----------

/** 把字节数说成人话：136.6 MB */
function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * 下载安装包：url 可以是单个地址或地址数组，前一个失败自动换下一个。
 * 失败时要清掉半截文件，所以每个源各自走一次单源下载。
 */
async function downloadUpdate(opts = {}) {
  const list = [].concat(opts.urls || opts.url || []).filter((x) => typeof x === 'string' && x);
  if (!list.length) return { ok: false, error: '缺少下载参数' };
  const tried = [];
  for (const one of list) {
    const r = await downloadOne({ ...opts, url: one });
    if (r.ok) return r;
    tried.push(`${one} → ${r.error}`);
  }
  return { ok: false, error: tried.join(' | ') || '下载失败' };
}

/**
 * 下载安装包到 destPath，边写边算 sha256，边回报进度
 * @param {(p:{received:number,total:number,percent:number}) => void} onProgress 进度回调（已做节流）
 * @returns {Promise<{ok:boolean, path?:string, sha256?:string, error?:string}>}
 */
function downloadOne({ url, destPath, sha256, size, onProgress, timeoutMs } = {}) {
  return new Promise((resolve) => {
    if (!url || !destPath) return resolve({ ok: false, error: '缺少下载参数' });

    let settled = false;
    const finish = (r) => {
      if (settled) return;
      settled = true;
      resolve(r);
    };

    let received = 0;
    let total = Number(size) > 0 ? Number(size) : 0;
    let lastTick = 0;
    const hash = crypto.createHash('sha256');

    const fail = (err) => {
      try { out && out.destroy(); } catch (e) { /* ignore */ }
      try { fs.existsSync(destPath) && fs.unlinkSync(destPath); } catch (e) { /* ignore */ }
      finish({ ok: false, error: err.message || String(err) });
    };

    let out = null;
    const openOnce = () => {
      out = fs.createWriteStream(destPath);
      out.on('error', fail);
    };

    const follow = (target, left) => {
      let req;
      try {
        const u = new URL(target);
        const mod = u.protocol === 'http:' ? http : https;
        req = mod.get(target, {
          headers: { 'User-Agent': 'desktop-idle-rpg-updater', Accept: 'application/octet-stream' }
        });
      } catch (err) {
        return fail(err);
      }

      req.setTimeout(timeoutMs || DOWNLOAD_TIMEOUT_MS, () => req.destroy(new Error('下载超时')));

      req.on('response', (res) => {
        const code = res.statusCode || 0;
        if (code >= 300 && code < 400 && res.headers.location) {
          res.resume();
          if (left <= 0) return fail(new Error('重定向次数过多'));
          return follow(new URL(res.headers.location, target).toString(), left - 1);
        }
        if (code !== 200) {
          res.resume();
          return fail(new Error(`下载失败：HTTP ${code}`));
        }

        const len = Number(res.headers['content-length']);
        if (!total && Number.isFinite(len) && len > 0) total = len;
        if (!out) openOnce();

        res.on('data', (chunk) => {
          received += chunk.length;
          hash.update(chunk);
          if (!out.write(chunk)) res.pause();
          const now = Date.now();
          // 200ms 节流，避免 IPC 被进度包刷屏
          if (onProgress && now - lastTick > 200) {
            lastTick = now;
            const percent = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0;
            try {
              onProgress({ received, total, percent });
            } catch (e) { /* 回调异常不影响下载 */ }
          }
        });
        out.on('drain', () => res.resume());

        res.on('end', () => {
          out.end(() => {
            const digest = hash.digest('hex');
            if (sha256 && digest !== String(sha256).toLowerCase()) {
              try { fs.unlinkSync(destPath); } catch (e) { /* ignore */ }
              return finish({ ok: false, error: '安装包校验失败，可能下载不完整' });
            }
            if (onProgress) {
              try { onProgress({ received, total: total || received, percent: 100 }); } catch (e) { /* ignore */ }
            }
            finish({ ok: true, path: destPath, sha256: digest });
          });
        });
        res.on('error', fail);
      });

      req.on('error', fail);
    };

    follow(url, MAX_REDIRECTS);
  });
}

/** 临时目录下的固定文件名（每次覆盖，避免堆积几十个 136MB 的包） */
function defaultDestPath(version) {
  const name = `DesktopIdleRPG-Setup-${version || 'latest'}.exe`;
  return path.join(require('node:os').tmpdir(), name);
}

/**
 * 拉起安装包。detached 让它脱离当前进程，即使游戏退出安装也能继续。
 * NSIS 安装器会自己处理"旧版本正在运行"的情况（本项目退出后才调用）。
 */
function runInstaller(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return { ok: false, error: '安装包不存在' };
  try {
    const child = spawn(filePath, [], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  DEFAULT_UPDATE_URL,
  defaultMetaUrls,
  ossMetaUrl,
  parseVersion,
  compareVersions,
  fetchUpdateMeta,
  fetchBestMeta,
  checkUpdate,
  downloadUpdate,
  defaultDestPath,
  formatSize,
  runInstaller
};
