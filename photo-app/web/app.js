import { libList, libSave, libRead, libDelete, libShare, humanSize } from './library.js';
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
const clone = c => { const n = mk(c.width, c.height); n.getContext('2d').drawImage(c, 0, 0); return n; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
let D = null, sel = null, F = null, prev = null, tool = 'brush', fg = '#000000', bgc = '#ffffff', uid = 1;
const V = { s: 1, x: 0, y: 0 };
const O = { size: 30, hard: 70, op: 100, smooth: 25, tol: 30, contig: true, all: true, selMode: 'new', feather: 0, grad: 'fgbg', cloneSet: false };
const hist = [], redoS = []; let mouse = null, dpr = 1;
const toast = (t, ms = 2200) => { const m = $('msg'); m.textContent = t; m.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => m.style.display = 'none', ms); };
const busy = (on, t) => { $('busy').style.display = on ? 'flex' : 'none'; if (t) $('busyT').textContent = t; };
const tick = () => new Promise(r => setTimeout(r, 30));
let pend = 0; const inv = () => { if (!pend) { pend = 1; requestAnimationFrame(() => { pend = 0; render(); }); } };
const act = () => D && D.layers[D.active];
const need = () => { if (!D) { toast('افتح صورة أو اعمل مستند جديد الأول'); return false; } return true; };

/* ---------- التاريخ ---------- */
function updUndo() { $('bUndo').disabled = !hist.length; $('bRedo').disabled = !redoS.length; }
function push(e) { hist.push(e); if (hist.length > 28) hist.shift(); redoS.length = 0; updUndo(); }
function undo() { commitFloat(true); const e = hist.pop(); if (!e) return; e.undo(); redoS.push(e); afterHist(); }
function redo() { const e = redoS.pop(); if (!e) return; e.redo(); hist.push(e); afterHist(); }
function afterHist() { updUndo(); fixActive(); layersUI(); inv(); }
function fixActive() { if (D) D.active = clamp(D.active, 0, D.layers.length - 1); }
const snapL = L => clone(L.cv);
function putL(L, c) { const g = L.ctx; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(c, 0, 0); g.restore(); }
function pixEntry(L, snap) { let s = snap; const sw = () => { const cur = snapL(L); putL(L, s); s = cur; }; return { undo: sw, redo: sw }; }
function capStruct() { return { layers: D.layers.slice(), active: D.active, meta: D.layers.map(L => [L.name, L.vis, L.op, L.bl]) }; }
function applyStruct(s) { D.layers = s.layers.slice(); D.layers.forEach((L, i) => { [L.name, L.vis, L.op, L.bl] = s.meta[i]; }); D.active = s.active; }
function structOp(fn) { const b = capStruct(); fn(); const a = capStruct(); push({ undo: () => applyStruct(b), redo: () => applyStruct(a) }); layersUI(); inv(); }
function capDoc() { return { w: D.w, h: D.h, active: D.active, list: D.layers.slice(), snaps: D.layers.map(L => ({ L, c: clone(L.cv), m: [L.name, L.vis, L.op, L.bl] })) }; }
function applyDoc(s) { D.w = s.w; D.h = s.h; s.snaps.forEach(x => { x.L.cv.width = x.c.width; x.L.cv.height = x.c.height; x.L.ctx.drawImage(x.c, 0, 0); [x.L.name, x.L.vis, x.L.op, x.L.bl] = x.m; }); D.layers = s.list.slice(); D.active = s.active; sel = null; }
function docOp(fn) { const b = capDoc(); fn(); const a = capDoc(); push({ undo: () => { applyDoc(b); fit(); }, redo: () => { applyDoc(a); fit(); } }); layersUI(); fit(); }

/* ---------- المستند والطبقات ---------- */
function newLayer(name, w = D.w, h = D.h) { const c = mk(w, h); return { id: uid++, name, cv: c, ctx: c.getContext('2d'), vis: true, op: 1, bl: 'source-over' }; }
function newDoc(w, h, bg) {
  D = { w, h, layers: [], active: 0 }; hist.length = 0; redoS.length = 0; sel = null; F = null; prev = null; rm = null; crop = null; hideBar();
  const L = newLayer('الخلفية'); if (bg) { L.ctx.fillStyle = bg; L.ctx.fillRect(0, 0, w, h); } D.layers.push(L);
  $('empty').style.display = 'none'; updUndo(); layersUI(); fit(); return L;
}
async function decode(blobOrFile) {
  try { return await createImageBitmap(blobOrFile, { imageOrientation: 'from-image' }); }
  catch (e) { return new Promise((res, rej) => { const u = URL.createObjectURL(blobOrFile), i = new Image(); i.onload = () => { res(i); }; i.onerror = rej; i.src = u; }); }
}
function limitSize(w, h) { const mx = 5200, f = Math.min(1, mx / Math.max(w, h), Math.sqrt(26e6 / (w * h))); return [Math.round(w * f), Math.round(h * f)]; }
async function openImage(file, asLayer) {
  busy(true, 'بفتح الصورة…'); await tick();
  try {
    const im = await decode(file); const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; const [w, h] = limitSize(iw, ih);
    if (!D || !asLayer) { const L = newDoc(w, h, null); L.ctx.drawImage(im, 0, 0, w, h); layersUI(); }
    else {
      commitFloat(); const f = Math.min(1, D.w / iw, D.h / ih); const dw = Math.round(iw * f), dh = Math.round(ih * f);
      const L = newLayer('صورة'); L.ctx.drawImage(im, Math.round((D.w - dw) / 2), Math.round((D.h - dh) / 2), dw, dh);
      structOp(() => { D.layers.splice(D.active + 1, 0, L); D.active++; }); setTool('move');
    }
    inv();
  } catch (e) { toast('مقدرتش أفتح الملف ده'); }
  busy(false);
}
const imageBlobFromData = u8 => new Blob([u8]);
function flatten(white) {
  const c = mk(D.w, D.h), g = c.getContext('2d'); if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, D.w, D.h); }
  for (const L of D.layers) { if (!L.vis) continue; g.globalAlpha = L.op; g.globalCompositeOperation = L.bl; g.drawImage(L.cv, 0, 0); } return c;
}
function layersUI() {
  const box = $('layers'); box.innerHTML = ''; if (!D) return;
  for (let i = D.layers.length - 1; i >= 0; i--) {
    const L = D.layers[i], row = document.createElement('div'); row.className = 'ly' + (i === D.active ? ' on' : '');
    const t = mk(42, 42), tg = t.getContext('2d'); const f = Math.min(42 / L.cv.width, 42 / L.cv.height); tg.drawImage(L.cv, 0, 0, L.cv.width * f, L.cv.height * f);
    const n = document.createElement('div'); n.className = 'n'; n.textContent = L.name;
    const e = document.createElement('button'); e.className = 'e'; e.textContent = L.vis ? '👁' : '🚫'; e.title = 'إظهار/إخفاء';
    e.onclick = ev => { ev.stopPropagation(); structOp(() => { L.vis = !L.vis; }); };
    row.append(t, n, e); row.onclick = () => { commitFloat(); D.active = i; layersUI(); lprops(); inv(); };
    row.ondblclick = () => dialog('اسم الطبقة', `<input type="text" id="rn" value="${L.name}" style="width:100%">`, { onOk() { const v = $('rn').value.trim(); if (v) structOp(() => { L.name = v; }); } });
    box.appendChild(row);
  } lprops();
}
function lprops() { const L = act(); if (!L) return; $('lOp').value = Math.round(L.op * 100); $('lOpV').textContent = Math.round(L.op * 100); $('lBl').value = L.bl; }
$('lOp').oninput = e => { const L = act(); if (!L) return; L.op = e.target.value / 100; $('lOpV').textContent = e.target.value; inv(); };
$('lOp').onchange = () => { const L = act(); if (!L) return; const o = L.op; L._o = o; };
$('lBl').onchange = e => { const L = act(); if (!L) return; structOp(() => { L.bl = e.target.value; }); };
$('lAdd').onclick = () => { if (!need()) return; commitFloat(); const L = newLayer('طبقة ' + uid); structOp(() => { D.layers.splice(D.active + 1, 0, L); D.active++; }); };
$('lDup').onclick = () => { if (!need()) return; commitFloat(); const s = act(), L = newLayer(s.name + ' نسخة'); L.ctx.drawImage(s.cv, 0, 0); L.op = s.op; L.bl = s.bl; structOp(() => { D.layers.splice(D.active + 1, 0, L); D.active++; }); };
$('lDel').onclick = () => { if (!need()) return; if (D.layers.length < 2) return toast('لازم تفضل طبقة واحدة على الأقل'); commitFloat(); structOp(() => { D.layers.splice(D.active, 1); D.active = Math.min(D.active, D.layers.length - 1); }); };
$('lUp').onclick = () => { if (!need() || D.active >= D.layers.length - 1) return; commitFloat(); structOp(() => { const a = D.layers; [a[D.active], a[D.active + 1]] = [a[D.active + 1], a[D.active]]; D.active++; }); };
$('lDn').onclick = () => { if (!need() || D.active <= 0) return; commitFloat(); structOp(() => { const a = D.layers; [a[D.active], a[D.active - 1]] = [a[D.active - 1], a[D.active]]; D.active--; }); };
$('lMerge').onclick = () => {
  if (!need() || D.active <= 0) return toast('مفيش طبقة تحت للدمج'); commitFloat();
  const up = act(), lo = D.layers[D.active - 1], snap = snapL(lo), b = capStruct();
  const g = lo.ctx; g.save(); g.globalAlpha = up.op; g.globalCompositeOperation = up.bl; g.drawImage(up.cv, 0, 0); g.restore();
  D.layers.splice(D.active, 1); D.active--; const a = capStruct(); const pe = pixEntry(lo, snap);
  push({ undo: () => { pe.undo(); applyStruct(b); }, redo: () => { pe.redo(); applyStruct(a); } }); layersUI(); inv();
};

