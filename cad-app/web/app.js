/* كاد موبايل — واجهة العرض والأدوات */
import { parseDxf, aciHex } from './dxf.js';
import { build, snapIndex, nearestSnap, pick, dimEnts } from './geom.js';
import { saveDxf, makePdf } from './dxfw.js';
import { libSave, libList, libRead, libDelete, libShare, humanSize } from './library.js';
import { colFix, drawR, drawTexts, renderPages, pagesToPdf } from './layoutpdf.js';

const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const S = { M: null, R: null, SI: null, name: '', v: { cx: 0, cy: 0, s: 1 }, tool: 'pan', pts: [], U: [], hist: [], redo: [], cur: '0', snap: true, ortho: false, sel: null, c: null, dimMode: 'a', done: false, uP: new Map(), uT: [], uS: [], fit: 1, W: 300, H: 300, k: 1 };
window.__cad = S;
const PI2 = Math.PI * 2, DPR = () => Math.min(3, window.devicePixelRatio || 1);

/* ---------- أدوات صغيرة ---------- */
let tt = 0; function toast(m, ms = 2600) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => t.style.display = 'none', ms); }
const busy = (on, m) => { $('busy').style.display = on ? 'flex' : 'none'; if (m) $('busyT').textContent = m; };
const fmt = (n, d = 3) => { if (!isFinite(n)) return '—'; const s = (+n).toFixed(d); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; };
const nice = v => { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return p * (f < 1.4 ? 1 : f < 2.2 ? 2 : f < 3.5 ? 2.5 : f < 7 ? 5 : 10); };
const UN = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };
const unit = () => UN[parseInt(S.M && S.M.hdr['$INSUNITS'], 10)] || '';
const M2 = { mm: 1e-6, cm: 1e-4, m: 1, in: 0.00064516, ft: 0.09290304 };
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
const perim = (P, closed) => { let l = 0; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) l += dist(P[i], P[(i + 1) % P.length]); return l; };
const org = () => S.R ? S.R.org : [0, 0];
const raw = p => [p[0] + org()[0], p[1] + org()[1]];

/* ---------- حفظ/مشاركة ---------- */
function saveBlob(name, bytes) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
async function share(name, bytes) {
  const C = window.Capacitor; if (!(C && C.isNativePlatform && C.isNativePlatform())) return false;
  try {
    const FS = C.registerPlugin('Filesystem'), SH = C.registerPlugin('Share'); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const w = await FS.writeFile({ path: name, data: btoa(s), directory: 'CACHE' }); await SH.share({ title: name, url: w.uri, dialogTitle: 'حفظ / إرسال ' + name }); return true;
  } catch (e) { return false; }
}
async function out(name, bytes) { let nm = name; try { nm = await libSave(name, bytes); } catch (e) { } if (!(await share(nm, bytes))) saveBlob(nm, bytes); }

