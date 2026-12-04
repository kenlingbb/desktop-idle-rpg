/* HUD 覆盖层：画面右侧的窄竖版半透明侧栏
   画布 460×340，侧栏贴右边缘（x=322 起，宽 132），战斗区 0~322 保持干净
   侧栏内容自上而下：角色名（向左溢出）+ 同一行右侧的战力 → 等级昵称
   → 击杀 + 金币（同一行、同色、自动 k/M/B 折算）→ 血条 → 经验条 → 血瓶
   → 关卡文字 → 推荐战力 → 挑战按钮
   左边缘小箭头可以整块收起/展开 */
(function () {
  const RPG = window.RPG;

  const PANEL_W = 132;
  const PANEL_PAD = 10;

  // 大数字简写：<1000 原样；K/M/B/T/P/E/Z/Y，最多 1 位小数，小数是 0 就省略
  // 2500 → 2.5K，25000 → 25K，25600 → 25.6K，1200000 → 1.2M
  function fmtNum(v) {
    let n = Number(v);
    if (!isFinite(n)) return '0';
    const neg = n < 0;
    n = Math.abs(n);
    if (n < 1000) return (neg ? '-' : '') + Math.floor(n);
    const units = [
      { v: 1e24, s: 'Y' },
      { v: 1e21, s: 'Z' },
      { v: 1e18, s: 'E' },
      { v: 1e15, s: 'P' },
      { v: 1e12, s: 'T' },
      { v: 1e9, s: 'B' },
      { v: 1e6, s: 'M' },
      { v: 1e3, s: 'K' }
    ];
    for (const u of units) {
      if (n >= u.v) {
        const x = Math.floor((n / u.v) * 10) / 10;
        return (neg ? '-' : '') + (Number.isInteger(x) ? String(x) : x.toFixed(1)) + u.s;
      }
    }
    return String(n);
  }

  class HudScene extends Phaser.Scene {
    constructor() {
      super('Hud');
    }

    create() {
      this.W = this.scale.width;
      this.H = this.scale.height;

      const FONT = '"Microsoft YaHei", "Segoe UI", sans-serif';
      this.FONT = FONT;

      // ---- 右侧竖版面板几何 ----
      // p.hDraw = 画到任务栏上沿为止。窗口本身底边已经压在任务栏顶部（main.js 用 workArea 定位），
      // 所以画到画布最底部（= 任务栏上沿）就是面板与状态栏严丝合缝相接，且不会盖住任务栏
      const availBottom = RPG.screenBottom ? RPG.screenBottom(this.H) : this.H - 40;
      // 面板高度收紧到内容实际需要的高度（238），底边贴任务栏，顶部不留大块空白
      const PANEL_H = 238;
      // HUD 位置：右下角（默认）面板贴右边；左下角面板贴左边（内部排版、行序、折叠规则都不变）
      const hudCorner = RPG.hudCorner || 'bottom-right';
      this.hudOnLeft = hudCorner === 'bottom-left';
      this.panel = {
        x: this.hudOnLeft ? 6 : this.W - PANEL_W - 6, // 左：6 / 右：322
        y: Math.max(6, Math.round(availBottom - PANEL_H)),
        w: PANEL_W,
        h: PANEL_H,
        hDraw: availBottom
      };
      const p = this.panel;
      this.collapsed = false;
      // 面板内纵向布局：按面板可见高度比例排，面板变高时行距自动撑开
      this.ly = (f) => Math.round(p.y + p.h * f);

      // 背景 + 条子
      this.g = this.add.graphics().setDepth(0);

      // ---------- 角色区：立绘（128 素材位，显示 32）+ 名字 + 战力 ----------
      // 立绘走 RPG.Assets 的 portrait_<角色>.png；没图时用纯色占位，不影响任何逻辑
      const charId = RPG.Characters ? RPG.Characters.currentId() : '';
      const cdef = RPG.Characters ? RPG.Characters.def(charId) : { color: '#e8d19a', rarity: 'normal' };
      const rare = cdef && cdef.rarity === 'rare';
      const PORT = 32;
      const portX = p.x + 7;
      const portY = p.y + 18; // 立绘下移，给上方的角色名让位
      this.buildPortrait(portX, portY, PORT, charId, cdef);

      // ---------- 装备角标：头像右下角一枚品级色小徽章 ----------
      // 上写品级首字（素/青/湛/紫/赤/血），底色就是该品级的颜色；
      // 悬浮在战斗区底部飘一行「套装全名 + 属性」，点一下直接打开背包。
      const badgeSize = 14;
      const badgeX = portX + PORT - badgeSize + 1;
      const badgeY = portY + PORT - badgeSize + 1;
      this.equipBadgeBg = this.add
        .rectangle(badgeX, badgeY, badgeSize, badgeSize, 0x222831, 0.94)
        .setOrigin(0, 0)
        .setDepth(3)
        .setStrokeStyle(1, 0xffffff, 0.72)
        .setInteractive({ useHandCursor: true });
      this.equipBadgeText = this.add
        .text(badgeX + badgeSize / 2, badgeY + badgeSize / 2, '无', {
          fontFamily: FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#e8eef8'
        })
        .setOrigin(0.5)
        .setDepth(4);
      this.equipBadgeBg.on('pointerover', () => this.showEquipBadgeTip());
      this.equipBadgeBg.on('pointerout', () => this.hideEquipBadgeTip());
      this.equipBadgeBg.on('pointerup', () => {
        if (this.bagOpen) return;
        this.openBag();
      });

      // 角色名：左缘与立绘左边对齐，向上溢出面板上沿；底下垫一层向右飘的火焰底纹
      this.nameY = p.y - 13;
      this.charText = this.add
        .text(portX, this.nameY, charId || '', {
          fontFamily: FONT,
          fontSize: '18px',
          fontStyle: 'bold italic',
          color: cdef.color || '#e8d19a',
          stroke: rare ? '#3a2405' : '#241804',
          strokeThickness: rare ? 4 : 3.5,
          shadow: rare
            ? { offsetX: 0, offsetY: 0, color: '#ffcf6a', blur: 6, fill: true, stroke: true }
            : { offsetX: 1, offsetY: 2, color: '#000000', blur: 4, fill: true, stroke: true }
        })
        .setOrigin(0, 0)
        .setDepth(2);
      this.buildNameFlame(rare);

      // ---------- 面板内两行：玩家昵称 / 战力 ----------
      const TX = portX + PORT + 7;
      this.nameText = this.add
        .text(TX, p.y + 21, '勇者', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#eaf2fc'
        })
        .setOrigin(0, 0)
        .setDepth(2);

      // 等级：挪到火焰拖尾上，跟角色名一起向上溢出；右对齐面板右边缘，右侧绝不越出 HUD
      this.levelText = this.add
        .text(p.x + p.w - 8, this.nameY + 6, 'Lv.1', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffd682',
          stroke: '#241804',
          strokeThickness: 2,
          shadow: { offsetX: 1, offsetY: 1, color: '#000000', blur: 3, fill: true, stroke: true }
        })
        .setOrigin(1, 0)
        .setDepth(2);
      // 等级底部与角色名底部对齐（角色名 1~3 字，只影响宽度不影响高度）
      this.alignLevelToName();

      this.powerText = this.add
        .text(TX, p.y + 37, '战力 0', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#9fe0ff'
        })
        .setOrigin(0, 0)
        .setDepth(2);

      // ---------- 击杀 + 金币：同一行，同色，数字自动折算（金币前不放图标）----------
      this.killText = this.add
        .text(p.x + PANEL_PAD, p.y + p.h - 184, '击杀 0', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#FFD700'
        })
        .setDepth(1);

      this.goldText = this.add
        .text(p.x + p.w - PANEL_PAD, p.y + p.h - 185, '金币 0', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#FFD700'
        })
        .setOrigin(1, 0)
        .setDepth(1);

      // ---------- HP / SP 两条（红条血、蓝条气） ----------
      // 左边固定写 "HP" / "SP"（左对齐，压条的开头）；数值单独一层、右对齐到条的右端，
      // 这样数字位数变化时只有左边在动，右边的锚点永远固定，不会「跟着数字跳」。
      this.hpText = this.add
        .text(p.x + PANEL_PAD + 3, p.y + p.h - 164, 'HP', {
          fontFamily: FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 2
        })
        .setOrigin(0, 0.5)
        .setDepth(2);

      this.hpValText = this.add
        .text(p.x + p.w - PANEL_PAD - 3, p.y + p.h - 164, '', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 2
        })
        .setOrigin(1, 0.5)
        .setDepth(2);

      this.spText = this.add
        .text(p.x + PANEL_PAD + 3, p.y + p.h - 150, 'SP', {
          fontFamily: FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 2
        })
        .setOrigin(0, 0.5)
        .setDepth(2);

      this.spValText = this.add
        .text(p.x + p.w - PANEL_PAD - 3, p.y + p.h - 150, '', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 2
        })
        .setOrigin(1, 0.5)
        .setDepth(2);

      // ---------- 背包：库存（红瓶/蓝瓶）+ 长条【背包】按钮 ----------
      // 位置在 AI 策略提示文字上方，和 HUD 其他控件同一套深色描边风格
      this.invHpText = this.add
        .text(p.x + PANEL_PAD, p.y + p.h - 66, '红瓶 ×0', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#ff8f7d'
        })
        .setDepth(1);
      this.invSpText = this.add
        .text(p.x + p.w - PANEL_PAD, p.y + p.h - 66, '蓝瓶 ×0', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#7fb8ff'
        })
        .setOrigin(1, 0)
        .setDepth(1);

      // ---------- 关卡文字（多行，自动换行）----------
      this.stageText = this.add
        .text(p.x + PANEL_PAD, p.y + p.h - 124, '第 1 关 · 0/8', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#cfe0ff',
          lineSpacing: 3,
          wordWrap: { width: p.w - PANEL_PAD * 2, useAdvancedWrap: true }
        })
        .setDepth(1);

      // 推荐战力（暗色小字，帮助判断够不够）
      this.stagePowerText = this.add
        .text(p.x + PANEL_PAD, p.y + p.h - 112, '', {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#7d8ea3',
          lineSpacing: 2,
          wordWrap: { width: p.w - PANEL_PAD * 2, useAdvancedWrap: true }
        })
        .setDepth(1);

      // ---------- 挑战按钮（满足条件才亮起）----------
      const btnW = p.w - PANEL_PAD * 2;
      const btnH = 24;
      const btnX = p.x + PANEL_PAD;
      const btnY = p.y + p.h - 96;
      this.btnBg = this.add
        .rectangle(btnX, btnY, btnW, btnH, 0x8a5a12, 0.95)
        .setOrigin(0, 0)
        .setDepth(2)
        .setStrokeStyle(1, 0xffffff, 0.3)
        .setInteractive({ useHandCursor: true })
        .setVisible(false);
      this.btnText = this.add
        .text(btnX + btnW / 2, btnY + btnH / 2, '挑战下一关', {
          fontFamily: FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe3a7'
        })
        .setOrigin(0.5)
        .setDepth(3)
        .setVisible(false);

      this.btnBg.on('pointerover', () => this.btnBg.setFillStyle(0xa56c14, 1));
      this.btnBg.on('pointerout', () => this.btnBg.setFillStyle(this._btnColor || 0x8a5a12, 0.95));
      this.btnBg.on('pointerup', () => {
        if (this.bagOpen) return; // 背包弹窗盖在面板上时，别穿透点到挑战
        const info = RPG.Stage ? RPG.Stage.info(RPG.state) : null;
        this.openChallengeDialog(info && info.isBoss ? 'boss' : 'next');
      });

      // ---------- 长条【背包】按钮（AI 策略提示上方）----------
      const bagY = p.y + p.h - 50;
      const bagH = 22;
      this.bagBtnBg = this.add
        .rectangle(btnX, bagY, btnW, bagH, 0x243040, 0.95)
        .setOrigin(0, 0)
        .setDepth(2)
        .setStrokeStyle(1, 0xffffff, 0.3)
        .setInteractive({ useHandCursor: true });
      this.bagBtnText = this.add
        .text(btnX + btnW / 2, bagY + bagH / 2, '背包 0/12', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#dbe6f5'
        })
        .setOrigin(0.5)
        .setDepth(3);
      this.bagBtnBg.on('pointerover', () => this.bagBtnBg.setFillStyle(0x33435c, 1));
      this.bagBtnBg.on('pointerout', () => this.bagBtnBg.setFillStyle(0x243040, 0.95));
      this.bagBtnBg.on('pointerup', () => this.openBag());

      // ---------- 折叠开关：面板左边的小箭头 ----------
      this.toggleBg = this.add
        .rectangle(p.x - 18, p.y + Math.round((p.h - 44) / 2), 16, 44, 0x0a0e15, 0.72)
        .setOrigin(0, 0)
        .setDepth(2)
        .setStrokeStyle(1, 0xffffff, 0.18)
        .setInteractive({ useHandCursor: true });
      this.toggleText = this.add
        .text(p.x - 10, p.y + Math.round(p.h / 2), '', { fontFamily: FONT, fontSize: '13px' })
        .setOrigin(0.5)
        .setDepth(3)
        .setVisible(false);
      // 折叠把手：极简线性 chevron（两条短线），不再用字符，缩放时不会糊
      this.toggleIcon = this.add.graphics().setDepth(3);
      this.toggleBg.on('pointerover', () => this.toggleBg.setFillStyle(0x1b2434, 0.9));
      this.toggleBg.on('pointerout', () => this.toggleBg.setFillStyle(0x0a0e15, 0.72));
      this.toggleBg.on('pointerup', () => this.setPanelCollapsed(!this.collapsed));

      // ---------- 战力对比弹窗：紧贴面板挑战按钮；确认键与挑战按钮完全重合 ----------
      // 目的：鼠标停在【挑战下一关 / 挑战 BOSS】上，连点就是「确认」，不用挪位置
      const dw = p.w;
      const dh = 144;
      const dx = p.x;
      const dy = btnY - 116; // 弹窗底 = 挑战按钮下方 6px（232），不压红蓝瓶库存行
      this.dlgRect = { x: dx, y: dy, w: dw, h: dh };
      this.dlgG = this.add.graphics().setDepth(20).setVisible(false);
      this.dlgG.fillStyle(0x0a0e15, 0.92).fillRoundedRect(dx, dy, dw, dh, 12);
      this.dlgG.lineStyle(1, 0xffffff, 0.14).strokeRoundedRect(dx, dy, dw, dh, 12);

      this.dlgTitle = this.add
        .text(dx + dw / 2, dy + 8, '', {
          fontFamily: FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffe3a7',
          align: 'center',
          wordWrap: { width: dw - 16, useAdvancedWrap: true }
        })
        .setOrigin(0.5, 0)
        .setDepth(21)
        .setVisible(false);
      this.dlgBody = this.add
        .text(dx + dw / 2, dy + 28, '', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#d7e2ee',
          align: 'center',
          lineSpacing: 2,
          wordWrap: { width: dw - 16, useAdvancedWrap: true }
        })
        .setOrigin(0.5, 0)
        .setDepth(21)
        .setVisible(false);
      this.dlgHint = this.add
        .text(dx + dw / 2, dy + 74, '战力只是参考，可以强行挑战', {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#8b96a5',
          align: 'center',
          wordWrap: { width: dw - 16, useAdvancedWrap: true }
        })
        .setOrigin(0.5, 0)
        .setDepth(21)
        .setVisible(false);

      // 确认按钮 = 面板挑战按钮的同一矩形（x / 宽 / 高 / y 全一样），取消刚好压在它上面
      const dwBtn = btnW;
      const dhBtn = btnH;
      const dby1 = btnY - dhBtn - 6;
      const dOkY = btnY;

      this.dlgOkBg = this.add
        .rectangle(btnX, dOkY, dwBtn, dhBtn, 0x1f6b3a, 0.95)
        .setOrigin(0, 0)
        .setDepth(21)
        .setStrokeStyle(1, 0xffffff, 0.28)
        .setInteractive({ useHandCursor: true })
        .setVisible(false);
      this.dlgOkText = this.add
        .text(btnX + dwBtn / 2, dOkY + dhBtn / 2, '强行挑战', {
          fontFamily: FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#c9ffd8'
        })
        .setOrigin(0.5)
        .setDepth(22)
        .setVisible(false);

      this.dlgCancelBg = this.add
        .rectangle(btnX, dby1, dwBtn, dhBtn, 0x2f3b4d, 0.95)
        .setOrigin(0, 0)
        .setDepth(21)
        .setStrokeStyle(1, 0xffffff, 0.28)
        .setInteractive({ useHandCursor: true })
        .setVisible(false);
      this.dlgCancelText = this.add
        .text(btnX + dwBtn / 2, dby1 + dhBtn / 2, '取消', {
          fontFamily: FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#cfd8e3'
        })
        .setOrigin(0.5)
        .setDepth(22)
        .setVisible(false);

      this.dlgOkBg.on('pointerover', () => this.dlgOkBg.setFillStyle(0x27824a, 1));
      this.dlgOkBg.on('pointerout', () => this.dlgOkBg.setFillStyle(0x1f6b3a, 0.95));
      this.dlgCancelBg.on('pointerover', () => this.dlgCancelBg.setFillStyle(0x3f4d63, 1));
      this.dlgCancelBg.on('pointerout', () => this.dlgCancelBg.setFillStyle(0x2f3b4d, 0.95));
      this.dlgOkBg.on('pointerdown', () => {
        if (this.time.now - (this.dlgOpenedAt || 0) < 200) return; // 防"打开弹窗的同一次点击"顺手确认
        this.confirmChallenge();
      });
      this.dlgCancelBg.on('pointerdown', () => {
        if (this.time.now - (this.dlgOpenedAt || 0) < 200) return;
        this.closeChallengeDialog();
      });

      this.challengeMode = null; // 'next' | 'boss'
      this.dlgItems = [
        this.dlgG,
        this.dlgTitle,
        this.dlgBody,
        this.dlgHint,
        this.dlgOkBg,
        this.dlgOkText,
        this.dlgCancelBg,
        this.dlgCancelText
      ];

      // ---------- 交互模式提示 ----------
      this.tip = this.add
        .text(this.W / 2, this.H - 12, '交互模式：拖动顶部标题栏移动窗口', {
          fontFamily: FONT,
          fontSize: '10px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3
        })
        .setOrigin(0.5, 0.5)
        .setDepth(4)
        .setVisible(false);

      // ---------- 面板最底部的常驻提示（两行，永久可见，不用悬停）----------
      const tipY1 = p.y + p.h - 24;
      const tipY2 = p.y + p.h - 12;

      // 第一行：组队入口（未组队显示「队伍：未组队」，已组队显示「队伍 2/4 · 第 N 关」）
      this.hintLine1 = this.add
        .text(p.x + PANEL_PAD, tipY1, '队伍：未组队', {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#93a0b3'
        })
        .setOrigin(0, 0)
        .setDepth(3)
        .setInteractive({ useHandCursor: true });

      this.hintLine1.on('pointerover', () => this.hintLine1.setAlpha(0.72));
      this.hintLine1.on('pointerout', () => this.hintLine1.setAlpha(1));
      this.hintLine1.on('pointerup', () => this.togglePartyPanel());

      this.hintLine2 = this.add
        .text(p.x + PANEL_PAD, tipY2, 'AI 策略：关', {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#8b96a5',
          wordWrap: { width: p.w - PANEL_PAD * 2, useAdvancedWrap: true }
        })
        .setOrigin(0, 0)
        .setDepth(3)
        .setInteractive({ useHandCursor: true });

      this.hintBg = null;
      this.layoutHint = () => {
        this.hintLine1.setPosition(p.x + PANEL_PAD, p.y + p.h - 27);
        this.hintLine2.setPosition(p.x + PANEL_PAD, p.y + p.h - 15);
      };
      // 旧接口保留：现在提示常驻，不再随鼠标显隐
      this.hintVisible = true;
      this.setHintVisible = () => {};

      this.hintLine2.on('pointerover', () => this.hintLine2.setAlpha(0.72));
      this.hintLine2.on('pointerout', () => this.hintLine2.setAlpha(1));
      this.hintLine2.on('pointerup', () => {
        if (!RPG.AI) return;
        if (!this.hasApiKey()) {
          this.floatTip('AI 开关已禁用：请到背包底部【设置】填写 API Key 或选本地模型', '#ff9e9e');
          return;
        }
        RPG.AI.setEnabled(!RPG.AI.isEnabled());
        this.syncAiText();
        if (RPG.api && RPG.api.getCursor && this.applyCursorPayload) {
          RPG.api.getCursor().then((p) => this.applyCursorPayload(p)).catch(() => {});
        }
      });

      // 「能不能开 AI」：云端模型要 API Key；本地 Ollama 模型不需要 Key
      this.hasApiKey = () => {
        const c = RPG.CONFIG && RPG.CONFIG.ai;
        if (!c) return false;
        const ep = String(c.modelEndpoint || '');
        const local = /11434|127\.0\.0\.1|localhost|ollama/i.test(ep);
        return local || !!String(c.apiKey || '').trim();
      };

      this.syncAiText = () => {
        const on = !!(RPG.AI && RPG.AI.isEnabled());
        const locked = !this.hasApiKey();
        const label = locked ? 'AI 策略：关（需填 API Key）' : `AI 策略：${on ? '开' : '关'}`;        const color = locked ? '#a9b6c6' : on ? '#7ef0a2' : '#8b96a5';
        if (label === this._aiLabel && color === this._aiColor) return;
        this._aiLabel = label;
        this._aiColor = color;
        this.hintLine2.setText(label);
        this.hintLine2.setColor(color);
        this.hintLine2.setAlpha(1);
        this.layoutHint();
      };
      this.interactive = false;
      this._aiLabel = '';
      this.syncAiText();
      this.layoutHint();
      this.setHintVisible(false);

      // ---------- AI 决策日志（贴 HUD 外侧，跟随布局镜像；只做展示） ----------
      this.buildAiLog();

      // ---------- 悬停检测 ----------
      this.bindHover = () => {
        const canvas = this.sys.game.canvas;
        const hit = (cx, cy) => {
          if (!canvas || typeof cx !== 'number' || typeof cy !== 'number') return false;
          const r = canvas.getBoundingClientRect();
          return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
        };

        this.pointerOnCanvas = false;
        this.handleMove = (e) => {
          this.pointerOnCanvas = hit(e.clientX, e.clientY);
          this.setHintVisible(this.pointerOnCanvas);
        };
        this.handleLeave = () => {
          this.pointerOnCanvas = false;
          this.setHintVisible(false);
        };

        window.addEventListener('mousemove', this.handleMove, true);
        window.addEventListener('blur', this.handleLeave);
        this.events.once('shutdown', () => {
          window.removeEventListener('mousemove', this.handleMove, true);
          window.removeEventListener('blur', this.handleLeave);
        });

        if (RPG.api && RPG.api.onCursorMove) {
          const apply = (payload) => {
            if (!payload) return;
            if (window.RPG_DEBUG_HOVER) {
              const r = canvas ? canvas.getBoundingClientRect() : null;
              console.log('[hover]', JSON.stringify(payload), 'rect', r && [r.left, r.top, r.width, r.height].map(Math.round).join(','));
            }
            this.pointerOnCanvas = !!payload.inside && hit(payload.x, payload.y);
            this.setHintVisible(this.pointerOnCanvas);
          };
          this.applyCursorPayload = apply;
          RPG.api.onCursorMove(apply);
          if (RPG.api.getCursor) {
            RPG.api.getCursor().then(apply).catch(() => {});
          }
        }
      };
      this.bindHover();

      // 离线收益提示
      if (RPG.offline) {
        const o = RPG.offline;
        const mins = Math.max(1, Math.round(o.elapsed / 60));
        const capTip = o.cappedOut ? `（超过 ${Math.round(o.capped / 60)} 分钟上限，已按上限结算）` : '';
        this.floatTip(
          `离线 ${mins} 分钟 ×${Math.round((o.rate || 0) * 100)}%：+${o.gold} 金币 · +${o.xp} 经验 · 击杀 ${o.kills}${o.ups ? ` · 升 ${o.ups} 级` : ''}${capTip}`
        );
      }

      this.onInteractiveChanged = (v) => {
        this.interactive = !!v;
        this.tip.setVisible(v);
        this.syncAiText();
        if (this.settingsOpen) this.refreshAiSwitch();
        // 注意：交互状态随鼠标进出而变，这里不能顺手关闭设置面板，
        // 否则点开设置的一瞬间窗口恢复穿透就会把它关掉。设置面板只由 ✕ / Esc / 保存关闭。
      };
      if (RPG.api && RPG.api.onInteractive) RPG.api.onInteractive(this.onInteractiveChanged);
      if (RPG.api && RPG.api.getInteractive) {
        RPG.api.getInteractive().then((v) => this.onInteractiveChanged(!!v)).catch(() => {});
      }

      this.buildSettings();
      this.buildUpdate();
      this.buildBag();
      this.buildParty();
      this.applyPanelVisibility();

      if (RPG.api && RPG.api.onSettingsToggle) {
        RPG.api.onSettingsToggle(() => this.toggleSettings());
      }
      if (this.input && this.input.keyboard) {
        this.input.keyboard.on('keydown-ESC', () => {
          if (this.updOpen) this.closeUpdate();
          else if (this.bagOpen) this.closeBag();
          else if (this.settingsOpen) this.closeSettings();
        });
      }

      RPG.hud = this;

      if (RPG.api && RPG.api.onPotionUse) {
        RPG.api.onPotionUse(() => {
          if (RPG.Potion) RPG.Potion.usePotion('hp');
          this.refreshPotionRow();
        });
      }
    }

    /**
     * 角色名：贴在立绘左上角、向上溢出面板；左缘和立绘左边对齐，三个字也不往左伸。
     */
    layoutCharName() {
      if (!this.charText) return;
      const p = this.panel;
      this.charText.setX(p.x + 7);
      this.charText.setScale(1, 1);
      const maxW = p.w - 16;
      if (this.charText.width > maxW) this.charText.setScale(maxW / this.charText.width, 1);
      this.alignLevelToName();
    }

    /** 等级文字的底部与角色名底部齐平（角色名换字/缩放后也保持一致） */
    alignLevelToName() {
      if (!this.levelText || !this.charText) return;
      const nb = this.charText.getBounds();
      this.levelText.setY(Math.round(nb.bottom - this.levelText.height));
    }

    /**
     * 角色名底下那张「向右飘的火焰底纹」：程序现场画一张 canvas 纹理，不依赖外部素材。
     * 火焰从名字下面起笔，向右飘出一小截；整体严格收在面板右边界内，不会飘出 HUD。
     */
    buildNameFlame(rare) {
      const p = this.panel;
      const KEY = 'char_flame';
      if (this.textures.exists(KEY)) this.textures.remove(KEY);

      const nameW = (this.charText && this.charText.width) || 44;
      const x = p.x + 7;
      // 名字宽度 + 66px 尾焰，再夹在面板内（右边留 8px）
      const w = Math.min(p.w - 8 - 7, Math.max(80, Math.round(nameW + 66)));
      const h = 34;
      const K = 4; // 4 倍分辨率画，缩回去更细腻
      const nr = Math.min(0.85, nameW / w); // 名字在纹理里的占比：火焰最亮处就在名字右缘
      const cw = Math.round(w * K);
      const chh = Math.round(h * K);
      const tex = this.textures.createCanvas(KEY, cw, chh);
      const ctx = tex.getContext();
      ctx.clearRect(0, 0, cw, chh);

      const CY = chh * 0.62;
      const B = K * 0.45; // 模糊半径跟着分辨率走

      // 一层火带：上缘几个大焰尖，右端收细
      const band = (half, spike, freq, phase, taperPow) => {
        const N = 90;
        ctx.beginPath();
        ctx.moveTo(0, CY);
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const px = u * cw;
          const tp = Math.pow(Math.max(0, 1 - u), taperPow);
          const th = chh * half * tp + chh * 0.012;
          const wob = Math.sin(u * 6.2 + phase) * chh * 0.02;
          const tip = Math.pow(Math.max(0, Math.sin(u * freq * Math.PI + phase)), 5) * chh * spike * tp;
          ctx.lineTo(px, CY - th + wob - tip);
        }
        for (let i = N; i >= 0; i--) {
          const u = i / N;
          const px = u * cw;
          const tp = Math.pow(Math.max(0, 1 - u), taperPow);
          const th = chh * half * tp + chh * 0.012;
          const wob = Math.sin(u * 6.2 + phase + 1.6) * chh * 0.02;
          ctx.lineTo(px, CY + th * 0.7 + wob);
        }
        ctx.closePath();
      };

      // 外焰：暗橙红，给火焰体积
      ctx.save();
      ctx.filter = `blur(${B * 1.6}px)`;
      ctx.fillStyle = 'rgba(186,44,12,0.95)';
      band(0.30, 0.52, 2.6, 0.0, 0.9);
      ctx.fill();
      ctx.restore();

      // 主体：最亮的一段落在名字右缘，向右渐隐
      const grad = ctx.createLinearGradient(0, 0, cw, 0);
      grad.addColorStop(0, 'rgba(255,224,150,0.55)');
      grad.addColorStop(Math.max(0.05, nr * 0.55), 'rgba(255,214,130,0.85)');
      grad.addColorStop(nr, 'rgba(255,176,66,1)');
      grad.addColorStop(Math.min(0.98, nr + 0.18), 'rgba(255,116,26,0.75)');
      grad.addColorStop(Math.min(0.99, nr + 0.42), 'rgba(198,50,16,0.35)');
      grad.addColorStop(1, 'rgba(150,26,10,0)');
      ctx.save();
      ctx.filter = `blur(${B}px)`;
      ctx.fillStyle = grad;
      band(0.22, 0.46, 3.2, 1.1, 0.85);
      ctx.fill();
      ctx.restore();

      // 内焰亮芯
      ctx.save();
      ctx.filter = `blur(${B * 0.8}px)`;
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = 'rgba(255,250,214,0.95)';
      band(0.085, 0.2, 4.2, 2.2, 1.1);
      ctx.fill();
      ctx.restore();

      // 火星
      ctx.save();
      for (let i = 0; i < 10; i++) {
        const u = 0.35 + ((i * 0.61) % 0.58);
        const px = u * cw;
        const py = CY - chh * (0.08 + 0.36 * ((i * 0.37) % 1));
        const r = chh * (0.010 + 0.008 * (i % 3));
        const g3 = ctx.createRadialGradient(px, py, 0, px, py, r * 2.4);
        g3.addColorStop(0, 'rgba(255,240,180,0.95)');
        g3.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = g3;
        ctx.beginPath();
        ctx.arc(px, py, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      tex.refresh();
      if (tex.setFilter) tex.setFilter(Phaser.Textures.FilterMode.LINEAR);

      this.flameImg = this.add
        .image(x, this.nameY - 4, KEY)
        .setOrigin(0, 0)
        .setDisplaySize(w, h)
        .setDepth(1.8);
      this.flameImg.setTint(rare ? 0xffffff : 0xffe8d0);

      // 有美术图就用美术图（assets/fx_name_flame.png，透明底火焰条）；没有就保留上面现画的 canvas 版本
      const IMG = 'char_flame_art';
      if (this.textures.exists(IMG)) {
        this.flameImg.setTexture(IMG);
        this.flameImg.setDisplaySize(w, h);
      } else if (typeof Image !== 'undefined') {
        const im = new Image();
        im.onload = () => {
          if (!this.flameImg || !this.textures) return;
          if (this.textures.exists(IMG)) this.textures.remove(IMG);
          const t = this.textures.createCanvas(IMG, im.width, im.height);
          t.getContext().drawImage(im, 0, 0);
          t.refresh();
          if (t.setFilter) t.setFilter(Phaser.Textures.FilterMode.LINEAR);
          this.flameImg.setTexture(IMG);
          this.flameImg.setDisplaySize(w, h);
        };
        im.onerror = () => {};
        im.src = 'assets/fx_name_flame.png';
      }
    }

    /** 角色立绘：深色圆角底 + 立绘 + 细描边；隐龙额外一层缓慢呼吸的微光（只有稀有角色有） */
    buildPortrait(x, y, size, charId, cdef) {
      const key = RPG.Assets ? RPG.Assets.portraitKey(charId) : 'hero';
      this.portraitRect = { x, y, w: size, h: size };
      const rare = !!(cdef && cdef.rarity === 'rare');
      const cx = x + size / 2;
      const cy = y + size / 2;

      if (rare && this.textures.exists('fx_glow')) {
        this.portraitGlow = this.add
          .image(cx, cy, 'fx_glow')
          .setDepth(0.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.32)
          .setScale(0.5);
        this.tweens.add({
          targets: this.portraitGlow,
          alpha: 0.5,
          scale: 0.58,
          duration: 1700,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        });
      }

      // 浅色底板：衬托头像，绝不压暗（旧版是一层深色蒙版盖在图上，脸全黑了）
      const back = this.add.graphics().setDepth(1);
      back.fillStyle(rare ? 0xfff1cf : 0xf7f2e6, 0.94).fillRoundedRect(x, y, size, size, 8);

      if (!this.textures.exists(key)) return;
      this.portraitImg = this.add.image(cx, cy, key).setDepth(1.5).setDisplaySize(size, size);
      // 素材本身已经是"头 + 肩"特写（assets/portrait_face_*.png），这里只按格子尺寸缩放 + 圆角裁边
      {
        const maskG = this.make.graphics({ x: 0, y: 0, add: false });
        maskG.fillStyle(0xffffff, 1).fillRoundedRect(x, y, size, size, 8);
        this.portraitImg.setMask(maskG.createGeometryMask());
        this.portraitMask = maskG;
      }
      // 只留一圈亮描边，不铺色
      const fr = this.add.graphics().setDepth(2);
      fr.lineStyle(1, rare ? 0xffd873 : 0xfff6e0, rare ? 0.85 : 0.55).strokeRoundedRect(x, y, size, size, 8);
      this.portraitBack = back;
      this.portraitFrame = fr;
    }

    /** 装备角标：没穿套装写「无」，穿了写品级首字，底色用该品级的颜色 */
    refreshEquipBadge() {
      if (!this.equipBadgeBg || !this.equipBadgeText) return;
      const s = RPG.state;
      const setId = s && s.equippedSet ? String(s.equippedSet) : '';
      const t = setId && RPG.Inventory ? RPG.Inventory.tier(setId) : null;
      if (!t) {
        this.equipBadgeBg.setFillStyle(0x222831, 0.94);
        this.equipBadgeText.setText('无').setColor('#8b98a8');
        return;
      }
      const col = Phaser.Display.Color.HexStringToColor(t.color).color;
      this.equipBadgeBg.setFillStyle(col, 0.95);
      this.equipBadgeText.setText(String(t.name || '装').charAt(0)).setColor('#1a1206');
    }

    /** 悬浮在角标上：面板外侧弹一张深色小卡片，写当前套装的全名与加成 */
    showEquipBadgeTip() {
      this.hideEquipBadgeTip();
      const s = RPG.state;
      if (!s || !s.equippedSet) {
        this.floatTip('当前未装备套装 · 点开后挑一件穿上', '#c9d6e6');
        return;
      }
      const st = RPG.Inventory.equippedStats();
      if (!st) return;
      const t = RPG.Inventory.tier(s.equippedSet);
      const name = RPG.Inventory.setName(s.equippedSet);
      const colHex = t ? t.color : '#ffe9b8';
      const col = Phaser.Display.Color.HexStringToColor(colHex).color;

      const w = 176;
      const h = 44;
      const p = this.panel;
      const x = this.hudOnLeft ? p.x + p.w + 12 : p.x - 12 - w;
      const y = Math.max(6, this.portraitRect ? this.portraitRect.y - 6 : p.y + 60);

      const g = this.add.graphics().setDepth(48);
      g.fillStyle(0x0a0e15, 0.94).fillRoundedRect(x, y, w, h, 9);
      g.lineStyle(1, col, 0.75).strokeRoundedRect(x, y, w, h, 9);

      const t1 = this.add
        .text(x + 9, y + 7, `已装备【${name}】${RPG.Inventory.equipLv() > 0 ? ` +${RPG.Inventory.equipLv()}` : ''}`, {
          fontFamily: this.FONT,
          fontSize: '9px',
          fontStyle: 'bold',
          color: colHex
        })
        .setDepth(49);
      const t2 = this.add
        .text(x + 9, y + 23, `攻击 +${st.atk} · 生命 +${st.hp} · 气 +${st.sp}`, {
          fontFamily: this.FONT,
          fontSize: '9px',
          color: '#dfe9f6'
        })
        .setDepth(49);

      this._equipTip = [g, t1, t2];
    }

    hideEquipBadgeTip() {
      if (this._equipTip) {
        this._equipTip.forEach((o) => o && o.destroy());
        this._equipTip = null;
      }
    }

    // ---------- AI 决策日志：默认隐藏，点按钮从 HUD 正上方弹出 ----------
    buildAiLog() {
      const FONT = this.FONT;
      const p = this.panel;
      const LW = p.w; // 宽度与 HUD 完全一致，左右边缘对齐
      const ROWS = 8;
      const ROW_H = 10;
      const HEAD = 13; // 标题区高度
      const LH = HEAD + ROWS * ROW_H + 4; // 标题 + 8 行 + 内边距 = 97

      const homeX = p.x;
      // 正上方：贴 HUD 顶边往上排；上方空间不够时向下压一点，保证不出画布
      const homeY = Math.max(4, p.y - LH - 2);
      const hiddenY = Math.min(homeY + LH + 8, p.y); // 收回：向 HUD 方向压下并淡出
      this.aiLogCfg = { LW, LH, ROWS, ROW_H, homeX, homeY, hiddenY };
      this.aiLogRect = { x: homeX, y: homeY, w: LW, h: LH };
      this.aiLogOpen = false;
      this.aiLogScroll = 0;

      const c = this.add.container(homeX, hiddenY).setDepth(0.6).setAlpha(0).setVisible(false);
      this.aiLogC = c;

      const g = this.add.graphics();
      g.fillStyle(0x0a0e15, 0.62).fillRoundedRect(0, 0, LW, LH, 12);
      g.lineStyle(1, 0xffffff, 0.12).strokeRoundedRect(0, 0, LW, LH, 12);
      g.lineStyle(1, 0xffffff, 0.12).lineBetween(7, 12, LW - 7, 12);
      c.add(g);

      this.aiLogTitle = this.add.text(7, 2, 'AI 决策日志', {
        fontFamily: FONT,
        fontSize: '7px',
        color: '#97a8bd'
      });
      c.add(this.aiLogTitle);

      this.aiLogLines = [];
      for (let i = 0; i < ROWS; i += 1) {
        const t = this.add.text(7, HEAD + i * ROW_H, '', {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#9fb3c8',
          fixedWidth: LW - 14
        });
        c.add(t);
        this.aiLogLines.push(t);
      }

      // 右侧细滚动条（12 条超过 8 行时才有存在感）
      this.aiLogBar = this.add.rectangle(LW - 4, HEAD, 2, 8, 0xffffff, 0.28).setOrigin(0, 0);
      c.add(this.aiLogBar);

      // ---------- 日志按钮：和折叠把手同一组（把手上方），随布局镜像 ----------
      const bx = this.hudOnLeft ? p.x + p.w + 2 : p.x - 18;
      const by = p.y + Math.round((p.h - 44) / 2) - 28;
      this.aiLogBtn = this.add
        .rectangle(bx, by, 16, 22, 0x0a0e15, 0.72)
        .setOrigin(0, 0)
        .setDepth(2)
        .setStrokeStyle(1, 0xffffff, 0.18)
        .setInteractive({ useHandCursor: true });
      this.aiLogBtnText = this.add
        .text(bx + 8, by + 11, '', { fontFamily: FONT, fontSize: '11px' })
        .setOrigin(0.5)
        .setDepth(3)
        .setVisible(false); // 占位保留，真正显示的是下面的线性图标
      // 日志按钮：三条横线的极简线性图标（hover / 展开时换色）
      this.aiLogIcon = this.add.graphics().setDepth(3);
      this.drawAiLogIcon(bx + 8, by + 11, 0xcfe0ff);
      const hoverIn = () => {
        if (!this.aiLogOpen) this.aiLogBtn.setFillStyle(0x1b2434, 0.9);
      };
      const hoverOut = () => {
        if (!this.aiLogOpen) this.aiLogBtn.setFillStyle(0x0a0e15, 0.72);
      };
      this.aiLogBtn.on('pointerover', hoverIn);
      this.aiLogBtn.on('pointerout', hoverOut);
      this.aiLogBtn.on('pointerup', () => this.toggleAiLog());

      // 滚轮：指针落在面板内才滚动（0 = 最新在底部）
      this.input.on('wheel', (pointer, objs, dx, dy) => {
        if (!this.aiLogOpen || !this.aiLogCfg) return;
        const r = this.aiLogCfg;
        const px = pointer && pointer.x;
        const py = pointer && pointer.y;
        if (px < r.homeX || px > r.homeX + r.LW || py < r.homeY || py > r.homeY + r.LH) return;
        this.scrollAiLog(dy > 0 ? 1 : -1);
      });

      if (RPG.AiLog) RPG.AiLog.bind((list) => this.renderAiLog(list));
    }

    toggleAiLog() {
      if (this.collapsed) return;
      if (this.aiLogOpen) this.closeAiLog();
      else this.openAiLog();
    }

    openAiLog() {
      if (!this.aiLogC || this.collapsed) return;
      const cfg = this.aiLogCfg;
      this.aiLogOpen = true;
      this.aiLogScroll = 0;
      this.drawAiLog();
      this.aiLogBtn.setFillStyle(0x1b2434, 0.95);
      this.drawAiLogIcon(this.aiLogBtn.x + 8, this.aiLogBtn.y + 11, 0xffe3a7);
      this.aiLogC.setVisible(true);
      this.tweens.killTweensOf(this.aiLogC);
      this.tweens.add({
        targets: this.aiLogC,
        y: cfg.homeY,
        alpha: 1,
        duration: 240,
        ease: 'Cubic.easeOut'
      });
      if (this.syncHotzone) this.syncHotzone();
    }

    closeAiLog(instant) {
      if (!this.aiLogC) return;
      const cfg = this.aiLogCfg;
      this.aiLogOpen = false;
      this.aiLogBtn.setFillStyle(0x0a0e15, 0.72);
      this.drawAiLogIcon(this.aiLogBtn.x + 8, this.aiLogBtn.y + 11, 0xcfe0ff);
      this.tweens.killTweensOf(this.aiLogC);
      if (instant) {
        this.aiLogC.setPosition(cfg.homeX, cfg.hiddenY).setAlpha(0).setVisible(false);
      } else {
        this.tweens.add({
          targets: this.aiLogC,
          y: cfg.hiddenY,
          alpha: 0,
          duration: 200,
          ease: 'Cubic.easeIn',
          onComplete: () => this.aiLogC.setVisible(false)
        });
      }
      if (this.syncHotzone) this.syncHotzone();
    }

    scrollAiLog(delta) {
      const arr = this._aiLogData || [];
      const cfg = this.aiLogCfg;
      if (!cfg) return;
      const maxScroll = Math.max(0, arr.length - cfg.ROWS);
      const next = Math.max(0, Math.min(maxScroll, this.aiLogScroll + delta));
      if (next === this.aiLogScroll) return;
      this.aiLogScroll = next;
      this.drawAiLog();
    }

    renderAiLog(list) {
      this._aiLogData = Array.isArray(list) ? list.slice() : [];
      if (this.aiLogOpen) this.drawAiLog();
    }

    drawAiLog() {
      const lines = this.aiLogLines;
      const cfg = this.aiLogCfg;
      if (!lines || !cfg) return;
      const arr = this._aiLogData || [];
      const maxScroll = Math.max(0, arr.length - cfg.ROWS);
      if (this.aiLogScroll > maxScroll) this.aiLogScroll = maxScroll;
      const end = arr.length - this.aiLogScroll; // 窗口末端（不含）
      const start = Math.max(0, end - cfg.ROWS);
      const win = arr.slice(start, end);
      const padTop = cfg.ROWS - win.length; // 不足 8 条时贴底，顶部留空

      for (let i = 0; i < cfg.ROWS; i += 1) {
        const t = lines[i];
        const k = i - padTop; // win 下标
        const raw = k >= 0 && k < win.length ? String(win[k] || '') : '';
        const txt = raw.length > 15 ? `${raw.slice(0, 14)}…` : raw;
        t.setText(txt);
        if (!txt) {
          t.setAlpha(0);
          continue;
        }
        // 越新越亮；滚动查看时窗口末条也算"最新可见"
        const fromBottom = k;
        t.setColor(fromBottom >= win.length - 1 ? '#ffffff' : fromBottom >= win.length - 3 ? '#e0eaf4' : '#c3d4e4');
        t.setAlpha(fromBottom === win.length - 1 ? 1 : 0.95);
      }

      // 滚动条
      if (this.aiLogBar) {
        if (arr.length <= cfg.ROWS) {
          this.aiLogBar.setVisible(false);
        } else {
          this.aiLogBar.setVisible(true);
          const track = cfg.ROWS * cfg.ROW_H;
          const h = Math.max(12, Math.round((track * cfg.ROWS) / arr.length));
          const t = maxScroll === 0 ? 0 : (maxScroll - this.aiLogScroll) / maxScroll;
          this.aiLogBar.setSize(2, h);
          this.aiLogBar.setPosition(cfg.LW - 4, 13 + Math.round((track - h) * t));
        }
      }
    }

    // 折叠时：日志强制收起 + 按钮跟着藏；展开后日志保持隐藏（不自动弹出）
    applyAiLogVisibility() {
      if (!this.aiLogBtn) return;
      const show = !this.collapsed;
      this.aiLogBtn.setVisible(show);
      this.aiLogBtnText.setVisible(false);
      if (this.aiLogIcon) this.aiLogIcon.setVisible(show);
      if (!show && this.aiLogOpen) this.closeAiLog(true);
    }

    /** 日志按钮图标：三条横线 */
    drawAiLogIcon(cx, cy, color) {
      if (!this.aiLogIcon) return;
      const g = this.aiLogIcon;
      g.clear();
      g.lineStyle(1.5, color, 0.95);
      [-3.5, 0, 3.5].forEach((dy) => g.lineBetween(cx - 5, cy + dy, cx + 5, cy + dy));
    }

    // 日志按钮跟随折叠把手同一列，随左右布局镜像
    layoutAiLogBtn() {
      if (!this.aiLogBtn) return;
      const p = this.panel;
      const bx = this.hudOnLeft ? p.x + p.w + 2 : p.x - 18;
      const by = p.y + Math.round((p.h - 44) / 2) - 28;
      this.aiLogBtn.setPosition(bx, by);
      if (this.aiLogIcon) this.drawAiLogIcon(bx + 8, by + 11, this.aiLogOpen ? 0xffe3a7 : 0xcfe0ff);
    }

    // ---------- 侧栏收起 / 展开 ----------
    setPanelCollapsed(v) {
      this.collapsed = !!v;
      if (this.collapsed) {
        this.closeChallengeDialog();
        if (this.bagOpen) this.closeBag();
      }
      this.applyPanelVisibility();
      // 收起时战斗画面整体挪动，填掉侧栏腾出的空间；展开滑回原位
      // 右布局收起 → 右侧空出来了，画面右移 100；左布局收起 → 左侧空出来，画面左移 100
      const battle = this.scene.get('Battle');
      if (battle && typeof battle.setStageShift === 'function') {
        battle.setStageShift(this.collapsed ? (this.hudOnLeft ? -100 : 100) : 0);
      }
    }

    applyPanelVisibility() {
      const p = this.panel;
      const show = !this.collapsed;
      this.panelItems = [
        this.charText,
        this.flameImg,
        this.levelText,
        this.nameText,
        this.killText,
        this.powerText,
        this.goldText,
        this.equipBadgeBg,
        this.equipBadgeText,
        this.hpText,
        this.hpValText,
        this.spText,
        this.spValText,
        this.invHpText,
        this.invSpText,
        this.bagBtnBg,
        this.bagBtnText,
        this.stageText,
        this.stagePowerText,
        this.btnBg,
        this.updBadge,
        this.updBadgeRing,
        this.btnText,
        this.hintLine1,
        this.hintLine2,
        this.portraitImg,
        this.portraitBack,
        this.portraitFrame,
        this.portraitGlow
      ].concat(this.affixChips ? this.affixChips.reduce((a, c) => a.concat([c.g, c.t]), []) : []);
      this.panelItems.forEach((o) => o && o.setVisible(show));
      // 更新红点：面板展开且确实发现新版才亮（panelItems 统一显隐会把它一并点亮，这里纠正）
      const hasUpd = show && !!(this.updateState && this.updateState.info);
      if (this.updBadge) this.updBadge.setVisible(hasUpd);
      if (this.updBadgeRing) this.updBadgeRing.setVisible(hasUpd);
      // AI 日志：按钮跟随面板显隐，折叠时日志强制收起
      this.layoutAiLogBtn();
      this.applyAiLogVisibility();

      // 折叠后按钮只留一个小把手：右布局贴画面右边缘，左布局贴画面左边缘；纵向位置和展开态保持同一条水平线
      const tabW = show ? 16 : 18;
      const tabH = 44;
      const x = show
        ? this.hudOnLeft
          ? p.x + p.w + 2 // 展开：贴在面板右外侧（朝战斗区那侧）
          : p.x - 18
        : this.hudOnLeft
          ? 4 // 收起：收到画面最左侧
          : this.W - tabW - 4; // 收起：收到画面最右侧
      const y = Math.round(p.y + (p.h - tabH) / 2);
      this.toggleBg.setPosition(x, y).setSize(tabW, tabH);
      // 箭头指向"收起方向"：右布局收起向右（›），左布局收起向左（‹）
      this.drawToggleIcon(x + tabW / 2, y + tabH / 2, show ? !this.hudOnLeft : this.hudOnLeft, show ? 0xcfe0ff : 0xffe3a7);
      this._hotzoneKey = null; // 强制热区重算
    }

    /** 折叠把手图标：两条短线组成的 chevron，right=true 指向右 */
    drawToggleIcon(cx, cy, right, color) {
      if (!this.toggleIcon) return;
      const g = this.toggleIcon;
      g.clear();
      const s = 4.5;
      const d = right ? 1 : -1;
      g.lineStyle(1.6, color, 0.95);
      g.beginPath();
      g.moveTo(cx - d * s * 0.5, cy - s);
      g.lineTo(cx + d * s * 0.5, cy);
      g.lineTo(cx - d * s * 0.5, cy + s);
      g.strokePath();
    }

    // ---------- 更新提示（B 方案：只提示 + 一键下载，安装由玩家点确认） ----------

    /**
     * 标题旁的小红点：发现新版才亮，不弹窗、不打断挂机；
     * 点一下才展开更新面板看说明和操作。
     */
    buildUpdate() {
      const p = this.panel;
      const dotX = p.x + p.w - 12;
      const dotY = p.y + 30;

      this.updBadgeRing = this.add.circle(dotX, dotY, 4, 0xff4d4d, 0.35).setDepth(5).setVisible(false);
      this.updBadge = this.add
        .circle(dotX, dotY, 4, 0xff4d4d, 1)
        .setDepth(6)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.updBadge.on('pointerover', () => {
        if (this.updateState && this.updateState.info) {
          this.floatTip(`发现新版本 v${this.updateState.info.version}，点我查看`);
        }
      });
      this.updBadge.on('pointerup', () => this.openUpdate());

      this.updateState = {
        info: null, // 新版信息（version/url/notes/size/sha256）
        forced: false,
        portable: false,
        progress: null, // { phase, received, total, percent }
        result: null, // 手动检查结果
        downloading: false,
        downloaded: false
      };

      this.buildUpdatePanel();

      const api = RPG.api || {};
      if (api.onUpdateAvailable) {
        api.onUpdateAvailable((payload) => {
          if (!payload || !payload.update) return;
          this.updateState.info = payload.update;
          this.updateState.forced = !!payload.forced;
          this.updateState.portable = !!payload.portable;
          this.showUpdateBadge(true);
          this.refreshUpdateRow();
        });
      }
      if (api.onUpdateProgress) {
        api.onUpdateProgress((payload) => {
          this.updateState.progress = payload || null;
          if (payload && payload.phase === 'done') {
            this.updateState.downloading = false;
            this.updateState.downloaded = true;
          } else if (payload && payload.phase === 'error') {
            this.updateState.downloading = false;
          }
          this.renderUpdateProgress();
        });
      }
      if (api.onUpdateCheckResult) {
        api.onUpdateCheckResult((payload) => {
          this.updateState.result = payload || null;
          if (payload && payload.update) {
            this.updateState.info = payload.update;
            this.updateState.portable = !!payload.portable;
            this.showUpdateBadge(true);
          } else if (payload && !payload.ok) {
            this.flashPanelTip(`检查更新失败：${payload.error || '网络不可用'}`);
          }
          this.refreshUpdateRow();
          this.renderUpdateInfo();
        });
      }
      this.refreshUpdateRow();

      // 启动补拉：自动检查通常早于 HUD 就绪，事件收不到，这里把主进程缓存的结果补上
      if (api.getUpdateState) {
        Promise.resolve(api.getUpdateState())
          .then((r) => {
            if (!r || !r.ok || !r.update) return;
            this.updateState.result = r;
            this.updateState.info = r.update;
            this.updateState.forced = !!r.forced;
            this.updateState.portable = !!r.portable;
            this.showUpdateBadge(true);
            this.refreshUpdateRow();
          })
          .catch(() => {});
      }
    }

    showUpdateBadge(on) {
      if (this.updBadge) this.updBadge.setVisible(!!on);
      if (this.updBadgeRing) this.updBadgeRing.setVisible(!!on);
      if (!on) {
        if (this._updTween) this._updTween.pause();
        return;
      }
      if (!this._updTween) {
        // 红点外圈呼吸波纹：一眼能注意到，但不闪不吵
        this._updTween = this.tweens.add({
          targets: this.updBadgeRing,
          scale: 2.4,
          alpha: 0,
          duration: 1400,
          repeat: -1,
          ease: 'Sine.easeOut'
        });
      } else {
        this._updTween.resume();
      }
    }

    buildUpdatePanel() {
      const FONT = this.FONT;
      const W = this.W;
      const pw = 420;
      const px = Math.round((W - pw) / 2);
      const py = 52;
      const ph = 236;
      this.up = { x: px, y: py, w: pw, h: ph };

      const g = this.add.graphics().setDepth(20);
      g.fillStyle(0x0a0e15, 0.96).fillRoundedRect(px, py, pw, ph, 12);
      g.lineStyle(1, 0xffd166, 0.35).strokeRoundedRect(px, py, pw, ph, 12);
      g.lineStyle(1, 0xffffff, 0.08).lineBetween(px + 14, py + 48, px + pw - 14, py + 48);

      this.upTitle = this.add
        .text(px + 14, py + 10, '发现新版本', {
          fontFamily: FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffe3a7'
        })
        .setDepth(21);
      this.upSub = this.add
        .text(px + 14, py + 30, '', { fontFamily: FONT, fontSize: '9px', color: '#8b96a5' })
        .setDepth(21);

      this.upClose = this.add
        .text(px + pw - 14, py + 8, '✕', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#ff8080' })
        .setOrigin(1, 0)
        .setDepth(22)
        .setInteractive({ useHandCursor: true });
      this.upClose.on('pointerover', () => this.upClose.setColor('#ff4d4d'));
      this.upClose.on('pointerout', () => this.upClose.setColor('#ff8080'));
      this.upClose.on('pointerdown', () => this.closeUpdate());

      // 更新说明：来自 update.json 的 notes，最多 6 行，超了截断加省略号
      this.upNotes = this.add
        .text(px + 14, py + 56, '', {
          fontFamily: FONT,
          fontSize: '10px',
          color: '#cfd8e3',
          lineSpacing: 4,
          wordWrap: { width: pw - 28, useAdvancedWrap: true }
        })
        .setDepth(21);

      this.upBarG = this.add.graphics().setDepth(21);
      this.upPercent = this.add
        .text(px + pw - 14, py + 176, '', { fontFamily: FONT, fontSize: '9px', color: '#7ef0a2' })
        .setOrigin(1, 0.5)
        .setDepth(21);
      this.upTip = this.add
        .text(px + 14, py + 176, '', { fontFamily: FONT, fontSize: '9px', color: '#8b96a5' })
        .setOrigin(0, 0.5)
        .setDepth(21);

      // 三个按钮：立即更新 / 稍后 / 忽略此版本
      this.upPrimaryBg = this.add
        .rectangle(px + 14, py + 194, 130, 28, 0x1f6b3a, 0.95)
        .setOrigin(0, 0)
        .setDepth(21)
        .setStrokeStyle(1, 0xffffff, 0.22)
        .setInteractive({ useHandCursor: true });
      this.upPrimaryText = this.add
        .text(px + 14 + 65, py + 208, '立即更新', {
          fontFamily: FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffffff'
        })
        .setOrigin(0.5)
        .setDepth(22);

      this.upLaterBg = this.add
        .rectangle(px + 152, py + 194, 90, 28, 0x232c3a, 0.95)
        .setOrigin(0, 0)
        .setDepth(21)
        .setStrokeStyle(1, 0xffffff, 0.14)
        .setInteractive({ useHandCursor: true });
      this.upLaterText = this.add
        .text(px + 152 + 45, py + 208, '稍后', { fontFamily: FONT, fontSize: '11px', color: '#cfe0ff' })
        .setOrigin(0.5)
        .setDepth(22);

      this.upIgnoreBg = this.add
        .rectangle(px + 250, py + 194, 156, 28, 0x1a1f28, 0.95)
        .setOrigin(0, 0)
        .setDepth(21)
        .setStrokeStyle(1, 0xffffff, 0.12)
        .setInteractive({ useHandCursor: true });
      this.upIgnoreText = this.add
        .text(px + 250 + 78, py + 208, '忽略此版本', { fontFamily: FONT, fontSize: '11px', color: '#8b96a5' })
        .setOrigin(0.5)
        .setDepth(22);

      this.upPrimaryBg.on('pointerdown', () => this.onUpdatePrimary());
      this.upLaterBg.on('pointerdown', () => this.closeUpdate());
      this.upIgnoreBg.on('pointerdown', () => this.ignoreUpdateVersion());

      this.updOpen = false;
      this.updItems = [
        g,
        this.upTitle,
        this.upSub,
        this.upClose,
        this.upNotes,
        this.upBarG,
        this.upPercent,
        this.upTip,
        this.upPrimaryBg,
        this.upPrimaryText,
        this.upLaterBg,
        this.upLaterText,
        this.upIgnoreBg,
        this.upIgnoreText
      ];
      this.setUpdateVisible(false);
    }

    setUpdateVisible(v) {
      this.updOpen = !!v;
      (this.updItems || []).forEach((o) => o && o.setVisible(this.updOpen));
      if (this.updOpen) {
        this.renderUpdateInfo();
        this.renderUpdateProgress();
      }
    }

    openUpdate() {
      if (this.settingsOpen) this.closeSettings();
      if (this.bagOpen) this.closeBag();
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(true);
      this.setUpdateVisible(true);
      this.renderUpdateInfo();
      this.renderUpdateProgress();
      this.syncHotzone();
    }

    closeUpdate() {
      if (!this.updOpen) return;
      this.setUpdateVisible(false);
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(false);
      this.syncHotzone();
    }

    /** 标题 / 副标题 / 更新说明 */
    renderUpdateInfo() {
      if (!this.updItems) return;
      const st = this.updateState || {};
      const info = st.info;
      const cur = 'v' + (RPG.version || 'dev');
      if (!info) {
        this.upTitle.setText('检查更新');
        this.upSub.setText(`当前 ${cur}`);
        this.upNotes.setText('当前已经是最新版本。');
        return;
      }
      const sizeText = info.size ? ` · 新包 ${(info.size / (1024 * 1024)).toFixed(1)} MB` : '';
      this.upTitle.setText(`发现新版本 v${info.version}`);
      this.upSub.setText(`当前 ${cur}${sizeText}${st.portable ? ' · 免安装版需手动下载' : ''}`);
      const notes = String(info.notes || '').trim();
      this.upNotes.setText(notes || '本次更新未附说明。');
    }

    /** 进度条：下载中按百分比填，完成填满 */
    renderUpdateProgress() {
      if (!this.upBarG) return;
      const u = this.up;
      const st = this.updateState || {};
      const p = st.progress;
      const g = this.upBarG;
      g.clear();

      if (!p) {
        this.upTip.setText('');
        this.upPercent.setText('');
        this.upPrimaryText.setText(st.portable ? '打开下载页' : '立即更新');
        return;
      }

      const bx = u.x + 14;
      const by = u.y + 168;
      const bw = u.w - 28;
      const bh = 8;
      const pct = Math.max(0, Math.min(100, Number(p.percent) || 0));
      g.fillStyle(0x1b2434, 1).fillRoundedRect(bx, by, bw, bh, 4);
      g.fillStyle(p.phase === 'error' ? 0xff4d4d : 0x2f9e5f, 1).fillRoundedRect(bx, by, Math.max(3, (bw * pct) / 100), bh, 4);

      if (p.phase === 'done') {
        this.upTip.setText('下载完成');
        this.upPercent.setText('100%');
        this.upPrimaryText.setText('立即安装');
      } else if (p.phase === 'error') {
        this.upTip.setText(String(p.error || '下载失败'));
        this.upPercent.setText('');
        this.upPrimaryText.setText('重新下载');
      } else {
        const mb = (n) => (Number(n) > 0 ? (Number(n) / (1024 * 1024)).toFixed(1) : '0');
        this.upTip.setText(`下载中 ${mb(p.received)} / ${p.total ? mb(p.total) + ' MB' : '—'}`);
        this.upPercent.setText(`${pct}%`);
        this.upPrimaryText.setText('下载中…');
      }
    }

    /** 主按钮：未下载→下载；下载完→安装；免安装版→打开下载页 */
    onUpdatePrimary() {
      const st = this.updateState || {};
      const api = RPG.api || {};
      if (!st.info) return;
      if (st.portable) {
        if (api.openUpdatePage) api.openUpdatePage(st.info.page || st.info.url);
        this.flashPanelTip('已打开下载页：下载后覆盖原文件即可');
        return;
      }
      if (st.downloading) return;
      if (st.downloaded) {
        this.installUpdate();
        return;
      }
      if (!api.downloadUpdate) {
        if (api.openUpdatePage) api.openUpdatePage(st.info.page || st.info.url);
        this.flashPanelTip('当前环境不支持自动下载，已打开下载页');
        return;
      }
      st.downloading = true;
      this.renderUpdateProgress();
      this.upTip.setText('准备下载…');
      Promise.resolve(api.downloadUpdate(st.info))
        .then((r) => {
          if (!r || !r.ok) {
            st.downloading = false;
            this.upTip.setText(`下载失败：${(r && r.error) || '未知错误'}`);
            this.upPrimaryText.setText('重新下载');
          }
        })
        .catch(() => {
          st.downloading = false;
          this.upTip.setText('下载出错，请稍后重试');
        });
    }

    /** 安装：先同步存档再退出，避免更新丢进度 */
    installUpdate() {
      const api = RPG.api || {};
      if (!api.installUpdate) {
        this.flashPanelTip('当前环境不支持自动安装');
        return;
      }
      this.upTip.setText('正在存档并启动安装程序…');
      try {
        if (RPG.saveNow) RPG.saveNow();
        if (api.saveSync && RPG.snapshot) api.saveSync(RPG.snapshot());
      } catch (e) {
        /* 存档失败也继续，主进程退出前还会再存一次 */
      }
      Promise.resolve(api.installUpdate())
        .then((r) => {
          if (!r || !r.ok) this.upTip.setText(`启动安装失败：${(r && r.error) || '未知错误'}`);
        })
        .catch(() => this.upTip.setText('启动安装失败'));
    }

    /** 忽略此版本：写进 config.dat，之后自动检查不再为这个版本亮红点 */
    ignoreUpdateVersion() {
      const st = this.updateState || {};
      const ver = st.info && st.info.version;
      if (ver) {
        RPG.skipUpdateVersion = ver;
        if (RPG.saveConfig) RPG.saveConfig();
      }
      this.showUpdateBadge(false);
      this.closeUpdate();
      this.refreshUpdateRow();
      this.flashPanelTip(ver ? `已忽略 v${ver}，可在设置里手动检查` : '已关闭提示');
    }

    /** 设置面板里那一行「检查更新」的文字 */
    refreshUpdateRow() {
      if (!this.spUpdStatus) return;
      const st = this.updateState || {};
      const cur = 'v' + (RPG.version || 'dev');
      let txt = '点右侧按钮检查';
      let color = '#7d8ea3';
      if (st.result && !st.result.ok) {
        txt = '检查失败（网络不可用）';
        color = '#ff9e9e';
      } else if (st.info) {
        txt = `发现 v${st.info.version}，点击红点更新`;
        color = '#7ef0a2';
      } else if (st.result && st.result.ok && !st.result.update) {
        txt = '已是最新版本';
        color = '#8b96a5';
      }
      this.spUpdStatus.setText(txt).setColor(color);
      if (this.spUpdCur) this.spUpdCur.setText(cur);
    }

    manualCheckUpdate() {
      const api = RPG.api || {};
      if (!api.checkUpdate) {
        this.flashPanelTip('当前环境不支持检查更新');
        return;
      }
      if (this.spUpdStatus) this.spUpdStatus.setText('检查中…').setColor('#cfe0ff');
      Promise.resolve(api.checkUpdate())
        .then((r) => {
          if (r) {
            this.updateState.result = r;
            if (r.ok && r.update) {
              this.updateState.info = r.update;
              this.updateState.portable = !!r.portable;
              this.showUpdateBadge(true);
            }
          }
          this.refreshUpdateRow();
        })
        .catch(() => {
          if (this.spUpdStatus) this.spUpdStatus.setText('检查失败').setColor('#ff9e9e');
        });
    }

    // ---------- 设置面板（按需求只保留两项：AI 开关 + API Key） ----------
    buildSettings() {
      const FONT = this.FONT;
      const W = this.W;
      const pw = 420;
      const px = Math.round((W - pw) / 2); // 20
      const py = 72;
      const ph = 240;
      this.sp = { x: px, y: py, w: pw, h: ph };
      const colLabel = px + 14;
      const colRight = px + pw - 14;

      this.spG = this.add.graphics().setDepth(8);
      this.spG.fillStyle(0x0a0e15, 0.93).fillRoundedRect(px, py, pw, ph, 12);
      this.spG.lineStyle(1, 0xffffff, 0.14).strokeRoundedRect(px, py, pw, ph, 12);
      this.spG.lineStyle(1, 0xffffff, 0.07).lineBetween(px + 14, py + 204, colRight, py + 204);

      this.spTitle = this.add
        .text(px + 14, py + 8, '设置', { fontFamily: FONT, fontSize: '12px', fontStyle: 'bold', color: '#ffe3a7' })
        .setDepth(9);

      // 版本号：和安装包文件名同源（package.json → app.getVersion() → 查询串）
      this.spVersion = this.add
        .text(colRight - 22, py + 10, 'v' + (RPG.version || 'dev'), {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#5f6b7c'
        })
        .setOrigin(1, 0)
        .setDepth(9);

      this.spClose = this.add
        .text(colRight, py + 6, '✕', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#ff8080' })
        .setOrigin(1, 0)
        .setDepth(9)
        .setInteractive({ useHandCursor: true });
      this.spClose.on('pointerover', () => this.spClose.setColor('#ff4d4d'));
      this.spClose.on('pointerout', () => this.spClose.setColor('#ff8080'));
      this.spClose.on('pointerdown', () => this.closeSettings());

      // 退出游戏：面板最左下角的一行文字链，平时灰色，悬停变红（先存盘再退出）
      this.spQuitText = this.add
        .text(colLabel, py + 214, '退出游戏', {
          fontFamily: FONT,
          fontSize: '9px',
          color: '#6d7b8e'
        })
        .setDepth(9)
        .setInteractive({ useHandCursor: true });
      this.spQuitText.on('pointerover', () => this.spQuitText.setColor('#ff6b6b'));
      this.spQuitText.on('pointerout', () => this.spQuitText.setColor('#6d7b8e'));
      this.spQuitText.on('pointerdown', () => this.quitGame());

      // ① AI 开关（只接管本机角色，不控制队友）
      this.spAiSwitchLabel = this.add
        .text(colLabel, py + 26, 'AI 代理', { fontFamily: FONT, fontSize: '11px', color: '#cfd8e3' })
        .setDepth(9);
      this.spAiSwitchG = this.add.graphics().setDepth(9);
      this.spAiSwitchHit = this.add
        .rectangle(px + 92, py + 18, 46, 22, 0xffffff, 0.001)
        .setOrigin(0, 0)
        .setDepth(10)
        .setInteractive({ useHandCursor: true });
      this.spAiSwitchHit.on('pointerdown', () => {
        if (!this.hasApiKey()) {
          this.flashPanelTip('AI 已禁用：请先填写 API Key（或用本地 Ollama 模型）并保存');
          return;
        }
        if (RPG.AI) RPG.AI.setEnabled(!RPG.AI.isEnabled());
        this.refreshAiSwitch();
        this.syncAiText();
        this.flashPanelTip(
          RPG.AI && RPG.AI.isEnabled() ? 'AI 已开启：自动战斗 + 自动重铸 ⭐⭐⭐ 金/红' : 'AI 已关闭：本机角色由你手动操作'
        );
      });
      this.spAiStateText = this.add
        .text(px + 146, py + 26, '', { fontFamily: FONT, fontSize: '11px' })
        .setDepth(9);

      // ② API Key
      this.spAiKeyLabel = this.add
        .text(colLabel, py + 48, 'API Key', { fontFamily: FONT, fontSize: '11px', color: '#cfd8e3' })
        .setDepth(9);

      this.spSaveBg = this.add
        .rectangle(px + pw - 92, py + 42, 78, 24, 0x1f6b3a, 0.95)
        .setOrigin(0, 0)
        .setDepth(9)
        .setStrokeStyle(1, 0xffffff, 0.25)
        .setInteractive({ useHandCursor: true });
      this.spSaveText = this.add
        .text(px + pw - 53, py + 54, '保存', { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: '#ffffff' })
        .setOrigin(0.5)
        .setDepth(10);
      this.spSaveBg.on('pointerover', () => this.spSaveBg.setFillStyle(0x27824a, 1));
      this.spSaveBg.on('pointerout', () => this.spSaveBg.setFillStyle(0x1f6b3a, 0.95));
      this.spSaveBg.on('pointerdown', () => this.saveAllSettings());

      // ③ 模型：下拉选择（方舟豆包预置 + 本地 Ollama 自动拉取）
      this.spModelLabel = this.add
        .text(colLabel, py + 84, '模型', { fontFamily: FONT, fontSize: '11px', color: '#cfd8e3' })
        .setDepth(9);

      // 刷新：重新拉一次本地 Ollama 列表（没装 Ollama 也能点，会提示没检测到）
      this.spModelRefreshBg = this.add
        .rectangle(px + pw - 70, py + 78, 56, 20, 0x243449, 0.95)
        .setOrigin(0, 0)
        .setDepth(9)
        .setStrokeStyle(1, 0xffffff, 0.18)
        .setInteractive({ useHandCursor: true });
      this.spModelRefreshText = this.add
        .text(px + pw - 42, py + 88, '刷新', { fontFamily: FONT, fontSize: '9px', color: '#cfe0ff' })
        .setOrigin(0.5)
        .setDepth(10);
      this.spModelRefreshBg.on('pointerover', () => this.spModelRefreshBg.setFillStyle(0x2f465f, 1));
      this.spModelRefreshBg.on('pointerout', () => this.spModelRefreshBg.setFillStyle(0x243449, 0.95));
      this.spModelRefreshBg.on('pointerdown', () => this.refreshOllamaModels(true));

      // ③ 玩家名：只改称呼，角色还是盲盒抽的那个
      this.spNameLabel = this.add
        .text(colLabel, py + 112, '玩家名', { fontFamily: FONT, fontSize: '11px', color: '#cfd8e3' })
        .setDepth(9);

      // ④ 自动喝药：固定开启、没有开关（同时不再提供任何「重开新档」入口，避免反复刷隐藏角色）
      const hpPctShow = Math.round((((RPG.CONFIG || {}).autoPotion || {}).hpPct || 0.35) * 100);
      this.spAutoInfo = this.add
        .text(colLabel, py + 132, `自动喝药 红≤${hpPctShow}% · 蓝缺SP（固定开启）`, {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#6d7b8e'
        })
        .setDepth(9);

      // ④ HUD 位置（右下角 / 左下角 / 左上角）：存 config.dat，切换后窗口与面板一起换角
      this.spHudPosLabel = this.add
        .text(colLabel, py + 154, 'HUD 位置', { fontFamily: FONT, fontSize: '11px', color: '#cfd8e3' })
        .setDepth(9);
      this.spHudPosTip = this.add
        .text(colLabel + 62, py + 156, '切换后自动重排面板', { fontFamily: FONT, fontSize: '8px', color: '#7d8ea3' })
        .setDepth(9);

      // ⑤ 检查更新：只在这里手动触发；自动检查发现新版时亮标题旁的小红点
      this.spUpdLabel = this.add
        .text(colLabel, py + 182, '检查更新', { fontFamily: FONT, fontSize: '11px', color: '#cfd8e3' })
        .setDepth(9);
      this.spUpdCur = this.add
        .text(colLabel + 58, py + 184, '', { fontFamily: FONT, fontSize: '8px', color: '#5f6b7c' })
        .setDepth(9);

      this.spUpdBtnBg = this.add
        .rectangle(px + pw - 96, py + 176, 82, 22, 0x243449, 0.95)
        .setOrigin(0, 0)
        .setDepth(9)
        .setStrokeStyle(1, 0xffffff, 0.18)
        .setInteractive({ useHandCursor: true });
      this.spUpdBtnText = this.add
        .text(px + pw - 55, py + 187, '检查更新', { fontFamily: FONT, fontSize: '9px', fontStyle: 'bold', color: '#cfe0ff' })
        .setOrigin(0.5)
        .setDepth(10);
      this.spUpdBtnBg.on('pointerover', () => this.spUpdBtnBg.setFillStyle(0x2f465f, 1));
      this.spUpdBtnBg.on('pointerout', () => this.spUpdBtnBg.setFillStyle(0x243449, 0.95));
      this.spUpdBtnBg.on('pointerdown', () => this.manualCheckUpdate());

      this.spUpdStatus = this.add
        .text(colLabel + 116, py + 184, '', { fontFamily: FONT, fontSize: '8px', color: '#7d8ea3' })
        .setDepth(9);

      this.spHint = this.add
        .text(colLabel + 74, py + 214, 'Enter 保存 · Esc 关闭 · AI 开启后自动战斗并重铸', {
          fontFamily: FONT,
          fontSize: '8px',
          color: '#8b96a5'
        })
        .setDepth(9);
      this.spStatText = this.add
        .text(colLabel + 74, py + 214, '', { fontFamily: FONT, fontSize: '8px', color: '#7ef0a2' })
        .setDepth(9);

      this.fieldInputs = [];
      this.nameInput = this.makeField('12 字以内', 105, 330, 76, false);
      this.aiKeyInput = this.makeField('火山方舟 API Key（本地 Ollama 可留空）', 44, 230, 78, true);

      // HUD 位置下拉框（原生 select，和输入框同一套定位方式；x/y 是相对设置面板的偏移）
      this.hudPosSelect = this.makeHudPosSelect(pw - 14 - 118, 148, 118);
      // 模型下拉框：方舟豆包预置 + 本地 Ollama（打开面板时自动拉取）
      this.modelSelect = this.makeModelSelect(92, 78, 208);

      this.settingsItems = [
        this.spTitle,
        this.spVersion,
        this.spClose,
        this.spQuitText,
        this.spAiSwitchLabel,
        this.spAiSwitchHit,
        this.spAiSwitchG,
        this.spAiStateText,
        this.spAiKeyLabel,
        this.spModelLabel,
        this.spModelRefreshBg,
        this.spModelRefreshText,
        this.spNameLabel,
        this.spSaveBg,
        this.spSaveText,
        this.spAutoInfo,
        this.spHudPosLabel,
        this.spHudPosTip,
        this.spUpdLabel,
        this.spUpdCur,
        this.spUpdBtnBg,
        this.spUpdBtnText,
        this.spUpdStatus,
        this.spHint,
        this.spStatText
      ];

      this.settingsOpen = false;
      this.setSettingsVisible(false);
    }

    /** HUD 位置下拉框：三个固定位置，选完立刻切（写 config.dat + 窗口换角 + 页面重排） */
    makeHudPosSelect(x, y, width) {
      const el = document.createElement('select');
      el.className = 'rpg-select';
      [['bottom-right', '右下角（默认）'], ['bottom-left', '左下角']].forEach(([v, label]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = label;
        el.appendChild(o);
      });
      el.value = RPG.hudCorner || 'bottom-right';
      document.body.appendChild(el);
      el.addEventListener('keydown', (e) => e.stopPropagation());
      el.addEventListener('change', () => {
        const next = el.value;
        if (next === (RPG.hudCorner || 'bottom-right')) return;
        // 先关设置面板（重载前把交互态收干净），再交给 RPG.setHudCorner 保存并重载
        this.setSettingsVisible(false);
        if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(false);
        if (RPG.setHudCorner) RPG.setHudCorner(next);
      });
      this.events.once('shutdown', () => el.remove());
      this.fieldInputs.push({ el, x, y, w: width });
      return el;
    }

    /** 模型下拉框：value 用 "ark|<模型ID>" / "ollama|<模型名>" 区分走哪个接口 */
    makeModelSelect(x, y, width) {
      const el = document.createElement('select');
      el.className = 'rpg-select';
      document.body.appendChild(el);
      el.addEventListener('keydown', (e) => e.stopPropagation());
      el.addEventListener('change', () => {
        // 只做即时提示：真正写盘在「保存」里，避免玩家选错了没法退回
        const v = String(el.value || '');
        if (!v) return;
        this.flashPanelTip(v.startsWith('ollama|') ? '已选本地 Ollama 模型（无需 API Key）' : '已选方舟模型（需填 API Key）');
      });
      this.events.once('shutdown', () => el.remove());
      this.fieldInputs.push({ el, x, y, w: width });
      this.modelList = [];
      return el;
    }

    /** 当前生效的模型 → 下拉框 value（本地/云端靠 endpoint 里有没有 11434 这类特征判断） */
    currentModelValue() {
      const ai = (RPG.CONFIG && RPG.CONFIG.ai) || {};
      const name = String((RPG.state && RPG.state.aiModelName) || ai.modelName || '').trim();
      if (!name) return '';
      const ep = String((RPG.state && RPG.state.aiModelEndpoint) || ai.modelEndpoint || '');
      const local = /11434|127\.0\.0\.1|localhost|ollama/i.test(ep);
      return `${local ? 'ollama' : 'ark'}|${name}`;
    }

    /** 重填下拉框：预置方舟模型 + 已拉到的 Ollama 列表；当前值不在列表里也保留（避免保存时被清掉） */
    fillModelOptions() {
      const el = this.modelSelect;
      if (!el) return;
      const ai = (RPG.CONFIG && RPG.CONFIG.ai) || {};
      const presets = Array.isArray(ai.modelPresets) ? ai.modelPresets : [];
      const cur = this.currentModelValue();
      const curName = cur ? cur.split('|').slice(1).join('|') : '';
      el.innerHTML = '';

      const gArk = document.createElement('optgroup');
      gArk.label = '火山方舟 · 豆包';
      presets.forEach((it) => {
        const v = Array.isArray(it) ? it[0] : it;
        const label = Array.isArray(it) ? it[1] : String(it);
        const o = document.createElement('option');
        o.value = `ark|${v}`;
        o.textContent = label;
        gArk.appendChild(o);
      });
      // 当前是自定义/接入点（不在预置里）时补一条，别把玩家原来填的弄丢
      if (curName && cur.startsWith('ark|') && !presets.some((it) => String(Array.isArray(it) ? it[0] : it) === curName)) {
        const o = document.createElement('option');
        o.value = cur;
        o.textContent = `${curName}（当前）`;
        gArk.appendChild(o);
      }
      el.appendChild(gArk);

      const gOll = document.createElement('optgroup');
      gOll.label = '本地 Ollama';
      const list = Array.isArray(this.modelList) ? this.modelList : [];
      if (!list.length) {
        const o = document.createElement('option');
        o.value = '';
        o.disabled = true;
        o.textContent = '未检测到（确认 ollama serve 已启动，点刷新）';
        gOll.appendChild(o);
      } else {
        list.forEach((n) => {
          const o = document.createElement('option');
          o.value = `ollama|${n}`;
          o.textContent = n;
          gOll.appendChild(o);
        });
      }
      // 当前选中的本地模型即使这次没拉到（Ollama 没启动）也要保留，不然重开面板会丢选择
      if (curName && cur.startsWith('ollama|') && !list.includes(curName)) {
        const o = document.createElement('option');
        o.value = cur;
        o.textContent = `${curName}（当前）`;
        gOll.appendChild(o);
      }
      el.appendChild(gOll);

      const all = Array.prototype.map.call(el.options, (o) => o.value);
      if (cur && all.includes(cur)) el.value = cur;
      else if (cur) el.value = cur; // 当前项已补进列表
    }

    /** 拉取本地 Ollama 模型列表；manual=true 是玩家点了「刷新」 */
    async refreshOllamaModels(manual) {
      const api = RPG.api || {};
      let list = [];
      try {
        if (api.listOllamaModels) list = await api.listOllamaModels();
      } catch (e) {
        list = [];
      }
      this.modelList = Array.isArray(list) ? list : [];
      this.fillModelOptions();
      if (manual) {
        this.flashPanelTip(
          this.modelList.length ? `已拉取本地 Ollama 模型 ${this.modelList.length} 个` : '未检测到本地 Ollama（确认已运行 ollama serve）'
        );
      }
    }

    makeField(placeholder, y, width, x, isLong) {
      const el = document.createElement('input');
      el.type = 'text';
      el.className = 'rpg-name-input';
      el.placeholder = placeholder;
      el.spellcheck = false;
      if (isLong) {
        el.maxLength = 200;
        el.style.fontSize = '10px';
      } else {
        el.maxLength = 12;
      }
      document.body.appendChild(el);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.saveAllSettings();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.closeSettings();
        }
        e.stopPropagation();
      });
      this.events.once('shutdown', () => el.remove());
      this.fieldInputs.push({ el, x, y, w: width });
      return el;
    }

    positionFields() {
      if (!this.sys || !this.sys.game) return;
      const rect = this.sys.game.canvas.getBoundingClientRect();
      this.fieldInputs.forEach((f) => {
        f.el.style.left = `${Math.round(rect.left + this.sp.x + f.x)}px`;
        f.el.style.top = `${Math.round(rect.top + this.sp.y + f.y)}px`;
        f.el.style.width = `${Math.round(f.w)}px`;
      });
    }

    setSettingsVisible(v) {
      this.settingsOpen = !!v;
      this.spG.setVisible(this.settingsOpen);
      this.settingsItems.forEach((o) => o && o.setVisible(this.settingsOpen));
      if (this.fieldInputs) {
        this.fieldInputs.forEach((f) => {
          f.el.style.display = this.settingsOpen ? 'block' : 'none';
        });
      }
      if (this.settingsOpen) {
        this.refreshAiSwitch();
        }
      this.setHintVisible(this.pointerOnCanvas && !this.settingsOpen);
    }

    openSettings() {
      if (this.updOpen) this.closeUpdate();
      if (this.bagOpen) this.closeBag();
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(true);
      else if (RPG.api && RPG.api.toggleInteractive) RPG.api.toggleInteractive();

      if (this.challengeMode) this.closeChallengeDialog();

      const ai = (RPG.CONFIG && RPG.CONFIG.ai) || {};
      if (this.nameInput) this.nameInput.value = String((RPG.state && RPG.state.playerName) || '');
      if (this.aiKeyInput) this.aiKeyInput.value = String(ai.apiKey || '');
      // 模型下拉框：先用已有数据填一遍，再后台拉一次本地 Ollama 列表（没装就显示未检测到）
      this.fillModelOptions();
      this.refreshOllamaModels(false);

      this.setSettingsVisible(true);
      this.spStatText.setVisible(false);
      this.spHint.setVisible(true);
      this.positionFields();
      if (this.aiKeyInput) {
        this.aiKeyInput.focus();
        this.aiKeyInput.select();
      }
      this.syncHotzone();
    }

    closeSettings() {
      if (this.challengeMode) this.closeChallengeDialog();
      this.setSettingsVisible(false);
      if (this.fieldInputs) {
        this.fieldInputs.forEach((f) => f.el.blur());
      }
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(false);
      else if (RPG.api && RPG.api.toggleInteractive) RPG.api.toggleInteractive();
      this.syncHotzone();
    }

    toggleSettings() {
      if (this.settingsOpen) this.closeSettings();
      else this.openSettings();
    }

    quitGame() {
      if (RPG.saveNow) RPG.saveNow();
      if (RPG.api && RPG.api.saveAndQuit) {
        RPG.api.saveAndQuit(RPG.snapshot());
      } else if (RPG.api && RPG.api.quit) {
        RPG.api.quit();
      }
    }

    saveAllSettings() {
      if (!RPG.state) return;

      // 玩家名：先校验（去空格、限 12 字），空值回落到默认名
      const oldName = RPG.state.playerName;
      if (this.nameInput) {
        const nextName = RPG.State && RPG.State.normalizeName ? RPG.State.normalizeName(this.nameInput.value) : String(this.nameInput.value || '').trim().slice(0, 12);
        RPG.state.playerName = nextName || oldName;
      }

      const ai = (RPG.CONFIG.ai = RPG.CONFIG.ai || {});
      const apiKey = this.aiKeyInput ? this.aiKeyInput.value.trim() : '';
      ai.apiKey = apiKey;
      RPG.state.aiApiKey = apiKey;

      // 模型：下拉框的值决定模型名 + 走哪个接口（方舟 / 本地 Ollama）
      const mv = this.modelSelect ? String(this.modelSelect.value || '') : '';
      if (mv) {
        const parts = mv.split('|');
        const prov = parts[0];
        const name = parts.slice(1).join('|').trim();
        if (name) {
          ai.modelName = name;
          ai.modelEndpoint =
            prov === 'ollama'
              ? String(ai.ollamaEndpoint || 'http://127.0.0.1:11434/v1/chat/completions')
              : String(ai.arkEndpoint || ai.modelEndpoint || 'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
          RPG.state.aiModelName = name;
          RPG.state.aiModelEndpoint = ai.modelEndpoint;
        }
      }
      if (RPG.state.aiModelEndpoint === undefined) RPG.state.aiModelEndpoint = String(ai.modelEndpoint || '');
      if (RPG.state.aiModelName === undefined) RPG.state.aiModelName = String(ai.modelName || '');

      // 本地 Ollama 不需要 Key；云端模型没 Key 就把 AI 关掉
      const isLocalModel = /11434|127\.0\.0\.1|localhost|ollama/i.test(String(ai.modelEndpoint || ''));
      if (!apiKey && !isLocalModel && RPG.AI && RPG.AI.isEnabled()) RPG.AI.setEnabled(false);
      this.syncAiText();
      this.refreshAiSwitch();

      // 改完名字 HUD 上立刻显示新的，不用等下一次刷新
      if (this.nameText && RPG.state.playerName) this.nameText.setText(RPG.state.playerName);
      if (this.nameInput) this.nameInput.value = RPG.state.playerName;

      if (RPG.saveNow) RPG.saveNow();
      // AI 开关 / API Key 单独进 config.dat（加密存储）
      if (RPG.saveConfig) RPG.saveConfig();
      console.log(`[settings] 已保存：name=${RPG.state.playerName} / apiKey=${apiKey ? '已填' : '空'} / endpoint=${ai.modelEndpoint} / model=${ai.modelName}`);
      const nameChanged = oldName !== RPG.state.playerName;
      const keyState = isLocalModel ? '本地模型免 Key' : apiKey ? 'API Key 已填写' : 'API Key 为空（AI 已禁用）';
      this.flashPanelTip(`已保存 · ${nameChanged ? `玩家名「${RPG.state.playerName}」· ` : ''}模型「${ai.modelName}」· ${keyState}`);
    }

    applyName() {
      this.saveAllSettings();
    }

    flashPanelTip(text) {
      this.spHint.setVisible(false);
      this.spStatText.setText(text);
      this.spStatText.setVisible(true);
      this.time.delayedCall(1600, () => {
        if (!this.settingsOpen) return;
        this.spStatText.setVisible(false);
        this.spHint.setVisible(true);
      });
    }

    refreshPotionRow() {
      // 设置面板已精简为 AI 两项，喝红瓶按钮移到别处了；这里只刷新侧栏库存
      this.refreshInventoryRow();
    }

    // 侧栏里的红/蓝库存 + 背包按钮文字
    refreshInventoryRow() {
      if (!this.invHpText || !RPG.Inventory) return;
      this.invHpText.setText(`红瓶 ×${RPG.Inventory.count('hp')}`);
      this.invSpText.setText(`蓝瓶 ×${RPG.Inventory.count('sp')}`);
      if (this.bagBtnText) this.bagBtnText.setText(`背包 ${RPG.Inventory.used()}/${RPG.Inventory.size()}`);
    }

    // ---------- 背包 / 商店弹窗 ----------
    buildBag() {
      const FONT = this.FONT;
      const W = this.W;
      const bw = 412;
      const bh = 272;
      const bx = Math.round((W - bw) / 2);
      const by = 24;
      this.bag = { x: bx, y: by, w: bw, h: bh };
      this.bagTab = 'bag';
      this.bagOpen = false;
      this.bagDynamic = [];

      this.bagG = this.add.graphics().setDepth(30);
      this.bagG.fillStyle(0x0a0e15, 0.93).fillRoundedRect(bx, by, bw, bh, 12);
      this.bagG.lineStyle(1, 0xffffff, 0.14).strokeRoundedRect(bx, by, bw, bh, 12);

      this.bagTitle = this.add
        .text(bx + 14, by + 8, '背包', { fontFamily: FONT, fontSize: '12px', fontStyle: 'bold', color: '#ffe3a7' })
        .setDepth(31);
      this.bagClose = this.add
        .text(bx + bw - 22, by + 8, '✕', { fontFamily: FONT, fontSize: '12px', color: '#9fb0c6' })
        .setDepth(31)
        .setInteractive({ useHandCursor: true });
      this.bagClose.on('pointerup', () => this.closeBag());

      // 顶部标签：【背包】/【商店】
      this.bagTabHits = {};
      this.bagTabTexts = {};
      const tabs = [
        { key: 'bag', label: '背包', x: bx + 14, w: 62 },
        { key: 'shop', label: '商店', x: bx + 82, w: 62 }
      ];
      tabs.forEach((t) => {
        const r = this.add
          .rectangle(t.x, by + 28, t.w, 20, 0x1b2434, 0.9)
          .setOrigin(0, 0)
          .setDepth(31)
          .setStrokeStyle(1, 0xffffff, 0.22)
          .setInteractive({ useHandCursor: true });
        const txt = this.add
          .text(t.x + t.w / 2, by + 38, t.label, { fontFamily: FONT, fontSize: '10px', fontStyle: 'bold', color: '#cfe0ff' })
          .setOrigin(0.5)
          .setDepth(32);
        r.on('pointerup', () => {
          this.bagTab = t.key;
          this.refreshBag();
        });
        this.bagTabHits[t.key] = r;
        this.bagTabTexts[t.key] = txt;
      });

      this.bagTip = this.add
        .text(bx + bw / 2, by + bh - 16, '', { fontFamily: FONT, fontSize: '8px', color: '#8b96a5' })
        .setOrigin(0.5, 0)
        .setDepth(31);

      this.setBagVisible(false);
    }

    setBagVisible(v) {
      this.bagOpen = !!v;
      if (this.bagG) this.bagG.setVisible(this.bagOpen);
      [this.bagTitle, this.bagClose, this.bagTip].forEach((o) => o && o.setVisible(this.bagOpen));
      if (this.bagTabHits) {
        Object.keys(this.bagTabHits).forEach((k) => {
          this.bagTabHits[k].setVisible(this.bagOpen);
          this.bagTabTexts[k].setVisible(this.bagOpen);
        });
      }
      (this.bagDynamic || []).forEach((o) => o && o.setVisible(this.bagOpen));
      if (!this.bagOpen) this.clearBagDynamic();
      // 背包开着 = 整块区域都要能点（否则鼠标一离开侧栏热区就恢复穿透，格子和按钮都点不到）
      if (this.syncHotzone) this.syncHotzone();
    }

    clearBagDynamic() {
      (this.bagDynamic || []).forEach((o) => o && o.destroy());
      this.bagDynamic = [];
      this.hideSetTooltip();
    }

    // 悬浮套装卡片的对比小窗：当前穿戴 / 本套装 / 各项涨幅 / 综合提升 + 星级
    hideSetTooltip() {
      (this.bagTooltip || []).forEach((o) => o && o.destroy && o.destroy());
      this.bagTooltip = [];
    }
    showSetTooltip(item, cx, cy, cellW, cellH) {
      this.hideSetTooltip();
      const b = this.bag;
      const FONT = this.FONT;
      const c = RPG.Inventory.compare(item);
      if (!c) return;
      const sgn = (v) => `${v > 0 ? '+' : ''}${v}`;
      const lines = [];
      lines.push({
        t: c.cur ? `【当前穿戴】攻${c.cur.atk} 血${c.cur.hp} 气${c.cur.sp}` : '【当前穿戴】未装备套装',
        color: '#9fb0c4'
      });
      lines.push({ t: `【本套装】　攻${c.stats.atk} 血${c.stats.hp} 气${c.stats.sp}`, color: '#ffe3a7' });
      lines.push({ t: `对比 攻${sgn(c.atkPct)}% 血${sgn(c.hpPct)}% 气${sgn(c.spPct)}%`, color: '#c8d6ea' });
      lines.push({
        t: `综合提升 ${sgn(c.overall)}%  ${'★'.repeat(c.stars) || '—'}`,
        color: c.stars >= 3 ? '#ffb347' : c.stars === 2 ? '#8ef0a2' : '#9fb0c4'
      });
      const w = 208;
      const h = 14 + lines.length * 13;
      let tx = cx + cellW + 10;
      if (tx + w > b.x + b.w - 6) tx = cx - w - 10;
      if (tx < b.x + 6) tx = b.x + 6;
      let ty = cy + cellH / 2 - h / 2;
      if (ty + h > b.y + b.h - 6) ty = b.y + b.h - 6 - h;
      if (ty < b.y + 6) ty = b.y + 6;
      const objs = [];
      objs.push(
        this.add
          .rectangle(tx, ty, w, h, 0x080c12, 1)
          .setOrigin(0, 0)
          .setDepth(45)
          .setStrokeStyle(1, 0xffd166, 0.55)
      );
      lines.forEach((ln, k) => {
        objs.push(
          this.add
            .text(tx + 9, ty + 8 + k * 13, ln.t, { fontFamily: FONT, fontSize: '9px', color: ln.color })
            .setDepth(46)
        );
      });
      this.bagTooltip = objs;
    }

    openBag() {
      // 挑战弹窗刚关掉的那一下（pointerdown→pointerup）不要顺带把背包点开
      if (this._lastDialogCloseAt && Date.now() - this._lastDialogCloseAt < 450) return;
      if (this.challengeMode) return; // 挑战弹窗开着时不响应背包
      if (this.updOpen) this.closeUpdate();
      if (this.settingsOpen) this.closeSettings();
      if (this.challengeMode) this.closeChallengeDialog();
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(true);
      this.bagTab = this.bagTab || 'bag';
      this.bagSel = -1;
      this.refreshBag();
      this.setBagVisible(true);
      this.refreshBag();
    }

    closeBag() {
      if (!this.bagOpen) return;
      this.setBagVisible(false);
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(false);
    }

    toggleBag() {
      if (this.bagOpen) this.closeBag();
      else this.openBag();
    }

    flashBagTip(text) {
      if (!this.bagTip) return;
      this.bagTip.setText(text).setColor('#ffe3a7');
      this.time.delayedCall(1600, () => {
        if (this.bagOpen) this.bagTip.setText(this._bagTipDefault || '').setColor('#8b96a5');
      });
    }

    refreshBag() {
      if (!this.bagG) return;
      this.clearBagDynamic();
      const FONT = this.FONT;
      const b = this.bag;
      const inv = RPG.Inventory;
      const s = RPG.state || {};

      // 标签高亮
      const active = this.bagTab;
      Object.keys(this.bagTabHits || {}).forEach((k) => {
        const on = k === active;
        this.bagTabHits[k].setFillStyle(on ? 0x8a5a12 : 0x1b2434, on ? 1 : 0.9);
        this.bagTabTexts[k].setColor(on ? '#ffe3a7' : '#aab8ca');
      });

      if (active === 'shop') {
        this._bagTipDefault = '商店：红瓶 30 金 / 蓝瓶 30 金 · 背包满了买不进去';
        this.bagTip.setText(this._bagTipDefault).setColor('#8b96a5');
        const gx = b.x + 16;
        const gy = b.y + 62;
        this.bagDynamic.push(
          this.add
            .text(b.x + b.w - 16, gy, `金币 ${RPG.Stage ? '···' : ''}`, {
              fontFamily: FONT,
              fontSize: '10px',
              color: '#ffd166'
            })
            .setOrigin(1, 0)
            .setDepth(32)
        );
        this.bagDynamic[0].setText(`金币 ${s.gold || 0}`);
        const c = RPG.CONFIG || {};
        const rows = [
          { type: 'hp', name: '红瓶（HP 药）', desc: '恢复最大生命 40% · 冷却 12 秒', price: c.potionPriceHp || 30 },
          { type: 'sp', name: '蓝瓶（SP 药）', desc: '恢复最大 SP 40% · 独立冷却 12 秒', price: c.potionPriceSp || 30 }
        ];
        rows.forEach((row, i) => {
          const ry = gy + 34 + i * 62;
          const bg = this.add
            .rectangle(gx, ry, b.w - 32, 52, 0x141b26, 0.95)
            .setOrigin(0, 0)
            .setDepth(31)
            .setStrokeStyle(1, 0xffffff, 0.16);
          const nm = this.add
            .text(gx + 10, ry + 7, row.name, {
              fontFamily: FONT,
              fontSize: '11px',
              fontStyle: 'bold',
              color: row.type === 'hp' ? '#ff8f7d' : '#7fb8ff'
            })
            .setDepth(32);
          const ds = this.add
            .text(gx + 10, ry + 26, row.desc, { fontFamily: FONT, fontSize: '8px', color: '#8b96a5' })
            .setDepth(32);
          const buyBg = this.add
            .rectangle(gx + b.w - 32 - 88, ry + 12, 80, 26, 0x8a5a12, 0.95)
            .setOrigin(0, 0)
            .setDepth(31)
            .setStrokeStyle(1, 0xffffff, 0.25)
            .setInteractive({ useHandCursor: true });
          const buyTx = this.add
            .text(gx + b.w - 32 - 48, ry + 25, `购买 ${row.price}金`, {
              fontFamily: FONT,
              fontSize: '9px',
              fontStyle: 'bold',
              color: '#ffe3a7'
            })
            .setOrigin(0.5)
            .setDepth(32);
          buyBg.on('pointerover', () => buyBg.setFillStyle(0xa56c14, 1));
          buyBg.on('pointerout', () => buyBg.setFillStyle(0x8a5a12, 0.95));
          buyBg.on('pointerup', () => {
            if (RPG.Potion) RPG.Potion.buyPotion(row.type);
            this.refreshBag();
          });
          this.bagDynamic.push(bg, nm, ds, buyBg, buyTx);
        });
        return;
      }

      // ---- 背包视图 ----
      const eq = s.equippedSet ? inv.setName(s.equippedSet) : '未装备套装';
      const bonus = inv.equipBonus();
      const eqLv = inv.equipLv ? inv.equipLv() : 0;
      const upCost = inv.upgradeCost ? inv.upgradeCost() : null;
      const eqLine = s.equippedSet
        ? `已装备：${eq}${eqLv > 0 ? ` +${eqLv}` : ''}（攻 +${bonus.atk} · 血 +${bonus.hp} · 气 +${bonus.sp}）`
        : '已装备：无';
      this.bagDynamic.push(
        this.add.text(b.x + 16, b.y + 54, eqLine, { fontFamily: FONT, fontSize: '9px', color: '#cfe0ff' }).setDepth(32)
      );
      if (s.equippedSet) {
        // 强化：金币主出口。按钮上直接写清下一级要多少金，满级写「已满级」
        const upW = 72;
        const upBg = this.add
          .rectangle(b.x + b.w - 62 - 4 - upW, b.y + 50, upW, 16, upCost == null ? 0x1d2430 : 0x8a5a12, upCost == null ? 0.9 : 0.95)
          .setOrigin(0, 0)
          .setDepth(31)
          .setStrokeStyle(1, 0xffffff, 0.2);
        const upTx = this.add
          .text(b.x + b.w - 62 - 4 - upW / 2, b.y + 58, upCost == null ? '强化已满级' : `强化 +1 · ${fmtNum(upCost)}`, {
            fontFamily: FONT,
            fontSize: '8px',
            fontStyle: 'bold',
            color: upCost == null ? '#79879a' : '#ffe3a7'
          })
          .setOrigin(0.5)
          .setDepth(32);
        if (upCost != null) {
          upBg.setInteractive({ useHandCursor: true });
          upBg.on('pointerover', () => upBg.setFillStyle(0xa56c14, 1));
          upBg.on('pointerout', () => upBg.setFillStyle(0x8a5a12, 0.95));
          upBg.on('pointerup', () => {
            const r = inv.upgrade();
            if (r.ok) this.flashBagTip(`强化成功 +${r.lv}（花 ${fmtNum(r.cost)} 金）`);
            else if (r.reason === 'no-gold') this.flashBagTip(`金币不够：要 ${fmtNum(r.cost)}，现在 ${fmtNum(r.gold)}`);
            else if (r.reason === 'max') this.flashBagTip('已经满级了');
            else this.flashBagTip('强化失败，先穿上一件套装');
            if (RPG.saveNow) RPG.saveNow();
            this.refreshBag();
            this.refreshInventoryRow();
          });
        }
        this.bagDynamic.push(upBg, upTx);

        const unEq = this.add
          .rectangle(b.x + b.w - 62, b.y + 50, 46, 16, 0x2a3446, 0.95)
          .setOrigin(0, 0)
          .setDepth(31)
          .setStrokeStyle(1, 0xffffff, 0.2)
          .setInteractive({ useHandCursor: true });
        const unEqTx = this.add
          .text(b.x + b.w - 39, b.y + 58, '卸下', { fontFamily: FONT, fontSize: '8px', color: '#ffd166' })
          .setOrigin(0.5)
          .setDepth(32);
        unEq.on('pointerup', () => {
          const r = inv.unequip();
          if (r.ok) this.flashBagTip('已卸下套装，放回背包');
          else this.flashBagTip('背包满了，卸不下来（先丢一件）');
          if (RPG.saveNow) RPG.saveNow();
          this.refreshBag();
          this.refreshInventoryRow();
        });
        this.bagDynamic.push(unEq, unEqTx);
      }

      const cols = 4;
      const cellW = 90;
      const cellH = 38;
      const gapX = 6;
      const gapY = 5;
      const gx0 = b.x + 16;
      const gy0 = b.y + 74;
      const items = inv.list();
      const size = inv.size();
      const cdHp = RPG.Potion && RPG.Potion.cooldownLeft ? Math.ceil(RPG.Potion.cooldownLeft('hp') / 1000) : 0;
      const cdSp = RPG.Potion && RPG.Potion.cooldownLeft ? Math.ceil(RPG.Potion.cooldownLeft('sp') / 1000) : 0;
      const sel = typeof this.bagSel === 'number' ? this.bagSel : -1;
      const selItem = sel >= 0 ? items[sel] : null;

      for (let i = 0; i < size; i++) {
        const cx = gx0 + (i % cols) * (cellW + gapX);
        const cy = gy0 + Math.floor(i / cols) * (cellH + gapY);
        const item = items[i];
        const isSel = i === sel && !!item;
        const bg = this.add
          .rectangle(cx, cy, cellW, cellH, item ? 0x1a2230 : 0x11161f, 0.95)
          .setOrigin(0, 0)
          .setDepth(31)
          .setStrokeStyle(isSel ? 2 : 1, isSel ? 0xffd166 : 0xffffff, isSel ? 1 : item ? 0.24 : 0.1);
        this.bagDynamic.push(bg);
        if (!item) {
          this.bagDynamic.push(
            this.add
              .text(cx + cellW / 2, cy + cellH / 2, '空', { fontFamily: FONT, fontSize: '9px', color: '#4b5666' })
              .setOrigin(0.5)
              .setDepth(32)
          );
          continue;
        }
        const isSet = item.type === 'set';
        const tier = isSet ? inv.tier(item.setId) : null;
        const st = isSet ? inv.statsOf(item) : null;
        const stars = isSet ? inv.stars(item) : 0;
        // 星级单独一行放格子顶部正中，品级名居中在它下面，数值贴底（完整对比仍在悬浮提示里）
        const starStr = stars > 0 ? '★'.repeat(stars) : '';
        const label = isSet ? `${tier ? tier.name : ''}套装` : `${item.type === 'sp' ? '蓝瓶' : '红瓶'} ×${item.count}`;
        const col = isSet ? (tier ? tier.color : '#ffffff') : item.type === 'sp' ? '#7fb8ff' : '#ff8f7d';
        if (starStr) {
          this.bagDynamic.push(
            this.add
              .text(cx + cellW / 2, cy + 3, starStr, {
                fontFamily: FONT,
                fontSize: '8px',
                color: '#ffd166'
              })
              .setOrigin(0.5, 0)
              .setDepth(32)
          );
        }
        const txt = this.add
          .text(cx + cellW / 2, cy + (starStr ? 13 : 9), label, {
            fontFamily: FONT,
            fontSize: '8px',
            fontStyle: isSet ? 'bold' : 'normal',
            color: col,
            align: 'center',
            wordWrap: { width: cellW - 10, useAdvancedWrap: true }
          })
          .setOrigin(0.5, 0)
          .setDepth(32);
        const sub = isSet
          ? `攻+${st.atk} 血+${st.hp} 气+${st.sp}`
          : item.type === 'hp'
            ? cdHp > 0
              ? `冷却 ${cdHp}s`
              : '点击使用'
            : cdSp > 0
              ? `冷却 ${cdSp}s`
              : '点击使用';
        const subTxt = this.add
          .text(cx + cellW / 2, cy + cellH - 11, sub, {
            fontFamily: FONT,
            fontSize: '7px',
            color: isSet ? '#8b96a5' : cdHp > 0 || cdSp > 0 ? '#8b96a5' : '#7ef0a2'
          })
          .setOrigin(0.5, 0)
          .setDepth(32);
        bg.setInteractive({ useHandCursor: true });
        const idx = i;
        bg.on('pointerover', () => {
          bg.setFillStyle(0x25324a, 1);
          if (isSet) this.showSetTooltip(item, cx, cy, cellW, cellH);
        });
        bg.on('pointerout', () => {
          bg.setFillStyle(0x1a2230, 0.95);
          this.hideSetTooltip();
        });
        // 右键 = 丢弃这一格（腾格子，让新掉落能进来）
        bg.on('pointerdown', (pointer) => {
          if (!pointer.rightButtonDown()) return;
          const r = inv.discard(idx);
          if (r.ok) this.flashBagTip(`丢弃 ${r.name}`);
          if (this.bagSel === idx) this.bagSel = -1;
          if (RPG.saveNow) RPG.saveNow();
          this.refreshBag();
          this.refreshInventoryRow();
        });
        bg.on('pointerup', () => {
          if (isSet) {
            // 点套装 = 选中，底部出现【穿戴】【重铸】
            this.bagSel = idx;
            this.refreshBag();
            return;
          }
          this.bagSel = -1;
          if (RPG.Potion) RPG.Potion.usePotion(item.type);
          if (RPG.saveNow) RPG.saveNow();
          this.refreshBag();
          this.refreshInventoryRow();
        });
        this.bagDynamic.push(txt, subTxt);
      }

      // 底部操作条：选中套装才有【穿戴】【重铸】
      const barY = b.y + b.h - 60;
      if (selItem && selItem.type === 'set') {
        const wearBg = this.add
          .rectangle(b.x + 16, barY, 96, 22, 0x1f6b3a, 0.95)
          .setOrigin(0, 0)
          .setDepth(31)
          .setStrokeStyle(1, 0xffffff, 0.25)
          .setInteractive({ useHandCursor: true });
        const wearTx = this.add
          .text(b.x + 64, barY + 11, '穿戴', { fontFamily: FONT, fontSize: '9px', fontStyle: 'bold', color: '#d8ffe6' })
          .setOrigin(0.5)
          .setDepth(32);
        wearBg.on('pointerup', () => {
          const r = inv.equip(this.bagSel);
          if (r.ok) {
            this.bagSel = -1;
            const extra = [];
            if (r.purged && r.purged.length) extra.push(`清理掉 ${r.purged.length} 件更弱的套装`);
            if (r.evicted) extra.push(`背包满丢掉了 ${r.evicted.name}`);
            this.flashBagTip(`已穿戴 ${inv.setName(r.setId)}${extra.length ? `，${extra.join('，')}` : ''}`);
            if (RPG.saveNow) RPG.saveNow();
          } else {
            this.flashBagTip('这件穿不上（不是套装）');
          }
          this.refreshBag();
          this.refreshInventoryRow();
        });

        // 重铸入口：同时满足「⭐⭐⭐ 且 金 / 红品级」才显示，其余直接隐藏（不浪费金币）
        const canReforge = inv.canReforge(this.bagSel);
        const cost = Math.max(0, Math.floor((((RPG.CONFIG || {}).setReforgeCost || {})[selItem.setId]) || 80));
        const afford = (s.gold || 0) >= cost;
        const rfBg = this.add
          .rectangle(b.x + 120, barY, 96, 22, afford ? 0x8a5a12 : 0x2a3038, 0.95)
          .setOrigin(0, 0)
          .setDepth(31)
          .setStrokeStyle(1, 0xffffff, 0.25)
          .setVisible(canReforge)
          .setInteractive({ useHandCursor: true });
        const rfTx = this.add
          .text(b.x + 168, barY + 11, `重铸 ${cost}金`, {
            fontFamily: FONT,
            fontSize: '9px',
            fontStyle: 'bold',
            color: afford ? '#ffe3a7' : '#6b7280'
          })
          .setOrigin(0.5)
          .setDepth(32)
          .setVisible(canReforge);
        rfBg.on('pointerup', () => {
          const r = inv.reforge(this.bagSel);
          if (r.ok) {
            const oldName = inv.setName(r.oldId);
            this.flashBagTip(`重铸 -${r.cost}金：${oldName} → ${r.name}${r.up ? '（升级！）' : '（没升）'}`);
            console.log(`[bag] 重铸 ${oldName} → ${r.name}（-${r.cost} 金币）`);
            if (RPG.saveNow) RPG.saveNow();
          } else if (r.reason === 'no-gold') {
            this.flashBagTip(`金币不够重铸（需要 ${r.cost}）`);
          } else if (r.reason === 'locked') {
            this.flashBagTip('这件不能重铸：只有 ⭐⭐⭐ 金/红套装才行');
          }
          this.refreshBag();
          this.refreshInventoryRow();
        });
        const tipTx = this.add
          .text(b.x + 226, barY + 6, canReforge ? '重铸只换品级，\n基础数值不变' : '重铸入口：\n⭐⭐⭐ 金/红套装', {
            fontFamily: FONT,
            fontSize: '7px',
            color: '#8b96a5'
          })
          .setDepth(32);
        this.bagDynamic.push(wearBg, wearTx, rfBg, rfTx, tipTx);
        this._bagTipDefault = canReforge ? '选中套装可穿戴 / 重铸（可能升降级）' : '选中套装可穿戴 · 重铸仅限⭐⭐⭐金/红';
      } else {
        // 没选中套装时的底部条：左侧【设置】按钮（AI 开关 + API Key），右侧显示当前 AI 状态
        if (active === 'bag') {
          const setBg = this.add
            .rectangle(b.x + 16, barY, 88, 22, 0x2f3b4d, 0.95)
            .setOrigin(0, 0)
            .setDepth(31)
            .setStrokeStyle(1, 0xffffff, 0.2)
            .setInteractive({ useHandCursor: true });
          const setTx = this.add
            .text(b.x + 64, barY + 11, '设置', { fontFamily: FONT, fontSize: '9px', fontStyle: 'bold', color: '#cfe0ff' })
            .setOrigin(0.5)
            .setDepth(32);
          // 齿轮线性图标（简约线条，不填色），和折叠把手 / 日志按钮同一套语言
          const gear = this.add.graphics().setDepth(32);
          const gx = b.x + 30;
          const gy = barY + 11;
          gear.lineStyle(1.4, 0xcfe0ff, 0.9);
          gear.strokeCircle(gx, gy, 3.4);
          for (let i = 0; i < 6; i += 1) {
            const a = (Math.PI / 3) * i;
            gear.lineBetween(gx + Math.cos(a) * 4.2, gy + Math.sin(a) * 4.2, gx + Math.cos(a) * 6, gy + Math.sin(a) * 6);
          }
          setBg.on('pointerover', () => setBg.setFillStyle(0x3b4a60, 1));
          setBg.on('pointerout', () => setBg.setFillStyle(0x2f3b4d, 0.95));
          setBg.on('pointerup', () => this.openSettings());

          const aiOn = !!(RPG.AI && RPG.AI.isEnabled());
          const aiTx = this.add
            .text(
              b.x + 114,
              barY + 11,
              aiOn ? 'AI：开（自动战斗 / 自动重铸 ⭐⭐⭐ 金红）' : 'AI：关（本机角色手动操作）',
              { fontFamily: FONT, fontSize: '8px', color: aiOn ? '#7ef0a2' : '#8b96a5' }
            )
            .setOrigin(0, 0.5)
            .setDepth(32);
          this.bagDynamic.push(setBg, setTx, gear, aiTx);
        }
        this._bagTipDefault = '左键 使用 / 选中套装 · 右键 丢弃 · 一格最多 99 瓶';
      }
      this.bagTip.setText(this._bagTipDefault).setColor('#8b96a5');
    }


    // 自动重铸没有独立开关了：AI 开启即自动重铸（只动 ⭐⭐⭐ 金/红），这里只保留一个空实现兼容旧调用
    refreshAiReforge() {}

    refreshAiSwitch() {
      if (!this.spAiSwitchG) return;
      const px = this.sp.x;
      const py = this.sp.y;
      const locked = !this.hasApiKey();
      const on = !locked && !!(RPG.AI && RPG.AI.isEnabled());
      const bgX = px + 92;
      const bgY = py + 18;
      const bgW = 46;
      const bgH = 22;

      this.spAiSwitchG.clear();
      this.spAiSwitchG.fillStyle(locked ? 0x2a2f38 : on ? 0x1f4d33 : 0x2f3b4d, 1);
      this.spAiSwitchG.fillRoundedRect(bgX, bgY, bgW, bgH, 11);
      this.spAiSwitchG.lineStyle(1, 0xffffff, 0.22).strokeRoundedRect(bgX, bgY, bgW, bgH, 11);
      const knobX = bgX + (on ? bgW - 11 : 11);
      this.spAiSwitchG.fillStyle(locked ? 0x555b66 : on ? 0x7ef0a2 : 0x8b96a5, 1);
      this.spAiSwitchG.fillCircle(knobX, bgY + bgH / 2, 8);

      const label = locked ? '禁用（需填 API Key）' : on ? '开（自动战斗 / 自动重铸）' : '关（手动操作）';
      this.spAiStateText.setText(label);
      this.spAiStateText.setColor(locked ? '#6b7280' : on ? '#7ef0a2' : '#8b96a5');
      this.spAiStateText.setPosition(px + 146, py + 24);

      this.spAiSwitchG.setVisible(this.settingsOpen);
      this.spAiStateText.setVisible(this.settingsOpen);
    }

    // ---------- 组队面板（局域网 4 人，主机建房间 / 客户端扫码式扫描加入） ----------
    buildParty() {
      const W = this.W;
      const pw = 400;
      const ph = 244;
      this.party = { x: Math.round((W - pw) / 2), y: 52, w: pw, h: ph };
      this.partyOpen = false;
      this.partySel = '';
      this.partyHot = [];
      this.partyBox = this.add.container(0, 0).setDepth(39).setVisible(false);

      if (RPG.Party && RPG.Party.on) {
        RPG.Party.on('room', () => {
          this.refreshPartyHint();
          if (this.partyOpen) this.refreshPartyPanel();
        });
        RPG.Party.on('stage', (d) => {
          if (RPG.battle && RPG.battle.applyPartyStage) RPG.battle.applyPartyStage(d.stage, d.isBoss);
          this.refreshPartyPanel();
        });
        RPG.Party.on('wipe', () => {
          if (RPG.battle && RPG.battle.onPartyWipe) RPG.battle.onPartyWipe();
          this.refreshPartyPanel();
        });
        RPG.Party.on('kicked', (d) => {
          this.refreshPartyHint();
          this.floatTip(d.message || '你已被移出队伍', '#ff9e9e');
          this.refreshPartyPanel();
        });
        RPG.Party.on('disbanded', (d) => {
          this.refreshPartyHint();
          this.floatTip(d.message || '队伍已解散', '#ffd166');
          this.refreshPartyPanel();
        });
      }
      this.refreshPartyHint();
    }

    refreshPartyHint() {
      if (!this.hintLine1) return;
      const st = RPG.Party ? RPG.Party.getState() : null;
      if (!st || !st.role || st.role === 'none') {
        this.hintLine1.setText('队伍：未组队 · 点击组队');
        this.hintLine1.setColor('#93a0b3');
      } else {
        const n = st.players.length;
        const boss = st.boss ? ' · BOSS' : '';
        this.hintLine1.setText(`队伍 ${n}/${st.maxPlayers} · 第 ${st.stage} 关${boss}${st.role === 'host' ? ' · 你是主机' : ''}`);
        this.hintLine1.setColor('#7ef0a2');
      }
      if (this.layoutHint) this.layoutHint();
    }

    togglePartyPanel() {
      if (this.partyOpen) this.closePartyPanel();
      else this.openPartyPanel();
    }

    openPartyPanel() {
      if (this.bagOpen) this.closeBag();
      if (this.settingsOpen) this.closeSettings();
      if (this.challengeMode) this.closeChallengeDialog();
      this.partyOpen = true;
      this.partySel = '';
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(true);
      this.partyBox.setVisible(true);
      this.refreshPartyPanel();
    }

    closePartyPanel() {
      this.partyOpen = false;
      this.partyBox.setVisible(false);
      if (RPG.api && RPG.api.setInteractive) RPG.api.setInteractive(false);
      this.syncHotzone();
    }

    refreshPartyPanel() {
      if (!this.partyBox) return;
      this.partyBox.removeAll(true);
      this.partyHot = [];
      const FONT = this.FONT;
      const p = this.party;
      const st = RPG.Party ? RPG.Party.getState() : { role: 'none', players: [], maxPlayers: 4 };
      const inRoom = st.role === 'host' || st.role === 'client';
      const host = st.role === 'host';
      const push = (o) => {
        this.partyBox.add(o);
        return o;
      };
      const btn = (bx, by, bw, bh, label, color, cb) => {
        const r = push(
          this.add
            .rectangle(bx, by, bw, bh, color, 0.95)
            .setOrigin(0, 0)
            .setStrokeStyle(1, 0xffffff, 0.22)
            .setInteractive({ useHandCursor: true })
        );
        push(
          this.add
            .text(bx + bw / 2, by + bh / 2, label, {
              fontFamily: FONT,
              fontSize: '9px',
              fontStyle: 'bold',
              color: '#e8f0fb'
            })
            .setOrigin(0.5)
        );
        r.on('pointerover', () => r.setFillStyle(color, 1));
        r.on('pointerout', () => r.setFillStyle(color, 0.95));
        r.on('pointerdown', cb);
        this.partyHot.push({ x: bx, y: by, w: bw, h: bh });
        return r;
      };

      push(this.add.rectangle(p.x, p.y, p.w, p.h, 0x0a0e15, 0.97).setOrigin(0, 0).setStrokeStyle(1, 0xffffff, 0.3));
      push(
        this.add.text(p.x + 14, p.y + 8, '组队（同一局域网 · 上限 4 人）', {
          fontFamily: FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe3a7'
        })
      );
      const close = push(
        this.add
          .text(p.x + p.w - 14, p.y + 6, '✕', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#ff8080' })
          .setOrigin(1, 0)
          .setInteractive({ useHandCursor: true })
      );
      close.on('pointerdown', () => this.closePartyPanel());
      this.partyHot.push({ x: p.x + p.w - 30, y: p.y + 2, w: 28, h: 22 });

      if (!inRoom) {
        // ---- 未组队：创建 / 扫描 ----
        btn(p.x + 14, p.y + 38, 118, 26, '创建房间', 0x1f6b3a, () => {
          RPG.Party.createRoom().then(() => this.refreshPartyPanel());
        });
        btn(p.x + 142, p.y + 38, 118, 26, st.scanning ? '扫描中…' : '扫描局域网', 0x2b6cff, () => {
          if (st.scanning) return;
          RPG.Party.scan().then(() => this.refreshPartyPanel());
        });
        push(
          this.add.text(p.x + 268, p.y + 44, `本机 IP ${st.localIp || '—'}`, {
            fontFamily: FONT,
            fontSize: '8px',
            color: '#8b96a5'
          })
        );

        const rooms = st.rooms || [];
        if (!rooms.length) {
          push(
            this.add.text(p.x + 14, p.y + 86, st.scanning ? '正在搜索同一局域网内的房间…' : '点击「扫描局域网」查找附近的房间', {
              fontFamily: FONT,
              fontSize: '9px',
              color: '#8b96a5'
            })
          );
        } else {
          rooms.slice(0, 3).forEach((room, i) => {
            const ry = p.y + 80 + i * 44;
            const row = push(
              this.add
                .rectangle(p.x + 14, ry, p.w - 28, 38, 0x141b26, 0.95)
                .setOrigin(0, 0)
                .setStrokeStyle(1, 0xffffff, 0.14)
                .setInteractive({ useHandCursor: true })
            );
            push(
              this.add.text(p.x + 24, ry + 7, room.roomName || '未命名房间', {
                fontFamily: FONT,
                fontSize: '10px',
                fontStyle: 'bold',
                color: '#cfe0ff'
              })
            );
            push(
              this.add.text(p.x + 24, ry + 22, `主机 ${room.hostName || '—'} · ${room.count}/${room.max} 人 · 第 ${room.stage} 关`, {
                fontFamily: FONT,
                fontSize: '8px',
                color: '#8b96a5'
              })
            );
            const joinBtn = push(
              this.add
                .rectangle(p.x + p.w - 92, ry + 7, 66, 24, 0x8a5a12, 0.95)
                .setOrigin(0, 0)
                .setStrokeStyle(1, 0xffffff, 0.22)
                .setInteractive({ useHandCursor: true })
            );
            push(
              this.add
                .text(p.x + p.w - 59, ry + 19, '加入', { fontFamily: FONT, fontSize: '9px', fontStyle: 'bold', color: '#ffe3a7' })
                .setOrigin(0.5)
            );
            joinBtn.on('pointerdown', () => {
              RPG.Party.join(room).then((r) => {
                if (r && !r.ok) this.floatTip(r.error || '加入失败', '#ff9e9e');
                this.refreshPartyPanel();
              });
            });
            this.partyHot.push({ x: p.x + p.w - 92, y: ry + 7, w: 66, h: 24 });
          });
        }
        push(
          this.add.text(p.x + 14, p.y + p.h - 24, '提示：主机开始关卡后全队同步关卡与 BOSS 状态；金币 / 掉落 / 背包各自独立结算', {
            fontFamily: FONT,
            fontSize: '8px',
            color: '#8b96a5'
          })
        );
      } else {
        // ---- 已组队：房间信息 + 成员列表 ----
        push(
          this.add.text(p.x + 14, p.y + 34, `${st.roomName || '房间'} · ${st.players.length}/${st.maxPlayers} 人 · 第 ${st.stage} 关${st.boss ? ' · BOSS 战' : ''}`, {
            fontFamily: FONT,
            fontSize: '9px',
            color: '#cfe0ff'
          })
        );

        for (let i = 0; i < st.maxPlayers; i++) {
          const ry = p.y + 56 + i * 32;
          const member = st.players[i];
          const sel = member && member.id === this.partySel;
          const row = push(
            this.add
              .rectangle(p.x + 14, ry, p.w - 28, 28, member ? (sel ? 0x2b3b52 : 0x141b26) : 0x101620, 0.95)
              .setOrigin(0, 0)
              .setStrokeStyle(1, sel ? 0xffd166 : 0xffffff, sel ? 0.7 : 0.12)
          );
          if (member) {
            row.setInteractive({ useHandCursor: true });
            row.on('pointerdown', () => {
              this.partySel = member.id;
              this.refreshPartyPanel();
            });
            push(
              this.add.text(p.x + 24, ry + 6, `${member.isHost ? '👑' : '·'} ${member.name || '勇者'}`, {
                fontFamily: FONT,
                fontSize: '9px',
                fontStyle: 'bold',
                color: member.isSelf ? '#7ef0a2' : '#dbe6f5'
              })
            );
            const hpPct = member.maxHp > 0 ? Math.round((member.hp / member.maxHp) * 100) : 0;
            push(
              this.add.text(p.x + 24, ry + 17, `${member.character || '—'} · 战力 ${fmtNum(member.power || 0)} · HP ${hpPct}%`, {
                fontFamily: FONT,
                fontSize: '7px',
                color: '#8b96a5'
              })
            );
            push(
              this.add
                .text(p.x + p.w - 26, ry + 10, member.down ? '倒下' : '在线', {
                  fontFamily: FONT,
                  fontSize: '9px',
                  fontStyle: 'bold',
                  color: member.down ? '#ff8f7f' : '#7ef0a2'
                })
                .setOrigin(1, 0)
            );
          } else {
            push(
              this.add.text(p.x + 24, ry + 10, '空位 · 等待队友加入', {
                fontFamily: FONT,
                fontSize: '8px',
                color: '#4f5a6a'
              })
            );
          }
        }

        const by = p.y + p.h - 36;
        if (host) {
          btn(p.x + 14, by, 110, 26, '开始关卡', 0x1f6b3a, () => this.hostStartStage());
          btn(p.x + 132, by, 100, 26, '踢出选中', 0x7a4a12, () => {
            const target = st.players.find((m) => m.id === this.partySel);
            if (!target || target.isSelf) {
              this.floatTip('先点一个队友，再点「踢出选中」', '#ffd166');
              return;
            }
            RPG.Party.kick(target.id).then(() => this.refreshPartyPanel());
          });
          btn(p.x + 240, by, 100, 26, '解散队伍', 0x8f2a2a, () => {
            RPG.Party.disband().then(() => this.refreshPartyPanel());
          });
        } else {
          btn(p.x + 14, by, 100, 26, '离开队伍', 0x8f2a2a, () => {
            RPG.Party.leave().then(() => this.refreshPartyPanel());
          });
          push(
            this.add.text(p.x + 126, by + 9, '关卡由主机控制，等待主机开始关卡', {
              fontFamily: FONT,
              fontSize: '8px',
              color: '#8b96a5'
            })
          );
        }
        push(
          this.add.text(p.x + 14, p.y + p.h - 6, '每个角色独立结算金币 / 掉落 / 背包；全员阵亡本次挑战失败，全队退回', {
            fontFamily: FONT,
            fontSize: '7px',
            color: '#6b7280'
          })
        );
      }
      this.syncHotzone();
    }

    hostStartStage() {
      const battle = RPG.battle;
      if (!battle) return;
      const info = RPG.Stage.info(RPG.state);
      let stage = info.stage;
      let isBoss = info.isBoss;
      if (info.cleared && !info.isBoss) {
        const r = battle.challengeNextStage();
        if (!r || !r.ok) {
          this.floatTip('本关还没打通，先把小怪清够', '#ff9e9e');
          return;
        }
        stage = RPG.state.currentStage;
        isBoss = RPG.Stage.info(RPG.state).isBoss;
      }
      RPG.Party.startStage({ stage, isBoss }).then(() => {
        this.floatTip(`已通知全队：第 ${stage} 关${isBoss ? ' · BOSS' : ''}`, '#7ef0a2');
        this.refreshPartyPanel();
      });
    }

    // ---------- 关卡文字 / 挑战按钮 / 弹窗 ----------
    // ---------- BOSS 词条彩色标签 ----------
    // 狂暴 / 破甲 = 红橙（进攻型），回血 / 减疗 / 召小怪 = 蓝紫（消耗型）
    affixTint(name) {
      return name === '狂暴' || name === '破甲'
        ? { fill: 0xff7a4a, line: 0xffb08a, text: '#ffd9c8' }
        : { fill: 0x7f6bff, line: 0xb9adff, text: '#dcd5ff' };
    }

    ensureAffixChips() {
      if (this.affixChips) return;
      this.affixChips = [];
      for (let i = 0; i < 2; i += 1) {
        const g = this.add.graphics().setDepth(1);
        const t = this.add
          .text(0, 0, '', { fontFamily: this.FONT, fontSize: '7px', fontStyle: 'bold', color: '#ffffff' })
          .setDepth(2);
        this.affixChips.push({ g, t });
      }
    }

    /** 并排画词条标签，返回占用宽度；传空数组则全部隐藏 */
    drawAffixChips(list, x, y) {
      if (!this.affixChips) return 0;
      if (this.collapsed) list = [];
      let cx = x;
      this.affixChips.forEach((chip, i) => {
        const name = list[i];
        if (!name) {
          chip.g.setVisible(false).clear();
          chip.t.setVisible(false);
          return;
        }
        const c = this.affixTint(name);
        chip.t.setText(name).setColor(c.text).setVisible(true);
        const w = Math.max(22, Math.round(chip.t.width) + 8);
        const h = 11;
        chip.g.setVisible(true).clear();
        chip.g.fillStyle(c.fill, 0.26).fillRoundedRect(cx, y, w, h, 3);
        chip.g.lineStyle(1, c.line, 0.55).strokeRoundedRect(cx, y, w, h, 3);
        chip.t.setPosition(cx + 4, y + 2);
        cx += w + 3;
      });
      return Math.max(0, cx - x - 3);
    }

    refreshStageUI() {
      const s = RPG.state;
      if (!s || !RPG.Stage) return;
      const info = RPG.Stage.info(s);

      // 关卡块拆成两行，避免长文案换行把下面的推荐战力挤乱
      const text = info.isBoss
        ? `第 ${info.stage} 关 · BOSS`
        : `第 ${info.stage} 关 · ${fmtNum(info.killProgress)}/${fmtNum(info.killRequired)}`;
      if (this.stageText.text !== text) this.stageText.setText(text);

      const affixLabel = info.affix && info.affix !== '无' ? `${info.affix} · ` : '';
      // BOSS 词条（0/1/2 条）单独标出来，和关卡词缀不是一回事
      const bossAffixes = Array.isArray(info.bossAffixes) ? info.bossAffixes : [];
      const p = this.panel;

      // 词条用彩色标签并排展示：狂暴 / 破甲 = 红橙，回血 / 减疗 / 召小怪 = 蓝紫
      this.ensureAffixChips();
      const chipY = p.y + p.h - 113;
      const chipW = info.isBoss ? this.drawAffixChips(bossAffixes, p.x + PANEL_PAD, chipY) : this.drawAffixChips([], 0, 0);

      const wave = info.isBoss ? RPG.Stage.waveInfo(s) : null;
      const powerLine = info.isBoss
        ? `${wave ? (wave.cleared ? `波 ${wave.count}/${wave.count} 已清 · ` : `清波 ${wave.wave}/${wave.count} · `) : ''}推荐 ${fmtNum(info.bossRecommendPower)}`
        : `${affixLabel}推荐战力 ${fmtNum(info.recommendPower)}`;
      if (this.stagePowerText.text !== powerLine) this.stagePowerText.setText(powerLine);
      this.stagePowerText.setFontSize(info.isBoss ? 7.5 : 8);
      this.stagePowerText.setColor(info.isBoss ? '#93a3b8' : '#7d8ea3');
      const px = info.isBoss ? Math.max(p.x + PANEL_PAD + chipW + 4, p.x + p.w - PANEL_PAD - this.stagePowerText.width) : p.x + PANEL_PAD;
      this.stagePowerText.setPosition(Math.round(px), p.y + p.h - 112);

      const dialogOpen = !!this.challengeMode;
      const fighting = !!(RPG.battle && RPG.battle.bossFight);
      // 组队时客户端不能自己开下一关：关卡由主机统一控制
      const isPartyClient = !!(RPG.Party && RPG.Party.isClient && RPG.Party.isClient());
      const canChallenge =
        info.cleared && !dialogOpen && !fighting && !this.settingsOpen && !this.collapsed && !isPartyClient;

      const label = info.isBoss ? '挑战 BOSS' : '挑战下一关';
      if (this.btnText.text !== label) this.btnText.setText(label);
      const color = info.isBoss ? 0x8f2a2a : 0x8a5a12;
      if (this._btnColor !== color) {
        this._btnColor = color;
        this.btnBg.setFillStyle(color, 0.95);
      }
      this.btnText.setColor(info.isBoss ? '#ffd7d7' : '#ffe3a7');
      this.btnBg.setVisible(canChallenge);
      this.btnText.setVisible(canChallenge);

      if (dialogOpen) {
        const mode = this.challengeMode;
        const targetPower = mode === 'boss' ? info.bossRecommendPower : info.recommendPower;
        const enough = info.heroPower >= targetPower;
        this.dlgTitle.setText(mode === 'boss' ? `挑战第 ${info.stage} 关 BOSS` : `进入第 ${info.stage + 1} 关`);
        // BOSS 关：把词条和它带来的倍率写进正文，让玩家开打前就看到（主动分行，避免长句被折行压住下方提示）
        const bm = info.bossAffixMultipliers || { power: 1, reward: 1 };
        const affixLine =
          mode === 'boss' && bossAffixes.length
            ? `词条 ${bossAffixes.join('+')}\n战力×${bm.power} · 奖励×${bm.reward}\n`
            : '';
        this.dlgBody.setText(`${affixLine}我方 ${fmtNum(info.heroPower)} · 推荐 ${fmtNum(targetPower)}`);
        this.dlgHint.setText(enough ? '战力高于推荐，可以放心开打' : '战力低于推荐，可以强行挑战');
        this.dlgHint.setColor(enough ? '#8ef0a2' : '#ffb3a7');
        this.dlgOkText.setText(enough ? (mode === 'boss' ? '开打 BOSS' : '进入下一关') : '强行挑战');
        this.dlgOkText.setColor(enough ? '#c9ffd8' : '#ffd7d7');
      }

      this.syncHotzone();
    }

    pulseStageBar() {
      const targets = [this.stageText, this.btnBg, this.btnText].filter(Boolean);
      targets.forEach((t) => {
        this.tweens.killTweensOf(t);
        this.tweens.add({
          targets: t,
          scaleX: 1.06,
          scaleY: 1.06,
          duration: 130,
          yoyo: true,
          ease: 'Quad.easeOut'
        });
      });
      if (this.stageText) {
        const old = this.stageText.style.color;
        this.stageText.setColor('#ffe9b0');
        this.time.delayedCall(900, () => this.stageText.setColor(old || '#cfe0ff'));
      }
    }

    // 上报可点击热区：折叠把手 + 挑战按钮 + 弹窗按钮
    syncHotzone() {
      const api = RPG.api;
      if (!api || !api.setHotzone) return;
      const canvas = this.sys.game && this.sys.game.canvas;
      if (!canvas) return;
      const rects = [];
      // 设置面板打开时整块都可点
      if (this.settingsOpen && this.sp) {
        rects.push({ x: this.sp.x, y: this.sp.y, w: this.sp.w, h: this.sp.h });
      }
      // 更新面板打开时整块可点；红点本身也要能点
      if (this.updOpen && this.up) {
        rects.push({ x: this.up.x, y: this.up.y, w: this.up.w, h: this.up.h });
      }
      if (this.updBadge && this.updBadge.visible) {
        rects.push({
          x: Math.round(this.updBadge.x - 7),
          y: Math.round(this.updBadge.y - 7),
          w: 14,
          h: 14
        });
      }
      // 背包打开时整块都可点（格子 / 卸下 / 商店 / 设置按钮）
      if (this.bagOpen && this.bag) {
        rects.push({ x: this.bag.x, y: this.bag.y, w: this.bag.w, h: this.bag.h });
      }
      // 组队面板打开时，面板里的按钮全部可点
      if (this.partyOpen && this.partyHot && this.partyHot.length) {
        this.partyHot.forEach((r) => rects.push({ x: r.x, y: r.y, w: r.w, h: r.h }));
      }
      if (this.toggleBg) {
        rects.push({
          x: Math.round(this.toggleBg.x),
          y: Math.round(this.toggleBg.y),
          w: this.toggleBg.width,
          h: this.toggleBg.height
        });
      }
      // AI 日志按钮 + 展开时的日志面板（滚轮要用）
      if (this.aiLogBtn && this.aiLogBtn.visible) {
        rects.push({
          x: Math.round(this.aiLogBtn.x),
          y: Math.round(this.aiLogBtn.y),
          w: this.aiLogBtn.width,
          h: this.aiLogBtn.height
        });
      }
      if (this.aiLogOpen && this.aiLogCfg) {
        const lr = this.aiLogCfg;
        rects.push({ x: Math.round(lr.homeX), y: Math.round(lr.homeY), w: lr.LW, h: lr.LH });
      }
      if (this.challengeMode) {
        [this.dlgOkBg, this.dlgCancelBg].forEach((b) => {
          if (b) rects.push({ x: Math.round(b.x), y: Math.round(b.y), w: b.width, h: b.height });
        });
      } else if (this.btnBg && this.btnBg.visible) {
        rects.push({ x: Math.round(this.btnBg.x), y: Math.round(this.btnBg.y), w: this.btnBg.width, h: this.btnBg.height });
      }
      // 侧栏底部【背包】按钮
      if (!this.collapsed && !this.bagOpen && this.bagBtnBg && this.bagBtnBg.visible) {
        rects.push({
          x: Math.round(this.bagBtnBg.x),
          y: Math.round(this.bagBtnBg.y),
          w: this.bagBtnBg.width,
          h: this.bagBtnBg.height
        });
      }
      // 面板底部的两行提示也能点（第一行开组队，第二行切 AI）
      if (!this.collapsed && this.hintLine1 && this.hintLine1.visible) {
        rects.push({
          x: Math.round(this.hintLine1.x) - 2,
          y: Math.round(this.hintLine1.y) - 1,
          w: Math.max(96, Math.round(this.hintLine1.width) + 6),
          h: Math.round(this.hintLine1.height) + 2
        });
      }
      if (!this.collapsed && this.hintLine2 && this.hintLine2.visible) {
        rects.push({
          x: Math.round(this.hintLine2.x) - 2,
          y: Math.round(this.hintLine2.y) - 1,
          w: Math.round(this.hintLine2.width) + 4,
          h: Math.round(this.hintLine2.height) + 2
        });
      }
      const r = canvas.getBoundingClientRect();
      const key = `${rects.map((v) => `${v.x},${v.y},${v.w},${v.h}`).join('|')}#${Math.round(r.left)},${Math.round(r.top)}`;
      if (key === this._hotzoneKey) return;
      this._hotzoneKey = key;
      api.setHotzone(
        rects.length
          ? { rects, canvas: { left: Math.round(r.left), top: Math.round(r.top) } }
          : null
      );
    }

    openChallengeDialog(mode) {
      const s = RPG.state;
      if (!s || !RPG.Stage) return;
      const info = RPG.Stage.info(s);
      if (!info.cleared) {
        this.floatTip('本关小怪还没打完，先挂机刷够进度', '#ff9e9e');
        return;
      }
      if (mode === 'boss' && !info.isBoss) return;
      if (mode === 'next' && info.isBoss) return;
      if (RPG.battle && RPG.battle.bossFight) {
        this.floatTip('BOSS 战进行中，打完再挑战', '#ff9e9e');
        return;
      }
      this.challengeMode = mode;
      this.dlgOpenedAt = this.time.now;
      const targetPower = mode === 'boss' ? info.bossRecommendPower : info.recommendPower;
      const enough = info.heroPower >= targetPower;
      this.dlgTitle.setText(mode === 'boss' ? `挑战第 ${info.stage} 关 BOSS` : `进入第 ${info.stage + 1} 关`);
      const bm2 = info.bossAffixMultipliers || { power: 1, reward: 1 };
      const affixes = Array.isArray(info.bossAffixes) ? info.bossAffixes : [];
      const affixLine2 =
        mode === 'boss' && affixes.length
          ? `词条 ${affixes.join('+')}\n战力×${bm2.power} · 奖励×${bm2.reward}\n`
          : '';
      this.dlgBody.setText(`${affixLine2}我方 ${fmtNum(info.heroPower)} · 推荐 ${fmtNum(targetPower)}`);
      this.dlgHint.setText(enough ? '战力高于推荐，可以放心开打' : '战力低于推荐，可以强行挑战');
      this.dlgHint.setColor(enough ? '#8ef0a2' : '#ffb3a7');
      this.dlgOkText.setText(enough ? (mode === 'boss' ? '开打 BOSS' : '进入下一关') : '强行挑战');
      this.dlgOkText.setColor(enough ? '#c9ffd8' : '#ffd7d7');
      this.dlgItems.forEach((o) => o && o.setVisible(true));
      console.log(`[stage] 打开挑战弹窗：${mode}，我方战力 ${info.heroPower} / 推荐 ${targetPower}（${enough ? '战力充足' : '战力不足'}）`);
    }

    closeChallengeDialog() {
      this.challengeMode = null;
      this._lastDialogCloseAt = Date.now();
      this.dlgItems.forEach((o) => o && o.setVisible(false));
    }

    confirmChallenge() {
      const mode = this.challengeMode;
      const battle = RPG.battle;
      this.closeChallengeDialog();
      if (!mode) return;
      if (!battle) {
        this.floatTip('战斗场景还没准备好', '#ff9e9e');
        return;
      }
      const r = mode === 'boss' ? battle.startBossFight() : battle.challengeNextStage();
      console.log(`[stage] 确认挑战（${mode}）：`, r);
      if (r && r.ok === false) {
        const map = {
          'not-cleared': '本关小怪还没打完',
          'boss-stage': '这是 BOSS 关，请点「挑战 BOSS」',
          'not-boss-stage': '当前不是 BOSS 关',
          'boss-fighting': 'BOSS 战进行中',
          'hero-dead': '勇者倒下了，等复活再挑战'
        };
        this.floatTip(map[r.reason] || '暂时无法挑战', '#ff9e9e');
      }
    }

    floatTip(text, color) {
      // 提示飘在战斗区底部，避开右侧侧栏
      const limitW = this.panel.x - 24;
      const t = this.add
        .text(Math.round(limitW / 2), this.H - 44, text, {
          fontFamily: this.FONT,
          fontSize: '10px',
          color: color || '#ffe9b8',
          stroke: '#000000',
          strokeThickness: 3,
          align: 'center',
          wordWrap: { width: limitW, useAdvancedWrap: true }
        })
        .setOrigin(0.5, 0)
        .setDepth(5)
        .setAlpha(0);

      this.tweens.add({ targets: t, alpha: 1, duration: 400 });
      this.tweens.add({
        targets: t,
        alpha: 0,
        delay: 4200,
        duration: 800,
        onComplete: () => t.destroy()
      });
    }

    update() {
      const s = window.RPG && window.RPG.state;
      if (!s) return;

      const maxHp = RPG.Stats.maxHpFor(s.level);
      const hp = Math.max(0, Math.min(maxHp, s.hp));
      const maxSp = RPG.Stats.maxSpFor(s.level);
      const sp = Math.max(0, Math.min(maxSp, Number(s.sp) || 0));

      const p = this.panel;
      const barX = p.x + PANEL_PAD;
      const barW = p.w - PANEL_PAD * 2;
      const yHp = p.y + p.h - 164;
      const ySp = p.y + p.h - 150;

      // 等级上限 = 当前关卡 + 3：到顶时标一个「满」，提示推关才解锁下一级
      const capLv = RPG.Stats.levelCap(s);
      this.levelText.setText(s.level >= capLv ? `Lv.${s.level} 满` : `Lv.${s.level}`);
      this.nameText.setText(s.playerName || '无名侠客');
      this.killText.setText(`击杀 ${fmtNum(s.kills)}`);
      this.powerText.setText(`战力 ${fmtNum(RPG.Stats.powerFor(s.level))}`);
      this.goldText.setText(`金币 ${fmtNum(s.gold)}`);
      this.refreshEquipBadge();
      this.refreshInventoryRow();
      this.hpValText.setText(`${Math.round(hp)}/${maxHp}`);
      this.spValText.setText(`${Math.round(sp)}/${maxSp}`);

      this.syncAiText();

      const now = Date.now();
      if ((this._hoverSyncAt || 0) + 1000 <= now && RPG.api && RPG.api.getCursor && this.applyCursorPayload) {
        this._hoverSyncAt = now;
        RPG.api.getCursor().then((p) => this.applyCursorPayload(p)).catch(() => {});
      }

      this.g.clear();
      if (!this.collapsed) {
        // 只有上面两个角是圆角，底部做直角并一直画到屏幕底部，和状态栏衔接
        const PR = { tl: 12, tr: 12, bl: 0, br: 0 };
        const bgH = p.hDraw || p.h;
        // 深色半透明磨砂底：0x0a0e15 / 0.62 + 细浅灰描边，压住战斗画面但不抢视觉
        this.g.fillStyle(0x0a0e15, 0.62).fillRoundedRect(p.x, p.y, p.w, bgH, PR);
        this.g.lineStyle(1, 0xffffff, 0.12).strokeRoundedRect(p.x, p.y, p.w, bgH, PR);
        // 顶沿一道更亮的高光，做出"磨砂玻璃边缘"的层次
        this.g.lineStyle(1, 0xffffff, 0.16).lineBetween(p.x + 10, p.y + 1, p.x + p.w - 10, p.y + 1);
        // 分隔线：基础信息 / 关卡信息
        this.g.lineStyle(1, 0xffffff, 0.08).lineBetween(p.x + PANEL_PAD, p.y + p.h - 130, p.x + p.w - PANEL_PAD, p.y + p.h - 130);

        // HP 条（红）
        this.g.fillStyle(0x000000, 0.45).fillRoundedRect(barX, yHp, barW, 8, 4);
        this.g.fillStyle(0xef4444, 1).fillRoundedRect(barX, yHp, Math.max(0, barW * (hp / maxHp)), 8, 4);

        // SP 条（蓝，技能资源）
        this.g.fillStyle(0x000000, 0.45).fillRoundedRect(barX, ySp, barW, 8, 4);
        this.g.fillStyle(0x3b82f6, 1).fillRoundedRect(barX, ySp, Math.max(0, barW * (sp / maxSp)), 8, 4);
      }

      this.refreshStageUI();
    }
  }

  RPG.HudScene = HudScene;
})();






























