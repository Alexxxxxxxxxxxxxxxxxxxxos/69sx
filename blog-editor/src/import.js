// word, markdown, plain text and web pages, turned into something the editor can open
import { hold } from './nodes.js';

const name = f => f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim();
export async function readFile(file) {
  const kind = file.name.split('.').pop().toLowerCase(); let html;
  if (kind === 'docx') { const m = (await import('mammoth/mammoth.browser.js')).default; html = (await m.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value; }
  else if (['md', 'markdown', 'txt'].includes(kind)) {
    const t = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (kind === 'txt') { const d = document.createElement('div'); t.split(/\n\s*\n/).forEach(p => { if (!p.trim()) return; const e = document.createElement('p'); p.trim().split('\n').forEach((l, i) => { if (i) e.append(document.createElement('br')); e.append(l); }); d.append(e); }); html = d.innerHTML; }
    else html = (await import('marked')).marked.parse(t, { async: false });
  } else if (['html', 'htm'].includes(kind)) html = await file.text();
  else throw new Error('i can open word (.docx), .txt, .md and .html files. for a pages or google doc, export it as word first.');

  const doc = new DOMParser().parseFromString(html, 'text/html'); let title = '', lost = 0;
  doc.querySelectorAll('script,style').forEach(e => e.remove());
  const h = doc.querySelector('h1'); if (h) { title = h.textContent.trim(); h.remove(); }
  doc.querySelectorAll('h1').forEach(e => { const r = doc.createElement('h2'); r.append(...e.childNodes); e.replaceWith(r); });
  for (const i of [...doc.querySelectorAll('img')]) {
    const src = i.getAttribute('src') || '', m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/s.exec(src);
    if (!m) { lost++; i.remove(); continue; }
    const f = new File([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], 'photo', { type: m[1] }), pic = new Image(), fig = doc.createElement('figure');
    pic.src = src; await pic.decode().catch(() => {});
    if (!pic.naturalWidth) { lost++; i.remove(); continue; }
    fig.dataset.up = hold(f); fig.dataset.w = pic.naturalWidth; fig.dataset.h = pic.naturalHeight; fig.dataset.alt = i.alt || '';
    const p = i.closest('p,h2,h3,li'); i.remove(); if (p) { p.after(fig); if (!p.textContent.trim() && !p.querySelector('img')) p.remove(); } else doc.body.append(fig);
  }
  return { title: title || name(file), html: doc.body.innerHTML, lost };
}
