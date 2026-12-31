// Tiny read-only LAN preview server for the single-file workbench.
// Usage: node scripts/serve-lan.mjs [port]    (default 8787)
// It serves only index.html, so it is safe to leave running on a trusted LAN.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'index.html');
const port = Number(process.argv[2] || process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const html = await readFile(file);

const server = http.createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('只支持 GET / HEAD');
    return;
  }
  let pathname = '/';
  try {
    pathname = new URL(request.url || '/', 'http://localhost').pathname;
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('无效请求');
    return;
  }
  let decoded = pathname;
  try { decoded = decodeURIComponent(pathname); } catch { /* keep raw */ }
  if (pathname === '/' || pathname === '/index.html' || decoded === '/猫宅造景台.html') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': html.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    response.end(request.method === 'HEAD' ? undefined : html);
    return;
  }
  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end('这里只提供猫宅造景台页面。');
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `端口 ${port} 已被占用，请换一个端口。` : error.message);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`猫宅造景台 · 局域网预览`);
  console.log(`  本机:   http://127.0.0.1:${port}/`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) console.log(`  局域网: http://${item.address}:${port}/`);
    }
  }
  console.log('手机需与这台电脑处在可互相访问的同一网络；按 Ctrl+C 停止。');
});
