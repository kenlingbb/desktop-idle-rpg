/* 用 CDP 给渲染层截图（验收 HUD 用）：node cap-page.js [port] [outPath] */
const fs = require('fs');
const port = process.argv[2] || 9333;
const out = process.argv[3] || 'page.png';

(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) {
    console.log('no page target');
    process.exit(1);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  ws.onopen = () =>
    ws.send(JSON.stringify({ id: 1, method: 'Page.captureScreenshot', params: { format: 'png', captureBeyondViewport: false } }));
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id === 1) {
      if (!msg.result) {
        console.log('shot failed', JSON.stringify(msg));
        process.exit(1);
      }
      fs.writeFileSync(out, Buffer.from(msg.result.data, 'base64'));
      console.log('saved', out);
      process.exit(0);
    }
  };
})();
