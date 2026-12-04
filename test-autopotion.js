/**
 * 自动喝药自测：node test-autopotion.js
 * 用假的 RPG 环境跑 src/autopotion.js，验证「该喝才喝、不该喝不乱喝」。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, 'src', 'autopotion.js'), 'utf8');

let pass = 0;
let fail = 0;
function check(name, ok, detail) {
  if (ok) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}${detail ? '  → ' + detail : ''}`);
  }
}

function makeWorld(opts) {
  const o = opts || {};
  const world = {
    used: [],
    counts: { hp: o.hpCount == null ? 3 : o.hpCount, sp: o.spCount == null ? 3 : o.spCount },
    cd: { hp: o.hpCd || 0, sp: o.spCd || 0 },
    state: { level: 1, hp: o.hp == null ? 50 : o.hp, sp: o.sp == null ? 60 : o.sp },
    config: { autoPotion: { enabled: o.enabled !== false, hpPct: o.hpPct == null ? 0.35 : o.hpPct, checkMs: 1000 } }
  };
  const RPG = {
    CONFIG: { ai: {}, autoPotion: world.config.autoPotion },
    state: world.state,
    Stats: { maxHpFor: () => 100, maxSpFor: () => 60 },
    Skills: {
      def: () => (o.noSkill ? null : { name: '敛财', spCostRatio: 0.3 }),
      spCost: () => 18
    },
    Potion: {
      getCount: (k) => world.counts[k] || 0,
      cooldownLeft: (k) => world.cd[k] || 0,
      usePotion: (k) => {
        if (world.counts[k] <= 0) return { ok: false, reason: 'no-potion' };
        if (world.cd[k] > 0) return { ok: false, reason: 'cooldown' };
        world.counts[k] -= 1;
        world.used.push(k);
        return { ok: true, type: k };
      }
    },
    saveConfig: () => true
  };
  const sandbox = {
    RPG,
    console: { log: () => {} },
    setInterval: () => 1,
    clearInterval: () => {}
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'autopotion.js' });
  return { RPG: sandbox.RPG, world };
}

console.log('自动喝药自测');

// 1. 血量健康：不该喝
{
  const w = makeWorld({ hp: 100 });
  w.RPG.AutoPotion.tick();
  check('满血不喝红瓶', w.world.used.length === 0);
}
// 2. 血量 25%（≤35%）：喝红瓶，扣 1 瓶
{
  const w = makeWorld({ hp: 25 });
  w.RPG.AutoPotion.tick();
  check('低血自动喝红瓶', w.world.used.join(',') === 'hp');
  check('红瓶数量 -1', w.world.counts.hp === 2);
}
// 2b. 血量 40%（>35% 新阈值）：忍住不喝
{
  const w = makeWorld({ hp: 40 });
  w.RPG.AutoPotion.tick();
  check('40% 未到阈值不喝（省药）', w.world.used.length === 0);
}
// 3. 低血但红瓶冷却中：不喝
{
  const w = makeWorld({ hp: 25, hpCd: 5000 });
  w.RPG.AutoPotion.tick();
  check('冷却中不喝红瓶', w.world.used.length === 0);
}
// 4. 低血但背包没红瓶：不喝、不报错
{
  const w = makeWorld({ hp: 25, hpCount: 0 });
  w.RPG.AutoPotion.tick();
  check('没红瓶不喝', w.world.used.length === 0);
}
// 5. SP 不够放技能：喝蓝瓶
{
  const w = makeWorld({ hp: 100, sp: 5 });
  w.RPG.AutoPotion.tick();
  check('SP 不足自动喝蓝瓶', w.world.used.join(',') === 'sp');
}
// 6. SP 够放技能：不喝蓝瓶
{
  const w = makeWorld({ hp: 100, sp: 40 });
  w.RPG.AutoPotion.tick();
  check('SP 充足不喝蓝瓶', w.world.used.length === 0);
}
// 7. 关开关之后什么都不喝
{
  const w = makeWorld({ hp: 10, sp: 0, enabled: false });
  w.RPG.AutoPotion.tick();
  check('关闭开关后不喝药', w.world.used.length === 0);
}
// 8. 血量与 SP 同时不足：一次 tick 各喝一瓶
{
  const w = makeWorld({ hp: 20, sp: 0 });
  w.RPG.AutoPotion.tick();
  check('红蓝都会自己补', w.world.used.sort().join(',') === 'hp,sp');
}
// 9. 死亡（hp<=0）不喝
{
  const w = makeWorld({ hp: 0 });
  w.RPG.AutoPotion.tick();
  check('死亡时不动药', w.world.used.length === 0);
}
// 10. 没有技能定义时不会去喝蓝
{
  const w = makeWorld({ hp: 100, sp: 0, noSkill: true });
  w.RPG.AutoPotion.tick();
  check('无技能不喝蓝瓶', w.world.used.length === 0);
}
// 11. setEnabled(false) 会同步写配置
{
  const w = makeWorld({ hp: 100 });
  w.RPG.AutoPotion.setEnabled(false);
  check('setEnabled 写入 CONFIG', w.RPG.CONFIG.autoPotion.enabled === false);
  check('isEnabled 跟随', w.RPG.AutoPotion.isEnabled() === false);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
