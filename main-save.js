/* 加密存档模块（只在 Electron 主进程用，绝不 expose 到渲染层）
 * ---------------------------------------------------------------
 * save.dat   —— 游戏进度
 * config.dat —— 用户配置（AI 开关 / AI API Key）
 *
 * 文件结构（固定）：[12 字节 IV][AES-256-GCM 密文][16 字节 GCM tag]
 * 每次保存都重新生成随机 IV；key 硬编码在本文件（主进程），渲染层只通过 IPC 传明文对象。
 *
 * DEV_MODE = true 时，每次保存额外写一份 save_debug.json 明文方便排查；
 * 打包发给同事前把 DEV_MODE 改成 false，就不会再生成任何明文存档。
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

/** 正式分发前改成 false */
const DEV_MODE = true;

/** 32 字节（64 hex）AES-256 密钥，只存在于主进程 */
const KEY = Buffer.from('a3f1c07d2b9e5488f6c1d0a7b3e29d41c85f7a2b6d0e93c41f8b7a5d2c6e0937', 'hex');

const IV_LEN = 12;
const TAG_LEN = 16;

function stamp() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** 明文对象 → Buffer([IV][cipher][tag]) */
function encryptToBuffer(obj) {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const plain = Buffer.from(JSON.stringify(obj), 'utf8');
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, enc, tag]);
}

/** Buffer([IV][cipher][tag]) → 明文对象
 * 失败时抛出的 Error 带 code，供上层区分两类场景：
 *   AUTH_FAILED —— GCM tag 校验不过 = 数据被篡改（场景 A）
 *   BAD_FORMAT  —— 长度不合法 / 空文件（场景 B）
 *   BAD_JSON    —— 解密成功但 JSON 解析失败（场景 B）
 */
function decryptFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < IV_LEN + TAG_LEN + 2) {
    const e = new Error('文件长度不合法（不是有效的加密存档）');
    e.code = 'BAD_FORMAT';
    throw e;
  }
  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(buf.length - TAG_LEN);
  const enc = buf.subarray(IV_LEN, buf.length - TAG_LEN);
  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  decipher.setAuthTag(tag);
  let plain;
  try {
    plain = Buffer.concat([decipher.update(enc), decipher.final()]); // tag 不匹配会在这里抛
  } catch (err) {
    const e = new Error(err.message);
    e.code = 'AUTH_FAILED';
    throw e;
  }
  try {
    return JSON.parse(plain.toString('utf8'));
  } catch (err) {
    const e = new Error(`JSON 解析失败：${err.message}`);
    e.code = 'BAD_JSON';
    throw e;
  }
}

class EncStore {
  constructor(dir) {
    this.dir = dir;
    this.files = {
      save: path.join(dir, 'save.dat'),
      config: path.join(dir, 'config.dat'),
      roll: path.join(dir, 'roll.dat')
    };
    this.debugFile = path.join(dir, 'save_debug.json');
  }

  fileOf(kind) {
    return this.files[kind] || this.files.save;
  }

  /**
   * 读 + 解密。返回
   *   { ok:true, data, missing? }
   *   { ok:false, reason:'tampered', error, backup }   场景 A：GCM 校验失败 = 被篡改
   *   { ok:false, reason:'corrupt',  error, backup }    场景 B：IO 异常 / 空文件 / JSON 坏
   */
  read(kind) {
    const file = this.fileOf(kind);
    if (!fs.existsSync(file)) return { ok: true, data: null, missing: true };
    let buf;
    try {
      buf = fs.readFileSync(file);
    } catch (err) {
      return { ok: false, reason: 'corrupt', corrupted: true, error: `读取失败：${err.message}` };
    }
    try {
      return { ok: true, data: decryptFromBuffer(buf) };
    } catch (err) {
      if (err && err.code === 'AUTH_FAILED' && kind === 'save') {
        // 场景 A：tag 对不上 —— 数据被改过，备份成固定的 save_bad.dat，不给任何"新建存档"入口
        // （config.dat 不参与这套判定：它坏了只备份成 .corrupt 并按空配置继续）
        const backup = this.backupTampered(file);
        return { ok: false, reason: 'tampered', corrupted: true, error: err.message, backup };
      }
      // 场景 B：意外损坏（空文件/截断/JSON 坏）—— 时间戳备份，允许玩家重建存档
      const backup = this.backupBroken(file);
      return { ok: false, reason: 'corrupt', corrupted: true, error: err.message, backup };
    }
  }