/* ---------- العرض ---------- */
function fit() { if (!D) return; const W = stage.clientWidth, H = stage.clientHeight; V.s = Math.min((W - 24) / D.w, (H - 24) / D.h); V.x = (W - D.w * V.s) / 2; V.y = (H - D.h * V.s) / 2; inv(); }
function setZoom(ns, cx, cy) { ns = clamp(ns, 0.02, 64); const k = ns / V.s; V.x = cx - (cx - V.x) * k; V.y = cy - (cy - V.y) * k; V.s = ns; inv(); }
function resize() { dpr = window.devicePixelRatio || 1; cv.width = Math.round(stage.clientWidth * dpr); cv.height = Math.round(stage.clientHeight * dpr); inv(); }
new ResizeObserver(() => { const first = !cv.width || cv.width === 300; resize(); if (D && first) fit(); }).observe(stage);
let chk = null; const checker = () => { if (chk) return chk; const c = mk(20, 20), g = c.getContext('2d'); g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 20, 20); g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 10, 10); g.fillRect(10, 10, 10, 10); return chk = ctx.createPattern(c, 'repeat'); };
let rm = null, crop = null, lasso = null, rub = null, gradL = null, edge = null, edgeSel = null;
function edgeCanvas() {
  if (!sel) return null; if (edge && edgeSel === sel.ver) return edge;
  const f = Math.min(1, 1800 / Math.max(D.w, D.h)), w = Math.max(1, Math.round(D.w * f)), h = Math.max(1, Math.round(D.h * f));
  const m = mk(w, h), mg = m.getContext('2d', { willReadFrequently: true }); mg.drawImage(sel.cv, 0, 0, w, h); const id = mg.getImageData(0, 0, w, h), d = id.data;
  const out = mg.createImageData(w, h), o = out.data; const on = i => d[i * 4 + 3] > 127;
  for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) { const i = y * w + x; if (!on(i)) continue; if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !on(i - 1) || !on(i + 1) || !on(i - w) || !on(i + w)) { const k = (((x >> 2) + (y >> 2)) & 1) ? 255 : 0; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = k; o[i * 4 + 3] = 255; } }
  mg.putImageData(out, 0, 0); edge = m; edge.f = f; edgeSel = sel.ver; return edge;
}
function render() {
  const W = cv.width, H = cv.height; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#16171a'; ctx.fillRect(0, 0, W, H); if (!D) return;
  const S = V.s * dpr; ctx.save(); ctx.fillStyle = checker(); ctx.fillRect(V.x * dpr, V.y * dpr, D.w * S, D.h * S); ctx.restore();
  ctx.setTransform(S, 0, 0, S, V.x * dpr, V.y * dpr); ctx.imageSmoothingEnabled = V.s < 3; ctx.imageSmoothingQuality = 'high';
  for (const L of D.layers) {
    if (L.vis) { ctx.globalAlpha = L.op; ctx.globalCompositeOperation = L.bl; if (prev && prev.L === L) ctx.drawImage(prev.c, 0, 0, D.w, D.h); else ctx.drawImage(L.cv, 0, 0); }
    if (F && F.L === L) { ctx.globalAlpha = L.op; ctx.globalCompositeOperation = L.bl; ctx.save(); ctx.translate(F.cx, F.cy); ctx.rotate(F.rot); ctx.scale(F.sx, F.sy); ctx.drawImage(F.c, -F.c.width / 2, -F.c.height / 2); ctx.restore(); }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (rm) { ctx.globalAlpha = 0.55; ctx.drawImage(rm, 0, 0); ctx.globalAlpha = 1; }
  ctx.lineWidth = 1 / V.s; ctx.strokeStyle = '#000a'; ctx.strokeRect(0, 0, D.w, D.h);
  const ed = edgeCanvas(); if (ed) { ctx.imageSmoothingEnabled = false; ctx.drawImage(ed, 0, 0, D.w, D.h); }
  if (rub) { ctx.save(); ctx.setLineDash([6 / V.s, 4 / V.s]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / V.s; ctx.beginPath(); if (rub.t === 'e') ctx.ellipse((rub.x0 + rub.x1) / 2, (rub.y0 + rub.y1) / 2, Math.abs(rub.x1 - rub.x0) / 2, Math.abs(rub.y1 - rub.y0) / 2, 0, 0, 7); else ctx.rect(rub.x0, rub.y0, rub.x1 - rub.x0, rub.y1 - rub.y0); ctx.stroke(); ctx.restore(); }
  if (lasso && lasso.length > 1) { ctx.save(); ctx.setLineDash([6 / V.s, 4 / V.s]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / V.s; ctx.beginPath(); lasso.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.restore(); }
  if (gradL) { ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / V.s; ctx.beginPath(); ctx.moveTo(gradL.x0, gradL.y0); ctx.lineTo(gradL.x1, gradL.y1); ctx.stroke(); ctx.restore(); }
  if (crop) { ctx.save(); ctx.fillStyle = '#0009'; const x = Math.min(crop.x0, crop.x1), y = Math.min(crop.y0, crop.y1), w = Math.abs(crop.x1 - crop.x0), h = Math.abs(crop.y1 - crop.y0); ctx.beginPath(); ctx.rect(0, 0, D.w, D.h); ctx.rect(x, y, w, h); ctx.fill('evenodd'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / V.s; ctx.strokeRect(x, y, w, h); ctx.restore(); }
  if (F) drawHandles();
  if (O.srcPt && tool === 'clone') { ctx.save(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2 / V.s; const r = 10 / V.s; ctx.beginPath(); ctx.moveTo(O.srcPt.x - r, O.srcPt.y); ctx.lineTo(O.srcPt.x + r, O.srcPt.y); ctx.moveTo(O.srcPt.x, O.srcPt.y - r); ctx.lineTo(O.srcPt.x, O.srcPt.y + r); ctx.stroke(); ctx.restore(); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (mouse && mouse.vis && ['brush', 'eraser', 'clone', 'remove'].includes(tool)) { const r = O.size * V.s / 2; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, Math.max(1, r), 0, 7); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, Math.max(1, r), 0, 7); ctx.stroke(); }
}
const toDoc = (sx, sy) => ({ x: (sx - V.x) / V.s, y: (sy - V.y) / V.s });

/* ---------- الفرشاة ---------- */
let tipC = null, tipK = '';
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function getTip(size, hard, color) {
  const s = Math.max(2, Math.ceil(size)), key = s + '|' + hard + '|' + color; if (key === tipK) return tipC;
  const c = mk(s, s), g = c.getContext('2d'), r = s / 2;
  if (hard >= 98) { g.fillStyle = color; g.beginPath(); g.arc(r, r, r - 0.3, 0, 7); g.fill(); }
  else { const gr = g.createRadialGradient(r, r, 0, r, r, r), h = hard / 100; for (let i = 0; i <= 8; i++) { const t = i / 8; gr.addColorStop(clamp(h + (1 - h) * t, 0, 1), hexA(color, Math.pow(1 - t, 1.7).toFixed(3))); } g.fillStyle = gr; g.fillRect(0, 0, s, s); }
  tipK = key; return tipC = c;
}
const inSel = (c, bx, by, bw, bh) => { if (!sel) return; const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(sel.cv, bx, by, bw, bh, 0, 0, bw, bh); g.globalCompositeOperation = 'source-over'; };
function batch(stamps, mode) {
  if (!stamps.length) return; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of stamps) { x0 = Math.min(x0, s.x - s.d / 2); y0 = Math.min(y0, s.y - s.d / 2); x1 = Math.max(x1, s.x + s.d / 2); y1 = Math.max(y1, s.y + s.d / 2); }
  const L = mode === 'rm' ? null : act(), tw = mode === 'rm' ? D.w : L.cv.width, th = mode === 'rm' ? D.h : L.cv.height;
  const bx = clamp(Math.floor(x0) - 1, 0, tw), by = clamp(Math.floor(y0) - 1, 0, th), bw = clamp(Math.ceil(x1) + 2, 0, tw) - bx, bh = clamp(Math.ceil(y1) + 2, 0, th) - by; if (bw < 1 || bh < 1) return;
  const col = mode === 'paint' ? fg : mode === 'rm' ? '#ff2d55' : '#000000', hard = mode === 'rm' ? 100 : O.hard;
  const per = clamp(O.op / 100, 0.02, 1), a = mode === 'rm' ? 1 : 1 - Math.pow(1 - per, 0.12);
  const T = mk(bw, bh), tg = T.getContext('2d'); tg.globalAlpha = a;
  for (const s of stamps) { const tp = getTip(O.size, hard, col); tg.drawImage(tp, s.x - bx - s.d / 2, s.y - by - s.d / 2, s.d, s.d); }
  tg.globalAlpha = 1;
  if (mode === 'rm') { rm.getContext('2d').drawImage(T, bx, by); return; }
  let src = T;
  if (mode === 'clone') { const C = mk(bw, bh), cg = C.getContext('2d'); cg.drawImage(L.cv, -(bx + cloneOff.x), -(by + cloneOff.y)); cg.globalCompositeOperation = 'destination-in'; cg.drawImage(T, 0, 0); src = C; }
  inSel(src, bx, by, bw, bh);
  const g = L.ctx; g.save(); g.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over'; g.drawImage(src, bx, by); g.restore();
}
let cloneOff = { x: 0, y: 0 };
function strokeSeg(st, p, mode) {
  const dx = p.x - st.lx, dy = p.y - st.ly, dist = Math.hypot(dx, dy), pr = p.pr ?? 1, sz = O.size * (p.pen ? 0.25 + 0.75 * pr : 1), sp = Math.max(1, sz * 0.12); const stamps = [];
  let t = st.rem; while (t <= dist) { const k = dist ? t / dist : 0; stamps.push({ x: st.lx + dx * k, y: st.ly + dy * k, d: Math.max(1, sz) }); t += sp; }
  st.rem = t - dist; st.lx = p.x; st.ly = p.y; batch(stamps, mode);
}

/* ---------- التحديد ---------- */
function maskToCanvas(mask, w, h) { const c = mk(w, h), g = c.getContext('2d'), id = g.createImageData(w, h), u = new Uint32Array(id.data.buffer); for (let i = 0; i < mask.length; i++) if (mask[i]) u[i] = 0xffffffff; g.putImageData(id, 0, 0); return c; }
function featherC(c, r) { if (!r) return c; const o = mk(c.width, c.height), g = o.getContext('2d'); g.filter = `blur(${r}px)`; g.drawImage(c, 0, 0); g.filter = 'none'; return o; }
function combine(nc, mode) {
  commitFloat(); if (O.feather > 0) nc = featherC(nc, O.feather);
  if (!sel || mode === 'new') sel = { cv: nc, ver: 0 };
  else { const g = sel.cv.getContext('2d'); g.globalCompositeOperation = mode === 'add' ? 'source-over' : mode === 'sub' ? 'destination-out' : 'destination-in'; g.drawImage(nc, 0, 0); g.globalCompositeOperation = 'source-over'; }
  sel.ver = (sel.ver || 0) + 1 + Math.random(); inv();
}
function selShape(fn) { const c = mk(D.w, D.h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); fn(g); g.fill(); return c; }
function deselect() { sel = null; edge = null; inv(); }
function selAll() { if (!need()) return; commitFloat(); sel = { cv: selShape(g => g.rect(0, 0, D.w, D.h)), ver: Math.random() }; inv(); }
function selInvert() { if (!need()) return; commitFloat(); if (!sel) return selAll(); const c = mk(D.w, D.h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, D.w, D.h); g.globalCompositeOperation = 'destination-out'; g.drawImage(sel.cv, 0, 0); sel = { cv: c, ver: Math.random() }; inv(); }
function flood(d, w, h, sx, sy, tol, contig) {
  const mask = new Uint8Array(w * h), j0 = (sy * w + sx) * 4, r = d[j0], g = d[j0 + 1], b = d[j0 + 2], a = d[j0 + 3], th = tol * 2.55;
  const ok = i => { const j = i * 4; return Math.abs(d[j] - r) <= th && Math.abs(d[j + 1] - g) <= th && Math.abs(d[j + 2] - b) <= th && Math.abs(d[j + 3] - a) <= th; };
  if (!contig) { for (let i = 0; i < w * h; i++) if (ok(i)) mask[i] = 1; return mask; }
  const st = [sx, sy];
  while (st.length) {
    const y = st.pop(), x = st.pop(); if (mask[y * w + x] || !ok(y * w + x)) continue;
    let xl = x, xr = x; while (xl > 0 && !mask[y * w + xl - 1] && ok(y * w + xl - 1)) xl--; while (xr < w - 1 && !mask[y * w + xr + 1] && ok(y * w + xr + 1)) xr++;
    for (let k = xl; k <= xr; k++) mask[y * w + k] = 1;
    for (const yy of [y - 1, y + 1]) if (yy >= 0 && yy < h) { let inn = false; for (let k = xl; k <= xr; k++) { const i = yy * w + k, can = !mask[i] && ok(i); if (can && !inn) { st.push(k, yy); inn = true; } else if (!can) inn = false; } }
  } return mask;
}
function dilate(m, w, h, r) { for (let p = 0; p < r; p++) { const o = m.slice(); for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) { const i = y * w + x; if (!m[i] && ((x > 0 && m[i - 1]) || (x < w - 1 && m[i + 1]) || (y > 0 && m[i - w]) || (y < h - 1 && m[i + w]))) o[i] = 1; } m = o; } return m; }
const imgData = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
function selClear() { if (!need()) return; if (!sel) return toast('حدد منطقة الأول'); commitFloat(); const L = act(), snap = snapL(L), g = L.ctx; g.save(); g.globalCompositeOperation = 'destination-out'; g.drawImage(sel.cv, 0, 0); g.restore(); push(pixEntry(L, snap)); layersUI(); inv(); }
function selFill() { if (!need()) return; commitFloat(); const L = act(), snap = snapL(L), t = mk(D.w, D.h), g = t.getContext('2d'); g.fillStyle = fg; g.fillRect(0, 0, D.w, D.h); if (sel) inSel(t, 0, 0, D.w, D.h); L.ctx.drawImage(t, 0, 0); push(pixEntry(L, snap)); layersUI(); inv(); }
function selToLayer(cut) {
  if (!need()) return; commitFloat(); const L = act(); const N = newLayer('نسخة محدد'); N.ctx.drawImage(L.cv, 0, 0); if (sel) { N.ctx.globalCompositeOperation = 'destination-in'; N.ctx.drawImage(sel.cv, 0, 0); N.ctx.globalCompositeOperation = 'source-over'; }
  const doCut = cut && !!sel, snap = snapL(L), b = capStruct(); if (doCut) { L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-out'; L.ctx.drawImage(sel.cv, 0, 0); L.ctx.restore(); }
  D.layers.splice(D.active + 1, 0, N); D.active++; const a = capStruct(); const pe = pixEntry(L, snap);
  push({ undo: () => { applyStruct(b); if (doCut) pe.undo(); }, redo: () => { if (doCut) pe.redo(); applyStruct(a); } }); layersUI(); inv();
}

/* ---------- الإزالة الذكية ---------- */
async function runRemove(mc) {
  if (!need()) return; const L = act(), W = D.w, H = D.h, mid = imgData(mc), md = mid.data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y++)for (let x = 0; x < W; x++) if (md[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return; const pad = Math.max(28, Math.round(Math.max(x1 - x0, y1 - y0) * 0.6));
  const rx = clamp(x0 - pad, 0, W), ry = clamp(y0 - pad, 0, H), rw = clamp(x1 + pad + 1, 0, W) - rx, rh = clamp(y1 + pad + 1, 0, H) - ry;
  const f = Math.min(1, 640 / Math.max(rw, rh)), sw = Math.max(8, Math.round(rw * f)), sh = Math.max(8, Math.round(rh * f));
  busy(true, 'بشيل العنصر وأملا مكانه…'); await tick();
  const sc = mk(sw, sh), sg = sc.getContext('2d', { willReadFrequently: true }); sg.drawImage(L.cv, rx, ry, rw, rh, 0, 0, sw, sh);
  const mcs = mk(sw, sh), mg = mcs.getContext('2d', { willReadFrequently: true }); mg.drawImage(mc, rx, ry, rw, rh, 0, 0, sw, sh); const mdat = mg.getImageData(0, 0, sw, sh).data;
  let m = new Uint8Array(sw * sh); for (let i = 0; i < m.length; i++) if (mdat[i * 4 + 3] > 40) m[i] = 1; m = dilate(m, sw, sh, 2);
  const px = sg.getImageData(0, 0, sw, sh);
  const mcopy = m.slice(); const res = await new Promise((ok, no) => { const w = new Worker('inpaint.js'); w.onmessage = e => { w.terminate(); e.data.ok ? ok(new Uint8ClampedArray(e.data.rgba)) : no(e.data.err); }; w.onerror = e => { w.terminate(); no(e.message || 'worker'); }; w.postMessage({ id: 1, w: sw, h: sh, rgba: px.data.buffer, mask: mcopy.buffer }, [px.data.buffer, mcopy.buffer]); }).catch(e => { busy(false); toast('فشلت الإزالة: ' + e); return null; });
  if (!res) return;
  const rc = mk(sw, sh); rc.getContext('2d').putImageData(new ImageData(res, sw, sh), 0, 0);
  const big = mk(rw, rh), bg = big.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(rc, 0, 0, rw, rh);
  const mm = mk(sw, sh), mmg = mm.getContext('2d'), mid2 = mmg.createImageData(sw, sh), u = new Uint32Array(mid2.data.buffer); for (let i = 0; i < u.length; i++) if (m[i]) u[i] = 0xffffffff; mmg.putImageData(mid2, 0, 0);
  const fm = mk(rw, rh), fg2 = fm.getContext('2d'); fg2.filter = 'blur(1.6px)'; fg2.drawImage(mm, 0, 0, rw, rh); fg2.filter = 'none';
  bg.globalCompositeOperation = 'destination-in'; bg.drawImage(fm, 0, 0);
  const snap = snapL(L); L.ctx.drawImage(big, rx, ry); push(pixEntry(L, snap)); busy(false); layersUI(); inv(); toast('تمت الإزالة ✔');
}
let rmTimer = 0;
function rmEnsure() { if (!rm) rm = mk(D.w, D.h); }

/* ---------- التحويل (طبقة/تحديد/نص) ---------- */
function bboxOf(c) { const d = imgData(c).data, w = c.width, h = c.height; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; }
function liftFloat() {
  if (!D || F) return; const L = act(); if (!L) return; const t = clone(L.cv); if (sel) { const g = t.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(sel.cv, 0, 0); }
  const bb = bboxOf(t); if (!bb) { toast('الطبقة فاضية — مفيش حاجة تتحرك'); return; }
  const c = mk(bb[2], bb[3]); c.getContext('2d').drawImage(t, -bb[0], -bb[1]);
  const snap = snapL(L); L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-out'; if (sel) L.ctx.drawImage(sel.cv, 0, 0); else L.ctx.fillRect(0, 0, D.w, D.h); L.ctx.restore();
  F = { L, c, cx: bb[0] + bb[2] / 2, cy: bb[1] + bb[3] / 2, sx: 1, sy: 1, rot: 0, snap, dirty: false }; showBar([['✔ تطبيق', () => commitFloat(), 'pri'], ['✖ إلغاء', () => cancelFloat()]]); inv();
}
function newFloat(c, x, y) { const L = act(), snap = snapL(L); F = { L, c, cx: x, cy: y, sx: 1, sy: 1, rot: 0, snap, dirty: true }; showBar([['✔ تطبيق', () => commitFloat(), 'pri'], ['✖ إلغاء', () => cancelFloat()]]); inv(); }
function commitFloat(silent) {
  if (!F) return; const f = F; F = null; hideBar(); const g = f.L.ctx;
  if (!f.dirty) { putL(f.L, f.snap); inv(); return; }
  g.save(); g.translate(f.cx, f.cy); g.rotate(f.rot); g.scale(f.sx, f.sy); g.drawImage(f.c, -f.c.width / 2, -f.c.height / 2); g.restore();
  push(pixEntry(f.L, f.snap)); if (sel) { sel = null; edge = null; } layersUI(); inv();
}
function cancelFloat() { if (!F) return; putL(F.L, F.snap); F = null; hideBar(); inv(); }
function corners() { const w = F.c.width * F.sx / 2, h = F.c.height * F.sy / 2, c = Math.cos(F.rot), s = Math.sin(F.rot); const P = (x, y) => [F.cx + x * c - y * s, F.cy + x * s + y * c]; return { tl: P(-w, -h), tr: P(w, -h), br: P(w, h), bl: P(-w, h), t: P(0, -h), b: P(0, h), l: P(-w, 0), r: P(w, 0), rot: P(0, -h - 34 / V.s) }; }
function drawHandles() {
  const c = corners(); ctx.save(); ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 1.5 / V.s; ctx.beginPath(); ['tl', 'tr', 'br', 'bl'].forEach((k, i) => i ? ctx.lineTo(c[k][0], c[k][1]) : ctx.moveTo(c[k][0], c[k][1])); ctx.closePath(); ctx.moveTo(c.t[0], c.t[1]); ctx.lineTo(c.rot[0], c.rot[1]); ctx.stroke();
  const hs = 8 / V.s; ctx.fillStyle = '#fff'; for (const k of ['tl', 'tr', 'br', 'bl', 't', 'b', 'l', 'r']) ctx.fillRect(c[k][0] - hs / 2, c[k][1] - hs / 2, hs, hs); ctx.beginPath(); ctx.arc(c.rot[0], c.rot[1], hs * 0.7, 0, 7); ctx.fillStyle = '#a78bfa'; ctx.fill(); ctx.restore();
}
function hitF(p, touch) { const c = corners(), r = (touch ? 26 : 14) / V.s; for (const k of ['rot', 'tl', 'tr', 'br', 'bl', 't', 'b', 'l', 'r']) if (Math.hypot(p.x - c[k][0], p.y - c[k][1]) <= r) return k; return 'body'; }

function showBar(btns) { const b = $('txbar'); b.innerHTML = ''; btns.forEach(([t, fn, cl]) => { const e = document.createElement('button'); e.textContent = t; if (cl) e.className = cl; e.onclick = fn; b.appendChild(e); }); b.style.display = 'flex'; b.style.left = '50%'; b.style.bottom = '14px'; b.style.transform = 'translateX(-50%)'; }
function hideBar() { $('txbar').style.display = 'none'; }

/* ---------- الأدوات ---------- */
const TOOLS = [['move', '✥', 'تحويل'], ['brush', '🖌', 'فرشاة'], ['eraser', '🧽', 'ممحاة'], ['sel_rect', '⬚', 'مستطيل'], ['sel_ell', '◯', 'بيضاوي'], ['lasso', '➰', 'لاسو'], ['wand', '🪄', 'عصا'], ['merase', '✨', 'سحرية'], ['remove', '🩹', 'إزالة'], ['clone', '⧉', 'استنساخ'], ['fill', '🪣', 'تعبئة'], ['grad', '🌗', 'تدرج'], ['pick', '💧', 'ماصة'], ['text', 'T', 'نص'], ['crop', '⛶', 'قص'], ['hand', '✋', 'تحريك']];
const HINT = {
  move: 'اسحب الطبقة/المحدد. المقابض: تكبير وتصغير، والدايرة فوق للتدوير. بعدين ✔ تطبيق.', brush: 'ارسم. للتكبير/الحركة استخدم صباعين.', eraser: 'امسح بنعومة. الحجم والحدّة من الشريط.', sel_rect: 'اسحب لتحديد مستطيل.', sel_ell: 'اسحب لتحديد شكل بيضاوي.', lasso: 'ارسم حوالين الحاجة اللي عاوزها.',
  wand: 'اضغط على لون عشان يحدد المناطق المشابهة.', merase: 'اضغط على لون/خلفية عشان تتمسح بالكامل ويفضل الباقي سليم.', remove: 'لوّن فوق اللي عاوز تشيله وسيب إيدك، هيتملا لوحده.', clone: 'اضغط «تعيين المصدر» وبعدين اضغط على المكان المنسوخ منه، وبعدين ارسم. (Alt+ضغطة على الكمبيوتر)',
  fill: 'اضغط على منطقة عشان تتلون.', grad: 'اسحب من نقطة لنقطة.', pick: 'اضغط على أي لون في الصورة عشان تاخده.', text: 'اضغط في المكان واكتب النص.', crop: 'اسحب مستطيل القص وبعدين ✔ قص.', hand: 'اسحب لتحريك الصورة.'
};
function setTool(t) {
  if (t !== 'move') commitFloat(); if (tool === 'crop' && t !== 'crop') { crop = null; hideBar(); }
  if (tool === 'remove' && t !== 'remove' && rm) { clearTimeout(rmTimer); rm = null; }
  tool = t; if (t === 'move' && D) liftFloat(); if (t === 'crop' && D) { crop = null; } buildTools(); buildOpt(); $('hint').textContent = HINT[t] || ''; cv.style.cursor = t === 'hand' ? 'grab' : t === 'move' ? 'move' : 'crosshair'; inv();
}
function buildTools() { const b = $('tools'); b.innerHTML = ''; TOOLS.forEach(([k, i, n]) => { const e = document.createElement('button'); e.className = k === tool ? 'on' : ''; e.innerHTML = `${i}<small>${n}</small>`; e.title = n; e.onclick = () => setTool(k); b.appendChild(e); }); }
function opt() { return $('opt'); }
function oSlider(label, key, min, max, step = 1, map) {
  const l = document.createElement('label'); const v = document.createElement('span'); v.className = 'v'; const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step;
  if (key === 'size') { r.min = 0; r.max = 100; r.value = Math.round(Math.sqrt((O.size - 1) / 499) * 100); v.textContent = O.size; r.oninput = () => { O.size = Math.round(1 + Math.pow(r.value / 100, 2) * 499); v.textContent = O.size; inv(); }; }
  else { r.value = O[key]; v.textContent = O[key] + (map || ''); r.oninput = () => { O[key] = +r.value; v.textContent = r.value + (map || ''); }; }
  l.append(label + ' ', r, v); opt().appendChild(l);
}
function oCheck(label, key) { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = O[key]; c.onchange = () => O[key] = c.checked; l.append(c, ' ' + label); opt().appendChild(l); }
function oSel(label, key, arr) { const l = document.createElement('label'), s = document.createElement('select'); arr.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); }); s.value = O[key]; s.onchange = () => O[key] = s.value; l.append(label + ' ', s); opt().appendChild(l); }
function oBtn(label, fn, cl) { const b = document.createElement('button'); b.textContent = label; if (cl) b.className = cl; b.onclick = fn; opt().appendChild(b); }
function buildOpt() {
  opt().innerHTML = ''; const t = tool;
  if (['brush', 'eraser', 'clone', 'remove'].includes(t)) { oSlider('الحجم', 'size', 1, 500); if (t !== 'remove') { oSlider('الحدّة', 'hard', 0, 100, 1, '%'); oSlider('الكثافة', 'op', 2, 100, 1, '%'); oSlider('تنعيم', 'smooth', 0, 95, 1, '%'); } }
  if (t === 'clone') oBtn('📍 تعيين المصدر', () => { O.cloneSet = true; toast('اضغط على المكان اللي هتنسخ منه'); }, 'pri');
  if (t === 'remove') { oBtn('🩹 إزالة الآن', () => { if (rm) { clearTimeout(rmTimer); const m = rm; rm = null; runRemove(m); } }, 'pri'); }
  if (['sel_rect', 'sel_ell', 'lasso', 'wand'].includes(t)) { oSel('الوضع', 'selMode', [['new', 'جديد'], ['add', 'إضافة'], ['sub', 'طرح'], ['int', 'تقاطع']]); oSlider('تنعيم الحافة', 'feather', 0, 40, 1, 'px'); }
  if (['wand', 'fill', 'merase'].includes(t)) { oSlider('التسامح', 'tol', 0, 100, 1, '%'); oCheck('متجاورة فقط', 'contig'); }
  if (t === 'wand') oCheck('كل الطبقات', 'all');
  if (t === 'grad') oSel('النوع', 'grad', [['fgbg', 'أمامي → خلفي'], ['fgt', 'أمامي → شفاف']]);
  if (t === 'move') { oBtn('✔ تطبيق', () => commitFloat(), 'pri'); oBtn('✖ إلغاء', () => cancelFloat()); oBtn('↔ قلب أفقي', () => { if (F) { F.sx *= -1; F.dirty = true; inv(); } }); oBtn('↕ قلب رأسي', () => { if (F) { F.sy *= -1; F.dirty = true; inv(); } }); }
  if (t === 'crop') { oBtn('✔ قص', () => doCrop(), 'pri'); oBtn('✖ إلغاء', () => { crop = null; hideBar(); inv(); }); }
  if (['sel_rect', 'sel_ell', 'lasso', 'wand'].includes(t)) {
    oBtn('تحديد الكل', selAll); oBtn('إلغاء التحديد', deselect); oBtn('عكس', selInvert); oBtn('🗑 حذف المحتوى', selClear, 'dg'); oBtn('✨ إزالة المحدد بذكاء', () => { if (!sel) return toast('حدد المنطقة الأول'); const m = clone(sel.cv); deselect(); runRemove(m); }, 'pri'); oBtn('⧉ لطبقة جديدة', () => selToLayer(false)); oBtn('✂ قص لطبقة', () => selToLayer(true)); oBtn('🎨 تعبئة', selFill);
  }
}

/* ---------- المؤشرات ---------- */
const ptrs = new Map(); let st = null, gest = null, panning = null, space = false;
function pos(e) { const r = cv.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; }
function cancelCurrent() {
  if (!st) return; if (st.snap && st.L) putL(st.L, st.snap); if (st.kind === 'sel') { rub = null; lasso = null; } if (st.kind === 'grad') gradL = null; st = null; inv();
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); const { sx, sy } = pos(e); ptrs.set(e.pointerId, { sx, sy }); e.preventDefault();
  if (e.pointerType === 'mouse') mouse = { x: sx, y: sy, vis: true };
  if (!D) return;
  if (ptrs.size === 2) { cancelCurrent(); const [a, b] = [...ptrs.values()]; gest = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2, V: { ...V } }; return; }
  if (ptrs.size > 2) return;
  if (e.button === 1 || e.button === 2 || space || tool === 'hand') { panning = { sx, sy, vx: V.x, vy: V.y }; cv.style.cursor = 'grabbing'; return; }
  const p = toDoc(sx, sy); p.pr = e.pressure || 0.5; p.pen = e.pointerType === 'pen'; p.alt = e.altKey; p.touch = e.pointerType === 'touch'; down(p, e);
});
cv.addEventListener('pointermove', e => {
  const { sx, sy } = pos(e); if (e.pointerType === 'mouse') { mouse = { x: sx, y: sy, vis: true }; if (!ptrs.size) inv(); }
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { sx, sy });
  if (gest && ptrs.size >= 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.sx - b.sx, a.sy - b.sy), mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2; const ns = clamp(gest.V.s * d / Math.max(1, gest.d), 0.02, 64), k = ns / gest.V.s; V.s = ns; V.x = mx - (gest.mx - gest.V.x) * k; V.y = my - (gest.my - gest.V.y) * k; inv(); return; }
  if (panning) { V.x = panning.vx + sx - panning.sx; V.y = panning.vy + sy - panning.sy; inv(); return; }
  if (!st) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of (evs.length ? evs : [e])) { const q = pos(ev), p = toDoc(q.sx, q.sy); p.pr = ev.pressure || 0.5; p.pen = e.pointerType === 'pen'; move(p, e); }
});
const endP = e => {
  const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (e.pointerType === 'mouse' && e.type === 'pointerleave') { mouse = null; inv(); }
  if (gest) { if (ptrs.size < 2) gest = null; return; } if (panning) { panning = null; cv.style.cursor = tool === 'hand' ? 'grab' : 'crosshair'; return; }
  if (!had || !st) return; const { sx, sy } = pos(e), p = toDoc(sx, sy); p.pr = e.pressure || 0.5; up(p, e);
};
cv.addEventListener('pointerup', endP); cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); if (st) cancelCurrent(); gest = null; panning = null; }); cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size) { mouse = null; inv(); } });
cv.addEventListener('wheel', e => { e.preventDefault(); if (!D) return; const { sx, sy } = pos(e); setZoom(V.s * Math.exp(-e.deltaY * 0.0015), sx, sy); }, { passive: false });

