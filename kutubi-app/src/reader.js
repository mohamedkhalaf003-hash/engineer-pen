import { S, CFG, $, esc, toast, bookById, save, getFile, pagesRange, inkGet, inkPut, wc, NATIVE, getNode, treeOf, loadTrees } from './core.js';
import { ndHtml, sumHtml, toggleOpen, toggleCg, locate, revealNode, nodeSheet } from './tree.js';
import { pdfjs, openPdf, pageCanvas, ocrCanvas, dropPool } from './engine.js';

/* ---------- حالة القارئ ---------- */
const PEN = ['#e11d48', '#2563eb', '#111827', '#16a34a'], HLC = { y: '#facc15', g: '#4ade80', p: '#f472b6', b: '#38bdf8' };
let RD = null, penSeen = false; const INK = {}, DOCS = {}, IMGS = {}, GEO = {}, undo = [], inkT = {};
const loadSt = () => { try { return JSON.parse(localStorage.getItem('kb:rd') || '{}'); } catch (e) { return {}; } };
const saveSt = () => { if (!RD) return; localStorage.setItem('kb:rd', JSON.stringify({ panes: RD.panes.map(p => ({ kind: p.kind, sync: p.sync, id: p.id, page: p.page, spread: p.spread, zoom: p.zoom })), tool: RD.tool, pc: RD.pc, hc: RD.hc, sz: RD.sz })); };
const loadInk = async id => INK[id] || (INK[id] = (await inkGet(id)) || {});
const saveInk = id => { clearTimeout(inkT[id]); inkT[id] = setTimeout(() => inkPut(id, INK[id]), 500); };
export const inkOf = loadInk;
async function getDoc(b) {
  if (DOCS[b.id]) return DOCS[b.id]; const keys = Object.keys(DOCS); if (keys.length >= 3) { try { (await DOCS[keys[0]]).destroy(); } catch (e) { } delete DOCS[keys[0]]; }
  return DOCS[b.id] = getFile(b.id).then(openPdf);
}
const getImgs = async b => IMGS[b.id] || (IMGS[b.id] = await getFile(b.id));

