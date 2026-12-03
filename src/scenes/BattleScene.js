/* 战斗场景：挂机自动战斗，纯自动，无需鼠标操作
 * 数值全部走 RPG.Stage / RPG.Stats（对数成长，config.js 里可调）。
 */
(function () {
  const RPG = window.RPG;

  class BattleScene extends Phaser.Scene {
    constructor() {
      super('Battle');
    }

    // 美术素材位：有 PNG 才进队列，缺席的后面用占位纹理补齐
    preload() {
      if (RPG.Assets) RPG.Assets.preload(this);
    }

    create() {
      RPG.Art.build(this);
      if (RPG.Assets) RPG.Assets.ensure(this);

      // 供 AI 框架读取"是否倒地"等运行时状态（只读引用，不改变战斗逻辑）
      window.RPG.battle = this;

      this.state = window.RPG.state;
      this.W = this.scale.width;
      this.H = this.scale.height;
      // 脚底贴着任务栏上沿（画布底会被任务栏压住一截，不能直接用 H）
      this.groundY = RPG.screenBottom ? RPG.screenBottom(this.H) : this.H - 40;
      this.enemies = []; // 同屏小怪（上限 CONFIG.maxMonstersOnField）
      this.dead = false;
      this.bossFight = false; // 是否正在打 BOSS（BOSS 战时清掉小怪、暂停补怪）
      this.activeBossAffixes = []; // 正在生效的 BOSS 词条（开打时从当前关的快照同步）
      this.bossAffixTimers = []; // 回血 / 召小怪 的定时器

      // 原来脚下有一圈半透明地面投影，透明桌面下看着就是个"灰圈"，已去掉

      // ---- HUD 位置 → 战斗区横向范围 ----
      // 右下角（默认）：HUD 贴右，战斗区 [0,322]，怪物刷在 [78,292]
      // 左下角 / 左上角：HUD 贴左，战斗区 [196,460]，怪物刷在 [274,426]
      // 勇者站在「刷怪区间」的正中间，左右场地一样宽——不然勇者偏右，右边只剩一小截，
      // 怪只能挤在勇者右侧贴脸，看着就像刷到人身上了
      const hudOnLeft = (window.RPG.hudCorner || 'bottom-right') !== 'bottom-right';
      this.stageLeft = hudOnLeft ? 196 : 0;
      const zoneLo = this.stageLeft + 78;
      const zoneHi = Math.min(this.stageLeft + 292, this.W - 34);
      this.stageCx = (zoneLo + zoneHi) / 2; // 勇者 / 居中飘字用的战斗区中心

      // 角色：美术资源位（64×64 通道，缺图自动走占位），按目标高度换算缩放保证换图后大小不变
      const heroKey = RPG.Assets ? RPG.Assets.battleKey(this.state.characterId) : 'hero';
      this.heroSprite = this.add
        .image(this.stageCx, this.groundY, heroKey)
        .setOrigin(0.5, 1)
        .setScale(RPG.Assets ? RPG.Assets.scaleFor(this, heroKey, 84) : 2.4)
        .setDepth(3);
      // 隐龙专用特效通道（只有 passive==='dragon' 才挂，其他角色返回 null）
      this.heroAura = RPG.Assets ? RPG.Assets.attachAura(this, this.heroSprite, this.state.characterId) : null;
      this.tweens.add({
        targets: this.heroSprite,
        y: this.groundY - 4,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      const C = RPG.CONFIG;
      // 勇者出手间隔：各角色基础间隔（疾风【迅击】-10%，【瞬斩】期间再 -30%）
      // 用「每次出手后重新排下一次」的方式，技能 buff 生效/失效能即时反映
      this.scheduleNextAttack();
      this.time.addEvent({ delay: C.regenIntervalMs, loop: true, callback: this.onRegenTick, callbackScope: this });
      this.time.addEvent({ delay: 5000, loop: true, callback: this.onAutoSave, callbackScope: this });
      // 技能自动释放：冷却好了、SP 够就放（不依赖 AI 开关；AI 开着时它的 localTick 会先抢一次，冷却检查会自己让路）
      this.time.addEvent({ delay: 1000, loop: true, callback: this.onSkillTick, callbackScope: this });

      // HUD 覆盖层
      this.scene.launch('Hud');

      // 入场先放两只（同屏上限见 CONFIG.maxMonstersOnField）
      this.time.delayedCall(600, () => this.fillMonsters(2));
    }

    // HUD 收起时把整个战斗画面（勇者、小怪、飘字、特效）整体右移，填掉侧栏留下的空白。
    // 用主相机 scrollX 平移：所有对象与战斗逻辑坐标都不变，展开时移回来即可。
    setStageShift(px, animate = true) {
      const cam = this.cameras && this.cameras.main;
      if (!cam) return;
      const target = -Math.round(px || 0); // scrollX 取负 = 画面右移
      this.tweens.killTweensOf(cam);
      if (!animate) {
        cam.setScrollX(target);
        return;
      }
      this.tweens.add({ targets: cam, scrollX: target, duration: 280, ease: 'Cubic.easeOut' });
    }

    // ---------- 刷怪 ----------    // 同屏怪物上限：低等级只有 1~2 只（不然开局就被三只小怪围死），
    // 等级越高逐步放开，硬上限由 CONFIG.maxMonstersOnField 兜底（防卡顿）
    fieldCap() {
      const hard = Math.max(1, Math.floor(Number(RPG.CONFIG.maxMonstersOnField) || 1));
      const lv = Math.max(1, Math.floor(Number(this.state.level) || 1));
      return Math.min(hard, 1 + Math.floor(lv / 8));
    }

    fillMonsters(count) {
      const s = this.state;
      if (this.dead || s.hp <= 0 || this.bossFight) return;
      const want = Math.max(0, Math.floor(typeof count === 'number' ? count : 1));
      for (let i = 0; i < want; i++) {
        if (this.enemies.length >= this.fieldCap()) break;
        this.spawnMonster();
      }
    }

    // 挑一个刷怪落点：战斗区右侧被侧栏占掉（x≥322）时怪物只在 [78,292] 刷；
    // 侧栏在左（左下 / 左上）时战斗区变成 [196,460]，怪物对应右移。
    // 先随机站边（两侧都要有怪，不然永远只在一边刷），再让落点离勇者留出一个交战距离——
    // 太近会糊在人物身上，落在勇者另一侧就像从背后冒出来。
    spawnX() {
      const rangeLo = this.stageLeft + 78;
      const rangeHi = Math.min(this.stageLeft + 292, this.W - 34);
      const cx = this.stageCx;
      const wantGap = Math.max(48, Number(RPG.CONFIG.monsterMinGap) || 68);
      const rightRoom = rangeHi - cx;
      const leftRoom = cx - rangeLo;
      const side = Math.random() < 0.5 ? -1 : 1;
      const room = side < 0 ? leftRoom : rightRoom;
      if (room >= wantGap) {
        return side < 0 ? Phaser.Math.Between(rangeLo, cx - wantGap) : Phaser.Math.Between(cx + wantGap, rangeHi);
      }
      // 这一侧场地本身就不宽，只能把怪压在场地尽头，保证它不会跨到勇者身上去
      return side < 0 ? rangeLo : rangeHi;
    }

    spawnMonster() {
      const s = this.state;
      if (this.dead || s.hp <= 0 || this.bossFight) return null;
      if (this.enemies.length >= this.fieldCap()) return null;

      const info = RPG.Stage.info(s);
      const x = this.spawnX();
      const mKey = RPG.Assets ? RPG.Assets.monsterKey() : 'slime';
      const mScale = RPG.Assets ? RPG.Assets.scaleFor(this, mKey, 44) : 2.0;
      const e = this.add.image(x, this.groundY, mKey).setOrigin(0.5, 1).setScale(mScale).setDepth(2).setAlpha(0);

      // 属性来自当前关卡的公式（对数成长）
      e.hp = info.monster.hp;
      e.maxHp = info.monster.hp;
      e.atk = info.monster.atk;
      e.interval = info.monster.interval;
      e.isBoss = false;
      e.baseScaleY = mScale;

      this.tweens.add({ targets: e, alpha: 1, duration: 280 });
      this.tweens.add({
        targets: e,
        scaleY: mScale * 0.86,
        duration: 720,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      // 原地小幅游走（±30px），但只往「离勇者更远」的方向漂：
      // 不然漂一会儿就蹭到勇者脸上，看着又像刷到人身上了
      const drift = Phaser.Math.Between(-30, 30);
      const keep = Math.max(44, (Number(RPG.CONFIG.monsterMinGap) || 68) - 10);
      const tx = Math.abs(x + drift - this.stageCx) < keep ? x - drift : x + drift;
      this.tweens.add({
        targets: e,
        x: tx,
        duration: 1500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      // 每只怪有自己的攻击节拍（间隔 = 关卡公式算出来的值）
      e.atkTimer = this.time.addEvent({
        delay: Math.max(120, Math.round(e.interval)),
        loop: true,
        callback: () => this.monsterStrike(e)
      });

      this.enemies.push(e);
      this.faceEnemy(x);
      this.faceMonsters();
      return e;
    }

    // ---------- 战斗 ----------
    // 当前出手间隔（毫秒）：基础间隔 × 技能【瞬斩】倍率
    currentAttackInterval() {
      const charId = this.state.characterId;
      const base = RPG.Stats.attackIntervalFor(charId);
      const mult = RPG.Skills ? RPG.Skills.intervalMult(charId) : 1;
      return Math.max(150, Math.round(base * mult));
    }
    // 技能节拍：冷却好了 + SP 够 → 自动放一次（演出走 onSkillCast）。
    // 蓝不够就什么都不做，基础攻击照旧（基础攻击完全不看 SP，永远不会站着不动）
    onSkillTick() {
      const s = this.state;
      const sk = RPG.Skills;
      if (!sk || this.dead || !s || s.hp <= 0) return;
      const charId = s.characterId;
      if (!sk.def(charId)) return;
      if (sk.cooldownLeft(charId) > 0) return;
      if ((Number(s.sp) || 0) < sk.spCost(charId)) return;
      const r = sk.activate(charId);
      if (r && r.ok && RPG.AiLog) RPG.AiLog.push(`技能 ${r.skill}`);
    }
    // 排下一次出手（每次出手后重排，buff 变化能立刻生效；死了也继续排，复活后能自动接上）
    scheduleNextAttack() {
      if (this.attackEvent) this.attackEvent.remove();
      this.attackEvent = this.time.delayedCall(this.currentAttackInterval(), () => this.onAttackTick());
    }
    onAttackTick() {
      const s = this.state;
      if (this.dead || s.hp <= 0) {
        this.scheduleNextAttack();
        return;
      }

      const alive = this.enemies.filter((m) => m && m.active);
      if (!alive.length) {
        this.fillMonsters(1);
        this.scheduleNextAttack();
        return;
      }

      // 打最近的一只
      const heroX = this.heroSprite.x;
      let target = alive[0];
      let best = Infinity;
      alive.forEach((m) => {
        const d = Math.abs(m.x - heroX);
        if (d < best) {
          best = d;
          target = m;
        }
      });

      // 基础伤害；隐龙【敛财】期间暴击率 +15%（暴击 ×1.5）
      let dmg = RPG.Stats.atkFor(s.level) + Phaser.Math.Between(0, 3);
      const critChance = RPG.Skills ? RPG.Skills.critChance(s.characterId) : 0;
      const isCrit = critChance > 0 && Math.random() < critChance;
      if (isCrit) dmg = Math.round(dmg * (Number(RPG.CONFIG.critMult) || 1.5));

      this.faceEnemy(target.x);

      // 命中结算放在「打击真正落到怪物身上」的那一帧：四个职业的动作节奏不同
      // （铁甲一刀即中、疾风箭要飞一段），掉血 / 飘字 / 红闪跟着命中帧走才对得上。
      const onHit = () => {
        if (!target || !target.active) return;
        target.hp -= dmg;

        // 岐医【愈心】：每次命中回复本次伤害的 10%（封顶最大生命；BOSS 减疗词条下打折）
        const lsr = RPG.Stats.lifestealRatio(s.characterId);
        if (lsr > 0) {
          const maxHp = RPG.Stats.maxHpFor(s.level);
          const heal = Math.max(1, Math.floor(dmg * lsr * RPG.Stage.healMult()));
          if (s.hp < maxHp) {
            s.hp = Math.min(maxHp, s.hp + heal);
            this.floatText(this.heroSprite.x - 14, this.groundY - 78, `+${heal}`, 0x8ef0a2);
          }
        }

        this.floatText(target.x, target.y - 34, `-${dmg}${isCrit ? ' 暴击' : ''}`, isCrit ? 0xffd166 : 0xffffff);
        this.tintFlash(target, isCrit ? 0xffd166 : 0xff7a7a);

        if (target.hp <= 0) this.killMonster(target);
      };

      this.basicAttack(target, onHit);
      this.scheduleNextAttack();
    }

    // 单只怪出手（独立节拍）：先做攻击动作，扑到勇者身上那一帧才结算伤害
    monsterStrike(m) {
      const s = this.state;
      if (!m || !m.active || this.dead || s.hp <= 0) return;
      if (!this.heroSprite) return;

      // 朝向：怪物在勇者哪一侧，就往哪一侧扑（扑的动作 = 压低身子 + 前倾 + 轻微跃起）
      const dir = m.x > this.heroSprite.x ? -1 : 1;
      const baseSy = m.baseScaleY || m.scaleY;
      const baseY = this.groundY;
      this.tweens.add({
        targets: m,
        angle: 16 * dir,
        scaleY: baseSy * 0.86,
        y: baseY - 9,
        duration: 95,
        yoyo: true,
        ease: 'Sine.easeOut',
        onComplete: () => {
          m.angle = 0;
          m.scaleY = baseSy;
          m.y = baseY;
        }
      });
      // 挥击弧：从怪物身前扫向勇者，红黑色（跟勇者受击的红闪对齐）
      const swipe = this.add
        .image(m.x + 22 * dir, this.groundY - 34, 'slash_red')
        .setDepth(6)
        .setScale(1.7)
        .setAngle(-16 * dir)
        .setAlpha(1);
      this.tweens.add({
        targets: swipe,
        x: this.heroSprite.x - 4 * dir,
        alpha: 0,
        scale: 1.25,
        duration: 170,
        ease: 'Quad.easeOut',
        onComplete: () => swipe.destroy()
      });

      // 延迟到「扑到」的那一格再扣血：怪物被勇者打死也不影响（结算前会再判一次 active）
      this.time.delayedCall(110, () => this.applyMonsterHit(m));
    }

    // 怪物命中结算（单独抽出来，方便跟攻击动作对齐）
    applyMonsterHit(m) {
      const s = this.state;
      if (!m || !m.active || this.dead || s.hp <= 0) return;

      // 减伤：铁甲【坚甲】×0.9，铁壁技能生效期间再 ×0.8（枯败流血不吃减免）
      const rawDmg = (m.atk || 0) + Phaser.Math.Between(0, Math.max(0, Math.floor(Number(RPG.CONFIG.monsterAtkVariance) || 0)));
      const skillMult = RPG.Skills ? RPG.Skills.damageReductionMult(s.characterId) : 1;
      // 破甲词条：BOSS 的命中额外放大（只对 BOSS 本体生效，召唤出来的小怪不算）
      const armorBreak = m.isBoss && this.activeBossAffixes.includes('破甲') ? RPG.Stage.bossTakenMult() : 1;
      const dmg = Math.max(
        1,
        Math.round(rawDmg * RPG.Stats.damageTakenMult(s.characterId) * skillMult * armorBreak)
      );
      s.hp = Math.max(0, s.hp - dmg);

      this.tintFlash(this.heroSprite, 0xff5252);
      this.cameras.main.shake(120, 0.0035);
      this.burst(this.heroSprite.x, this.groundY - 44, 0xff6b6b, 0.7);
      this.floatText(this.heroSprite.x + 6, this.groundY - 74, `-${dmg}`, 0xff6b6b);

      // 枯败词缀：命中就挂上持续流血（只在本关生效，切关重新随词缀一起清掉）
      if (s.hp > 0 && RPG.Stage.affixOf(s) === '枯败') this.startBleed();

      if (s.hp <= 0) this.killHero();
    }

    // ---------- 枯败词缀：命中附加持续流血 ----------
    // 每秒扣「玩家最大血量的固定比例」，持续 N 秒；再被命中只刷新时长，不叠加层数；
    // 直接被扣血，不经过 any 减伤（本作目前没有防御减免，这里显式不走 monsterHit 的方差）
    startBleed() {
      const s = this.state;
      if (!s) return;
      const b = RPG.Stage.bleedInfo(s.level);
      if (!b.active) return;
      this.bleedDps = b.dps;
      this.bleedTicks = b.seconds;
      if (!this.bleedTimer) {
        this.bleedTimer = this.time.addEvent({
          delay: 1000,
          loop: true,
          callback: () => this.bleedTick()
        });
        console.log(`[affix] 枯败流血开始：-${this.bleedDps} HP/秒，持续 ${this.bleedTicks} 秒`);
      }
      this.floatText(this.heroSprite.x - 12, this.groundY - 96, '枯败·流血', 0xc08bff);
    }

    bleedTick() {
      const s = this.state;
      if (!s || this.dead || s.hp <= 0 || !this.bleedTicks) {
        this.stopBleed();
        return;
      }
      this.bleedTicks -= 1;
      const dmg = Math.max(1, Math.round(Number(this.bleedDps) || 1));
      s.hp = Math.max(0, s.hp - dmg);
      this.floatText(this.heroSprite.x + 10, this.groundY - 92, `-${dmg} 流血`, 0xb98cff);
      this.tintFlash(this.heroSprite, 0xb26bff);
      if (!this.bleedTicks) this.stopBleed();
      if (s.hp <= 0) this.killHero();
    }

    stopBleed() {
      this.bleedTicks = 0;
      if (this.bleedTimer) {
        this.bleedTimer.remove();
        this.bleedTimer = null;
      }
    }

    onRegenTick() {
      const s = this.state;
      if (this.dead || s.hp <= 0) return;
      const maxHp = RPG.Stats.maxHpFor(s.level);
      if (s.hp < maxHp) s.hp = Math.min(maxHp, s.hp + RPG.CONFIG.heroRegenPerTick);
      // 自然回气：技能是耗蓝的大招，蓝不能只靠买药，否则关掉 AI 就永远放不出技能
      const maxSp = RPG.Stats.maxSpFor(s.level);
      const spNow = Number(s.sp) || 0;
      if (spNow < maxSp) {
        const gain = Math.max(1, Math.round(maxSp * (RPG.CONFIG.spRegenRatioPerTick || 0)));
        s.sp = Math.min(maxSp, spNow + gain);
      }
      this.enemies.forEach((m) => {
        if (m && m.active) m.hp = Math.min(m.maxHp, m.hp + RPG.CONFIG.enemyRegenPerTick);
      });
    }

    // ---------- 击杀 / 掉落 ----------
    killMonster(m) {
      const s = this.state;
      const stageNo = Math.max(1, Math.floor(Number(s.currentStage)) || 1);
      const info = RPG.Stage.info(s);
      const isBoss = !!m.isBoss;
      const opts = { affix: info.affix, charId: s.characterId };

      // 掉落顺序：基础 × rateReward → 贫瘠修正 → 隐龙加成 → 取整（在 Stage 里统一算）
      const rw = isBoss ? RPG.Stage.bossRewards(stageNo, opts) : RPG.Stage.monsterRewards(stageNo, opts);

      // 金币唯一来源：击杀怪物（隐龙【敛财】期间额外 ×1.7）
      const goldMult = RPG.Skills ? RPG.Skills.goldMult(s.characterId) : 1;
      const goldGain = Math.max(1, Math.floor(rw.gold * goldMult));
      // 等级上限（当前关卡 + levelCapOffset）：到顶后经验不再结算，提示去推关
      const capLv = RPG.Stats.levelCap(s);
      const capped = s.level >= capLv;
      const expGain = capped ? 0 : rw.exp;
      s.kills += 1;
      s.gold += goldGain;
      s.xp += expGain;
      // 击杀回血（各角色比例不同；隐龙的「龙驭·同调」额外回血字段预留）；BOSS 减疗词条下打折
      const maxHp = RPG.Stats.maxHpFor(s.level);
      const healMult = RPG.Stage.healMult();
      s.hp = Math.min(maxHp, s.hp + Math.round(RPG.Stats.killHealFor(s.level) * healMult));

      // 隐龙【龙驭】第二段：击杀有概率回复最大生命的 10%
      const dragonDef = RPG.Characters.def(s.characterId);
      if (dragonDef.passive === 'dragon') {
        const chance = Math.max(0, Math.min(1, Number(dragonDef.dragonKillHealChance) || 0));
        if (Math.random() < chance) {
          const heal = Math.max(1, Math.floor(maxHp * (Number(dragonDef.dragonKillHealRatio) || 0.1) * healMult));
          s.hp = Math.min(maxHp, s.hp + heal);
          this.floatText(m.x - 16, m.y - 78, `龙驭 +${heal}`, 0x7ef0a2);
        }
      }

      this.floatText(m.x, m.y - 40, `+${goldGain} 金币`, 0xffd166);
      if (capped) {
        // 到顶了：经验不涨，只偶尔提示一次「推关才解锁下一级」，别每只怪都刷一遍
        if (s.kills % 12 === 0) {
          this.floatText(m.x + 18, m.y - 62, `等级封顶 Lv${capLv}·推关解锁`, 0xc0c0c0);
        }
      } else {
        this.floatText(m.x + 18, m.y - 62, `+${expGain} 经验`, 0x8fb8ff);
      }
      this.burst(m.x, m.y - 12);

      // 套装掉落：小怪概率很低（白/绿为主），BOSS 概率显著更高（可出蓝/紫/金，红只在高关 BOSS）
      // 只掉「比身上穿的更强」的套装；背包满时自动挤掉最低品级套装
      const drop = RPG.Potion.dropSet({ stage: stageNo, isBoss });
      if (drop && drop.ok) {
        const tier = RPG.Inventory.tier(drop.setId);
        this.floatText(
          m.x,
          m.y - 84,
          `装备 ${drop.name}`,
          tier ? Phaser.Display.Color.HexStringToColor(tier.color).color : 0xffe08a
        );
        if (drop.evicted) this.floatText(m.x, m.y - 104, `背包满，丢掉 ${drop.evicted.name}`, 0xff9e9e);
        console.log(
          `[drop] ${drop.name}（攻 +${drop.stats ? drop.stats.atk : 0} / 血 +${drop.stats ? drop.stats.hp : 0} / SP +${
            drop.stats ? drop.stats.sp : 0
          }）${drop.evicted ? `，挤出 ${drop.evicted.name}` : ''}`
        );
      }

      this.removeMonster(m, true);

      const ups = RPG.State.levelUp(s);
      if (ups > 0) this.levelUpFx(ups);

      if (isBoss) {
        this.bossFight = false;
        this.clearStage(true);
        return;
      }

      // BOSS 词条召唤出来的小怪：金币/经验照给，但不推关卡进度、也不补刷普通怪
      // （否则 BOSS 战里会越打越多普通怪，还会把 BOSS 关进度刷满）
      if (m.isMinion) return;

      // 关卡进度：只统计小怪，封顶 killTarget；满了也不停战，继续刷怪刷收益
      const before = Math.max(0, Math.floor(Number(s.stageKillProgress)) || 0);
      const r = RPG.Stage.addKillProgress(s, 1);
      if (r.required > 0 && before < r.required) {
        const stageIsBoss = RPG.Stage.isBossStage(s.currentStage);
        const w = stageIsBoss ? RPG.Stage.waveInfo(s) : null;
        if (r.cleared) {
          this.floatText(
            this.stageCx,
            this.groundY - 110,
            stageIsBoss ? '小怪已清完 · 可挑战 BOSS' : '本关目标达成！可挑战下一关（继续刷怪不影响）',
            stageIsBoss ? 0xff8f8f : 0xffe08a
          );
          if (window.RPG.saveNow) window.RPG.saveNow();
        } else if (w) {
          // 清过一波就飘一句，让「清波次」这件事有个仪式感
          const prevWave = Math.min(w.count, Math.floor(before / w.per) + 1);
          const nowWave = Math.min(w.count, Math.floor(r.progress / w.per) + 1);
          if (nowWave > prevWave) {
            this.floatText(this.stageCx, this.groundY - 110, `小怪第 ${prevWave}/${w.count} 波已清`, 0xffd166);
          }
        }
      }

      const d = RPG.CONFIG.spawnDelayMs;
      this.time.delayedCall(Phaser.Math.Between(d.min, d.max), () => this.fillMonsters(1));
    }

    // 从场上移除一只怪（animate=true 播死亡动画）
    removeMonster(m, animate) {
      if (!m) return;
      if (m.atkTimer) {
        m.atkTimer.remove();
        m.atkTimer = null;
      }
      const i = this.enemies.indexOf(m);
      if (i >= 0) this.enemies.splice(i, 1);
      this.tweens.killTweensOf(m);
      if (!m.active) return;
      if (!animate) {
        m.destroy();
        return;
      }
      this.tweens.add({
        targets: m,
        alpha: 0,
        scaleY: 0.3,
        scaleX: 1.2,
        y: m.y + 6,
        duration: 320,
        ease: 'Quad.easeIn',
        onComplete: () => m.destroy()
      });
    }

    clearAllMonsters() {
      this.enemies.slice().forEach((m) => this.removeMonster(m, true));
    }

    // ---------- 关卡：通关 / 挑战 BOSS ----------
    clearStage(fromBoss) {
      this.stopBleed(); // 切关后词缀重滚，枯败流血不带到下一关
      this.endBossAffixes(); // BOSS 词条机制随关卡结束一起收掉
      // 组队时关卡由主机统一推进：客户端只提示，等主机广播新关卡
      if (RPG.Party && RPG.Party.isClient && RPG.Party.isClient()) {
        if (!this._partyWait) {
          this._partyWait = true;
          this.floatText(this.stageCx, this.groundY - 200, '本关已清空，等待主机开始下一关', 0xffe08a);
        }
        return;
      }
      const r = RPG.Stage.advance(this.state);
      this.bossFight = false;
      if (!r) return;
      const cx = this.stageCx;
      this.floatText(cx, this.groundY - 200, `第 ${r.from} 关通关！`, 0xffe08a);
      this.floatText(cx, this.groundY - 222, `+${r.bonusXp} 经验`, 0xffd166);
      if (r.ups > 0) this.levelUpFx(r.ups);
      // 不用相机闪光：透明窗口上会闪一整块黑框；改成关卡条弹一下
      if (RPG.hud && RPG.hud.pulseStageBar) RPG.hud.pulseStageBar();
      console.log(
        `[stage] 通关：${r.from} → ${r.to}${fromBoss ? '（击杀 BOSS）' : ''}，奖励 +${r.bonusXp} 经验（金币只能靠击杀），新词缀=${r.affix}`
      );
      // 房间主机 → 把新关卡广播给全队
      if (RPG.Party && RPG.Party.isHost && RPG.Party.isHost()) {
        const ni = RPG.Stage.info(this.state);
        RPG.Party.startStage({ stage: this.state.currentStage, isBoss: ni.isBoss });
      }
      // 新关清场，再补齐小怪
      this.clearAllMonsters();
      this.time.delayedCall(700, () => this.fillMonsters(this.fieldCap()));
    }

    // ---------- 组队同步 ----------
    /** 主机广播的关卡：客户端跳关（不结算奖励），清场重刷 */
    applyPartyStage(stage, isBoss) {
      if (!stage) return;
      const s = this.state;
      RPG.Stage.jumpTo(s, stage, {});
      this._partyWait = false;
      this.bossFight = false;
      this.enemy = null;
      this.stopBleed();
      this.clearAllMonsters();
      if (this.dead) this.revive();
      else s.hp = RPG.Stats.maxHpFor(s.level);
      this.floatText(this.stageCx, this.groundY - 120, `全队进入第 ${stage} 关${isBoss ? ' · BOSS' : ''}`, 0xffe08a);
      if (RPG.hud && RPG.hud.refreshStageUI) RPG.hud.refreshStageUI();
      if (RPG.saveNow) RPG.saveNow();
      this.time.delayedCall(500, () => {
        if (isBoss) this.startBossFight(true);
        else this.fillMonsters(this.fieldCap());
      });
    }

    /** 全员阵亡：本次挑战失败，退回本关起点（进度清零、复活、满血） */
    onPartyWipe() {
      this.stopBleed();
      this.bossFight = false;
      this.enemy = null;
      this.clearAllMonsters();
      const s = this.state;
      s.stageKillProgress = 0;
      this._partyWait = false;
      if (this.dead) this.revive();
      else s.hp = RPG.Stats.maxHpFor(s.level);
      this.floatText(this.stageCx, this.groundY - 130, '全员阵亡 · 本次挑战失败，退回本关起点', 0xff8080);
      this.cameras.main.shake(200, 0.004);
      if (RPG.hud && RPG.hud.refreshStageUI) RPG.hud.refreshStageUI();
      if (RPG.saveNow) RPG.saveNow();
      this.time.delayedCall(800, () => this.fillMonsters(this.fieldCap()));
    }

    // 挑战下一关（HUD 弹窗里点「进入下一关 / 强行挑战」后调这里）
    challengeNextStage() {
      const info = RPG.Stage.info(this.state);
      if (!info.cleared || info.isBoss) return { ok: false, reason: info.isBoss ? 'boss-stage' : 'not-cleared' };
      this.clearStage(false);
      return { ok: true, stage: RPG.state.currentStage };
    }

    // 挑战 BOSS：清掉小怪，只留 BOSS 一只
    startBossFight(force) {
      const s = this.state;
      const info = RPG.Stage.info(s);
      if (!info.isBoss) return { ok: false, reason: 'not-boss-stage' };
      if (!info.cleared && !force) return { ok: false, reason: 'not-cleared' };
      if (this.bossFight) return { ok: false, reason: 'boss-fighting' };
      if (this.dead || s.hp <= 0) return { ok: false, reason: 'hero-dead' };

      this.clearAllMonsters();

      const x = this.stageCx + 58; // BOSS 站在勇者右侧一点，正式立绘比 slime 大，不叠在勇者身上
      const bKey = RPG.Assets ? RPG.Assets.bossKey() : 'slime';
      const bScale = RPG.Assets ? RPG.Assets.scaleFor(this, bKey, 76) : 2.9;
      const e = this.add.image(x, this.groundY, bKey).setOrigin(0.5, 1).setScale(bScale).setDepth(2).setAlpha(0);
      // 只有还在用旧 slime 贴图时才打红色调，换成正式 BOSS 美术后保留原色
      if (bKey === 'slime') e.setTint(0xff9a9a);
      e.hp = info.boss.hp;
      e.maxHp = info.boss.hp;
      e.atk = info.boss.atk;
      e.interval = info.boss.interval;
      e.isBoss = true;

      this.tweens.add({ targets: e, alpha: 1, duration: 300 });
      this.tweens.add({
        targets: e,
        scaleY: bScale * 0.9,
        duration: 640,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      e.atkTimer = this.time.addEvent({
        delay: Math.max(120, Math.round(e.interval)),
        loop: true,
        callback: () => this.monsterStrike(e)
      });

      this.enemies.push(e);
      this.enemy = e; // 兼容旧引用
      this.bossFight = true;
      this.faceEnemy(x);
      this.floatText(x, this.groundY - 110, `第 ${info.stage} 关 BOSS 出现！`, 0xff8f8f);
      this.cameras.main.shake(220, 0.006);

      // ---------- BOSS 词条：开打时把本关词条同步成"生效中"，并挂上对应机制 ----------
      this.applyBossAffixes(info.bossAffixes || []);

      // AI 决策日志：开打 + 词条战术（只做展示）
      if (RPG.AiLog) {
        const aff = this.activeBossAffixes || [];
        RPG.AiLog.push(`开打第 ${info.stage} 关 BOSS${aff.length ? '' : '·无词条'}`);
        if (aff.length) {
          RPG.AiLog.push(`词条：${aff.join('+')}`);
          RPG.AiLog.push(`战术：${RPG.AiLog.tacticOf(aff)}`);
        }
        const cd = RPG.Characters ? RPG.Characters.def(s.characterId) : null;
        if (cd && cd.passive === 'dragon') RPG.AiLog.push('龙驭·同调：金币+12%');
      }

      console.log(
        `[stage] BOSS 战开始：第 ${info.stage} 关，HP ${info.boss.hp} / 攻击 ${info.boss.atk} / 间隔 ${info.boss.interval}ms，` +
          `推荐战力 ${info.bossRecommendPower}` +
          (this.activeBossAffixes.length
            ? `，词条 ${this.activeBossAffixes.join('+')}（战力×${info.bossAffixMultipliers.power} / 奖励×${info.bossAffixMultipliers.reward}）`
            : '，无词条')
      );
      // 组队主机 → 同步 BOSS 状态给全队
      if (RPG.Party && RPG.Party.isHost && RPG.Party.isHost()) {
        RPG.Party.startStage({ stage: info.stage, isBoss: true });
      }
      return { ok: true };
    }

    // ---------- BOSS 词条：机制生效 / 关闭 ----------
    // 词条本身只有 5 条、分组互斥（A1+B1 最多两条），这里按名单挂机制，
    // 倍率（战力/奖励）已经在 Stage.info / bossRewards 里算过，不在这里重复处理。
    applyBossAffixes(list) {
      this.activeBossAffixes = Array.isArray(list) ? list.slice(0, 2) : [];
      this.stopBossAffixTimers();
      if (!this.activeBossAffixes.length) return;

      const c = (RPG.CONFIG && RPG.CONFIG.bossAffix) || {};
      const boss = this.enemy;
      this.floatText(
        this.stageCx,
        this.groundY - 132,
        `BOSS 词条 · ${this.activeBossAffixes.join(' + ')}`,
        0xffb3d9
      );

      // 回血：每秒回复最大生命的一定比例（打不死就得快点，别拖）
      if (this.activeBossAffixes.includes('回血') && boss) {
        const ratio = Number(c.healRatioPerSec) || 0.01;
        const delay = Math.max(200, Number(c.healIntervalMs) || 1000);
        this.bossAffixTimers.push(
          this.time.addEvent({
            delay,
            loop: true,
            callback: () => {
              if (!this.bossFight || !boss.active || this.dead) return;
              const heal = Math.max(1, Math.round(boss.maxHp * ratio));
              if (boss.hp >= boss.maxHp) return;
              boss.hp = Math.min(boss.maxHp, boss.hp + heal);
              this.floatText(boss.x + 10, boss.y - 60, `+${heal}`, 0x7ef0a2);
            }
          })
        );
      }

      // 召小怪：每隔几秒塞一只小怪进来（BOSS 战期间本来不补怪，这里单独开一个口子）
      if (this.activeBossAffixes.includes('召小怪')) {
        const delay = Math.max(500, Number(c.summonIntervalMs) || 4000);
        this.bossAffixTimers.push(
          this.time.addEvent({
            delay,
            loop: true,
            callback: () => {
              if (!this.bossFight || this.dead || this.state.hp <= 0) return;
              const cap = Math.max(1, Math.floor(Number(c.summonMax) || 2));
              const minions = this.enemies.filter((m) => m && m.active && m.isMinion).length;
              if (minions >= cap) return;
              this.spawnMinion();
            }
          })
        );
      }
    }

    stopBossAffixTimers() {
      (this.bossAffixTimers || []).forEach((t) => t && t.remove());
      this.bossAffixTimers = [];
    }

    /** BOSS 战结束（击杀 / 跑尸 / 切关）：收掉词条机制，清掉召唤出来的小怪 */
    endBossAffixes() {
      this.stopBossAffixTimers();
      this.activeBossAffixes = [];
      this.enemies
        .filter((m) => m && m.active && m.isMinion)
        .slice()
        .forEach((m) => this.removeMonster(m, true));
    }

    // BOSS 召唤的小怪：属性走当前关小怪公式，但不算关卡进度（BOSS 关 killTarget = 0）
    spawnMinion() {
      const s = this.state;
      if (!s || this.dead || s.hp <= 0) return null;
      const info = RPG.Stage.info(s);
      const x = this.spawnX();
      const mKey = RPG.Assets ? RPG.Assets.monsterKey() : 'slime';
      const mScale = RPG.Assets ? RPG.Assets.scaleFor(this, mKey, 38) : 1.7;
      const e = this.add.image(x, this.groundY, mKey).setOrigin(0.5, 1).setScale(mScale).setDepth(2).setAlpha(0);
      e.setTint(0xd0a0ff);
      e.hp = info.monster.hp;
      e.maxHp = info.monster.hp;
      e.atk = info.monster.atk;
      e.interval = info.monster.interval;
      e.isBoss = false;
      e.isMinion = true;

      this.tweens.add({ targets: e, alpha: 1, duration: 240 });
      this.tweens.add({
        targets: e,
        scaleY: mScale * 0.85,
        duration: 640,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      e.atkTimer = this.time.addEvent({
        delay: Math.max(150, Math.round(e.interval)),
        loop: true,
        callback: () => this.monsterStrike(e)
      });
      this.enemies.push(e);
      this.faceMonsters();
      this.floatText(x, this.groundY - 90, '召唤！', 0xc0a0ff);
      console.log(`[boss-affix] 召小怪：BOSS 召唤了一只小怪（场上小怪 ${this.enemies.filter((m) => m && m.active && m.isMinion).length}）`);
      return e;
    }

    // AI 主动撤退：放弃本次 BOSS 挑战，退回本关刷小怪（和倒地中断的效果一致，但不扣金币）
    abortBossFight(reason) {
      if (!this.bossFight) return { ok: false, reason: 'not-boss-fight' };
      const s = this.state;
      this.bossFight = false;
      this.endBossAffixes();
      if (this.enemy) {
        this.removeMonster(this.enemy, true);
        this.enemy = null;
      }
      this.floatText(this.stageCx, this.groundY - 110, 'BOSS 战中断：留在本关继续刷怪', 0xff9e9e);
      console.log(`[stage] BOSS 战中断（${reason || '主动撤退'}），仍留在第 ${s.currentStage} 关`);
      if (RPG.hud && RPG.hud.refreshStageUI) RPG.hud.refreshStageUI();
      if (RPG.saveNow) RPG.saveNow();
      this.time.delayedCall(600, () => this.fillMonsters(1));
      return { ok: true, stage: s.currentStage };
    }

    // ---------- 倒地 / 复活 ----------
    killHero() {
      if (this.dead) return;
      this.stopBleed();
      if (RPG.Skills) RPG.Skills.reset(this.state.characterId); // 死了 buff 清掉，重新站起来要用技能再开
      this.dead = true;
      const s = this.state;
      const wasBoss = this.bossFight;

      // 死亡惩罚：扣当前持有金币的 1%（小怪）/ 5%（BOSS），上限 = 本关一轮总金币，<1 不扣
      const penalty = RPG.Stage.deathPenalty(s, wasBoss);
      if (penalty > 0) {
        s.gold = Math.max(0, s.gold - penalty);
        this.floatText(this.heroSprite.x, this.groundY - 64, `-${penalty} 金币（死亡惩罚）`, 0xff8080);
      }
      console.log(
        `[death] ${wasBoss ? 'BOSS' : '小怪'} 击杀勇者：扣除 ${penalty} 金币（剩余 ${s.gold}）`
      );

      this.floatText(this.heroSprite.x, this.groundY - 90, '倒下了…', 0xff8080);

      // BOSS 战里倒下 → 中断 BOSS 战：BOSS 消失，进度保持打满，留在本关继续刷
      if (wasBoss) {
        this.bossFight = false;
        this.endBossAffixes(); // 回血 / 召小怪 的定时器和小怪一起收掉
        if (this.enemy) {
          this.removeMonster(this.enemy, true);
          this.enemy = null;
        }
        this.floatText(this.stageCx, this.groundY - 110, 'BOSS 战中断：留在本关继续刷怪', 0xff9e9e);
        console.log(`[stage] BOSS 战中断（勇者倒下），仍留在第 ${s.currentStage} 关`);
      }

      this.tweens.killTweensOf(this.heroSprite);
      this.tweens.add({
        targets: this.heroSprite,
        angle: -78,
        y: this.groundY + 6,
        alpha: 0.6,
        duration: 520,
        ease: 'Quad.easeOut'
      });

      this.time.delayedCall(5000, () => this.revive());

      // 组队：上报本机倒下（单人倒下只影响自己；全员倒下由主机判定 wipe）
      if (RPG.Party) RPG.Party.reportDown(true);
    }

    revive() {
      this.stopBleed();
      this.endBossAffixes();
      const s = this.state;
      s.hp = Math.floor(RPG.Stats.maxHpFor(s.level) * 0.7);
      this.dead = false;
      this.bossFight = false;
      this.enemy = null;

      this.heroSprite.setAngle(0).setAlpha(1);
      this.tweens.add({
        targets: this.heroSprite,
        y: this.groundY - 4,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });

      this.floatText(this.heroSprite.x, this.groundY - 80, '复活！', 0x8ef0a2);
      this.time.delayedCall(400, () => this.fillMonsters(this.fieldCap()));

      // 组队：上报本机复活（clear down）
      if (RPG.Party) RPG.Party.reportDown(false);
    }

    // ---------- 表现 ----------
    // 勇者朝向：美术素材默认朝「左」（法杖 / 盾牌都在左边），
    // 所以怪物在右边才需要镜像翻转，在左边保持原样
    faceEnemy(x) {
      if (!this.heroSprite) return;
      this.heroSprite.setFlipX(x > this.heroSprite.x);
      this.faceMonsters();
    }

    // 怪物朝向勇者：小怪 / BOSS 素材默认朝右，怪物站在勇者右边时镜像一下，
    // 于是不管刷在左边还是右边，脸都对着勇者，不会出现「背对打架」。
    faceMonsters() {
      if (!this.heroSprite) return;
      const hx = this.heroSprite.x;
      this.enemies.forEach((m) => {
        if (m && m.active) m.setFlipX(m.x > hx);
      });
    }

    lunge(targetX) {
      const center = this.stageCx;
      const dir = typeof targetX === 'number' && targetX < center ? -1 : 1;
      this.tweens.killTweensOf(this.heroSprite, 'x');
      this.heroSprite.x = center;
      this.tweens.add({
        targets: this.heroSprite,
        x: center + 16 * dir,
        duration: 140,
        yoyo: true,
        ease: 'Quad.easeOut'
      });
    }

    slashFx(x, y) {
      const s = this.add
        .image(x, y, 'slash')
        .setScale(1.2)
        .setDepth(6)
        .setAngle(Phaser.Math.Between(-20, 20));
      this.tweens.add({
        targets: s,
        alpha: 0,
        scale: 1.8,
        duration: 240,
        ease: 'Quad.easeOut',
        onComplete: () => s.destroy()
      });
    }

    // ---------- 出手表现：基础攻击 / 技能 分开做 ----------
    // 基础攻击：不消耗 SP、不看冷却，只要活着就一直打（哪怕蓝是 0 也照常出手）。
    // 职业技能（铁壁 / 瞬斩 / 圣愈 / 敛财）：才是那套「大特效」，由 Skills.activate 成功
    // 之后回调 onSkillCast 播放，不额外造成伤害（技能本身是 buff / 治疗）。
    makeFx(key, x, y, h, extra) {
      const base = (RPG.Assets ? RPG.Assets.scaleFor(this, key, h) : 1) * (extra || 1);
      const shadow = this.add.image(2, 3, key).setTint(0x0a0e12).setAlpha(0.72).setScale(base);
      const img = this.add.image(0, 0, key).setScale(base);
      const box = this.add.container(x, y, [shadow, img]).setDepth(6);
      box.h0 = h; // 记下初始目标高度，后面按「目标高度 / 初始高度」换相对缩放
      return box;
    }
    ratioFx(box, h) {
      return h / (box.h0 || h || 1);
    }

    // 挥砍动作：英雄只有一张静态贴图，就用「绕脚底旋转 + 前冲」把挥刀的动量做出来
    // —— 先反方向蓄力后仰，再快速前倾扫出，最后回正。dir=1 往右挥，-1 往左挥
    swingHero(dir, power) {
      const hero = this.heroSprite;
      if (!hero) return;
      const amp = Number(power) || 1;
      this.tweens.killTweensOf(hero, ['angle', 'scaleX', 'scaleY']);
      hero.angle = 0;
      // 蓄力：后仰 + 微微下蹲（重心先压下去，挥出去才有劲）
      this.tweens.add({
        targets: hero,
        angle: -15 * dir * amp,
        scaleY: 0.94,
        duration: 75,
        ease: 'Sine.easeOut',
        onComplete: () => {
          // 挥出：往前倾、身体拉长（速度感）
          this.tweens.add({
            targets: hero,
            angle: 24 * dir * amp,
            scaleY: 1.04,
            duration: 95,
            ease: 'Quad.easeOut',
            onComplete: () => {
              this.tweens.add({
                targets: hero,
                angle: 0,
                scaleY: 1,
                duration: 140,
                ease: 'Sine.easeInOut'
              });
            }
          });
        }
      });
    }

    // 基础攻击：近战前冲半步 + 小气刃；远程职业放小箭 / 小葫芦。
    // 用 makeFx 是为了带深色描影（浅色壁纸上也看得见），但尺寸只有技能的三分之一左右，
    // 动作短促（~0.2 秒），一眼就能和小时候的「技能大招」区分开。
    basicAttack(target, onHit) {
      const hero = this.heroSprite;
      const center = this.stageCx;
      const dir = target.x < hero.x ? -1 : 1;
      const slug = RPG.Assets ? RPG.Assets.slugOf(this.state.characterId) : 'iron';
      const hitY = target.y - 26;

      this.tweens.killTweensOf(hero, 'x');
      hero.x = center;

      if (slug === 'wind' || slug === 'medic') {
        // 远程：小幅度后仰（拉弓 / 抬手），箭 / 葫芦跟着出手
        this.swingHero(dir, 0.5);
        const key = slug === 'wind' ? 'fx_wind' : 'fx_medic';
        const shot = this.makeFx(key, hero.x + 22 * dir, this.groundY - 58, slug === 'wind' ? 34 : 30);
        if (dir < 0) shot.list.forEach((c) => c.setFlipX(true));
        this.tweens.add({
          targets: shot,
          x: target.x + 4 * dir,
          y: hitY + 4,
          duration: 180,
          ease: 'Sine.easeIn',
          onComplete: () => {
            shot.destroy();
            this.burst(target.x, hitY, slug === 'wind' ? 0xbfe9ff : 0x9ce0b4, 0.45);
            onHit();
          }
        });
        return;
      }

      // 近战（铁甲 / 隐龙）：前冲半步 + 挥砍，刀光在挥到最前的那一格出现
      const tint = slug === 'dragon' ? 0xffd166 : 0x9fe6c8;
      this.swingHero(dir, 1);
      this.tweens.add({ targets: hero, x: center + 15 * dir, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
      this.time.delayedCall(95, () => {
        const blade = this.makeFx('slash', target.x - 6 * dir, hitY, 58);
        if (blade.list[1]) blade.list[1].setTint(tint);
        // 刀光从上方斜着扫下来（-45° → +35°），配合身体的挥砍，读起来才是一"刀"劈出去
        blade.setAngle(-45 * dir);
        this.tweens.add({
          targets: blade,
          alpha: 0,
          angle: 35 * dir,
          scale: this.ratioFx(blade, 82),
          duration: 190,
          ease: 'Quad.easeOut',
          onComplete: () => blade.destroy()
        });
        this.burst(target.x, hitY, tint, 0.4);
        onHit();
      });
    }

    // 技能释放表现（由 RPG.Skills.activate 成功后回调；不扣血，纯演出）
    onSkillCast(skillId, res) {
      if (!this.heroSprite || this.dead) return;
      const hero = this.heroSprite;
      const dir = hero.flipX ? 1 : -1; // 朝怪物那一侧
      const slug = RPG.Assets ? RPG.Assets.slugOf(this.state.characterId) : 'iron';

      const ringBurst = (color) => {
        const ring = this.add
          .image(hero.x, this.groundY - 10, 'ring')
          .setDepth(5)
          .setTint(color)
          .setScale(0.5);
        this.tweens.add({
          targets: ring,
          scale: 2.1,
          alpha: 0,
          duration: 520,
          ease: 'Quad.easeOut',
          onComplete: () => ring.destroy()
        });
      };
      const nameFx = (txt, color) => this.floatText(hero.x, this.groundY - 106, txt, color);
      // 持续型技能特效共用：跟随勇者的坐标 + 到点统一淡出
      const hx = () => (this.heroSprite ? this.heroSprite.x : this.stageCx);
      const hy = (off) => (this.heroSprite ? this.heroSprite.y - off : this.groundY - off);
      const fadeOut = (objs) =>
        objs.forEach((o) => {
          if (!o || !o.active) return;
          this.tweens.add({ targets: o, alpha: 0, duration: 500, onComplete: () => o.destroy() });
        });

      if (skillId === 'flashslash' || slug === 'wind') {
        // 瞬斩：起手三道箭痕前窜 → 技能期间三片风刃绕身快转 + 角色留残影
        nameFx('【瞬斩】', 0xbfe9ff);
        for (let i = 0; i < 3; i++) {
          const arrow = this.makeFx('fx_wind', hero.x + 24 * dir, this.groundY - 58 - i * 16, 44);
          if (dir < 0) arrow.list.forEach((c) => c.setFlipX(true));
          this.tweens.add({
            targets: arrow,
            x: hero.x + 150 * dir,
            alpha: 0,
            delay: i * 90,
            duration: 300,
            ease: 'Quad.easeOut',
            onComplete: () => arrow.destroy()
          });
        }
        this.tweens.add({ targets: hero, alpha: 0.35, delay: 60, duration: 90, yoyo: true, repeat: 2 });

        const dur = 15000; // 与【瞬斩】持续时间对齐
        const blades = [];
        for (let i = 0; i < 3; i++) {
          const b = this.add
            .image(hx(), hy(56), 'fx_wind')
            .setDepth(4)
            .setAlpha(0)
            .setScale(RPG.Assets ? RPG.Assets.scaleFor(this, 'fx_wind', 34) : 0.2);
          this.tweens.add({ targets: b, alpha: 0.9, duration: 300, delay: i * 80 });
          blades.push(b);
        }
        // 风刃绕身：3 秒一圈，15 秒五圈，转速比龙快（“加速”的观感）
        const spin = { a: 0 };
        this.tweens.add({
          targets: spin,
          a: Math.PI * 2 * 5,
          duration: dur,
          ease: 'Linear',
          onUpdate: () => {
            blades.forEach((b, i) => {
              const a = spin.a + (Math.PI * 2 * i) / 3;
              b.x = hx() + Math.cos(a) * 58;
              b.y = hy(56) + Math.sin(a) * 24;
              b.setFlipX(Math.sin(a) > 0);
            });
          }
        });
        // 残影：每 420ms 留一道半透明分身，往身后飘散
        const ghostTimer = this.time.addEvent({
          delay: 420,
          loop: true,
          callback: () => {
            if (!this.heroSprite || !this.heroSprite.active) return;
            const hs = this.heroSprite;
            const g = this.add
              .image(hs.x, hs.y, hs.texture.key)
              .setOrigin(hs.originX, hs.originY)
              .setScale(hs.scaleX, hs.scaleY)
              .setFlipX(hs.flipX)
              .setDepth(2.9)
              .setAlpha(0.55)
              .setTint(0x9fe8ff);
            this.tweens.add({
              targets: g,
              x: g.x - 22 * dir,
              alpha: 0,
              duration: 420,
              ease: 'Quad.easeOut',
              onComplete: () => g.destroy()
            });
          }
        });
        this.time.delayedCall(dur - 560, () => {
          ghostTimer.remove();
          fadeOut(blades);
        });
        return;
      }

      if (skillId === 'holyheal' || slug === 'medic') {
        // 圣愈：药葫芦升起旋转 → 青绿药气团绕着身子上浮（瞬时技能，演出一小段就收）
        nameFx('【圣愈】', 0x9ce0b4);
        ringBurst(0x9ce0b4);
        const gourd = this.makeFx('fx_medic', hero.x + 22 * dir, this.groundY - 52, 52);
        this.tweens.add({
          targets: gourd,
          y: this.groundY - 96,
          scale: this.ratioFx(gourd, 86),
          angle: 320,
          duration: 700,
          ease: 'Sine.easeOut',
          onComplete: () => {
            this.tweens.add({
              targets: gourd,
              alpha: 0,
              scale: this.ratioFx(gourd, 100),
              duration: 320,
              onComplete: () => gourd.destroy()
            });
          }
        });
        // 药气：六团青绿光气从脚下绕着身子上浮
        const halo = this.add
          .image(hx(), hy(30), 'ring')
          .setTint(0x8ef0a2)
          .setAlpha(0.4)
          .setDepth(3.4)
          .setScale(0.5);
        this.tweens.add({
          targets: halo,
          scale: 0.92,
          alpha: 0,
          duration: 1600,
          ease: 'Sine.easeOut',
          onComplete: () => halo.destroy()
        });
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6;
          const blob = this.add
            .image(hx() + Math.cos(ang) * 30, hy(20) + Math.sin(ang) * 10, 'fx_glow')
            .setDepth(5)
            .setTint(0x54e08a)
            .setAlpha(0)
            .setScale(0.72);
          this.tweens.add({ targets: blob, alpha: 0.92, duration: 220, delay: i * 60 });
          this.tweens.add({
            targets: blob,
            y: blob.y - 62 - i * 5,
            x: hx() + Math.cos(ang) * 38,
            scale: 0.96,
            alpha: 0,
            duration: 1400,
            delay: i * 80,
            ease: 'Sine.easeOut',
            onComplete: () => blob.destroy()
          });
        }
        if (res && res.heal) this.floatText(hero.x, this.groundY - 76, `+${res.heal}`, 0x8ef0a2);
        return;
      }

      if (skillId === 'wealth' || slug === 'dragon') {
        // 敛财：金环扩散 → 一条金龙绕着角色游走（不翻身，走到身前往上层、走到身后沉下去）
        // → 里圈三张符箓反向飘
        nameFx('【敛财】', 0xffd166);
        ringBurst(0xffd166);
        const dur = 12000; // 与技能持续时间对齐
        const cx = () => (this.heroSprite ? this.heroSprite.x : this.stageCx);
        const cy = () => (this.heroSprite ? this.heroSprite.y - 60 : this.groundY - 60);

        // 衬底柔光圈：让"环绕"这件事有个环形的底，不抢主体
        const halo = this.add
          .image(cx(), cy(), 'ring')
          .setDepth(2.4)
          .setTint(0xffc860)
          .setAlpha(0)
          .setScale(1.05);
        this.tweens.add({ targets: halo, alpha: 0.22, duration: 400 });
        this.tweens.add({
          targets: halo,
          scale: 1.2,
          duration: 1400,
          yoyo: true,
          repeat: 7,
          ease: 'Sine.easeInOut'
        });

        // 金龙本体：只在角色背后"闪"一下——由小猛地放大、亮起，随即凭空幻灭
        const fly = this.add.image(cx(), cy() + 40, 'fx_dragon_spiral').setDepth(2.55).setAlpha(0).setFlipX(true);

        const dragonFlash = () => {
          if (!fly.active) return;
          const fb = RPG.Assets ? RPG.Assets.scaleFor(this, 'fx_dragon_spiral', 196) : 0.2;
          const bx = cx();
          const by = cy() + 26;
          fly.setPosition(bx, by + 10).setScale(fb * 0.55).setAngle(-5).setAlpha(0);
          // 由小放大：0.55 → 1.08 倍，同时微微向上浮，前 120ms 迅速亮起，300ms 后一边继续放大一边幻灭
          this.tweens.add({ targets: fly, alpha: 1, duration: 120, ease: 'Sine.easeOut' });
          this.tweens.add({ targets: fly, scale: fb * 1.08, duration: 520, ease: 'Sine.easeOut' });
          this.tweens.add({ targets: fly, y: by - 6, duration: 520, ease: 'Sine.easeOut' });
          this.tweens.add({ targets: fly, angle: 4, duration: 520, ease: 'Sine.easeOut' });
          this.tweens.add({ targets: fly, alpha: 0, delay: 290, duration: 300, ease: 'Sine.easeIn' });
          // 同一个瞬间补一圈金光和几颗金星，做出"龙光闪现"的爆点
          this.time.delayedCall(60, () => ringBurst(0xffe0a0));
          this.time.delayedCall(60, () => this.burst(bx, by, 0xffd166, 0.7));
        };
        dragonFlash(); // 每放一次【敛财】，只在人物身后闪一次，不再循环

        // 里圈：三张符箓反向绕，边绕边自转
        const charms = [];
        for (let i = 0; i < 3; i++) {
          const ch = this.add
            .image(cx(), cy(), 'fx_charm')
            .setDepth(6)
            .setAlpha(0)
            .setTint(0xffe9b0)
            .setScale(RPG.Assets ? RPG.Assets.scaleFor(this, 'fx_charm', 24) : 0.2);
          this.tweens.add({ targets: ch, alpha: 0.85, duration: 300, delay: i * 90 });
          charms.push(ch);
        }
        const charmOrbit = { t: 0 };
        this.tweens.add({
          targets: charmOrbit,
          t: -360 * 4,
          duration: dur,
          ease: 'Linear',
          onUpdate: () => {
            charms.forEach((ch, i) => {
              const ang = Phaser.Math.DegToRad(charmOrbit.t + i * 120);
              ch.x = cx() + Math.cos(ang) * 34;
              ch.y = cy() + 6 + Math.sin(ang) * 15;
              ch.setAngle(charmOrbit.t * 0.35 + i * 30);
            });
          }
        });

        // 收尾：淡出并销毁
        this.time.delayedCall(dur - 520, () => {
          [halo, fly, ...charms].forEach((o) => {
            if (!o || !o.active) return;
            this.tweens.add({ targets: o, alpha: 0, duration: 500, onComplete: () => o.destroy() });
          });
        });
        this.time.delayedCall(260, () => this.burst(hero.x, this.groundY - 70, 0xffd166, 0.6));
        return;
      }

      // 铁壁（以及没登记的技能）：护体气盾罩身 + 两把气刃绕身，技能期间一直亮着
      nameFx(skillId === 'ironwall' ? '【铁壁】' : '【技能】', 0x9fe6c8);
      ringBurst(0x9fe6c8);
      const dur = 15000; // 与【铁壁】持续时间对齐
      // 气盾：半球能量罩套在勇者身上，呼吸缩放
      const shield = this.add
        .image(hx(), hy(64), 'fx_shield')
        .setDepth(4)
        .setAlpha(0)
        .setScale(RPG.Assets ? RPG.Assets.scaleFor(this, 'fx_shield', 132) : 0.2);
      this.tweens.add({ targets: shield, alpha: 0.4, duration: 300 });
      this.tweens.add({
        targets: shield,
        scaleX: shield.scaleX * 1.05,
        scaleY: shield.scaleY * 1.05,
        duration: 1100,
        yoyo: true,
        repeat: 11,
        ease: 'Sine.easeInOut'
      });
      // 衬底光环
      const halo = this.add
        .image(hx(), hy(10), 'ring')
        .setDepth(2.4)
        .setTint(0x9fe6c8)
        .setAlpha(0)
        .setScale(1.0);
      this.tweens.add({ targets: halo, alpha: 0.2, duration: 400 });
      this.tweens.add({ targets: halo, scale: 1.16, duration: 1500, yoyo: true, repeat: 8, ease: 'Sine.easeInOut' });
      // 两把气刃：一顺一逆绕身（4 秒一圈），顺着盾面转
      const blades = [];
      for (let i = 0; i < 2; i++) {
        const b = this.add
          .image(hx(), hy(50), 'fx_iron')
          .setDepth(4.2)
          .setAlpha(0)
          .setScale(RPG.Assets ? RPG.Assets.scaleFor(this, 'fx_iron', 44) : 0.2);
        this.tweens.add({ targets: b, alpha: 0.85, duration: 300, delay: i * 120 });
        blades.push(b);
      }
      const spin = { a: 0 };
      this.tweens.add({
        targets: spin,
        a: Math.PI * 2 * 3.75,
        duration: dur,
        ease: 'Linear',
        onUpdate: () => {
          blades.forEach((b, i) => {
            const s = i === 0 ? 1 : -1;
            const a = spin.a * s + i * Math.PI;
            b.x = hx() + Math.cos(a) * (i === 0 ? 52 : 44);
            b.y = hy(50) + Math.sin(a) * (i === 0 ? 20 : 26);
            b.setAngle(a * 57.2958 + 90);
          });
        }
      });
      this.time.delayedCall(dur - 600, () => fadeOut([shield, halo, ...blades]));
    }

    burst(x, y, color, startAlpha) {
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.3;
        const dist = Phaser.Math.Between(18, 40);
        const p = this.add.image(x, y, 'spark').setDepth(6);
        if (color) p.setTint(color);
        if (typeof startAlpha === 'number') p.setAlpha(startAlpha);
        this.tweens.add({
          targets: p,
          x: x + Math.cos(ang) * dist,
          y: y + Math.sin(ang) * dist - 10,
          alpha: 0,
          scale: 0.4,
          duration: Phaser.Math.Between(350, 620),
          ease: 'Quad.easeOut',
          onComplete: () => p.destroy()
        });
      }
    }

    tintFlash(target, color) {
      if (!target || !target.active) return;
      target.setTintFill(color);
      this.time.delayedCall(90, () => {
        if (target.active) target.clearTint();
      });
    }

    levelUpFx(ups) {
      const ring = this.add
        .image(this.heroSprite.x, this.groundY - 40, 'ring')
        .setDepth(7)
        .setScale(0.4);
      this.tweens.add({
        targets: ring,
        scale: 2.4,
        alpha: 0,
        duration: 700,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy()
      });
      this.burst(this.heroSprite.x, this.groundY - 40);
      this.floatText(
        this.heroSprite.x,
        this.groundY - 96,
        ups > 1 ? `等级提升 ×${ups}！` : '等级提升！',
        0xffe08a
      );
    }

    floatText(x, y, text, color) {
      const hex = '#' + color.toString(16).padStart(6, '0');
      const t = this.add
        .text(x, y, text, {
          fontFamily: '"Microsoft YaHei", "Segoe UI", sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: hex,
          stroke: '#000000',
          strokeThickness: 3
        })
        .setOrigin(0.5)
        .setDepth(9);

      this.tweens.add({
        targets: t,
        y: y - 32,
        alpha: 0,
        duration: 950,
        ease: 'Quad.easeOut',
        onComplete: () => t.destroy()
      });
    }

    // ---------- 存档 ----------
    onAutoSave() {
      if (window.RPG.saveNow) window.RPG.saveNow();
    }
  }

  RPG.BattleScene = BattleScene;
})();















