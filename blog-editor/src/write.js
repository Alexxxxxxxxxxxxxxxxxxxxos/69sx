import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { ApiError, get, post, upload } from './api.js';
import { Big, Photo, el, grow, hold, pending } from './nodes.js';

const app = document.getElementById('app'), today = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase();
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => (b % 36).toString(36)).join('');
const btn = (text, onclick, more = {}) => el('button', { type: 'button', textContent: text, onclick, ...more });
const mine = { get: id => { try { return JSON.parse(localStorage.getItem('draft:' + id)); } catch { return null; } }, set: (id, v) => { try { localStorage.setItem('draft:' + id, JSON.stringify(v)); return true; } catch { return false; } }, drop: id => { try { localStorage.removeItem('draft:' + id); } catch {} },
  all: () => { try { return Object.keys(localStorage).filter(k => k.startsWith('draft:')).map(k => k.slice(6)); } catch { return []; } } };
let leave = async () => {};
const by = (() => { try { return sessionStorage.by ||= newId(); } catch { return newId(); } })();

function sheet(build) {
  return new Promise(done => {
    const d = el('dialog', { className: 'sheet' }), end = v => { d._v = v; d.close(); };
    d.append(...[build(end, d)].flat()); d.onclose = () => { d.remove(); done(d._v); };
    document.body.append(d); d.showModal();
  });
}
const confirm_ = (title, text, yes, no = 'cancel') => sheet(end => [el('h2', { textContent: title }), el('p', { textContent: text }), el('div', { className: 'acts' }, btn(yes, () => end(true), { className: 'solid' }), btn(no, () => end(false)))]);
const tell = (title, text) => sheet(end => [el('h2', { textContent: title }), el('p', { textContent: text }), el('div', { className: 'acts' }, btn('ok', () => end(), { className: 'solid' }))]);

function passwordForm({ fresh, label, go }) {
  const pass = el('input', { type: 'password', name: 'password', required: true, autocomplete: fresh ? 'new-password' : 'current-password', minLength: fresh ? 10 : 1 });
  const oops = el('p', { className: 'oops', attrs: { role: 'alert' } }), send = el('button', { className: 'solid', textContent: label });
  const f = el('form', {}, el('input', { type: 'text', name: 'username', value: 'alex', autocomplete: 'username', hidden: true }), el('label', {}, fresh ? '10 characters or more' : 'password', pass), oops, send);
  f.onsubmit = async e => { e.preventDefault(); send.disabled = true; oops.textContent = ''; try { await go(pass.value); } catch (x) { oops.textContent = x.message; pass.select(); } finally { send.disabled = false; } };
  return f;
}

function gate(setup) {
  const code = new URLSearchParams(location.hash.slice(1)).get('setup');
  const say = setup ? code ? 'pick a password. it’s the only way in.' : 'this needs your setup link first.' : 'it’s you, right?';
  app.replaceChildren(el('main', { className: 'gate' }, el('h1', { className: 'line', textContent: say }),
    setup && !code ? '' : passwordForm({ fresh: setup, label: setup ? 'set it and start writing' : 'sign in', go: async p => { await post(setup ? 'setup' : 'login', setup ? { code, password: p } : { password: p }); history.replaceState(null, '', '/write'); await start(); } })));
  app.querySelector('input[type=password]')?.focus();
}
const signInAgain = () => sheet(end => [el('h2', { textContent: 'you’ve been signed out' }), el('p', { textContent: 'nothing’s lost, it’s saved on this device. sign in to carry on.' }), passwordForm({ label: 'sign in', go: async p => { await post('login', { password: p }); end(true); } })]);

const top = (left, ...right) => el('header', {}, el('div', { className: 'side' }, ...left), el('div', { className: 'side' }, ...right));