/* ---------- قراءة الملف ---------- */
let W_ = null, wseq = 0; const wait = {};
function endWorker() { if (W_) { try { W_.terminate(); } catch (e) { } W_ = null; } for (const k in wait) { wait[k].rej(new Error('اتقفل')); delete wait[k]; } }
function toDxf(buf, target, mode) {
  return new Promise((res, rej) => {
    if (!W_) { W_ = new Worker('./worker.js', { type: 'module' }); W_.onmessage = e => { const w = wait[e.data.id]; if (w) { delete wait[e.data.id]; e.data.ok ? w.res(e.data) : w.rej(new Error(e.data.err)); } }; W_.onerror = () => endWorker(); }
    const id = ++wseq, sz = buf.byteLength / 1048576; wait[id] = { res, rej };
    W_.postMessage({ id, buf, target, mode }, [buf]);
    setTimeout(() => { if (wait[id]) { endWorker(); rej(new Error('الملف كبير والتحويل خد وقت طويل')); } }, Math.min(900e3, 90e3 + 20e3 * sz));
  });
}
function decode(u8) { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1256').decode(u8); } }

async function load(file) {
  busy(true, 'جاري قراءة الملف…');
  try {
    const buf = await file.arrayBuffer(); const isDwg = /\.dwg$/i.test(file.name) || (!/\.dxf$/i.test(file.name) && new Uint8Array(buf, 0, 2)[0] === 0x41 && new Uint8Array(buf, 0, 2)[1] === 0x43);
    let u8;
    if (isDwg) { busy(true, 'تحويل DWG → DXF على الجهاز…'); const r = await toDxf(buf, 2010, 'dwg'); u8 = new Uint8Array(r.bytes); endWorker(); }
    else u8 = new Uint8Array(buf);
    busy(true, 'تحليل الرسم…'); await new Promise(r => setTimeout(r, 30));
    const M = parseDxf(decode(u8)); if (!M.ents.length) throw new Error('الملف مفيهوش عناصر رسم ظاهرة');
    S.M = M; S.name = file.name.replace(/\.(dwg|dxf)$/i, ''); S.U = []; S.hist = []; S.redo = []; S.pts = []; S.sel = null; S.done = false;
    let R = build(M, [0, 0]); const c = [(R.bb[0] + R.bb[2]) / 2, (R.bb[1] + R.bb[3]) / 2];
    if (Math.hypot(c[0], c[1]) > 1000) { const o = [Math.round(c[0]), Math.round(c[1])]; R = build(M, o); }
    S.R = R; S.SI = snapIndex(R);
    const names = [...M.layers.keys()]; S.cur = names.find(n => n !== '0' && !/^defpoints$/i.test(n)) || '0';
    $('fn').textContent = file.name; $('welcome').style.display = 'none'; rebuildU(); fit(); setTool('pan'); syncUndo();
    toast('تم فتح الرسم: ' + R.n + ' عنصر، ' + R.layers.size + ' طبقة، ' + M.layouts.length + ' Layout');
  } catch (e) { endWorker(); toast('مقدرتش أفتح الملف: ' + (e && e.message || e), 5000); }
  busy(false);
}
function rebuildR() {
  const on = new Map([...S.R.layers].map(([k, l]) => [k, l.on])); const o = S.R.org;
  S.R = build(S.M, o); for (const [k, l] of S.R.layers) if (on.has(k)) l.on = on.get(k);
  S.SI = snapIndex(S.R); rebuildU(); need();
}

/* ---------- كائنات المستخدم ---------- */
function bbOf(e) {
  const o = org(); let b;
  if (e.t === 'LINE') b = [Math.min(e.a[0], e.b[0]), Math.min(e.a[1], e.b[1]), Math.max(e.a[0], e.b[0]), Math.max(e.a[1], e.b[1])];
  else if (e.t === 'POLY') { const X = e.pts.map(p => p[0]), Y = e.pts.map(p => p[1]); b = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }
  else if (e.t === 'CIRCLE') b = [e.c[0] - e.r, e.c[1] - e.r, e.c[0] + e.r, e.c[1] + e.r];
  else if (e.t === 'TEXT') b = [e.p[0], e.p[1], e.p[0] + e.h * e.txt.length * 0.6, e.p[1] + e.h];
  else { const bs = e.sub.map(bbOf); b = [Math.min(...bs.map(x => x[0])), Math.min(...bs.map(x => x[1])), Math.max(...bs.map(x => x[2])), Math.max(...bs.map(x => x[3]))].map((v, i) => v + (i < 2 ? o[i] : o[i - 2])); }
  return [b[0] - o[0], b[1] - o[1], b[2] - o[0], b[3] - o[1]];
}
function rebuildU() {
  if (!S.R) return; const m = new Map(), tx = [], sn = [], o = S.R.org; const P = c => { let p = m.get(c); if (!p) m.set(c, p = new Path2D()); return p; };
  const add = e => {
    const L = S.R.layers.get(e.layer), col = e.color != null && e.color !== 256 ? aciHex(e.color) : (L ? aciHex(L.color) : '#ffffff');
    if (e.t === 'LINE') { const p = P(col); p.moveTo(e.a[0] - o[0], e.a[1] - o[1]); p.lineTo(e.b[0] - o[0], e.b[1] - o[1]); sn.push({ x: e.a[0] - o[0], y: e.a[1] - o[1], t: 1 }, { x: e.b[0] - o[0], y: e.b[1] - o[1], t: 1 }, { x: (e.a[0] + e.b[0]) / 2 - o[0], y: (e.a[1] + e.b[1]) / 2 - o[1], t: 2 }); }
    else if (e.t === 'POLY') { const p = P(col); e.pts.forEach((q, i) => { i ? p.lineTo(q[0] - o[0], q[1] - o[1]) : p.moveTo(q[0] - o[0], q[1] - o[1]); sn.push({ x: q[0] - o[0], y: q[1] - o[1], t: 1 }); }); if (e.closed) p.closePath(); }
    else if (e.t === 'CIRCLE') { const p = P(col), x = e.c[0] - o[0], y = e.c[1] - o[1]; p.moveTo(x + e.r, y); p.arc(x, y, e.r, 0, PI2); sn.push({ x, y, t: 3 }, { x: x + e.r, y, t: 5 }, { x: x - e.r, y, t: 5 }, { x, y: y + e.r, t: 5 }, { x, y: y - e.r, t: 5 }); }
    else if (e.t === 'TEXT') tx.push({ x: e.p[0] - o[0], y: e.p[1] - o[1], h: e.h, rot: e.rot || 0, txt: e.txt, col, al: e.al || 0, vl: e.vl || 0, mt: 0, xs: 1 });
    else if (e.t === 'DIMU') for (const s of e.sub) add(s);
  };
  for (const e of S.U) { e.bb = bbOf(e); add(e); }
  S.uP = m; S.uT = tx; S.uS = sn;
}
function addEnt(e) {
  e.layer = S.cur; e.color = 256; e.user = 1; if (e.t === 'DIMU') e.sub = dimEnts(e);
  S.U.push(e); S.hist.push({ k: 'add', e }); S.redo = []; rebuildU(); syncUndo(); need();
}
function syncUndo() { $('bUndo').disabled = !S.hist.length; $('bRedo').disabled = !S.redo.length; }
function undo() {
  const h = S.hist.pop(); if (!h) return; S.redo.push(h);
  if (h.k === 'add') S.U.splice(S.U.indexOf(h.e), 1); else if (h.k === 'udel') S.U.splice(h.i, 0, h.e); else if (h.k === 'del') { h.e.del = false; rebuildR(); }
  S.sel = null; res(null); rebuildU(); syncUndo(); need();
}
function redo() {
  const h = S.redo.pop(); if (!h) return; S.hist.push(h);
  if (h.k === 'add') S.U.push(h.e); else if (h.k === 'udel') S.U.splice(S.U.indexOf(h.e), 1); else if (h.k === 'del') { h.e.del = true; rebuildR(); }
  S.sel = null; res(null); rebuildU(); syncUndo(); need();
}
function delSel() {
  const e = S.sel; if (!e) return;
  if (e.user) { const i = S.U.indexOf(e); S.U.splice(i, 1); S.hist.push({ k: 'udel', e, i }); }
  else { e.del = true; S.hist.push({ k: 'del', e }); rebuildR(); }
  S.redo = []; S.sel = null; res(null); rebuildU(); syncUndo(); need();
}

/* ---------- العرض ---------- */
const w2s = (x, y) => [(x - S.v.cx) * S.v.s + S.W / 2, S.H / 2 - (y - S.v.cy) * S.v.s];
const s2w = (sx, sy) => [S.v.cx + (sx - S.W / 2) / S.v.s, S.v.cy - (sy - S.H / 2) / S.v.s];
function fit() {
  if (!S.R) return; const b = S.R.bb; const w = Math.max(1e-9, b[2] - b[0]), h = Math.max(1e-9, b[3] - b[1]);
  S.v.s = Math.min(S.W / w, S.H / h) * 0.92; S.fit = S.v.s; S.v.cx = (b[0] + b[2]) / 2; S.v.cy = (b[1] + b[3]) / 2; need();
}
function resize() { const r = cv.parentElement.getBoundingClientRect(); S.W = Math.max(50, r.width); S.H = Math.max(50, r.height); S.k = DPR(); cv.width = Math.round(S.W * S.k); cv.height = Math.round(S.H * S.k); need(); }
let dirty = false; function need() { if (!dirty) { dirty = true; requestAnimationFrame(frame); } }
function render(c, W, H, v, o) {
  const k = o.k || 1, s = v.s; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = o.print ? '#ffffff' : '#0a1626'; c.fillRect(0, 0, W * k, H * k);
  const R = S.R; if (!R) return; const Mx = [s, 0, 0, -s, W / 2 - v.cx * s, H / 2 + v.cy * s], oo = { k, lw: o.lw || 1, print: o.print, W, H };
  drawR(c, R, Mx, oo);
  c.save(); c.setTransform(k * s, 0, 0, -k * s, k * Mx[4], k * Mx[5]); c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 1.3 * (o.lw || 1) / s; for (const [col, p] of S.uP) { c.strokeStyle = colFix(col, o.print); c.stroke(p); } c.restore();
  c.save(); c.setTransform(k, 0, 0, k, 0, 0); drawTexts(c, S.uT, Mx, oo); c.restore();
}
function marker(c, x, y, t) {
  c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.beginPath(); const r = 7;
  if (t === 1) c.rect(x - r, y - r, 2 * r, 2 * r); else if (t === 2) { c.moveTo(x, y - r); c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); c.closePath(); } else if (t === 3) c.arc(x, y, r, 0, PI2); else if (t === 5) { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); } else { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); }
  c.stroke();
}
function overlay(c) {
  const T = S.tool, P = S.pts.map(p => w2s(p[0] - org()[0], p[1] - org()[1])), cu = S.c; c.setTransform(S.k, 0, 0, S.k, 0, 0); c.lineWidth = 2; c.font = '13px sans-serif'; c.direction = 'ltr';
  const lab = (t, x, y) => { c.fillStyle = '#06182add'; const w = c.measureText(t).width + 10; c.fillRect(x - w / 2, y - 22, w, 20); c.fillStyle = '#22d3ee'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y - 12); };
  const cs = cu ? w2s(cu.x, cu.y) : null, active = ['dist', 'area', 'xy', 'line', 'poly', 'rect', 'circ', 'text', 'dim'].includes(T);
  c.strokeStyle = '#22d3ee'; c.fillStyle = '#22d3ee33';
  const pl = (arr, close) => { c.beginPath(); arr.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); };
  if (P.length || (S.done && P.length)) {
    const A = cs && !S.done ? [...P, cs] : P;
    if (T === 'dist' || T === 'line' || T === 'poly') { pl(A); c.stroke(); if (T === 'dist' && A.length === 2) { const r0 = raw(s2w(A[0][0], A[0][1])), r1 = raw(s2w(A[1][0], A[1][1])); lab(fmt(dist(r0, r1)) + ' ' + unit(), (A[0][0] + A[1][0]) / 2, (A[0][1] + A[1][1]) / 2); } }
    else if (T === 'area') { pl(A, A.length > 2); if (A.length > 2) c.fill(); c.stroke(); }
    else if (T === 'rect' && cs && P.length === 1) { c.beginPath(); c.rect(P[0][0], P[0][1], cs[0] - P[0][0], cs[1] - P[0][1]); c.stroke(); }
    else if (T === 'circ' && cs && P.length === 1) { c.beginPath(); c.arc(P[0][0], P[0][1], Math.hypot(cs[0] - P[0][0], cs[1] - P[0][1]), 0, PI2); c.stroke(); lab('r = ' + fmt(dist(raw(s2w(P[0][0], P[0][1])), raw(cu ? [cu.x, cu.y] : [0, 0]))), P[0][0], P[0][1] - 4); }
    else if (T === 'dim' && cs) {
      if (P.length === 1) { pl([P[0], cs]); c.stroke(); }
      else if (P.length === 2) { const sub = dimEnts({ p1: S.pts[0], p2: S.pts[1], d3: raw([cu.x, cu.y]), mode: S.dimMode, h: dimH() }); for (const e of sub) { if (e.t === 'LINE') { const a = w2s(e.a[0] - org()[0], e.a[1] - org()[1]), b = w2s(e.b[0] - org()[0], e.b[1] - org()[1]); pl([a, b]); c.stroke(); } else { const a = w2s(e.p[0] - org()[0], e.p[1] - org()[1]); lab(e.txt, a[0], a[1]); } } }
    }
    c.fillStyle = '#22d3ee'; for (const p of P) { c.beginPath(); c.arc(p[0], p[1], 4, 0, PI2); c.fill(); }
  }
  if (S.sel && S.sel.bb) { const b = S.sel.bb, a = w2s(b[0], b[3]), z = w2s(b[2], b[1]), p = 6; c.strokeStyle = '#f472b6'; c.setLineDash([6, 4]); c.strokeRect(a[0] - p, a[1] - p, z[0] - a[0] + 2 * p, z[1] - a[1] + 2 * p); c.setLineDash([]); }
  if (cs && active) { c.strokeStyle = '#ffffffaa'; c.lineWidth = 1; c.beginPath(); c.moveTo(cs[0] - 14, cs[1]); c.lineTo(cs[0] + 14, cs[1]); c.moveTo(cs[0], cs[1] - 14); c.lineTo(cs[0], cs[1] + 14); c.stroke(); if (cu.sn) marker(c, cs[0], cs[1], cu.sn.t); }
}
function frame() {
  dirty = false; render(ctx, S.W, S.H, S.v, { k: S.k, lw: 1 }); if (S.R) overlay(ctx);
  if (S.c && S.R) { const r = raw([S.c.x, S.c.y]); $('stC').textContent = 'X: ' + fmt(r[0], 3) + '   Y: ' + fmt(r[1], 3); }
  $('stI').textContent = S.R ? 'طبقة الرسم: ' + S.cur + (unit() ? ' · ' + unit() : '') : '';
}

