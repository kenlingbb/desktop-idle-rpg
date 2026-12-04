/* 局域网组队协议联调脚本（纯 Node，不需要 GUI）
 * 用法：node test-lan.js
 * 在同一进程里起「主机」和「客户端」两个 LanRoom，跑一遍完整流程。
 */
// 测试用独立端口，避免和本机正在运行的正式版游戏抢 41234
process.env.RPG_NET_PORT = process.env.RPG_NET_PORT || '42234';

const { LanRoom } = require('./main-net');

const hostEvents = [];
const clientEvents = [];
const host = new LanRoom((e) => hostEvents.push(e));
const client = new LanRoom((e) => clientEvents.push(e));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) {
    pass++;
    log(`  ✔ ${name}`);
  } else {
    fail++;
    log(`  ✘ ${name}`, extra === undefined ? '' : JSON.stringify(extra));
  }
}

(async () => {
  // 1. 主机建房
  const r1 = await host.createRoom({
    name: '勇者A',
    character: 'yinxing',
    level: 85,
    power: 2500,
    hp: 800,
    maxHp: 830
  });
  check('主机创建房间', r1.ok === true, r1);
  log('    本机 IP：', r1.room && r1.room.localIp);
  await wait(400);

  // 2. 客户端扫描
  const scanRes = await client.scan(2500);
  const rooms = (scanRes && scanRes.rooms) || [];
  check('客户端扫描到房间', rooms.length >= 1, rooms);
  const target = (rooms && rooms[0]) || null;
  if (target) log('    扫描结果：', JSON.stringify({ roomName: target.roomName, count: target.count, address: target.address, port: target.port }));

  // 3. 加入
  const addr = target ? target.address : '127.0.0.1';
  const port = target ? target.port : 41234;
  const r2 = await client.join({
    address: addr,
    port,
    name: '勇者B',
    character: 'kuilei',
    level: 70,
    power: 1800,
    hp: 700,
    maxHp: 720
  });
  check('客户端加入房间', r2 && r2.ok === true, r2);
  await wait(400);
  const hs = host.snapshot();
  const cs = client.snapshot();
  check('主机看到 2 人', hs.players.length === 2, hs.players.length);
  check('客户端角色 client 且有 selfId', cs.role === 'client' && !!cs.selfId, { role: cs.role, selfId: cs.selfId });
  check('客户端人数/上限', cs.players.length === 2 && cs.maxPlayers === 4, { n: cs.players.length, max: cs.maxPlayers });

  // 4. 关卡同步
  host.startStage({ stage: 5, isBoss: true });
  await wait(300);
  const stageEvt = clientEvents.filter((e) => e.type === 'stage').pop();
  check('客户端收到 stage 同步', !!stageEvt && stageEvt.stage === 5 && stageEvt.isBoss === true, stageEvt);

  // 5. 全员倒下 → wipe
  clientEvents.length = 0;
  client.updateSelf({ down: true, hp: 0 });
  await wait(200);
  host.updateSelf({ down: true, hp: 0 });
  await wait(400);
  const wipeEvt = clientEvents.filter((e) => e.type === 'wipe').pop();
  check('全员阵亡广播 wipe', !!wipeEvt, clientEvents.map((e) => e.type));

  // 6. 踢人
  clientEvents.length = 0;
  const cid = cs.selfId;
  const r3 = host.kick(cid);
  await wait(400);
  const kickedEvt = clientEvents.filter((e) => e.type === 'kicked').pop();
  check('主机踢人成功', !!kickedEvt, { r3, evts: clientEvents.map((e) => e.type) });
  check('踢出后主机只剩自己', host.snapshot().players.length === 1, host.snapshot().players.length);

  // 7. 重新加入再解散
  client.leave();
  await wait(300);
  const scanRes2 = await client.scan(2000);
  const rooms2 = (scanRes2 && scanRes2.rooms) || [];
  const t2 = rooms2 && rooms2[0];
  let rejoin = null;
  if (t2) {
    rejoin = await client.join({ address: t2.address, port: t2.port, name: '勇者B', character: 'kuilei', level: 70, power: 1800, hp: 700, maxHp: 720 });
    await wait(300);
  }
  check('被踢后可重新加入', !!(rejoin && rejoin.ok), { rooms: rooms2.length, rejoin });
  clientEvents.length = 0;
  host.disband();
  await wait(400);
  const disEvt = clientEvents.filter((e) => e.type === 'disbanded').pop();
  check('解散房间广播 disband', !!disEvt, clientEvents.map((e) => e.type));
  check('解散后主机回到 none', host.snapshot().role === 'none', host.snapshot().role);

  // 8. 清理
  try { client.leave(); } catch (e) {}
  try { host.reset('test done'); } catch (e) {}
  await wait(300);
  log(`\n结果：${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('测试脚本异常：', e);
  process.exit(1);
});
