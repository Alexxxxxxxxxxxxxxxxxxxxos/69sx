'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const flow = document.documentElement.classList.contains('flow');
const mouse = matchMedia('(hover:hover) and (pointer:fine)').matches;

let tick = performance.now(), dt = .016, easy = 0, slow = 0, count = 0; // easy: 0 full detail, 1 and 2 lighter
function pace(ms) { if (ms > 120) return; slow += ms; if (++count < 50) return; const avg = slow / count; slow = count = 0; if (avg > 20.5 && easy < 2) { easy++; water?.size(); } }

/* photos retry by themselves if a phone drops the request */
$$('.colour').forEach(i => { let n = 0; i.addEventListener('error', () => { if (n++ < 4) setTimeout(() => { const a = i.srcset, b = i.src; i.removeAttribute('srcset'); i.removeAttribute('src'); i.srcset = a; i.src = b; }, 600 * n); }); });

addEventListener('load', () => { const q = $$('img[loading=lazy]'); const next = () => { const i = q.shift(); if (!i) return; const go = () => setTimeout(next, 30); const got = () => { i.decode?.().catch(() => {}); go(); }; if (i.complete && i.naturalWidth) return got(); i.addEventListener('load', got, { once: true }); i.addEventListener('error', go, { once: true }); i.loading = 'eager'; }; next(); next(); });

/* ---------- words ---------- */
function split(p) {
  const words = [];
  (function walk(node) {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const f = document.createDocumentFragment();
        n.data.split(/(\s+)/).forEach(t => { if (!t.trim()) { if (t) f.append(' '); return; } const s = document.createElement('span'); s.className = 'w'; s.textContent = t; words.push(s); f.append(s); });
        n.replaceWith(f);
      } else if (n.matches('.slot')) words.push(n);
      else walk(n);
    });
  })(p);
  return words;
}
const light = (words, p) => { const at = p * (words.length + 4); words.forEach((w, i) => { const v = clamp((at - i) / 4).toFixed(2); if (w._v !== v) { w._v = v; w.style.setProperty('--on', v); } }); };

/* ---------- dissolve patterns ---------- */
const TILES = [], REST = [], keep = [];
if (flow) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), S = 12; c.width = c.height = 8 * S;
  const b2 = (x, y) => (x / 2 + y * y * .75) % 1, b8 = (x, y) => b2(x >> 2, y >> 2) * .0625 + b2(x >> 1, y >> 1) * .25 + b2(x, y);
  for (let n = 0; n <= 16; n++) for (const [list, hit] of [[TILES, v => v < n / 16 - .001], [REST, v => v >= n / 16 - .001]]) {
    g.clearRect(0, 0, c.width, c.height);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (hit(b8(x, y))) g.fillRect(x * S, y * S, S + .5, S + .5);
    const u = c.toDataURL(); list.push(`url(${u})`); const i = new Image(); i.src = u; keep.push(i);
  }
}

