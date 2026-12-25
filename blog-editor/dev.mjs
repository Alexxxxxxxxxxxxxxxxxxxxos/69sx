// run the site and the blog on this machine: npm run dev, then open http://localhost:4321/write#setup=local
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
process.env.BLOG_LOCAL_DIR ||= new URL('./.local', import.meta.url).pathname;
process.env.BLOG_SETUP_HASH ||= createHash('sha256').update('local').digest('hex');
const { default: blog } = await import('../api/blog.js');
const site = new URL('../site/', import.meta.url).pathname, cfg = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };
createServer(async (q, s) => {
  const url = new URL(q.url, 'http://' + q.headers.host);
  try {
    if (/^\/blog(\/|$)/.test(url.pathname)) {
      url.searchParams.set('path', url.pathname.slice(6)); url.pathname = '/api/blog';
      const chunks = []; for await (const c of q) chunks.push(c);
      const r = await blog.fetch(new Request(url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) }));
      s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer()));
    }
    const p = url.pathname === '/' ? 'index.html' : url.pathname === '/write' ? 'write.html' : normalize(url.pathname).slice(1);
    const extra = url.pathname === '/write' ? Object.fromEntries(cfg.headers[0].headers.map(h => [h.key, h.value])) : {};
    const f = await readFile(join(site, p)); s.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', ...extra }); s.end(f);
  } catch (e) { s.writeHead(404); s.end('not here'); }
}).listen(process.env.PORT || 4321);
