/* 存档兼容性回归：node test-migrate.js [存档目录]
 *
 * 目的：每次改存档字段前后，确认「老玩家还能进游戏、养成数据没丢」。
 * 做法：把历史上真实出现过的每种存档形态（含运行时 %APPDATA% 里的历史备份）
 *      喂给 RPG.State.sanitize，验证不抛错、关键字段完好、边界值被合理钳制。
 *
 * 用法：
 *   node test-migrate.js                          # 只用内置样本
 *   node test-migrate.js "%APPDATA%\desktop-idle-rpg"  # 额外跑真实历史存档
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let pass = 0;
let fail = 0;
const ok = (name, cond, extra) => {
  if (cond) {
    pass++;
    console.log(`  ✔ ${name}`);
  } else {
    fail++;
    console.log(`  ✘ ${name}`, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300));
  }
};

/** 在 Node 里跑 src/config.js + src/state.js（它们只依赖 window.RPG） */
function loadRPG() {
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    parseInt,
    parseFloat,
    isFinite,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['src/config.js', 'src/state.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.RPG;
}

const RPG = loadRPG();
const State = RPG.State;
const cfg = RPG.CONFIG;
const INV_SIZE = () => Math.max(1, Math.floor(Number(cfg.inventorySize || cfg.invSize || 12)));

console.log('=== 1. 极端/畸形输入不崩 ===');
for (const raw of [null, undefined, 0, '', 'junk', [], { level: 'abc' }, {}, { inventory: 'nope' }]) {
  let s = null;
  let err = null;
  try {
    s = State.sanitize(raw);
  } catch (e) {
    err = e;
  }
  ok(`输入 ${JSON.stringify(raw)} 不抛错`, !err, err && err.message);
  if (s) ok(`  → 产出合法存档（hp>0、等级≥1）`, s.hp > 0 && s.level >= 1, { hp: s.hp, level: s.level });
}

console.log('\n=== 2. 最早期存档（1.0 之前的字段形态）===');
const ancient = {
  level: 85,
  xp: 5239,
  gold: 10928,
  kills: 7894,
  hp: 1676,
  startedAt: 1796096020317,
  lastSave: 1796110399362,
  lastQuitTime: 1796110399362,
  playerName: '凌小胖',
  characterId: '隐龙',
  potionCount: 3,
  currentStage: 24,
  stageKillProgress: 27,
  stageAffix: '无',
  aiApiKey: '',
  aiModelEndpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
  aiModelName: 'ep-xxxx'
};
{
  const s = State.sanitize(ancient);
  ok('角色保留', s.characterId === '隐龙', s.characterId);
  ok('名字保留', s.playerName === '凌小胖', s.playerName);
  ok('金币不丢', s.gold >= 10928, s.gold);
  ok('击杀数不丢', s.kills >= 7894, s.kills);
  ok('关卡不丢', s.currentStage >= 24, s.currentStage);
  ok('老 potionCount 迁成红瓶', Array.isArray(s.inventory) && s.inventory.some((i) => i.type === 'hp' && i.count > 0), s.inventory);
  ok('hp 不超过上限', s.hp <= RPG.Stats.maxHpFor(s.level, s.characterId) + 1, { hp: s.hp, level: s.level });
  ok('等级被压回上限（24+3=27）', s.level <= 27, s.level);
}

console.log('\n=== 3. 中期存档（有 sp / inventory / 套装 base 字段）===');
const midgame = {
  level: 72,
  xp: 18309,
  gold: 809045,
  kills: 68969,
  hp: 783,
  sp: 384,
  characterId: '岐医',
  playerName: '老王',
  currentStage: 61,
  stageKillProgress: 5,
  inventory: [
    { type: 'hp', count: 3 },
    { type: 'set', setId: 'white', count: 1, baseAtk: 15, baseHp: 73, baseSp: 24 },
    { type: 'set', setId: 'green', count: 1, baseAtk: 11, baseHp: 56, baseSp: 24 },
    { type: 'set', setId: '不存在的品级', count: 1 }
  ],
  equippedSet: 'white',
  equippedSetBase: { atk: 15, hp: 73, sp: 24 },
  stageAffix: '无',
  bossAffixes: [{ id: 'x' }]
};
{
  const s = State.sanitize(midgame);
  ok('角色保留', s.characterId === '岐医', s.characterId);
  ok('非法品级套装被丢弃', s.inventory.every((i) => i.type !== 'set' || i.setId !== '不存在的品级'));
  ok('合法套装保留', s.inventory.some((i) => i.type === 'set' && i.setId === 'white'));
  ok('装备品级保留', s.equippedSet === 'white', s.equippedSet);
  ok('背包不超上限', s.inventory.length <= INV_SIZE(), { len: s.inventory.length, max: INV_SIZE() });
  // sp 上限含装备加成，这里不重算公式，改用"灌一个超大 sp 看是否被钳到同一上限"来验证
  const sSp = State.sanitize(Object.assign({}, midgame, { sp: 9e9 }));
  ok('sp 溢出被钳到上限（含装备加成）', sSp.sp === s.sp && sSp.sp > 0, { clamped: sSp.sp, normal: s.sp });
}

console.log('\n=== 4. 当前版本存档（完整字段）===');
{
  const now = Date.now();
  const current = {
    level: 31,
    xp: 1200,
    gold: 1.9e6,
    kills: 3000,
    hp: 500,
    sp: 50,
    startedAt: now - 86400000,
    lastSave: now,
    lastQuitTime: now,
    playerName: '凌小胖',
    characterId: '隐龙',
    inventory: [
      { type: 'hp', count: 2 },
      { type: 'sp', count: 7 }
    ],
    equippedSet: 'gold',
    equippedSetBase: { atk: 28, hp: 140, sp: 56, lv: 3 },
    currentStage: 28,
    stageKillProgress: 3,
    stagePaceV3: true,
    stageAffix: '无',
    bossAffixes: [],
    aiApiKey: '',
    aiModelEndpoint: '',
    aiModelName: ''
  };
  const s = State.sanitize(current);
  ok('自身存档原样可用', s.level === 31 && s.currentStage === 28 && s.equippedSet === 'gold', {
    level: s.level,
    stage: s.currentStage,
    set: s.equippedSet
  });
  ok('装备强化等级保留', s.equippedSetBase && s.equippedSetBase.lv === 3, s.equippedSetBase);
  ok('二次净化幂等（再跑一遍结果一致）', JSON.stringify(State.sanitize(s)) === JSON.stringify(State.sanitize(State.sanitize(s))));
}

console.log('\n=== 5. 边界钳制 ===');
{
  const s1 = State.sanitize({ level: 999999, currentStage: 1, hp: 9e9, gold: -50, inventory: [] });
  ok('等级被关卡上限压住', s1.level <= 1 + Number(cfg.levelCapOffset || 3), s1.level);
  ok('hp 不溢出', s1.hp <= RPG.Stats.maxHpFor(s1.level, s1.characterId) + 1, s1.hp);
  ok('负数金币被归零', s1.gold >= 0, s1.gold);

  const s2 = State.sanitize({ hp: 0, level: 5, currentStage: 5 });
  ok('hp=0 的坏档不给玩家"死人"状态', s2.hp > 0, s2.hp);

  const big = [];
  for (let i = 0; i < 200; i++) big.push({ type: 'hp', count: 999 });
  const s3 = State.sanitize({ level: 5, currentStage: 5, inventory: big });
  ok('超大背包被拆格并卡上限', s3.inventory.length <= INV_SIZE(), s3.inventory.length);
}

console.log('\n=== 6. 运行时真实历史存档 ===');
const dirArg = process.argv[2];
if (!dirArg) {
  console.log('  （未传存档目录，跳过；用法：node test-migrate.js "%APPDATA%\\desktop-idle-rpg"）');
} else if (!fs.existsSync(dirArg)) {
  console.log(`  （目录不存在，跳过：${dirArg}）`);
} else {
  const files = fs.readdirSync(dirArg).filter((f) => /\.json$/.test(f) && /save/i.test(f));
  if (!files.length) console.log('  （目录里没有 save*.json，跳过）');
  for (const f of files) {
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(path.join(dirArg, f), 'utf8'));
    } catch (e) {
      ok(`${f} 可解析`, false, e.message);
      continue;
    }
    const data = raw && raw.data && typeof raw.data === 'object' ? raw.data : raw;
    let s = null;
    let err = null;
    try {
      s = State.sanitize(data);
    } catch (e) {
      err = e;
    }
    ok(`${f} 能被新版本读入`, !err && s && s.hp > 0, err && err.message);
    if (s) console.log(`      → Lv.${s.level} 第${s.currentStage}关 ${s.characterId} 金币${s.gold} 击杀${s.kills}`);
  }
}

console.log(`\n结果：通过 ${pass}，失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