function down(p, e) {
  const L = act();
  switch (tool) {
    case 'brush': case 'eraser': case 'clone': {
      if (!L.vis) return toast('الطبقة مخفية');
      if (tool === 'clone') { if (O.cloneSet || p.alt) { O.cloneSet = false; O.srcPt = { x: p.x, y: p.y }; toast('اتحدد المصدر — ارسم دلوقتي'); inv(); return; } if (!O.srcPt) return toast('اضغط «تعيين المصدر» الأول'); cloneOff = { x: O.srcPt.x - p.x, y: O.srcPt.y - p.y }; }
      st = { kind: 'stroke', L, snap: snapL(L), lx: p.x, ly: p.y, rem: 0, sx: p.x, sy: p.y }; const mode = tool === 'brush' ? 'paint' : tool === 'eraser' ? 'erase' : 'clone'; st.mode = mode; batch([{ x: p.x, y: p.y, d: Math.max(1, O.size * (p.pen ? 0.25 + 0.75 * p.pr : 1)) }], mode); st.rem = Math.max(1, O.size * 0.12); inv(); break;
    }
    case 'remove': rmEnsure(); clearTimeout(rmTimer); st = { kind: 'rm', lx: p.x, ly: p.y, rem: 0, sx: p.x, sy: p.y }; batch([{ x: p.x, y: p.y, d: O.size }], 'rm'); st.rem = Math.max(1, O.size * 0.12); inv(); break;
    case 'sel_rect': case 'sel_ell': st = { kind: 'sel', x0: p.x, y0: p.y }; rub = { t: tool === 'sel_ell' ? 'e' : 'r', x0: p.x, y0: p.y, x1: p.x, y1: p.y }; break;
    case 'lasso': st = { kind: 'sel' }; lasso = [[p.x, p.y]]; break;
    case 'wand': { if (p.x < 0 || p.y < 0 || p.x >= D.w || p.y >= D.h) return; const src = O.all ? flatten(false) : L.cv, id = imgData(src); const m = flood(id.data, D.w, D.h, p.x | 0, p.y | 0, O.tol, O.contig); combine(maskToCanvas(m, D.w, D.h), O.selMode); break; }
    case 'merase': { if (!L.vis || p.x < 0 || p.y < 0 || p.x >= D.w || p.y >= D.h) return; const id = imgData(L.cv); const m = flood(id.data, D.w, D.h, p.x | 0, p.y | 0, O.tol, O.contig); const snap = snapL(L); let mc = featherC(maskToCanvas(m, D.w, D.h), 0.8); if (sel) { const g = mc.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(sel.cv, 0, 0); } L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-out'; L.ctx.drawImage(mc, 0, 0); L.ctx.restore(); push(pixEntry(L, snap)); layersUI(); inv(); break; }
    case 'fill': { if (p.x < 0 || p.y < 0 || p.x >= D.w || p.y >= D.h) return; const id = imgData(L.cv); let m = flood(id.data, D.w, D.h, p.x | 0, p.y | 0, O.tol, O.contig); m = dilate(m, D.w, D.h, 1); const t = maskToCanvas(m, D.w, D.h), g = t.getContext('2d'); g.globalCompositeOperation = 'source-in'; g.fillStyle = fg; g.fillRect(0, 0, D.w, D.h); if (sel) inSel(t, 0, 0, D.w, D.h); const snap = snapL(L); L.ctx.drawImage(t, 0, 0); push(pixEntry(L, snap)); layersUI(); inv(); break; }
    case 'grad': st = { kind: 'grad' }; gradL = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; break;
    case 'pick': pickAt(p); st = { kind: 'pick' }; break;
    case 'text': { st = null; const at = { x: p.x, y: p.y }; textDlg(at); break; }
    case 'crop': st = { kind: 'crop', x0: p.x, y0: p.y, mv: crop && inCrop(p) ? { ...crop, sx: p.x, sy: p.y } : null }; if (!st.mv) crop = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; break;
    case 'move': { if (!F) { liftFloat(); if (!F) return; } const h = hitF(p, p.touch); const c = corners(); st = { kind: 'xf', h, p0: p, F0: { ...F }, a0: Math.atan2(p.y - F.cy, p.x - F.cx) }; break; }
  }
}
const inCrop = p => crop && p.x >= Math.min(crop.x0, crop.x1) && p.x <= Math.max(crop.x0, crop.x1) && p.y >= Math.min(crop.y0, crop.y1) && p.y <= Math.max(crop.y0, crop.y1);
function move(p, e) {
  switch (st.kind) {
    case 'stroke': { const k = O.smooth / 100 * 0.85; st.sx += (p.x - st.sx) * (1 - k); st.sy += (p.y - st.sy) * (1 - k); strokeSeg(st, { x: st.sx, y: st.sy, pr: p.pr, pen: p.pen }, st.mode); inv(); break; }
    case 'rm': { const k = O.smooth / 100 * 0.6; st.sx += (p.x - st.sx) * (1 - k); st.sy += (p.y - st.sy) * (1 - k); strokeSeg(st, { x: st.sx, y: st.sy }, 'rm'); inv(); break; }
    case 'sel': if (rub) { rub.x1 = p.x; rub.y1 = p.y; } else if (lasso) lasso.push([p.x, p.y]); inv(); break;
    case 'grad': gradL.x1 = p.x; gradL.y1 = p.y; inv(); break;
    case 'pick': pickAt(p); break;
    case 'crop': if (st.mv) { const dx = p.x - st.mv.sx, dy = p.y - st.mv.sy; crop = { x0: st.mv.x0 + dx, y0: st.mv.y0 + dy, x1: st.mv.x1 + dx, y1: st.mv.y1 + dy }; } else { crop.x1 = p.x; crop.y1 = p.y; } inv(); break;
    case 'xf': {
      const f = st.F0, h = st.h; F.dirty = true;
      if (h === 'body') { F.cx = f.cx + p.x - st.p0.x; F.cy = f.cy + p.y - st.p0.y; }
      else if (h === 'rot') { F.rot = f.rot + Math.atan2(p.y - f.cy, p.x - f.cx) - st.a0; }
      else { const c = Math.cos(-f.rot), s = Math.sin(-f.rot), lx = (p.x - f.cx) * c - (p.y - f.cy) * s, ly = (p.x - f.cx) * s + (p.y - f.cy) * c, hw = f.c.width / 2, hh = f.c.height / 2; const kx = Math.max(0.02, Math.abs(lx) / hw), ky = Math.max(0.02, Math.abs(ly) / hh), sgx = Math.sign(f.sx) || 1, sgy = Math.sign(f.sy) || 1;
        if (['tl', 'tr', 'br', 'bl'].includes(h)) { const k = Math.hypot(lx / hw, ly / hh) / Math.SQRT2; F.sx = sgx * Math.max(0.02, k); F.sy = sgy * Math.max(0.02, k); } else if (h === 'l' || h === 'r') F.sx = sgx * kx; else F.sy = sgy * ky; }
      inv(); break;
    }
  }
}
function up(p, e) {
  const s = st; st = null;
  switch (s.kind) {
    case 'stroke': { const f = { x: p.x, y: p.y, pr: p.pr, pen: p.pen }; s.sx = p.x; s.sy = p.y; strokeSeg(s, f, s.mode); push(pixEntry(s.L, s.snap)); layersUI(); inv(); break; }
    case 'rm': clearTimeout(rmTimer); rmTimer = setTimeout(() => { if (rm) { const m = rm; rm = null; runRemove(m); } }, 450); break;
    case 'sel': {
      let nc = null;
      if (rub) { const x = Math.min(rub.x0, rub.x1), y = Math.min(rub.y0, rub.y1), w = Math.abs(rub.x1 - rub.x0), h = Math.abs(rub.y1 - rub.y0); if (w > 1 && h > 1) nc = selShape(g => rub.t === 'e' ? g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7) : g.rect(x, y, w, h)); else if (O.selMode === 'new') deselect(); rub = null; }
      else if (lasso) { if (lasso.length > 2) { const pts = lasso; nc = selShape(g => { pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); }); } lasso = null; }
      if (nc) combine(nc, O.selMode); inv(); break;
    }
    case 'grad': {
      const g = gradL; gradL = null; if (!g || Math.hypot(g.x1 - g.x0, g.y1 - g.y0) < 2) { inv(); break; } const L = act(), t = mk(D.w, D.h), tg = t.getContext('2d'); const gr = tg.createLinearGradient(g.x0, g.y0, g.x1, g.y1); gr.addColorStop(0, fg); gr.addColorStop(1, O.grad === 'fgbg' ? bgc : hexA(fg, 0)); tg.fillStyle = gr; tg.fillRect(0, 0, D.w, D.h); if (sel) inSel(t, 0, 0, D.w, D.h); const snap = snapL(L); L.ctx.drawImage(t, 0, 0); push(pixEntry(L, snap)); layersUI(); inv(); break;
    }
    case 'crop': if (crop && Math.abs(crop.x1 - crop.x0) > 3 && Math.abs(crop.y1 - crop.y0) > 3) showBar([['✔ قص', doCrop, 'pri'], ['✖ إلغاء', () => { crop = null; hideBar(); inv(); }]]); inv(); break;
    case 'xf': inv(); break;
  }
}
function pickAt(p) { if (p.x < 0 || p.y < 0 || p.x >= D.w || p.y >= D.h) return; const f = flatten(false), d = f.getContext('2d').getImageData(p.x | 0, p.y | 0, 1, 1).data; if (d[3] === 0) return; fg = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); $('fg').value = fg; }
function doCrop() {
  if (!crop) return; const x = Math.round(clamp(Math.min(crop.x0, crop.x1), 0, D.w)), y = Math.round(clamp(Math.min(crop.y0, crop.y1), 0, D.h)), w = Math.round(clamp(Math.max(crop.x0, crop.x1), 0, D.w)) - x, h = Math.round(clamp(Math.max(crop.y0, crop.y1), 0, D.h)) - y; if (w < 2 || h < 2) return;
  crop = null; hideBar(); cropTo(x, y, w, h);
}
function cropTo(x, y, w, h) { commitFloat(); docOp(() => { for (const L of D.layers) { const t = clone(L.cv); L.cv.width = w; L.cv.height = h; L.ctx.drawImage(t, -x, -y); } D.w = w; D.h = h; sel = null; }); }

