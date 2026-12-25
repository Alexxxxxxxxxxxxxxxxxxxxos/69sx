// count visits with vercel's cookieless analytics. signing in on /write marks a browser as alex's, and it isn't counted
(() => {
  try { if (localStorage.getItem('not-a-visitor')) return; } catch {}
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  const s = document.createElement('script'); s.src = '/_vercel/insights/script.js'; s.defer = true; document.head.append(s);
})();

// big lines fill in as you read down to them, like the front page
(() => {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const clamp = v => Math.min(1, Math.max(0, v)), lines = [];
  const split = el => {
    const out = [];
    (function walk(n) {
      [...n.childNodes].forEach(c => {
        if (c.nodeType === 3) {
          const f = document.createDocumentFragment();
          c.data.split(/(\s+)/).forEach(t => {
            if (!t) return; if (!t.trim()) { f.append(' '); return; }
            const s = document.createElement('span'); s.className = 'w'; s.textContent = t; out.push(s); f.append(s);
          });
          c.replaceWith(f);
        } else if (c.nodeType === 1 && !c.matches('.peek')) walk(c);
      });
    })(el);
    return out;
  };
  // titles you came to read are already filled. everything else waits for you
  document.querySelectorAll('.entry .line, .body .big, .end .line').forEach(el => lines.push({ el, words: split(el) }));
  const measure = () => lines.forEach(l => { const r = l.el.getBoundingClientRect(); l.top = r.top + scrollY; l.h = r.height; });
  let queued = 0;
  const draw = () => {
    queued = 0; const H = innerHeight, room = document.documentElement.scrollHeight - H;
    lines.forEach(l => {
      // near the end of the page there's less scroll left, so finish by the time you run out
      const from = Math.min(l.top - H * .88, room - H * .1), to = Math.min(l.top + l.h - H * .55, room - 4);
      const p = l.top + l.h < H ? 1 : clamp((scrollY - from) / Math.max(1, to - from));
      const at = p * (l.words.length + 3);
      l.words.forEach((w, i) => { const v = clamp((at - i) / 3).toFixed(2); if (w._v !== v) { w._v = v; w.style.setProperty('--on', v); } });
    });
  };
  const ask = () => { queued ||= requestAnimationFrame(draw); };
  const again = () => { measure(); ask(); };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', again);
  if (window.ResizeObserver) new ResizeObserver(again).observe(document.body);
  if (document.fonts) document.fonts.ready.then(again);
  again();
})();
