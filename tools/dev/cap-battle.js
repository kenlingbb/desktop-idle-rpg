/* 等场上出现至少 N 只小怪时再截图（做 README 预览图用）：
 *   node cap-battle.js [port] [outPath] [minEnemies]
 */
const fs = require('node:fs');
const port = process.argv[2] || 9339;
const out = process.argv[3] || 'battle.png';
const minEnemies = Number(process.argv[4] || 2);

(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) {
    console.log('no page target');
    process.exit(1);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params) =>
    new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const cb = pending.get(msg.id);
      pending.delete(msg.id);
      cb(msg.result || {});
    }
  };

  ws.onopen = async () => {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      const r = await send('Runtime.evaluate', {
        expression: "(RPG.battle && RPG.battle.enemies ? RPG.battle.enemies.filter(m => m && m.active).length : 0)",
        returnByValue: true
      });
      const n = (r.result && r.result.value) || 0;
      if (n >= minEnemies) {
        const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        if (shot && shot.data) {
          fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
          console.log('saved', out, 'enemies=' + n);
          process.exit(0);
        }
      }
      await new Promise((res) => setTimeout(res, 120));
    }
    console.log('timeout: 没等到足够的小怪');
    process.exit(1);
  };
})();