/* ---------- النص ---------- */
function textDlg(at) {
  dialog('نص جديد', `<textarea id="tx" rows="3" style="width:100%;background:#1b1c1f;color:#fff;border:1px solid #44464c;border-radius:6px;padding:6px" placeholder="اكتب هنا"></textarea>
 <div class="row"><span>الحجم</span><input type="number" id="tsz" value="${Math.max(24, Math.round(D.h / 12))}" style="width:90px"></div>
 <div class="row"><span>اللون</span><input type="color" id="tcl" value="${fg}"></div>
 <div class="row"><label><input type="checkbox" id="tb" checked> عريض</label><select id="tf"><option value="Tahoma, sans-serif">Tahoma</option><option value="'Segoe UI', sans-serif">Segoe UI</option><option value="Arial, sans-serif">Arial</option><option value="'Times New Roman', serif">Times</option><option value="'Courier New', monospace">Courier</option></select></div>`,
    { ok: 'إضافة', onInit() { setTimeout(() => $('tx').focus(), 50); }, onOk() { const t = $('tx').value; if (!t.trim()) return false; const sz = +$('tsz').value || 48, col = $('tcl').value, font = `${$('tb').checked ? 'bold ' : ''}${sz}px ${$('tf').value}`; const lines = t.split('\n'), m = mk(8, 8).getContext('2d'); m.font = font; const w = Math.ceil(Math.max(...lines.map(l => m.measureText(l).width))) + 12, lh = Math.round(sz * 1.3), h = lh * lines.length + 8; const c = mk(w, h), g = c.getContext('2d'); g.font = font; g.fillStyle = col; g.textBaseline = 'top'; g.textAlign = 'center'; lines.forEach((l, i) => g.fillText(l, w / 2, 4 + i * lh)); commitFloat(); newFloat(c, at.x, at.y); tool = 'move'; buildTools(); buildOpt(); $('hint').textContent = HINT.move; } });
}

