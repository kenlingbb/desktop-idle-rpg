/* 给 README 录一段动图素材：用 CDP 连续截帧保存成 PNG 序列。
 * 用法：node tools/dev/cap-gif.js <port> <outDir> [frames] [delayMs]
 * 说明：游戏窗口是透明的，这里注入一层深色壁纸 + 底部任务条，
 *       让截图看起来像"贴在桌面上"，也避免透明底在 README 里发黑。
 */
const fs = require('fs');
const path = require('path');

const port = process.argv[2] || 9333;
const outDir = process.argv[3] || 'D:\\tmp\\gifframes';
const frames = Number(process.argv[4] || 60);
const delayMs = Number(process.argv[5] || 125);

const WALLPAPER = `
(function () {
  if (document.getElementById('__shot_bg')) return 'exists';
  const bg = document.createElement('div');
  bg.id = '__shot_bg';
  bg.style.cssText =
    'position:fixed;inset:0;z-index:-1;pointer-events:none;' +
    'background:linear-gradient(158deg, #1b2635 0%, #141c28 42%, #0e141d 72%, #0b1017 100%);';
  document.body.appendChild(bg);

  // 底部任务条：让画面读起来是"桌面"
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:fixed;left:0;right:0;bottom:0;height:40px;z-index:-1;pointer-events:none;' +
    'background:rgba(9,13,20,0.92);border-top:1px solid rgba(255,255,255,0.07);';
  document.body.appendChild(bar);

  // 去掉"交互模式"提示：DOM 那条（#dragbar-tip）+ 画布里那条（hud.tip）
  function hideTips() {
    const all = document.querySelectorAll('body *');
    for (const el of all) {
      if (el.id === '__shot_bg') continue;
      if (el.children.length === 0 && /交互模式/.test(el.textContent || '')) {
        el.style.display = 'none';
      }
    }
    try {
      if (window.RPG && RPG.hud && RPG.hud.tip) {
        RPG.hud.tip.setAlpha(0);
        RPG.hud.tip.setVisible(false);
      }
    } catch (e) {}
  }
  hideTips();
  setInterval(hideTips, 250);
  return 'ok';
})();
`;

(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) {
    console.log('no page target');
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();

  const send = (method, params) =>
    new Promise((resolve, reject) => {
      const mid = ++id;
      pending.set(mid, { resolve, reject });
      ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
    });

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    }
  };

  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');
  const inj = await send('Runtime.evaluate', { expression: WALLPAPER, returnByValue: true });
  console.log('wallpaper:', JSON.stringify(inj.result && inj.result.value));

  const t0 = Date.now();
  // 可选的分镜动作：环境变量 ACTIONS_JSON='[{"frame":20,"expr":"RPG.hud.openPartyPanel()"}]'
  const actions = (() => {
    try {
      return JSON.parse(process.env.ACTIONS_JSON || '[]');
    } catch (e) {
      return [];
    }
  })();
  for (let i = 0; i < frames; i++) {
    for (const a of actions) {
      if (a && Number(a.frame) === i && a.expr) {
        await send('Runtime.evaluate', { expression: a.expr, returnByValue: true, awaitPromise: true });
        console.log(`action @frame ${i}: ${a.expr}`);
      }
    }
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(outDir, `f_${String(i).padStart(3, '0')}.png`);
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    // 按固定节奏推进，截图本身耗时就扣掉
    const wait = delayMs - (Date.now() - t0 - i * delayMs);
    if (wait > 0) await new Promise((r2) => setTimeout(r2, wait));
    if (i % 10 === 0) console.log(`frame ${i}/${frames}`);
  }
  console.log(`done ${frames} frames in ${Date.now() - t0}ms -> ${outDir}`);
  ws.close();
  process.exit(0);
})();