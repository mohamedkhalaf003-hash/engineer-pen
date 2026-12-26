/* كاد موبايل — واجهة العرض والأدوات */
import { parseDxf, aciHex } from './dxf.js';
import { build, snapIndex, nearestSnap, pick, dimEnts } from './geom.js';
import { saveDxf, makePdf } from './dxfw.js';
import { libSave, libList, libRead, libDelete, libShare, humanSize } from './library.js';
import { colFix, drawR, drawTexts, renderPages, pagesToPdf, detectSheets } from './layoutpdf.js';
import { Mat, xform, SUPPORTED, trimEnt, extendEnt, fillet, offsetEnt, explode, curvesOf } from './edit.js';

const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const S = { M: null, R: null, SI: null, name: '', v: { cx: 0, cy: 0, s: 1 }, tool: 'pan', pts: [], U: [], hist: [], redo: [], cur: '0', snap: false, ortho: false, ss: [], picking: false, win: null, step: 0, c: null, dimMode: 'a', done: false, RU: null, SIU: null, fit: 1, W: 300, H: 300, k: 1, prevSheets: null, lastTool: null, memo: { off: 10, rad: 0, scale: 2, sides: 6, rows: 3, cols: 3, dx: 0, dy: 0 } };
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
    S.M = M; S.name = file.name.replace(/\.(dwg|dxf)$/i, ''); S.U = []; S.hist = []; S.redo = []; S.pts = []; S.ss = []; S.done = false; S.picking = false; S.win = null; S.prevSheets = null;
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

/* ---------- العرض ---------- */
const w2s = (x, y) => [(x - S.v.cx) * S.v.s + S.W / 2, S.H / 2 - (y - S.v.cy) * S.v.s];
const s2w = (sx, sy) => [S.v.cx + (sx - S.W / 2) / S.v.s, S.v.cy - (sy - S.H / 2) / S.v.s];
function fit() {
  if (!S.R) return; const b = S.R.bb; const w = Math.max(1e-9, b[2] - b[0]), h = Math.max(1e-9, b[3] - b[1]);
  S.v.s = Math.min(S.W / w, S.H / h) * 0.92; S.fit = S.v.s; S.v.cx = (b[0] + b[2]) / 2; S.v.cy = (b[1] + b[3]) / 2; need();
}
function resize() { const r = cv.parentElement.getBoundingClientRect(); S.W = Math.max(50, r.width); S.H = Math.max(50, r.height); S.k = DPR(); cv.width = Math.round(S.W * S.k); cv.height = Math.round(S.H * S.k); need(); }
let dirty = false; function need() { if (!dirty) { dirty = true; requestAnimationFrame(frame); } }


/* ---------- كائنات المستخدم + التاريخ (Undo/Redo) ---------- */
function rebuildU() {
  if (!S.R) return;
  S.RU = build({ layers: S.M.layers, blocks: S.M.blocks, ents: S.U }, S.R.org);
  for (const [k, l] of S.RU.layers) { const r = S.R.layers.get(k); if (r) l.on = r.on; }
  S.SIU = snapIndex(S.RU);
}
const delOp = e => e.user ? { k: 'udel', e } : { k: 'del', e };
function patchLayer(e, name) { if (!e.src || !S.M.lines) return; const L = S.M.lines; for (let i = e.src[0]; i < e.src[1] - 1; i += 2) if (L[i].trim() === '8') { L[i + 1] = name; return; } }
function apply(op, dir) {
  if (op.k === 'add') { if (dir > 0) S.U.push(op.e); else { const i = S.U.indexOf(op.e); if (i >= 0) S.U.splice(i, 1); } }
  else if (op.k === 'udel') { if (dir > 0) { op.i = S.U.indexOf(op.e); if (op.i >= 0) S.U.splice(op.i, 1); } else if (op.i >= 0) S.U.splice(op.i, 0, op.e); }
  else if (op.k === 'del') { op.e.del = dir > 0; }
  else if (op.k === 'layer') { const nm = dir > 0 ? op.to : op.from; op.e.layer = nm; patchLayer(op.e, nm); }
}
const needsR = ops => ops.some(o => o.k === 'del' || (o.k === 'layer' && !o.e.user));
function commitOps(ops) {
  if (!ops.length) return; for (const o of ops) apply(o, 1);
  S.hist.push(ops); S.redo = []; if (needsR(ops)) rebuildR(); else rebuildU(); syncUndo(); need();
}
function addEnt(e, keepLayer) {
  if (!keepLayer) { e.layer = S.cur; e.color = 256; } e.user = 1; commitOps([{ k: 'add', e }]);
}
function syncUndo() { $('bUndo').disabled = !S.hist.length; $('bRedo').disabled = !S.redo.length; }
function undo() { const ops = S.hist.pop(); if (!ops) return; for (let i = ops.length - 1; i >= 0; i--) apply(ops[i], -1); S.redo.push(ops); S.ss = []; res(null); if (needsR(ops)) rebuildR(); else rebuildU(); syncUndo(); need(); }
function redo() { const ops = S.redo.pop(); if (!ops) return; for (const o of ops) apply(o, 1); S.hist.push(ops); S.ss = []; res(null); if (needsR(ops)) rebuildR(); else rebuildU(); syncUndo(); need(); }
function eraseSel() {
  if (!S.ss.length) return; const ops = S.ss.map(delOp); const n = ops.length; S.ss = []; commitOps(ops); res(null); toast('تم حذف ' + n + ' عنصر');
}


