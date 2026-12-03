/* 读取表达式文件并在渲染层执行（避免命令行转义地狱） */
const port = process.argv[2] || 9333;
const file = process.argv[3];
const EXPR = require('fs').readFileSync(file, 'utf8');

(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) { console.log('no page'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: EXPR, returnByValue: true, awaitPromise: true } }));
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id === 1) {
      const r = msg.result || {};
      if (r.exceptionDetails) console.log('EXC', JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
      else console.log('RESULT', JSON.stringify(r.result ? r.result.value : r));
      process.exit(0);
    }
  };
})();