/* ---------- water: on computers, the open photo is drawn as a liquid surface ---------- */
const water = (() => {
  if (!flow || !mouse || innerWidth < 760) return null;
  const c = document.createElement('canvas'); c.id = 'water'; c.setAttribute('aria-hidden', 'true');
  const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  gl.getExtension('OES_texture_float_linear');
  const V = '#version 300 es\nout vec2 q;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);q=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
  const H = '#version 300 es\nprecision highp float;in vec2 q;out vec4 o;';
  const prog = fs => {
    const p = gl.createProgram(); let ok = true;
    for (const [k, s] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, H + fs]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(h)); ok = false; } gl.attachShader(p, h); }
    gl.linkProgram(p); const u = {}; if (ok) for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u, ok };
  };
  const sim = prog(`uniform sampler2D t;uniform vec2 px;uniform vec4 drop;uniform float asp;
    void main(){vec4 s=texture(t,q);float a=(texture(t,q+vec2(px.x,0.)).r+texture(t,q-vec2(px.x,0.)).r+texture(t,q+vec2(0.,px.y)).r+texture(t,q-vec2(0.,px.y)).r)*.25;
    float v=(s.g+(a-s.r)*1.55)*.982, h=(s.r+v)*.996; vec2 d=(q-drop.xy)*vec2(asp,1.); h+=drop.z*exp(-dot(d,d)/(drop.w*drop.w)); o=vec4(h,v,0.,1.);}`);
  const show = prog(`uniform sampler2D img,dots,wat;uniform vec2 size,px,grid;uniform vec4 rect;uniform float dev,gone,bend;
    float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
    float b8(vec2 a){return b2(a*.25)*.0625+b2(a*.5)*.25+b2(a);}
    void main(){
      vec2 p=vec2(q.x,1.-q.y)*size; float u=clamp((p.x-rect.x)/rect.z,0.,1.); p.y+=bend*sin(u*3.14159);
      vec2 uv=(p-rect.xy)/rect.zw; vec2 e=min(uv,1.-uv)*rect.zw; float edge=clamp(min(e.x,e.y)+.5,0.,1.); if(edge<=0.){o=vec4(0.);return;}
      vec2 n=vec2(texture(wat,q+vec2(px.x,0.)).r-texture(wat,q-vec2(px.x,0.)).r,texture(wat,q-vec2(0.,px.y)).r-texture(wat,q+vec2(0.,px.y)).r);
      vec2 w=clamp(uv-n*.21,0.,1.); vec2 k=n*.03;
      vec3 col=vec3(texture(img,clamp(w+k,0.,1.)).r,texture(img,w).g,texture(img,clamp(w-k,0.,1.)).b);
      vec2 id=floor(w*grid); vec3 dt=vec3(textureLod(dots,(id+.5)/grid,0.).r);
      vec3 c=mix(dt,col,step(b8(id)+.001,dev)); c+=clamp(dot(n,vec2(.75,1.)),-.16,.6)*.8*dev;
      float a=edge*step(gone-.001,b8(id)); o=vec4(c*a,a);
    }`);
  if (!sim.ok || !show.ok) return null;
  gl.bindVertexArray(gl.createVertexArray());
  const W = 320; let Hh = 200, A, B;
  let acc = 0; const tex = (min, mag) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const buf = () => { const t = tex(gl.LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, Hh, 0, gl.RGBA, gl.HALF_FLOAT, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; };
  function size() {
    const d = Math.min(2, devicePixelRatio || 1, Math.sqrt([5.2e6, 2.2e6, 1.1e6][easy] / (innerWidth * innerHeight))); c.width = Math.round(innerWidth * d); c.height = Math.round(innerHeight * d);
    const n = Math.round(W * innerHeight / innerWidth); if (A && n === Hh) return; [A, B].forEach(o => { if (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); } }); Hh = n; A = buf(); B = buf();
  }
  size(); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
  document.body.append(c); addEventListener('resize', size);
  const api = { size, dead: false, drops: [], blank: true };
  c.addEventListener('webglcontextlost', () => { api.dead = true; c.remove(); });
  let lx = 0, ly = 0;
  addEventListener('pointermove', e => { const s = Math.hypot(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; if (s < 200) api.drops.push([lx / innerWidth, 1 - ly / innerHeight, Math.min(.16, .02 + s * .0045), .028]); if (api.drops.length > 6) api.drops.shift(); });
  addEventListener('pointerdown', e => api.drops.push([e.clientX / innerWidth, 1 - e.clientY / innerHeight, .9, .05]));
  api.ready = async s => { // decoded and uploaded in a quiet moment, before the dive starts
    s.tex = null; try {
      await Promise.all([s.img.decode(), s.dots.decode()]); const m = await createImageBitmap(s.img), k = await createImageBitmap(s.dots); await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 400 }));
      if (!api.dead) s.tex = api.load(m, k); m.close(); k.close();
    } catch (e) { s.tex = undefined; s.tries = (s.tries || 0) + 1; }
  };
  api.load = (img, dots) => {
    const a = tex(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    const b = tex(gl.NEAREST, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dots); return { a, b, grid: [dots.naturalWidth || dots.width, dots.naturalHeight || dots.height] };
  };
  api.clear = () => { if (api.blank) return; api.blank = true; c.style.visibility = 'hidden'; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
  api.draw = (t, rect, dev, gone, bend) => {
    if (api.blank) c.style.visibility = 'visible'; api.blank = false; gl.useProgram(sim.p); gl.viewport(0, 0, W, Hh); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(sim.u.t, 0); gl.uniform2f(sim.u.px, 1 / W, 1 / Hh); gl.uniform1f(sim.u.asp, W / Hh);
    acc = Math.min(acc + dt * 120, 4); for (; acc >= .99; acc--) { const d = api.drops.shift() || [0, 0, 0, 1]; gl.uniform4f(sim.u.drop, ...d); gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.drawArrays(gl.TRIANGLES, 0, 3); [A, B] = [B, A]; }
    const d = c.width / innerWidth; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, c.width, c.height); gl.useProgram(show.p); const u = show.u;
    [[t.a, u.img], [t.b, u.dots], [A.t, u.wat]].forEach(([x, l], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(l, i); });
    gl.uniform2f(u.size, c.width, c.height); gl.uniform2f(u.px, 1 / W, 1 / Hh); gl.uniform2f(u.grid, ...t.grid); gl.uniform4f(u.rect, rect[0] * d, rect[1] * d, rect[2] * d, rect[3] * d); gl.uniform1f(u.dev, dev); gl.uniform1f(u.gone, gone); gl.uniform1f(u.bend, bend * d);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return api;
})();