/* ---------- الأدوات ---------- */
const dimH = () => nice(13 / S.v.s);
function res(html, btns) {
  const r = $('res'); if (!html) { r.style.display = 'none'; return; } r.innerHTML = html; r.style.display = 'block';
  if (btns && btns.length) { const d = document.createElement('div'); d.className = 'bt'; btns.forEach(b => { const x = document.createElement('button'); x.textContent = b[0]; if (b[2]) x.className = b[2]; x.onclick = ev => { ev.stopPropagation(); b[1](); }; d.appendChild(x); }); r.appendChild(d); }
}
function hint() {
  const n = S.pts.length, T = S.tool;
  const H = { pan: 'Drag to pan, pinch to zoom', sel: 'Select objects: tap an entity', dist: n ? 'DIST Specify second point:' : 'DIST Specify first point:', area: n < 3 ? 'AREA Specify corner points (3 or more):' : 'AREA Specify next point or [Finish]:', xy: 'ID Specify point:', line: n ? 'LINE Specify next point or [Finish]:' : 'LINE Specify first point:', poly: n ? 'PLINE Specify next point or [Finish/Close]:' : 'PLINE Specify start point:', rect: n ? 'RECTANG Specify other corner point:' : 'RECTANG Specify first corner point:', circ: n ? 'CIRCLE Specify point on circumference:' : 'CIRCLE Specify center point:', text: 'TEXT Specify insertion point:', dim: n === 0 ? 'DIM Specify first extension line origin:' : n === 1 ? 'DIM Specify second extension line origin:' : 'DIM Specify dimension line location:' };
  $('cmdT').textContent = S.R ? (H[T] || '') : 'Open a DWG / DXF file';
}
function setTool(t) {
  S.tool = t; S.pts = []; S.done = false; S.sel = null; res(null);
  document.querySelectorAll('#rib [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t && (!b.dataset.dm || b.dataset.dm === S.dimMode)));
  hint(); need();
}
function finishPoly(closed) {
  if (S.pts.length < 2) { S.pts = []; hint(); need(); return; }
  addEnt({ t: 'POLY', pts: S.pts.map(p => [p[0], p[1], 0]), closed: !!closed && S.pts.length > 2 }); S.pts = []; res(null); hint();
}
function areaPanel() {
  const P = S.pts, a = area(P), u = unit(), m2 = M2[u];
  res(`<b>المساحة:</b> ${fmt(a)} ${u}²${m2 ? ' = ' + fmt(a * m2) + ' م²' : ''}<br><b>المحيط:</b> ${fmt(perim(P, true))} ${u}`, [['إنهاء', () => { S.done = true; hint(); need(); }, 'pri'], ['مسح', () => { S.pts = []; S.done = false; res(null); hint(); need(); }]]);
}
function commit(x, y) {
  const T = S.tool, p = raw([x, y]);
  if (S.done) { S.pts = []; S.done = false; res(null); }
  if (T === 'xy') { S.pts = [p]; res(`<b>X:</b> ${fmt(p[0])}<br><b>Y:</b> ${fmt(p[1])}`, [['مسح', () => { S.pts = []; res(null); need(); }]]); }
  else if (T === 'dist') {
    S.pts.push(p); if (S.pts.length === 2) { const [a, b] = S.pts, dx = b[0] - a[0], dy = b[1] - a[1], u = unit(); let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang < 0) ang += 360; res(`<b>المسافة:</b> ${fmt(Math.hypot(dx, dy))} ${u}<br>ΔX = ${fmt(dx)} · ΔY = ${fmt(dy)}<br>الزاوية: ${fmt(ang, 2)}°`, [['قياس جديد', () => { S.pts = []; S.done = false; res(null); hint(); need(); }, 'pri']]); S.done = true; }
  }
  else if (T === 'area') { S.pts.push(p); if (S.pts.length >= 3) areaPanel(); }
  else if (T === 'line') { S.pts.push(p); if (S.pts.length === 2) { addEnt({ t: 'LINE', a: S.pts[0], b: S.pts[1] }); S.pts = [S.pts[1]]; } res(S.pts.length ? 'متابعة الخط…' : null, S.pts.length ? [['إنهاء', () => { S.pts = []; res(null); hint(); need(); }]] : null); }
  else if (T === 'poly') { S.pts.push(p); if (S.pts.length >= 2) res(`${S.pts.length} نقاط`, [['إنهاء ✔', () => finishPoly(false), 'pri'], ['إغلاق وإنهاء', () => finishPoly(true)], ['تراجع نقطة', () => { S.pts.pop(); hint(); need(); }], ['إلغاء', () => { S.pts = []; res(null); hint(); need(); }, 'dg']]); }
  else if (T === 'rect') { S.pts.push(p); if (S.pts.length === 2) { const [a, b] = S.pts; addEnt({ t: 'POLY', pts: [[a[0], a[1], 0], [b[0], a[1], 0], [b[0], b[1], 0], [a[0], b[1], 0]], closed: true }); S.pts = []; } }
  else if (T === 'circ') { S.pts.push(p); if (S.pts.length === 2) { const r = dist(S.pts[0], S.pts[1]); if (r > 0) addEnt({ t: 'CIRCLE', c: S.pts[0], r }); S.pts = []; } }
  else if (T === 'text') { S.pts = [p]; askText(); }
  else if (T === 'dim') { S.pts.push(p); if (S.pts.length === 3) { addEnt({ t: 'DIMU', p1: S.pts[0], p2: S.pts[1], d3: S.pts[2], mode: S.dimMode, h: dimH(), dec: 2 }); S.pts = []; } }
  hint(); need();
}
function askText() { $('tTitle').textContent = 'نص جديد'; $('tVal').value = ''; $('tH').value = fmt(dimH() * 1.2, 4); $('shT').style.display = 'flex'; setTimeout(() => $('tVal').focus(), 80); }
$('tOk').onclick = () => { const t = $('tVal').value.trim(), h = parseFloat($('tH').value); $('shT').style.display = 'none'; if (t && h > 0 && S.pts.length) addEnt({ t: 'TEXT', p: S.pts[0], h, txt: t, rot: 0 }); S.pts = []; hint(); need(); };
$('tNo').onclick = () => { $('shT').style.display = 'none'; S.pts = []; need(); };

