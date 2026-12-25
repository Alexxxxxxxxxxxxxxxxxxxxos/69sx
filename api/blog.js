// everything behind /blog: the public pages, the photos, and the private api that /write talks to.
import { randomBytes } from 'node:crypto';
import { login, setup, signedOut, state } from './_auth.js';
import { article, images, isImage, list, missing } from './_render.js';
import { Conflict, read, readJson, refresh, remove, write, writeJson } from './_store.js';

const INDEX = 'blog/index.json', file = id => `blog/posts/${id}.json`;
const goodId = id => typeof id === 'string' && /^[a-z0-9]{8,20}$/.test(id);
const goodSlug = s => typeof s === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 80 && !['api', 'img'].includes(s);
const slugify = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f’'‘]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'post';

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'private, no-store', ...headers } });
const fail = (status, error, more) => json({ error, ...more }, status);
const html = (text, status = 200) => new Response(text, { status, headers: {
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate',
  'vercel-cdn-cache-control': status === 200 ? 'max-age=600' : 'max-age=30', 'vercel-cache-tag': 'blog',
  'content-security-policy': "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' } });

const index = async () => (await readJson(INDEX)) || { value: { posts: [] }, etag: null };
const live = posts => posts.filter(p => p.live).sort((a, b) => b.live.publishedAt.localeCompare(a.live.publishedAt)).map(p => ({ id: p.id, slug: p.slug, ...p.live }));

async function changeIndex(change) {
  for (let i = 0; ; i++) {
    const { value, etag } = await index(), before = JSON.stringify(value.posts), posts = change(value.posts);
    if (JSON.stringify(posts) === before) return;
    try { return await writeJson(INDEX, { posts }, etag); } catch (e) { if (!(e instanceof Conflict) || i > 3) throw e; }
  }
}
const short = v => ({ title: v.title, intro: v.intro, cover: v.cover });
const entry = p => ({ id: p.id, slug: p.slug || null, title: p.draft.title, changed: p.changed, live: p.live ? { ...short(p.live), publishedAt: p.publishedAt } : null, updatedAt: p.updatedAt });
// only the parts that show in a list decide whether the index gets written again
const file_ = p => changeIndex(posts => {
  const e = entry(p), old = posts.find(x => x.id === p.id);
  if (old && JSON.stringify({ ...old, updatedAt: 0 }) === JSON.stringify({ ...e, updatedAt: 0 })) return posts;
  return [e, ...posts.filter(x => x.id !== p.id)];
});

const str = (v, max) => String(v ?? '').slice(0, max);
function clean(d) {
  const c = d?.cover;
  return { title: str(d?.title, 300).replace(/\s+/g, ' ').trim(), intro: str(d?.intro, 600).replace(/\s+/g, ' ').trim(),
    cover: c && isImage(c.src) ? { src: c.src, w: +c.w || 1, h: +c.h || 1, small: +c.small || 0, alt: str(c.alt, 500), caption: str(c.caption, 500) } : null,
    body: d?.body?.type === 'doc' ? d.body : { type: 'doc', content: [] } };
}

const kinds = [['jpg', 'image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ['png', 'image/png', b => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))],
  ['webp', 'image/webp', b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'], ['gif', 'image/gif', b => b.toString('latin1', 0, 4) === 'GIF8']];
const sizedPaths = p => [p.src, ...(p.small ? [p.src.replace(/(\.\w+)$/, '-s$1')] : [])].map(s => 'blog/img/' + s.split('/').pop());

async function open(id) { return goodId(id) ? readJson(file(id)) : null; }

// save a draft. rev stops one device quietly writing over another, and by lets a tab carry on from its own last save
async function keep(b) {
  if (!goodId(b.id)) return { error: fail(400, 'that post id isn’t right.') };
  const found = await open(b.id), old = found?.value;
  const by = str(b.by, 24);
  if ((old?.rev || 0) !== b.rev && !(by && old?.by === by)) return { error: fail(409, 'this post was changed somewhere else.', { rev: old?.rev || 0 }) };
  const now = new Date().toISOString(), draft = clean(b.draft);
  const post = { id: b.id, slug: old?.slug || null, publishedAt: old?.publishedAt || null, live: old?.live || null, createdAt: old?.createdAt || now, updatedAt: now, rev: (old?.rev || 0) + 1, by, draft };
  post.changed = !!post.live && JSON.stringify(post.live) !== JSON.stringify(draft);
  return { post, etag: found?.etag };
}
async function store(post, etag) { await writeJson(file(post.id), post, etag); await file_(post); }
const told = p => ({ id: p.id, rev: p.rev, slug: p.slug, live: !!p.live, changed: p.changed, publishedAt: p.publishedAt, updatedAt: p.updatedAt });

async function api(request, what, url) {
  const post = request.method === 'POST';
  if (post) {
    const origin = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
    if (!origin || new URL(origin).host !== host) return fail(403, 'that request didn’t come from this site.');
  } else if (request.method !== 'GET') return fail(405, 'not allowed.');

  if (what === 'session') return json(await state(request));
  if (post && ['setup', 'login'].includes(what)) {
    const b = await request.json().catch(() => ({}));
    const r = what === 'setup' ? await setup(b.code, b.password) : await login(b.password);
    return r.error ? fail(r.status, r.error) : json({ in: true }, 200, { 'set-cookie': r.cookie });
  }
  if (!(await state(request)).in) return fail(401, 'you’re signed out.');
  if (post && what === 'logout') return json({ in: false }, 200, { 'set-cookie': signedOut() });

  if (!post && what === 'posts') return json((await index()).value);
  if (!post && what === 'post') { const p = await open(url.searchParams.get('id')); return p ? json(p.value) : fail(404, 'that post isn’t there any more.'); }

  if (post && what === 'image') {
    const id = url.searchParams.get('id'); if (!goodId(id)) return fail(400, 'that post id isn’t right.');
    const b = Buffer.from(await request.arrayBuffer()), kind = kinds.find(k => k[2](b));
    if (!kind) return fail(415, 'that’s not a photo i can use. try a jpg, png, webp or gif.');
    if (b.length > 4.4e6) return fail(413, 'that file’s too big.');
    const of = url.searchParams.get('of');           // the phone-sized copy goes next to its big one
    const src = of && isImage(of) ? of.replace(/\.\w+$/, '-s.' + kind[0]) : `/blog/img/${id}-${randomBytes(8).toString('hex')}.${kind[0]}`;
    if (of && (!isImage(of) || !of.startsWith(`/blog/img/${id}-`) || !of.endsWith('.' + kind[0]))) return fail(400, 'those two photos don’t match.');
    await write('blog/img/' + src.split('/').pop(), b, { type: kind[1] });
    return json({ src });
  }
  if (!post) return fail(404, 'nothing here.');

  const raw = await request.text(); if (raw.length > 2e6) return fail(413, 'that post’s too long to save in one piece.');
  let b; try { b = JSON.parse(raw); } catch { return fail(400, 'that didn’t arrive in one piece.'); }

  if (what === 'save') {
    const k = await keep(b); if (k.error) return k.error;
    await store(k.post, k.etag); return json(told(k.post));
  }
  if (what === 'publish') {
    const k = await keep(b); if (k.error) return k.error; const p = k.post;
    if (!p.draft.title) return fail(400, 'it needs a title first.');
    if (!p.slug) {
      const want = b.slug ? slugify(b.slug) : slugify(p.draft.title), taken = new Set((await index()).value.posts.map(x => x.slug));
      if (!goodSlug(want)) return fail(400, 'that link won’t work. use letters, numbers and dashes.');
      p.slug = want; for (let i = 2; taken.has(p.slug); i++) p.slug = `${want}-${i}`;
    }
    if (b.date) { const d = new Date(b.date); if (isNaN(d)) return fail(400, 'that date isn’t right.'); p.publishedAt = d.toISOString(); }
    p.publishedAt ||= p.updatedAt; p.live = p.draft; p.changed = false;
    await store(p, k.etag); await refresh(); return json(told(p));
  }
  if (what === 'unpublish' || what === 'delete') {
    const f = await open(b.id); if (!f) return fail(404, 'that post isn’t there any more.'); const p = f.value;
    if (what === 'unpublish') { Object.assign(p, { live: null, changed: false, rev: p.rev + 1 }); await store(p, f.etag); await refresh(); return json(told(p)); }
    await changeIndex(posts => posts.filter(x => x.id !== p.id));
    const pics = [p.draft, p.live].filter(Boolean).flatMap(v => [...images(v.body), ...(v.cover ? [v.cover] : [])]).filter(i => i.src.startsWith(`/blog/img/${p.id}-`));
    await remove([...new Set([file(p.id), ...pics.flatMap(sizedPaths)])]); await refresh('photos-' + p.id); return json({ gone: true });
  }
  return fail(404, 'nothing here.');
}

async function photo(name) {
  const src = '/blog/img/' + name, kind = isImage(src) && kinds.find(k => name.endsWith('.' + k[0])), r = kind && await read('blog/img/' + name);
  if (!r) return new Response('not here', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(r.bytes, { headers: { 'content-type': kind[1], 'cache-control': 'public, max-age=31536000, immutable', 'vercel-cache-tag': 'photos-' + name.split('-')[0], 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } });
}

async function pages(slug) {
  const posts = live((await index()).value.posts);
  if (!slug) return html(list(posts));
  const at = posts.findIndex(p => p.slug === slug), found = at >= 0 && (await open(posts[at].id))?.value;
  if (!found?.live) return html(missing(), 404);
  return html(article({ ...found.live, id: found.id, slug, publishedAt: found.publishedAt }, posts.length > 1 ? posts[(at + 1) % posts.length] : null));
}

async function handle(request) {
  const url = new URL(request.url), path = (url.searchParams.get('path') || '').replace(/^\/+|\/+$/g, '');
  try {
    if (path.startsWith('api/')) return await api(request, path.slice(4), url);
    if (!['GET', 'HEAD'].includes(request.method)) return fail(405, 'not allowed.');
    if (path.startsWith('img/')) return await photo(path.slice(4));
    return await pages(path);
  } catch (e) {
    if (e instanceof Conflict) return fail(409, 'this post was changed somewhere else.');
    console.error(e); return path.startsWith('api/') ? fail(500, 'something broke at my end. your writing’s still on this device.') : new Response('something broke. try again in a minute.', { status: 500, headers: { 'cache-control': 'no-store' } });
  }
}
export default { fetch: handle };
