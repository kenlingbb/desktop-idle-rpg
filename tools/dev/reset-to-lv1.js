/* 把真实存档清成「干净的 1 级档」：等级/金币/击杀/背包/关卡全部归零，
   但角色（盲盒抽到的，含隐藏角色）和玩家名保持不动。
   用法：node tools/dev/reset-to-lv1.js [--apply]
   不带 --apply 只打印将写入的内容（dry run）。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const { EncStore } = require(path.join(ROOT, 'main-save.js'));
const userData = path.join(process.env.APPDATA, 'desktop-idle-rpg');
const apply = process.argv.includes('--apply');

function loadRPG() {
  const sandbox = { window: {}, console, JSON, Math, Date, parseInt, parseFloat, Array, Object, String, Number, isNaN, setTimeout, clearTimeout };
  sandbox.window.window = sandbox.window;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const f of ['src/config.js', 'src/state.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return sandbox.window.RPG;
}

const RPG = loadRPG();
const store = new EncStore(userData);
const cur = store.read('save');
if (!cur.ok || !cur.data) {
  console.error('读不到当前存档：', cur.ok ? '没有存档' : cur.reason, cur.error || '');
  process.exit(1);
}

const old = cur.data;
const now = Date.now();
const next = RPG.State.fresh(now, old.characterId);
// 只保留身份信息
next.characterId = old.characterId;
next.playerName = old.playerName || next.playerName;
next.startedAt = old.startedAt || now;
next.lastQuitTime = 0;
next.lastSave = now;
next.stagePaceV3 = true;
next.aiApiKey = old.aiApiKey || next.aiApiKey;
next.aiModelEndpoint = old.aiModelEndpoint || next.aiModelEndpoint;
next.aiModelName = old.aiModelName || next.aiModelName;

console.log('改动前：', JSON.stringify({ lv: old.level, xp: old.xp, gold: old.gold, kills: old.kills, stage: old.currentStage, inv: (old.inventory || []).length, char: old.characterId, name: old.playerName }));
console.log('改动后：', JSON.stringify({ lv: next.level, xp: next.xp, gold: next.gold, kills: next.kills, stage: next.currentStage, inv: next.inventory, char: next.characterId, name: next.playerName }));

if (!apply) {
  console.log('（dry run，未写入；加 --apply 才会真正覆盖存档）');
  process.exit(0);
}

const bk = path.join(process.env.TEMP, `rpg-save-backup-${now}`);
fs.mkdirSync(bk, { recursive: true });
fs.copyFileSync(path.join(userData, 'save.dat'), path.join(bk, 'save.dat'));
console.log('旧档已备份到：', bk);

store.writeSync('save', next);
// 角色抽取记录同步写成这台机器的记录，保证以后删档也只会回到这个角色
store.writeSync('roll', { v: 1, firstAt: old.startedAt || now, activeChar: old.characterId, drawn: [old.characterId] });
const shadow = path.join(process.env.APPDATA, '.didr');
try {
  fs.mkdirSync(shadow, { recursive: true });
  new EncStore(shadow).writeSync('roll', { v: 1, firstAt: old.startedAt || now, activeChar: old.characterId, drawn: [old.characterId] });
} catch (e) {
  console.warn('影子记录写入失败（不影响主记录）：', e.message);
}

const verify = store.read('save');
console.log('写入校验：', verify.ok ? `OK lv=${verify.data.level} char=${verify.data.characterId} gold=${verify.data.gold}` : `失败 ${verify.reason} ${verify.error}`);