function selInfo(e) {
  const u = unit(), N = { LINE: 'خط', POLY: 'بولي لاين', CIRCLE: 'دائرة', ARC: 'قوس', TEXT: 'نص', MTEXT: 'نص متعدد', INSERT: 'بلوك', ELLIPSE: 'قطع ناقص', SPLINE: 'سبلاين', POINT: 'نقطة', HATCH: 'هاتش', SOLID: 'تظليل', DIMU: 'بُعد', MESH: 'سطح' };
  let h = `<b>${N[e.t] || e.t}</b> · طبقة: ${e.layer}`;
  if (e.t === 'LINE') { const l = dist(e.a, e.b); h += `<br>الطول: ${fmt(l)} ${u} · زاوية ${fmt((Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180 / Math.PI + 360) % 360, 2)}°`; }
  else if (e.t === 'CIRCLE') h += `<br>نق = ${fmt(e.r)} · المحيط ${fmt(PI2 * e.r)} · المساحة ${fmt(Math.PI * e.r * e.r)} ${u}²`;
  else if (e.t === 'ARC') { let sw = e.a1 - e.a0; while (sw <= 0) sw += PI2; h += `<br>نق = ${fmt(e.r)} · طول القوس ${fmt(e.r * sw)} ${u}`; }
  else if (e.t === 'POLY') { const P = e.pts; h += `<br>الطول: ${fmt(perim(P, e.closed))} ${u}` + (e.closed ? ` · المساحة ${fmt(area(P))} ${u}²` : '') + ` · ${P.length} نقطة`; }
  else if (e.t === 'TEXT' || e.t === 'MTEXT') h += `<br>${String(e.txt).slice(0, 120)}`; else if (e.t === 'INSERT') h += `<br>${e.name}`;
  res(h, [['🗑 حذف', delSel, 'dg'], ['إلغاء التحديد', () => { S.sel = null; res(null); need(); }]]);
}

