/* 用假客户端连到正在运行的游戏房间（用于验证 GUI 主机侧）
 * 用法：node join-host.js
 */
const { LanRoom } = require('../../main-net');

const client = new LanRoom((e) => console.log('[fake-client] 事件：', e.type, JSON.stringify(e).slice(0, 160)));

(async () => {
  const scanRes = await client.scan(2500);
  const rooms = (scanRes && scanRes.rooms) || [];
  console.log('[fake-client] 扫描到房间：', rooms.map((r) => `${r.roomName}(${r.address}:${r.port}) ${r.count}/${r.max}`).join(' | ') || '无');
  if (!rooms.length) process.exit(2);
  const t = rooms[0];
  const r = await client.join({
    address: t.address,
    port: t.port,
    name: '勇者B',
    character: 'kuilei',
    level: 70,
    power: 1900,
    hp: 700,
    maxHp: 720
  });
  console.log('[fake-client] 加入结果：', JSON.stringify(r).slice(0, 300));
  await new Promise((res) => setTimeout(res, 60000));
  client.leave();
  await new Promise((res) => setTimeout(res, 500));
  console.log('[fake-client] 已离开');
  process.exit(0);
})();