/* ---------- فتح / إغلاق ---------- */
export function openReader(id, page) {
  const st = loadSt(); RD = { panes: (st.panes || []).filter(p => bookById(p.id)), tool: 'hand', pc: st.pc || 0, hc: st.hc || 'y', sz: st.sz || { pen: 3, hl: 4 }, act: 0 };
  if (!RD.panes.length) RD.panes = [{ id, page: 1, spread: 1, zoom: 1 }];
  if (!RD.panes.some(p => p.kind !== 'sum')) RD.panes.unshift({ id, page: 1, spread: 1, zoom: 1 });
  const p0 = RD.panes.find(p => p.kind !== 'sum'); if (id && p0.id !== id) { p0.id = id; p0.page = (bookById(id) || {}).lp || 1; } if (page) p0.page = page; RD.panes.forEach(p => { if (p.kind === 'sum' && id) p.id = id; });
  p0.spread = p0.spread || 1; showReader();
}
export function openPair(id, page) {
  const st = loadSt(), b = bookById(id) || {}; RD = { panes: [{ id, page: page || b.lp || 1, spread: 1, zoom: 1 }, { kind: 'sum', id, sync: true }], tool: 'hand', pc: st.pc || 0, hc: st.hc || 'y', sz: st.sz || { pen: 3, hl: 4 }, act: 0 }; showReader(); setTimeout(() => syncSums(id, RD.panes[0].page), 400);
}
export function closeReader() { saveSt(); const el = $('#rd'); if (el) el.remove(); RD = null; document.removeEventListener('keydown', keyH); S.rerender && S.rerender(); }
const ab = () => (RD.panes[RD.act] && RD.panes[RD.act].kind !== 'sum') ? RD.act : RD.panes.findIndex(p => p.kind !== 'sum');
const keyH = e => { if (!RD || e.target.matches('input,textarea,select')) return; if (e.key === 'ArrowLeft') flip(ab(), 1); else if (e.key === 'ArrowRight') flip(ab(), -1); else if (e.key === 'Escape') closeReader(); };
function showReader() {
  let el = $('#rd'); if (!el) { el = document.createElement('div'); el.id = 'rd'; document.body.appendChild(el); }
  document.addEventListener('keydown', keyH);
  const tb = (t, ic, tt) => `<button class="rb${RD.tool === t ? ' on' : ''}" data-tool="${t}" title="${tt}">${ic}</button>`;
  const cols = RD.tool === 'pen' ? PEN.map(c => `<button class="rc${RD.pc === PEN.indexOf(c) ? ' on' : ''}" data-pc="${PEN.indexOf(c)}" style="background:${c}"></button>`).join('') : RD.tool === 'hl' ? Object.keys(HLC).map(k => `<button class="rc${RD.hc === k ? ' on' : ''}" data-hc="${k}" style="background:${HLC[k]}"></button>`).join('') : '';
  el.className = 'rd t-' + (RD.tool === 'hand' ? 'hand' : 'draw');
  el.innerHTML = `<div class="rtop"><button class="rb" data-x="1">✕</button><span class="sp"></span>${[1, 2, 3].map(n => `<button class="rb${RD.panes.length === n ? ' on' : ''}" data-np="${n}" title="عدد الكتب">${n === 1 ? '▯' : n === 2 ? '▯▯' : '▯▯▯'}</button>`).join('')}<button class="rb${RD.panes.some(p => p.kind === 'sum') ? ' on' : ''}" data-pair="1" title="الملخص جنب الكتاب">🌳</button><span class="sp"></span>${tb('hand', '✋', 'تمرير')}${tb('pen', '✏️', 'قلم')}${tb('hl', '🖍', 'هايلايت')}${tb('er', '🧽', 'ممحاة')}<button class="rb" data-undo="1" title="تراجع">↶</button>${cols}${RD.tool === 'pen' || RD.tool === 'hl' ? `<input type="range" class="rsz" min="1" max="10" value="${RD.sz[RD.tool]}" data-sz="1">` : ''}<span class="sp"></span><button class="rb" data-col="1" title="تجميع التظليلات">⭐</button></div><div class="rpanes" id="rpanes"></div>`;
  el.onclick = e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.x) closeReader(); else if (d.tool) { RD.tool = d.tool; saveSt(); showReader(); } else if (d.pc != null) { RD.pc = +d.pc; saveSt(); showReader(); } else if (d.hc) { RD.hc = d.hc; saveSt(); showReader(); } else if (d.undo) doUndo();
    else if (d.np) { const n = +d.np; while (RD.panes.length < n) { const l = RD.panes[RD.panes.length - 1]; RD.panes.push({ id: l.id, page: l.page || 1, spread: 1, zoom: 1 }); } RD.panes.length = n; saveSt(); showReader(); }
    else if (d.pair) { const sp = RD.panes.findIndex(p => p.kind === 'sum'); if (sp >= 0) RD.panes.splice(sp, 1); else { const bp = RD.panes[ab()]; RD.panes.push({ kind: 'sum', id: bp.id, sync: true }); if (RD.panes.length > 3) RD.panes.splice(1, 1); } saveSt(); showReader(); setTimeout(() => { const bp = RD.panes[ab()]; syncSums(bp.id, bp.page); }, 300); }
    else if (d.col) collectSheet(bookById(RD.panes[ab()].id));
  };
  const sz = el.querySelector('[data-sz]'); if (sz) sz.oninput = () => { RD.sz[RD.tool] = +sz.value; saveSt(); };
  const wrap = $('#rpanes'); wrap.className = 'rpanes n' + RD.panes.length; wrap.innerHTML = RD.panes.map((p, i) => `<div class="pane" data-i="${i}"></div>`).join('');
  RD.panes.forEach((p, i) => renderPane(i));
}

