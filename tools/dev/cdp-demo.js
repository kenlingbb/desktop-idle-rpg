/* 通过 CDP 在运行中的渲染层执行 JS（验收/调试用）
 * 用法：node cdp-demo.js [port] [expression]
 * 不传 expression 时执行内置的"注入测试套装"表达式（验收背包星级布局）
 */
const port = process.argv[2] || 9222;
const argExpr = process.argv[3];
const DEMO = `(() => {
  const s = RPG.state;
  s.inventory = [
    { type: 'hp', count: 2 },
    { type: 'sp', count: 3 },
    { type: 'set', setId: 'gold', count: 1, baseAtk: 29, baseHp: 146, baseSp: 58 },
    { type: 'set', setId: 'gold', count: 1, baseAtk: 31, baseHp: 158, baseSp: 63 },
    { type: 'set', setId: 'gold', count: 1, baseAtk: 42, baseHp: 215, baseSp: 86 }
  ];
  s.equippedSet = 'gold';
  s.equippedSetBase = { atk: 28, hp: 140, sp: 56 };
  return JSON.stringify(s.inventory.map((it) => (it.type === 'set' ? RPG.Inventory.stars(it) : it.type)));
})()`;
const EXPR = argExpr || DEMO;

(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) {
    console.log('no page target', JSON.stringify(list.map((t) => [t.type, t.url])));
    process.exit(1);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  ws.onopen = () => {
    ws.send(
      JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression: EXPR, returnByValue: true, awaitPromise: true }
      })
    );
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id === 1) {
      console.log('result:', JSON.stringify(msg.result));
      ws.close();
      setTimeout(() => process.exit(0), 200);
    }
  };
  ws.onerror = (e) => {
    console.log('ws error', e.message || e);
    process.exit(1);
  };
})();
