/* 更新机制 + 联机版本校验测试（纯 Node，不需要 GUI）
 * 用法：node test-update.js
 * 覆盖：版本号比较、update.json 字段校验、本地假服务完整检查、局域网版本不一致拒绝入房。
 */
const http = require('node:http');
// 测试用独立端口，避免撞上本机正在运行的正式版游戏（固定占 41234）
process.env.RPG_NET_PORT = process.env.RPG_NET_PORT || '42235';
const TEST_PORT = Number(process.env.RPG_NET_PORT);

const { LanRoom } = require('./main-net');
const updater = require('./main-update');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) {
    pass++;
    console.log(`  ✔ ${name}`);
  } else {
    fail++;
    console.log(`  ✘ ${name}`, extra === undefined ? '' : JSON.stringify(extra));
  }
}

(async () => {
  // ---------- 1. 版本号比较 ----------
  console.log('\n[1] 版本号比较');
  const vcases = [
    ['1.0.10', '1.0.9', 1],
    ['1.0.2', '1.0.10', -1],
    ['v1.2.3', '1.2.3', 0],
    ['1.1.0', '1.0.2', 1],
    ['2.0.0', '1.99.99', 1],
    ['1.0.3-beta.1', '1.0.2', 1]
  ];
  vcases.forEach(([a, b, want]) => {
    let got = null;
    try { got = updater.compareVersions(a, b); } catch (e) { got = 'ERR'; }
    check(`${a} vs ${b} = ${want}`, got === want, { got });
  });
  check('非法版本返回 null', updater.parseVersion('1.0') === null && updater.parseVersion('abc') === null);
  check('非法版本比较抛错', (() => { try { updater.compareVersions('x', '1.0.0'); return false; } catch (e) { return true; } })());

  // ---------- 2. 本地假服务：正常 / 字段缺失 / 版本不新 ----------
  console.log('\n[2] update.json 读取与校验');
  let payload = '';
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(payload);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/update.json`;

  payload = JSON.stringify({
    version: '1.1.0',
    url: 'https://example.com/a.exe',
    size: 1024,
    sha256: 'a'.repeat(64),
    notes: 'x'
  });
  let r = await updater.checkUpdate({ currentVersion: '1.0.2', url });
  check('低版本能看到新版', r.ok && r.update && r.update.version === '1.1.0', r);

  r = await updater.checkUpdate({ currentVersion: '1.1.0', url });
  check('同版本不算更新', r.ok && r.update === null, r);

  r = await updater.checkUpdate({ currentVersion: '1.2.0', url });
  check('本地更新时不降级', r.ok && r.update === null, r);

  payload = JSON.stringify({ version: '1.1', url: 'https://example.com/a.exe' });
  r = await updater.checkUpdate({ currentVersion: '1.0.2', url });
  check('版本号非法判无效', r.ok === false, r);

  payload = JSON.stringify({ version: '2.0.0' });
  r = await updater.checkUpdate({ currentVersion: '1.0.2', url });
  check('缺下载地址判无效', r.ok === false, r);

  payload = 'not json';
  r = await updater.checkUpdate({ currentVersion: '1.0.2', url });
  check('坏 JSON 静默失败', r.ok === false && !!r.error, r);

  r = await updater.checkUpdate({ currentVersion: '1.0.2', url: 'http://127.0.0.1:1/x.json' });
  check('连不上时静默失败', r.ok === false, r);

  // 多源兜底：第一个地址挂了，自动用第二个
  payload = JSON.stringify({ version: '3.0.0', url: 'https://example.com/a.exe', size: 1, sha256: 'b'.repeat(64) });
  r = await updater.checkUpdate({ currentVersion: '1.0.2', url: ['http://127.0.0.1:1/x.json', url] });
  check('主源失败自动切兜底源', r.ok && r.update && r.update.version === '3.0.0', r);

  r = await updater.checkUpdate({ currentVersion: '1.0.2', url: ['http://127.0.0.1:1/a.json', 'http://127.0.0.1:1/b.json'] });
  check('两个源都挂仍静默失败', r.ok === false && /127\.0\.0\.1:1/.test(r.error), r);

  check('默认线路是 raw → jsDelivr → OSS 三层', Array.isArray(updater.defaultMetaUrls()) && updater.defaultMetaUrls().length === 3, updater.defaultMetaUrls && updater.defaultMetaUrls());

  // 下载：sha256 不匹配必须失败
  payload = '';
  const bin = Buffer.alloc(64 * 1024, 7);
  const dlServer = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Length': bin.length });
    res.end(bin);
  });
  await new Promise((res2) => dlServer.listen(0, '127.0.0.1', res2));
  const dport = dlServer.address().port;
  const os = require('node:os');
  const path = require('node:path');
  const crypto = require('node:crypto');
  const goodSha = crypto.createHash('sha256').update(bin).digest('hex');
  const dest = path.join(os.tmpdir(), 'idle-rpg-test-download.bin');

  let bad = await updater.downloadUpdate({
    url: `http://127.0.0.1:${dport}/a.bin`,
    destPath: dest,
    sha256: 'b'.repeat(64)
  });
  check('sha256 不符时失败', bad.ok === false, bad);
  check('sha256 不符时删除临时文件', !require('node:fs').existsSync(dest));

  let prog = [];
  let ok = await updater.downloadUpdate({
    url: `http://127.0.0.1:${dport}/a.bin`,
    destPath: dest,
    sha256: goodSha,
    size: bin.length,
    onProgress: (p) => prog.push(p.percent)
  });
  check('sha256 匹配时下载成功', ok.ok === true && ok.sha256 === goodSha, ok);
  check('下载过程有进度回调', prog.length >= 1 && prog[prog.length - 1] === 100, prog);
  try { require('node:fs').unlinkSync(dest); } catch (e) { /* ignore */ }

  // 多下载源：第一个挂了自动换第二个
  ok = await updater.downloadUpdate({
    urls: ['http://127.0.0.1:1/none.exe', `http://127.0.0.1:${dport}/a.bin`],
    destPath: dest,
    sha256: goodSha,
    size: bin.length
  });
  check('主下载源失败自动换备用源', ok.ok === true && ok.sha256 === goodSha, ok);
  try { require('node:fs').unlinkSync(dest); } catch (e) { /* ignore */ }

  bad = await updater.downloadUpdate({
    urls: ['http://127.0.0.1:1/a.exe', 'http://127.0.0.1:1/b.exe'],
    destPath: dest,
    sha256: goodSha
  });
  check('所有下载源都挂时失败', bad.ok === false && /127\.0\.0\.1:1/.test(bad.error), bad);

  server.close();
  dlServer.close();

  // ---------- 3. 局域网版本不一致拒绝入房 ----------
  console.log('\n[3] 联机版本校验');
  const host = new LanRoom(() => {}, { version: '1.1.0' });
  const oldClient = new LanRoom(() => {}, { version: '1.0.2' });
  const newClient = new LanRoom(() => {}, { version: '1.1.0' });

  const hr = await host.createRoom({ name: '主机', character: 'yinxing', level: 1, power: 10, hp: 100, maxHp: 100 });
  check('主机建房', hr.ok === true, hr);
  await wait(300);

  const mismatch = await oldClient.join({ address: '127.0.0.1', port: TEST_PORT, name: '老版本' });
  check('旧版本被拒绝入房', mismatch && mismatch.ok === false, mismatch);
  check('拒绝原因写明版本不一致', !!(mismatch && /版本不一致/.test(mismatch.error || '')), mismatch);
  check('被拒后主机房间人数不变', host.snapshot().players.length === 1, host.snapshot().players.length);

  const same = await newClient.join({ address: '127.0.0.1', port: TEST_PORT, name: '同版本' });
  check('同版本正常加入', same && same.ok === true, same);
  check('主机看到 2 人', host.snapshot().players.length === 2, host.snapshot().players.length);

  try { newClient.leave(); } catch (e) { /* ignore */ }
  try { oldClient.leave(); } catch (e) { /* ignore */ }
  host.reset('test done');
  await wait(300);

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('测试脚本异常：', e);
  process.exit(1);
});