/* ---------- لوحة (كتاب) ---------- */
async function renderPane(i) {
  if (RD.panes[i] && RD.panes[i].kind === 'sum') return renderSum(i);
  const P = RD.panes[i], el = RD.el = $('#rd'), pe = el.querySelector(`.pane[data-i="${i}"]`); if (!pe) return; const b = bookById(P.id); if (!b) return;
  P.page = Math.max(1, Math.min(b.np || 1, P.page)); b.lp = P.page; const tok = P.tok = (P.tok || 0) + 1;
  pe.innerHTML = `<div class="ph"><select class="bsel" data-sel="${i}">${S.books.filter(x => x.np).map(x => `<option value="${x.id}"${x.id === P.id ? ' selected' : ''}>${esc(x.title.slice(0, 40))}</option>`).join('')}</select><div class="pn"><button class="rb" data-fl="1" title="التالي">›</button><input type="number" class="pgi" min="1" max="${b.np}" value="${P.page}" data-pgi="${i}"><span class="sm">/ ${b.np}</span><button class="rb${(b.bm || []).some(m => m.p === P.page) ? ' on' : ''}" data-bm="1" title="علامة على الصفحة">🔖</button><button class="rb" data-fl="-1" title="السابق">‹</button><button class="rb${P.spread === 2 ? ' on' : ''}" data-sp="1" title="صفحة / صفحتين">${P.spread === 2 ? '📖' : '📄'}</button><button class="rb" data-z="-1">−</button><button class="rb" data-z="1">+</button></div></div><div class="pb2"></div>`;
  const body = pe.querySelector('.pb2');
  pe.onpointerdown = () => { RD.act = i; };
  pe.querySelector('.ph').onclick = e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.fl) flip(i, +t.dataset.fl); else if (t.dataset.bm) { b.bm = b.bm || []; const k = b.bm.findIndex(m => m.p === P.page); if (k >= 0) b.bm.splice(k, 1); else { const n = prompt('ملاحظة على الصفحة ' + P.page + ' (اختياري)', ''); b.bm.push({ p: P.page, n: (n || '').trim() }); } save(b); t.classList.toggle('on', k < 0); toast(k >= 0 ? 'اتشالت العلامة' : 'اتحفظت العلامة — هتلاقيها في 🔖 علاماتي'); } else if (t.dataset.sp) { P.spread = P.spread === 2 ? 1 : 2; saveSt(); renderPane(i); } else if (t.dataset.z) { P.zoom = Math.max(.6, Math.min(3, (P.zoom || 1) + .25 * +t.dataset.z)); saveSt(); renderPane(i); } };
  pe.querySelector('.bsel').onchange = e => { P.id = e.target.value; P.page = (bookById(P.id) || {}).lp || 1; RD.panes.forEach(q => { if (q.kind === 'sum') q.id = P.id; }); saveSt(); showReader(); setTimeout(() => syncSums(P.id, P.page), 300); };
  pe.querySelector('.pgi').onchange = e => { P.page = +e.target.value || 1; saveSt(); renderPane(i); syncSums(P.id, P.page); };
  let sx = 0, sy = 0; body.ontouchstart = e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }; body.ontouchend = e => { if (RD.tool !== 'hand' || (P.zoom || 1) > 1.05) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) flip(i, dx > 0 ? 1 : -1); };
  const pages = P.spread === 2 ? [P.page, P.page + 1] : [P.page], holder = document.createElement('div'); holder.className = 'spread'; body.appendChild(holder);
  await loadInk(b.id); const bw = body.clientWidth || 360, Wd = Math.max(200, Math.min(900, Math.floor((bw - 14 * (pages.length + 1)) / pages.length)) * (P.zoom || 1));
  for (const n of pages) { if (n > b.np || tok !== P.tok) continue; holder.appendChild(await buildPage(P, b, n, Wd, tok)); }
  save(b);
}
function flip(i, d) { const P = RD.panes[i]; if (!P || P.kind === 'sum') return; const b = bookById(P.id); if (!b) return; const step = (P.spread === 2 ? 2 : 1) * d; const np = Math.max(1, Math.min(b.np, P.page + step)); if (np === P.page) return; P.page = np; saveSt(); renderPane(i); syncSums(P.id, np); }

/* ---------- صفحة ---------- */
async function buildPage(P, b, n, Wd, tok) {
  const pg = document.createElement('div'); pg.className = 'pg'; pg.dataset.n = n; pg.style.width = Wd + 'px'; const ink = document.createElement('canvas'); ink.className = 'ink'; const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = H => { pg.style.height = H + 'px'; ink.style.width = Wd + 'px'; ink.style.height = H + 'px'; ink.width = Math.round(Wd * dpr); ink.height = Math.round(H * dpr); redraw(ink, (INK[b.id][n] || [])); };
  pg._b = b; pg._n = n;
  if (b.fmt === 'pdf') {
    const doc = await getDoc(b), page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 }), H = Math.round(Wd * v1.height / v1.width); size(H); const cv = document.createElement('canvas'); cv.className = 'bg'; pg.appendChild(cv); pg.appendChild(ink);
    const v = page.getViewport({ scale: Wd * dpr / v1.width }); cv.width = v.width; cv.height = v.height; cv.style.width = Wd + 'px'; cv.style.height = H + 'px'; page.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise.catch(() => { });
  } else if (b.fmt === 'img') {
    const imgs = await getImgs(b), im = new Image(); im.className = 'bg'; im.style.width = '100%'; im.src = URL.createObjectURL(imgs[n - 1]); size(Math.round(Wd * 1.4)); pg.appendChild(im); pg.appendChild(ink);
    im.onload = () => { size(Math.round(Wd * im.naturalHeight / im.naturalWidth)); };
  } else {
    const txt = (await pagesRange(b.id, n, n))[0] || '', tx = document.createElement('div'); tx.className = 'txp'; const sc = Wd / 600; tx.style.transform = `scale(${sc})`; tx.innerHTML = txt.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : `<span class="w">${esc(w)}</span>`).join('') + `<div class="pno">${n}</div>`; size(Math.round(Wd * 1.5)); pg.appendChild(tx); pg.appendChild(ink);
  }
  attach(pg, ink, b, n); return pg;
}

