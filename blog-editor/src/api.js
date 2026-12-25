export class ApiError extends Error { constructor(status, data) { super(data?.error || 'that didn’t work. check your connection.'); this.status = status; this.data = data || {}; } }

async function ask(path, options) {
  let r; try { r = await fetch('/blog/api/' + path, { credentials: 'same-origin', ...options }); } catch { throw new ApiError(0); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, data);
  return data;
}
export const get = path => ask(path);
export const post = (path, body = {}, more) => ask(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...more });

const canvas = (img, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); return c; };
const blob = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new ApiError(0, { error: 'your browser couldn’t read that photo.' })), type, q));
const seeThrough = c => { const s = canvas(c, 64, 64).getContext('2d').getImageData(0, 0, 64, 64).data; for (let i = 3; i < s.length; i += 4) if (s[i] < 250) return true; return false; };
const LIMIT = 4.2e6;

async function shrink(img, w, h, long, alpha) {
  for (let q = .9, k = Math.min(1, long / Math.max(w, h)); ; q -= .07) {
    const c = canvas(img, Math.round(w * k), Math.round(h * k));
    const b = alpha ? await blob(c, 'image/webp', .92) : await blob(c, 'image/jpeg', q);
    if (b.size <= LIMIT) return { blob: b, w: c.width, h: c.height };
    if (alpha || q < .6) { k *= .8; q = .9; }
  }
}

// photos are resized here before they leave the device. redrawing them also drops location data from the file
export async function upload(id, file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode().catch(() => { throw new ApiError(0, { error: /hei[cf]/i.test(file.type + file.name) ? 'this browser can’t open heic photos. upload it from your iphone or in safari, or export it as a jpg.' : 'your browser couldn’t open that photo.' }); });
    const w = img.naturalWidth, h = img.naturalHeight, send = (b, q = '') => ask(`image?id=${id}${q}`, { method: 'POST', body: b, headers: { 'content-type': 'application/octet-stream' } });
    if (file.type === 'image/gif') {
      if (file.size > LIMIT) throw new ApiError(413, { error: 'that gif’s over 4mb. make it smaller first.' });
      return { ...await send(file), w, h, small: 0 };
    }
    const alpha = file.type !== 'image/jpeg' && seeThrough(img), big = await shrink(img, w, h, 2600, alpha), { src } = await send(big.blob);
    let small = 0;
    if (big.w > 1300) { const s = await shrink(img, w, h, Math.round(1000 * Math.max(1, h / w)), alpha); if (s.blob.type === big.blob.type) { await send(s.blob, '&of=' + encodeURIComponent(src)); small = s.w; } }
    return { src, w: big.w, h: big.h, small };
  } finally { URL.revokeObjectURL(url); }
}