/* ---------- things that drop in: real bodies that tumble and pile up, differently every time ---------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
function pile(s) { // build the box and the shapes for this screen size
  const M = Matter, W = s.cw, H = s.ch, wall = { isStatic: true, friction: .6, restitution: .2 };
  s.eng = M.Engine.create({ enableSleeping: true, positionIterations: mouse ? 10 : 6, velocityIterations: mouse ? 8 : 5 }); s.eng.gravity.y = 1.5; s.acc = 0; s.pw = W; s.ph = H;
  s.floor = M.Bodies.rectangle(W / 2, H + 190, W * 3, 400, wall); M.Composite.add(s.eng.world, [s.floor, M.Bodies.rectangle(-200, 0, 400, H * 8, wall), M.Bodies.rectangle(W + 200, 0, 400, H * 8, wall)]);
  M.Events.on(s.eng, 'collisionStart', e => e.pairs.forEach(q => [q.bodyA, q.bodyB].forEach(b => { if (b.item) b.item.hit = true; })));
  const lanes = shuffle(s.items.map((_, i) => i)), when = s.el.matches('.drop') ? shuffle(s.items.map(o => o.at)) : s.items.map(o => o.at);
  s.items.forEach((o, i) => {
    if (!o.wired) wire(o, s);
    const w = o.e.offsetWidth, h = o.e.offsetHeight, v = o.e.dataset.hull.split(' ').map(p => { const [x, y] = p.split(','); return { x: x * w, y: y * h }; }), c = M.Vertices.centre(v);
    const x = clamp((lanes[i] + rnd(.1, .9)) / s.items.length * W, w * .55, W - w * .55);
    o.b = M.Bodies.fromVertices(x, -Math.max(w, h) * rnd(.8, 1.3), [v], { friction: .55, frictionAir: .008, restitution: .34, density: .001, angle: rnd(-1.1, 1.1) });
    M.Body.setAngularVelocity(o.b, rnd(-.09, .09)); M.Body.setVelocity(o.b, { x: rnd(-4, 4), y: rnd(0, 6) });
    o.b.item = o; o.c = c; o.when = when[i]; o.live = o.hit = false; o.dev = 0; o.hold = null; o.e.style.transformOrigin = `${c.x}px ${c.y}px`; o.e.style.visibility = 'hidden'; o.dv = null;
  });
}
function clear(s) { if (!s.eng) return; Matter.Engine.clear(s.eng); s.eng = null; s.items.forEach(o => { o.e.style.visibility = 'hidden'; o.m = null; o.hold = null; }); }
function drop(s, p) {
  if (!window.Matter) return;
  if (p < .05) return clear(s); // scroll back up and they fall again, a new way
  if (!s.eng || s.pw !== s.cw || Math.abs(s.ph - s.ch) > 120) { clear(s); pile(s); }
  const slip = s.ch - s.ph; if (slip) { const d = clamp(slip, -7, 7); s.ph += d; Matter.Body.translate(s.floor, { x: 0, y: d }); s.items.forEach(o => o.live && Matter.Sleeping.set(o.b, false)); }
  s.items.forEach(o => { if (!o.live && p > o.when - .12) { o.live = true; Matter.Composite.add(s.eng.world, o.b); } });
  s.acc = Math.min(s.acc + dt * 1000, 50); while (s.acc >= 1000 / 60) { Matter.Engine.update(s.eng, 1000 / 60); s.acc -= 1000 / 60; }
  s.items.forEach(o => {
    if (!o.live) return; const b = o.b;
    if (o.hit) o.dev = clamp(o.dev + dt / .9);
    const m = `translate(${(b.position.x - o.c.x).toFixed(1)}px,${(b.position.y - o.c.y).toFixed(1)}px) rotate(${b.angle.toFixed(4)}rad)`; if (o.m !== m) { o.m = m; o.e.style.transform = m; o.e.style.visibility = 'visible'; }
    set(o, 'dv', Math.round(ease(o.dev) * 16), v => { o.e.style.setProperty('--tile', TILES[v]); o.e.classList.toggle('clear', v === 16); });
  });
}
function wire(o, s) {
  o.wired = true;
  const at = e => { const r = s.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  o.e.addEventListener('pointerdown', e => {
    if (!s.eng || !o.live) return; const p = at(e), b = o.b; o.e.setPointerCapture(e.pointerId); if (e.pointerType === 'mouse') e.preventDefault(); s.items.forEach(i => Matter.Sleeping.set(i.b, false));
    o.hold = Matter.Constraint.create({ pointA: p, bodyB: b, pointB: { x: p.x - b.position.x, y: p.y - b.position.y }, length: 0, stiffness: .16, damping: .12 }); Matter.Composite.add(s.eng.world, o.hold);
  });
  o.e.addEventListener('pointermove', e => { if (o.hold) { o.hold.pointA = at(e); Matter.Sleeping.set(o.b, false); } });
  const go = () => { if (!o.hold) return; if (s.eng) Matter.Composite.remove(s.eng.world, o.hold); o.hold = null; const v = o.b.velocity, m = Math.hypot(v.x, v.y); if (m > 45) Matter.Body.setVelocity(o.b, { x: v.x / m * 45, y: v.y / m * 45 }); };
  o.e.addEventListener('pointerup', go); o.e.addEventListener('pointercancel', go);
}

/* ---------- the quant line: an endless random walk in dots. it leans towards the pointer ---------- */
const chart = (() => {
  let last = 0, mx = -1, my = 0, pull = 0; const W = 320, H = 200, g = {};
  const b2 = (x, y) => (x / 2 + y * y * .75) % 1, b8 = (x, y) => b2(x >> 2, y >> 2) * .0625 + b2(x >> 1, y >> 1) * .25 + b2(x, y) + .008;
  const cut = new Float32Array(64).map((_, i) => b8(i & 7, i >> 3) * 2);
  const h = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const n1 = x => { const i = Math.floor(x), f = x - i; return mix(h(i), h(i + 1), f * f * (3 - 2 * f)); };
  const walk = x => n1(x * .011) * .55 + n1(x * .037 + 50) * .26 + n1(x * .12 + 90) * .13 + h(Math.floor(x / 2)) * .06;
  addEventListener('pointermove', e => { const c = $('.art canvas'), r = c.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width * W; my = (e.clientY - r.top) / r.height * H; });
  return { draw(c, open) {
    const now = performance.now(); if (now - last < 40) return; last = now;
    g.x = g.x || c.getContext('2d'); g.i = g.i || g.x.createImageData(W, H); const d = new Uint32Array(g.i.data.buffer); d.fill(0xffffffff);
    pull += ((mouse && open > .9 && mx > 0 && mx < W && my > 0 && my < H ? 1 : 0) - pull) * .12;
    const t = Math.floor(now / 45); let py = null;
    for (let x = 0; x < W; x++) {
      let y = H * .9 - walk(x + t) * H * .78; y += (my - y) * pull * .75 * Math.exp(-(((x - mx) / 34) ** 2)); y = clamp(Math.round(y), 2, H - 3);
      for (let j = y, a = 1, q = 1 / (H * .62), e = Math.min(H, y + H * .62), m = x & 7; j < e; j++, a -= q) if (a > cut[(j & 7) << 3 | m]) d[j * W + x] = 0xff000000;
      const a = py === null ? y : Math.min(py, y), b = py === null ? y : Math.max(py, y); for (let j = a - 1; j <= b + 1; j++) if (j >= 0 && j < H) d[j * W + x] = 0xff000000; py = y;
    }
    g.x.putImageData(g.i, 0, 0);
  } };
})();

