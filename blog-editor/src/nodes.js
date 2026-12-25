import { Node, mergeAttributes } from '@tiptap/core';
import { upload } from './api.js';

export const el = (tag, props = {}, ...kids) => {
  const { dataset, attrs, ...rest } = props, n = Object.assign(document.createElement(tag), rest);
  Object.assign(n.dataset, dataset); for (const k in attrs) n.setAttribute(k, attrs[k]);
  n.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return n;
};
export const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };

export const Big = Node.create({
  name: 'big', group: 'block', content: 'inline*', defining: true,
  parseHTML: () => [{ tag: 'p.big', priority: 60 }], renderHTML: ({ HTMLAttributes }) => ['p', mergeAttributes(HTMLAttributes, { class: 'big line' }), 0],
  addKeyboardShortcuts() { return { Enter: ({ editor }) => editor.isActive('big') && editor.state.selection.empty && editor.state.selection.$from.parentOffset === editor.state.selection.$from.parent.content.size && editor.chain().insertContentAt(editor.state.selection.$from.after(), { type: 'paragraph' }).focus(editor.state.selection.$from.after() + 1).run() }; },
});

// files that are still on their way up, by the temporary name the photo carries until it lands
export const pending = new Map();
let n = 0;
export const hold = file => { const key = `up-${Date.now()}-${n++}`; pending.set(key, { file, url: URL.createObjectURL(file) }); return key; };

const SIZES = [['column', 'with the text'], ['wide', 'wide'], ['full', 'edge to edge']];

export const Photo = Node.create({
  name: 'photo', group: 'block', atom: true, draggable: true, selectable: true,
  addOptions: () => ({ postId: () => '', settled: () => {}, trouble: () => {} }),
  addAttributes: () => Object.fromEntries(Object.entries({ src: null, w: 3, h: 2, small: 0, alt: '', caption: '', size: 'column', up: null }).map(([k, v]) => [k, { default: v, parseHTML: e => { const a = e.getAttribute('data-' + k); return a === null ? v : typeof v === 'number' ? +a || v : a; }, renderHTML: a => ({ ['data-' + k]: a[k] ?? '' }) }])),
  parseHTML: () => [{ tag: 'figure[data-src^="/blog/img/"]' }, { tag: 'figure[data-up^="up-"]', getAttrs: e => pending.has(e.dataset.up) && null }],
  renderHTML: ({ HTMLAttributes, node }) => ['figure', HTMLAttributes, ['img', { src: node.attrs.src || '' }]],
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const opt = this.options; let now = node;
      const set = attrs => { const pos = getPos(); if (typeof pos !== 'number') return; const cur = editor.state.doc.nodeAt(pos); if (cur) editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, null, { ...cur.attrs, ...attrs })); };
      const img = el('img', { draggable: false, alt: '' });
      const caption = el('textarea', { rows: 1, placeholder: 'caption, if it needs one', attrs: { 'aria-label': 'caption' } });
      const alt = el('textarea', { rows: 1, placeholder: 'describe it for people who can’t see it', attrs: { 'aria-label': 'description for people who can’t see the photo' } });
      const note = el('p', { hidden: true, attrs: { role: 'status' } });
      const sizes = SIZES.map(([k, label]) => el('button', { type: 'button', textContent: label, dataset: { k }, onclick: () => set({ size: k }) }));
      const again = el('button', { type: 'button', textContent: 'try again', hidden: true, onclick: () => send() });
      const gone = el('button', { type: 'button', textContent: 'remove', onclick: () => { const p = getPos(); editor.chain().deleteRange({ from: p, to: p + 1 }).focus().run(); } });
      const tools = el('div', { className: 'tools', hidden: true }, ...sizes, again, gone);
      const dom = el('figure', {}, img, note, caption, alt, tools);
      caption.oninput = () => { grow(caption); set({ caption: caption.value }); }; alt.oninput = () => { grow(alt); set({ alt: alt.value }); };
      let selected = false;
      const show = () => { const on = selected || dom.contains(document.activeElement); dom.classList.toggle('on', on); tools.hidden = !on && again.hidden; alt.hidden = !on; caption.hidden = !on && !now.attrs.caption; requestAnimationFrame(() => { grow(caption); grow(alt); }); };
      dom.addEventListener('focusin', show); dom.addEventListener('focusout', () => setTimeout(show, 0));
      const paint = () => {
        const a = now.attrs, wait = a.up && pending.get(a.up), src = a.src || wait?.url || '';
        dom.className = `photo ${a.size}${dom.classList.contains('on') ? ' on' : ''}${a.up ? ' busy' : ''}`; dom.style.setProperty('--r', `${a.w}/${a.h}`);
        if (img.getAttribute('src') !== src) img.src = src; img.alt = a.alt;
        if (caption.value !== a.caption) caption.value = a.caption; if (alt.value !== a.alt) alt.value = a.alt;
        sizes.forEach(b => b.setAttribute('aria-pressed', b.dataset.k === a.size));
      };
      const send = async () => {
        const key = now.attrs.up, wait = pending.get(key); if (!wait || wait.busy) return;
        wait.busy = true; wait.failed = false; again.hidden = true; note.hidden = false; note.textContent = 'uploading…'; show();
        try { const r = await upload(opt.postId(), wait.file); set({ ...r, up: null }); pending.delete(key); URL.revokeObjectURL(wait.url); note.hidden = true; opt.settled(); }
        catch (e) { wait.failed = true; note.textContent = e.message; again.hidden = false; show(); opt.trouble(e); }
        finally { wait.busy = false; }
      };
      paint(); show(); if (node.attrs.up) queueMicrotask(send);
      return {
        dom,
        update(next) { if (next.type.name !== 'photo') return false; now = next; paint(); return true; },
        selectNode() { selected = true; show(); }, deselectNode() { selected = false; show(); },
        stopEvent: e => e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement, ignoreMutation: () => true,
      };
    };
  },
});