/* ---------- العرض ---------- */
function render(c, W, H, v, o) {
  const k = o.k || 1, s = v.s; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = o.print ? '#ffffff' : '#0a1626'; c.fillRect(0, 0, W * k, H * k);
  const R = S.R; if (!R) return; const Mx = [s, 0, 0, -s, W / 2 - v.cx * s, H / 2 + v.cy * s], oo = { k, lw: o.lw || 1, print: o.print, W, H };
  drawR(c, R, Mx, oo); if (S.RU) drawR(c, S.RU, Mx, oo);
}
function marker(c, x, y, t) {
  c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.beginPath(); const r = 7;
  if (t === 1) c.rect(x - r, y - r, 2 * r, 2 * r); else if (t === 2) { c.moveTo(x, y - r); c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); c.closePath(); } else if (t === 3) c.arc(x, y, r, 0, PI2); else if (t === 5) { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); } else { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); }
  c.stroke();
}
const MOD = new Set(['move', 'copy', 'rotate', 'scale', 'mirror', 'explode', 'erase', 'array', 'chlayer']);
const IDLE = new Set(['pan', 'sel']);
function prevMat() {
  const T = S.tool, c = S.c; if (!c || S.picking || !S.pts.length) return null; const b = S.pts[0], q = raw([c.x, c.y]);
  if (T === 'move' || T === 'copy') return Mat.move(q[0] - b[0], q[1] - b[1]);
  if (T === 'rotate') return Mat.rot(Math.atan2(q[1] - b[1], q[0] - b[0]), b[0], b[1]);
  if (T === 'mirror' && S.pts.length === 1) return (Math.hypot(q[0] - b[0], q[1] - b[1]) > 1e-9) ? Mat.mirror(b, q) : null;
  return null;
}
function ghostR() {
  if (S.ss.length > 250) return null; const m = prevMat(); if (!m) return null; const ne = []; for (const e of S.ss) { const r = xform(e, m); if (r) ne.push(...r); } if (!ne.length) return null;
  const G = build({ layers: S.M.layers, blocks: S.M.blocks, ents: ne }, S.R.org); for (const [k, l] of G.layers) { const r = S.R.layers.get(k); if (r) l.on = r.on; } return G;
}
function overlay(c) {
  const T = S.tool, P = S.pts.map(p => w2s(p[0] - org()[0], p[1] - org()[1])), cu = S.c; c.setTransform(S.k, 0, 0, S.k, 0, 0); c.lineWidth = 2; c.font = '13px sans-serif'; c.direction = 'ltr';
  const lab = (t, x, y) => { c.fillStyle = '#06182add'; const w = c.measureText(t).width + 10; c.fillRect(x - w / 2, y - 22, w, 20); c.fillStyle = '#22d3ee'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y - 12); };
  const cs = cu ? w2s(cu.x, cu.y) : null, active = !IDLE.has(T);
  c.strokeStyle = '#22d3ee'; c.fillStyle = '#22d3ee33';
  const pl = (arr, close) => { c.beginPath(); arr.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); };
  /* معاينة المعاينة (ghost) للتحريك/النسخ/التدوير/المرآة */
  const G = ghostR(); if (G) { const Mx = [S.v.s, 0, 0, -S.v.s, S.W / 2 - S.v.cx * S.v.s, S.H / 2 + S.v.cy * S.v.s]; c.save(); c.globalAlpha = 0.75; drawR(c, G, Mx, { k: S.k, lw: 1, W: S.W, H: S.H }); c.restore(); c.setTransform(S.k, 0, 0, S.k, 0, 0); }
  if (P.length || (S.done && P.length)) {
    const A = cs && !S.done ? [...P, cs] : P;
    if (['dist', 'line', 'poly', 'arc'].includes(T) || (['move', 'copy', 'rotate', 'mirror'].includes(T))) { pl(A); c.stroke(); if (T === 'dist' && A.length === 2) { const r0 = raw(s2w(A[0][0], A[0][1])), r1 = raw(s2w(A[1][0], A[1][1])); lab(fmt(dist(r0, r1)) + ' ' + unit(), (A[0][0] + A[1][0]) / 2, (A[0][1] + A[1][1]) / 2); } if (T === 'rotate' && A.length === 2) { const r0 = raw(s2w(A[0][0], A[0][1])), r1 = raw(s2w(A[1][0], A[1][1])); lab(fmt(Math.atan2(r1[1] - r0[1], r1[0] - r0[0]) * 180 / Math.PI, 2) + '°', A[1][0], A[1][1]); } }
    else if (T === 'area') { pl(A, A.length > 2); if (A.length > 2) c.fill(); c.stroke(); }
    else if (T === 'rect' && cs && P.length === 1) { c.beginPath(); c.rect(P[0][0], P[0][1], cs[0] - P[0][0], cs[1] - P[0][1]); c.stroke(); }
    else if ((T === 'circ' || T === 'polygon') && cs && P.length === 1) { c.beginPath(); c.arc(P[0][0], P[0][1], Math.hypot(cs[0] - P[0][0], cs[1] - P[0][1]), 0, PI2); c.stroke(); lab('r = ' + fmt(dist(raw(s2w(P[0][0], P[0][1])), raw(cu ? [cu.x, cu.y] : [0, 0]))), P[0][0], P[0][1] - 4); }
    else if (T === 'dim' && cs) {
      if (P.length === 1) { pl([P[0], cs]); c.stroke(); }
      else if (P.length === 2) { const sub = dimEnts({ p1: S.pts[0], p2: S.pts[1], d3: raw([cu.x, cu.y]), mode: S.dimMode, h: dimH() }); for (const e of sub) { if (e.t === 'LINE') { const a = w2s(e.a[0] - org()[0], e.a[1] - org()[1]), b = w2s(e.b[0] - org()[0], e.b[1] - org()[1]); pl([a, b]); c.stroke(); } else { const a = w2s(e.p[0] - org()[0], e.p[1] - org()[1]); lab(e.txt, a[0], a[1]); } } }
    }
    c.fillStyle = '#22d3ee'; for (const p of P) { c.beginPath(); c.arc(p[0], p[1], 4, 0, PI2); c.fill(); }
  }
  /* تحديد */
  c.strokeStyle = '#f472b6'; c.setLineDash([6, 4]); c.lineWidth = 1.5;
  if (S.ss.length <= 300) { for (const e of S.ss) { if (!e.bb) continue; const b = e.bb, a = w2s(b[0], b[3]), z = w2s(b[2], b[1]), p = 4; c.strokeRect(a[0] - p, a[1] - p, z[0] - a[0] + 2 * p, z[1] - a[1] + 2 * p); } }
  else { const bb = selBB(); const a = w2s(bb[0], bb[3]), z = w2s(bb[2], bb[1]); c.strokeRect(a[0], a[1], z[0] - a[0], z[1] - a[1]); }
  c.setLineDash([]);
  if (S.win && cs) { const a = w2s(S.win[0], S.win[1]), cross = cs[0] < a[0]; c.strokeStyle = cross ? '#34d399' : '#38bdf8'; c.fillStyle = cross ? '#34d39926' : '#38bdf826'; c.setLineDash(cross ? [5, 4] : []); c.beginPath(); c.rect(a[0], a[1], cs[0] - a[0], cs[1] - a[1]); c.fill(); c.stroke(); c.setLineDash([]); }
  if (S.prevSheets) { c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.setLineDash([8, 5]); S.prevSheets.forEach((g, i) => { const a = w2s(g.r[0], g.r[3]), z = w2s(g.r[2], g.r[1]); c.strokeRect(a[0], a[1], z[0] - a[0], z[1] - a[1]); c.fillStyle = '#fbbf24'; c.font = 'bold 15px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('Sheet ' + (i + 1), a[0] + 6, a[1] + 6); }); c.setLineDash([]); }
  if (cs && active) { c.strokeStyle = '#ffffffaa'; c.lineWidth = 1; c.beginPath(); c.moveTo(cs[0] - 14, cs[1]); c.lineTo(cs[0] + 14, cs[1]); c.moveTo(cs[0], cs[1] - 14); c.lineTo(cs[0], cs[1] + 14); c.stroke(); if (cu.sn) marker(c, cs[0], cs[1], cu.sn.t); }
}
function frame() {
  dirty = false; render(ctx, S.W, S.H, S.v, { k: S.k, lw: 1 }); if (S.R) overlay(ctx);
  if (S.c && S.R) { const r = raw([S.c.x, S.c.y]); $('stC').textContent = 'X: ' + fmt(r[0], 3) + '   Y: ' + fmt(r[1], 3); }
  $('stI').textContent = S.R ? 'Layer: ' + S.cur + (unit() ? ' · ' + unit() : '') + (S.snap ? ' · SNAP' : '') + (S.ortho ? ' · ORTHO' : '') + (S.ss.length ? ' · ' + S.ss.length + ' selected' : '') : '';
}

/* ---------- الأدوات ---------- */
const dimH = () => nice(13 / S.v.s);
function res(html, btns) {
  const r = $('res'); if (!html) { r.style.display = 'none'; return; } r.innerHTML = html; r.style.display = 'block';
  if (btns && btns.length) { const d = document.createElement('div'); d.className = 'bt'; btns.forEach(b => { const x = document.createElement('button'); x.textContent = b[0]; if (b[2]) x.className = b[2]; x.onclick = ev => { ev.stopPropagation(); b[1](); }; d.appendChild(x); }); r.appendChild(d); }
}
function hint() {
  const n = S.pts.length, T = S.tool, U = T.toUpperCase();
  let h;
  if (!S.R) h = 'Open a DWG / DXF file';
  else if (S.picking) h = U + ' Select objects (tap / window), then press Enter:';
  else {
    const H = { pan: 'Drag to pan, wheel / pinch to zoom', sel: 'Select objects: tap an entity, or tap two corners for a window', dist: n ? 'DIST Specify second point:' : 'DIST Specify first point:', area: n < 3 ? 'AREA Specify corner points (3 or more):' : 'AREA Specify next point or [Finish]:', xy: 'ID Specify point:', line: n ? 'LINE Specify next point or [Finish]:' : 'LINE Specify first point:', poly: n ? 'PLINE Specify next point or [Finish/Close]:' : 'PLINE Specify start point:', rect: n ? 'RECTANG Specify other corner point:' : 'RECTANG Specify first corner point:', circ: n ? 'CIRCLE Specify point on circumference:' : 'CIRCLE Specify center point:', arc: 'ARC Specify ' + ['start', 'second', 'end'][n] + ' point:', polygon: n ? 'POLYGON Specify radius point (' + S.memo.sides + ' sides):' : 'POLYGON Specify center point:', text: 'TEXT Specify insertion point:', dim: n === 0 ? 'DIM Specify first extension line origin:' : n === 1 ? 'DIM Specify second extension line origin:' : 'DIM Specify dimension line location:', move: n ? 'MOVE Specify second point:' : 'MOVE Specify base point:', copy: n ? 'COPY Specify second point (Enter to finish):' : 'COPY Specify base point:', rotate: n ? 'ROTATE Specify rotation angle (point):' : 'ROTATE Specify base point:', scale: 'SCALE Specify base point:', mirror: n ? 'MIRROR Specify second point of mirror line:' : 'MIRROR Specify first point of mirror line:', offset: S.step ? 'OFFSET Specify point on side to offset (distance ' + S.memo.off + '):' : 'OFFSET Select object to offset (distance ' + S.memo.off + '):', trim: 'TRIM Select object to trim (tap the part to remove):', extend: 'EXTEND Select line near the end to extend:', fillet: S.step ? 'FILLET Select second line:' : 'FILLET Select first line (radius ' + S.memo.rad + '):' };
    h = H[T] || '';
  }
  $('cmdT').textContent = h;
}
function setTool(t) {
  S.tool = t; S.pts = []; S.done = false; S.step = 0; S.win = null; S.f1 = null; S.picking = false; S.prevSheets = null; res(null);
  if (!IDLE.has(t)) S.lastTool = t;
  document.querySelectorAll('#rib [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t && (!b.dataset.dm || b.dataset.dm === S.dimMode)));
  if (S.R) {
    if (MOD.has(t)) { if (S.ss.length) startMod(t); else { S.picking = true; selPanel(); } }
    else if (t === 'offset') ask('Offset distance', [['d', 'Distance', S.memo.off]], v => { if (v.d > 0) S.memo.off = v.d; hint(); }, esc);
    else if (t === 'fillet') ask('Fillet radius (0 = sharp corner)', [['r', 'Radius', S.memo.rad]], v => { if (v.r >= 0) S.memo.rad = v.r; hint(); }, esc);
    else if (t === 'polygon') ask('Polygon', [['n', 'Number of sides', S.memo.sides]], v => { if (v.n >= 3) S.memo.sides = Math.round(v.n); hint(); }, esc);
  }
  hint(); need();
}
function startMod(t) {
  S.picking = false;
  if (t === 'erase') { eraseSel(); setTool('sel'); return; }
  if (t === 'explode') { doExplode(); return; }
  if (t === 'array') { askArray(); return; }
  if (t === 'chlayer') { layerPick(); return; }
  S.pts = []; res(null); hint(); need();
}
function enter() {
  if (!S.R) return; const T = S.tool;
  if (S.picking) { if (S.ss.length) { S.picking = false; startMod(T); hint(); need(); } return; }
  if (T === 'poly' && S.pts.length >= 2) return finishPoly(false);
  if (T === 'area' && S.pts.length >= 3) { S.done = true; hint(); need(); return; }
  if (['line', 'copy'].includes(T)) { S.pts = []; res(null); hint(); need(); return; }
  if (['offset', 'trim', 'extend', 'fillet'].includes(T)) { setTool('sel'); return; }
  if (IDLE.has(T)) { if (S.lastTool) setTool(S.lastTool); return; }
  S.pts = []; hint(); need();
}
function esc() {
  if (!S.R) return; if (S.picking) { S.ss = []; setTool('sel'); res(null); return; }
  if (S.pts.length || S.step || S.win || S.f1) { S.pts = []; S.step = 0; S.f1 = null; S.win = null; res(null); hint(); need(); return; }
  if (S.ss.length) { S.ss = []; res(null); need(); return; }
  if (S.prevSheets) { S.prevSheets = null; res(null); need(); return; }
  if (!IDLE.has(S.tool)) setTool('sel');
}
function finishPoly(closed) {
  if (S.pts.length < 2) { S.pts = []; hint(); need(); return; }
  addEnt({ t: 'POLY', pts: S.pts.map(p => [p[0], p[1], 0]), closed: !!closed && S.pts.length > 2 }); S.pts = []; res(null); hint();
}
function areaPanel() {
  const P = S.pts, a = area(P), u = unit(), m2 = M2[u];
  res(`<b>المساحة:</b> ${fmt(a)} ${u}²${m2 ? ' = ' + fmt(a * m2) + ' م²' : ''}<br><b>المحيط:</b> ${fmt(perim(P, true))} ${u}`, [['إنهاء', () => { S.done = true; hint(); need(); }, 'pri'], ['مسح', () => { S.pts = []; S.done = false; res(null); hint(); need(); }]]);
}
/* نافذة إدخال أرقام */
function ask(title, fields, cb, onNo) {
  $('vTitle').textContent = title; const body = $('vBody'); body.innerHTML = '';
  const ins = fields.map(([k, l, d]) => { const r = document.createElement('div'); r.className = 'row'; const lb = document.createElement('label'); lb.textContent = l; const i = document.createElement('input'); i.type = 'number'; i.step = 'any'; i.value = d; i.style.width = '140px'; i.style.userSelect = 'text'; r.append(lb, i); body.appendChild(r); return [k, i]; });
  $('shV').style.display = 'flex'; setTimeout(() => { ins[0][1].focus(); ins[0][1].select(); }, 80);
  const done = ok => { $('shV').style.display = 'none'; if (ok) { const v = {}; for (const [k, i] of ins) v[k] = parseFloat(i.value); if (Object.values(v).some(x => !isFinite(x))) { toast('اكتب أرقام صح'); return; } cb(v); } else if (onNo) onNo(); };
  $('vOk').onclick = () => done(true); $('vNo').onclick = () => done(false);
  ins.forEach(([k, i]) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') done(false); });
}

/* ---------- الاختيار ---------- */
const visEnt = e => { const L = S.R.layers.get(e.layer); return !L || L.on; };
const pickAt = (x, y, tol) => pick(S.RU, x, y, tol) || pick(S.R, x, y, tol);
function selBB() { let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const e of S.ss) if (e.bb) { b = [Math.min(b[0], e.bb[0]), Math.min(b[1], e.bb[1]), Math.max(b[2], e.bb[2]), Math.max(b[3], e.bb[3])]; } return b; }
function windowSel(a, b) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), cross = b[0] < a[0]; let n = 0;
  for (const e of [...S.RU.ents, ...S.R.ents]) { const bb = e.bb; if (!bb || !visEnt(e) || S.ss.includes(e)) continue; if (cross ? !(bb[2] < x0 || bb[0] > x1 || bb[3] < y0 || bb[1] > y1) : (bb[0] >= x0 && bb[2] <= x1 && bb[1] >= y0 && bb[3] <= y1)) { S.ss.push(e); n++; } }
  return n;
}
function selAll() { S.ss = [...S.RU.ents, ...S.R.ents].filter(visEnt); selPanel(); need(); }
function selectAt(x, y) {
  const e = pickAt(x, y, 14 / S.v.s);
  if (e) { const i = S.ss.indexOf(e); if (i >= 0) S.ss.splice(i, 1); else S.ss.push(e); S.win = null; }
  else if (S.win) { windowSel(S.win, [x, y]); S.win = null; }
  else S.win = [x, y];
  selPanel(); need();
}
function pickBtns() { const b = []; if (S.picking && S.ss.length) b.push(['Enter ✔', enter, 'pri']); b.push(['All', selAll]); if (S.ss.length) b.push(['🗑 حذف', eraseSel, 'dg'], ['Layer…', layerPick]); b.push(['Deselect', () => { S.ss = []; S.win = null; selPanel(); need(); }]); return b; }
function selPanel() {
  const n = S.ss.length;
  if (!n) { res(S.picking ? 'اختار العناصر: لمسة على عنصر، أو لمستين على فراغ = نافذة' : null, S.picking ? pickBtns() : null); hint(); return; }
  if (n === 1 && !S.picking) selInfo(S.ss[0]); else res(`<b>${n}</b> عنصر محدد`, pickBtns()); hint();
}
function selInfo(e) {
  const u = unit(), N = { LINE: 'خط', POLY: 'بولي لاين', CIRCLE: 'دائرة', ARC: 'قوس', TEXT: 'نص', MTEXT: 'نص متعدد', INSERT: 'بلوك', ELLIPSE: 'قطع ناقص', SPLINE: 'سبلاين', POINT: 'نقطة', HATCH: 'هاتش', SOLID: 'تظليل', DIMU: 'بُعد', MESH: 'سطح' };
  let h = `<b>${N[e.t] || e.t}</b> · طبقة: ${e.layer}`;
  if (e.t === 'LINE') { const l = dist(e.a, e.b); h += `<br>الطول: ${fmt(l)} ${u} · زاوية ${fmt((Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180 / Math.PI + 360) % 360, 2)}°`; }
  else if (e.t === 'CIRCLE') h += `<br>نق = ${fmt(e.r)} · المحيط ${fmt(PI2 * e.r)} · المساحة ${fmt(Math.PI * e.r * e.r)} ${u}²`;
  else if (e.t === 'ARC') { let sw = e.a1 - e.a0; while (sw <= 0) sw += PI2; h += `<br>نق = ${fmt(e.r)} · طول القوس ${fmt(e.r * sw)} ${u}`; }
  else if (e.t === 'POLY') { const P = e.pts; h += `<br>الطول: ${fmt(perim(P, e.closed))} ${u}` + (e.closed ? ` · المساحة ${fmt(area(P))} ${u}²` : '') + ` · ${P.length} نقطة`; }
  else if (e.t === 'TEXT' || e.t === 'MTEXT') h += `<br>${String(e.txt).slice(0, 120)}`; else if (e.t === 'INSERT') h += `<br>${e.name}`;
  res(h, [['🗑 حذف', eraseSel, 'dg'], ['Layer…', layerPick], ['Deselect', () => { S.ss = []; res(null); need(); }]]);
}

/* ---------- تنفيذ الأوامر ---------- */
function applyXf(m, copy) {
  const keep = [], news = []; let skip = 0, attr = 0;
  for (const e of S.ss) { if (!SUPPORTED.has(e.t)) { skip++; continue; } const r = xform(e, m); if (!r) { skip++; continue; } if (e.t === 'INSERT' && e.attrs && e.attrs.length) attr++; keep.push(e); news.push(...r); }
  if (!news.length) { toast('النوع ده مش مدعوم للتعديل (' + (S.ss[0] ? S.ss[0].t : '') + ')'); return false; }
  const ops = []; if (!copy) for (const e of keep) ops.push(delOp(e)); for (const n of news) ops.push({ k: 'add', e: n });
  commitOps(ops); S.ss = copy ? S.ss.slice() : news; for (const n of (copy ? news : [])) { }
  if (skip || attr) toast((skip ? skip + ' عنصر مش مدعوم اتسابوا. ' : '') + (attr ? 'خصائص (Attributes) البلوك اتشالت.' : ''), 4200);
  return news;
}
function doExplode() {
  const ops = [], news = []; let skip = 0;
  for (const e of S.ss) { const r = explode(e, S.M); if (!r || !r.length) { skip++; continue; } ops.push(delOp(e)); for (const n of r) { n.layer = n.layer || e.layer; news.push(n); ops.push({ k: 'add', e: n }); } }
  if (!ops.length) { toast('Explode للبولي لاين والبلوك والأبعاد بس'); setTool('sel'); return; }
  commitOps(ops); S.ss = news; setTool('sel'); selPanel(); toast('تم تفكيك ' + (S.ss.length) + ' عنصر' + (skip ? ' · ' + skip + ' اتسابوا' : ''));
}
function askArray() {
  const b = selBB(), w = b[2] - b[0], h = b[3] - b[1];
  ask('Array (rows × columns)', [['rows', 'Rows', S.memo.rows], ['cols', 'Columns', S.memo.cols], ['dx', 'Column spacing', +(S.memo.dx || w * 1.2).toFixed(4)], ['dy', 'Row spacing', +(S.memo.dy || h * 1.2).toFixed(4)]], v => {
    if (!(v.rows >= 1 && v.cols >= 1) || v.rows * v.cols > 2000) { toast('الأعداد غلط'); return setTool('sel'); } Object.assign(S.memo, { rows: v.rows, cols: v.cols, dx: v.dx, dy: v.dy });
    const ops = [], news = []; for (let r = 0; r < v.rows; r++) for (let c = 0; c < v.cols; c++) { if (!r && !c) continue; const m = Mat.move(c * v.dx, r * v.dy); for (const e of S.ss) { const x = SUPPORTED.has(e.t) ? xform(e, m) : null; if (x) for (const n of x) { news.push(n); ops.push({ k: 'add', e: n }); } } }
    commitOps(ops); S.ss = [...S.ss, ...news]; setTool('sel'); selPanel(); toast('تم: ' + news.length + ' نسخة');
  }, () => setTool('sel'));
}
function layerPick() {
  if (!S.ss.length) { toast('اختار عناصر الأول'); return; } $('vTitle').textContent = 'Move ' + S.ss.length + ' object(s) to layer'; const body = $('vBody'); body.innerHTML = '';
  const names = [...S.M.layers.keys()].sort((a, b) => a.localeCompare(b));
  for (const n of names) { const d = document.createElement('div'); d.className = 'lr'; const L = S.M.layers.get(n); const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = L.tc != null ? '#' + (L.tc & 0xffffff).toString(16).padStart(6, '0') : aciHex(L.color); const nm = document.createElement('span'); nm.className = 'n'; nm.textContent = n; d.append(sw, nm); d.onclick = () => { $('shV').style.display = 'none'; const ops = S.ss.filter(e => e.layer !== n).map(e => ({ k: 'layer', e, from: e.layer, to: n })); commitOps(ops); toast('تم نقل ' + ops.length + ' عنصر لطبقة ' + n); selPanel(); }; body.appendChild(d); }
  $('shV').style.display = 'flex'; $('vOk').onclick = () => $('shV').style.display = 'none'; $('vNo').onclick = () => $('shV').style.display = 'none';
}
const tolPx = () => 14 / S.v.s;
function edgesFor(e, bbfilter) {
  const m = tolPx(); const out = []; for (const o of [...S.RU.ents, ...S.R.ents]) { if (o === e || !visEnt(o) || !o.bb) continue; if (bbfilter && (o.bb[2] < e.bb[0] - m || o.bb[0] > e.bb[2] + m || o.bb[3] < e.bb[1] - m || o.bb[1] > e.bb[3] + m)) continue; out.push(o); } return out;
}
const CURVY = new Set(['LINE', 'ARC', 'CIRCLE', 'POLY']);
function trimStep(x, y, p) {
  const e = pickAt(x, y, tolPx()); if (!e) return toast('اضغط على العنصر اللي عايز تقصّه');
  if (!CURVY.has(e.t)) return toast('Trim للخطوط والأقواس والدوائر والبولي لاين بس');
  const r = trimEnt(e, p, edgesFor(e, true)); if (!r) return toast('مفيش حاجة تقطع العنصر ده هنا');
  commitOps([delOp(e), ...r.map(n => ({ k: 'add', e: n }))]);
}
function extendStep(x, y, p) {
  const e = pickAt(x, y, tolPx()); if (!e) return toast('اضغط على الخط قريب من الطرف');
  if (e.t !== 'LINE') return toast('Extend للخطوط بس');
  const r = extendEnt(e, p, edgesFor(e, false)); if (!r) return toast('مفيش حد يمتد له الخط ده');
  commitOps([delOp(e), ...r.map(n => ({ k: 'add', e: n }))]);
}
function offsetStep(x, y, p) {
  if (!S.step) { const e = pickAt(x, y, tolPx()); if (!e) return toast('اختار العنصر'); if (!['LINE', 'CIRCLE', 'ARC', 'POLY'].includes(e.t)) return toast('Offset للخطوط والدوائر والأقواس والبولي لاين'); S.f1 = e; S.ss = [e]; S.step = 1; hint(); return; }
  const r = offsetEnt(S.f1, S.memo.off, p); S.step = 0; const e = S.f1; S.f1 = null; S.ss = []; if (!r) { toast('مش قادر أعمل Offset هنا (البولي لاين فيه أقواس؟)'); hint(); return; } commitOps(r.map(n => ({ k: 'add', e: n }))); S.ss = []; hint();
}
function filletStep(x, y, p) {
  const e = pickAt(x, y, tolPx()); if (!e || e.t !== 'LINE') return toast('اختار خط');
  if (!S.step) { S.f1 = { e, p }; S.ss = [e]; S.step = 1; hint(); return; }
  const a = S.f1; if (a.e === e) return toast('اختار خط تاني'); const r = fillet(a.e, a.p, e, p, S.memo.rad); S.step = 0; S.f1 = null; S.ss = [];
  if (!r || r.err) { toast(r && r.err ? r.err : 'الخطين متوازيين'); hint(); return; }
  commitOps([delOp(a.e), delOp(e), ...r.lines.map(n => ({ k: 'add', e: n })), ...(r.arc ? [{ k: 'add', e: r.arc }] : [])]); hint();
}
function arc3(p1, p2, p3) {
  const ax = p1[0], ay = p1[1], bx = p2[0], by = p2[1], cx = p3[0], cy = p3[1], d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1e-12) return null;
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d, uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy), a1 = Math.atan2(ay - uy, ax - ux), a3 = Math.atan2(cy - uy, cx - ux), ccw = ((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) > 0, n = a => ((a % PI2) + PI2) % PI2;
  return { t: 'ARC', c: [ux, uy], r, a0: ccw ? n(a1) : n(a3), a1: ccw ? n(a3) : n(a1) };
}
function commitRaw(p) { commit(p[0] - org()[0], p[1] - org()[1]); }
function commit(x, y) {
  const T = S.tool, p = raw([x, y]);
  if (S.picking) { selectAt(x, y); return; }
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
  else if (T === 'arc') { S.pts.push(p); if (S.pts.length === 3) { const a = arc3(...S.pts); if (a) addEnt(a); else toast('النقط على خط مستقيم'); S.pts = []; } }
  else if (T === 'polygon') { S.pts.push(p); if (S.pts.length === 2) { const [c, q] = S.pts, r = dist(c, q), n = S.memo.sides, a0 = Math.atan2(q[1] - c[1], q[0] - c[0]); if (r > 0) { const pts = []; for (let i = 0; i < n; i++) { const a = a0 + PI2 * i / n; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), 0]); } addEnt({ t: 'POLY', pts, closed: true }); } S.pts = []; } }
  else if (T === 'text') { S.pts = [p]; askText(); }
  else if (T === 'dim') { S.pts.push(p); if (S.pts.length === 3) { addEnt({ t: 'DIMU', p1: S.pts[0], p2: S.pts[1], d3: S.pts[2], mode: S.dimMode, h: dimH(), dec: 2 }); S.pts = []; } }
  else if (T === 'move') { S.pts.push(p); if (S.pts.length === 2) { const [a, b] = S.pts; applyXf(Mat.move(b[0] - a[0], b[1] - a[1]), false); S.pts = []; setTool('sel'); selPanel(); } }
  else if (T === 'copy') { S.pts.push(p); if (S.pts.length === 2) { const [a, b] = S.pts; const keep = S.ss.slice(); const n = applyXf(Mat.move(b[0] - a[0], b[1] - a[1]), true); S.ss = keep; S.pts = [a]; res('نسخة تمت. اضغط مكان تاني لنسخة جديدة أو Enter للإنهاء', [['إنهاء', () => { setTool('sel'); selPanel(); }, 'pri']]); } }
  else if (T === 'rotate') { S.pts.push(p); if (S.pts.length === 2) { const [a, b] = S.pts; applyXf(Mat.rot(Math.atan2(b[1] - a[1], b[0] - a[0]), a[0], a[1]), false); S.pts = []; setTool('sel'); selPanel(); } }
  else if (T === 'scale') { S.pts = [p]; ask('Scale factor', [['k', 'Factor', S.memo.scale]], v => { if (v.k > 0) { S.memo.scale = v.k; applyXf(Mat.scale(v.k, p[0], p[1]), false); } S.pts = []; setTool('sel'); selPanel(); }, () => { S.pts = []; hint(); need(); }); }
  else if (T === 'mirror') { S.pts.push(p); if (S.pts.length === 2) { const [a, b] = S.pts; if (dist(a, b) < 1e-9) { S.pts = [a]; return; } const m = Mat.mirror(a, b); res('Mirror: تحتفظ بالأصل ولا تحذفه؟', [['احتفظ بالأصل', () => { applyXf(m, true); S.pts = []; setTool('sel'); selPanel(); }, 'pri'], ['احذف الأصل', () => { applyXf(m, false); S.pts = []; setTool('sel'); selPanel(); }]]); S.done = true; } }
  else if (T === 'trim') trimStep(x, y, p);
  else if (T === 'extend') extendStep(x, y, p);
  else if (T === 'offset') offsetStep(x, y, p);
  else if (T === 'fillet') filletStep(x, y, p);
  hint(); need();
}
function askText() { $('tTitle').textContent = 'نص جديد'; $('tVal').value = ''; $('tH').value = fmt(dimH() * 1.2, 4); $('shT').style.display = 'flex'; setTimeout(() => $('tVal').focus(), 80); }
$('tOk').onclick = () => { const t = $('tVal').value.trim(), h = parseFloat($('tH').value); $('shT').style.display = 'none'; if (t && h > 0 && S.pts.length) addEnt({ t: 'TEXT', p: S.pts[0], h, txt: t, rot: 0 }); S.pts = []; hint(); need(); };
$('tNo').onclick = () => { $('shT').style.display = 'none'; S.pts = []; need(); };