async function shelf() {
  document.title = 'write, alex gjinji';
  try { localStorage.setItem('not-a-visitor', '1'); } catch {}
  const { posts } = await get('posts'), known = new Set(posts.map(p => p.id));
  // anything written offline that never reached the site
  const strays = mine.all().filter(id => !known.has(id)).map(id => ({ id, v: mine.get(id) })).filter(x => x.v?.dirty && !x.v.rev && (x.v.draft.title || x.v.draft.body?.content?.length)).map(x => ({ id: x.id, title: x.v.draft.title, updatedAt: new Date(x.v.at).toISOString(), stray: true }));
  const pick = el('input', { type: 'file', accept: '.docx,.txt,.md,.markdown,.html,.htm', hidden: true, onchange: async () => {
    const f = pick.files[0]; if (!f) return; open_.textContent = 'opening…';
    try { const { readFile } = await import('./import.js'); const r = await readFile(f), id = newId(); opened = id; history.pushState(null, '', '#' + id); await desk(id, r); if (r.lost) await tell('a few pictures didn’t come across', `${r.lost} of them only existed as links. add them again with the photo button.`); }
    catch (e) { open_.textContent = 'open a file'; await tell('couldn’t open that', e.message); } } });
  const open_ = btn('open a file', () => pick.click());
  const row = p => el('li', {},
    btn(p.title || p.live?.title || 'untitled', () => { location.hash = p.id; }, { className: 'name' }),
    p.stray ? '' : el('div', { className: 'does' }, p.live && btn('take down', async () => {
      if (!await confirm_(`take “${p.live.title}” off your site?`, 'it goes back to being a draft. nothing gets deleted.', 'take it down')) return;
      try { await post('unpublish', { id: p.id }); await shelf(); } catch (e) { await tell('it’s still up', e.message); } }), btn('delete', async () => {
      if (!await confirm_(`delete “${p.title || 'untitled'}”?`, p.live ? 'it comes off your site straight away and its photos go too. you can’t undo this.' : 'the draft and its photos go for good. you can’t undo this.', 'delete it', 'keep it')) return;
      try { await post('delete', { id: p.id }); mine.drop(p.id); await shelf(); } catch (e) { await tell('it’s still there', e.message); } })),
    el('p', { className: 'is' }, p.stray ? 'only on this device so far' : p.live ? el('a', { href: '/blog/' + p.slug, textContent: p.changed ? 'live, with changes you haven’t published' : 'live' }) : 'last touched', `${p.stray || p.live ? ',' : ''} ${today(p.updatedAt)}`));
  const newest = [...strays, ...posts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), group = (name, ps) => ps.length ? el('section', {}, el('h2', { textContent: `${name}, ${ps.length}` }), el('ul', { className: 'mine' }, ...ps.map(row))) : '';
  app.replaceChildren(top([el('a', { href: '/', textContent: 'alex gjinji' })], el('a', { href: 'https://vercel.com/sas-projects-95ee04bd/69sx-f9ep/analytics', target: '_blank', rel: 'noopener', textContent: 'views' }), el('a', { href: '/blog', textContent: 'see the blog' }), btn('sign out', async () => { await post('logout'); gate(false); })),
    el('main', { className: 'shelf-list' }, el('h1', { className: 'sr', textContent: 'your posts' }), el('div', { className: 'start' }, btn('write something new', () => { location.hash = newId(); }, { className: 'solid' }), open_, pick),
      group('drafts', newest.filter(p => !p.live)), group('published', newest.filter(p => p.live)), newest.length ? '' : el('p', { className: 'line', textContent: 'nothing written yet.' })));
  scrollTo(0, 0);
}

