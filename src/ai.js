/* AI 策略代理框架（接口预埋版）
 * ---------------------------------------------------------------
 * 现在只做三件事：采集状态、拼请求体、分发指令；
 * 全部只在控制台打印，**不发起任何真实网络请求**。
 *
 * 以后要接真模型，只需要在 runDecision() 里把打印换成 fetch：
 *   fetch(CONFIG.ai.modelEndpoint, { method:'POST', headers:{ Authorization:`Bearer ${apiKey}` }, body })
 * 然后把返回的指令交给 dispatchAiCommand()。
 */
(function () {
  const RPG = (window.RPG = window.RPG || {});

  const cfg = () => RPG.CONFIG.ai;

  // 本地 Ollama：不需要 API Key，靠 127.0.0.1:11434 的地址识别
  function isLocalEndpoint(c) {
    const ep = String((c && c.modelEndpoint) || '');
    return /11434|127\.0\.0\.1|localhost|ollama/i.test(ep);
  }
  // 本地模型不要求 Key；云端模型必须有 Key
  function isReady(c) {
    if (!c || !String(c.modelName || '').trim() || !String(c.modelEndpoint || '').trim()) return false;
    return isLocalEndpoint(c) || !!String(c.apiKey || '').trim();
  }

  // ---------- 1. 标准状态快照 ----------
  // 返回给大模型的 JSON：血量/最大血量/等级/金币/战力/关卡/词缀/怪物属性/击杀数/是否倒地
  function getGameState() {
    const s = RPG.state || { level: 1, hp: 0, gold: 0, kills: 0 };
    const maxHp = RPG.Stats ? RPG.Stats.maxHpFor(s.level) : 0;
    const battle = RPG.battle;
    // 关卡快照：关卡号 / 进度 / 词缀 / 小怪属性 / 关卡与 BOSS 推荐战力
    const si = RPG.Stage ? RPG.Stage.info(s) : null;
    return {
      hp: Math.max(0, Math.round(s.hp)),
      maxHp,
      level: s.level,
      gold: s.gold,
      // 战力 = 等级 × 10 + 最大血量（与 HUD 显示、RPG.Stats.powerFor 同一算法）
      power: RPG.Stats ? RPG.Stats.powerFor(s.level) : 0,
      enemyAtk: si ? si.monster.atk : RPG.Stats ? RPG.Stats.enemyAtkFor(s.level) : 0,
      kills: s.kills,
      dead: !!(battle && battle.dead) || s.hp <= 0,
      hpPotionCount: RPG.Inventory ? RPG.Inventory.count('hp') : 0,
      spPotionCount: RPG.Inventory ? RPG.Inventory.count('sp') : 0,
      inventoryUsed: RPG.Inventory ? RPG.Inventory.used() : 0,
      equippedSet: String(s.equippedSet || ''),
      sp: Number(s.sp) || 0,
      lowHp: RPG.Potion ? RPG.Potion.isLowHp() : false,
      // ---------- 关卡系统 ----------
      stage: si ? si.stage : 1,
      stageName: si ? `第 ${si.stage} 关` : '第 1 关',
      stageIsBoss: si ? si.isBoss : false,
      stageAffix: si ? si.affix : '无',
      stageKillProgress: si ? si.killProgress : 0,
      stageKillRequired: si ? si.killRequired : 0,
      stageCleared: si ? si.cleared : false,
      stageRecommendPower: si ? si.recommendPower : 0,
      bossRecommendPower: si ? si.bossRecommendPower : 0,
      // BOSS 词条：数组（0 / 1 / 2 条），A 组进攻压力（狂暴/破甲）+ B 组机制资源（回血/减疗/召小怪）
      bossAffix: si && Array.isArray(si.bossAffixes) ? si.bossAffixes : [],
      bossAffixCount: si && Array.isArray(si.bossAffixes) ? si.bossAffixes.length : 0,
      bossAffixMultipliers: si ? si.bossAffixMultipliers : { power: 1, reward: 1 },
      // ---------- BOSS 战态势（给"输出追不追得上回血"这类判断提供数字）----------
      bossFight: !!(battle && battle.bossFight),
      bossHp: battle && battle.enemy ? Math.max(0, Math.round(battle.enemy.hp)) : si ? si.boss.hp : 0,
      bossMaxHp: battle && battle.enemy ? Math.max(1, Math.round(battle.enemy.maxHp)) : si ? si.boss.hp : 1,
      bossHpPct: (() => {
        const hp = battle && battle.enemy ? battle.enemy.hp : si ? si.boss.hp : 0;
        const max = battle && battle.enemy ? battle.enemy.maxHp : si ? si.boss.hp : 1;
        return max > 0 ? Math.round((hp / max) * 100) : 100;
      })(),
      // BOSS 每秒回血（词条含"回血"时 = 最大血量 × healRatioPerSec，否则 0）
      bossHealPerSec: (() => {
        const a = (RPG.CONFIG && RPG.CONFIG.bossAffix) || {};
        const list = si && Array.isArray(si.bossAffixes) ? si.bossAffixes : [];
        if (!list.includes('回血')) return 0;
        const max = battle && battle.enemy ? battle.enemy.maxHp : si ? si.boss.hp : 0;
        return Math.round(max * (Number(a.healRatioPerSec) || 0));
      })(),
      // 我方 DPS 估算：攻击 ÷ 出手间隔（技能 buff 不计，AI 只看量级）
      myDps: (() => {
        if (!RPG.Stats) return 0;
        const atk = RPG.Stats.atkFor(s.level, s.characterId);
        const iv = RPG.Stats.attackIntervalFor(s.characterId) / 1000;
        return iv > 0 ? Math.round(atk / iv) : 0;
      })(),
      minionCount: battle && Array.isArray(battle.enemies) ? battle.enemies.filter((e) => e && e.active && e.isMinion).length : 0,
      hpPct: maxHp > 0 ? Math.round((Math.max(0, s.hp) / maxHp) * 100) : 0,
      // 对数成长倍率（AI 用来判断关卡难度梯度）
      rateReward: si ? si.rateReward : 1,
      rateHp: si ? si.rateHp : 1,
      rateAtk: si ? si.rateAtk : 1,
      rateSpeed: si ? si.rateSpeed : 1,
      stageRoundGold: si ? si.roundGold : 0,
      perKillReward: si ? { gold: si.perKill.gold, exp: si.perKill.exp } : null,
      // 盲盒角色（永久锁定）
      characterId: s.characterId || (RPG.Characters ? RPG.Characters.currentId() : ''),
      characterName: s.characterId || (RPG.Characters ? RPG.Characters.currentId() : ''),
      characterRare: RPG.Characters ? RPG.Characters.isRare(s.characterId) : false,
      monster: si ? { atk: si.monster.atk, hp: si.monster.hp, interval: si.monster.interval } : null,
      boss: si ? { atk: si.boss.atk, hp: si.boss.hp, interval: si.boss.interval } : null
    };
  }

  // ---------- 2. 指令分发（只预留分支，暂不真正改变战斗） ----------
  const HANDLERS = {
    keepFight(state) {
      console.log('[AI] keepFight → 继续自动战斗（无需干预）', state);
      // TODO: 后续可在这里收窄刷怪频率 / 取消撤退等待
    },
    heal(state) {
      // 真调用嗑药接口：有瓶 + 没满血才回血，其余情况由 usePotion 自己提示
      const r = RPG.Potion ? RPG.Potion.usePotion('hp') : { ok: false, reason: 'no-potion-api' };
      console.log('[AI] heal → 尝试嗑血瓶：', r, state);
      if (r && r.ok && RPG.AiLog) {
        const hpPct = state && Number(state.hpPct);
        RPG.AiLog.push(`补血 ${isFinite(hpPct) ? hpPct : '?'}%` + (hpPct <= 50 ? '，转苟住' : ''));
      }
    },
    retreat(state) {
      const b = RPG.battle;
      // BOSS 战里 = 放弃本次挑战，退回本关刷小怪（不扣金币）；非 BOSS 战 = 保持节奏、优先回血等待
      if (b && b.bossFight && typeof b.abortBossFight === 'function') {
        const r = b.abortBossFight('AI 战术撤退');
        console.log('[AI] retreat → 放弃本次 BOSS 挑战，退回本关刷小怪：', r, state);
        if (r && r.ok && RPG.AiLog) RPG.AiLog.push('放弃 BOSS，退回小怪');
        return;
      }
      console.log('[AI] retreat → 非 BOSS 战：保持当前节奏、优先回血等待', state);
    },
    // 关卡指令：组队时客户端不许自己开下一关（关卡由主机统一控制）
    nextStage(state) {
      const b = RPG.battle;
      if (!b) return;
      if (RPG.Party && RPG.Party.isClient && RPG.Party.isClient()) {
        console.log('[AI] nextStage → 组队中由主机控制关卡，跳过');
        return;
      }
      const r = b.challengeNextStage();
      console.log('[AI] nextStage → 尝试挑战下一关：', r);
      if (r && r.ok && RPG.AiLog) RPG.AiLog.push(`推进：挑战第 ${RPG.state.currentStage} 关`);
    },
    startBossFight(state) {
      const b = RPG.battle;
      if (!b) return;
      if (RPG.Party && RPG.Party.isClient && RPG.Party.isClient()) {
        console.log('[AI] startBossFight → 组队中由主机控制关卡，跳过');
        return;
      }
      const r = b.startBossFight();
      console.log('[AI] startBossFight → 尝试挑战 BOSS：', r);
      // 开打日志由 BattleScene.startBossFight 统一记录（含词条战术），这里不重复写
    }
  };

  function dispatchAiCommand(cmd) {
    const name = String(cmd || '').trim();
    console.log(`[AI] 收到指令: ${name}`);
    const fn = HANDLERS[name];
    if (typeof fn !== 'function') {
      console.warn(`[AI] 未知指令，已忽略: "${name}"（可用: keepFight / heal / retreat / nextStage / startBossFight）`);
      return false;
    }
    try {
      fn(getGameState());
    } catch (e) {
      console.error('[AI] 指令执行出错', e);
      return false;
    }
    return true;
  }

  // ---------- 3. 拼请求体 ----------
  const SYSTEM_PROMPT =
    '你是桌面挂机 RPG 的战斗战术代理，只控制当前这台机器上的角色。' +
    '输入是当前状态 JSON（关卡、词缀、怪物/BOSS 属性、血量、金币、背包）。' +
    'BOSS 关的 bossAffix 是数组（0~2 条词条，A 组进攻压力：狂暴/破甲；B 组机制资源：回血/减疗/召小怪），' +
    '当前版本只会出现「A 组 1 条 + B 组 1 条」的跨组双词条（组内互斥），A+A / B+B 不会触发。' +
    '必须把数组里所有词条放在一起综合判断。' +
    '【BOSS 词条专项应对（优先级高于基础战术，但不得违反底线）】' +
    '狂暴（BOSS 全程攻击 ×1.3）：全程伤害更高 → 不长时间持续承伤；bossRecommendPower 卡线时严格给红瓶留量；平稳输出不强行 rush；hpPct 持续走低就转苟住回血（heal）。' +
    '破甲（BOSS 命中玩家时该次伤害 ×1.25）：尽量少被命中，规避连续吃伤害 → 被命中掉血后优先后撤回血（heal，血线很危险则 retreat），不要持续贴脸输出。' +
    '回血（BOSS 周期性恢复血量）：用 myDps 与 bossHealPerSec 评估 → myDps <= bossHealPerSec 时必须 retreat（放弃本次 BOSS，退回小怪挂机）；追得上就集中输出快速 rush，禁止无限拉扯。' +
    '减疗（全队所有回血、治疗效果降低）：抬高安全血线阈值，hpPct<=60 就 heal，禁止残血才补；尽量规避不必要伤害。' +
    '召小怪（BOSS 定时召唤增援）：minionCount>0 时优先清小怪、防伤害叠加，不得无视小怪直接集火 BOSS；小怪密集时保命优先（heal）。' +
    '【双词条组合倾向（当前版本仅 A+B 跨组组合可触发）】' +
    '狂暴+回血：极高风险，禁止拉锯。myDps 不足 bossHealPerSec 直接 retreat，足够则集中快速 rush。' +
    '狂暴+减疗：极高风险，BOSS 伤害高且回血打折，保守打法，提前补给，严控血线。' +
    '狂暴+召小怪：极高风险，优先清小怪、严控血线、储备药品、不贪输出。' +
    '破甲+回血：高风险，不能长时间拉扯；输出不足直接 retreat。' +
    '破甲+减疗：极高风险，被击中代价高且回血效率下降，最大化保守：减少承伤、提前补给。' +
    '破甲+召小怪：中高风险，清小怪优先，降低同时承受的伤害总量。' +
    '（预留组合 回血+减疗、回血+召小怪：当前版本不会出现，若出现按"不能拖/别让压力叠加"处理。）' +
    '【底线】优先节约金币、规避战败扣罚；胜算不足不在 BOSS 战强行挑战（下 retreat 退回小怪）。' +
    '注意：嗑药、技能释放由本地规则自动执行，你只需要下发指令，不要讨论具体操作。' +
    '决策原则：优先保证存活与收益，节约金币，规避高风险重铸（重铸只由本地规则对 ⭐⭐⭐ 金/红执行，你不要讨论它）。' +
    '只允许输出一个指令名，不要解释、不要标点、不要换行：keepFight（继续自动战斗）、heal（危险需要补血）、' +
    'retreat（BOSS 战放弃本次挑战 / 非 BOSS 战等血线）、nextStage（本关进度已满，进下一关）、startBossFight（BOSS 关进度已满，开打 BOSS）。';

  function buildRequestBody(state) {
    const c = cfg();
    return {
      model: c.modelName,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `当前状态：${JSON.stringify(state)}\n请只输出一个指令名（keepFight / heal / retreat / nextStage / startBossFight）。`
        }
      ],
      temperature: 0.2,
      max_tokens: 16,
      stream: false
    };
  }

  // ---------- 4. 本地底层逻辑（固定写死，不调用大模型） ----------
  // 技能冷却好了就用；喝药交给独立的 RPG.AutoPotion（不依赖 AI 开关，避免两处重复嗑药）
  function localTick() {
    if (!cfg().enableAi) return;
    const s = RPG.state;
    if (!s || !(s.hp > 0)) return;
    try {
      const sk = RPG.Skills;
      if (sk && sk.def() && sk.cooldownLeft() <= 0) {
        const cost = sk.spCost();
        if ((Number(s.sp) || 0) >= cost) {
          const r = sk.activate();
          if (r && r.ok && RPG.AiLog) {
            const d = sk.def();
            RPG.AiLog.push(`技能 ${d.name}` + (d.kind === 'goldCrit' ? '：金币×1.7' : ''));
          }
        }
      }
    } catch (e) {
      console.error('[AI] 本地逻辑出错', e);
    }
  }

  // ---------- 5. 套装：自动穿戴最优（只挑 1 星以上，弱于身上的一律不动） ----------
  function bestSetIndex() {
    const inv = RPG.Inventory;
    if (!inv) return -1;
    let best = -1;
    let bestStars = 0;
    let bestOverall = -999;
    inv.list().forEach((it, i) => {
      if (!it || it.type !== 'set') return;
      const c = inv.compare(it);
      if (!c || c.stars <= 0) return;
      if (c.stars > bestStars || (c.stars === bestStars && c.overall > bestOverall)) {
        best = i;
        bestStars = c.stars;
        bestOverall = c.overall;
      }
    });
    return best;
  }

  function autoEquipBest() {
    const inv = RPG.Inventory;
    if (!inv) return null;
    const i = bestSetIndex();
    if (i < 0) return null;
    const r = inv.equip(i);
    if (r && r.ok) {
      console.log(`[AI] 自动换上更强的套装：${inv.setName(r.setId)}${r.purged && r.purged.length ? `（清理 ${r.purged.length} 件更弱的）` : ''}`);
      if (RPG.saveNow) RPG.saveNow();
      return r;
    }
    return null;
  }

  // 自动重铸：默认关闭；只会对「⭐⭐⭐ 且 金/红」的套装动手，其余完全跳过
  function autoReforge() {
    if (!cfg().autoReforgeByAi) return null;
    const inv = RPG.Inventory;
    const s = RPG.state;
    if (!inv || !s) return null;
    let acted = false;
    inv.list().forEach((it, i) => {
      if (!it || it.type !== 'set') return;
      if (!inv.canReforge(i)) return;
      const r = inv.reforge(i);
      if (r && r.ok) {
        acted = true;
        console.log(`[AI] 自动重铸 -${r.cost}金：${inv.setName(r.oldId)} → ${r.name}${r.up ? '（升级）' : '（没升）'}`);
      }
    });
    if (acted && RPG.saveNow) RPG.saveNow();
    return acted;
  }

  // ---------- 6. 定时决策循环（高层战术，真实请求 + 动态频率） ----------
  let timer = null;
  let localTimer = null;
  let ticks = 0;
  let lastSig = '';
  let inFlight = false;

  // 小怪阶段 30 秒一次；遇到 BOSS、自己血量低于一半、或队友残血/倒下 → 5 秒高频
  function currentInterval() {
    const c = cfg();
    const st = getGameState();
    const lowHp = st.lowHp || (st.maxHp > 0 && st.hp / st.maxHp < 0.5);
    const mates = (RPG.Party && RPG.Party.getState && RPG.Party.getState().players) || [];
    const mateHurt = mates.some((p) => !p.isSelf && (p.down || (p.maxHp > 0 && p.hp / p.maxHp < 0.4)));
    const fast = st.stageIsBoss || lowHp || mateHurt || st.dead;
    const ms = fast ? c.aiFastIntervalMs : c.aiSlowIntervalMs;
    return Math.max(1000, Math.floor(Number(ms) || 5000));
  }

  // 状态指纹：只保留和战术决策相关的字段，状态没变就不发请求，省 token
  function signatureOf(st) {
    const hpBucket = st.maxHp > 0 ? Math.round((st.hp / st.maxHp) * 10) : 0;
    return [
      st.stage,
      st.stageIsBoss ? 1 : 0,
      st.stageCleared ? 1 : 0,
      st.stageKillProgress,
      hpBucket,
      st.gold,
      st.inventoryUsed,
      st.equippedSet,
      st.characterId,
      st.dead ? 1 : 0
    ].join('|');
  }

  async function requestDecision(state) {
    const c = cfg();
    if (!isReady(c)) return null;
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 12000);
    // 本地 Ollama 不校验 Key，也不需要 Authorization 头；云端模型才带 Bearer
    const headers = { 'Content-Type': 'application/json' };
    const key = String(c.apiKey || '').trim();
    if (key && !isLocalEndpoint(c)) headers.Authorization = `Bearer ${key}`;
    try {
      const res = await fetch(c.modelEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildRequestBody(state)),
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const text = String(
        (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || ''
      ).trim();
      const m = text.match(/keepFight|heal|retreat|nextStage|startBossFight/);
      return { cmd: m ? m[0] : '', raw: text };
    } catch (e) {
      console.warn('[AI] 请求失败：', e.message);
      return { error: e.message };
    } finally {
      clearTimeout(to);
    }
  }

  async function runDecision(force) {
    const c = cfg();
    if (!c.enableAi) return;
    // 本地固定逻辑每次都跑：自动穿戴最优装备 + 自动重铸（仅 ⭐⭐⭐ 金/红）
    autoEquipBest();
    autoReforge();
    const state = getGameState();
    RPG.AI.lastState = state;

    const sig = signatureOf(state);
    const changed = sig !== lastSig;
    if (!force && !changed && !state.stageIsBoss && !state.lowHp && !state.dead) {
      console.log('[AI] 状态无变化，跳过本次 API 请求（省 token）');
      return;
    }
    lastSig = sig;

    if (!isReady(c)) return;
    if (inFlight) return;
    inFlight = true;
    ticks += 1;
    const r = await requestDecision(state);
    inFlight = false;
    if (r && r.cmd) {
      console.log(`[AI] #${ticks} 模型返回指令：${r.cmd}（原始：${JSON.stringify(r.raw).slice(0, 80)}）`);
      dispatchAiCommand(r.cmd);
    } else if (r && r.error) {
      console.warn(`[AI] #${ticks} 未拿到指令：${r.error}`);
    } else if (r && !r.cmd) {
      console.warn(`[AI] #${ticks} 模型没有返回合法指令：${JSON.stringify(r.raw).slice(0, 80)}`);
    }
  }

  function scheduleNext() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      timer = null;
      if (!cfg().enableAi) return;
      await runDecision();
      if (cfg().enableAi) scheduleNext();
    }, currentInterval());
  }

  function setEnabled(v) {
    const c = cfg();
    c.enableAi = !!v;
    // AI 开启即同步启用自动重铸（只对 ⭐⭐⭐ 金/红）；关闭 AI 一并停掉，避免无人看管时花金币
    c.autoReforgeByAi = !!v;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (localTimer) {
      clearInterval(localTimer);
      localTimer = null;
    }
    if (c.enableAi) {
      console.log(
        `[AI] 已开启：接管本机角色；小怪 ${c.aiSlowIntervalMs}ms / BOSS·残血 ${c.aiFastIntervalMs}ms；自动重铸=开（仅 ⭐⭐⭐ 金/红）`
      );
      localTick();
      localTimer = setInterval(localTick, 1000);
      runDecision(true);
      scheduleNext();
    } else {
      console.log('[AI] 已关闭：本机角色交回玩家，自动重铸同步关闭');
    }
    // 开关状态写回 config.dat（加密），下次启动保持
    if (RPG.saveConfig) RPG.saveConfig();
    return c.enableAi;
  }

  function setAutoReforge(v) {
    cfg().autoReforgeByAi = !!v;
    console.log(`[AI] 自动重铸：${cfg().autoReforgeByAi ? '开（仅 ⭐⭐⭐ 金/红）' : '关'}`);
    return cfg().autoReforgeByAi;
  }

  function init() {
    // 云端模型没有 API Key 视为"开关被锁"；本地 Ollama 模型不需要 Key
    if (!isReady(cfg())) {
      if (cfg().enableAi) {
        console.warn('[AI] CONFIG.ai.apiKey 为空，AI 开关已禁用，本次强制关闭');
        setEnabled(false);
      } else {
        console.log('[AI] 关闭状态（未填 API Key：点 HUD 底部「AI 策略」提示，或「背包 → 设置」填写 Key 后即可开启）');
      }
      return;
    }
    if (cfg().enableAi) setEnabled(true);
    else console.log('[AI] 关闭状态（enableAi = false：点 HUD 底部「AI 策略」提示，或「背包 → 设置」里的开关即可开启）');
  }

  RPG.AI = {
    getGameState,
    dispatchAiCommand,
    buildRequestBody,
    setEnabled,
    setAutoReforge,
    isAutoReforge: () => !!cfg().autoReforgeByAi,
    autoEquipBest,
    bestSetIndex,
    isEnabled: () => !!cfg().enableAi,
    init,
    lastState: null
  };

  // 方便在 DevTools 里手测：dispatchAiCommand('heal')
  window.dispatchAiCommand = dispatchAiCommand;
  window.getGameState = getGameState;
})();

