/* 全局战斗数值配置
 * ---------------------------------------------------------------
 * 所有和"打架、掉血、回血、给经验给钱、关卡倍率、角色、死亡惩罚"有关的数字都集中在这里。
 * 想调平衡只改这个文件，不用去翻 BattleScene / state.js。
 * 改完 Ctrl+Alt+Q 退出再 npm start 重启即可生效（热改不保证）。
 */
(function () {
  const RPG = (window.RPG = window.RPG || {});

  RPG.CONFIG = {
    // ---------- 战斗节奏 ----------
    battleIntervalMs: 900, // 已弃用：勇者出手间隔现在按角色走 Stats.attackIntervalFor（保留字段兼容旧代码）
    guardDelayMs: 230, // 玩家打完多久后怪物反击（毫秒）
    regenIntervalMs: 1000, // 回血节拍（毫秒）
    heroRegenPerTick: 2, // 玩家每个节拍自然回血
    spRegenRatioPerTick: 0.012, // 自然回气：每节拍恢复「最大 SP」的 1.2%（约 85 秒回满），不吃蓝也能慢慢攒，但比不上蓝瓶 40% 一口
    enemyRegenPerTick: 0.5, // 怪物每个节拍回血（防止挂机永远打不完）
    spawnDelayMs: { min: 700, max: 1200 }, // 杀完一只后多久补一只
    maxMonstersOnField: 3, // 同屏存活小怪数量上限（防止大量刷怪卡顿）
    monsterAtkVariance: 0, // 小怪每次攻击的额外随机伤害（0 = 严格按公式）

    // ---------- 关卡：对数增长（无关卡上限） ----------
    // rateReward = 1 + rewardLogCoeff * ln(s)
    // rateAtk    = 1 + atkLogCoeff    * ln(s)
    // speedMult  = 1 + speedLogCoeff  * ln(s)
    baseExp: 10, // 旧字段：第 1 关单只小怪基础经验（现由 killExpRatio 接管，保留兼容）
    killExpRatio: 0.04, // 单杀经验 = 升到下一级所需经验 × 4%（约 25 只升一级）
    baseGold: 6, // 第 1 关单只小怪基础金币
    baseHeroAtk: 13, // 设计基准：满级前的「标准攻击」（用来推怪物血量，与四职业实际基础值接近）
    baseMonsterAtk: 8, // 第 1 关小怪攻击
    baseMonsterHp: 64, // 旧字段（血量现由「等级+3 时的攻击 × 计划挨刀数」推算，保留兼容）
    baseMonsterInterval: 1200, // 第 1 关小怪攻击间隔（毫秒）
    monsterMinGap: 68, // 刷怪离勇者的最小水平距离（太近会糊在人物身上，落在另一侧就像从背后冒出来）
    minMonsterInterval: 300, // 攻击间隔下限（毫秒）
    baseSuggestPower: 30, // 第 1 关推荐战力基数
    suggestPowerCoeff: 25, // 推荐战力系数：baseSuggestPower + coeff * s * ln(s)
    bossAtkMult: 3.0, // BOSS 攻击 = 同关小怪 × 此倍率（小怪攻击已随「挨刀数」下调，BOSS 保持 3 倍即为一场硬仗）
    bossHpMult: 3.0, // BOSS 血量 = 同关小怪 × 此倍率
    bossSpawnInterval: 10, // 每隔多少关是 BOSS 关（10、20、30…）
    // BOSS 关的「清波次」仪式感：进关先按普通关的节奏清几波小怪，清满才解锁「挑战 BOSS」
    bossWaveCount: 3, // 分几波清
    bossWaveTimeRatio: 0.45, // 清波阶段占总关时长的比例（0.45 ≈ 半个普通关，之后才是 BOSS 硬仗）

    // ---------- 关卡节奏：单关时长指数曲线 ----------
    // 等级上限 = 关卡 + 3，所以「一关打多久」= 「升一级要多久」，下面三个数是升级速度的总开关：
    // 单关目标秒数 = stageTimeBaseSec × stageTimeGrowth^(关卡-1)，封顶 stageTimeCapSec
    stageTimeBaseSec: 390, // 第 1 关目标 6.5 分钟（≈ 1→10 级 85 分钟）
    stageTimeGrowth: 1.2, // 每关 ×1.2（第 10 关≈28 分钟，第 20 关≈2.9 小时，第 35 关触顶 30 小时）
    stageTimeCapSec: 108000, // 单关上限定 30 小时
    // 单只小怪的「计划挨刀数」（≈击杀秒数，1 刀/秒）：一关的时间由「只数 × 每只几刀」分摊
    hitBase: 2, // 第 1 关 2 刀
    hitGrowth: 1.05, // 每关 +5%
    hitCap: 10, // 封顶 10 刀（10 秒一只）；封顶后只数不再变，靠血量随关卡抬“耐打度”
    hpGearAllowance: 1.15, // 怪物血量按「等级=关卡+3 的攻击」×1.15 算，留一点装备成长空间
    maxKillPerStage: 20000, // 每关只数安全上限（正常曲线约 195 → 12000，触不到）

    // 通关 / BOSS 一次性奖励
    baseClearBonusExp: 50, // 旧字段（保留兼容）
    clearExpRatio: 0.25, // 通关奖励经验 = 升到下一级所需经验 × 25%
    baseClearBonusGold: 40,
    baseBossExp: 180, // 旧字段（保留兼容）
    bossExpRatio: 0.7, // 击杀 BOSS 经验 = 升到下一级所需经验 × 70%（BOSS 关的主要经验来源）
    baseBossGold: 120,

    // ---------- 等级与关卡节奏 ----------
    levelCapOffset: 3, // 等级上限 = 当前关卡 + 3（想升级只能推关；挂机不会无限升级）

    // 四条对数增长系数
    rewardLogCoeff: 0.30,
    hpLogCoeff: 0.55,
    atkLogCoeff: 0.40,
    speedLogCoeff: 0.15,

    // 词缀 / 角色特性
    dragonExtraGoldRate: 0.12, // 隐龙「龙驭·同调」：金币额外 +12%
    barrenGoldMult: 0.7, // 贫瘠词缀：本关小怪/BOSS 金币 × 0.7（经验不受影响）
    berserkAtkMult: 1.4, // 狂暴词缀：本关所有怪物攻击力 × 1.4
    swiftIntervalMult: 0.6, // 迅捷词缀：本关所有怪物攻击间隔 × 0.6（出手更快）
    bleedMaxHpRatio: 0.02, // 枯败词缀：每秒流血 = 玩家最大血量的 2%（不进任何减伤/防御计算）
    bleedDurationSec: 3, // 枯败流血持续 3 秒（再次命中只刷新时长，不叠加）
    stageAffixChance: 0.35, // 进入新关时出现非「无」词缀的概率
    stageAffixList: ['无', '狂暴', '迅捷', '枯败', '贫瘠'], // 进关时随机，切关重滚，只在本关生效

    // ---------- BOSS 词条（与上面的「关卡词缀」是两套东西，互不影响） ----------
    // 分组：A 组（进攻压力）/ B 组（机制资源），组内互斥；单个 BOSS 最多 A 组 1 条 + B 组 1 条
    bossAffix: {
      groups: {
        A: ['狂暴', '破甲'],
        B: ['回血', '减疗', '召小怪']
      },
      guardEvery: 20, // 关卡号是 20 的倍数 → 固定必定是词条 BOSS
      baseChance: 0.05, // 其余 BOSS 关：0.05 + stage / 2000
      perStage: 0.0005,
      chanceCap: 0.35, // 概率上限 35%
      doubleChance: 0.3, // 词条 BOSS 里 30% 是双词条（A1+B1），其余 70% 单词条
      // 强度 / 奖励倍率
      singlePowerMult: 1.15,
      doublePowerMult: 1.25,
      singleRewardMult: 1.2,
      doubleRewardMult: 1.35,
      // ---- 各词条的战斗参数 ----
      berserkAtkMult: 1.3, // 狂暴：BOSS 攻击 ×1.3
      armorBreakTakenMult: 1.25, // 破甲：BOSS 命中勇者时，伤害 ×1.25
      healRatioPerSec: 0.01, // 回血：BOSS 每秒回复最大生命的 1%
      healIntervalMs: 1000,
      antiHealMult: 0.5, // 减疗：勇者所有治疗量 ×0.5（红瓶 / 抽血 / 击杀回血）
      summonIntervalMs: 4000, // 召小怪：每 4 秒召 1 只，场上最多 2 只
      summonMax: 2
    },

    // ---------- 经验曲线 ----------
    expBase: 50, // 升级所需经验 = expBase * (expGrowth ^ 当前等级)，向上取整
    expGrowth: 1.08,
    // 旧的「等级高于关卡匹配等级就衰减经验」已停用 —— 现在由 levelCapOffset 的等级上限接管。
    // 想恢复旧机制就填 0.04 / 0.2；填 0 / 1 表示完全不衰减。
    expDecayPerLevel: 0,
    expDecayMin: 1,

    // 死亡惩罚（按当前持有金币的百分比扣，并有上限）
    deathPenaltyNormalRate: 0.01, // 被小怪打死：扣 1%
    deathPenaltyBossRate: 0.05, // 被 BOSS 打死：扣 5%

    // ---------- 玩家：等级成长（所有角色统一） ----------
    // 每升 1 级：攻击 +2、最大生命 +8；1 级的初始数值写在下面 characters 里
    hpPerLevel: 8,
    atkPerLevel: 2,
    heroAttackIntervalSec: 1.0, // 兜底攻击间隔（角色自己写了 intervalSec 就用角色的）

    // ---------- 角色盲盒（抽取概率合计 100） ----------
    // 每个角色 = 1 级初始面板（baseAtk / baseHp / intervalSec）+ 一个专属被动（passive 字段）
    characters: {
      铁甲: {
        weight: 33,
        baseAtk: 12,
        baseHp: 80,
        intervalSec: 1.0,
        healRatio: 0.10,
        passive: 'guard', // 【坚甲】受到的所有伤害 -10%
        passiveText: '坚甲：受到的所有伤害 -10%',
        rarity: 'normal',
        color: '#e8d19a',
        desc: '重甲抗揍，天生减伤'
      },
      疾风: {
        weight: 33,
        baseAtk: 14,
        baseHp: 50,
        intervalSec: 1.2,
        healRatio: 0.07,
        passive: 'swift', // 【迅击】自身攻击间隔 -10%
        passiveText: '迅击：自身攻击间隔 -10%',
        rarity: 'normal',
        color: '#e8d19a',
        desc: '攻势最猛，出手更密'
      },
      岐医: {
        weight: 33,
        baseAtk: 12,
        baseHp: 65,
        intervalSec: 1.0,
        healRatio: 0.16,
        passive: 'lifesteal', // 【愈心】命中回血：本次伤害的 10%
        lifestealRatio: 0.10,
        passiveText: '愈心：每次命中回复造成伤害的 10%',
        rarity: 'normal',
        color: '#e8d19a',
        desc: '边打边回，越战越稳'
      },
      隐龙: {
        weight: 1,
        baseAtk: 13,
        baseHp: 65,
        intervalSec: 1.0,
        healRatio: 0.12,
        passive: 'dragon', // 【龙驭】金币 +12%；击杀有概率回 10% 最大生命
        trait: 'dragonSync',
        dragonKillHealChance: 0.25,
        dragonKillHealRatio: 0.10,
        passiveText: '龙驭：金币 +12%，击杀有 25% 概率回 10% 最大生命',
        rarity: 'rare',
        color: '#ffd873',
        desc: '龙驭·同调：金币额外 +12%'
      }
    },
    defaultCharacterId: '铁甲', // 抽取异常时的兜底
    // 被动幅度（集中放这里，改数值不用翻角色表）
    guardDamageTakenMult: 0.9, // 铁甲【坚甲】：受击伤害 × 0.9
    swiftHeroIntervalMult: 0.9, // 疾风【迅击】：自身攻击间隔 × 0.9（注意别和上面的「迅捷」词缀同名）

    // ---------- 血瓶（背包 / 买药 / 嗑药） ----------
    potionHealAmount: 100, // 已弃用（药效改成按最大生命/SP的比例）
    potionPrice: 30, // 已弃用（红瓶价格见 potionPriceHp）
    potionStartCount: 3, // 新档初始红瓶数量
    lowHpThreshold: 0.3, // 低血线阈值比例（AI 的 heal 判定用）

    // ---------- SP：技能资源（主动技能消耗，蓝瓶回 SP） ----------
    spBase: 60, // 1 级最大 SP
    spPerLevel: 4, // 每升 1 级 +4 最大 SP
    // 四角色各一个主动技能：消耗 30% 最大 SP，独立冷却（UI 按钮后续再加，先做后台逻辑）
    skillSpCostRatio: 0.30,
    critMult: 1.5, // 暴击伤害倍率（隐龙【敛财】期间暴击率 +15%）
    skills: {
      铁甲: { id: 'ironwall', name: '铁壁', spCostRatio: 0.30, durationMs: 15000, cooldownMs: 20000, kind: 'damageReduction', value: 0.20 },
      疾风: { id: 'flashslash', name: '瞬斩', spCostRatio: 0.30, durationMs: 15000, cooldownMs: 25000, kind: 'intervalCut', value: 0.30 },
      岐医: { id: 'holyheal', name: '圣愈', spCostRatio: 0.30, cooldownMs: 21000, kind: 'instantHeal', value: 0.40 },
      隐龙: { id: 'wealth', name: '敛财', spCostRatio: 0.30, durationMs: 12000, cooldownMs: 20000, kind: 'goldCrit', goldMult: 0.70, critChance: 0.15 }
    },

    // ---------- 背包 / 药品 / 商店 ----------
    inventorySize: 12, // 背包格子数（初始 12 格）
    potionStackMax: 99, // 药品单格堆叠上限
    potionHealRatio: 0.40, // 红瓶：恢复最大生命的 40%
    potionSpHealRatio: 0.40, // 蓝瓶：恢复最大 SP 的 40%
    potionCooldownMs: 12000, // 红瓶 / 蓝瓶各自独立 12 秒冷却
    potionPriceHp: 30, // 商店红瓶单价
    potionPriceSp: 30, // 商店蓝瓶单价

    // ---------- 套装（单件即完整一套，颜色区分 6 个品级） ----------
    // 属性 = 基础 × 品级倍率；基础随关卡提升（setBaseScaleLogCoeff × ln(关卡)）
    setSeriesName: '战意套装',
    setBaseAtk: 6, // 第 1 关白色套装的攻击基础
    setBaseHp: 30, // 第 1 关白色套装的生命基础
    setBaseSp: 10, // 第 1 关白色套装的 SP 基础
    setBaseScaleLogCoeff: 0.5, // 基础随关卡的对数放大系数（stage 18 ≈ 2.44 倍）
    setTiers: [
      { id: 'white', name: '素白', label: '普通', color: '#d9d9d9', mult: 1.0, weight: 62 },
      { id: 'green', name: '青碧', label: '优秀', color: '#5fd08a', mult: 1.3, weight: 30 },
      { id: 'blue', name: '湛蓝', label: '精良', color: '#5aa8ff', mult: 1.6, weight: 7 },
      { id: 'purple', name: '紫电', label: '稀有', color: '#b07cff', mult: 2.0, weight: 0.9 },
      { id: 'gold', name: '赤金', label: '史诗', color: '#f0a63c', mult: 2.6, weight: 0.1 },
      { id: 'red', name: '血焰', label: '传说', color: '#ff5a5a', mult: 3.3, weight: 0 }
    ],
    // 掉落概率：小怪很低；BOSS 显著更高
    setDropChance: 0.02, // 小怪掉套装概率
    setDropChanceBoss: 0.45, // BOSS 掉套装概率
    // BOSS 掉的品级权重（普通小怪用 setTiers 的 weight）
    setBossTierWeights: { white: 8, green: 22, blue: 40, purple: 24, gold: 5.4, red: 0.6 },
    setRedMinStage: 30, // 红色（传说）只允许第 30 关及以后的 BOSS 产出
    // 重铸花费（按当前品级，越高越贵）；重铸只重roll品级，基础数值不变，可能降级
    setReforgeCost: { white: 80, green: 150, blue: 220, purple: 310, gold: 500, red: 800 },
    // 重铸出来的品级权重（白多红少，所以多数会降级）
    setReforgeTierWeights: { white: 40, green: 25, blue: 18, purple: 10, gold: 5, red: 2 },

    // ---------- 套装强化（金币主出口：给已穿戴的套装升 Lv） ----------
    // 每级三属性 +ratePerLv（叠乘在品级倍率之后）；花费逐级 ×costGrowth，长期把金币吃掉。
    equipUpgrade: {
      maxLv: 15,
      ratePerLv: 0.06,
      costBase: 240,
      costGrowth: 1.9
    },

    // ---------- 离线收益 ----------
    // 一关现在动辄几小时到一天，离线必须按「本关单只耗时」实时折算，不能再按固定 20 只/分钟
    offlineRate: 0.35, // 离线效率：按在线节奏的 35% 结算（只结算金币/经验，不推进关卡进度）
    offlineCapSec: 43200, // 离线结算上限：12 小时
    offlineKillsPerMin: 20, // 旧字段（已不参与计算，保留兼容）

    // ---------- AI 策略代理（接口预埋，暂不发起真实网络请求） ----------
    ai: {
      enableAi: false, // 总开关：开启后接管本机角色（本地逻辑 + 高层战术请求）
      apiKey: '', // 火山方舟 API Key（设置面板里填）
      modelEndpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
      arkEndpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions', // 方舟地址（切回云端模型时用）
      modelName: 'doubao-seed-1-6-250615', // 默认模型（方舟 v3 直接用模型 ID；也可以在设置里换成接入点 ep-xxx）
      ollamaEndpoint: 'http://127.0.0.1:11434/v1/chat/completions', // 本地 Ollama 的 OpenAI 兼容地址
      // 设置面板「模型」下拉框的预置项（value 里的 ark| / ollama| 前缀决定走哪个地址）
      modelPresets: [
        ['doubao-seed-1-6-250615', '豆包 Seed 1.6（默认）'],
        ['doubao-seed-1-6-flash-250715', '豆包 Seed 1.6 Flash（快）'],
        ['doubao-1-5-pro-32k-250115', '豆包 1.5 Pro 32k']
      ],
      aiCheckInterval: 30000, // 高层战术「慢速」间隔（小怪阶段 30 秒一次）
      aiFastIntervalMs: 5000, // 检测到 BOSS / 队友或自己残血时切 5 秒高频
      aiSlowIntervalMs: 30000,
      autoReforgeByAi: true // AI 开启即自动重铸（只对 ⭐⭐⭐ 金/红套装动手，其余一律不碰）
    },

    // ---------- 自动喝药（不依赖 AI 开关，背包有药就会自己喝） ----------
    autoPotion: {
      hpPct: 0.35, // 血量 ≤ 这个比例就喝红瓶（1.1.2 由 0.6 下调，省药又顾得上 BOSS 战）
      checkMs: 1000 // 检查节拍（毫秒），红/蓝各有 12 秒独立冷却
    }
  };
})();