/* ---------- الإدخال باللمس والماوس ---------- */
const P = new Map(); let g = null, tap = null, gestured = false;
function pt(ev) { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
function curAt(sx, sy) {
  const active = !IDLE.has(S.tool); const w = s2w(sx, sy); let x = w[0], y = w[1], sn = null;
  if (S.R && active) {
    if (S.snap && !S.picking) { const rad = 9 / S.v.s; sn = nearestSnap(S.R, S.SI, x, y, rad, null); const s2 = nearestSnap(S.RU, S.SIU, x, y, rad, null); if (s2 && (!sn || Math.hypot(s2.x - x, s2.y - y) < Math.hypot(sn.x - x, sn.y - y))) sn = s2; }
    if (sn) { x = sn.x; y = sn.y; }
    else if (S.ortho && S.pts.length && !S.picking) { const l = S.pts[S.pts.length - 1], lx = l[0] - org()[0], ly = l[1] - org()[1]; if (Math.abs(x - lx) > Math.abs(y - ly)) y = ly; else x = lx; }
  }
  return { x, y, sn };
}
function doSelect(sx, sy) { if (!S.R) return; const w = s2w(sx, sy); selectAt(w[0], w[1]); }
cv.addEventListener('pointerdown', ev => {
  if (!S.R) return; cv.setPointerCapture(ev.pointerId); const [x, y] = pt(ev); P.set(ev.pointerId, { x, y, t: ev.pointerType, b: ev.button });
  if (P.size === 2) { const a = [...P.values()]; g = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, m: [(a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2], v: { ...S.v } }; gestured = true; tap = null; S.c = null; need(); return; }
  gestured = false; const active = !IDLE.has(S.tool); tap = { x, y, mx: 0, pan: !active || ev.button !== 0, t: ev.pointerType, b: ev.button };
  if (active && ev.button === 0) { S.c = curAt(x, y); need(); }
});
cv.addEventListener('pointermove', ev => {
  if (!S.R) return; const [x, y] = pt(ev), p = P.get(ev.pointerId);
  if (!p) { if (ev.pointerType === 'mouse') { if (!IDLE.has(S.tool)) { S.c = curAt(x, y); } else { const w = s2w(x, y); S.c = { x: w[0], y: w[1] }; } need(); } return; }
  const px = p.x, py = p.y; p.x = x; p.y = y;
  if (P.size >= 2 && g) { const a = [...P.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, m = [(a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2]; const s = Math.min(S.fit * 5e5, Math.max(S.fit * 0.02, g.v.s * d / g.d)); const wx = g.v.cx + (g.m[0] - S.W / 2) / g.v.s, wy = g.v.cy - (g.m[1] - S.H / 2) / g.v.s; S.v.s = s; S.v.cx = wx - (m[0] - S.W / 2) / s; S.v.cy = wy + (m[1] - S.H / 2) / s; need(); return; }
  if (!tap) return; tap.mx += Math.abs(x - px) + Math.abs(y - py);
  if (tap.pan && (tap.mx > 8 || ev.button > 0 || ev.buttons > 1)) { S.v.cx -= (x - px) / S.v.s; S.v.cy += (y - py) / S.v.s; need(); }
  else if (!tap.pan) { S.c = curAt(x, y); need(); }
});
function up(ev) {
  const p = P.get(ev.pointerId); P.delete(ev.pointerId); if (P.size < 2) g = null; if (!p || gestured) { if (!P.size) { gestured = false; tap = null; } return; }
  const [x, y] = pt(ev); if (tap) {
    if (tap.pan) { if (ev.type === 'pointerup' && tap.mx < 10) { if (tap.b === 2 && tap.t === 'mouse') enter(); else if (S.tool === 'sel' && tap.b === 0) doSelect(x, y); } }
    else if (ev.type === 'pointerup') { const c = curAt(x, y); S.c = c; commit(c.x, c.y); }
  }
  tap = null; if (ev.pointerType === 'touch') { S.c = null; need(); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', ev => { if (!S.R) return; ev.preventDefault(); const [x, y] = pt(ev), w = s2w(x, y), f = Math.exp(-ev.deltaY * 0.0015); S.v.s = Math.min(S.fit * 5e5, Math.max(S.fit * 0.02, S.v.s * f)); S.v.cx = w[0] - (x - S.W / 2) / S.v.s; S.v.cy = w[1] + (y - S.H / 2) / S.v.s; need(); }, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('auxclick', e => { if (e.button === 1 && e.detail >= 2) fit(); });

/* ---------- سطر الأوامر ---------- */
const ALIAS = { L: 'line', LINE: 'line', PL: 'poly', PLINE: 'poly', POLYLINE: 'poly', REC: 'rect', RECT: 'rect', RECTANG: 'rect', RECTANGLE: 'rect', C: 'circ', CIRCLE: 'circ', A: 'arc', ARC: 'arc', POL: 'polygon', POLYGON: 'polygon', T: 'text', TEXT: 'text', DT: 'text', MT: 'text', M: 'move', MOVE: 'move', CO: 'copy', CP: 'copy', COPY: 'copy', RO: 'rotate', ROTATE: 'rotate', SC: 'scale', SCALE: 'scale', MI: 'mirror', MIRROR: 'mirror', O: 'offset', OFFSET: 'offset', TR: 'trim', TRIM: 'trim', EX: 'extend', EXTEND: 'extend', F: 'fillet', FILLET: 'fillet', X: 'explode', EXPLODE: 'explode', E: 'erase', ERASE: 'erase', DEL: 'erase', AR: 'array', ARRAY: 'array', DI: 'dist', DIST: 'dist', DISTANCE: 'dist', AREA: 'area', AA: 'area', ID: 'xy', P: 'pan', PAN: 'pan', S: 'sel', SELECT: 'sel', DAL: 'dim:a', DIMALIGNED: 'dim:a', DLI: 'dim:h', DIMLINEAR: 'dim:h', DH: 'dim:h', DV: 'dim:v', DIM: 'dim:a', CH: 'chlayer', PROPERTIES: 'chlayer', CHPROP: 'chlayer' };
const ACT = { Z: fit, ZE: fit, ZOOM: fit, U: () => undo(), UNDO: () => undo(), REDO: () => redo(), LA: () => layersSheet(), LAYER: () => layersSheet(), OSNAP: () => $('bSnap').click(), SNAP: () => $('bSnap').click(), ORTHO: () => $('bOrtho').click(), PDF: () => exportAll(), PLOT: () => exportAll(), EXPORTPDF: () => exportAll(), SAVE: () => $('sDxf').click(), QSAVE: () => $('sDxf').click(), SAVEAS: () => $('sDxf').click(), OPEN: () => pickFile(), ALL: () => selAll(), SHEETS: () => detectInfo(), DETECT: () => detectInfo() };
function parsePt(t) {
  const last = S.pts.length ? S.pts[S.pts.length - 1] : null; let rel = false; t = t.trim(); if (t[0] === '@') { rel = true; t = t.slice(1); }
  let m = t.match(/^(-?[\d.]+)\s*<\s*(-?[\d.]+)$/); if (m) { const b = last || [0, 0], d = +m[1], a = +m[2] * Math.PI / 180; return [b[0] + d * Math.cos(a), b[1] + d * Math.sin(a)]; }
  m = t.match(/^(-?[\d.]+)\s*,\s*(-?[\d.]+)$/); if (m) { const b = rel && last ? last : [0, 0]; return [b[0] + +m[1], b[1] + +m[2]]; }
  m = t.match(/^(-?[\d.]+)$/); if (m && last && (S.tool === 'circ' || S.tool === 'polygon')) return [last[0] + Math.abs(+m[1]), last[1]];
  if (m && last && S.c) { const q = raw([S.c.x, S.c.y]), dx = q[0] - last[0], dy = q[1] - last[1], l = Math.hypot(dx, dy) || 1, d = +m[1]; return [last[0] + dx / l * d, last[1] + dy / l * d]; }
  return null;
}
function cmdSubmit(txt) {
  txt = txt.trim(); if (!txt) return enter(); if (!S.R && !ACT[txt.toUpperCase()]) return toast('افتح ملف الأول');
  if (!IDLE.has(S.tool) && !S.picking && /^[-+@\d.]/.test(txt)) { const q = parsePt(txt); if (q) return commitRaw(q); return toast('صيغة النقطة: x,y  أو  @dx,dy  أو  d<angle  أو رقم مسافة'); }
  const u = txt.toUpperCase().replace(/^'|^_/, ''); const a = ALIAS[u];
  if (a) { if (a.startsWith('dim:')) { S.dimMode = a.slice(4); setTool('dim'); } else setTool(a); return; }
  if (ACT[u]) return ACT[u](); toast('أمر مش معروف: ' + txt + '  (جرب L, PL, C, M, CO, RO, SC, MI, O, TR, EX, F, X, E, AR, DI)');
}
$('cmdIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value; e.target.value = ''; cmdSubmit(v); } else if (e.key === 'Escape') { e.target.value = ''; esc(); e.target.blur(); } e.stopPropagation(); });
$('bEnter').onclick = () => { const v = $('cmdIn').value; $('cmdIn').value = ''; cmdSubmit(v); }; $('bEsc').onclick = () => esc();
document.addEventListener('keydown', e => {
  const tg = e.target; if (tg && /^(INPUT|SELECT|TEXTAREA)$/.test(tg.tagName)) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) { const f = { z: undo, y: redo, s: () => $('sDxf').click(), o: () => pickFile(), p: () => exportAll(), a: () => S.R && selAll() }[k]; if (f) { e.preventDefault(); f(); } return; }
  if (e.key === 'Escape') { esc(); return; } if (e.key === 'Delete') { eraseSel(); return; } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); return; }
  if (e.key === 'F3') { e.preventDefault(); $('bSnap').click(); return; } if (e.key === 'F8') { e.preventDefault(); $('bOrtho').click(); return; }
  if (/^[a-z0-9@\-<,.]$/i.test(e.key) && !e.altKey) { $('cmdIn').focus(); }
});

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
function rasterize(scope) {
  const dpi = +$('pDpiR').value, b = S.R.bb; let reg;
  if (scope === 'view') { const a = s2w(0, S.H), z = s2w(S.W, 0); reg = [a[0], a[1], z[0], z[1]]; } else { const pw = (b[2] - b[0]) * 0.04, ph = (b[3] - b[1]) * 0.04; reg = [b[0] - pw, b[1] - ph, b[2] + pw, b[3] + ph]; }
  const rw = Math.max(1e-9, reg[2] - reg[0]), rh = Math.max(1e-9, reg[3] - reg[1]); let [mw, mh] = PAPER[$('pSize').value]; if (rh > rw) [mw, mh] = [mh, mw];
  let pxW = Math.round(mw / 25.4 * dpi), pxH = Math.round(mh / 25.4 * dpi); const cap = 16e6; if (pxW * pxH > cap) { const f = Math.sqrt(cap / (pxW * pxH)); pxW = Math.round(pxW * f); pxH = Math.round(pxH * f); }
  const mg = Math.round(pxW * 0.03), s = Math.min((pxW - 2 * mg) / rw, (pxH - 2 * mg - mg * 0.6) / rh), v = { cx: (reg[0] + reg[2]) / 2, cy: (reg[1] + reg[3]) / 2 - mg * 0.3 / s, s };
  const c = document.createElement('canvas'); c.width = pxW; c.height = pxH; const g2 = c.getContext('2d');
  render(g2, pxW, pxH, v, { print: true, lw: Math.max(1.2, dpi / 85) });
  g2.setTransform(1, 0, 0, 1, 0, 0); g2.strokeStyle = '#000'; g2.lineWidth = Math.max(2, dpi / 60); g2.strokeRect(mg / 2, mg / 2, pxW - mg, pxH - mg);
  g2.fillStyle = '#000'; g2.font = Math.round(mg * 0.45) + 'px sans-serif'; g2.textBaseline = 'alphabetic'; g2.textAlign = 'left'; g2.direction = 'ltr'; g2.fillText(S.name + '  ·  ' + new Date().toISOString().slice(0, 10), mg, pxH - mg * 0.35);
  return { c, pxW, pxH, mw, mh };
}
const toBytes = (c, type, q) => new Promise(r => c.toBlob(async b => r(new Uint8Array(await b.arrayBuffer())), type, q));
const tab = n => { document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === n)); document.querySelectorAll('#rib .pn').forEach(p => p.classList.toggle('on', p.dataset.p === n)); };
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
$('bSave').onclick = () => { if (!S.R) return toast('افتح ملف الأول'); $('shS').style.display = 'flex'; };
$('sClose').onclick = () => $('shS').style.display = 'none';
async function viewPdf() { if (!S.R) return toast('افتح ملف الأول'); busy(true, 'تجهيز الـPDF…'); try { await new Promise(r => setTimeout(r, 40)); const r = rasterize('view'), jpg = await toBytes(r.c, 'image/jpeg', 0.9); await out(S.name + '-view.pdf', makePdf(jpg, r.pxW, r.pxH, r.mw, r.mh)); toast('تم حفظ PDF'); } catch (e) { toast('فشل: ' + (e.message || e), 5000); } busy(false); }
async function pngOut() { if (!S.R) return toast('افتح ملف الأول'); busy(true, 'تجهيز الصورة…'); try { await new Promise(r => setTimeout(r, 40)); const r = rasterize('all'); await out(S.name + '.png', await toBytes(r.c, 'image/png')); toast('تم حفظ PNG'); } catch (e) { toast('فشل: ' + (e.message || e), 5000); } busy(false); }
$('sPdf').onclick = () => { $('shS').style.display = 'none'; viewPdf(); }; $('sPng').onclick = () => { $('shS').style.display = 'none'; pngOut(); };
$('rView').onclick = viewPdf; $('rPng').onclick = pngOut;
async function exportAll() {
  if (!S.R) return toast('افتح ملف الأول'); $('shS').style.display = 'none'; busy(true, 'تجهيز الصفحات…');
  try { const pages = await renderPages(S.M, S.R, { dpi: +$('pDpiR').value, scope: $('pScopeR').value, extra: S.RU }, m => busy(true, m)); if (!pages.length) throw new Error('مفيش صفحات تتحول'); busy(true, 'تجميع الـPDF…'); const bytes = await pagesToPdf(pages); await out(S.name + '.pdf', bytes); toast('تم: PDF فيه ' + pages.length + ' صفحة' + (pages.split && pages.split.how ? ' (قسّمت الموديل ' + (pages.split.how === 'frames' ? 'حسب الإطارات' : 'حسب المجموعات') + ')' : ''), 4500); }
  catch (e) { toast('فشل التصدير: ' + (e.message || e), 6000); } busy(false);
}
$('bPdfAll').onclick = exportAll; $('rPdf').onclick = exportAll;
function detectInfo() {
  if (!S.R) return toast('افتح ملف الأول'); tab('pdf');
  const n = S.M.layouts.length, sp = detectSheets(S.R);
  S.prevSheets = sp.regions && sp.regions.length >= 2 ? sp.regions : null;
  if (S.prevSheets) { fitRegions(S.prevSheets); }
  res(`<b>Layouts:</b> ${n}<br><b>Model sheets detected:</b> ${S.prevSheets ? S.prevSheets.length + (sp.how === 'frames' ? ' (by title-block frames)' : ' (by drawing clusters)') : 'none (single sheet)'}<br>${S.prevSheets ? 'Each yellow box becomes its own PDF page.' : (n ? 'PDF will use the Layouts.' : 'PDF will be one page.')}`, [['Export PDF', exportAll, 'pri'], ['Close', () => { S.prevSheets = null; res(null); need(); }]]); need();
}
function fitRegions(rs) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const g of rs) { b[0] = Math.min(b[0], g.r[0]); b[1] = Math.min(b[1], g.r[1]); b[2] = Math.max(b[2], g.r[2]); b[3] = Math.max(b[3], g.r[3]); } const w = Math.max(1e-9, b[2] - b[0]), h = Math.max(1e-9, b[3] - b[1]); S.v.s = Math.min(S.W / w, S.H / h) * 0.9; S.v.cx = (b[0] + b[2]) / 2; S.v.cy = (b[1] + b[3]) / 2; }
$('rDetect').onclick = detectInfo;
$('oDxf').onclick = () => $('sDxf').click();
$('sDxf').onclick = async () => { $('shS').style.display = 'none'; busy(true, 'حفظ DXF…'); try { await new Promise(r => setTimeout(r, 40)); const b = saveDxf(S.M, S.U); await out(S.name + '-edit.dxf', b); toast('تم حفظ DXF'); } catch (e) { toast('فشل: ' + (e.message || e), 5000); } busy(false); };
$('sClose2') && ($('sClose2').onclick = () => $('shS').style.display = 'none');