/* ---------- الإدخال باللمس ---------- */
const P = new Map(); let g = null, tap = null, gestured = false;
function pt(ev) { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
function curAt(sx, sy, touch) {
  const active = !['pan', 'sel'].includes(S.tool); if (touch && active) sy -= 56;
  const w = s2w(sx, sy); let x = w[0], y = w[1], sn = null;
  if (S.R && active) {
    if (S.snap) { const rad = 20 / S.v.s; sn = nearestSnap(S.R, S.SI, x, y, rad, null); for (const q of S.uS) { const d = Math.hypot(q.x - x, q.y - y); if (d < rad && (!sn || d < Math.hypot(sn.x - x, sn.y - y))) sn = q; } }
    if (sn) { x = sn.x; y = sn.y; }
    else if (S.ortho && S.pts.length) { const l = S.pts[S.pts.length - 1], lx = l[0] - org()[0], ly = l[1] - org()[1]; if (Math.abs(x - lx) > Math.abs(y - ly)) y = ly; else x = lx; }
  }
  return { x, y, sn };
}
function doSelect(sx, sy) {
  if (!S.R) return; const w = s2w(sx, sy), tol = 16 / S.v.s; let e = pick({ org: S.R.org, ents: S.U, layers: S.R.layers }, w[0], w[1], tol) || pick(S.R, w[0], w[1], tol);
  S.sel = e; if (e) selInfo(e); else res(null); need();
}
cv.addEventListener('pointerdown', ev => {
  if (!S.R) return; cv.setPointerCapture(ev.pointerId); const [x, y] = pt(ev); P.set(ev.pointerId, { x, y, t: ev.pointerType, b: ev.button });
  if (P.size === 2) { const a = [...P.values()]; g = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, m: [(a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2], v: { ...S.v } }; gestured = true; tap = null; S.c = null; need(); return; }
  gestured = false; const active = !['pan', 'sel'].includes(S.tool); tap = { x, y, mx: 0, pan: !active || ev.button !== 0, t: ev.pointerType };
  if (active && ev.button === 0) { S.c = curAt(x, y, ev.pointerType === 'touch'); need(); }
});
cv.addEventListener('pointermove', ev => {
  if (!S.R) return; const [x, y] = pt(ev), p = P.get(ev.pointerId);
  if (!p) { if (ev.pointerType === 'mouse') { if (!['pan', 'sel'].includes(S.tool)) { S.c = curAt(x, y, false); } else { const w = s2w(x, y); S.c = { x: w[0], y: w[1] }; } need(); } return; }
  const px = p.x, py = p.y; p.x = x; p.y = y;
  if (P.size >= 2 && g) { const a = [...P.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, m = [(a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2]; const s = Math.min(S.fit * 5e5, Math.max(S.fit * 0.02, g.v.s * d / g.d)); const wx = g.v.cx + (g.m[0] - S.W / 2) / g.v.s, wy = g.v.cy - (g.m[1] - S.H / 2) / g.v.s; S.v.s = s; S.v.cx = wx - (m[0] - S.W / 2) / s; S.v.cy = wy + (m[1] - S.H / 2) / s; need(); return; }
  if (!tap) return; tap.mx += Math.abs(x - px) + Math.abs(y - py);
  if (tap.pan && (tap.mx > 8 || ev.button > 0 || ev.buttons > 1)) { S.v.cx -= (x - px) / S.v.s; S.v.cy += (y - py) / S.v.s; need(); }
  else if (!tap.pan) { S.c = curAt(x, y, ev.pointerType === 'touch'); need(); }
});
function up(ev) {
  const p = P.get(ev.pointerId); P.delete(ev.pointerId); if (P.size < 2) g = null; if (!p || gestured) { if (!P.size) { gestured = false; tap = null; } return; }
  const [x, y] = pt(ev); if (tap) {
    if (tap.pan) { if (S.tool === 'sel' && tap.mx < 10 && ev.type === 'pointerup') doSelect(x, y); }
    else if (ev.type === 'pointerup') { const c = curAt(x, y, ev.pointerType === 'touch'); S.c = c; commit(c.x, c.y); }
  }
  tap = null; if (ev.pointerType === 'touch') { S.c = null; need(); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', ev => { if (!S.R) return; ev.preventDefault(); const [x, y] = pt(ev), w = s2w(x, y), f = Math.exp(-ev.deltaY * 0.0015); S.v.s = Math.min(S.fit * 5e5, Math.max(S.fit * 0.02, S.v.s * f)); S.v.cx = w[0] - (x - S.W / 2) / S.v.s; S.v.cy = w[1] + (y - S.H / 2) / S.v.s; need(); }, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- الطبقات ---------- */
function layersSheet() {
  if (!S.R) return toast('افتح ملف الأول'); const box = $('lList'); box.innerHTML = '';
  const hdr = S.M.layers; for (const L of [...S.R.layers.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    const d = document.createElement('div'); d.className = 'lr' + (L.name === S.cur ? ' cur' : ''); const inCur = hdr.has(L.name);
    const ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = L.on; ck.onchange = () => { L.on = ck.checked; need(); };
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = L.tc != null ? '#' + (L.tc & 0xffffff).toString(16).padStart(6, '0') : aciHex(L.color);
    const n = document.createElement('span'); n.className = 'n'; n.textContent = L.name; n.onclick = () => { if (!inCur) return toast('الطبقة دي مش معرفة في الملف'); S.cur = L.name; layersSheet(); need(); };
    d.append(ck, sw, n); box.appendChild(d);
  }
  $('shL').style.display = 'flex';
}
$('bLay').onclick = layersSheet; $('lClose').onclick = () => $('shL').style.display = 'none';
$('lAll').onclick = () => { S.R.layers.forEach(l => l.on = true); layersSheet(); need(); }; $('lNone').onclick = () => { S.R.layers.forEach(l => l.on = false); layersSheet(); need(); };

/* ---------- التصدير ---------- */
const PAPER = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] };
function rasterize() {
  const dpi = +$('pDpi').value, scope = $('pScope').value; let reg; const b = S.R.bb;
  if (scope === 'view') { const a = s2w(0, S.H), z = s2w(S.W, 0); reg = [a[0], a[1], z[0], z[1]]; } else { const pw = (b[2] - b[0]) * 0.04, ph = (b[3] - b[1]) * 0.04; reg = [b[0] - pw, b[1] - ph, b[2] + pw, b[3] + ph]; }
  const rw = Math.max(1e-9, reg[2] - reg[0]), rh = Math.max(1e-9, reg[3] - reg[1]); let [mw, mh] = PAPER[$('pSize').value]; if (rh > rw) [mw, mh] = [mh, mw];
  let pxW = Math.round(mw / 25.4 * dpi), pxH = Math.round(mh / 25.4 * dpi); const cap = 16e6; if (pxW * pxH > cap) { const f = Math.sqrt(cap / (pxW * pxH)); pxW = Math.round(pxW * f); pxH = Math.round(pxH * f); }
  const mg = Math.round(pxW * 0.03), s = Math.min((pxW - 2 * mg) / rw, (pxH - 2 * mg - mg * 0.6) / rh), v = { cx: (reg[0] + reg[2]) / 2, cy: (reg[1] + reg[3]) / 2 - mg * 0.3 / s, s };
  const c = document.createElement('canvas'); c.width = pxW; c.height = pxH; const g2 = c.getContext('2d');
  render(g2, pxW, pxH, v, { print: true, lw: Math.max(1.2, dpi / 85) });
  g2.setTransform(1, 0, 0, 1, 0, 0); g2.strokeStyle = '#000'; g2.lineWidth = Math.max(2, dpi / 60); g2.strokeRect(mg / 2, mg / 2, pxW - mg, pxH - mg);
  g2.fillStyle = '#000'; g2.font = Math.round(mg * 0.45) + 'px sans-serif'; g2.textBaseline = 'alphabetic'; g2.textAlign = 'left'; g2.direction = 'ltr'; g2.fillText(S.name + '  ·  ' + new Date().toISOString().slice(0, 10) + '  ·  Kad Mobile', mg, pxH - mg * 0.7);
  return { c, pxW, pxH, mw, mh };
}
const toBytes = (c, type, q) => new Promise(r => c.toBlob(async b => r(new Uint8Array(await b.arrayBuffer())), type, q));
$('bSave').onclick = () => { if (!S.R) return toast('افتح ملف الأول'); $('shS').style.display = 'flex'; };
$('sClose').onclick = () => $('shS').style.display = 'none';
$('sPdf').onclick = async () => { $('shS').style.display = 'none'; busy(true, 'تجهيز الـPDF…'); try { await new Promise(r => setTimeout(r, 40)); const r = rasterize(), jpg = await toBytes(r.c, 'image/jpeg', 0.92); const pdf = makePdf(jpg, r.pxW, r.pxH, +(r.mw * 72 / 25.4).toFixed(2), +(r.mh * 72 / 25.4).toFixed(2)); await out(S.name + '.pdf', pdf); toast('تم تجهيز الـPDF'); } catch (e) { toast('فشل التصدير: ' + (e.message || e), 5000); } busy(false); };
$('sPng').onclick = async () => { $('shS').style.display = 'none'; busy(true, 'تجهيز الصورة…'); try { await new Promise(r => setTimeout(r, 40)); const r = rasterize(); await out(S.name + '.png', await toBytes(r.c, 'image/png')); } catch (e) { toast('فشل: ' + (e.message || e), 5000); } busy(false); };
async function exportAll() {
  if (!S.R) return toast('افتح ملف الأول'); $('shS').style.display = 'none'; busy(true, 'تجهيز الصفحات…');
  try { const pages = await renderPages(S.M, S.R, { dpi: +$('pDpi').value, scope: $('pLay').value }, m => busy(true, m)); if (!pages.length) throw new Error('مفيش صفحات تتحول'); busy(true, 'تجميع الـPDF…'); const n = pages.length, pdf = await pagesToPdf(pages); await out(S.name + '.pdf', pdf); toast('تم: PDF واحد فيه ' + n + ' صفحة'); }
  catch (e) { toast('فشل التصدير: ' + (e.message || e), 6000); } busy(false);
}
$('bPdfAll').onclick = exportAll; $('sPdfAll').onclick = exportAll;
$('sDxf').onclick = async () => { $('shS').style.display = 'none'; busy(true, 'حفظ DXF…'); try { await new Promise(r => setTimeout(r, 40)); const b = saveDxf(S.M, S.U); await out(S.name + '-edit.dxf', b); toast('تم حفظ DXF (' + S.U.length + ' عنصر جديد)'); } catch (e) { toast('فشل الحفظ: ' + (e.message || e), 5000); } busy(false); };

/* ---------- ربط الأزرار ---------- */
document.querySelectorAll('#rib [data-t]').forEach(b => b.onclick = () => { if (!S.R) return toast('افتح ملف الأول'); if (b.dataset.dm) S.dimMode = b.dataset.dm; setTool(b.dataset.t); });
document.querySelectorAll('#tabs [data-tab]').forEach(b => b.onclick = () => { document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.pn').forEach(x => x.classList.toggle('on', x.dataset.p === b.dataset.tab)); });
$('oPdfAll').onclick = () => exportAll(); $('oPdfView').onclick = () => $('sPdf').click(); $('oPng').onclick = () => $('sPng').click(); $('oDxf').onclick = () => $('sDxf').click();
/* ---------- المحفوظات ---------- */
async function libSheet() {
  const box = $('libList'); box.textContent = '…'; $('shLib').style.display = 'flex'; const fl = await libList(); box.innerHTML = '';
  if (!fl.length) { box.innerHTML = '<p style="color:var(--mu);font-size:14px">مفيش حاجة محفوظة لسه. أي PDF أو DXF تطلّعه من التطبيق هيتحفظ هنا لوحده.</p>'; return; }
  for (const f of fl) {
    const d = document.createElement('div'); d.className = 'fr'; const ic = /\.pdf$/i.test(f.name) ? '📄' : /\.(dxf|dwg)$/i.test(f.name) ? '📐' : '🖼';
    d.innerHTML = '<span style="font-size:22px">' + ic + '</span><div class="n"></div>'; d.querySelector('.n').innerHTML = '<span></span><small></small>'; d.querySelector('.n span').textContent = f.name; d.querySelector('small').textContent = humanSize(f.size) + ' · ' + new Date(f.mtime).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
    const mk = (t, fn, cls) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = fn; d.appendChild(b); };
    if (/\.(dxf|dwg)$/i.test(f.name)) mk('Open', async () => { $('shLib').style.display = 'none'; const u = await libRead(f.name); if (u) load(new File([u], f.name)); }, 'pri');
    mk('Share', () => libShare(f.name)); mk('🗑', async () => { if (confirm('تمسح ' + f.name + ' ؟')) { await libDelete(f.name); libSheet(); } }, 'dg'); box.appendChild(d);
  }
}
$('bLib').onclick = libSheet; $('oLib').onclick = libSheet; $('libClose').onclick = () => $('shLib').style.display = 'none';
/* ---------- فتح ملف من خارج التطبيق (فتح بواسطة…) ---------- */
async function openUri(uri) {
  try {
    const Cp = window.Capacitor; let u8 = null;
    try { const r = await Cp.registerPlugin('Filesystem').readFile({ path: uri }); const s = atob(r.data); u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); } catch (e) { const rs = await fetch(Cp.convertFileSrc(uri)); u8 = new Uint8Array(await rs.arrayBuffer()); }
    let nm = ''; try { nm = decodeURIComponent(uri.split('?')[0].split('/').pop()).split(':').pop(); } catch (e) { }
    if (!/\.(dwg|dxf)$/i.test(nm)) nm = (nm.replace(/\.[^.]*$/, '') || 'drawing') + (u8[0] === 0x41 && u8[1] === 0x43 ? '.dwg' : '.dxf');
    load(new File([u8], nm));
  } catch (e) { toast('مقدرتش أفتح الملف: ' + (e.message || e), 5000); }
}
(function () { const Cp = window.Capacitor; if (!(Cp && Cp.isNativePlatform && Cp.isNativePlatform())) return; try { const A = Cp.registerPlugin('App'); A.addListener('appUrlOpen', e => e && e.url && openUri(e.url)); A.getLaunchUrl().then(r => { if (r && r.url) openUri(r.url); }).catch(() => { }); } catch (e) { } })();
$('bSnap').onclick = e => { S.snap = !S.snap; e.currentTarget.classList.toggle('on', S.snap); };
$('bOrtho').onclick = e => { S.ortho = !S.ortho; e.currentTarget.classList.toggle('on', S.ortho); };
$('bFit').onclick = fit; $('bUndo').onclick = undo; $('bRedo').onclick = redo;
const pickFile = () => $('file').click(); $('bOpen').onclick = pickFile; $('bOpen2').onclick = pickFile;
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
window.addEventListener('resize', resize); resize(); hint();
document.addEventListener('keydown', e => { if (e.key === 'Escape') { S.pts = []; S.sel = null; res(null); hint(); need(); } if (e.key === 'Delete') delSel(); });
window.__cadLoad = load;
