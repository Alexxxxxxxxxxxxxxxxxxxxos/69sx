// turns a saved post into html. every tag is written here, so nothing in a post can add its own markup.
export const SITE = 'https://www.69sx.com';
const V = '2';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const isImage = s => typeof s === 'string' && /^\/blog\/img\/[a-z0-9-]+\.(jpg|png|webp|gif)$/.test(s);
const small = src => src.replace(/(\.\w+)$/, '-s$1');
const link = h => typeof h === 'string' && /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(h.trim()) ? h.trim() : null;
const num = (v, max = 20000) => Math.min(max, Math.max(1, Math.round(+v) || 1));

export function image(p, { sizes = '100vw', eager = false, alt = p.alt } = {}) {
  const w = num(p.w), h = num(p.h);
  const set = p.small ? ` srcset="${small(p.src)} ${num(p.small)}w, ${p.src} ${w}w" sizes="${sizes}"` : '';
  return `<img src="${p.src}"${set} width="${w}" height="${h}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
}

const marks = { bold: 'strong', italic: 'em', strike: 's', underline: 'u', code: 'code' };
function text(n) {
  let out = esc(n.text);
  for (const m of n.marks || []) {
    if (marks[m.type]) out = `<${marks[m.type]}>${out}</${marks[m.type]}>`;
    else if (m.type === 'link') { const h = link(m.attrs?.href); if (h) out = `<a href="${esc(h)}"${/^https?:/i.test(h) ? ' rel="noopener"' : ''}>${out}</a>`; }
  }
  return out;
}

const all = (n, d) => (n.content || []).map(c => node(c, d + 1)).join('');
const wrap = (tag, n, d, attr = '') => `<${tag}${attr}>${all(n, d)}</${tag}>`;
function node(n, d = 0) {
  if (!n || d > 40) return '';
  switch (n.type) {
    case 'text': return text(n);
    case 'hardBreak': return '<br>';
    case 'paragraph': return n.content?.length ? wrap('p', n, d) : d > 1 ? '<p></p>' : '';
    case 'heading': return n.content?.length ? wrap(n.attrs?.level === 3 ? 'h3' : 'h2', n, d) : '';
    case 'big': return n.content?.length ? wrap('p', n, d, ' class="big line"') : '';
    case 'blockquote': return wrap('blockquote', n, d);
    case 'bulletList': return wrap('ul', n, d);
    case 'orderedList': return wrap('ol', n, d, n.attrs?.start > 1 ? ` start="${num(n.attrs.start)}"` : '');
    case 'listItem': return wrap('li', n, d);
    case 'codeBlock': return `<pre><code>${esc((n.content || []).map(c => c.text || '').join(''))}</code></pre>`;
    case 'horizontalRule': return '<hr>';
    case 'table': return `<div class="table" tabindex="0" role="region" aria-label="table">${wrap('table', n, d)}</div>`;
    case 'tableRow': return wrap('tr', n, d);
    case 'tableHeader': case 'tableCell': {
      const span = (k, v) => v > 1 ? ` ${k}="${num(v, 50)}"` : '';
      return wrap(n.type === 'tableCell' ? 'td' : 'th', n, d, span('colspan', n.attrs?.colspan) + span('rowspan', n.attrs?.rowspan));
    }
    case 'photo': {
      const a = n.attrs || {}; if (!isImage(a.src)) return '';
      const size = ['wide', 'full'].includes(a.size) ? a.size : 'column';
      return `<figure class="photo ${size}" style="--r:${num(a.w)}/${num(a.h)}">${image(a, { sizes: size === 'column' ? '(max-width:760px) 100vw, 700px' : '100vw' })}${a.caption ? `<figcaption>${esc(a.caption)}</figcaption>` : ''}</figure>`;
    }
    default: return '';
  }
}
export const body = doc => all(doc || {}, 0);

export function words(doc) {
  let s = ''; (function walk(n) { if (n?.text) s += n.text; else { s += ' '; (n?.content || []).forEach(walk); } })(doc);
  return (s.match(/\S+/g) || []).length;
}
export function images(doc) {
  const out = []; (function walk(n) { if (n?.type === 'photo' && isImage(n.attrs?.src)) out.push(n.attrs); (n?.content || []).forEach(walk); })(doc);
  return out;
}

const day = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }).toLowerCase();
const when = iso => `<time datetime="${esc(iso)}">${day(iso)}</time>`;

function page({ title, desc, path, img, main, post, index = true }) {
  const pic = SITE + (img ? img.src : '/assets/preview.jpg');
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#ffffff">${index ? `
<link rel="canonical" href="${SITE}${esc(path)}">` : `
<meta name="robots" content="noindex">`}
<meta property="og:type" content="${post ? 'article' : 'website'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${esc(path)}">
<meta property="og:image" content="${pic}">
<meta property="og:image:width" content="${img ? num(img.w) : 1200}">
<meta property="og:image:height" content="${img ? num(img.h) : 630}">${post ? `
<meta property="article:published_time" content="${esc(post.publishedAt)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="/assets/icon-180.png">
<link rel="preload" href="/fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/blog.css?${V}">
<script src="/blog.js?${V}" defer></script>
</head>
<body class="blog">
<header><a href="/">alex gjinji</a><nav aria-label="sections"><a href="/blog"${path === '/blog' ? ' aria-current="page"' : ''}>blog</a><a href="/#future">future</a><a href="/#contact">contact</a></nav></header>
${main}
</body>
</html>
`;
}

// the cover sits inside the title like a word, and opens up when the post does
function headline(p, tag, id) {
  const w = String(p.title || 'untitled').trim().split(/\s+/), at = Math.floor(w.length / 2);
  const pic = p.cover && isImage(p.cover.src) ? `<span class="peek" style="--r:${num(p.cover.w)}/${num(p.cover.h)};view-transition-name:cover-${id}">${image(p.cover, { sizes: '180px', alt: '' })}</span> ` : '';
  return `<${tag} class="line">${esc(w.slice(0, at).join(' '))}${at ? ' ' : ''}${pic}${esc(w.slice(at).join(' '))}</${tag}>`;
}

export function list(posts) {
  const main = posts.length
    ? posts.map(p => `<article class="entry"><a href="/blog/${p.slug}">${headline(p, 'h2', p.id)}</a>${p.intro ? `<p class="intro">${esc(p.intro)}</p>` : ''}<p>${when(p.publishedAt)}</p></article>`).join('\n')
    : '<p class="line empty">nothing here yet. give me a minute.</p>';
  return page({ title: 'blog, alex gjinji', desc: 'writing by alex gjinji.', path: '/blog', main: `<main class="list">\n<h1 class="sr">blog</h1>\n${main}\n</main>` });
}

export function article(p, next) {
  const mins = Math.max(1, Math.round(words(p.body) / 230)), cover = p.cover && isImage(p.cover.src) ? p.cover : null;
  const end = next
    ? `<section class="end"><p>read this next</p><a href="/blog/${next.slug}">${headline(next, 'h2', next.id)}</a></section>`
    : `<section class="end"><p class="line">that’s the end. there’s more of me on the <a href="/">front page</a>.</p></section>`;
  return page({
    title: p.title, desc: p.intro || `by alex gjinji, ${day(p.publishedAt)}.`, path: '/blog/' + p.slug, img: cover, post: p,
    main: `<main>
<article class="post">
<div class="opener"><h1 class="line">${esc(p.title)}</h1>${p.intro ? `<p class="intro">${esc(p.intro)}</p>` : ''}<p>by alex gjinji, ${when(p.publishedAt)}. ${mins} minute read.</p></div>
${cover ? `<figure class="photo wide cover" style="--r:${num(cover.w)}/${num(cover.h)}"><div style="view-transition-name:cover-${p.id}">${image(cover, { eager: true })}</div>${cover.caption ? `<figcaption>${esc(cover.caption)}</figcaption>` : ''}</figure>` : ''}
<div class="body">${body(p.body)}</div>
</article>
${end}
</main>`,
  });
}

export const missing = () => page({ title: 'not here, alex gjinji', desc: 'this page isn’t here.', path: '/blog', index: false,
  main: '<main class="list"><h1 class="line empty">this one’s not here. try the <a href="/blog">blog</a>.</h1></main>' });
