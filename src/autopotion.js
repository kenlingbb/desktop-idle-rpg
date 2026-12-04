/**
 * 自动喝药（红瓶 / 蓝瓶）
 * ------------------------------------------------------------
 * 独立于 AI 开关：只要背包里有药、且到了该补的时候，就自己喝。
 *   · 红瓶：血量 ≤ autoPotion.hpPct 时喝
 *   · 蓝瓶：SP 不够放一次技能时喝
 * 冷却和「血量已满 / 没瓶」的判定都交给 RPG.Potion.usePotion 自己拦，
 * 这里只做「该不该喝」的前置判断，避免每秒刷一堆红色提示。
 */
(function () {
  const cfg = () => (RPG.CONFIG && RPG.CONFIG.autoPotion) || {};
  const num = (v, d) => (isFinite(Number(v)) ? Number(v) : d);
  let timer = null;

  function log(msg) {
    console.log(`[potion-auto] ${msg}`);
  }

  function isEnabled() {
    return cfg().enabled !== false; // 默认开
  }

  function hpRatio() {
    const s = RPG.state;
    if (!s) return 1;
    const maxHp = RPG.Stats ? RPG.Stats.maxHpFor(s.level) : 0;
    return maxHp > 0 ? s.hp / maxHp : 1;
  }

  /** 技能一次要多少 SP / 现在差多少 */
  function spGap() {
    const s = RPG.state;
    const sk = RPG.Skills;
    if (!s || !sk || typeof sk.def !== 'function' || !sk.def()) return { cost: 0, sp: 0, gap: 0 };
    const cost = num(sk.spCost ? sk.spCost() : 0, 0);
    const sp = num(s.sp, 0);
    return { cost, sp, gap: Math.max(0, cost - sp) };
  }

  function tick() {
    if (!isEnabled()) return;
    const s = RPG.state;
    if (!s || !(s.hp > 0)) return;
    const P = RPG.Potion;
    if (!P || typeof P.usePotion !== 'function') return;
    const c = cfg();

    // ① 红瓶：血量掉到阈值以下才喝（默认 35%，省药）
    const hpPct = num(c.hpPct, 0.35);
    if (hpRatio() <= hpPct && P.cooldownLeft('hp') <= 0 && P.getCount('hp') > 0) {
      const r = P.usePotion('hp');
      if (r && r.ok) log(`血量 ${Math.round(hpRatio() * 100)}% → 自动喝红瓶`);
    }

    // ② 蓝瓶：SP 不足以放一次技能时补（没学技能 / 没有技能定义就跳过）
    const g = spGap();
    if (g.cost > 0 && g.gap > 0 && P.cooldownLeft('sp') <= 0 && P.getCount('sp') > 0) {
      const r = P.usePotion('sp');
      if (r && r.ok) log(`SP ${Math.round(g.sp)}/${Math.round(g.cost)}（差 ${Math.round(g.gap)}）→ 自动喝蓝瓶`);
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(tick, Math.max(300, num(cfg().checkMs, 1000)));
    tick();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function setEnabled(v) {
    if (RPG.CONFIG && RPG.CONFIG.autoPotion) RPG.CONFIG.autoPotion.enabled = !!v;
    if (RPG.saveConfig) RPG.saveConfig();
    log(v ? '自动喝药已开启' : '自动喝药已关闭');
    return isEnabled();
  }

  RPG.AutoPotion = { start, stop, tick, isEnabled, setEnabled, hpRatio, spGap };
})();
