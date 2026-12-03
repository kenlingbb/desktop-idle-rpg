/* 用 Graphics 直接绘制像素图形并生成纹理，整个 Demo 不依赖外部图片资源 */
(function () {
  const RPG = (window.RPG = window.RPG || {});

  function painter(scene) {
    return scene.make.graphics({ x: 0, y: 0, add: false });
  }

  function hero(scene) {
    const g = painter(scene);
    // 披风
    g.fillStyle(0x7c2b34, 1).fillRect(10, 13, 15, 12);
    g.fillStyle(0x9a3846, 1).fillRect(11, 13, 13, 7);
    // 腿
    g.fillStyle(0x3b424c, 1).fillRect(14, 21, 4, 8);
    g.fillStyle(0x3b424c, 1).fillRect(18, 21, 4, 8);
    // 靴
    g.fillStyle(0x22262d, 1).fillRect(13, 28, 6, 4);
    g.fillStyle(0x22262d, 1).fillRect(17, 28, 6, 4);
    // 躯干装甲
    g.fillStyle(0x9fabbd, 1).fillRect(12, 11, 12, 10);
    g.fillStyle(0xc8d4e3, 1).fillRect(12, 11, 12, 3);
    // 腰带
    g.fillStyle(0x33271c, 1).fillRect(12, 19, 12, 2);
    g.fillStyle(0xd8a24a, 1).fillRect(17, 19, 2, 2);
    // 手臂
    g.fillStyle(0x8f9bac, 1).fillRect(9, 12, 3, 7);
    g.fillStyle(0x8f9bac, 1).fillRect(24, 12, 3, 7);
    // 手
    g.fillStyle(0xf1c9a5, 1).fillRect(9, 19, 3, 3);
    g.fillStyle(0xf1c9a5, 1).fillRect(24, 19, 3, 3);
    // 脸
    g.fillStyle(0xf1c9a5, 1).fillRect(14, 7, 8, 5);
    // 头盔
    g.fillStyle(0x8b98a9, 1).fillRect(13, 2, 10, 6);
    g.fillStyle(0xb4c1d1, 1).fillRect(14, 3, 8, 2);
    g.fillStyle(0x3c434b, 1).fillRect(14, 7, 8, 1);
    // 眼睛
    g.fillStyle(0x1c2027, 1).fillRect(16, 9, 1, 2);
    g.fillStyle(0x1c2027, 1).fillRect(20, 9, 1, 2);
    // 头顶翎毛
    g.fillStyle(0xc94a52, 1).fillRect(17, 0, 4, 3);
    // 剑
    g.fillStyle(0xe9eef6, 1).fillRect(30, 6, 2, 13);
    g.fillStyle(0x9aa6b4, 1).fillRect(31, 6, 1, 13);
    g.fillStyle(0xd8a24a, 1).fillRect(28, 18, 6, 2);
    g.fillStyle(0x33271c, 1).fillRect(30, 20, 2, 3);

    g.generateTexture('hero', 36, 34);
    g.destroy();
  }

  function slime(scene) {
    const g = painter(scene);
    // 身体
    g.fillStyle(0x4fae74, 1).fillRect(3, 9, 20, 10);
    g.fillStyle(0x4fae74, 1).fillRect(6, 5, 14, 5);
    g.fillStyle(0x4fae74, 1).fillRect(9, 3, 8, 3);
    // 肚皮
    g.fillStyle(0x86d99b, 1).fillRect(6, 15, 14, 4);
    // 高光
    g.fillStyle(0xb6f0c4, 1).fillRect(8, 6, 4, 2);
    g.fillStyle(0xb6f0c4, 1).fillRect(7, 11, 3, 2);
    // 眼睛
    g.fillStyle(0x1f2a24, 1).fillRect(8, 9, 3, 4);
    g.fillStyle(0x1f2a24, 1).fillRect(16, 9, 3, 4);
    g.fillStyle(0xffffff, 1).fillRect(8, 9, 1, 1);
    g.fillStyle(0xffffff, 1).fillRect(16, 9, 1, 1);
    // 嘴
    g.fillStyle(0x1f2a24, 1).fillRect(12, 15, 4, 2);

    g.generateTexture('slime', 26, 22);
    g.destroy();
  }

  function coin(scene) {
    const g = painter(scene);
    g.fillStyle(0x8a5a12, 1).fillCircle(7, 7, 6);
    g.fillStyle(0xf2b33d, 1).fillCircle(7, 7, 5);
    g.fillStyle(0xffe08a, 1).fillCircle(6, 6, 2);
    g.generateTexture('coin', 14, 14);
    g.destroy();
  }

  function slash(scene) {
    const g = painter(scene);
    // 外层柔光：让刀光在浅色壁纸上也有存在感
    g.lineStyle(6, 0xffffff, 0.35);
    g.beginPath();
    g.arc(14, 14, 11, Phaser.Math.DegToRad(-70), Phaser.Math.DegToRad(40));
    g.strokePath();
    g.lineStyle(3, 0xffffff, 0.95);
    g.beginPath();
    g.arc(14, 14, 11, Phaser.Math.DegToRad(-70), Phaser.Math.DegToRad(40));
    g.strokePath();
    g.lineStyle(1, 0xcfe6ff, 0.9);
    g.beginPath();
    g.arc(14, 14, 8, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(30));
    g.strokePath();
    g.generateTexture('slash', 28, 28);
    g.destroy();
  }

  function slashRed(scene) {
    const g = painter(scene);
    g.lineStyle(6, 0xff5252, 0.4);
    g.beginPath();
    g.arc(14, 14, 11, Phaser.Math.DegToRad(-70), Phaser.Math.DegToRad(40));
    g.strokePath();
    g.lineStyle(3, 0xff5252, 0.95);
    g.beginPath();
    g.arc(14, 14, 11, Phaser.Math.DegToRad(-70), Phaser.Math.DegToRad(40));
    g.strokePath();
    g.lineStyle(1, 0xff9a9a, 0.85);
    g.beginPath();
    g.arc(14, 14, 8, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(30));
    g.strokePath();
    g.generateTexture('slash_red', 28, 28);
    g.destroy();
  }

  function spark(scene) {
    const g = painter(scene);
    g.fillStyle(0xffffff, 1);
    g.fillRect(2, 0, 1, 5);
    g.fillRect(0, 2, 5, 1);
    g.fillStyle(0xffe08a, 1);
    g.fillRect(2, 1, 1, 3);
    g.generateTexture('spark', 5, 5);
    g.destroy();
  }

  function ring(scene) {
    const g = painter(scene);
    g.lineStyle(3, 0xffd166, 1);
    g.strokeCircle(20, 20, 18);
    g.lineStyle(2, 0xffffff, 0.9);
    g.strokeCircle(20, 20, 13);
    g.generateTexture('ring', 40, 40);
    g.destroy();
  }

  function slashRed(scene) {
    const g = painter(scene);
    g.lineStyle(3, 0xff5252, 0.95);
    g.beginPath();
    g.arc(14, 14, 11, Phaser.Math.DegToRad(-70), Phaser.Math.DegToRad(40));
    g.strokePath();
    g.lineStyle(1, 0xff9a9a, 0.85);
    g.beginPath();
    g.arc(14, 14, 8, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(30));
    g.strokePath();
    g.generateTexture('slash_red', 28, 28);
    g.destroy();
  }

  function build(scene) {
    if (scene.textures.exists('hero')) return;
    hero(scene);
    slime(scene);
    coin(scene);
    slash(scene);
    slashRed(scene);
    spark(scene);
    ring(scene);
  }

  RPG.Art = { build };
})();
