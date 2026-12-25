// where the blog lives: a private vercel blob store. BLOG_LOCAL_DIR swaps in a plain folder for local testing.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const local = process.env.BLOG_LOCAL_DIR;

export class Conflict extends Error {}

const blob = () => import('@vercel/blob');

export async function read(path) {
  if (local) return readFile(join(local, path)).then(b => ({ bytes: b, etag: null }), () => null);
  const { get } = await blob();
  const r = await get(path, { access: 'private', useCache: false });
  if (!r || !r.stream) return null;
  return { bytes: Buffer.from(await new Response(r.stream).arrayBuffer()), etag: r.blob.etag };
}

export async function write(path, body, { type = 'application/json', etag } = {}) {
  if (local) { const f = join(local, path); await mkdir(dirname(f), { recursive: true }); return writeFile(f, body); }
  const { put, BlobPreconditionFailedError } = await blob();
  try {
    await put(path, body, { access: 'private', contentType: type, allowOverwrite: true, addRandomSuffix: false, cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : {}) });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) throw new Conflict();
    throw e;
  }
}

export async function remove(paths) {
  if (!paths.length) return;
  if (local) { await Promise.all(paths.map(p => rm(join(local, p), { force: true }))); return; }
  const { del } = await blob();
  await del(paths);
}

export async function readJson(path) {
  const r = await read(path);
  return r ? { value: JSON.parse(r.bytes.toString('utf8')), etag: r.etag } : null;
}

export const writeJson = (path, value, etag) => write(path, JSON.stringify(value), { etag });

// clear the public pages from the cdn. a plain invalidate would keep serving the old copy once more, even for a deleted post
export async function refresh(...tags) {
  if (local) return;
  try { const { dangerouslyDeleteByTag } = await import('@vercel/functions'); await dangerouslyDeleteByTag(['blog', ...tags]); } catch (e) { console.error('refresh failed', e?.message); }
}
