// 本地假更新服务：给更新机制做端到端联调用（不参与打包，仅开发期）
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '.tmp', 'upd');
const PORT = 8099;

http
  .createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'update.json';
    const file = path.join(ROOT, name);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
      res.writeHead(404);
      return res.end('not found');
    }
    const stat = fs.statSync(file);
    res.writeHead(200, {
      'Content-Type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream',
      'Content-Length': stat.size
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => console.log(`[upd-test] http://127.0.0.1:${PORT}/update.json`));
