/* 美术资源占位层
 * 只负责「素材位 → 纹理键」的映射、加载、以及素材缺席时的纯色占位。
 * 不参与任何战斗 / 存档 / AI / 词条判断，战斗与 HUD 只认纹理键，换了 PNG 不用改逻辑。
 *
 * 目录约定（相对 index.html）：
 *   assets/portrait_<slug>.png  128×128  角色立绘（HUD 角色区）
 *   assets/battle_<slug>.png     64×64   战斗玩家精灵
 *   assets/monster.png           64×64   通用小怪精灵
 *   assets/boss.png             128×128  BOSS 精灵
 * slug：iron / wind / medic / dragon（铁甲 / 疾风 / 岐医 / 隐龙）
 */
(function () {
  const RPG = (window.RPG = window.RPG || {});

  const DIR = 'assets/';
  const SLUG = {
    铁甲: 'iron',
    疾风: 'wind',
    岐医: 'medic',
    隐龙: 'dragon'
  };

  // 每个素材位：纹理键 = 键名，文件、尺寸、占位色
  const SLOTS = {
    // HUD 头像只显示"头 + 肩"的特写，脸在 32px 里才看得清；全身版留在 assets/portrait_src/
    portrait_iron: { file: 'portrait_face_iron.png', w: 128, h: 128, color: 0x8ea3c0, kind: 'portrait' },
    portrait_wind: { file: 'portrait_face_wind.png', w: 128, h: 128, color: 0x7fb9b0, kind: 'portrait' },
    portrait_medic: { file: 'portrait_face_medic.png', w: 128, h: 128, color: 0xa9c9a0, kind: 'portrait' },
    portrait_dragon: { file: 'portrait_face_dragon.png', w: 128, h: 128, color: 0xc9a24a, kind: 'portrait' },
    battle_iron: { file: 'battle_iron.png', w: 64, h: 64, color: 0x8ea3c0, kind: 'battle' },
    battle_wind: { file: 'battle_wind.png', w: 64, h: 64, color: 0x7fb9b0, kind: 'battle' },
    battle_medic: { file: 'battle_medic.png', w: 64, h: 64, color: 0xa9c9a0, kind: 'battle' },
    battle_dragon: { file: 'battle_dragon.png', w: 64, h: 64, color: 0xc9a24a, kind: 'battle' },
    monster: { file: 'monster.png', w: 64, h: 64, color: 0x5aa06f, kind: 'monster' },
    boss: { file: 'boss.png', w: 128, h: 128, color: 0x9a5a6a, kind: 'boss' },
    // 四职业出手特效（黑底 → 游戏里走 ADD 加色叠加，黑底自动被吃掉，不用抠图）
    fx_iron: { file: 'fx_iron.png', w: 256, h: 256, color: 0x4fbf9a, kind: 'fx' },
    fx_wind: { file: 'fx_wind.png', w: 256, h: 128, color: 0x8fe0ff, kind: 'fx' },
    fx_medic: { file: 'fx_medic.png', w: 256, h: 256, color: 0x9ce0b4, kind: 'fx' },
    fx_dragon: { file: 'fx_dragon.png', w: 256, h: 256, color: 0xffcf7a, kind: 'fx' },
    // 隐龙【敛财】新表现：盘龙贴背 + 气态金龙腾空 + 单独一张符箓（里圈反向飘）
    fx_dragon_spiral: { file: 'fx_dragon_spiral.png', w: 1024, h: 1024, color: 0xffcf7a, kind: 'fx' },
    fx_charm: { file: 'fx_charm.png', w: 1024, h: 1024, color: 0xffe0a0, kind: 'fx' },
    // 铁甲【铁壁】的护体气盾（半球能量罩，半透明，套在勇者身上呼吸）
    fx_shield: { file: 'fx_shield.png', w: 1024, h: 1024, color: 0x8fe6c8, kind: 'fx' }
  };

  // 已确认存在的素材（启动时由主进程扫目录得到，只装这几个）
  let ready = {};

  function slugOf(charId) {
    if (SLUG[charId]) return SLUG[charId];
    // 没登记过的角色统一落到铁甲的美术位上，不会因为新角色没图就崩
    return SLUG[RPG.Characters ? RPG.Characters.currentId() : '铁甲'] || 'iron';
  }

  function portraitKey(charId) {
    return `portrait_${slugOf(charId)}`;
  }
  function battleKey(charId) {
    return `battle_${slugOf(charId)}`;
  }

  /** 这个素材位是不是真的加载到了 PNG（不是占位） */
  function isArt(key) {
    return !!ready[key];
  }

  /** 启动时问主进程哪些文件真的在（避免 404 报错刷日志）；失败就当全缺，走占位 */
  async function probe() {
    const list = Object.keys(SLOTS).map((k) => ({ key: k, file: SLOTS[k].file }));
    ready = {};
    try {
      const api = RPG.api;
      const res = api && api.assetScan ? await Promise.resolve(api.assetScan(list)) : null;
      if (res && typeof res === 'object') {
        Object.keys(res).forEach((k) => {
          if (res[k] && SLOTS[k]) ready[k] = true;
        });
      }
    } catch (e) {
      ready = {};
    }
    RPG.assetsReady = ready;
    return ready;
  }

  /** 真正有文件的才进预加载队列；没有的后面用占位纹理补上 */
  function preload(scene) {
    Object.keys(SLOTS).forEach((key) => {
      if (!ready[key]) return;
      if (scene.textures.exists(key)) return;
      scene.load.image(key, DIR + SLOTS[key].file);
    });
  }

  // ---------- 占位图形：纯色，够辨认，不报错 ----------
  function placeholder(scene, key) {
    const s = SLOTS[key];
    if (!s || scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    const w = s.w;
    const h = s.h;
    if (s.kind === 'portrait') {
      // 立绘位：一块深色圆角底 + 人形剪影，占位也能看出"这是角色"
      const pad = Math.round(w * 0.06);
      g.fillStyle(0x0d1219, 0.55).fillRoundedRect(pad, pad, w - pad * 2, h - pad * 2, Math.round(w * 0.14));
      g.fillStyle(s.color, 0.85).fillCircle(w / 2, h * 0.38, w * 0.16);
      g.fillStyle(s.color, 0.85).fillRoundedRect(w * 0.27, h * 0.52, w * 0.46, h * 0.32, w * 0.13);
    } else if (s.kind === 'battle') {
      // 战斗玩家位：只画剪影，不铺底色，免得住挡画面
      g.fillStyle(s.color, 0.9).fillCircle(w / 2, h * 0.3, w * 0.17);
      g.fillStyle(s.color, 0.9).fillRoundedRect(w * 0.26, h * 0.44, w * 0.48, h * 0.44, w * 0.14);
    } else if (s.kind === 'monster') {
      g.fillStyle(s.color, 0.95).fillEllipse(w / 2, h * 0.62, w * 0.72, h * 0.5);
      g.fillStyle(s.color, 0.95).fillEllipse(w / 2, h * 0.4, w * 0.5, h * 0.36);
      g.fillStyle(0x101820, 0.75).fillCircle(w * 0.42, h * 0.42, w * 0.045);
      g.fillStyle(0x101820, 0.75).fillCircle(w * 0.58, h * 0.42, w * 0.045);
    } else if (s.kind === 'fx') {
      // 出手特效位：缺席时画一团加色光弧，看得出"有特效"，不挡画面
      g.fillStyle(s.color, 0.9).fillEllipse(w / 2, h / 2, w * 0.62, h * 0.34);
      g.fillStyle(0xffffff, 0.55).fillEllipse(w / 2, h / 2, w * 0.42, h * 0.16);
    } else {
      // boss：更宽的体型 + 两只角
      g.fillStyle(s.color, 0.95).fillEllipse(w / 2, h * 0.66, w * 0.78, h * 0.52);
      g.fillStyle(s.color, 0.95).fillEllipse(w / 2, h * 0.42, w * 0.52, h * 0.34);
      g.fillStyle(s.color, 0.95).fillTriangle(w * 0.3, h * 0.3, w * 0.36, h * 0.14, w * 0.44, h * 0.3);
      g.fillStyle(s.color, 0.95).fillTriangle(w * 0.56, h * 0.3, w * 0.64, h * 0.14, w * 0.7, h * 0.3);
      g.fillStyle(0x101820, 0.8).fillCircle(w * 0.42, h * 0.42, w * 0.035);
      g.fillStyle(0x101820, 0.8).fillCircle(w * 0.58, h * 0.42, w * 0.035);
    }
    g.generateTexture(key, w, h);
    g.destroy();
  }

  /** 把所有缺席素材补成占位纹理（幂等，可重复调用）*/
  function ensure(scene) {
    Object.keys(SLOTS).forEach((key) => placeholder(scene, key));
    // 画布开着 pixelArt，128/64 的立绘缩小显示会糊边；这几个素材位单独走线性采样
    Object.keys(SLOTS).forEach((key) => {
      if (!scene.textures.exists(key)) return;
      try {
        scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      } catch (e) {
        /* ignore */
      }
    });
    // 隐龙专用微光用的柔光贴图（只有隐龙通道会用到）
    if (!scene.textures.exists('fx_glow')) {
      const size = 128;
      const cvs = scene.textures.createCanvas('fx_glow', size, size);
      const ctx = cvs.getContext();
      const grd = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
      grd.addColorStop(0, 'rgba(255,214,120,0.85)');
      grd.addColorStop(0.45, 'rgba(255,196,90,0.32)');
      grd.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, size, size);
      cvs.refresh();
    }
  }

  /** 按"目标显示高度"换算缩放：换图后视觉大小不变，不影响任何逻辑坐标 */
  function scaleFor(scene, key, targetH) {
    const tex = scene.textures.get(key);
    const h = (tex && tex.getSourceImage && tex.getSourceImage().height) || 0;
    if (!h) return 1;
    return targetH / h;
  }

  /**
   * 隐龙专用特效通道：只有 passive === 'dragon' 的角色会挂这个光晕。
   * 其他角色调用返回 null，战斗逻辑完全不用判断。
   */
  function attachAura(scene, sprite, charId) {
    const def = RPG.Characters ? RPG.Characters.def(charId) : null;
    if (!def || def.passive !== 'dragon' || !sprite) return null;
    const glow = scene.add
      .image(sprite.x, sprite.y - 34, 'fx_glow')
      .setDepth((sprite.depth || 3) - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.5)
      .setScale(0.62);
    scene.tweens.add({
      targets: glow,
      alpha: 0.28,
      scale: 0.72,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    return glow;
  }

  RPG.Assets = {
    SLOTS,
    DIR,
    slugOf,
    portraitKey,
    battleKey,
    isArt,
    monsterKey: () => 'monster',
    bossKey: () => 'boss',
    probe,
    preload,
    ensure,
    scaleFor,
    attachAura
  };
})();
