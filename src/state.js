/* 数值与存档逻辑：纯函数，与渲染无关
 * 战斗数值全部来自 src/config.js 的 CONFIG，这里只做换算。
 *
 * 关卡成长全部走"对数"：rateX = 1 + coeff * ln(关卡)，
 * 所以哪怕挂到几十万关，数值也只会缓慢上抬，不会指数爆炸。
 */
(function () {
  const RPG = (window.RPG = window.RPG || {});

  function cfg() {
    return RPG.CONFIG;
  }
  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }
  function num(v, d) {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  }
  function stageOf(s) {
    return Math.max(1, Math.floor(num(s && s.currentStage, 1)) || 1);
  }
  function lnStage(stage) {
    return Math.log(Math.max(1, Math.floor(num(stage, 1)) || 1));
  }

  const DEFAULT_PLAYER_NAME = '无名侠客';

  // ---------- 词缀（只做存储 + 展示） ----------
  function affixList() {
    const l = cfg() && cfg().stageAffixList;
    return Array.isArray(l) && l.length ? l : ['无'];
  }
  function sanitizeAffix(raw) {
    const s = String(raw == null ? '' : raw).trim();
    return affixList().includes(s) ? s : '无';
  }
  function rollAffix() {
    const c = cfg();
    const list = affixList();
    if (list.length <= 1) return '无';
    const chance = Math.max(0, Math.min(1, num(c.stageAffixChance, 0)));
    if (Math.random() >= chance) return '无';
    const others = list.filter((a) => a !== '无');
    return others.length ? others[Math.floor(Math.random() * others.length)] : '无';
  }

  // ---------- BOSS 词条：分组 + 规范化（与关卡词缀完全分开） ----------
  function bossAffixGroups() {
    const g = (cfg() && cfg().bossAffix && cfg().bossAffix.groups) || {};
    const A = Array.isArray(g.A) && g.A.length ? g.A.slice() : ['狂暴', '破甲'];
    const B = Array.isArray(g.B) && g.B.length ? g.B.slice() : ['回血', '减疗', '召小怪'];
    return { A, B };
  }
  function bossAffixGroupOf(word) {
    const g = bossAffixGroups();
    if (g.A.includes(word)) return 'A';
    if (g.B.includes(word)) return 'B';
    return '';
  }
  // 规范化：只留合法词条、同组最多 1 条、最多 2 条（存档被手改也污染不了规则）
  function sanitizeBossAffixes(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = { A: false, B: false };
    raw.forEach((w) => {
      const s = String(w == null ? '' : w).trim();
      if (!s || out.includes(s)) return;
      const g = bossAffixGroupOf(s);
      if (!g || seen[g]) return;
      seen[g] = true;
      out.push(s);
    });
    return out.slice(0, 2);
  }

  function normalizeName(raw) {    let name = String(raw == null ? '' : raw).trim();
    if (!name) name = DEFAULT_PLAYER_NAME;
    return Array.from(name).slice(0, 12).join('');
  }

  // ---------- 角色盲盒 ----------
  const Characters = {
    list() {
      return Object.keys(cfg().characters || {});
    },
    def(id) {
      const all = cfg().characters || {};
      const key = all[id] ? id : cfg().defaultCharacterId;
      return all[key] || {
        baseAtk: 12,
        baseHp: 80,
        intervalSec: 1.0,
        healRatio: 0.08,
        passive: '',
        rarity: 'normal',
        color: '#e8d19a',
        desc: ''
      };
    },
    idOf(def) {
      const all = cfg().characters || {};
      const found = Object.keys(all).find((k) => all[k] === def);
      return found || cfg().defaultCharacterId;
    },
    // 当前角色（没有 state 时给默认）
    currentId() {
      const id = RPG.state && RPG.state.characterId;
      return (cfg().characters || {})[id] ? id : cfg().defaultCharacterId;
    },
    currentDef() {
      return Characters.def(Characters.currentId());
    },
    isRare(id) {
      return Characters.def(id).rarity === 'rare';
    },
    // 按 weight 抽取（隐龙 1%）
    roll() {
      const all = cfg().characters || {};
      const ids = Object.keys(all);
      if (!ids.length) return cfg().defaultCharacterId;
      const total = ids.reduce((a, k) => a + Math.max(0, num(all[k].weight, 0)), 0);
      if (total <= 0) return ids[0];
      let r = Math.random() * total;
      for (const k of ids) {
        r -= Math.max(0, num(all[k].weight, 0));
        if (r <= 0) return k;
      }
      return ids[ids.length - 1];
    },
    // 已有合法角色就永久保留；没有（新档）才抽一次
    ensure(state) {
      const s = state || RPG.state;
      if (!s) return cfg().defaultCharacterId;
      const all = cfg().characters || {};
      if (s.characterId && all[s.characterId]) return s.characterId;
      s.characterId = Characters.roll();
      return s.characterId;
    },
    name(state) {
      const s = state || RPG.state;
      return (s && s.characterId) || cfg().defaultCharacterId;
    },
    color(state) {
      return Characters.def(Characters.name(state)).color;
    }
  };

  // ---------- 玩家基础属性（角色 1 级初始面板 + 每级固定成长） ----------
  const Stats = {
    xpFor(level) {
      const c = cfg();
      const lv = Math.max(1, Math.floor(num(level, 1)) || 1);
      // 升级经验 = expBase × (expGrowth ^ 当前等级)，向上取整
      return Math.max(1, Math.ceil(num(c.expBase, 50) * Math.pow(num(c.expGrowth, 1.08), lv)));
    },
    // 最大生命 = 角色初始血 + hpPerLevel × (等级 - 1) + 套装加成
    maxHpFor(level, charId) {
      const lv = Math.max(1, Math.floor(num(level, 1)) || 1);
      const def = Characters.def(charId || Characters.currentId());
      const c = cfg();
      const bonus = RPG.Inventory ? RPG.Inventory.equipBonus().hp : 0;
      const base = num(def.baseHp, 80) + num(c.hpPerLevel, 8) * (lv - 1) + bonus;
      return Math.max(1, Math.floor(base));
    },
    // 最大 SP（技能资源）：1 级 spBase，每级 +spPerLevel，再加套装加成
    maxSpFor(level) {
      const c = cfg();
      const lv = Math.max(1, Math.floor(num(level, 1)) || 1);
      const bonus = RPG.Inventory ? RPG.Inventory.equipBonus().sp : 0;
      return Math.max(1, Math.floor(num(c.spBase, 60) + num(c.spPerLevel, 4) * (lv - 1) + bonus));
    },
    // 战力 = 等级 × 10 + 最大血量 + 攻击 ×2 + 最大 SP ×1（套装加成实时计入）
    powerFor(level) {
      return Math.floor(num(level, 0)) * 10 + Stats.maxHpFor(level) + Stats.atkFor(level) * 2 + Stats.maxSpFor(level);
    },
    // 攻击力 = 角色初始攻 + atkPerLevel × (等级 - 1) + 套装加成
    atkFor(level, charId) {
      const lv = Math.max(1, Math.floor(num(level, 1)) || 1);
      const def = Characters.def(charId || Characters.currentId());
      const c = cfg();
      const bonus = RPG.Inventory ? RPG.Inventory.equipBonus().atk : 0;
      const base = num(def.baseAtk, 12) + num(c.atkPerLevel, 2) * (lv - 1) + bonus;
      return Math.max(1, Math.floor(base));
    },
    // 自身攻击间隔（毫秒）：角色的基础间隔 × 迅击被动
    attackIntervalFor(charId) {
      const c = cfg();
      const def = Characters.def(charId || Characters.currentId());
      const sec = Math.max(0.2, num(def.intervalSec, num(c.heroAttackIntervalSec, 1.0)));
      const mult = def.passive === 'swift' ? num(c.swiftHeroIntervalMult, 0.9) : 1;
      return Math.max(200, Math.round(sec * 1000 * mult));
    },
    // 受到伤害的减免倍率（铁甲【坚甲】：0.9；流血不吃这个减免）
    damageTakenMult(charId) {
      const def = Characters.def(charId || Characters.currentId());
      if (def.passive !== 'guard') return 1;
      return num(cfg().guardDamageTakenMult, 0.9);
    },
    // 命中吸血比例（岐医【愈心】：0.10，其他角色 0）
    lifestealRatio(charId) {
      const def = Characters.def(charId || Characters.currentId());
      return def.passive === 'lifesteal' ? num(def.lifestealRatio, 0.10) : 0;
    },
    // 击杀回血：最大血量的比例（各角色不同，隐龙额外保留特性字段）
    killHealFor(level, charId) {
      const maxHp = Stats.maxHpFor(level, charId);
      const ratio = num(Characters.def(charId || Characters.currentId()).healRatio, 0.08);
      return Math.max(1, Math.floor(maxHp * ratio));
    },
    // 兼容旧调用（离线 / AI 用）
    enemyAtkFor(level) {
      return Stage.monsterAtk(stageOf(RPG.state));
    },
    enemyHitFor(level) {
      return Stage.monsterHit(stageOf(RPG.state));
    },
    xpPerKill() {
      return Stage.monsterRewards(stageOf(RPG.state)).exp;
    },
    goldPerKill() {
      return Stage.monsterRewards(stageOf(RPG.state)).gold;
    },
    // ---------- 等级上限 / 经验分配 ----------
    // 等级上限 = 当前关卡 + levelCapOffset（默认 +3）：
    // 挂机只能把等级顶到「本关 +3」，想继续升级必须推关，这样等级永远追着关卡走
    levelCap(state) {
      const s = state || RPG.state;
      const c = cfg();
      const stage = s ? Math.max(1, Math.floor(num(s.currentStage, 1)) || 1) : 1;
      return stage + Math.max(0, Math.floor(num(c.levelCapOffset, 3)));
    },
    // 单杀经验 = 升到下一级所需经验的 killExpRatio（默认 6%，约 17 只升一级）
    killExp(level) {
      const c = cfg();
      return Math.max(1, Math.ceil(Stats.xpFor(level) * num(c.killExpRatio, 0.06)));
    },
    // 副本内其它经验来源（通关 / BOSS）同样按「当前等级需求」的比例给，
    // 这样经验与升级需求同步增长，后期不会出现「杀一万只升一级」
    ratioExp(level, ratio) {
      return Math.max(1, Math.ceil(Stats.xpFor(level) * num(ratio, 0.1)));
    }
  };

  // ---------- 关卡：对数成长 / 推荐战力 / 词缀 / 奖励 / 死亡惩罚 ----------
  const Stage = {
    // 四条对数倍率
    rates(stage) {
      const c = cfg();
      const l = lnStage(stage);
      return {
        reward: 1 + num(c.rewardLogCoeff, 0.3) * l,
        hp: 1 + num(c.hpLogCoeff, 0.35) * l,
        atk: 1 + num(c.atkLogCoeff, 0.4) * l,
        speed: 1 + num(c.speedLogCoeff, 0.15) * l
      };
    },
    // 单只怪的「计划挨刀数」（≈击杀秒数，默认 1 刀/秒），随关卡 ×1.05 增长，封顶 hitCap
    plannedHits(stage) {
      const c = cfg();
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      const raw = num(c.hitBase, 2) * Math.pow(num(c.hitGrowth, 1.05), s - 1);
      return Math.max(1, Math.min(Math.floor(num(c.hitCap, 12)), Math.round(raw)));
    },
    // 单关目标时长（秒）：stageTimeBaseSec × stageTimeGrowth^(关卡-1)，封顶 stageTimeCapSec
    stageSeconds(stage) {
      const c = cfg();
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      const raw = num(c.stageTimeBaseSec, 330) * Math.pow(num(c.stageTimeGrowth, 1.2), s - 1);
      return Math.min(Math.max(1, num(c.stageTimeCapSec, 108000)), raw);
    },
    // 每关击杀目标 = 目标时长 / 单只挨刀数（= 一关的时间由「只数 × 每只几刀」分摊）
    // 只数只允许「单调不回落」：某关挨刀数 +1 时，直接相除算出来的只数会掉一截（第 6/13/18/22/26/29/31 关），
    // 侧栏上就会出现「第 33 关比第 32 关还少」，容易被误会成数值写错。
    // 所以取 1..s 的原始值的最大值：只数一路只涨不跌，多出来的少许时间就摊到这一关上（封顶后恒为 12000 只 × 10 刀 = 33 小时）。
    killTarget(stage) {
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      const cap = Math.max(1, Math.floor(num(cfg().maxKillPerStage, 20000)));
      // BOSS 关：先清波次小怪（占总时长的 bossWaveTimeRatio），清满才解锁「挑战 BOSS」
      if (Stage.isBossStage(s)) {
        const raw = (Stage.stageSeconds(s) * num(cfg().bossWaveTimeRatio, 0.45)) / Stage.plannedHits(s);
        return Math.min(cap, Math.max(1, Math.round(raw)));
      }
      let best = 0;
      for (let k = 1; k <= s; k += 1) {
        if (Stage.isBossStage(k)) continue;
        const raw = Stage.stageSeconds(k) / Stage.plannedHits(k);
        const val = Math.min(cap, Math.max(1, Math.round(raw)));
        if (val > best) best = val;
      }
      return Math.max(1, best);
    },
    // BOSS 关的「清波次」进度：第几波 / 共几波（非 BOSS 关返回 null）
    waveInfo(state) {
      const s = state || RPG.state;
      if (!s) return null;
      const stage = stageOf(s);
      if (!Stage.isBossStage(stage)) return null;
      const count = Math.max(1, Math.floor(num(cfg().bossWaveCount, 3)));
      const req = Stage.killTarget(stage);
      const progress = Math.max(0, Math.min(req, Math.floor(num(s.stageKillProgress, 0)) || 0));
      const per = Math.max(1, Math.ceil(req / count));
      const wave = progress >= req ? count : Math.min(count, Math.floor(progress / per) + 1);
      return { count, per, wave, progress, required: req, cleared: progress >= req };
    },
    isBossStage(stage) {
      const every = Math.max(1, Math.floor(num(cfg().bossSpawnInterval, 10)) || 10);
      return (Math.max(1, Math.floor(num(stage, 1)) || 1) % every) === 0;
    },
    // 怪物血量：按「等级 = 关卡 + 3 时的玩家攻击」× 计划挨刀数 × 装备余量推出来，
    // 这样每只怪的击杀时间就落在计划内（装备越好，挨刀数越少，关卡会略快）
    monsterHp(stage) {
      const c = cfg();
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      const lv = s + Math.max(0, Math.floor(num(c.levelCapOffset, 3)));
      const atkDesign = num(c.baseHeroAtk, 13) + num(c.atkPerLevel, 2) * (lv - 1);
      return Math.max(1, Math.round(atkDesign * Stage.plannedHits(s) * num(c.hpGearAllowance, 1.15)));
    },
    // 怪物攻击：怪越耐打（挨刀越多）攻击就越低，保证「每次击杀期间挨到的伤害」和旧版持平
    monsterAtk(stage) {
      const c = cfg();
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      const base = num(c.baseMonsterAtk, 8) * Stage.rates(s).atk;
      const h = Stage.plannedHits(s);
      return Math.max(1, Math.round(base * (2 / h)));
    },
    // 间隔 = base / speedMult，并且不低于 minMonsterInterval
    monsterInterval(stage) {
      const c = cfg();
      const raw = num(c.baseMonsterInterval, 1200) / Stage.rates(stage).speed;
      return Math.max(Math.floor(num(c.minMonsterInterval, 300)), Math.round(raw));
    },
    monsterHit(stage) {
      return Stage.monsterAtk(stage) + randInt(0, Math.max(0, Math.floor(num(cfg().monsterAtkVariance, 0))));
    },
    // 推荐战力：base + coeff * s * ln(s)
    recommendPower(stage) {
      const c = cfg();
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      return Math.max(1, Math.round(num(c.baseSuggestPower, 30) + num(c.suggestPowerCoeff, 25) * s * Math.log(s)));
    },
    bossHp(stage) {
      return Math.max(1, Math.round(Stage.monsterHp(stage) * num(cfg().bossHpMult, 4.5)));
    },
    bossAtk(stage) {
      return Math.max(1, Math.round(Stage.monsterAtk(stage) * num(cfg().bossAtkMult, 3)));
    },
    bossInterval(stage) {
      return Stage.monsterInterval(stage);
    },
    bossHit(stage) {
      return Stage.bossAtk(stage) + randInt(0, Math.max(0, Math.floor(num(cfg().monsterAtkVariance, 0))));
    },
    // BOSS 推荐战力：跟随 BOSS 攻击/血量倍率一起放大（取两者的平均值作为放大系数）
    bossRecommendPower(stage) {
      const c = cfg();
      const k = (num(c.bossHpMult, 4.5) + num(c.bossAtkMult, 3)) / 2;
      return Math.round(Stage.recommendPower(stage) * k);
    },
    // ---------- 词缀：实际战斗修正 ----------
    // 本关词缀（存档里那份，切关时会被重滚）
    affixOf(state) {
      const s = state || RPG.state;
      return sanitizeAffix(s && s.stageAffix);
    },    // 狂暴：本关所有怪物（含 BOSS）攻击力倍率；其他词缀不动攻击
    monsterAtkMult(affix) {
      return affix === '狂暴' ? num(cfg().berserkAtkMult, 1.4) : 1;
    },
    // 迅捷：本关所有怪物攻击间隔倍率（<1 = 出手更快，且不低于 minMonsterInterval）
    monsterIntervalMult(affix) {
      return affix === '迅捷' ? num(cfg().swiftIntervalMult, 0.6) : 1;
    },
    // 枯败：命中附加流血（每秒扣一定比例最大血量，持续 N 秒，不吃减伤）
    bleedInfo(level) {
      const c = cfg();
      const maxHp = Stats.maxHpFor(level == null ? (RPG.state && RPG.state.level) || 1 : level);
      return {
        active: Stage.affixOf() === '枯败',
        dps: Math.max(1, Math.round(maxHp * num(c.bleedMaxHpRatio, 0.05))),
        seconds: Math.max(1, Math.floor(num(c.bleedDurationSec, 3)))
      };
    },
    // ---------- BOSS 词条（A 组进攻压力 / B 组机制资源，组内互斥） ----------
    // 该关 BOSS 的词条（存档里那份；非 BOSS 关恒为空数组）
    bossAffixOf(state) {
      const s = state || RPG.state;
      if (!s || !Stage.isBossStage(stageOf(s))) return [];
      return sanitizeBossAffixes(s.bossAffixes);
    },
    // 抽词条：20 的倍数必出；其余 BOSS 关按 0.05 + stage/2000（上限 35%）
    // 出了词条再判单/双：70% 单词条（5 条等概率），30% 双词条（A 组 1 条 + B 组 1 条，绝不同组）
    rollBossAffixes(stage) {
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      if (!Stage.isBossStage(s)) return [];
      const c = cfg().bossAffix || {};
      const every = Math.max(1, Math.floor(num(c.guardEvery, 20)) || 20);
      const forced = s % every === 0;
      if (!forced && Math.random() >= Stage.bossAffixChance(s)) return [];
      const g = bossAffixGroups();
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const double = Math.random() < Math.max(0, Math.min(1, num(c.doubleChance, 0.3)));
      if (double) return [pick(g.A), pick(g.B)];
      return [pick(g.A.concat(g.B))];
    },
    // 触发概率（不含 20 倍数强制）
    bossAffixChance(stage) {
      const c = cfg().bossAffix || {};
      const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
      const cap = Math.max(0, Math.min(1, num(c.chanceCap, 0.35)));
      return Math.min(cap, Math.max(0, num(c.baseChance, 0.05) + s * num(c.perStage, 0.0005)));
    },
    // 词条 → 强度/奖励倍率（单词条 ×1.15/×1.2，双词条 ×1.25/×1.35）
    bossAffixBonus(list) {
      const c = cfg().bossAffix || {};
      const n = Array.isArray(list) ? list.length : 0;
      if (n <= 0) return { count: 0, powerMult: 1, rewardMult: 1 };
      if (n >= 2)
        return {
          count: 2,
          powerMult: num(c.doublePowerMult, 1.25),
          rewardMult: num(c.doubleRewardMult, 1.35)
        };
      return {
        count: 1,
        powerMult: num(c.singlePowerMult, 1.15),
        rewardMult: num(c.singleRewardMult, 1.2)
      };
    },
    // 当前正在 BOSS 战里生效的词条（战斗场景在开打时同步一份到 battle.activeBossAffixes）
    activeBossAffixes() {
      const b = RPG.battle;
      return b && b.bossFight && Array.isArray(b.activeBossAffixes) ? b.activeBossAffixes : [];
    },
    // 减疗：BOSS 战里带「减疗」词条时，勇者的一切治疗量打折
    healMult() {
      const c = cfg().bossAffix || {};
      return Stage.activeBossAffixes().includes('减疗') ? num(c.antiHealMult, 0.5) : 1;
    },
    // 破甲：BOSS 命中勇者的伤害放大
    bossTakenMult() {
      const c = cfg().bossAffix || {};
      return Stage.activeBossAffixes().includes('破甲') ? num(c.armorBreakTakenMult, 1.25) : 1;
    },
    // ---------- 等级匹配衰减 ----------
    // 关卡匹配等级：由本关「推荐战力」反推出来的适配等级（战力 ≈ 等级×10 + 血量上限）
    matchLevel(stage) {
      const target = Stage.recommendPower(stage);
      let lo = 1;
      let hi = 9999;
      while (lo < hi) {
        const mid = Math.floor((lo + hi + 1) / 2);
        if (Stats.powerFor(mid) <= target) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    },
    // 经验衰减倍率：等级高于匹配等级时 per 每级 -4%，最低 expDecayMin(0.2)；不高则不衰减
    expMult(state) {
      const s = state || RPG.state;
      if (!s) return 1;
      const c = cfg();
      const lv = Math.max(1, Math.floor(num(s.level, 1)) || 1);
      const match = Stage.matchLevel(stageOf(s));
      const over = lv - match;
      if (over <= 0) return 1;
      const per = num(c.expDecayPerLevel, 0.04);
      const floor = num(c.expDecayMin, 0.2);
      return Math.max(floor, Math.min(1, 1 - per * over));
    },
    // 单只小怪收益（顺序固定：基础 → 贫瘠 → 隐龙 → 经验衰减 → 向下取整）
    monsterRewards(stage, opts) {
      const c = cfg();
      const o = opts || {};
      const affix = o.affix != null ? o.affix : sanitizeAffix(RPG.state && RPG.state.stageAffix);
      const charId = o.charId || Characters.currentId();
      const r = Stage.rates(stage).reward;
      const s = o.state || RPG.state;
      const lv = s ? Math.max(1, Math.floor(num(s.level, 1)) || 1) : 1;
      // 经验改成「按当前等级需求的比例」：和升级需求同步增长，不会出现后期杀几万只升一级
      let exp = Stats.killExp(lv);
      // 金币按「击杀耗时」折算：一只怪要挨 h 刀就给 (h/2) 倍基础金币，
      // 这样「每分钟金币」和旧版持平，不会因为一关只数暴涨而让强化瞬间点满
      const hitFactor = Stage.plannedHits(stage) / 2;
      let gold = num(c.baseGold, 6) * r * hitFactor;
      if (affix === '贫瘠') gold *= num(c.barrenGoldMult, 0.7);
      const def = Characters.def(charId);
      if (def.trait === 'dragonSync') gold *= 1 + num(c.dragonExtraGoldRate, 0.12);
      // 经验衰减只作用于经验，金币完全不受影响
      const xm = o.expMult != null ? num(o.expMult, 1) : Stage.expMult(o.state || RPG.state);
      exp *= xm;
      return {
        exp: Math.max(1, Math.floor(exp)),
        gold: Math.max(1, Math.floor(gold))
      };
    },
    // 本关"一轮"总金币（死亡惩罚的扣除上限）：
    // 普通关 = 单只最终金币 × killTarget；BOSS 关 = 清波次阶段的小怪总金币
    roundGold(stage, opts) {
      const target = Stage.killTarget(stage);
      if (target <= 0) {
        return Stage.isBossStage(stage) ? Stage.bossRewards(stage, opts).gold : 0;
      }
      return Stage.monsterRewards(stage, opts).gold * target;
    },
    // 通关一次性奖励：金币只能从击杀怪物拿，所以这里只给经验（经验同样吃衰减）
    clearRewards(stage, opts) {
      const c = cfg();
      const o = opts || {};
      const s = o.state || RPG.state;
      const lv = s ? Math.max(1, Math.floor(num(s.level, 1)) || 1) : 1;
      const xm = o.expMult != null ? num(o.expMult, 1) : Stage.expMult(o.state || RPG.state);
      return {
        exp: Math.max(1, Math.floor(Stats.ratioExp(lv, num(c.clearExpRatio, 0.25)) * xm)),
        gold: 0
      };
    },
    // BOSS 击杀奖励（同样走贫瘠 / 隐龙 / 经验衰减修正）
    bossRewards(stage, opts) {
      const c = cfg();
      const o = opts || {};
      const affix = o.affix != null ? o.affix : sanitizeAffix(RPG.state && RPG.state.stageAffix);
      const charId = o.charId || Characters.currentId();
      const r = Stage.rates(stage).reward;
      const s = o.state || RPG.state;
      const lv = s ? Math.max(1, Math.floor(num(s.level, 1)) || 1) : 1;
      let exp = Stats.ratioExp(lv, num(c.bossExpRatio, 0.7));
      let gold = num(c.baseBossGold, 120) * r;
      if (affix === '贫瘠') gold *= num(c.barrenGoldMult, 0.7);
      if (Characters.def(charId).trait === 'dragonSync') gold *= 1 + num(c.dragonExtraGoldRate, 0.12);
      // BOSS 词条奖励：单词条 ×1.2 / 双词条 ×1.35（金币与经验同倍率）
      const bossAffixes = o.bossAffixes != null ? o.bossAffixes : Stage.bossAffixOf(o.state || RPG.state);
      const bm = Stage.bossAffixBonus(bossAffixes).rewardMult;
      exp *= bm;
      gold *= bm;
      const xm = o.expMult != null ? num(o.expMult, 1) : Stage.expMult(o.state || RPG.state);
      exp *= xm;
      return {
        exp: Math.max(1, Math.floor(exp)),
        gold: Math.max(1, Math.floor(gold))
      };
    },
    // 死亡惩罚：按比例扣当前持有金币，上限 = 本关一轮总金币，算出来 <1 就不扣
    deathPenalty(state, isBoss) {
      const s = state || RPG.state;
      if (!s) return 0;
      const c = cfg();
      const rate = isBoss ? num(c.deathPenaltyBossRate, 0.05) : num(c.deathPenaltyNormalRate, 0.01);
      const gold = Math.max(0, Math.floor(num(s.gold, 0)));
      let amount = Math.floor(gold * rate);
      const cap = Stage.roundGold(stageOf(s));
      if (cap > 0) amount = Math.min(amount, cap);
      return amount >= 1 ? amount : 0;
    },
    // 统一快照：HUD / AI / 战斗场景都读这一份
    info(state) {
      const s = state || RPG.state || {};
      const stage = stageOf(s);
      const rates = Stage.rates(stage);
      const req = Stage.killTarget(stage);
      const progress = req > 0 ? Math.max(0, Math.min(req, Math.floor(num(s.stageKillProgress, 0)) || 0)) : 0;
      const isBoss = Stage.isBossStage(stage);
      const affix = sanitizeAffix(s.stageAffix);
      const xm = Stage.expMult(s);
      const rewards = Stage.monsterRewards(stage, { affix, charId: s.characterId, expMult: xm, state: s });
      // 词缀战斗修正：狂暴拉攻击、迅捷压间隔（BOSS 与普通怪同规则）
      const atkMult = Stage.monsterAtkMult(affix);
      const itvMult = Stage.monsterIntervalMult(affix);
      const monAtk = Math.max(1, Math.round(Stage.monsterAtk(stage) * atkMult));
      // BOSS 词条：单词条 ×1.15 / 双词条 ×1.25（血量、攻击、推荐战力一起放大）
      const bossAffixes = Stage.bossAffixOf(s);
      const bossBonus = Stage.bossAffixBonus(bossAffixes);
      const bossBerserk = bossAffixes.includes('狂暴') ? num((cfg().bossAffix || {}).berserkAtkMult, 1.3) : 1;
      const bossAtk = Math.max(1, Math.round(Stage.bossAtk(stage) * atkMult * bossBonus.powerMult * bossBerserk));
      const bossHp = Math.max(1, Math.round(Stage.bossHp(stage) * bossBonus.powerMult));
      const monItv = Math.max(Math.floor(num(cfg().minMonsterInterval, 300)), Math.round(Stage.monsterInterval(stage) * itvMult));
      const bleed = Stage.bleedInfo(s.level);
      return {
        stage,
        killRequired: req,
        killProgress: progress,
        cleared: req <= 0 ? true : progress >= req, // BOSS 关：清波次（killTarget=波次总只数）满了才解锁挑战
        isBoss,
        affix,
        bossAffixes, // BOSS 词条数组：0 / 1 / 2 条（非 BOSS 关恒为 []）
        bossAffixMultipliers: { power: bossBonus.powerMult, reward: bossBonus.rewardMult },
        rateReward: rates.reward,
        rateHp: rates.hp,
        rateAtk: rates.atk,
        rateSpeed: rates.speed,
        recommendPower: Stage.recommendPower(stage),
        bossRecommendPower: Math.round(Stage.bossRecommendPower(stage) * bossBonus.powerMult),
        heroPower: Stats.powerFor(s.level),
        matchLevel: Stage.matchLevel(stage), // 关卡匹配等级（经验衰减用）
        expMult: xm, // 当前经验衰减倍率（1 = 不衰减）
        bleed, // 枯败流血参数：{ active, dps, seconds }
        roundGold: req > 0 ? rewards.gold * req : 0,
        perKill: rewards,
        monster: {
          atk: monAtk,
          hp: Stage.monsterHp(stage),
          interval: monItv
        },
        boss: {
          atk: bossAtk,
          hp: bossHp,
          interval: monItv,
          recommendPower: Math.round(Stage.bossRecommendPower(stage) * bossBonus.powerMult)
        }
      };
    },
    // 击杀一只小怪 → 进度 +1（封顶在 killTarget）
    addKillProgress(state, n) {
      const s = state || RPG.state;
      const req = Stage.killTarget(stageOf(s));
      if (!s || req <= 0) return { progress: 0, required: req, cleared: true };
      const add = Math.max(1, Math.floor(num(n, 1)) || 1);
      s.stageKillProgress = Math.min(req, Math.max(0, Math.floor(num(s.stageKillProgress, 0)) || 0) + add);
      return { progress: s.stageKillProgress, required: req, cleared: s.stageKillProgress >= req };
    },
    // 通关：发一次性奖励 → 关卡 +1 → 进度归零 → 重新滚词缀
    advance(state) {
      const s = state || RPG.state;
      if (!s) return null;
      const from = stageOf(s);
      const bonus = Stage.clearRewards(from, { state: s });
      s.gold += bonus.gold;
      s.xp += bonus.exp;
      s.currentStage = from + 1;
      s.stageKillProgress = 0;
      s.stageAffix = rollAffix();
      s.bossAffixes = Stage.rollBossAffixes(s.currentStage);
      const ups = levelUp(s);
      if (RPG.saveNow) RPG.saveNow();
      return {
        from,
        to: s.currentStage,
        bonusGold: bonus.gold,
        bonusXp: bonus.exp,
        ups,
        affix: s.stageAffix,
        bossAffixes: s.bossAffixes
      };
    },
    // 组队同步：直接跳到指定关卡（不结算奖励），并重滚词缀 + 清零进度
    jumpTo(state, stage, opts) {
      const s = state || RPG.state;
      if (!s) return null;
      const target = Math.max(1, Math.floor(Number(stage) || 1));
      s.currentStage = target;
      // 组队跳到更低的关卡时，等级也要压回「新关卡 + 3」，不能带着高等级回头碾压
      const capLv = Stats.levelCap(s);
      if (s.level > capLv) {
        s.level = capLv;
        s.xp = 0;
        s.hp = Math.min(Math.max(1, Number(s.hp) || 1), Stats.maxHpFor(s.level));
        s.sp = Math.min(Math.max(0, Number(s.sp) || 0), Stats.maxSpFor(s.level));
      }
      s.stageKillProgress = 0;
      s.stageAffix = (opts && opts.affix) || rollAffix();
      // 组队同步关卡时词条由主机广播带动；没带就按目标关自己滚一次
      s.bossAffixes =
        opts && Array.isArray(opts.bossAffixes) ? sanitizeBossAffixes(opts.bossAffixes) : Stage.rollBossAffixes(target);
      if (RPG.saveNow) RPG.saveNow();
      return { stage: s.currentStage, affix: s.stageAffix, bossAffixes: s.bossAffixes };
    }
  };

  function fresh(now, forcedChar) {
    const allChars = cfg().characters || {};
    // 防刷：本机第一次抽到的角色存在时，删档重建也沿用它，隐藏角色不会被重抽
    const characterId = forcedChar && allChars[forcedChar] ? forcedChar : Characters.roll();
    const maxHp = Stats.maxHpFor(1, characterId);
    return {
      level: 1,
      xp: 0,
      gold: 0,
      kills: 0,
      hp: maxHp,
      startedAt: now,
      lastSave: now,
      lastQuitTime: 0,
      playerName: DEFAULT_PLAYER_NAME,
      characterId, // 盲盒角色：抽到就永久锁定
      sp: Stats.maxSpFor(1),
      inventory: [{ type: 'hp', count: Math.max(0, Math.floor(num(cfg().potionStartCount, 3))) }],
      equippedSet: '',
      currentStage: 1,
      stageKillProgress: 0,
      stagePaceV3: true, // 新档直接标记为「已经是新节奏」，不再走老档进度迁移
      stageAffix: '无',
      bossAffixes: [], // BOSS 词条（第 1 关不是 BOSS 关）
      aiApiKey: String((cfg().ai && cfg().ai.apiKey) || ''),
      aiModelEndpoint: String((cfg().ai && cfg().ai.modelEndpoint) || ''),
      aiModelName: String((cfg().ai && cfg().ai.modelName) || '')
    };
  }

  function sanitize(raw, opts) {
    const forcedChar = (opts && opts.forcedCharacter) || '';
    if (!raw || typeof raw !== 'object') return fresh(Date.now(), forcedChar);
    const now = Date.now();
    // 等级上限 = 当前关卡 + levelCapOffset：老档（挂机升过头）载入时直接压回上限，
    // 之后想再升级只能推关（见 Stats.levelCap / levelUp）
    const rawStage = Math.max(1, Math.floor(num(raw.currentStage, 1)) || 1);
    const capLv = rawStage + Math.max(0, Math.floor(num(cfg().levelCapOffset, 3)));
    const level = Math.max(1, Math.min(capLv, Math.floor(num(raw.level, 1)) || 1));
    // 角色：存档里有合法 characterId 就永久沿用，否则此刻抽一次并锁定
    const all = cfg().characters || {};
    const characterId =
      raw.characterId && all[raw.characterId]
        ? raw.characterId
        : forcedChar && all[forcedChar]
          ? forcedChar
          : Characters.roll();
    // 装备：只要品级合法就沿用（先定装备，maxHp 才能算上加成）
    const equippedSet = raw.equippedSet && setTier(raw.equippedSet) ? String(raw.equippedSet) : '';
    const eqBaseRaw = raw.equippedSetBase || {};
    const stageForBase = Math.max(1, Math.floor(num(raw.currentStage, 1)) || 1);
    const eqDefBase = setBaseForStage(stageForBase);
    const eqTier = equippedSet ? setTier(equippedSet) : null;
    const equippedSetBase = equippedSet
      ? {
          atk: Math.max(0, Math.floor(num(eqBaseRaw.atk, eqDefBase.baseAtk))),
          hp: Math.max(0, Math.floor(num(eqBaseRaw.hp, eqDefBase.baseHp))),
          sp: Math.max(0, Math.floor(num(eqBaseRaw.sp, eqDefBase.baseSp))),
          lv: Math.max(
            0,
            Math.min(
              Math.floor(num((cfg().equipUpgrade || {}).maxLv, 15)),
              Math.floor(num(eqBaseRaw.lv, 0))
            )
          )
        }
      : null;
    // 存档净化时 RPG.state 还没就位，这里直接按品级倍率算装备加成
    const eqMult =
      equippedSet && equippedSetBase
        ? num(setTier(equippedSet).mult, 1) *
          (1 + num((cfg().equipUpgrade || {}).ratePerLv, 0.06) * num(equippedSetBase.lv, 0))
        : 0;
    const eqBonus = equippedSetBase
      ? {
          atk: Math.floor(num(equippedSetBase.atk, 0) * eqMult),
          hp: Math.floor(num(equippedSetBase.hp, 0) * eqMult),
          sp: Math.floor(num(equippedSetBase.sp, 0) * eqMult)
        }
      : { atk: 0, hp: 0, sp: 0 };
    const c = cfg();
    const defChar = Characters.def(characterId);
    const maxHp = Math.max(
      1,
      Math.floor(num(defChar.baseHp, 80) + num(c.hpPerLevel, 8) * (level - 1) + eqBonus.hp)
    );
    let hp = Number.isFinite(Number(raw.hp)) ? Math.max(0, Math.min(maxHp, Number(raw.hp))) : maxHp;
    if (hp <= 0) hp = Math.floor(maxHp * 0.7);
    const maxSp = Math.max(1, Math.floor(num(c.spBase, 60) + num(c.spPerLevel, 4) * (level - 1) + eqBonus.sp));
    // 背包净化：药品按堆叠上限拆格、套装按品级校验；老存档的 potionCount 迁成红瓶
    const inv = [];
    const pushPotion = (type, n) => {
      let left = Math.max(0, Math.floor(num(n, 0)));
      while (left > 0 && inv.length < INV_SIZE()) {
        const put = Math.min(left, STACK_MAX());
        inv.push({ type, count: put });
        left -= put;
      }
    };
    if (Array.isArray(raw.inventory)) {
      raw.inventory.forEach((it) => {
        if (!it || inv.length >= INV_SIZE()) return;
        if (it.type === 'hp' || it.type === 'sp') {
          const n = Math.max(0, Math.floor(num(it.count, 0)));
          if (n > 0) pushPotion(it.type, n);
        } else if (it.type === 'set' && setTier(it.setId)) {
          // 老档套装没有 base 字段：用当时的品级平铺值兜底成「基础」，再按品级倍率还原
          const t = setTier(it.setId);
          const defBase = setBaseForStage(stageOf(raw));
          inv.push({
            type: 'set',
            setId: it.setId,
            count: 1,
            baseAtk: Math.max(0, Math.floor(num(it.baseAtk, num(t.atk, defBase.baseAtk) / num(t.mult, 1)))),
            baseHp: Math.max(0, Math.floor(num(it.baseHp, num(t.hp, defBase.baseHp) / num(t.mult, 1)))),
            baseSp: Math.max(0, Math.floor(num(it.baseSp, defBase.baseSp))),
            lv: Math.max(
              0,
              Math.min(
                Math.floor(num((cfg().equipUpgrade || {}).maxLv, 15)),
                Math.floor(num(it.lv, 0))
              )
            )
          });
        }
      });
    }
    if (!inv.length && Number.isFinite(Number(raw.potionCount))) {
      pushPotion('hp', Number(raw.potionCount)); // 老档迁移：血瓶 → 红瓶
    }
    if (!inv.length) pushPotion('hp', num(cfg().potionStartCount, 3));
    const stage = Math.max(1, Math.floor(num(raw.currentStage, 1)) || 1);
    // BOSS 词条：老档没有这个字段 → 按当前关补滚一次（20 的倍数必出）；已有则只做合法性清洗
    const bossAffixes = Array.isArray(raw.bossAffixes)
      ? sanitizeBossAffixes(raw.bossAffixes)
      : Stage.rollBossAffixes(stage);
    return {
      level,
      xp: Math.max(0, Math.floor(num(raw.xp, 0))),
      gold: Math.max(0, Math.floor(num(raw.gold, 0))),
      kills: Math.max(0, Math.floor(num(raw.kills, 0))),
      hp,
      sp: Math.max(0, Math.min(maxSp, Math.floor(num(raw.sp, maxSp)))),
      startedAt: num(raw.startedAt, now) || now,
      lastSave: num(raw.lastSave, now) || now,
      lastQuitTime: Math.max(0, num(raw.lastQuitTime, 0)),
      playerName: normalizeName(raw.playerName),
      characterId,
      // 关卡：无关卡上限（只保证 ≥1 的整数）
      currentStage: stage,
      // 关卡节奏 v2 迁移：老档的进度是按「旧目标 8~30 只」记的，
      // 已经打满的老档直接算作「本关已通关」（否则新目标变成几千只，会把已通关的人卡住）。
      // 只迁移一次（stagePaceV3 标记），之后进度就是正常的新进度，不会被反复拉满
      stageKillProgress: (() => {
        const rawProgress = Math.max(0, Math.floor(num(raw.stageKillProgress, 0)));
        const newTarget = Stage.killTarget(stage);
        if (newTarget <= 0) return 0;
        if (raw.stagePaceV3 !== true) {
          const legacyTarget = Math.min(30, Math.floor(8 + 6 * Math.log(Math.max(1, stage))));
          if (rawProgress > 0 && rawProgress >= legacyTarget) return newTarget;
        }
        return Math.min(rawProgress, newTarget);
      })(),
      stagePaceV3: true,
      stageAffix: sanitizeAffix(raw.stageAffix),
      bossAffixes,
      inventory: inv,
      equippedSet,
      equippedSetBase,
      aiApiKey: typeof raw.aiApiKey === 'string' ? raw.aiApiKey.trim() : String((cfg().ai && cfg().ai.apiKey) || ''),
      aiModelEndpoint:
        typeof raw.aiModelEndpoint === 'string' && raw.aiModelEndpoint.trim()
          ? raw.aiModelEndpoint.trim()
          : String((cfg().ai && cfg().ai.modelEndpoint) || ''),
      aiModelName:
        typeof raw.aiModelName === 'string' && raw.aiModelName.trim()
          ? raw.aiModelName.trim()
          : String((cfg().ai && cfg().ai.modelName) || '')
    };
  }

  // ---------- 背包：药品堆叠 + 套装单件 ----------
  // 统一物品类型：'hp'（红瓶）、'sp'（蓝瓶）、'set'（套装，单件占一格、不堆叠）
  const INV_SIZE = () => Math.max(1, Math.floor(num(cfg().inventorySize, 12)));
  const STACK_MAX = () => Math.max(1, Math.floor(num(cfg().potionStackMax, 10)));

  function slots(s) {
    const st = s || RPG.state;
    if (!st) return [];
    if (!Array.isArray(st.inventory)) st.inventory = [];
    return st.inventory;
  }
  function isPotion(type) {
    return type === 'hp' || type === 'sp';
  }
  function potionName(type) {
    return type === 'sp' ? '蓝瓶' : '红瓶';
  }
  // 套装品级表
  function setTiers() {
    const l = cfg() && cfg().setTiers;
    return Array.isArray(l) && l.length ? l : [];
  }
  function setTier(id) {
    return setTiers().find((t) => t.id === id) || null;
  }
  function setLabel(setId) {
    const t = setTier(setId);
    if (!t) return String(cfg().setSeriesName || '套装');
    return `${cfg().setSeriesName || '套装'}·${t.name}`;
  }
  function rollSetTier() {
    const list = setTiers();
    if (!list.length) return null;
    const total = list.reduce((a, t) => a + Math.max(0, num(t.weight, 0)), 0);
    if (total <= 0) return list[0];
    let r = Math.random() * total;
    for (const t of list) {
      r -= Math.max(0, num(t.weight, 0));
      if (r <= 0) return t;
    }
    return list[list.length - 1];
  }

  // 按权重表抽一个品级（BOSS 掉落 / 重铸用不同的权重表）
  function rollTierByWeights(weights, allowRed) {
    const list = setTiers();
    const w = weights || {};
    const usable = list.filter((t) => !(t.id === 'red' && !allowRed));
    const total = usable.reduce((a, t) => a + Math.max(0, num(w[t.id], 0)), 0);
    if (total <= 0) return usable[0] || list[0];
    let r = Math.random() * total;
    for (const t of usable) {
      r -= Math.max(0, num(w[t.id], 0));
      if (r <= 0) return t;
    }
    return usable[usable.length - 1];
  }

  // 套装基础数值：随关卡提升（1 关 = setBase×1，18 关 ≈ ×2.44）
  function setBaseForStage(stage) {
    const c = cfg();
    const s = Math.max(1, Math.floor(num(stage, 1)) || 1);
    const scale = 1 + num(c.setBaseScaleLogCoeff, 0.5) * Math.log(s);
    return {
      baseAtk: Math.max(1, Math.round(num(c.setBaseAtk, 6) * scale)),
      baseHp: Math.max(1, Math.round(num(c.setBaseHp, 30) * scale)),
      baseSp: Math.max(0, Math.round(num(c.setBaseSp, 10) * scale))
    };
  }

  // 一件套装的最终属性 = 基础 × 品级倍率 × 强化加成（Lv 叠加）
  function setStatsOf(item, lvOverride) {
    const t = item && item.type === 'set' ? setTier(item.setId) : null;
    if (!t) return { atk: 0, hp: 0, sp: 0, tier: null, lv: 0 };
    const c = cfg().equipUpgrade || {};
    const lv = Math.max(0, Math.floor(num(lvOverride != null ? lvOverride : item && item.lv, 0)));
    const m = num(t.mult, 1) * (1 + num(c.ratePerLv, 0.06) * lv);
    return {
      atk: Math.max(0, Math.floor(num(item.baseAtk, 0) * m)),
      hp: Math.max(0, Math.floor(num(item.baseHp, 0) * m)),
      sp: Math.max(0, Math.floor(num(item.baseSp, 0) * m)),
      tier: t,
      lv
    };
  }
  // 「谁更强」的比较口径：攻 ×4 + 血 ×1 + SP ×2（只看最终属性）
  function setScore(item) {
    const st = setStatsOf(item);
    return st.atk * 4 + st.hp * 1 + st.sp * 2;
  }
  function scoreOfStats(st) {
    return (st.atk || 0) * 4 + (st.hp || 0) * 1 + (st.sp || 0) * 2;
  }

  // 与「身上当前穿戴」比较：各属性涨幅 + 综合涨幅 + 星级
  // 星级（综合口径）：0~10% = ⭐ · 10~30% = ⭐⭐ · >30% = ⭐⭐⭐ · 不优于身上 = 0 星
  function setCompare(item) {
    const st = setStatsOf(item);
    const cur = Inventory.equippedStats();
    const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : a > 0 ? 100 : 0);
    if (!cur) {
      const any = st.atk + st.hp + st.sp > 0;
      return {
        cur: null,
        stats: st,
        atkPct: st.atk > 0 ? 100 : 0,
        hpPct: st.hp > 0 ? 100 : 0,
        spPct: st.sp > 0 ? 100 : 0,
        overall: any ? 100 : 0,
        stars: any ? 3 : 0
      };
    }
    const curScore = scoreOfStats(cur);
    const sScore = scoreOfStats(st);
    const overall = curScore > 0 ? Math.round(((sScore - curScore) / curScore) * 100) : sScore > 0 ? 100 : 0;
    return {
      cur,
      stats: st,
      atkPct: pct(st.atk, cur.atk),
      hpPct: pct(st.hp, cur.hp),
      spPct: pct(st.sp, cur.sp),
      overall,
      stars: overall >= 30 ? 3 : overall >= 10 ? 2 : overall > 0 ? 1 : 0
    };
  }

  const Inventory = {
    size() {
      return INV_SIZE();
    },
    list() {
      return slots();
    },
    used() {
      return slots().length;
    },
    free() {
      return Math.max(0, INV_SIZE() - slots().length);
    },
    isFull() {
      return slots().length >= INV_SIZE();
    },
    count(type) {
      return slots()
        .filter((it) => it && it.type === type)
        .reduce((a, it) => a + Math.max(0, Math.floor(num(it.count, 0))), 0);
    },
    // 加一个药品（自动堆叠）或一件套装（背包满时自动挤掉最低品级的套装）
    add(type, setId, base, stage) {
      const s = RPG.state;
      if (!s) return { ok: false, reason: 'no-state' };
      const arr = slots(s);
      if (isPotion(type)) {
        // 先找没堆满的同类型格子
        const stack = arr.find((it) => it && it.type === type && num(it.count, 0) < STACK_MAX());
        if (stack) {
          stack.count = Math.min(STACK_MAX(), Math.floor(num(stack.count, 0)) + 1);
          return { ok: true, stacked: true, slot: arr.indexOf(stack), count: stack.count };
        }
        // 药品堆满后新掉落直接消失（不挤套装）
        if (arr.length >= INV_SIZE()) return { ok: false, reason: 'bag-full' };
        arr.push({ type, count: 1 });
        return { ok: true, stacked: false, slot: arr.length - 1, count: 1 };
      }
      // 套装：一格一件，不堆叠
      const tier = setTier(setId) ? setId : (rollSetTier() || {}).id;
      if (!tier) return { ok: false, reason: 'no-set' };
      const b = base || setBaseForStage(stage == null ? stageOf(s) : stage);
      const item = { type: 'set', setId: tier, count: 1, baseAtk: b.baseAtk, baseHp: b.baseHp, baseSp: b.baseSp };
      // 拾取规则：背包满了 → 自动丢弃背包内品级最低的一件套装，腾格子
      let evicted = null;
      if (arr.length >= INV_SIZE()) evicted = Inventory.dropLowestSet();
      if (arr.length >= INV_SIZE()) return { ok: false, reason: 'bag-full' };
      arr.push(item);
      return { ok: true, stacked: false, slot: arr.length - 1, setId: tier, evicted };
    },
    // 消耗 1 个药品（从数量最多的那格扣）
    consume(type) {
      const arr = slots();
      const it = arr.find((x) => x && x.type === type && num(x.count, 0) > 0);
      if (!it) return false;
      it.count = Math.floor(num(it.count, 0)) - 1;
      if (it.count <= 0) arr.splice(arr.indexOf(it), 1);
      return true;
    },
    // 丢掉第 index 格（腾格子用）
    discard(index) {
      const arr = slots();
      const it = arr[index];
      if (!it) return { ok: false, reason: 'empty' };
      const name = it.type === 'set' ? setLabel(it.setId) : `${potionName(it.type)} ×${Math.floor(num(it.count, 0))}`;
      arr.splice(index, 1);
      return { ok: true, name };
    },
    // 丢掉背包里「品级最低」的一件套装（同品级则丢属性最差的）；返回被丢的那件
    dropLowestSet() {
      const arr = slots();
      let idx = -1;
      let bestRank = Infinity;
      let bestScore = Infinity;
      arr.forEach((it, i) => {
        if (!it || it.type !== 'set') return;
        const t = setTier(it.setId);
        const rank = t ? setTiers().indexOf(t) : -1;
        const score = setScore(it);
        if (rank < bestRank || (rank === bestRank && score < bestScore)) {
          bestRank = rank;
          bestScore = score;
          idx = i;
        }
      });
      if (idx < 0) return null;
      const it = arr[idx];
      const name = setLabel(it.setId);
      arr.splice(idx, 1);
      return { name, setId: it.setId };
    },
    // 装备第 index 格套装；换下来的旧套装自动放回背包
    equip(index) {
      const s = RPG.state;
      if (!s) return { ok: false, reason: 'no-state' };
      const arr = slots(s);
      const it = arr[index];
      if (!it || it.type !== 'set') return { ok: false, reason: 'not-set' };
      const oldItem =
        s.equippedSet && s.equippedSetBase
          ? {
              type: 'set',
              setId: s.equippedSet,
              baseAtk: s.equippedSetBase.atk,
              baseHp: s.equippedSetBase.hp,
              baseSp: s.equippedSetBase.sp,
              lv: num(s.equippedSetBase.lv, 0)
            }
          : null;
      arr.splice(index, 1);
      s.equippedSet = it.setId;
      s.equippedSetBase = {
        atk: num(it.baseAtk, 0),
        hp: num(it.baseHp, 0),
        sp: num(it.baseSp, 0),
        lv: num(it.lv, 0)
      };
      let evicted = null;
      if (oldItem) {
        arr.push(oldItem);
        if (arr.length > INV_SIZE()) evicted = Inventory.dropLowestSet();
      }
      // 换装清理：穿上更强的之后，背包里所有弱于新穿戴的套装直接删除（不保留）
      const newScore = setScore({ type: 'set', setId: s.equippedSet, baseAtk: it.baseAtk, baseHp: it.baseHp, baseSp: it.baseSp });
      const purged = [];
      for (let i = arr.length - 1; i >= 0; i--) {
        const x = arr[i];
        if (!x || x.type !== 'set') continue;
        if (setScore(x) <= newScore) {
          purged.push(setLabel(x.setId));
          arr.splice(i, 1);
        }
      }
      return { ok: true, setId: it.setId, oldId: oldItem ? oldItem.setId : '', evicted, purged };
    },
    unequip() {
      const s = RPG.state;
      if (!s) return { ok: false, reason: 'no-state' };
      const old = String(s.equippedSet || '');
      if (!old) return { ok: false, reason: 'empty' };
      const arr = slots(s);
      if (arr.length >= INV_SIZE()) return { ok: false, reason: 'bag-full' };
      const b = s.equippedSetBase || { atk: 0, hp: 0, sp: 0, lv: 0 };
      arr.push({
        type: 'set',
        setId: old,
        count: 1,
        baseAtk: num(b.atk, 0),
        baseHp: num(b.hp, 0),
        baseSp: num(b.sp, 0),
        lv: num(b.lv, 0)
      });
      s.equippedSet = '';
      s.equippedSetBase = null;
      return { ok: true };
    },
    // 重铸门槛：只有 ⭐⭐⭐ 且品级为 金色 / 红色 的套装才有入口
    canReforge(index) {
      const arr = slots();
      const it = typeof index === 'number' ? arr[index] : index;
      if (!it || it.type !== 'set') return false;
      if (Inventory.tierIndex(it.setId) < 4) return false;
      const c = setCompare(it);
      return !!(c && c.stars >= 3);
    },
    // 与身上穿戴套装比较（星级 / 各项涨幅）
    compare(indexOrItem) {
      const it = typeof indexOrItem === 'number' ? slots()[indexOrItem] : indexOrItem;
      if (!it || it.type !== 'set') return null;
      return setCompare(it);
    },
    stars(indexOrItem) {
      const c = Inventory.compare(indexOrItem);
      return c ? c.stars : 0;
    },
    // 重铸第 index 格：花金币（品级越高越贵），基础数值不变，只重roll品级（可能降级）
    reforge(index) {
      const s = RPG.state;
      if (!s) return { ok: false, reason: 'no-state' };
      const arr = slots(s);
      const it = arr[index];
      if (!it || it.type !== 'set') return { ok: false, reason: 'not-set' };
      if (!Inventory.canReforge(index)) return { ok: false, reason: 'locked' };
      const cost = Math.max(0, Math.floor(num((cfg().setReforgeCost || {})[it.setId], 80)));
      if (s.gold < cost) return { ok: false, reason: 'no-gold', cost, gold: s.gold };
      s.gold -= cost;
      const oldId = it.setId;
      const t = rollTierByWeights(cfg().setReforgeTierWeights, false) || setTier(oldId);
      it.setId = t ? t.id : oldId;
      const up = setTiers().indexOf(setTier(it.setId)) > setTiers().indexOf(setTier(oldId));
      return { ok: true, cost, oldId, newId: it.setId, up, name: setLabel(it.setId), stats: setStatsOf(it) };
    },
    // 当前装备套装的加成（战力/攻击/生命/SP 都读这里）
    equipBonus() {
      const s = RPG.state;
      const t = s && s.equippedSet ? setTier(s.equippedSet) : null;
      if (!t) return { atk: 0, hp: 0, sp: 0, set: null };
      const b = s.equippedSetBase || { atk: 0, hp: 0, sp: 0, lv: 0 };
      const m = num(t.mult, 1) * (1 + num(cfg().equipUpgrade.ratePerLv, 0.06) * num(b.lv, 0));
      return {
        atk: Math.max(0, Math.floor(num(b.atk, 0) * m)),
        hp: Math.max(0, Math.floor(num(b.hp, 0) * m)),
        sp: Math.max(0, Math.floor(num(b.sp, 0) * m)),
        set: t,
        lv: num(b.lv, 0)
      };
    },
    // 背包里第 index 格套装的最终属性
    statsOf(item) {
      return setStatsOf(item);
    },
    // 当前穿戴套装的最终属性（HUD 展示用）
    equippedStats() {
      const s = RPG.state;
      if (!s || !s.equippedSet) return null;
      const b = s.equippedSetBase || { atk: 0, hp: 0, sp: 0, lv: 0 };
      return setStatsOf(
        { type: 'set', setId: s.equippedSet, baseAtk: b.atk, baseHp: b.hp, baseSp: b.sp },
        num(b.lv, 0)
      );
    },

    /** 已穿戴套装当前强化等级 */
    equipLv() {
      const s = RPG.state;
      return s && s.equippedSetBase ? num(s.equippedSetBase.lv, 0) : 0;
    },

    /** 下一级强化要花多少金币（满级返回 null） */
    upgradeCost() {
      const s = RPG.state;
      if (!s || !s.equippedSet) return null;
      const c = cfg().equipUpgrade;
      const lv = num(s.equippedSetBase && s.equippedSetBase.lv, 0);
      if (lv >= num(c.maxLv, 15)) return null;
      return Math.max(0, Math.floor(num(c.costBase, 240) * Math.pow(num(c.costGrowth, 1.9), lv)));
    },

    /** 强化已穿戴套装一级：扣金币、Lv+1；属性加成随之上涨 */
    upgrade() {
      const s = RPG.state;
      if (!s) return { ok: false, reason: 'no-state' };
      if (!s.equippedSet) return { ok: false, reason: 'no-set' };
      const cost = Inventory.upgradeCost();
      if (cost == null) return { ok: false, reason: 'max' };
      if (s.gold < cost) return { ok: false, reason: 'no-gold', cost, gold: s.gold };
      s.gold -= cost;
      if (!s.equippedSetBase) s.equippedSetBase = { atk: 0, hp: 0, sp: 0, lv: 0 };
      s.equippedSetBase.lv = num(s.equippedSetBase.lv, 0) + 1;
      const st = Inventory.equippedStats();
      return { ok: true, cost, lv: s.equippedSetBase.lv, stats: st };
    },
    setName(setId) {
      return setLabel(setId);
    },
    tier(setId) {
      return setTier(setId);
    },
    tierIndex(setId) {
      const t = setTier(setId);
      return t ? setTiers().indexOf(t) : -1;
    },
    labelOf(item) {
      if (!item) return '';
      if (isPotion(item.type)) return potionName(item.type);
      return setLabel(item.setId);
    }
  };

  // ---------- 药品：使用 / 冷却 / 商店购买 ----------
  // 红蓝瓶各自独立 12 秒冷却（运行时状态，不写存档）
  const cooldowns = { hp: 0, sp: 0 };

  function cooldownLeft(type) {
    const until = num(cooldowns[type], 0);
    return Math.max(0, until - Date.now());
  }

  function notify(text, kind) {
    console.log(`[potion] ${text}`);
    const hud = RPG.hud;
    if (!hud) return;
    if (hud.settingsOpen && typeof hud.flashPanelTip === 'function') {
      hud.flashPanelTip(text);
    } else if (hud.bagOpen && typeof hud.flashBagTip === 'function') {
      hud.flashBagTip(text);
    } else if (typeof hud.floatTip === 'function') {
      hud.floatTip(text, kind === 'bad' ? '#ff9e9e' : '#7ef0a2');
    }
  }

  // 商店买药：kind = 'hp' | 'sp'
  function buyPotion(kind) {
    const c = cfg();
    const s = RPG.state;
    if (!s) return { ok: false, reason: 'no-state' };
    const type = kind === 'sp' ? 'sp' : 'hp';
    const price = Math.max(0, Math.floor(num(type === 'sp' ? c.potionPriceSp : c.potionPriceHp, 30)));
    if (s.gold < price) {
      notify(`金币不足，买不了${potionName(type)}（需要 ${price}，现有 ${s.gold}）`, 'bad');
      return { ok: false, reason: 'no-gold', price, gold: s.gold };
    }
    const r = Inventory.add(type);
    if (!r.ok) {
      notify(`背包满了，${potionName(type)}放不下（先用掉或腾格子）`, 'bad');
      return { ok: false, reason: r.reason, price };
    }
    s.gold -= price;
    notify(`买入${potionName(type)} ×1（-${price} 金币，背包里共 ${Inventory.count(type)} 瓶）`);
    if (RPG.saveNow) RPG.saveNow();
    return { ok: true, type, price, count: Inventory.count(type), gold: s.gold };
  }

  // 用药：kind = 'hp' | 'sp'（各自独立冷却，冷却内不能再用）
  function usePotion(kind) {
    const c = cfg();
    const s = RPG.state;
    if (!s) return { ok: false, reason: 'no-state' };
    const type = kind === 'sp' ? 'sp' : 'hp';
    const cd = cooldownLeft(type);
    if (cd > 0) {
      notify(`${potionName(type)}冷却中，还需 ${(cd / 1000).toFixed(1)} 秒`, 'bad');
      return { ok: false, reason: 'cooldown', leftMs: cd };
    }
    if (Inventory.count(type) <= 0) {
      notify(`${potionName(type)}用完了，去背包里的商店买一瓶吧`, 'bad');
      return { ok: false, reason: 'no-potion' };
    }
    if (type === 'hp') {
      const maxHp = Stats.maxHpFor(s.level);
      if (s.hp >= maxHp) {
        notify('血量已满，不用嗑红瓶', 'bad');
        return { ok: false, reason: 'full-hp', hp: Math.round(s.hp), maxHp };
      }
      const before = s.hp;
      Inventory.consume('hp');
      // 减疗词条（BOSS 战中）→ 红瓶回血量打折
      const healMult = Stage.healMult();
      s.hp = Math.min(maxHp, s.hp + Math.max(1, Math.floor(maxHp * num(c.potionHealRatio, 0.4) * healMult)));
      cooldowns.hp = Date.now() + Math.max(0, num(c.potionCooldownMs, 12000));
      notify(
        `嗑了 1 瓶红瓶：+${Math.round(s.hp - before)} HP（剩 ${Inventory.count('hp')} 瓶）` +
          (healMult < 1 ? ' · 减疗生效' : '')
      );
      if (RPG.saveNow) RPG.saveNow();
      return { ok: true, type, heal: Math.round(s.hp - before), hp: s.hp, count: Inventory.count('hp') };
    }
    // 蓝瓶：回 SP（技能消耗 SP，所以蓝瓶是技能续航的主要来源）
    const maxSp = Stats.maxSpFor(s.level);
    if ((Number(s.sp) || 0) >= maxSp) {
      notify('SP 已满，不用嗑蓝瓶', 'bad');
      return { ok: false, reason: 'full-sp' };
    }
    const beforeSp = Number(s.sp) || 0;
    Inventory.consume('sp');
    s.sp = Math.min(maxSp, beforeSp + Math.floor(maxSp * num(c.potionSpHealRatio, 0.4)));
    cooldowns.sp = Date.now() + Math.max(0, num(c.potionCooldownMs, 12000));
    notify(`嗑了 1 瓶蓝瓶：+${Math.round(s.sp - beforeSp)} SP（剩 ${Inventory.count('sp')} 瓶）`);
    if (RPG.saveNow) RPG.saveNow();
    return { ok: true, type, spRestore: Math.round(s.sp - beforeSp), sp: s.sp, count: Inventory.count('sp') };
  }

  // 掉落套装：
  //  - 只有「强于当前已穿戴」的候选才会真正出现（不会产出更弱的套装）
  //  - 小怪概率很低、以白/绿为主；BOSS 概率显著更高，能出蓝/紫，金色极低，红色只在 30 关以后的 BOSS
  //  - 基础数值随关卡提升
  function dropSet(opts) {
    const s = RPG.state;
    if (!s) return { ok: false, reason: 'no-state' };
    const o = opts || {};
    const stage = Math.max(1, Math.floor(num(o.stage, stageOf(s))) || 1);
    const isBoss = !!o.isBoss;
    const chance = isBoss
      ? Math.max(0, Math.min(1, num(cfg().setDropChanceBoss, 0.45)))
      : Math.max(0, Math.min(1, num(cfg().setDropChance, 0.02)));
    if (Math.random() >= chance) return { ok: false, reason: 'no-drop' };
    const allowRed = isBoss && stage >= Math.max(1, Math.floor(num(cfg().setRedMinStage, 30)));
    const t = isBoss ? rollTierByWeights(cfg().setBossTierWeights, allowRed) : rollTierByWeights(null, false);
    if (!t) return { ok: false, reason: 'no-tier' };
    const base = setBaseForStage(stage);
    const cand = { type: 'set', setId: t.id, baseAtk: base.baseAtk, baseHp: base.baseHp, baseSp: base.baseSp };
    // 只有比身上穿的强才会掉（没穿则任何套装都算更强）
    const equipped = Inventory.equippedStats();
    const eqScore = equipped ? equipped.atk * 4 + equipped.hp + equipped.sp * 2 : -1;
    if (setScore(cand) <= eqScore) return { ok: false, reason: 'not-better' };
    const r = Inventory.add('set', t.id, base, stage);
    if (!r.ok) return { ok: false, reason: r.reason };
    return { ok: true, setId: t.id, name: setLabel(t.id), stats: setStatsOf(cand), evicted: r.evicted || null };
  }

  // ---------- 主动技能（SP 消耗 + 独立冷却；按钮 UI 后续再加） ----------
  // 每个角色一个技能，运行时状态单独存，不写存档
  const skillRuntime = {}; // charId -> { activeUntil, readyAt }

  const Skills = {
    def(charId) {
      const id = charId || Characters.currentId();
      return (cfg().skills || {})[id] || null;
    },
    runtime(charId) {
      const id = charId || Characters.currentId();
      if (!skillRuntime[id]) skillRuntime[id] = { activeUntil: 0, readyAt: 0 };
      return skillRuntime[id];
    },
    // 消耗的 SP = 最大 SP × spCostRatio
    spCost(charId) {
      const d = Skills.def(charId);
      const maxSp = Stats.maxSpFor((RPG.state && RPG.state.level) || 1);
      return Math.max(1, Math.floor(maxSp * num(d ? d.spCostRatio : cfg().skillSpCostRatio, 0.3)));
    },
    cooldownLeft(charId) {
      const r = Skills.runtime(charId);
      return Math.max(0, num(r.readyAt, 0) - Date.now());
    },
    cooldownMs(charId) {
      const d = Skills.def(charId);
      return Math.max(0, Math.floor(num(d ? d.cooldownMs : 0, 0)));
    },
    activeLeft(charId) {
      const r = Skills.runtime(charId);
      return Math.max(0, num(r.activeUntil, 0) - Date.now());
    },
    isActive(charId) {
      return Skills.activeLeft(charId) > 0;
    },
    // 铁壁：生效期间受伤 ×(1-20%)
    damageReductionMult(charId) {
      const d = Skills.def(charId);
      if (!d || d.kind !== 'damageReduction' || !Skills.isActive(charId)) return 1;
      return Math.max(0.2, 1 - num(d.value, 0.2));
    },
    // 瞬斩：生效期间自身攻击间隔 ×(1-30%)
    intervalMult(charId) {
      const d = Skills.def(charId);
      if (!d || d.kind !== 'intervalCut' || !Skills.isActive(charId)) return 1;
      return Math.max(0.3, 1 - num(d.value, 0.30));
    },
    // 敛财：生效期间金币 ×(1+70%)
    goldMult(charId) {
      const d = Skills.def(charId);
      if (!d || d.kind !== 'goldCrit' || !Skills.isActive(charId)) return 1;
      return 1 + Math.max(0, num(d.goldMult, 0.7));
    },
    // 敛财：生效期间暴击率 +15%
    critChance(charId) {
      const d = Skills.def(charId);
      if (!d || d.kind !== 'goldCrit' || !Skills.isActive(charId)) return 0;
      return Math.max(0, Math.min(1, num(d.critChance, 0.15)));
    },
    // 释放技能：扣 SP → 上 buff / 立即治疗 → 进冷却
    activate(charId) {
      const s = RPG.state;
      if (!s) return { ok: false, reason: 'no-state' };
      const id = charId || Characters.currentId();
      const d = Skills.def(id);
      if (!d) return { ok: false, reason: 'no-skill' };
      const r = Skills.runtime(id);
      const cd = Skills.cooldownLeft(id);
      if (cd > 0) return { ok: false, reason: 'cooldown', leftMs: cd };
      const cost = Skills.spCost(id);
      if ((Number(s.sp) || 0) < cost) return { ok: false, reason: 'no-sp', cost, sp: Number(s.sp) || 0 };
      // 技能演出由战斗场景播（没有战斗场景时静默跳过，不影响逻辑）
      const cast = (res) => {
        if (RPG.battle && typeof RPG.battle.onSkillCast === 'function') {
          try {
            RPG.battle.onSkillCast(id, res);
          } catch (e) {
            /* 演出失败不影响技能本身 */
          }
        }
        return res;
      };
      s.sp = Math.max(0, (Number(s.sp) || 0) - cost);
      const now = Date.now();
      r.readyAt = now + Math.max(0, Math.floor(num(d.cooldownMs, 20000)));
      if (d.kind === 'instantHeal') {
        const maxHp = Stats.maxHpFor(s.level);
        const before = s.hp;
        s.hp = Math.min(maxHp, s.hp + Math.floor(maxHp * num(d.value, 0.40)));
        console.log(`[skill] ${id}【${d.name}】HP +${Math.round(s.hp - before)}（-${cost} SP）`);
        if (RPG.saveNow) RPG.saveNow();
        return cast({ ok: true, skill: d.name, kind: d.kind, cost, heal: Math.round(s.hp - before), sp: s.sp });
      }
      r.activeUntil = now + Math.max(0, Math.floor(num(d.durationMs, 12000)));
      console.log(`[skill] ${id}【${d.name}】生效 ${Math.round(num(d.durationMs, 12000) / 1000)} 秒（-${cost} SP）`);
      if (RPG.saveNow) RPG.saveNow();
      return cast({ ok: true, skill: d.name, kind: d.kind, cost, sp: s.sp, durationMs: r.activeUntil - now });
    },
    // 死亡 / 切关时清掉 buff
    reset(charId) {
      const id = charId || Characters.currentId();
      skillRuntime[id] = { activeUntil: 0, readyAt: skillRuntime[id] ? skillRuntime[id].readyAt : 0 };
    }
  };

  function levelUp(state) {
    let ups = 0;
    const cap = Stats.levelCap(state);
    while (state.level < cap && state.xp >= Stats.xpFor(state.level)) {
      state.xp -= Stats.xpFor(state.level);
      state.level += 1;
      ups += 1;
    }
    // 到顶就不留经验（不然推关瞬间连升几级，等级又会跑飞）
    if (state.level >= cap) state.xp = 0;
    if (ups > 0) state.hp = Stats.maxHpFor(state.level);
    return ups;
  }

  // 离线收益：只用当前关卡的 rateReward 结算经验金币；
  // 硬约束：不增加击杀进度、不推进关卡、不生成 BOSS、不触发通关
  function applyOffline(state, now) {
    const c = RPG.CONFIG;
    const quitAt = Number(state.lastQuitTime) || 0;
    if (!quitAt || quitAt >= now) return null;

    const elapsed = Math.floor((now - quitAt) / 1000);
    if (elapsed < 60) return null;

    const capped = Math.min(elapsed, num(c.offlineCapSec, 43200));
    // 离线击杀速度 = 按本关「单只计划耗时」折算（一关动辄几小时，所以离线也要按这个节奏结算）
    const perKillSec = Math.max(1, Stage.plannedHits(stageOf(state)));
    const killsPerMin = 60 / perKillSec;
    const kills = Math.floor((capped / 60) * killsPerMin * num(c.offlineRate, 0.35));
    if (kills <= 0) return null;

    const stageNo = stageOf(state);
    // 离线收益保持原样：不吃等级匹配衰减（expMult 固定 1）
    const per = Stage.monsterRewards(stageNo, { affix: '无', charId: state.characterId, expMult: 1 });
    const gold = Math.floor(kills * per.gold);
    const xp = Math.floor(kills * per.exp);

    state.gold += gold;
    state.xp += xp;
    state.kills += kills;
    const ups = levelUp(state);
    state.lastQuitTime = now;

    return { elapsed, capped, cappedOut: capped < elapsed, kills, gold, xp, ups, rate: num(c.offlineRate, 0.12), stage: stageNo };
  }

  RPG.Stats = Stats;
  RPG.Stage = Stage;
  RPG.Characters = Characters;
  RPG.State = { fresh, sanitize, levelUp, applyOffline, normalizeName, DEFAULT_PLAYER_NAME };
  RPG.Inventory = Inventory;
  RPG.Skills = Skills;
  RPG.Potion = {
    buyPotion,
    usePotion,
    dropSet,
    kindForShortcut: () => 'hp',
    cooldownLeft,
    cooldownMs: () => Math.max(0, num(cfg().potionCooldownMs, 12000)),
    getCount: (kind) => (RPG.state ? Inventory.count(kind === 'sp' ? 'sp' : 'hp') : 0),
    isLowHp: () => {
      const s = RPG.state;
      if (!s) return false;
      const maxHp = Stats.maxHpFor(s.level);
      return s.hp / maxHp < (num(cfg().lowHpThreshold, 0.3) || 0.3);
    }
  };
})();