/* ---------- الحوارات ---------- */
let dcancel = null;
function dialog(title, html, o = {}) {
  $('dT').textContent = title; $('dB').innerHTML = html; $('dlg').style.display = 'flex'; $('dOk').textContent = o.ok || 'تمام'; $('dNo').textContent = o.no || 'إلغاء'; $('dNo').style.display = o.hideNo ? 'none' : '';
  const close = () => { $('dlg').style.display = 'none'; };
  $('dOk').onclick = async () => { const r = await o.onOk?.(); if (r !== false) close(); }; $('dNo').onclick = () => { o.onCancel?.(); close(); }; o.onInit?.($('dB'));
}
function blendSel(base, out, m) { const r = mk(base.width, base.height), g = r.getContext('2d'); g.drawImage(base, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(m, 0, 0, base.width, base.height); const t = mk(base.width, base.height), tg = t.getContext('2d'); tg.drawImage(out, 0, 0); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(m, 0, 0, base.width, base.height); g.globalCompositeOperation = 'source-over'; g.drawImage(t, 0, 0); return r; }
function applyOut(L, out) { const snap = snapL(L), res = sel ? blendSel(L.cv, out, sel.cv) : out; putL(L, res); push(pixEntry(L, snap)); layersUI(); inv(); }
function sharpen(c, amt) { const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }), id = g.getImageData(0, 0, w, h), s = id.data, o = new Uint8ClampedArray(s); for (let y = 1; y < h - 1; y++)for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4; for (let k = 0; k < 3; k++) { const v = s[i + k] * (1 + 4 * amt) - amt * (s[i + k - 4] + s[i + k + 4] + s[i + k - w * 4] + s[i + k + w * 4]); o[i + k] = v; } } id.data.set(o); g.putImageData(id, 0, 0); }
function adjOut(src, v, f) {
  const out = mk(src.width, src.height), g = out.getContext('2d'), fl = []; fl.push(`brightness(${1 + v.br / 100})`, `contrast(${1 + v.ct / 100})`, `saturate(${1 + v.sa / 100})`); if (v.hu) fl.push(`hue-rotate(${v.hu}deg)`); if (v.bl) fl.push(`blur(${(v.bl * f).toFixed(2)}px)`); if (v.inv) fl.push('invert(1)'); if (v.gray) fl.push('grayscale(1)'); if (v.sep) fl.push('sepia(1)');
  g.filter = fl.join(' '); g.drawImage(src, 0, 0); g.filter = 'none'; if (v.sh > 0) sharpen(out, v.sh / 100 * 1.2); return out;
}
function bgOut(src, v, f) {
  const w = src.width, h = src.height, id = imgData(src), d = id.data; let m = new Uint8Array(w * h);
  const seeds = []; const st = Math.max(1, Math.round(Math.max(w, h) / 40)); for (let x = 0; x < w; x += st) { seeds.push([x, 0], [x, h - 1]); } for (let y = 0; y < h; y += st) { seeds.push([0, y], [w - 1, y]); } seeds.push([w - 1, 0], [0, h - 1], [w - 1, h - 1]);
  const th = v.tol * 2.55; const sd = new Uint8Array(w * h); const lum = [];
  // نختار لون الخلفية من الأركان (الأغلب تكرارًا) ونمدّد منه
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]; for (const [cx, cy] of corners) { const mm = flood(d, w, h, cx, cy, v.tol, !v.all); for (let i = 0; i < mm.length; i++) if (mm[i]) m[i] = 1; }
  const mc = maskToCanvas(m, w, h), fm = featherC(mc, Math.max(0.6, 0.9 * f)); const out = mk(w, h), g = out.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'destination-out'; g.drawImage(fm, 0, 0); return out;
}
function fxDialog(title, controls, makeOut) {
  if (!need()) return; commitFloat(); const L = act(), f = Math.min(1, 1000 / Math.max(D.w, D.h)), pw = Math.max(1, Math.round(D.w * f)), ph = Math.max(1, Math.round(D.h * f));
  const base = mk(pw, ph); base.getContext('2d').drawImage(L.cv, 0, 0, pw, ph); const sp = sel ? (() => { const c = mk(pw, ph); c.getContext('2d').drawImage(sel.cv, 0, 0, pw, ph); return c; })() : null;
  const html = controls.map(c => c.type === 'check' ? `<div class="row"><label><input type="checkbox" data-k="${c.k}" ${c.val ? 'checked' : ''}> ${c.label}</label></div>` : `<div class="row"><span style="min-width:90px">${c.label}</span><input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" value="${c.val}"><span class="v" style="min-width:34px;direction:ltr">${c.val}</span></div>`).join('');
  const vals = () => { const v = {}; $('dB').querySelectorAll('[data-k]').forEach(e => v[e.dataset.k] = e.type === 'checkbox' ? e.checked : +e.value); return v; };
  const upd = () => { const v = vals(); let o = makeOut(base, v, f); if (sp) o = blendSel(base, o, sp); prev = { L, c: o }; inv(); };
  dialog(title, html, { ok: 'تطبيق', onInit(b) { b.querySelectorAll('[data-k]').forEach(e => e.oninput = () => { const s = e.nextElementSibling; if (e.type === 'range' && s) s.textContent = e.value; upd(); }); upd(); }, onOk() { const v = vals(); prev = null; busy(true, 'بطبّق…'); setTimeout(() => { applyOut(L, makeOut(L.cv, v, 1)); busy(false); }, 40); }, onCancel() { prev = null; inv(); } });
}
const ADJ = [{ k: 'br', label: 'السطوع', min: -100, max: 100, val: 0 }, { k: 'ct', label: 'التباين', min: -100, max: 100, val: 0 }, { k: 'sa', label: 'التشبّع', min: -100, max: 100, val: 0 }, { k: 'hu', label: 'درجة اللون', min: -180, max: 180, val: 0 }, { k: 'bl', label: 'تغبيش', min: 0, max: 30, val: 0 }, { k: 'sh', label: 'حدّة', min: 0, max: 100, val: 0 }, { k: 'gray', label: 'أبيض وأسود', type: 'check' }, { k: 'sep', label: 'سيبيا', type: 'check' }, { k: 'inv', label: 'عكس الألوان', type: 'check' }];
$('bAdj').onclick = () => fxDialog('ضبط وفلاتر', ADJ, adjOut);
function autoLevels() {
  if (!need()) return; commitFloat(); const L = act(), id = imgData(L.cv), d = id.data, n = D.w * D.h, hs = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  for (let i = 0; i < n; i++) if (d[i * 4 + 3] > 0) for (let k = 0; k < 3; k++) hs[k][d[i * 4 + k]]++;
  const lut = hs.map(h => { let tot = 0; h.forEach(v => tot += v); let lo = 0, hi = 255, a = 0; const c = tot * 0.005; while (lo < 254 && (a += h[lo]) < c) lo++; a = 0; while (hi > 1 && (a += h[hi]) < c) hi--; const l = new Uint8Array(256); for (let i = 0; i < 256; i++) l[i] = clamp(Math.round((i - lo) * 255 / Math.max(1, hi - lo)), 0, 255); return l; });
  for (let i = 0; i < n; i++) { d[i * 4] = lut[0][d[i * 4]]; d[i * 4 + 1] = lut[1][d[i * 4 + 1]]; d[i * 4 + 2] = lut[2][d[i * 4 + 2]]; }
  const o = mk(D.w, D.h); o.getContext('2d').putImageData(id, 0, 0); applyOut(L, o); toast('تم ضبط الألوان تلقائيًا');
}
$('bImg').onclick = () => dialog('الصورة', `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
 <button data-a="addimg">🖼 إضافة صورة كطبقة</button><button data-a="auto">🪄 ألوان تلقائي</button>
 <button data-a="bg">🧼 إزالة الخلفية</button><button data-a="cropsel">⛶ قص حسب التحديد</button>
 <button data-a="resize">↔ تغيير الحجم</button><button data-a="canvas">▭ حجم اللوحة</button>
 <button data-a="rl">⟲ تدوير يسار</button><button data-a="rr">⟳ تدوير يمين</button>
 <button data-a="fh">⇋ قلب أفقي</button><button data-a="fv">⇅ قلب رأسي</button>
 <button data-a="flat">⬇ دمج كل الطبقات</button><button data-a="info">ℹ معلومات</button></div>`, { hideNo: true, ok: 'إغلاق', onInit(b) { b.querySelectorAll('[data-a]').forEach(e => e.onclick = () => { $('dlg').style.display = 'none'; imgAct(e.dataset.a); }); } });
