/**
 * 把文件同步到阿里云 OSS（didr-update bucket），用官方 SDK，签名交给它算。
 * 密钥从 %USERPROFILE%\.didr-oss.env 读（在仓库外，不进 git）。
 *
 * 用法：
 *   node tools/sync-oss.js put <本地文件> <对象名> [Content-Type]
 *   node tools/sync-oss.js head <对象名>
 *   node tools/sync-oss.js pub            # 把 update.json + 当前版本安装包一起推上去
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const OSS = require('ali-oss');

const ROOT = path.resolve(__dirname, '..');

function loadEnv() {
  const file = path.join(os.homedir(), '.didr-oss.env');
  if (!fs.existsSync(file)) throw new Error(`找不到密钥文件：${file}`);
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    env[s.slice(0, i).trim()] = s.slice(i + 1).trim();
  }
  for (const k of ['ALIYUN_OSS_BUCKET', 'ALIYUN_OSS_ENDPOINT', 'ALIYUN_AK_ID', 'ALIYUN_AK_SECRET']) {
    if (!env[k]) throw new Error(`密钥文件缺少 ${k}`);
  }
  return env;
}

function client() {
  const env = loadEnv();
  return {
    env,
    oss: new OSS({
      region: `oss-${env.ALIYUN_OSS_ENDPOINT.replace(/^oss-/, '')}`,
      endpoint: env.ALIYUN_OSS_ENDPOINT,
      accessKeyId: env.ALIYUN_AK_ID,
      accessKeySecret: env.ALIYUN_AK_SECRET,
      bucket: env.ALIYUN_OSS_BUCKET,
      secure: true
    })
  };
}

function contentTypeOf(name) {
  const ext = path.extname(name).toLowerCase();
  return (
    {
      '.json': 'application/json',
      '.txt': 'text/plain; charset=utf-8',
      '.exe': 'application/octet-stream',
      '.blockmap': 'application/octet-stream',
      '.yml': 'text/yaml'
    }[ext] || 'application/octet-stream'
  );
}

async function putOne(oss, local, key, type) {
  const stat = fs.statSync(local);
  const t0 = Date.now();
  const r = await oss.put(key, local, {
    headers: { 'Content-Type': type || contentTypeOf(key) },
    timeout: 15 * 60 * 1000
  });
  const mb = (stat.size / 1024 / 1024).toFixed(2);
  console.log(`上传完成 ${key}  ${mb} MB  ${type || contentTypeOf(key)}  ${Date.now() - t0}ms  ETag=${String(r.etag || '').replace(/"/g, '').slice(0, 12)}`);
}

async function main() {
  const [cmd, a, b, c] = process.argv.slice(2);
  const { oss } = client();

  if (cmd === 'put') {
    if (!a || !b) throw new Error('用法：put <本地文件> <对象名> [Content-Type]');
    await putOne(oss, a, b, c);
  } else if (cmd === 'head') {
    if (!a) throw new Error('用法：head <对象名>');
    const r = await oss.head(a);
    console.log(`${a}  ${r.res.headers['content-length']} 字节  ${r.res.headers['content-type']}  ${r.res.headers['last-modified']}`);
  } else if (cmd === 'pub') {
    // 发版后一键同步：update.json + 当前版本安装包
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const ver = pkg.version;
    const updateJson = path.join(ROOT, 'update.json');
    const setup = path.join(ROOT, 'release', `DesktopIdleRPG-Setup-${ver}.exe`);
    if (!fs.existsSync(setup)) throw new Error(`找不到安装包：${setup}（先跑 tools\\release.ps1 -Build）`);
    await putOne(oss, updateJson, 'update.json', 'application/json');
    await putOne(oss, setup, path.basename(setup), 'application/octet-stream');
    const h = await oss.head('update.json');
    console.log(`校验：update.json 在 OSS 上 ${h.res.headers['content-length']} 字节`);
  } else {
    throw new Error('未知命令，只支持 put / head / pub');
  }
}

main().catch((e) => {
  console.error('失败：', e.code || '', e.message);
  process.exit(1);
});