async function desk(id, imported) {
  let server = null;
  if (!imported) try { server = await get('post?id=' + id); } catch (e) { if (e.status !== 404) { if (!mine.get(id)) throw e; } }
  let rev = server?.rev || 0, info = { slug: server?.slug, live: !!server?.live, changed: server?.changed, publishedAt: server?.publishedAt };
  let draft = server?.draft || { title: imported?.title || '', intro: '', cover: null, body: null };
  const kept = !imported && mine.get(id);
  if (kept?.dirty && server && JSON.stringify(kept.draft) === JSON.stringify(server.draft)) mine.drop(id);
  else if (kept?.dirty) {
    if (kept.rev === rev || !server || server.by === kept.by) { draft = kept.draft; if (!server) rev = kept.rev || 0; }
    else if (await confirm_('two versions of this post', `there’s one on this device from ${new Date(kept.at).toLocaleString('en-GB')}, and a newer one saved from somewhere else.`, 'use this device’s', 'use the newer one')) draft = kept.draft;
    else mine.drop(id);
  }
  let cover = draft.cover, dirty = !!(kept?.dirty && mine.get(id)) || !!imported, saving = null, lastSave = 0, timer = 0, localTimer = 0, closed = false;

  const status = el('span', { id: 'status', attrs: { role: 'status' } }), say = t => { status.textContent = t; };
  const title = el('textarea', { className: 'line', rows: 1, value: draft.title, placeholder: 'your title', maxLength: 300, attrs: { 'aria-label': 'title' } });
  const intro = el('textarea', { className: 'intro', rows: 1, value: draft.intro, placeholder: 'a line or two to pull people in', maxLength: 600, attrs: { 'aria-label': 'intro' } });
  const coverBox = el('div'), page = el('div');
  const editor = new Editor({
    element: page, content: imported ? imported.html : draft.body || '',
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['mailto'] } }), TableKit.configure({ table: { resizable: false } }), Big,
      Photo.configure({ postId: () => id, settled: () => touched(), trouble: e => { if (e.status === 401) signInAgain(); } }),
      Placeholder.configure({ showOnlyCurrent: true, placeholder: ({ node }) => ({ big: 'the line you want them to remember', heading: 'heading' })[node.type.name] || 'start writing' })],
    editorProps: {
      attributes: { class: 'body', 'aria-label': 'your post', spellcheck: 'true', autocapitalize: 'sentences' },
      handlePaste: (v, e) => photos([...(e.clipboardData?.files || [])], null, !!e.clipboardData?.getData('text/html') && !!e.clipboardData?.getData('text/plain')),
      handleDrop: (v, e, s, moved) => !moved && photos([...(e.dataTransfer?.files || [])], v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos),
    },
    onUpdate: () => touched(), onTransaction: () => light(),
  });
  function photos(files, pos, skip) {
    const pics = skip ? [] : files.filter(f => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name)); if (!pics.length) return false;
    Promise.all(pics.map(async f => { const up = hold(f), i = new Image(); i.src = pending.get(up).url; await i.decode().catch(() => {}); return { type: 'photo', attrs: { up, w: i.naturalWidth || 3, h: i.naturalHeight || 2 } }; }))
      .then(nodes => { const c = editor.chain().focus(); (pos == null ? c.insertContent(nodes) : c.insertContentAt(pos, nodes)).run(); });
    return true;
  }

  const finished = d => { const walk = n => n.content ? { ...n, content: n.content.filter(c => !(c.type === 'photo' && !c.attrs.src)).map(walk) } : n; return walk(d); };
  const strip = d => JSON.parse(JSON.stringify(d, (k, v) => k === 'up' ? undefined : v));
  const current = () => ({ title: title.value.replace(/\s+/g, ' ').trim(), intro: intro.value.replace(/\s+/g, ' ').trim(), cover, body: strip(finished(editor.getJSON())) });
  const waiting = () => { let n = 0; editor.state.doc.descendants(x => { if (x.type.name === 'photo' && x.attrs.up) n++; }); return n; };
  const blank = d => !d.title && !d.intro && !d.cover && !(d.body.content || []).some(n => n.content || n.type !== 'paragraph');
  const keepHere = () => { clearTimeout(localTimer); if (dirty) return mine.set(id, { rev, by, at: Date.now(), dirty: true, draft: current() }); };
  function touched() { dirty = true; say('writing'); clearTimeout(localTimer); localTimer = setTimeout(() => { if (keepHere() && !waiting()) say('saved locally'); }, 400); clearTimeout(timer); timer = setTimeout(save, Math.max(8000, 45000 - (Date.now() - lastSave))); buttons(); }  // every keystroke is kept here, the site gets a copy when you pause

  async function save(path = 'save', more = {}, quick) {
    clearTimeout(timer); while (saving) await saving.catch(() => {});
    if (path === 'save' && !dirty) return true;
    const d = current(); if (path === 'save' && blank(d) && !rev) return true;
    keepHere(); dirty = false; say(path === 'save' ? 'saving' : 'publishing');
    const body = { id, rev, by, draft: d, ...more };
    lastSave = Date.now(); saving = post(path, body, quick && JSON.stringify(body).length < 60000 ? { keepalive: true } : {}); buttons();
    try {
      const r = await saving; rev = r.rev; info = r; if (!dirty) { mine.drop(id); say(waiting() ? 'uploading photos' : r.live && !r.changed ? 'live' : 'saved'); } else keepHere(); buttons(); return r;
    } catch (e) {
      dirty = true; keepHere(); say(e.status === 0 ? 'offline, kept here' : 'not sent, kept here');
      if (closed) return false;
      if (e.status === 401) { saving = null; if (await signInAgain()) return save(path, more); }
      else if (e.status === 409 && e.data.rev !== undefined) {
        saving = null;
        if (await confirm_('this post changed somewhere else', 'it was saved from another tab or device after you opened it here.', 'keep what’s here', 'load the other one')) { rev = e.data.rev; return save(path, more); }
        dirty = false; mine.drop(id); await desk(id); return false;
      } else if (path !== 'save') throw e; else timer = setTimeout(save, 20000);
      return false;
    } finally { saving = null; if (!closed) buttons(); }
  }

  async function publish() {
    if (waiting()) return tell('photos are still uploading', 'give them a second, or remove any that failed, then publish.');
    if (!title.value.trim()) { title.focus(); return tell('it needs a title first', 'that’s what shows on your blog page.'); }
    let more = {};
    if (!info.live) {
      const guess = title.value.normalize('NFKD').replace(/[\u0300-\u036f’'‘]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
      more = await sheet(end => {
        const link = el('input', { value: info.slug || guess, disabled: !!info.slug, autocapitalize: 'none', spellcheck: false, required: true }), date = el('input', { type: 'date', value: new Date(info.publishedAt || Date.now()).toLocaleDateString('en-CA'), required: true });
        const f = el('form', {}, el('label', {}, `link: ${location.host}/blog/`, link), el('label', {}, 'date', date), el('div', { className: 'acts' }, el('button', { className: 'solid', textContent: 'publish' }), btn('not yet', () => end(null))));
        f.onsubmit = e => { e.preventDefault(); const same = date.value === new Date().toLocaleDateString('en-CA'); end({ slug: link.value, date: same ? new Date().toISOString() : date.value + 'T12:00:00Z' }); };
        return [el('h2', { textContent: 'put it on your site?' }), el('p', { textContent: 'anyone can read it once it’s published. you can take it down whenever.' }), f];
      });
      if (!more) return;
    }
    try {
      const r = await save('publish', more); if (!r) return;
      const url = `${location.origin}/blog/${r.slug}`;
      await sheet(end => { const c = btn('copy the link', async () => { try { await navigator.clipboard.writeText(url); c.textContent = 'copied'; } catch { c.textContent = url; } }); return [el('h2', { textContent: 'it’s live.' }), el('div', { className: 'acts' }, el('a', { href: url, className: 'solid', textContent: 'read it' }), c, btn('keep writing', () => end()))]; });
    } catch (e) { await tell('it didn’t publish', e.message + ' your writing’s safe.'); }
  }

  const go = btn('publish', publish, { className: 'solid' });
  const draftBtn = btn('save draft', () => save());
  function buttons() { draftBtn.textContent = saving ? 'saving' : dirty || !rev ? 'save draft' : 'draft saved'; draftBtn.hidden = info.live && !info.changed && !dirty; draftBtn.disabled = !dirty || !!saving; const same = info.live && !info.changed && !dirty; go.textContent = info.live ? 'update' : 'publish'; go.disabled = same; }

  const pickCover = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = pickCover.files[0]; pickCover.value = ''; if (!f) return; coverBox.firstChild.textContent = 'uploading…';
    try { cover = { ...await upload(id, f), alt: '', caption: '' }; touched(); } catch (e) { await tell('that photo didn’t upload', e.message); } drawCover(); } });
  function drawCover() {
    if (!cover) return coverBox.replaceChildren(btn('add a cover photo', () => pickCover.click(), { className: 'add-cover' }));
    const area = (k, placeholder) => { const t = el('textarea', { rows: 1, placeholder, value: cover[k] || '', attrs: { 'aria-label': placeholder }, oninput: () => { grow(t); cover = { ...cover, [k]: t.value }; touched(); } }); return t; };
    const fig = el('figure', { className: 'photo wide cover' }, el('img', { src: cover.src, alt: cover.alt }), area('caption', 'caption, if it needs one'), area('alt', 'describe it for people who can’t see it'),
      el('div', { className: 'tools' }, btn('change', () => pickCover.click()), btn('remove', () => { cover = null; touched(); drawCover(); })));
    fig.style.setProperty('--r', `${cover.w}/${cover.h}`); coverBox.replaceChildren(fig);
  }

  const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { photos([...pick.files]); pick.value = ''; } });
  const askLink = async () => {
    const had = editor.getAttributes('link').href || '', empty = editor.state.selection.empty && !had;
    const r = await sheet(end => { const u = el('input', { value: had, placeholder: 'example.com', inputMode: 'url', autocapitalize: 'none', required: true }), f = el('form', {}, el('label', {}, 'where does it go?', u), el('div', { className: 'acts' }, el('button', { className: 'solid', textContent: 'link it' }), had ? btn('remove the link', () => end('')) : '', btn('cancel', () => end())));
      f.onsubmit = e => { e.preventDefault(); let v = u.value.trim(); if (/^[^\s@/:]+@[^\s@]+$/.test(v)) v = 'mailto:' + v; else if (!/^(https?:|mailto:|\/|#)/i.test(v)) v = 'https://' + v; end(v); }; return [el('h2', { textContent: 'link' }), f]; });
    if (r === undefined) return; const c = editor.chain().focus();
    if (r === '') c.extendMarkRange('link').unsetLink().run(); else if (empty) c.insertContent({ type: 'text', text: r.replace(/^(https?:\/\/|mailto:)/, ''), marks: [{ type: 'link', attrs: { href: r } }] }).run(); else c.extendMarkRange('link').setLink({ href: r }).run();
  };
  const run = f => () => f(editor.chain().focus()).run(), T = [
    ['text', run(c => c.clearNodes()), () => editor.isActive('paragraph') && !editor.isActive('bulletList') && !editor.isActive('orderedList') && !editor.isActive('blockquote') && !editor.isActive('table')],
    ['heading', run(c => c.toggleHeading({ level: 2 })), () => editor.isActive('heading', { level: 2 })], ['small heading', run(c => c.toggleHeading({ level: 3 })), () => editor.isActive('heading', { level: 3 })],
    ['big line', run(c => c.toggleNode('big', 'paragraph')), () => editor.isActive('big')], 0,
    ['bold', run(c => c.toggleBold()), () => editor.isActive('bold')], ['italic', run(c => c.toggleItalic()), () => editor.isActive('italic')], ['link', askLink, () => editor.isActive('link')], 0,
    ['photo', () => pick.click()], ['quote', run(c => c.toggleBlockquote()), () => editor.isActive('blockquote')], ['list', run(c => c.toggleBulletList()), () => editor.isActive('bulletList')], ['numbers', run(c => c.toggleOrderedList()), () => editor.isActive('orderedList')],
    ['table', run(c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })), null, () => !editor.isActive('table')], ['break', run(c => c.setHorizontalRule())], 0,
    ['+ row', run(c => c.addRowAfter()), null, () => editor.isActive('table')], ['+ column', run(c => c.addColumnAfter()), null, () => editor.isActive('table')], ['− row', run(c => c.deleteRow()), null, () => editor.isActive('table')], ['− column', run(c => c.deleteColumn()), null, () => editor.isActive('table')], ['delete table', run(c => c.deleteTable()), null, () => editor.isActive('table')],
    ['undo', run(c => c.undo())], ['redo', run(c => c.redo())]];
  const bar = el('div', { id: 'bar', attrs: { role: 'toolbar', 'aria-label': 'writing tools' } }, ...T.map(t => t ? (t.b = btn(t[0], t[1], { onmousedown: e => e.preventDefault() })) : el('i')));
  let lit = 0; function light() { lit ||= requestAnimationFrame(() => { lit = 0; if (closed) return; T.forEach(t => { if (!t) return; if (t[2]) t.b.setAttribute('aria-pressed', t[2]()); if (t[3]) t.b.hidden = !t[3](); }); }); }

  [title, intro].forEach(t => { t.oninput = () => { grow(t); touched(); }; t.onkeydown = e => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if (t === title) intro.focus(); else { editor.view.focus(); editor.commands.setTextSelection(1); } }; });
  document.title = `${draft.title || 'new post'}, write`;
  const main = el('main', {}, el('div', { className: 'sheet-top' }, title, intro), coverBox, pickCover, pick, page);
  app.replaceChildren(top([btn('all posts', () => { location.hash = ''; }), status], draftBtn, go), bar, main);
  drawCover(); buttons(); light(); say(dirty ? 'kept here' : info.live ? info.changed ? 'saved, not published' : 'live' : rev ? 'saved' : '');
  const fit = () => app.querySelectorAll('textarea').forEach(grow); requestAnimationFrame(fit); document.fonts?.ready.then(fit);
  scrollTo(0, 0); if (!draft.title) title.focus(); if (dirty) timer = setTimeout(save, 1500);

  const vv = window.visualViewport, lift = () => bar.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px');
  const hide = () => { if (document.visibilityState === 'hidden') { keepHere(); if (dirty) save('save', {}, true); } }, stop = e => { keepHere(); if (dirty || waiting()) e.preventDefault(); }, keys = e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } };
  vv?.addEventListener('resize', lift); vv?.addEventListener('scroll', lift); addEventListener('resize', fit); document.addEventListener('visibilitychange', hide); addEventListener('beforeunload', stop); addEventListener('keydown', keys);
  leave = async () => { keepHere(); if (dirty) await save(); closed = true; clearTimeout(timer); clearTimeout(localTimer); vv?.removeEventListener('resize', lift); vv?.removeEventListener('scroll', lift); removeEventListener('resize', fit); document.removeEventListener('visibilitychange', hide); removeEventListener('beforeunload', stop); removeEventListener('keydown', keys); editor.destroy(); leave = async () => {}; };
  opened = id;
}

let opened = '';
async function route() {
  const id = /^#[a-z0-9]{8,20}$/.test(location.hash) ? location.hash.slice(1) : '';
  if (id && id === opened) return; await leave(); opened = '';
  try { await (id ? desk(id) : shelf()); } catch (e) { if (e.status === 401) return start(); app.replaceChildren(el('main', { className: 'gate' }, el('h1', { className: 'line', textContent: 'can’t reach your posts right now.' }), el('p', { textContent: e.message }), btn('try again', () => route(), { className: 'solid' }))); }
}
async function start() {
  try { const s = await get('session'); if (!s.in) return gate(s.setup); } catch (e) { app.replaceChildren(el('main', { className: 'gate' }, el('h1', { className: 'line', textContent: 'can’t reach the site right now.' }), btn('try again', () => start(), { className: 'solid' }))); return; }
  opened = '-'; await route();
}
addEventListener('hashchange', () => { if (!location.hash.startsWith('#setup')) route(); });
start();