/* ---------- رسم ---------- */
function drawStroke(g, s, W, H) { g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = s.c; g.globalAlpha = s.k === 'h' ? .38 : 1; g.lineWidth = Math.max(1, s.w * W); g.beginPath(); for (let i = 0; i < s.p.length; i += 2) { const x = s.p[i] * W, y = s.p[i + 1] * H; i ? g.lineTo(x, y) : g.moveTo(x, y); } if (s.p.length === 2) g.lineTo(s.p[0] * W + .1, s.p[1] * H); g.stroke(); g.restore(); }
function redraw(ink, strokes, extra) { const g = ink.getContext('2d'); g.clearRect(0, 0, ink.width, ink.height); strokes.forEach(s => drawStroke(g, s, ink.width, ink.height)); if (extra) drawStroke(g, extra, ink.width, ink.height); }
function attach(pg, ink, b, n) {
  let cur = null, erased = null;
  const rel = e => { const r = ink.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 10000) / 10000, Math.round((e.clientY - r.top) / r.height * 10000) / 10000]; };
  const arr = () => INK[b.id][n] || (INK[b.id][n] = []);
  ink.onpointerdown = e => {
    if (RD.tool === 'hand') return; if (e.pointerType === 'pen') penSeen = true; else if (e.pointerType === 'touch' && penSeen) return; e.preventDefault(); ink.setPointerCapture(e.pointerId);
    if (RD.tool === 'er') { erased = []; eraseAt(rel(e)); return; }
    const hl = RD.tool === 'hl'; cur = { k: hl ? 'h' : 'p', c: hl ? HLC[RD.hc] : PEN[RD.pc], hc: hl ? RD.hc : undefined, w: hl ? RD.sz.hl * 0.007 : RD.sz.pen / 800, p: rel(e) };
  };
  const eraseAt = pt => { const a = arr(), r = .02; for (let k = a.length - 1; k >= 0; k--) { const s = a[k]; let hit = false; for (let i = 0; i < s.p.length; i += 2) if (Math.abs(s.p[i] - pt[0]) < r + s.w / 2 && Math.abs(s.p[i + 1] - pt[1]) < r * 1.4 + s.w / 2) { hit = true; break; } if (hit) { erased.push({ s, k }); a.splice(k, 1); } } if (erased.length) redraw(ink, a); };
  ink.onpointermove = e => { if (RD.tool === 'er' && erased) { eraseAt(rel(e)); return; } if (!cur) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; evs.forEach(ev => cur.p.push(...rel(ev))); redraw(ink, arr(), cur); };
  const end = async e => {
    if (erased) { if (erased.length) { undo.push({ t: 'er', id: b.id, n, items: erased }); saveInk(b.id); } erased = null; return; } if (!cur) return; const s = cur; cur = null;
    if (s.k === 'h' && s.p.length > 4) { let mn = 1, mx = 0, my = 0, ny = 1, sy = 0, c = 0; for (let i = 0; i < s.p.length; i += 2) { mn = Math.min(mn, s.p[i]); mx = Math.max(mx, s.p[i]); ny = Math.min(ny, s.p[i + 1]); my = Math.max(my, s.p[i + 1]); sy += s.p[i + 1]; c++; } if ((my - ny) * (ink.height / ink.width) < s.w * 1.3 || (my - ny) < .012) s.p = [mn, sy / c, mx, sy / c]; }
    arr().push(s); undo.push({ t: 'add', id: b.id, n, s }); redraw(ink, arr()); saveInk(b.id);
    if (s.k === 'h') { try { s.t = await snippet(b, n, s, pg); } catch (er) { console.error('snip', er && er.message); s.t = ''; } saveInk(b.id); }
  };
  ink.onpointerup = end; ink.onpointercancel = end;
}
function doUndo() {
  const u = undo.pop(); if (!u) return; const a = INK[u.id][u.n] || (INK[u.id][u.n] = []);
  if (u.t === 'add') { const k = a.indexOf(u.s); if (k >= 0) a.splice(k, 1); } else u.items.sort((x, y) => x.k - y.k).forEach(it => a.splice(Math.min(it.k, a.length), 0, it.s));
  saveInk(u.id); RD.el.querySelectorAll('div.pg').forEach(pg => { if (pg._b.id === u.id && pg._n === u.n) redraw(pg.querySelector('.ink'), a); });
}