/* ---------- ربط الأزرار ---------- */
document.querySelectorAll('#rib [data-t]').forEach(b => b.onclick = () => { if (!S.R) return toast('افتح ملف الأول'); if (b.dataset.dm) S.dimMode = b.dataset.dm; setTool(b.dataset.t); });
syncUndo();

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
const DBG = (m) => { try { const e = document.getElementById('dbgOpen'); if (e) e.textContent += new Date().toLocaleTimeString('en-GB') + ' ' + m + '\n'; } catch (x) { } };
async function openUri(uri) {
  DBG('openUri ' + String(uri).slice(-50));
  try {
    const Cp = window.Capacitor; let u8 = null;
    try { const r = await Cp.registerPlugin('Filesystem').readFile({ path: uri }); const s = atob(r.data); u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); } catch (e) { const rs = await fetch(Cp.convertFileSrc(uri)); u8 = new Uint8Array(await rs.arrayBuffer()); }
    let nm = ''; try { nm = decodeURIComponent(uri.split('?')[0].split('/').pop()).split(':').pop(); } catch (e) { }
    if (!/\.(dwg|dxf)$/i.test(nm)) nm = (nm.replace(/\.[^.]*$/, '') || 'drawing') + (u8[0] === 0x41 && u8[1] === 0x43 ? '.dwg' : '.dxf');
    DBG('read ' + u8.length + ' bytes name=' + nm); load(new File([u8], nm));
  } catch (e) { DBG('openUri ERR ' + (e && e.message || e)); try { const w = $('welcome'); if (w) w.style.display = ''; } catch (x) { } toast('مقدرتش أفتح الملف: ' + (e.message || e), 5000); }
}
(function () { const Cp = window.Capacitor; if (!(Cp && Cp.isNativePlatform && Cp.isNativePlatform())) return; try { const CO = Cp.registerPlugin('CadOpen'); let busy = 0; const chk = async (tries) => { if (busy) return; busy = 1; try { const r = await CO.getPending(); DBG('getPending ' + JSON.stringify(r).slice(0, 220)); if (r && r.path) { try { window.KBOOT && window.KBOOT.hide && window.KBOOT.hide(); } catch (e) { } try { const w = $('welcome'); if (w) w.style.display = 'none'; } catch (e) { } await openUri('file://' + r.path); } else if (r && r.error) toast('مقدرتش أقرا الملف: ' + r.error, 6000); else if (r && r.dbg && /VIEW|SEND/.test(r.dbg)) toast('وصل طلب فتح بس من غير ملف: ' + r.dbg, 9000); } catch (e) { DBG('chk ERR ' + (e && e.message || e)); if (tries > 0) { busy = 0; setTimeout(() => chk(tries - 1), 500); return; } toast('خطأ في الفتح السريع: ' + (e && e.message || e), 7000); } busy = 0; }; chk(4); window.addEventListener('cadopen', () => chk(2)); document.addEventListener('visibilitychange', () => { if (!document.hidden) chk(1); }); } catch (e) { } })();
(function () { const Cp = window.Capacitor; if (!(Cp && Cp.isNativePlatform && Cp.isNativePlatform())) return; try { const A = Cp.registerPlugin('App'); A.addListener('appUrlOpen', e => e && e.url && openUri(e.url)); A.getLaunchUrl().then(r => { if (r && r.url) openUri(r.url); }).catch(() => { }); } catch (e) { } })();
$('bSnap').onclick = e => { S.snap = !S.snap; e.currentTarget.classList.toggle('on', S.snap); };
$('bOrtho').onclick = e => { S.ortho = !S.ortho; e.currentTarget.classList.toggle('on', S.ortho); };
$('bFit').onclick = fit; $('bUndo').onclick = undo; $('bRedo').onclick = redo;
const pickFile = () => $('file').click(); $('bOpen').onclick = pickFile; $('bOpen2').onclick = pickFile;
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
window.addEventListener('resize', resize); resize(); hint();
window.__cadLoad = load;