function imgAct(a) {
  if (a === 'addimg') { $('file').dataset.layer = '1'; $('file').click(); return; } if (!need()) return; commitFloat();
  if (a === 'auto') return autoLevels();
  if (a === 'bg') return fxDialog('إزالة الخلفية', [{ k: 'tol', label: 'التسامح', min: 3, max: 80, val: 22 }, { k: 'all', label: 'اشمل المناطق المقفولة (زي جوه الأيدي)', type: 'check', val: false }], bgOut);
  if (a === 'cropsel') { if (!sel) return toast('حدد منطقة الأول'); const bb = bboxOf(sel.cv); if (bb) cropTo(bb[0], bb[1], bb[2], bb[3]); return; }
  if (a === 'resize') return dialog('تغيير حجم الصورة', `<div class="row"><span>العرض</span><input type="number" id="rw" value="${D.w}"></div><div class="row"><span>الارتفاع</span><input type="number" id="rh" value="${D.h}"></div><div class="row"><label><input type="checkbox" id="rk" checked> ثبّت النسبة</label></div>`, { ok: 'تطبيق', onInit() { const r = D.w / D.h; $('rw').oninput = () => { if ($('rk').checked) $('rh').value = Math.round($('rw').value / r); }; $('rh').oninput = () => { if ($('rk').checked) $('rw').value = Math.round($('rh').value * r); }; }, onOk() { const w = clamp(+$('rw').value | 0, 1, 8000), h = clamp(+$('rh').value | 0, 1, 8000); docOp(() => { for (const L of D.layers) { const t = clone(L.cv); L.cv.width = w; L.cv.height = h; L.ctx.imageSmoothingQuality = 'high'; L.ctx.drawImage(t, 0, 0, w, h); } D.w = w; D.h = h; sel = null; }); } });
  if (a === 'canvas') return dialog('حجم اللوحة (بدون تمديد الصورة)', `<div class="row"><span>العرض</span><input type="number" id="rw" value="${D.w}"></div><div class="row"><span>الارتفاع</span><input type="number" id="rh" value="${D.h}"></div>`, { ok: 'تطبيق', onOk() { const w = clamp(+$('rw').value | 0, 1, 8000), h = clamp(+$('rh').value | 0, 1, 8000), ox = Math.round((w - D.w) / 2), oy = Math.round((h - D.h) / 2); docOp(() => { for (const L of D.layers) { const t = clone(L.cv); L.cv.width = w; L.cv.height = h; L.ctx.drawImage(t, ox, oy); } D.w = w; D.h = h; sel = null; }); } });
  if (a === 'rl' || a === 'rr') return docOp(() => { const ow = D.w, oh = D.h; for (const L of D.layers) { const t = clone(L.cv); L.cv.width = oh; L.cv.height = ow; L.ctx.save(); L.ctx.translate(a === 'rr' ? oh : 0, a === 'rr' ? 0 : ow); L.ctx.rotate(a === 'rr' ? Math.PI / 2 : -Math.PI / 2); L.ctx.drawImage(t, 0, 0); L.ctx.restore(); } D.w = oh; D.h = ow; sel = null; });
  if (a === 'fh' || a === 'fv') return docOp(() => { for (const L of D.layers) { const t = clone(L.cv); L.ctx.save(); L.ctx.setTransform(1, 0, 0, 1, 0, 0); L.ctx.globalCompositeOperation = 'copy'; if (a === 'fh') { L.ctx.translate(D.w, 0); L.ctx.scale(-1, 1); } else { L.ctx.translate(0, D.h); L.ctx.scale(1, -1); } L.ctx.drawImage(t, 0, 0); L.ctx.restore(); } sel = null; });
  if (a === 'flat') { if (D.layers.length < 2) return; docOp(() => { const c = flatten(false), L = D.layers[0]; L.ctx.clearRect(0, 0, D.w, D.h); L.ctx.drawImage(c, 0, 0); L.op = 1; L.bl = 'source-over'; L.vis = true; D.layers = [L]; D.active = 0; }); return; }
  if (a === 'info') toast(`${D.w}×${D.h} بكسل — ${D.layers.length} طبقة`);
}