/* ---------- استخراج النص المظلَّل ---------- */
async function geoOf(b, n) {
  const key = b.id + ':' + n; if (GEO[key]) return GEO[key]; const doc = await getDoc(b), page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
  return GEO[key] = { w: v.width, h: v.height, items: tc.items.filter(it => it.str && it.str.trim()).map(it => { const t = pdfjs.Util.transform(v.transform, it.transform), h = Math.hypot(t[2], t[3]) || it.height || 10, w = it.width || 5; return { s: it.str, x0: t[4] / v.width, x1: (t[4] + w) / v.width, y0: (t[5] - h * .95) / v.height, y1: (t[5] + h * .25) / v.height, rtl: /[֐-ࣿ]/.test(it.str) }; }) };
}
const pts = s => { const o = []; for (let i = 0; i < s.p.length; i += 2) o.push([s.p[i], s.p[i + 1]]); if (o.length === 2) { const [a, b] = o; for (let k = 1; k < 12; k++) o.push([a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12]); } return o; };
function interp(P) { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], (b[1] - a[1]) * 1.4) / .01)); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } if (P.length) o.push(P[P.length - 1]); return o; }
async function snippet(b, n, s, pg) {
  const P = interp(pts(s)), rx = s.w / 2; let out = [];
  if (b.fmt === 'pdf') {
    const g = await geoOf(b, n), ry = rx * g.w / g.h; if (!g.items.length) return '';
    for (const it of g.items) { const h = P.filter(p => p[0] >= it.x0 - rx && p[0] <= it.x1 + rx && p[1] >= it.y0 - ry * .6 && p[1] <= it.y1 + ry * .6); if (!h.length) continue; const wd = Math.max(1e-4, it.x1 - it.x0), mn = Math.min(...h.map(p => p[0])), mx = Math.max(...h.map(p => p[0])), f0 = Math.max(0, Math.min(1, (mn - it.x0) / wd)), f1 = Math.max(0, Math.min(1, (mx - it.x0) / wd)), L = it.s.length; let a = it.rtl ? Math.floor((1 - f1) * L) : Math.floor(f0 * L), z = it.rtl ? Math.ceil((1 - f0) * L) : Math.ceil(f1 * L); if (a > 0) { const sp = it.s.lastIndexOf(' ', a - 1); a = sp < 0 ? 0 : sp + 1; } if (z < L) { const sp = it.s.indexOf(' ', z); z = sp < 0 ? L : sp; } out.push(it.s.slice(a, z).trim()); }
  } else if (b.fmt === 'txt') {
    const r0 = pg.getBoundingClientRect(), ry = rx * r0.width / r0.height;
    pg.querySelectorAll('.w').forEach(w => { const r = w.getBoundingClientRect(), x0 = (r.left - r0.left) / r0.width, x1 = (r.right - r0.left) / r0.width, y0 = (r.top - r0.top) / r0.height, y1 = (r.bottom - r0.top) / r0.height; if (P.some(p => p[0] >= x0 - rx * .3 && p[0] <= x1 + rx * .3 && p[1] >= y0 - ry * .6 && p[1] <= y1 + ry * .6)) out.push(w.textContent); });
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/* ---------- تجميع التظليلات ---------- */
const EM = { y: '🟡', g: '🟢', p: '🩷', b: '🔵' };
export async function collectItems(b) {
  const ink = await loadInk(b.id), items = [];
  Object.keys(ink).map(Number).sort((a, c) => a - c).forEach(n => (ink[n] || []).forEach(s => { if (s.k === 'h') items.push({ n, c: s.hc || 'y', t: s.t || '', s, src: 'page' }); }));
  await loadTrees(b); const tree = treeOf(b);
  Object.entries(b.hl || {}).forEach(([id, h]) => { if (!h.c && !h.n) return; const nd = getNode(tree, id); if (nd) items.push({ n: parseInt(nd.p) || 0, c: h.c || 'y', t: nd.t + (nd.d ? ' — ' + nd.d : ''), note: h.n, src: 'node' }); });
  return items;
}
export const collectMd = (b, items) => { let o = `# تظليلاتي — ${b.title}\n\n`; ['y', 'g', 'p', 'b'].forEach(c => { const l = items.filter(i => i.c === c); if (!l.length) return; o += `## ${EM[c]} ${CFG.cl[c]}\n\n`; l.forEach(i => o += `- ${i.n ? '[ص ' + i.n + '] ' : ''}${i.t || '(تظليل على صورة)'}${i.note ? '\n  - 📝 ' + i.note : ''}\n`); o += '\n'; }); return o; };
async function cropOf(b, it) {
  if (b.fmt !== 'pdf') return null; const doc = await getDoc(b), c = await pageCanvas(doc, it.n, 2.2), s = it.s; let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (let i = 0; i < s.p.length; i += 2) { x0 = Math.min(x0, s.p[i]); x1 = Math.max(x1, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); y1 = Math.max(y1, s.p[i + 1]); } const r = s.w * 0.6;
  const sx = Math.max(0, (x0 - r) * c.width), sy = Math.max(0, (y0 - r * 1.4) * c.height), sw = Math.min(c.width - sx, (x1 - x0 + 2 * r) * c.width), sh = Math.min(c.height - sy, (y1 - y0 + 2.8 * r) * c.height); const o = document.createElement('canvas'); o.width = Math.max(10, sw); o.height = Math.max(10, sh); o.getContext('2d').drawImage(c, sx, sy, sw, sh, 0, 0, o.width, o.height); c.width = c.height = 0; return o;
}
export async function renderCollect(host, b) {
  host.innerHTML = '<div class="sm">جارٍ التجميع…</div>'; const items = await collectItems(b); let flt = '';
  const draw = () => {
    const l = items.filter(i => !flt || i.c === flt);
    host.innerHTML = `<div class="row">${['', 'y', 'g', 'p', 'b'].map(c => `<button class="btn${flt === c ? ' p' : ''}" data-f="${c}">${c ? EM[c] + ' ' + esc(CFG.cl[c]) : 'الكل'}</button>`).join('')}</div><div class="row"><button class="btn" data-cp="1">📋 نسخ الكل</button><button class="btn" data-ex="1">📤 تصدير MD</button></div><div class="sm">${l.length} تظليل</div>` + (l.length ? l.map((i, k) => `<div class="nd h${i.c}" data-k="${items.indexOf(i)}"><div class="nt">${i.n ? `<a class="pg" data-go="${i.n}">ص <bdi>${i.n}</bdi></a> ` : ''}<span class="tt">${i.t ? esc(i.t) : '<i class="sm">(تظليل على صورة — بجهّز النص…)</i>'}</span></div>${i.note ? `<div class="nn">📝 ${esc(i.note)}</div>` : ''}<div class="th"></div></div>`).join('') : '<div class="empty">ظلّل بالهايلايت 🖍 على الكتاب في القارئ، أو لوّن نقط في الملخص، وهتتجمع هنا.</div>');
    host.onclick = e => { const f = e.target.closest('[data-f]'); if (f) { flt = f.dataset.f; draw(); return; } if (e.target.closest('[data-cp]')) { navigator.clipboard.writeText(collectMd(b, items)).then(() => toast('اتنسخ')); return; } if (e.target.closest('[data-ex]')) { S.share && S.share(b.title + '-تظليلات.md', collectMd(b, items), 'text/markdown'); return; } const g = e.target.closest('[data-go]'); if (g) openReader(b.id, +g.dataset.go); };
    // استخراج نص الصور المظلَّلة بدون نص (محلي)
    (async () => { let cnt = 0; for (const el of host.querySelectorAll('.nd[data-k]')) { const it = items[+el.dataset.k]; if (it.src !== 'page' || cnt > 40) continue; try { const cv = await cropOf(b, it); if (!cv) continue; cv.style.maxWidth = '100%'; cv.style.borderRadius = '8px'; if (!it.t && S.running == null) { try { it.t = await ocrCanvas(cv); it.s.t = it.t; el.querySelector('.tt').textContent = it.t || ''; cnt++; (async () => { })(); } catch (e) { } } el.querySelector('.th').appendChild(cv); } catch (e) { } } if (items.some(i => i.src === 'page' && i.s.t)) inkPut(b.id, INK[b.id]); await dropPool(); })();
  };
  draw();
}
function collectSheet(b) {
  const d = document.createElement('div'); d.className = 'sh'; d.style.zIndex = 300; d.innerHTML = `<div class="shi"><b>⭐ تظليلاتي — ${esc(b.title)}</b><div id="cl"></div><button class="btn" data-x="1">إغلاق</button></div>`; document.body.appendChild(d);
  d.onclick = e => { if (e.target === d || e.target.dataset.x) d.remove(); }; renderCollect(d.querySelector('#cl'), b);
}


/* ---------- نافذة الملخص (جنب الكتاب) ---------- */
async function renderSum(i) {
  const P = RD.panes[i], pe = $('#rd').querySelector(`.pane[data-i="${i}"]`); if (!pe) return; const b = bookById(P.id); if (!b) return;
  await loadTrees(b);
  pe.innerHTML = `<div class="ph"><span class="sm">🌳 الملخص</span><select class="bsel" data-ssel="1">${S.books.filter(x => x.chunks && x.chunks.length).map(x => `<option value="${x.id}"${x.id === P.id ? ' selected' : ''}>${esc(x.title.slice(0, 40))}</option>`).join('')}</select><button class="rb${P.sync === false ? '' : ' on'}" data-sy="1" title="يتحرك مع صفحة الكتاب">🔗</button><button class="rb" data-sf="1" title="روح لمكان الصفحة الحالية">🎯</button></div><div class="pb2 sumb"></div>`;
  pe.onpointerdown = () => { RD.act = i; };
  fillSum(i);
  pe.querySelector('.ph').onclick = e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.sy) { P.sync = P.sync === false; saveSt(); t.classList.toggle('on', P.sync !== false); if (P.sync) { const bp = RD.panes[ab()]; syncSums(P.id, bp.page); } } else if (t.dataset.sf) { const bp = RD.panes[ab()]; syncSums(P.id, bp.page, 1); } };
  pe.querySelector('[data-ssel]').onchange = e => { P.id = e.target.value; saveSt(); renderSum(i); };
  pe.querySelector('.sumb').onclick = e => {
    const x = s => e.target.closest(s), body = pe.querySelector('.sumb'); let t;
    const keep = f => { const y = body.scrollTop; f(); fillSum(i); body.scrollTop = y; };
    if ((t = x('[data-tg]'))) keep(() => toggleOpen(b, t.dataset.tg));
    else if ((t = x('[data-cg]'))) keep(() => toggleCg(b, +t.dataset.cg));
    else if ((t = x('[data-pg]'))) { const bi = RD.panes.findIndex(q => q.kind !== 'sum' && q.id === b.id); const k = bi >= 0 ? bi : ab(); RD.panes[k].id = b.id; RD.panes[k].page = +t.dataset.pg || 1; saveSt(); renderPane(k); }
    else if ((t = x('[data-sel]'))) nodeSheet(b, t.dataset.sel, () => keep(() => { }));
  };
}
function fillSum(i) {
  const P = RD.panes[i], b = bookById(P.id), body = $('#rd').querySelector(`.pane[data-i="${i}"] .sumb`); if (!body || !b) return;
  const h = sumHtml(b, ''); body.innerHTML = h || '<div class="empty">الملخص لسه ما ظهرش — هيظهر هنا أول ما يخلص أول جزء.</div>';
}
export function syncSums(bookId, page, force) {
  if (!RD) return; const b = bookById(bookId); if (!b) return;
  RD.panes.forEach((P, i) => {
    if (P.kind !== 'sum' || P.id !== bookId || (P.sync === false && !force)) return;
    const loc = locate(b, page); const pe = $('#rd').querySelector(`.pane[data-i="${i}"]`), body = pe && pe.querySelector('.sumb'); if (!body) return;
    body.querySelectorAll('.nd.cur').forEach(z => z.classList.remove('cur'));
    if (!loc) { return; }
    revealNode(b, loc); save(b); fillSum(i);
    const el = body.querySelector(`.nd[data-id="${loc.id}"]`); if (el) { el.classList.add('cur'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  });
}
