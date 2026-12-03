/* BOSS 词条规则自测：node test-affix.js
 * 覆盖：分组互斥 / 单双条概率 / 20 倍数必出 / 概率公式与上限 / 强度奖励倍率 / 规范化
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// ---- 造一个最小浏览器环境，把 config.js + state.js 跑起来 ----
const sandbox = { window: {}, console, Math, Date, JSON, Number, String, Array, Object, Infinity, isFinite };
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
['src/config.js', 'src/state.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
});
const RPG = sandbox.window.RPG;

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

const Stage = RPG.Stage;
const A = RPG.CONFIG.bossAffix.groups.A;
const B = RPG.CONFIG.bossAffix.groups.B;

// 1. 规范化：组内互斥 / 最多 2 条 / 非法词条剔除
const san = (v) => Stage.bossAffixOf({ currentStage: 20, bossAffixes: v });
ok('A 组两条只留一条', san(['狂暴', '破甲']).length === 1, san(['狂暴', '破甲']));
ok('B 组两条只留一条', san(['回血', '减疗']).length === 1, san(['回血', '减疗']));
ok('A1+B1 两条都保留', san(['狂暴', '减疗']).length === 2, san(['狂暴', '减疗']));
ok('非法词条被剔除', san(['无敌', '狂暴']).join() === '狂暴');
ok('重复词条去重', san(['狂暴', '狂暴']).length === 1);
ok('非 BOSS 关一律为空', Stage.bossAffixOf({ currentStage: 21, bossAffixes: ['狂暴'] }).length === 0);

// 2. 概率公式
ok('第 20 关概率 = 0.05 + 0.01', Math.abs(Stage.bossAffixChance(20) - 0.06) < 1e-9, Stage.bossAffixChance(20));
ok('第 600 关封顶 0.35', Math.abs(Stage.bossAffixChance(600) - 0.35) < 1e-9, Stage.bossAffixChance(600));
ok('第 900 关仍封顶 0.35', Stage.bossAffixChance(900) === 0.35);

// 3. 20 的倍数必出
let forcedOk = true;
for (let i = 0; i < 200; i++) {
  const list = Stage.rollBossAffixes(20 * (1 + (i % 5)));
  if (!list.length) forcedOk = false;
}
ok('20 的倍数 200 次抽样都必出词条', forcedOk);

// 4. 非 20 倍数的 BOSS 关：低关大概率不出，高关接近上限
{
  let hit = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) if (Stage.rollBossAffixes(30).length) hit++;
  const rate = hit / N;
  ok('第 30 关触发率≈0.065（±0.02）', Math.abs(rate - 0.065) < 0.02, rate.toFixed(4));
}
{
  let hit = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) if (Stage.rollBossAffixes(610).length) hit++;
  const rate = hit / N;
  ok('第 610 关触发率≈0.35（±0.03）', Math.abs(rate - 0.35) < 0.03, rate.toFixed(4));
}

// 5. 单/双结构：双词条必是 A1+B1，单词条必在 5 条之内，且双条占比 ≈30%
{
  let single = 0;
  let dbl = 0;
  let bad = 0;
  const N = 6000;
  for (let i = 0; i < N; i++) {
    const list = Stage.rollBossAffixes(6000); // 高关：必出，方便统计单双
    if (list.length === 1) {
      single++;
      if (!A.includes(list[0]) && !B.includes(list[0])) bad++;
    } else if (list.length === 2) {
      dbl++;
      const ga = A.includes(list[0]) ? 'A' : 'B';
      const gb = A.includes(list[1]) ? 'A' : 'B';
      if (ga === gb) bad++;
    } else bad++;
  }
  const ratio = dbl / (single + dbl);
  ok('双词条占比≈30%（±0.03）', Math.abs(ratio - 0.3) < 0.03, ratio.toFixed(3));
  ok('没有同组叠加 / 越界词条', bad === 0, bad);
}

// 6. 强度与奖励倍率
const m1 = Stage.bossAffixBonus(['狂暴']);
const m2 = Stage.bossAffixBonus(['狂暴', '减疗']);
const m0 = Stage.bossAffixBonus([]);
ok('单词条 战力×1.15 / 奖励×1.2', m1.powerMult === 1.15 && m1.rewardMult === 1.2, m1);
ok('双词条 战力×1.25 / 奖励×1.35', m2.powerMult === 1.25 && m2.rewardMult === 1.35, m2);
ok('无词条 1/1', m0.powerMult === 1 && m0.rewardMult === 1);

// 7. info：BOSS 属性 / 推荐战力 / 奖励是否吃到倍率
const base = Stage.info({ currentStage: 50, level: 10, stageKillProgress: 0, stageAffix: '无', bossAffixes: [] });
const one = Stage.info({ currentStage: 50, level: 10, stageKillProgress: 0, stageAffix: '无', bossAffixes: ['回血'] });
const two = Stage.info({ currentStage: 50, level: 10, stageKillProgress: 0, stageAffix: '无', bossAffixes: ['狂暴', '回血'] });
// 同组两条会被规范化成 1 条，强度按单词条算
const sameGroup = Stage.info({ currentStage: 50, level: 10, stageKillProgress: 0, stageAffix: '无', bossAffixes: ['狂暴', '破甲'] });
ok('同组两条按单词条结算', Math.abs(sameGroup.boss.hp / one.boss.hp - 1) < 1e-9);
const berserk = Stage.info({ currentStage: 50, level: 10, stageKillProgress: 0, stageAffix: '无', bossAffixes: ['狂暴'] });
ok('第 50 关是 BOSS 关', base.isBoss === true);
ok('单词条 BOSS 血量 ×1.15 左右', Math.abs(one.boss.hp / base.boss.hp - 1.15) < 0.01, one.boss.hp / base.boss.hp);
ok('双词条 BOSS 血量 ×1.25 左右', Math.abs(two.boss.hp / base.boss.hp - 1.25) < 0.01, two.boss.hp / base.boss.hp);
ok('推荐战力同步放大', Math.abs(two.bossRecommendPower / base.bossRecommendPower - 1.25) < 0.02);
ok('狂暴把 BOSS 攻击再拉 ×1.3', Math.abs(berserk.boss.atk / one.boss.atk - 1.3) < 0.02, berserk.boss.atk / one.boss.atk);
ok('狂暴不影响血量', Math.abs(berserk.boss.hp / one.boss.hp - 1) < 1e-9);

const rwOpts = { charId: '铁甲卫', expMult: 1 };
const gBase = Stage.bossRewards(50, { ...rwOpts, bossAffixes: [] });
const gOne = Stage.bossRewards(50, { ...rwOpts, bossAffixes: ['狂暴'] });
const gTwo = Stage.bossRewards(50, { ...rwOpts, bossAffixes: ['狂暴', '回血'] });
ok('单词条 BOSS 金币 ≈×1.2', Math.abs(gOne.gold / gBase.gold - 1.2) < 0.03, gOne.gold / gBase.gold);
ok('单词条 BOSS 经验 ≈×1.2', Math.abs(gOne.exp / gBase.exp - 1.2) < 0.03, gOne.exp / gBase.exp);
ok('双词条 BOSS 金币 ≈×1.35', Math.abs(gTwo.gold / gBase.gold - 1.35) < 0.03, gTwo.gold / gBase.gold);
ok('双词条 BOSS 经验 ≈×1.35', Math.abs(gTwo.exp / gBase.exp - 1.35) < 0.03, gTwo.exp / gBase.exp);

// 8. 每关都会推进并滚词条
{
  const st = RPG.State.sanitize({
    level: 5,
    currentStage: 19,
    stageKillProgress: 0,
    characterId: '铁甲卫',
    inventory: []
  });
  RPG.state = st;
  const r = Stage.advance(st);
  ok('通关 19 → 20 落 20 关', st.currentStage === 20 && r.to === 20);
  ok('到第 20 关（20 的倍数）必带词条', Array.isArray(st.bossAffixes) && st.bossAffixes.length > 0, st.bossAffixes);
}

// 9. 老档没有 bossAffixes 字段：sanitize 补滚一次，20 关必出
{
  const st = RPG.State.sanitize({ level: 3, currentStage: 20, stageKillProgress: 0, characterId: '铁甲卫', inventory: [] });
  ok('老档第 20 关补出词条', Array.isArray(st.bossAffixes) && st.bossAffixes.length >= 1, st.bossAffixes);
  const st2 = RPG.State.sanitize({ level: 3, currentStage: 21, stageKillProgress: 0, characterId: '铁甲卫', inventory: [] });
  ok('老档第 21 关不硬塞词条', Array.isArray(st2.bossAffixes) && st2.bossAffixes.length === 0);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);