/* ---------- ملفات ---------- */
$('bOpen').onclick = $('eOpen').onclick = () => { $('file').dataset.layer = ''; $('file').click(); };
$('file').onchange = async e => { const as = $('file').dataset.layer === '1'; for (const f of [...e.target.files]) { if (/\.psx$/i.test(f.name)) await loadProject(new Uint8Array(await f.arrayBuffer())); else await openImage(f, as || (D && e.target.files.length > 1)); } e.target.value = ''; $('file').dataset.layer = ''; };
$('bNew').onclick = $('eNew').onclick = () => dialog('مستند جديد', `<div class="row"><span>العرض</span><input type="number" id="nw" value="1920"></div><div class="row"><span>الارتفاع</span><input type="number" id="nh" value="1080"></div>
 <div class="row"><span>مقاسات</span><select id="np"><option value="1920x1080">1920×1080</option><option value="1080x1080">1080×1080</option><option value="1080x1920">1080×1920</option><option value="2480x3508">A4 (2480×3508)</option><option value="3000x2000">3000×2000</option></select></div>
 <div class="row"><span>الخلفية</span><select id="nb"><option value="#ffffff">أبيض</option><option value="">شفاف</option><option value="#000000">أسود</option></select></div>`,
  { ok: 'إنشاء', onInit() { $('np').onchange = () => { const [w, h] = $('np').value.split('x'); $('nw').value = w; $('nh').value = h; }; }, onOk() { newDoc(clamp(+$('nw').value | 0, 1, 8000), clamp(+$('nh').value | 0, 1, 8000), $('nb').value || null); setTool(tool); } });
