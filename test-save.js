/* 加密存档自测：node test-save.js
 * 覆盖：加解密往返 / 文件结构 / 两类失败分流（篡改 vs 损坏）/ 备份 / 重置 / DEV_MODE / 旧档迁移
 */
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { EncStore, encryptToBuffer, decryptFromBuffer, IV_LEN, TAG_LEN } = require('./main-save');

// 与 main-save.js 的 KEY 保持一致（只用于构造"加密了但内容不合法"的测试样本）
const KEY = Buffer.from('a3f1c07d2b9e5488f6c1d0a7b3e29d41c85f7a2b6d0e93c41f8b7a5d2c6e0937', 'hex');

let pass = 0;
let fail = 0;
const ok = (name, cond, extra) => {
  if (cond) {
    pass++;
    console.log(`  ✔ ${name}`);
  } else {
    fail++;
    console.log(`  ✘ ${name}`, extra === undefined ? '' : JSON.stringify(extra));
  }
};

/** 用同一把 KEY 加密一段任意字节（用于造"解密通过但 JSON 坏"的样本） */
function encryptRaw(buf) {
  const iv = crypto.randomBytes(IV_LEN);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([iv, enc, c.getAuthTag()]);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpg-save-test-'));
console.log('临时目录：', dir);
const store = new EncStore(dir);
const savePath = path.join(dir, 'save.dat');

const sample = {
  characterId: '隐龙',
  playerName: '凌小胖',
  currentStage: 24,
  stageKillProgress: 13,
  gold: 881000,
  inventory: [{ type: 'set', setId: 'gold', count: 1, baseAtk: 30, baseHp: 150, baseSp: 60 }],
  potionHp: 2,
  potionSp: 3,
  level: 85
};

// 1. 往返 + 结构
const buf = encryptToBuffer(sample);
ok('加解密往返', JSON.stringify(decryptFromBuffer(buf)) === JSON.stringify(sample));
ok('文件 = 12 IV + 密文 + 16 tag', buf.length === IV_LEN + Buffer.from(JSON.stringify(sample)).length + TAG_LEN);
ok('每次 IV 随机（两次密文不同）', !encryptToBuffer(sample).equals(encryptToBuffer(sample)));

// 2. 篡改密文 → AUTH_FAILED
const tampered = Buffer.from(buf);
tampered[IV_LEN + 2] ^= 0xff;
let code = '';
try {
  decryptFromBuffer(tampered);
} catch (e) {
  code = e.code;
}
ok('改密文 → AUTH_FAILED（判定篡改）', code === 'AUTH_FAILED', code);

// 篡改 IV → 也是 AUTH_FAILED
const badIv = Buffer.from(buf);
badIv[0] ^= 0x01;
code = '';
try {
  decryptFromBuffer(badIv);
} catch (e) {
  code = e.code;
}
ok('改 IV → AUTH_FAILED（判定篡改）', code === 'AUTH_FAILED', code);

// 截断 → BAD_FORMAT（判定损坏）
code = '';
try {
  decryptFromBuffer(buf.subarray(0, 10));
} catch (e) {
  code = e.code;
}
ok('截断 → BAD_FORMAT（判定损坏）', code === 'BAD_FORMAT', code);

// 解密通过但 JSON 坏 → BAD_JSON（判定损坏）
code = '';
try {
  decryptFromBuffer(encryptRaw(Buffer.from('this is not json at all', 'utf8')));
} catch (e) {
  code = e.code;
}
ok('解密通过但 JSON 坏 → BAD_JSON', code === 'BAD_JSON', code);

// 3. 写入 + 读取 + 明文调试文件
store.write('save', sample);
const rb = store.read('save');
ok('save.dat 可读回', rb.ok && rb.data && rb.data.playerName === '凌小胖');
const raw = fs.readFileSync(savePath);
ok('磁盘文件不是明文 JSON', raw.includes('凌小胖') === false && raw[0] !== 0x7b);
const debugFile = path.join(dir, 'save_debug.json');
const hasDebug = fs.existsSync(debugFile);
ok('DEV_MODE 生成 save_debug.json', hasDebug || process.env.DEV_MODE_OFF === '1');
if (hasDebug) ok('save_debug.json 内容正确', JSON.parse(fs.readFileSync(debugFile, 'utf8')).currentStage === 24);

// 4. config.dat
store.write('config', { enableAi: true, apiKey: 'ark-test-key' });
const rc = store.read('config');
ok('config.dat 可读回', rc.ok && rc.data.enableAi === true && rc.data.apiKey === 'ark-test-key');

// 5. 场景 A：改一个字节 → read 返回 tampered，备份成固定名 save_bad.dat
fs.writeFileSync(savePath, tampered);
const bad = store.read('save');
ok('篡改被识别为 tampered', bad.ok === false && bad.reason === 'tampered');
const badBak = path.join(dir, 'save_bad.dat');
ok('篡改文件备份为 save_bad.dat', fs.existsSync(badBak) && fs.readFileSync(badBak).equals(tampered));
ok('篡改备份不产生 .corrupt 文件', fs.readdirSync(dir).filter((n) => n.includes('.corrupt-')).length === 0);

// 再改一次：save_bad.dat 被覆盖，不会堆文件
fs.writeFileSync(savePath, badIv);
store.read('save');
ok('再次篡改仍只留一个 save_bad.dat', fs.readdirSync(dir).filter((n) => n === 'save_bad.dat').length === 1);

// 6. 场景 B：空文件 → corrupt + 时间戳备份
fs.writeFileSync(savePath, Buffer.alloc(0));
const empty = store.read('save');
ok('空文件被识别为 corrupt', empty.ok === false && empty.reason === 'corrupt');
ok('空文件生成 .corrupt 备份', fs.readdirSync(dir).some((n) => n.startsWith('save.dat.corrupt-')));

// 场景 B：截断文件
fs.writeFileSync(savePath, buf.subarray(0, 12));
const cut = store.read('save');
ok('截断文件被识别为 corrupt', cut.ok === false && cut.reason === 'corrupt');

// 场景 B：解密通过但 JSON 坏
fs.writeFileSync(savePath, encryptRaw(Buffer.from('{ broken', 'utf8')));
const badJson = store.read('save');
ok('JSON 坏的档被识别为 corrupt', badJson.ok === false && badJson.reason === 'corrupt');

// 7. 损坏档归档（场景 B 的"新建存档"）
const moved = store.discardBroken('save');
ok('损坏档可归档为 .rejected-*.bak', !!moved && fs.existsSync(moved));

// 8. 【重置存档】：旧档挪成 .reset-<时间>.bak
store.write('save', sample);
const reset = store.setAsideForReset('save');
ok('重置把旧档挪走', reset.ok && !fs.existsSync(savePath) && fs.existsSync(reset.backup));
ok('reset 备份文件名带 .reset-', /save\.dat\.reset-\d{8}-\d{6}\.bak$/.test(reset.backup), reset.backup);
const afterReset = store.read('save');
ok('重置后读档视为全新（missing）', afterReset.ok && afterReset.missing === true);

// 9. 旧明文存档迁移
const legacy = path.join(dir, 'idle-rpg-save.json');
fs.writeFileSync(legacy, JSON.stringify({ playerName: '老档玩家', currentStage: 21, gold: 810000 }), 'utf8');
const mig = store.migrateLegacyJson();
ok('旧明文存档被迁移', mig.migrated === true);
const migRead = store.read('save');
ok('迁移后可解密读出', migRead.ok && migRead.data.playerName === '老档玩家');
ok('旧明文改名留底', !fs.existsSync(legacy) && fs.existsSync(legacy + '.imported.bak'));

// 清理
try {
  fs.rmSync(dir, { recursive: true, force: true });
} catch (e) {
  /* ignore */
}
console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