  /** 加密写入（先写 .tmp 再 rename，避免半截文件） */
  write(kind, data) {
    const file = this.fileOf(kind);
    const buf = encryptToBuffer(data);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, file);
    if (DEV_MODE) this.writeDebug(kind, data);
    return true;
  }

  /** 同步写（关窗前用，保证进程退出前落盘） */
  writeSync(kind, data) {
    const file = this.fileOf(kind);
    const buf = encryptToBuffer(data);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, file);
    if (DEV_MODE) this.writeDebug(kind, data);
    return true;
  }

  /** DEV_MODE 下额外落一份明文，方便开发排查；正式版不生成 */
  writeDebug(kind, data) {
    try {
      // 每种文件写自己的明文，别互相覆盖；roll 记录是防刷数据，只在开发态落明文
      const name = kind === 'config' ? 'config_debug.json' : kind === 'roll' ? 'roll_debug.json' : 'save_debug.json';
      fs.writeFileSync(path.join(this.dir, name), JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      /* 调试文件写不出来不影响正式存档 */
    }
  }

  /** 损坏文件自动备份成 xxx.corrupt-<时间>.bak */
  backupBroken(file) {
    const target = `${file}.corrupt-${stamp()}.bak`;
    try {
      fs.copyFileSync(file, target);
      return target;
    } catch (err) {
      return '';
    }
  }

  /**
   * 场景 A（判定为篡改）：可疑文件备份成固定的 save_bad.dat（覆盖上一次），
   * 名字固定是为了让"反复改文件"再也无法堆出任何可用档。
   */
  backupTampered(file) {
    const target = path.join(path.dirname(file), 'save_bad.dat');
    try {
      fs.copyFileSync(file, target);
      return target;
    } catch (err) {
      return '';
    }
  }

  /**
   * 【重置存档】：把当前档挪成 save.dat.reset-<时间>.bak（不删，留一份后悔药），
   * 之后由渲染层按"全新存档"流程重新抽角色并落盘。
   */
  setAsideForReset(kind) {
    const file = this.fileOf(kind);
    if (!fs.existsSync(file)) return { ok: true, backup: '' };
    const target = `${file}.reset-${stamp()}.bak`;
    try {
      fs.renameSync(file, target);
      return { ok: true, backup: target };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /** 玩家选「新建存档」时，把损坏文件挪走（不直接删，留证据） */
  discardBroken(kind) {
    const file = this.fileOf(kind);
    const target = `${file}.rejected-${stamp()}.bak`;
    try {
      fs.renameSync(file, target);
      return target;
    } catch (err) {
      return '';
    }
  }

  /**
   * 老版本明文存档迁移：没有 save.dat、但存在 idle-rpg-save.json 时，
   * 读出来加密成 save.dat，明文原文件改名 .imported.bak 留底。
   */
  migrateLegacyJson() {
    const legacy = path.join(this.dir, 'idle-rpg-save.json');
    if (fs.existsSync(this.fileOf('save'))) return { migrated: false };
    if (!fs.existsSync(legacy)) return { migrated: false };
    try {
      const data = JSON.parse(fs.readFileSync(legacy, 'utf8'));
      this.write('save', data);
      try {
        fs.renameSync(legacy, `${legacy}.imported.bak`);
      } catch (err) {
        /* 改名失败也无妨，下次不会重复迁移（save.dat 已存在） */
      }
      return { migrated: true, data };
    } catch (err) {
      return { migrated: false, error: err.message };
    }
  }
}

module.exports = {
  EncStore,
  DEV_MODE,
  encryptToBuffer,
  decryptFromBuffer,
  IV_LEN,
  TAG_LEN,
  stamp
};