$('bUndo').onclick = undo; $('bRedo').onclick = redo; $('bFit').onclick = fit; $('b100').onclick = () => { if (D) setZoom(1, stage.clientWidth / 2, stage.clientHeight / 2); };
$('layerBtn').onclick = () => $('side').classList.add('open'); $('sideClose').onclick = () => $('side').classList.remove('open');
$('fg').oninput = e => fg = e.target.value; $('bg').oninput = e => bgc = e.target.value;
$('cSwap').onclick = () => { [fg, bgc] = [bgc, fg]; $('fg').value = fg; $('bg').value = bgc; };
$('bSave').onclick = () => {
  if (!need()) return; commitFloat(); dialog('حفظ / تصدير', `<div class="row"><span>الاسم</span><input type="text" id="en" value="صورة_${new Date().toISOString().slice(0, 10)}"></div>
 <div class="row"><span>الصيغة</span><select id="ef"><option value="png">PNG (بشفافية)</option><option value="jpg">JPG</option><option value="webp">WebP</option><option value="psx">مشروع بالطبقات (للتعديل لاحقًا)</option></select></div>
 <div class="row"><span>الجودة</span><input type="range" id="eq" min="40" max="100" value="92"><span id="eqv">92</span></div><div style="color:var(--mu);font-size:12px">بيتحفظ في «المحفوظات» ويتبعت/يتنزّل.</div>`,
    { ok: 'حفظ', onInit() { $('eq').oninput = () => $('eqv').textContent = $('eq').value; }, async onOk() { const fm = $('ef').value, q = $('eq').value / 100, nm = ($('en').value.trim() || 'صورة').replace(/[\\/:*?"<>|]/g, '_'); busy(true, 'بحفظ…'); await tick(); try { await exportDoc(fm, q, nm); } catch (e) { toast('فشل الحفظ: ' + e); } busy(false); } });
};
async function exportDoc(fm, q, name) {
  let u8, fn = name + '.' + fm;
  if (fm === 'psx') { const o = { v: 1, w: D.w, h: D.h, layers: D.layers.map(L => ({ n: L.name, v: L.vis, o: L.op, b: L.bl, d: L.cv.toDataURL('image/png') })) }; u8 = new TextEncoder().encode(JSON.stringify(o)); }
  else { const c = flatten(fm === 'jpg'), mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[fm]; const blob = await new Promise(r => c.toBlob(r, mime, q)); u8 = new Uint8Array(await blob.arrayBuffer()); }
  const saved = await libSave(fn, u8); await libShare(saved); toast('اتحفظ ✔ ' + saved, 3500);
}
async function loadProject(u8) {
  const o = JSON.parse(new TextDecoder().decode(u8)); busy(true, 'بفتح المشروع…'); await tick(); D = { w: o.w, h: o.h, layers: [], active: 0 }; hist.length = 0; redoS.length = 0; sel = null; F = null;
  for (const l of o.layers) { const L = newLayer(l.n, o.w, o.h); L.vis = l.v; L.op = l.o; L.bl = l.b; const im = new Image(); await new Promise(r => { im.onload = r; im.src = l.d; }); L.ctx.drawImage(im, 0, 0); D.layers.push(L); }
  D.active = D.layers.length - 1; $('empty').style.display = 'none'; updUndo(); layersUI(); fit(); busy(false);
}
$('bLib').onclick = async () => {
  const l = await libList(), box = $('libL'); box.innerHTML = l.length ? '' : '<div style="padding:12px;color:var(--mu)">لسه مفيش حاجة محفوظة</div>';
  l.forEach(f => { const r = document.createElement('div'); r.className = 'it'; r.innerHTML = `<span>${f.name} <small style="color:var(--mu)">${humanSize(f.size)}</small></span>`; const o = document.createElement('button'), s = document.createElement('button'), d = document.createElement('button'); o.textContent = 'فتح'; s.textContent = 'مشاركة'; d.textContent = '🗑'; d.className = 'dg';
    o.onclick = async () => { $('lib').style.display = 'none'; const u8 = await libRead(f.name); if (!u8) return; if (/\.psx$/i.test(f.name)) await loadProject(u8); else await openImage(new Blob([u8]), false); }; s.onclick = () => libShare(f.name); d.onclick = async () => { if (confirm('تمسح ' + f.name + '؟')) { await libDelete(f.name); $('bLib').onclick(); } }; r.append(o, s, d); box.appendChild(r); });
  $('lib').style.display = 'flex';
}; $('libX').onclick = () => $('lib').style.display = 'none';
stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', async e => { e.preventDefault(); for (const f of [...e.dataTransfer.files]) if (f.type.startsWith('image/')) await openImage(f, !!D); });
window.addEventListener('paste', async e => { for (const it of e.clipboardData?.items || []) if (it.type.startsWith('image/')) { await openImage(it.getAsFile(), !!D); break; } });
window.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && e.key !== 'Escape') return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
  if (e.key === ' ') { space = true; e.preventDefault(); return; }
  if (c && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (c && k === 'y') { e.preventDefault(); redo(); return; }
  if (c && k === 'd') { e.preventDefault(); deselect(); return; } if (c && k === 'a') { e.preventDefault(); selAll(); return; } if (c && e.shiftKey && k === 'i') { e.preventDefault(); selInvert(); return; }
  if (c && k === 'j') { e.preventDefault(); selToLayer(e.shiftKey); return; } if (c && k === 's') { e.preventDefault(); $('bSave').click(); return; } if (c && k === 'o') { e.preventDefault(); $('bOpen').click(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (F) { cancelFloat(); } else selClear(); return; } if (e.key === 'Enter') { commitFloat(); if (crop) doCrop(); return; } if (e.key === 'Escape') { cancelFloat(); crop = null; hideBar(); deselect(); return; }
  if (k === '[') { O.size = Math.max(1, Math.round(O.size * 0.85)); buildOpt(); inv(); return; } if (k === ']') { O.size = Math.min(500, Math.round(O.size / 0.85 + 1)); buildOpt(); inv(); return; }
  if (k === 'x') { $('cSwap').click(); return; } if (c || e.altKey) return;
  const map = { v: 'move', b: 'brush', e: 'eraser', m: 'sel_rect', l: 'lasso', w: 'wand', s: 'clone', g: 'grad', i: 'pick', t: 'text', c: 'crop', h: 'hand', r: 'remove', f: 'fill' }; if (map[k]) { setTool(map[k]); return; }
  if (k === '+' || k === '=') setZoom(V.s * 1.25, stage.clientWidth / 2, stage.clientHeight / 2); if (k === '-') setZoom(V.s / 1.25, stage.clientWidth / 2, stage.clientHeight / 2); if (k === '0') fit();
});
window.addEventListener('keyup', e => { if (e.key === ' ') space = false; });
setInterval(() => { if (sel) inv(); }, 1200);
window.__ps = { get D() { return D; }, get sel() { return sel; }, get F() { return F; }, V, O, setTool, newDoc, undo, redo, selAll, deselect, selClear, selFill, setFg: c => { fg = c; $('fg').value = c; }, runRemove, imgAct, flatten, selInvert, hist, act, toDoc, toast, get tool() { return tool; } };
buildTools(); buildOpt(); $('hint').textContent = HINT.brush; resize();

/* ---------- الأمر الذكي (Claude بمفتاحك) ---------- */
const AIK = 'ps_ai';
const aiCfg = () => { try { return JSON.parse(localStorage.getItem(AIK) || '{}'); } catch (e) { return {}; } };
const aiSave = o => { try { localStorage.setItem(AIK, JSON.stringify(Object.assign(aiCfg(), o))); } catch (e) { } };
const AI_SYS = `You are the editing engine inside a photo editor (a simplified Photoshop). The user writes a command in Arabic (Egyptian) or English, and may attach the current canvas image and/or reference images.
Reply with ONE JSON object only (no markdown fences, no text outside the JSON):
{"say":"short reply in the user's language: what you did, or why you could not","ops":[ ...operations in order... ]}
All x,y,w,h are fractions 0..1 of the canvas width/height unless stated. Colors are CSS hex.
Operations:
{"op":"adjust","br":-100..100,"ct":-100..100,"sa":-100..100,"hu":-180..180,"bl":0..30,"sh":0..100,"gray":bool,"sep":bool,"inv":bool}  applies to the active layer
{"op":"autolevels"}
{"op":"removebg","tol":3..80}  removes a plain background connected to the image corners
{"op":"crop","x":0,"y":0,"w":1,"h":1}
{"op":"resize","w":pixels,"h":pixels}
{"op":"rotate","deg":90|-90|180}
{"op":"flip","dir":"h"|"v"}
{"op":"fill","color":"#hex"}  fills the active layer (or the selection)
{"op":"text","text":"...","x":0.5,"y":0.5,"size":0.08,"color":"#ffffff","bold":true}  x,y = center; size = fraction of canvas height; multi-line with \\n
{"op":"shape","kind":"rect"|"rrect"|"ellipse"|"line","x":0,"y":0,"w":0.5,"h":0.5,"fill":"#hex or null","stroke":"#hex or null","sw":0.005}  a line goes from (x,y) to (x+w,y+h)
{"op":"svg","svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 W H\\">...</svg>","x":0,"y":0,"w":1,"h":1,"name":"layer name"}  adds a vector drawing as a new layer
{"op":"newdoc","w":pixels,"h":pixels,"bg":"#hex or null"}  works only when no document is open
Rules:
- "Make something similar to this reference" = build a faithful SVG recreation: same layout, proportions, colors, gradients, shapes and ALL text exactly as shown (Arabic text: font-family Tahoma, Arial, sans-serif; text-anchor and direction set properly). Use a viewBox with the canvas aspect ratio (or the reference's, with newdoc to match it when no document is open). Say honestly in "say" that it is a vector re-creation, not a photographic copy.
- You cannot generate photographs. For photo-like requests, approximate with stylized vector art and say so.
- SVG must be self-contained: no script, no external images or fonts. Keep it under about 14000 characters.
- Prefer few operations. If the request is impossible or unclear, return "ops":[] and explain in "say". Never invent text that is not in the request or the reference.`;
function aiPrep(c, mx = 1280) { const f = Math.min(1, mx / Math.max(c.width, c.height)), w = Math.max(1, Math.round(c.width * f)), h = Math.max(1, Math.round(c.height * f)), o = mk(w, h), g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h); return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: o.toDataURL('image/jpeg', 0.85).split(',')[1] } }; }
function aiJson(t) { t = String(t || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim(); const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('الرد مش JSON'); return JSON.parse(t.slice(a, b + 1)); }
async function aiAsk(cmd, refs, useCur) {
  const cfg = aiCfg(), content = [];
  if (useCur && D) { content.push({ type: 'text', text: 'الصورة الحالية في المحرر (كل الطبقات مدموجة):' }, aiPrep(flatten(true))); }
  refs.forEach((c, i) => { content.push({ type: 'text', text: `صورة مرجعية ${i + 1}:` }, aiPrep(c)); });
  content.push({ type: 'text', text: JSON.stringify({ canvas: D ? { w: D.w, h: D.h, layers: D.layers.length, hasSelection: !!sel } : null, command: cmd }) });
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 240000);
  let r; try {
    r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: cfg.model || 'claude-sonnet-5-6', max_tokens: 12000, system: AI_SYS, messages: [{ role: 'user', content }] }) });
  } catch (e) { clearTimeout(to); throw new Error(e.name === 'AbortError' ? 'الذكاء اتأخر أوي (أكتر من 4 دقايق)' : 'مفيش اتصال بالنت'); }
  clearTimeout(to); const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 ? 'مفتاح API غلط' : r.status === 429 ? 'وصلت للحد المسموح، جرّب بعد شوية' : (j.error && j.error.message) || ('خطأ ' + r.status));
  const txt = (j.content || []).filter(x => x.type === 'text').map(x => x.text).join('');
  if (j.stop_reason === 'max_tokens') throw new Error('الرد طويل أوي ووقف في النص، جرّب أمر أبسط');
  return aiJson(txt);
}
const aiCol = (c, d) => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d;
const aiNum = (v, a, b, d) => { v = +v; return isFinite(v) ? clamp(v, a, b) : d; };
function aiLayer(name) { const L = newLayer(name); structOp(() => { D.layers.push(L); D.active = D.layers.length - 1; }); return L; }
async function aiOp(o) {
  const op = o.op;
  if (op === 'newdoc') { if (D) return 'تجاهلت «مستند جديد» لأن فيه مستند مفتوح'; newDoc(clamp(+o.w | 0 || 1080, 1, 8000), clamp(+o.h | 0 || 1080, 1, 8000), o.bg ? aiCol(o.bg, '#ffffff') : null); setTool(tool); return null; }
  if (!D) { newDoc(1080, 1080, '#ffffff'); setTool(tool); }
  commitFloat();
  if (op === 'adjust') { const L = act(); applyOut(L, adjOut(L.cv, { br: aiNum(o.br, -100, 100, 0), ct: aiNum(o.ct, -100, 100, 0), sa: aiNum(o.sa, -100, 100, 0), hu: aiNum(o.hu, -180, 180, 0), bl: aiNum(o.bl, 0, 30, 0), sh: aiNum(o.sh, 0, 100, 0), gray: !!o.gray, sep: !!o.sep, inv: !!o.inv }, 1)); return null; }
  if (op === 'autolevels') { autoLevels(); return null; }
  if (op === 'removebg') { const L = act(); applyOut(L, bgOut(L.cv, { tol: aiNum(o.tol, 3, 80, 22), all: !!o.all }, 1)); return null; }
  if (op === 'crop') { const x = Math.round(aiNum(o.x, 0, 1, 0) * D.w), y = Math.round(aiNum(o.y, 0, 1, 0) * D.h), w = Math.round(aiNum(o.w, 0.01, 1, 1) * D.w), h = Math.round(aiNum(o.h, 0.01, 1, 1) * D.h); cropTo(x, y, Math.max(2, Math.min(w, D.w - x)), Math.max(2, Math.min(h, D.h - y))); return null; }
  if (op === 'resize') { const w = clamp(+o.w | 0, 1, 8000), h = clamp(+o.h | 0, 1, 8000); docOp(() => { for (const L of D.layers) { const t = clone(L.cv); L.cv.width = w; L.cv.height = h; L.ctx.drawImage(t, 0, 0, w, h); } D.w = w; D.h = h; sel = null; }); return null; }
  if (op === 'rotate') { const d = +o.deg; if (d === 90) imgAct('rr'); else if (d === -90 || d === 270) imgAct('rl'); else if (Math.abs(d) === 180) { imgAct('rr'); imgAct('rr'); } return null; }
  if (op === 'flip') { imgAct(o.dir === 'v' ? 'fv' : 'fh'); return null; }
  if (op === 'fill') { const L = act(), col = aiCol(o.color, '#ffffff'), c = mk(D.w, D.h), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, D.w, D.h); applyOut(L, c); return null; }
  if (op === 'text') {
    const t = String(o.text || ''); if (!t.trim()) return null; const sz = Math.max(8, Math.round(aiNum(o.size, 0.01, 1, 0.08) * D.h)), L = aiLayer('نص'), g = L.ctx, lines = t.split('\n'), lh = sz * 1.3;
    g.font = `${o.bold === false ? '' : 'bold '}${sz}px Tahoma, Arial, sans-serif`; g.fillStyle = aiCol(o.color, '#000000'); g.textAlign = 'center'; g.textBaseline = 'middle';
    const cx = aiNum(o.x, 0, 1, 0.5) * D.w, cy = aiNum(o.y, 0, 1, 0.5) * D.h; lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lh)); layersUI(); inv(); return null;
  }
  if (op === 'shape') {
    const L = aiLayer('شكل'), g = L.ctx, x = aiNum(o.x, -1, 2, 0) * D.w, y = aiNum(o.y, -1, 2, 0) * D.h, w = aiNum(o.w, -2, 2, 0.5) * D.w, h = aiNum(o.h, -2, 2, 0.5) * D.h; g.lineWidth = Math.max(1, aiNum(o.sw, 0, 0.5, 0.005) * Math.max(D.w, D.h)); g.beginPath();
    if (o.kind === 'ellipse') g.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2); else if (o.kind === 'line') { g.moveTo(x, y); g.lineTo(x + w, y + h); } else if (o.kind === 'rrect' && g.roundRect) g.roundRect(x, y, w, h, Math.min(Math.abs(w), Math.abs(h)) * 0.2); else g.rect(x, y, w, h);
    if (o.fill && o.kind !== 'line') { g.fillStyle = aiCol(o.fill, '#000'); g.fill(); } if (o.stroke || o.kind === 'line') { g.strokeStyle = aiCol(o.stroke || o.fill, '#000'); g.stroke(); } layersUI(); inv(); return null;
  }
  if (op === 'svg') {
    let sv = String(o.svg || ''); if (!/<svg[\s>]/i.test(sv)) return 'رسم SVG ناقص'; sv = sv.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, ''); if (!/xmlns=/.test(sv)) sv = sv.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('الرسم مش مفهوم')); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sv); });
    const L = aiLayer(String(o.name || 'رسم ذكي').slice(0, 30)); L.ctx.drawImage(im, aiNum(o.x, -1, 2, 0) * D.w, aiNum(o.y, -1, 2, 0) * D.h, aiNum(o.w, 0.01, 4, 1) * D.w, aiNum(o.h, 0.01, 4, 1) * D.h); layersUI(); inv(); return null;
  }
  return 'أمر مش معروف: ' + op;
}
async function aiRun(cmd, refs, useCur) {
  busy(true, 'الذكاء بيشتغل… (ممكن ياخد دقيقة)');
  try {
    const r = await aiAsk(cmd, refs, useCur), ops = Array.isArray(r.ops) ? r.ops.slice(0, 40) : [], notes = [];
    for (const o of ops) { try { const n = await aiOp(o); if (n) notes.push(n); } catch (e) { notes.push((o.op || '?') + ': ' + (e.message || e)); } }
    busy(false); fit(); layersUI(); inv(); toast((r.say || (ops.length ? 'تم' : 'مفيش حاجة اتنفذت')) + (notes.length ? ' — ' + notes.join('، ') : ''), 7000);
  } catch (e) { busy(false); toast('الأمر الذكي: ' + (e.message || e), 6000); }
}
$('bAI').onclick = () => {
  const c = aiCfg(), has = !!c.key;
  dialog('✨ أمر ذكي', `${has ? '' : '<div class="row"><span>مفتاح Claude API</span></div><input type="password" id="aik" placeholder="sk-ant-…" style="width:100%;background:#1b1c1f;color:#fff;border:1px solid #44464c;border-radius:6px;padding:6px;direction:ltr"><div style="color:var(--mu);font-size:12px;margin:4px 0 8px">بيتحفظ على جهازك بس، وبيتكتب مرة واحدة.</div>'}
 <textarea id="aic" rows="4" style="width:100%;background:#1b1c1f;color:#fff;border:1px solid #44464c;border-radius:6px;padding:6px" placeholder="اكتب الأمر… مثلًا: اعمل لي واحدة شبه دي بس بالألوان الزرقا / نوّر الصورة وأضف عنوان فوق / شيل الخلفية"></textarea>
 <div class="row"><span>صور مرجعية (اختياري)</span><input type="file" id="aif" accept="image/*" multiple style="max-width:170px"></div>
 <div class="row"><label><input type="checkbox" id="aicur" ${D ? 'checked' : 'disabled'}> ابعت الصورة الحالية</label></div>
 <div class="row"><span>النموذج</span><select id="aim"><option value="claude-sonnet-5-6">متوازن (Sonnet)</option><option value="claude-opus-5-6">الأقوى (Opus)</option><option value="claude-haiku-5-5">الأسرع (Haiku)</option></select></div>
 <div style="color:var(--mu);font-size:12px">الصور والأمر بيتبعتوا لـClaude أونلاين (باقي التطبيق أوفلاين). «شبه كذا» بيطلع رسم متجه مشابه مش نسخة فوتوغرافية. كل خطوة تتلغي بزر ↶.</div>${has ? '<div style="margin-top:6px"><a href="#" id="aiX" style="color:#a78bfa;font-size:12px">تغيير المفتاح</a></div>' : ''}`,
    {
      ok: 'نفّذ', onInit() { if ($('aim')) $('aim').value = c.model || 'claude-sonnet-5-6'; if ($('aiX')) $('aiX').onclick = e => { e.preventDefault(); aiSave({ key: '' }); $('dlg').style.display = 'none'; $('bAI').click(); }; setTimeout(() => $('aic') && $('aic').focus(), 60); },
      async onOk() {
        const cmd = $('aic').value.trim(); if (!cmd) { toast('اكتب الأمر الأول'); return false; }
        if ($('aik')) { const k = $('aik').value.trim(); if (!/^sk-ant-/.test(k)) { toast('المفتاح لازم يبدأ بـ sk-ant-'); return false; } aiSave({ key: k }); }
        aiSave({ model: $('aim').value }); const files = [...($('aif').files || [])].slice(0, 4), refs = [], useCur = $('aicur').checked && !!D;
        for (const f of files) { try { const b = await decode(f); const c2 = mk(b.width, b.height); c2.getContext('2d').drawImage(b, 0, 0); refs.push(c2); } catch (e) { toast('مقدرتش أقرا صورة مرجعية'); } }
        setTimeout(() => aiRun(cmd, refs, useCur), 30);
      }
    });
};