/* ---------- the places: each photo jumps out of the sentence when its name arrives, then keeps moving ---------- */
function spots(s) {
  const names = $$('.place', s.el), slots = $$('.slot', s.el); s.over = -1; s.seenAt = 0;
  const list = $$('.spot', s.el).map((e, i) => {
    const o = { e, i, name: names[i], slot: slots[i], c: $('canvas', e), img: $('.colour', e), p: 0, v: 0, lift: 0, rx: 0, ry: 0, mx: 0, my: 0, flash: 0, landed: false, dev: 0, sprites: {} };
    o.slot.style.backgroundImage = `url(${$('.dots', e).src})`; e.style.setProperty('--tile', TILES[0]);
    o.lights = (e.dataset.lights || '').split(' ').filter(Boolean).map(l => { const [x, y, c] = l.split(','); return { x: x / 999, y: y / 999, c, a: Math.random() * 6.3, f: rnd(1.2, 3.4) }; }).filter((_, k) => mouse || k % 5 < 3);
    if (!o.lights.length) { o.flags = new Image(); o.flags.src = 'photos/bond-flags.webp'; }
    const on = () => { s.over = i; }, off = () => { if (s.over === i) s.over = -1; };
    [e, o.name].forEach(t => {
      t.addEventListener('pointerenter', q => q.pointerType === 'mouse' && on()); t.addEventListener('pointerleave', q => q.pointerType === 'mouse' && off());
      t.addEventListener('click', () => { if (!mouse) s.over = s.over === i ? -1 : i; });
    });
    e.addEventListener('pointermove', q => { const r = s.stage.getBoundingClientRect(); o.mx = clamp((q.clientX - r.left - o.x) / o.w) - .5; o.my = clamp((q.clientY - r.top - o.y) / o.h) - .5; });
    return o;
  });
  return list;
}
function placeSpots(s, pad, small) { // whole photos, never cropped: a row on wide screens, a tight mosaic on phones
  const W = VW - pad * 2, r = s.spots.map(o => o.img.getAttribute('width') / o.img.getAttribute('height')), cr = $('.credit', s.el).offsetHeight, end = VH - cr - (small ? 22 : 30); let box;
  if (small) {
    const g = 8, k = 1 / r[0] + 1 / r[1]; let x = (W - g - r[2] * g) / (1 + r[2] * k), H = x * k + g; const cap = VH * .42; if (H > cap) { H = cap; x = (H - g) / k; }
    const w2 = H * r[2], l = pad + (W - x - g - w2) / 2; box = [[l, 0, x], [l, x / r[0] + g, x], [l + x + g, 0, w2]]; s.rowTop = end - H;
  } else {
    const sum = r[0] + r[1] + r[2], h = Math.min((W - 40) / sum, VH * .43), g = (W - h * sum) / 2; let x = pad; box = r.map(q => { const b = [x, 0, h * q]; x += h * q + g; return b; }); s.rowTop = end - h;
  }
  s.spots.forEach((o, i) => {
    [o.x, o.y, o.w] = box[i]; o.y += s.rowTop; o.h = o.w / r[i]; o.e.style.width = o.w + 'px'; o.e.style.height = o.h + 'px';
    const d = Math.min(mouse ? 2 : 1.5, devicePixelRatio || 1); o.c.width = Math.round(o.w * d); o.c.height = Math.round(o.h * d); o.k = d;
  });
}
function aimSpots(s) { // where each photo sits in the sentence, and the moment its name has been read
  const b = s.stage.getBoundingClientRect(), n = s.words.length;
  s.spots.forEach(o => { const q = o.slot.getBoundingClientRect(); o.sx = q.left - b.left + q.width / 2; o.sy = q.top - b.top + q.height / 2; o.ss = q.width / o.w; o.at = (s.words.indexOf(o.slot) + 4) / (n + 4) * (s.read + .3) - .4; });
}
function hang(s, go) {
  const now = performance.now() / 1000, busy = s.over >= 0 && s.spots[s.over].p > .9, paint = now - s.seenAt > (mouse ? [.03, .045, .06][easy] : [.015, .03, .045][easy]); if (paint) { s.seenAt = now; s.turn = ((s.turn || 0) + 1) % 3; }
  set(s, '_pick', busy ? s.over : -1, v => { s.line.classList.add('soft'); clearTimeout(s.soft); if (v < 0) s.soft = setTimeout(() => s.line.classList.remove('soft'), 350); s.line.classList.toggle('picking', v >= 0); s.spots.forEach(o => { o.name.classList.toggle('now', o.i === v); o.e.classList.toggle('top', o.i === v); }); });
  s.spots.forEach(o => {
    const to = ease(clamp((go - o.at) / .34)), n = 3, h = dt / n; for (let i = 0; i < n; i++) { o.v += ((to - o.p) * 95 - o.v * 12.5) * h; o.p += o.v * h; }
    const p = o.p, q = clamp(p), arc = Math.sin(q * Math.PI), me = busy && s.over === o.i;
    if (p > .97 && !o.landed) { o.landed = true; o.flash = 1; } else if (p < .3) o.landed = false;
    o.flash *= Math.exp(-dt * 1.5); const e = 1 - Math.exp(-dt * 9);
    o.lift += ((me ? 1 : 0) - o.lift) * e; o.rx += ((me && mouse ? -o.my * 22 : 0) - o.rx) * e; o.ry += ((me && mouse ? o.mx * 26 : 0) - o.ry) * e;
    o.dev += (((busy && !me) ? 0 : clamp((p - .45) / .5)) - o.dev) * (1 - Math.exp(-dt * 7));
    const side = o.i === 1 ? -1 : 1, x = mix(o.sx, o.x + o.w / 2, p) + arc * side * VW * .05, y = mix(o.sy, o.y + o.h / 2, p) - arc * VH * .07, z = Math.max(.02, mix(o.ss, 1, p) * (1 + o.lift * .07));
    set(o, 'vs', p < .004 && to === 0 ? 'hidden' : 'visible', v => { o.e.style.visibility = v; });
    set(o, 'm', `translate(${(x - o.w / 2).toFixed(1)}px,${(y - o.h / 2 - o.lift * 10).toFixed(1)}px) perspective(1100px) rotateX(${o.rx.toFixed(2)}deg) rotateY(${(o.ry + arc * side * 38).toFixed(2)}deg) rotate(${(arc * side * 11).toFixed(2)}deg) scale(${z.toFixed(4)})`, v => { o.e.style.transform = v; });
    set(o, 'dv', Math.round(clamp(o.dev) * 16), v => { o.e.style.setProperty('--tile', TILES[v]); o.e.classList.toggle('clear', v === 16); });
    set(o, 'co', clamp((o.dev - .6) / .4).toFixed(2), v => { o.c.style.opacity = v; });
    if (paint && o.dev > .55 && ((mouse && !easy) || s.turn === o.i)) (o.lights.length ? shine : blow)(o, now);
  });
  set(s, '_cr', clamp((s.spots[2].p - .8) / .2).toFixed(2), v => { const c = $('.credit', s.el); c.style.opacity = v; c.style.visibility = v > 0 ? 'visible' : 'hidden'; });
}
function glow(o, c) { // one soft bulb, drawn once per colour
  if (o.sprites[c]) return o.sprites[c]; const m = document.createElement('canvas'), g = m.getContext('2d'), k = [...c].map(h => parseInt(h, 16) * 17).join(); m.width = m.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.14, `rgba(${k},1)`); r.addColorStop(.4, `rgba(${k},.28)`); r.addColorStop(1, `rgba(${k},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return o.sprites[c] = m;
}
function shine(o, t) { // selfridges twinkles, harrods' bulbs chase along the building
  const g = o.g = o.g || o.c.getContext('2d'), W = o.c.width, H = o.c.height, chase = o.e.dataset.name === 'harrods'; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  o.lights.forEach((l, i) => { if (easy > 1 && i & 1) return;
    const b = chase ? Math.pow(Math.max(0, Math.sin(t * 2.6 - l.x * 11 - l.y * 5)), 5) : Math.pow(.5 + .5 * Math.sin(t * l.f + l.a), 6), a = clamp(b * .95 + o.flash * 1.1 + o.lift * .25); if (a < .03) return;
    const z = o.h * (chase ? .05 : .055) * (.55 + a * .75); g.globalAlpha = a; g.drawImage(glow(o, l.c), l.x * W - z * o.k / 2, l.y * H - z * o.k / 2, z * o.k, z * o.k);
  }); g.globalAlpha = 1;
}
const FLAGS = [[750, 130, 160, 370, 0, 15], [250, 260, 175, 210, 320, 6]], cloth = document.createElement('canvas');
function blow(o, t) { // bond street: the flags catch the wind, the crossing beacon blinks
  const f = o.flags; if (!f.complete || !f.naturalWidth) return; const g = o.g = o.g || o.c.getContext('2d'), W = o.c.width, H = o.c.height, k = W / 1400; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
  FLAGS.forEach(([x, y, w, h, a, amp]) => {
    const u = cloth.getContext('2d'); cloth.width = w + 60; cloth.height = h; const wind = amp * (.65 + .35 * Math.sin(t * .7) + o.lift * .5);
    const n = mouse && !easy ? 3 : 5; for (let j = 0; j < h; j += n) { const d = Math.pow(j / h, 1.2), w1 = Math.sin(j * .021 - t * 3.1), dx = wind * d * (w1 + .45 * Math.sin(j * .047 - t * 4.7) - .5); u.globalCompositeOperation = 'source-over'; u.drawImage(f, a + w, j, w, n, 30 + dx, j, w, n); u.globalCompositeOperation = 'source-atop'; const s = Math.cos(j * .021 - t * 3.1) * d; u.fillStyle = s > 0 ? `rgba(255,255,255,${s * .2})` : `rgba(0,20,40,${-s * .28})`; u.fillRect(0, j, w + 60, n); }
    g.drawImage(f, a, 0, w, h, x * k, y * k, w * k, h * k); g.drawImage(cloth, (x - 30) * k, y * k, (w + 60) * k, h * k);
  });
  const b = clamp(Math.sin(t * 4.6) * 3 + .5), z = 120 * k; g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.max(b * .9, o.flash); g.drawImage(glow(o, 'fc4'), 368 * k - z / 2, 652 * k - z / 2, z, z);
}

/* ---------- scenes ---------- */
const DIVE = 1.25, HOLD = .55, OUT = .75; // in screens of scrolling
const secs = $$('main>section').map(el => {
  const line = $('.line', el), s = { el, line, words: flow ? split(line) : [], tone: +el.dataset.tone, beat: el.matches('.beat'), pic: $('.pic', el), slot: $('.slot', el), cap: $('.cap', el), stage: $('.stage', el), items: $$('.item', el).map(e => ({ e, at: +e.dataset.at })), p: null, falls: el.matches('.drop'), quick: el.matches('.rush,.drop') };
  if (flow && el.matches('.spots')) s.spots = spots(s);
  if (s.pic) { s.img = $('.colour', s.pic); s.dots = $('.dots', s.pic); s.art = $('canvas', s.pic); }
  return s;
});
let VH = innerHeight, VW = innerWidth;
function layout() {
  document.documentElement.classList.add('fit');
  VH = secs[0].stage && flow ? secs[0].stage.offsetHeight : innerHeight; VW = document.documentElement.clientWidth;
  const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad')) || 0, small = VW < 760;
  secs.forEach(s => {
    if (!flow) return;
    const L = s.line; L.style.transform = ''; L.style.transformOrigin = '';
    let lo = 26, hi = small ? VW * .135 : VW * .088; if (s.spots) placeSpots(s, parseFloat(getComputedStyle(s.stage).paddingLeft), small); const room = !s.beat ? 1e9 : s.spots ? s.rowTop - 60 - (small ? 14 : 24) : s.items.length ? VH * (small ? .56 : .6) - 60 : VH - 60 - 32 - (small ? 20 : 40);
    if (!s.beat) lo = hi = small ? VW * .115 : VW * .068;
    for (let i = 0; i < 9 && hi > lo; i++) { const m = (lo + hi) / 2; L.style.fontSize = m + 'px'; if (L.offsetHeight > room || L.scrollWidth > L.clientWidth + 1) hi = m; else lo = m; }
    L.style.fontSize = Math.floor(lo) + 'px';
    if (!s.beat) { s.lh = L.offsetHeight; return; }
    s.read = s.spots ? 1.7 : Math.max(.7, s.words.length * .034);
    s.run = s.read + (s.pic ? DIVE + HOLD + OUT : s.items.length ? .8 : s.spots ? 1.15 : .45);
    if (s.spots) aimSpots(s);
    s.el.style.height = (s.run + 1) * VH + 'px';
    if (s.pic) {
      const b = s.stage.getBoundingClientRect(), q = s.slot.getBoundingClientRect(); s.sx = q.left - b.left; s.sy = q.top - b.top; s.sw = q.width; s.sh = q.height;
      const r = s.art ? 1.6 : s.img.getAttribute('width') / s.img.getAttribute('height'), mw = small ? VW : VW - pad * 2, mh = VH - 60 - 44;
      s.w = Math.min(mw, mh * r); s.h = s.w / r; s.x = (VW - s.w) / 2; s.y = 60 + (mh - s.h) / 2;
      s.pic.style.width = s.w + 'px'; s.pic.style.height = s.h + 'px';
      const lr = L.getBoundingClientRect(); s.ox = q.left + q.width / 2 - lr.left; s.oy = q.top + q.height / 2 - lr.top; L.style.transformOrigin = `${s.ox}px ${s.oy}px`; s.lt = null;
    }
  });
  document.documentElement.classList.remove('fit'); measure();
}
function measure() { const y = scrollY; secs.forEach(s => { const r = s.el.getBoundingClientRect(); s.top = r.top + y; s.tall = r.height; if (!s.beat) s.lineTop = s.line.getBoundingClientRect().top + y; if (s.items.length && s.stage) { s.cw = s.stage.clientWidth; s.ch = s.stage.clientHeight; } }); }
if (flow && window.ResizeObserver) { const o = new ResizeObserver(measure); o.observe($('main')); secs.forEach(s => { if (s.items.length) o.observe(s.stage); }); }
const set = (o, k, v, f) => { if (o[k] !== v) { o[k] = v; f(v); } };
let vel = 0, lastY = scrollY, root = document.documentElement, head = $('header'), bar_ = $('meta[name=theme-color]');
function frame() {
  const now = performance.now(); dt = Math.min(.033, (now - tick) / 1000); tick = now;
  const y = scrollY; vel += ((y - lastY) * .0167 / Math.max(dt, .004) - vel) * (1 - Math.exp(-dt * 12)); lastY = y; let tone = secs[0].tone, drew = false, bar = 1;
  secs.forEach((s, i) => {
    const top = s.top - y, prev = secs[i - 1];
    if (prev && !prev.pic) tone = mix(tone, s.tone, ease(clamp((VH * .75 - top) / (VH * .5))));
    const seen = top < VH * 1.2 && top + s.tall > -VH * .2;
    set(s, '_near', seen, v => s.el.classList.toggle('near', v));
    if (!s.beat) { if (seen) { light(s.words, (VH * .85 - s.lineTop + y) / (s.lh + VH * .12)); } return; }
    const go = -top / VH; let dive = 0;
    if (s.pic) { dive = clamp((go - s.read - .08) / DIVE); tone = mix(tone, secs[i + 1].tone, ease(clamp((dive - .36) / .3))); }
    if (!seen && s.items.length) clear(s);
    if (!seen) { if (s.pic) set(s, 'gl', false, v => s.pic.classList.toggle('gl', v)); return; }
    light(s.words, s.quick ? (go + .1) / (s.read + .05) : i ? (go + .4) / (s.read + .3) : mix(.2, 1, clamp(go / (s.read - .05))) * (s.born || 0));
    if (s.items.length) drop(s, s.falls ? (go + .1) / (s.read + .05) : (go + .4) / (s.read + .3));
    if (s.spots) hang(s, go);
    if (!s.pic) return;
    bar = Math.min(bar, 1 - clamp(dive * 9) + clamp((dive - .8) / .15));
    const t = ease(dive), Z = s.h / s.sh, z = Math.exp(Math.log(Z) * t), out = clamp((go - s.read - DIVE - HOLD) / OUT);
    const k = (1 - 1 / z) / (1 - 1 / Z), grow = 1 + out * .06;
    const cx = mix(s.sx + s.sw / 2, s.x + s.w / 2, k), cy = mix(s.sy + s.sh / 2, s.y + s.h / 2, k), w = s.sw * z * grow, h = s.sh * z * grow;
    if (t < .8 || s.lt === null) set(s, 'lt', dive ? `translate(${(cx - s.sx - s.sw / 2).toFixed(2)}px,${(cy - s.sy - s.sh / 2).toFixed(2)}px) scale(${z.toFixed(4)})` : '', v => { s.line.style.transform = v; });
    set(s, 'lo', (1 - clamp((t - (mouse ? .45 : .4)) / (mouse ? .3 : .25))).toFixed(3), v => { s.line.style.opacity = v; s.line.style.visibility = +v ? '' : 'hidden'; });
    const co = clamp((dive - .9) / .1) * (1 - clamp(out * 4)); set(s, 'co', co.toFixed(2), v => { s.cap.style.opacity = v; s.cap.style.visibility = +v ? '' : 'hidden'; });
    const dev = ease(clamp((dive - .3) / .6)) * (1 - ease(clamp(out / .5))), gone = clamp((out - .42) / .55);
    if (s.art) chart.draw(s.art, dive);
    if (!s.art && water && !water.dead && s.tex === undefined && (s.tries || 0) < 3 && s.img.complete && s.img.naturalWidth) water.ready(s);
    const wet = s.tex && !water.dead && !drew && dive > .3 && out < 1;
    let ok = false;
    if (wet) { try { water.draw(s.tex, [cx - w / 2, cy - h / 2 + top + Math.max(0, go) * VH - (go > s.run ? (go - s.run) * VH : 0), w, h], dev, gone, clamp(vel * .55, -46, 46)); ok = drew = true; } catch (e) { s.tex = 0; } }
    set(s, 'gl', ok, v => s.pic.classList.toggle('gl', v));
    if (ok) return;
    set(s, 'pt', `translate(${(cx - w / 2).toFixed(2)}px,${(cy - h / 2).toFixed(2)}px) scale(${(w / s.w).toFixed(5)})`, v => { s.pic.style.transform = v; });
    set(s, 'po', (i || s.born ? mix(.35, 1, clamp(s.slot._v || 0)) * (s.born ?? 1) : 0).toFixed(3), v => { s.pic.style.opacity = v; });
    set(s, 'sm', z < 3.2, v => s.pic.classList.toggle('small', v));
    if (!s.art) set(s, 'dv', Math.round(dev * 16), v => { s.pic.style.setProperty('--tile', TILES[v]); s.pic.classList.toggle('clear', v === 16); });
    set(s, 'gn', Math.round(gone * 16), v => { s.pic.style.setProperty('--rest', REST[v]); s.pic.classList.toggle('fading', v > 0); });
  });
  if (water && !drew) water.clear();
  set(head, '_o', clamp(bar).toFixed(2), v => { head.style.opacity = v; head.style.visibility = v < .05 ? 'hidden' : ''; });
  const c = Math.round(255 * (1 - tone)), f = tone < .5 ? 0 : 255;
set(root, '_bg', c, v => { root.style.backgroundColor = `rgb(${v},${v},${v})`; }); const ink = f ? '#fff' : '#000'; set(head, '_ink', ink, v => { head.style.color = v; });
  secs.forEach(s => { if (!s._near) return; set(s, '_ink', ink, v => { s.el.style.color = v; }); if (s.items.length) set(s, '_sb', c, v => { s.stage.style.backgroundColor = `rgb(${v},${v},${v})`; }); });
  set(root, '_bar', Math.round(tone * 6), v => { const g = Math.round(255 * (1 - v / 6)); bar_.content = `rgb(${g},${g},${g})`; });
}

if (flow) {
  const lenis = window.Lenis && mouse ? new Lenis({ lerp: .085, wheelMultiplier: .95, anchors: true }) : null;
  const born = performance.now();
  let was = 0; const loop = now => { if (was) pace(now - was); was = now; lenis?.raf(now); secs[0].born = ease(clamp((now - born - 150) / 1100)); frame(); fan.step(); requestAnimationFrame(loop); };
  const fan = covers();
  layout(); requestAnimationFrame(loop);
  let w = innerWidth, h = innerHeight; const again = () => { layout(); lenis?.resize(); };
  addEventListener('resize', () => { if (mouse || innerWidth !== w || Math.abs(innerHeight - h) > 160) { w = innerWidth; h = innerHeight; again(); } });
  document.fonts?.ready.then(again);
} else { const f = covers(); const l = () => { f.step(); requestAnimationFrame(l); }; l(); }

/* ---------- the artists: their records trail the pointer ---------- */
function covers() {
  const box = $('#fan'), line = $('#music .line'), all = $$('#music button'); let live = [], tx = 0, ty = 0, now = null;
  function open(b, x, y) {
    if (now === b) return; close(); now = b; line.classList.add('picking'); $$('.w', b).forEach(w => w.classList.add('now')); if (!$('.w', b)) b.classList.add('now');
    tx = x; ty = y;
    live = b.dataset.covers.split(' ').slice(0, 7).map((f, i) => { const im = new Image(); im.src = 'albums/' + f; im.alt = ''; box.prepend(im); return { im, x, y, s: .6, to: 1, i }; });
  }
  function close() { if (!now) return; now = null; line.classList.remove('picking'); $$('.now', line).forEach(w => w.classList.remove('now')); live.forEach(c => c.to = 0); old.push(...live); live = []; }
  let old = [], ready = false;
  new IntersectionObserver((e, ob) => { if (ready || !e.some(x => x.isIntersecting)) return; ready = true; ob.disconnect(); all.forEach(b => b.dataset.covers.split(' ').slice(0, 7).forEach(f => { new Image().src = 'albums/' + f; })); }, { rootMargin: '60% 0px' }).observe($('#music'));
  all.forEach(b => {
    b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && open(b, e.clientX, e.clientY));
    b.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX; ty = e.clientY; } });
    b.addEventListener('pointerleave', e => e.pointerType === 'mouse' && close());
    const place = () => { const r = b.getBoundingClientRect(); return [Math.min(innerWidth * .4, r.left + 30), r.bottom + 90 > innerHeight - 90 ? r.top - 90 : r.bottom + 90]; };
    b.addEventListener('focus', () => b.matches(':focus-visible') && open(b, ...place())); b.addEventListener('blur', close);
    b.addEventListener('click', () => { if (!mouse) { const was = now === b; close(); if (!was) open(b, ...place()); } });
  });
  addEventListener('scroll', () => { if (!mouse) close(); }, { passive: true });
  return { step() {
    if (!live.length && !old.length) return;
    [...live, ...old].forEach(c => {
      const S = c.im.offsetWidth, gap = S * .46, n = live.length || 1, side = tx > innerWidth * .55 ? -1 : 1, e = flow ? 1 - Math.exp(-dt * 13.4 / (1 + c.i * .32)) : 1;
      if (c.to) { c.x += (tx + side * (S * .72 + c.i * gap) - c.x) * e; const low = ty + S * .82, y = low + S * .5 > innerHeight ? ty - S * .72 : low; c.y += ((mouse ? y : ty) - c.y) * e; }
      c.s += (c.to - c.s) * (flow ? 1 - Math.exp(-dt * 13.4) : 1); c.im.style.transform = `translate(${c.x - S / 2}px,${c.y - S / 2}px) scale(${c.s})`; c.im.style.opacity = clamp(c.s * 1.6 - .5);
    });
    old = old.filter(c => { if (c.s < .32) { c.im.remove(); return false; } return true; });
  } };
}
