/* رسم الرسم على Canvas بمصفوفة عامة + صفحات الـLayouts + PDF متعدد الصفحات (مشترك بين كاد موبايل ومحول الأوتوكاد) */
import { build } from './geom.js';
const PI2 = Math.PI * 2;
export function colFix(c, print) {
  if (print) { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (r + g + b > 690) return '#000000'; if (r > 200 && g > 200 && b < 90) return '#8a6d00'; if (r < 70 && g > 200 && b > 200) return '#007a85'; return c; }
  return c === '#000000' ? '#ffffff' : c;
}
const dashOf = c => c === 'd' ? [10, 6] : c === 'o' ? [2, 5] : c === 'c' ? [18, 5, 3, 5] : [];
const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
export function drawTexts(c, arr, Mx, o) {
  const sc = Math.hypot(Mx[0], Mx[1]); let n = 0; const W = o.W || 1e9, H = o.H || 1e9;
  for (const t of arr) {
    const hp = t.h * sc; if (hp < (o.print ? 2 : 3.5)) continue; const p = ap(Mx, t.x, t.y), sx = p[0], sy = p[1];
    if (sx < -300 || sx > W + 300 || sy < -300 || sy > H + 300) continue; if (++n > 6000) break;
    const ang = Math.atan2(Mx[1] * Math.cos(t.rot) + Mx[3] * Math.sin(t.rot), Mx[0] * Math.cos(t.rot) + Mx[2] * Math.sin(t.rot));
    c.save(); c.translate(sx, sy); c.rotate(ang); if (t.xs && t.xs !== 1) c.scale(t.xs, 1); c.fillStyle = colFix(t.col, o.print); c.font = Math.min(hp, 4000) + 'px sans-serif'; c.direction = 'ltr';
    let ha = t.mt ? (t.mt - 1) % 3 : t.al, va = t.mt ? [3, 2, 1][Math.floor((t.mt - 1) / 3)] : t.vl; if (ha === 4) ha = 1; if (ha > 2) ha = 0;
    c.textAlign = ['left', 'center', 'right'][ha]; c.textBaseline = ['alphabetic', 'bottom', 'middle', 'top'][va];
    String(t.txt).split('\n').forEach((l, i) => c.fillText(l, 0, i * hp * 1.25)); c.restore();
  }
}
/* Mx: يحوّل إحداثيات R (المزاحة) إلى بكسل CSS؛ k = مضاعف الشاشة */
export function drawR(c, R, Mx, o) {
  const k = o.k || 1, sc = Math.hypot(Mx[0], Mx[1]) || 1e-9, lw = (o.lw || 1) / sc, skip = o.skip;
  c.save(); c.setTransform(k * Mx[0], k * Mx[1], k * Mx[2], k * Mx[3], k * Mx[4], k * Mx[5]); c.lineJoin = 'round'; c.lineCap = 'round';
  for (const L of R.layers.values()) {
    if (!L.on || (skip && skip.has(L.name))) continue;
    for (const [col, p] of L.fills) { const h = col.endsWith('!'); c.globalAlpha = h ? 0.2 : 0.55; c.fillStyle = colFix(h ? col.slice(0, -1) : col, o.print); c.fill(p, 'evenodd'); }
    c.globalAlpha = 1; c.lineWidth = lw;
    for (const g of L.groups.values()) { c.strokeStyle = colFix(g.col, o.print); c.setLineDash(dashOf(g.ltc).map(x => x * (o.lw || 1) / sc)); c.stroke(g.path); }
  }
  c.restore(); c.save(); c.setTransform(k, 0, 0, k, 0, 0);
  for (const L of R.layers.values()) if (L.on && !(skip && skip.has(L.name))) drawTexts(c, L.texts, Mx, o);
  c.restore();
}


/* ---------- اكتشاف الأوراق/البلوكات جوه الـModel ---------- */
const sameSz = (a, b) => { const w1 = a[2] - a[0], h1 = a[3] - a[1], w2 = b[2] - b[0], h2 = b[3] - b[1], t = 0.06; const ok = (x, y) => Math.abs(x - y) <= t * Math.max(x, y); return (ok(w1, w2) && ok(h1, h2)) || (ok(w1, h2) && ok(h1, w2)); };
const inside = (a, b, tol = 0) => a[0] >= b[0] - tol && a[1] >= b[1] - tol && a[2] <= b[2] + tol && a[3] <= b[3] + tol;
const area = r => (r[2] - r[0]) * (r[3] - r[1]);
function readingOrder(regs) {
  if (regs.length < 2) return regs; const hs = regs.map(g => g.r[3] - g.r[1]).sort((a, b) => a - b), mh = hs[hs.length >> 1] * 0.5;
  return regs.slice().sort((A, B) => { const ya = (A.r[1] + A.r[3]) / 2, yb = (B.r[1] + B.r[3]) / 2; if (Math.abs(ya - yb) > mh) return yb - ya; return A.r[0] - B.r[0]; });
}
export function detectSheets(Rm) {
  const res = { regions: [], how: '' }, E = Rm.ents.filter(e => !(Rm.layers.get(e.layer) && !Rm.layers.get(e.layer).on)), bb = Rm.bbAll || Rm.bb; if (E.length < 2 || !bb || !isFinite(bb[0])) return res;
  const o = Rm.org, ext = Math.max(bb[2] - bb[0], bb[3] - bb[1]); if (!(ext > 0)) return res;
  const rects = [], minS = ext * 0.04, eq = ext * 1e-5;
  const add = (x0, y0, x1, y1) => { if (x1 - x0 > minS && y1 - y0 > minS) rects.push([x0, y0, x1, y1]); };
  const H = [], V = [];
  for (const e of E) {
    if (e.t === 'POLY' && !e.pts.some(p => p[2])) {
      let P = e.pts.map(p => [p[0] - o[0], p[1] - o[1]]); if (P.length === 5 && Math.hypot(P[0][0] - P[4][0], P[0][1] - P[4][1]) < eq) P.pop();
      if (P.length === 4 && (e.closed || true)) { const okH = Math.abs(P[0][1] - P[1][1]) < eq && Math.abs(P[1][0] - P[2][0]) < eq && Math.abs(P[2][1] - P[3][1]) < eq && Math.abs(P[3][0] - P[0][0]) < eq, okV = Math.abs(P[0][0] - P[1][0]) < eq && Math.abs(P[1][1] - P[2][1]) < eq && Math.abs(P[2][0] - P[3][0]) < eq && Math.abs(P[3][1] - P[0][1]) < eq; if ((okH || okV) && (e.closed || P.length === 4)) { const xs = P.map(p => p[0]), ys = P.map(p => p[1]); add(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); } }
    } else if (e.t === 'LINE') {
      const a = [e.a[0] - o[0], e.a[1] - o[1]], b = [e.b[0] - o[0], e.b[1] - o[1]];
      if (Math.abs(a[1] - b[1]) < eq && Math.abs(a[0] - b[0]) > minS) H.push([Math.min(a[0], b[0]), Math.max(a[0], b[0]), a[1]]); else if (Math.abs(a[0] - b[0]) < eq && Math.abs(a[1] - b[1]) > minS) V.push([Math.min(a[1], b[1]), Math.max(a[1], b[1]), a[0]]);
    }
  }
  if (H.length && V.length && H.length < 3000 && V.length < 3000) { /* مستطيل من 4 خطوط */
    const tol = ext * 2e-4, key = (x, y) => Math.round(x / tol) + ',' + Math.round(y / tol), top = new Map();
    for (const h of H) for (const x of [h[0], h[1]]) { const k = key(x, h[2]); (top.get(k) || top.set(k, []).get(k)).push(h); }
    const vs = new Map(); for (const v of V) for (const y of [v[0], v[1]]) { const k = key(v[2], y); (vs.get(k) || vs.set(k, []).get(k)).push(v); }
    const hl = H.slice(0, 3000); const seen = new Set();
    for (const h1 of hl) for (const vL of (vs.get(key(h1[0], h1[2])) || [])) { const y2 = Math.abs(vL[0] - h1[2]) < tol ? vL[1] : vL[0]; if (Math.abs(y2 - h1[2]) < minS) continue; for (const vR of (vs.get(key(h1[1], h1[2])) || [])) { const y3 = Math.abs(vR[0] - h1[2]) < tol ? vR[1] : vR[0]; if (Math.abs(y3 - y2) > tol) continue; const h2 = (top.get(key(h1[0], y2)) || []).find(h => Math.abs(h[1] - h1[1]) < tol); if (!h2) continue; const r = [h1[0], Math.min(h1[2], y2), h1[1], Math.max(h1[2], y2)], kk = r.map(v => Math.round(v / tol)).join(','); if (!seen.has(kk)) { seen.add(kk); add(...r); } } }
  }
  /* 1) إطارات الأوراق: أكبر مجموعة مستطيلات متشابهة الحجم (على الأقل 2) */
  if (rects.length >= 2) {
    rects.sort((a, b) => area(b) - area(a)); const groups = [];
    for (const r of rects) { const g = groups.find(g => sameSz(g[0], r)); if (g) g.push(r); else groups.push([r]); }
    const cand = groups.filter(g => g.length >= 2).sort((a, b) => area(b[0]) * Math.min(b.length, 3) - area(a[0]) * Math.min(a.length, 3));
    if (cand.length) {
      const prim = cand[0], A = area(prim[0]); let fr = prim.slice();
      for (const r of rects) { if (fr.includes(r) || area(r) < 0.15 * A) continue; if (fr.some(f => inside(r, f, eq * 10) || inside(f, r, eq * 10))) continue; fr.push(r); }
      /* الإطار الداخلي المزدوج: نحتفظ بالخارجي */
      fr = fr.filter(r => !fr.some(f => f !== r && inside(r, f, eq * 10) && area(r) > 0.6 * area(f)));
      if (fr.length >= 2) { res.regions = readingOrder(fr.map(r => ({ r: [r[0] - ext * 0.002, r[1] - ext * 0.002, r[2] + ext * 0.002, r[3] + ext * 0.002], clip: true }))); res.how = 'frames'; return res; }
    }
  }
  /* 2) تجميع حسب القرب بين العناصر */
  const big = e => (e.bb[2] - e.bb[0]) > 0.6 * (bb[2] - bb[0]) && (e.bb[3] - e.bb[1]) > 0.6 * (bb[3] - bb[1]);
  const items = E.filter(e => e.bb && isFinite(e.bb[0]) && !big(e));
  for (const gp of [0.004, 0.008, 0.015, 0.03, 0.06]) {
    const gap = ext * gp, cell = Math.max(gap * 2, ext / 150), par = new Int32Array(items.length).map((_, i) => i), find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const grid = new Map();
    items.forEach((e, i) => {
      const b = e.bb, x0 = Math.floor((b[0] - gap) / cell), x1 = Math.floor((b[2] + gap) / cell), y0 = Math.floor((b[1] - gap) / cell), y1 = Math.floor((b[3] + gap) / cell);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 100003 + y; let a = grid.get(k); if (!a) grid.set(k, a = []); for (const j of a) { const c = items[j].bb; if (b[0] - gap <= c[2] && b[2] + gap >= c[0] && b[1] - gap <= c[3] && b[3] + gap >= c[1]) { const A = find(i), B = find(j); if (A !== B) par[A] = B; } } a.push(i); }
    });
    const cl = new Map(); items.forEach((e, i) => { const r = find(i); let c = cl.get(r); if (!c) cl.set(r, c = { r: [Infinity, Infinity, -Infinity, -Infinity], n: 0 }); const b = e.bb; c.r[0] = Math.min(c.r[0], b[0]); c.r[1] = Math.min(c.r[1], b[1]); c.r[2] = Math.max(c.r[2], b[2]); c.r[3] = Math.max(c.r[3], b[3]); c.n++; });
    let list = [...cl.values()]; if (list.filter(c => c.n >= 2).length > 12 && gp < 0.06) continue; const tot = items.length, un = (a, b) => ({ r: [Math.min(a.r[0], b.r[0]), Math.min(a.r[1], b.r[1]), Math.max(a.r[2], b.r[2]), Math.max(a.r[3], b.r[3])], n: a.n + b.n });
    const maj = list.filter(c => c.n >= Math.max(3, tot * 0.05)); let rest = list.filter(c => !maj.includes(c)); list = maj;
    for (const c of rest) { if (!list.length) break; const cx = (c.r[0] + c.r[2]) / 2, cy = (c.r[1] + c.r[3]) / 2; let bi = 0, bd = Infinity; list.forEach((m, i) => { const d = Math.hypot((m.r[0] + m.r[2]) / 2 - cx, (m.r[1] + m.r[3]) / 2 - cy); if (d < bd) { bd = d; bi = i; } }); list[bi] = un(list[bi], c); }
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < list.length && !ch; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i].r, b = list[j].r; if (a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) { list[i] = un(list[i], list[j]); list.splice(j, 1); ch = true; break; } } }
    if (list.length >= 2 && list.length <= 16) { res.regions = readingOrder(list.map(c => { const m = Math.max(c.r[2] - c.r[0], c.r[3] - c.r[1]) * 0.04; return { r: [c.r[0] - m, c.r[1] - m, c.r[2] + m, c.r[3] + m], clip: true }; })); res.how = 'clusters'; return res; }
    if (list.length < 2) break;
  }
  return res;
}

/* ---------- صفحات الـLayouts ---------- */
const mulM = (P, Q) => [P[0] * Q[0] + P[2] * Q[1], P[1] * Q[0] + P[3] * Q[1], P[0] * Q[2] + P[2] * Q[3], P[1] * Q[2] + P[3] * Q[3], P[0] * Q[4] + P[2] * Q[5] + P[4], P[1] * Q[4] + P[3] * Q[5] + P[5]];
const rotM = a => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
const yield_ = () => new Promise(r => setTimeout(r, 0));

/* يرجّع: [{name, canvas, pxW, pxH, mmW, mmH}] — opts: {dpi, scope:'layouts'|'model'|'all', cap} */
export async function renderPages(M, Rm, opts, progress) {
  const dpi = opts.dpi || 150, cap = opts.cap || 14e6, pages = []; const scope = opts.scope || 'auto', extra = opts.extra || null;
  const dr = (g, Mx, o) => { drawR(g, Rm, Mx, o); if (extra) drawR(g, extra, Mx, o); };
  const mkCanvas = (mmW, mmH, aspect) => {
    let pxW = Math.round(mmW / 25.4 * dpi), pxH = Math.round(pxW * aspect); if (pxW * pxH > cap) { const f = Math.sqrt(cap / (pxW * pxH)); pxW = Math.round(pxW * f); pxH = Math.round(pxH * f); }
    const c = document.createElement('canvas'); c.width = pxW; c.height = pxH; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, pxW, pxH); return { c, g, pxW, pxH };
  };
  const lw = Math.max(1.2, dpi / 85);
  const layouts = (scope === 'model' || scope === 'sheets') ? [] : M.layouts;
  let i = 0; const total = layouts.length + 1;
  for (const lay of layouts) {
    progress && progress('الصفحة ' + (++i) + ' من ' + total + ': ' + lay.name); await yield_();
    const Mp = { layers: M.layers, blocks: M.blocks, ents: lay.ents }, RP = build(Mp, [0, 0]);
    let reg = null; const l = lay.lim; if (l && isFinite(l[0]) && Math.abs(l[0]) < 1e9 && Math.abs(l[2]) < 1e9 && l[2] - l[0] > 1e-6 && l[3] - l[1] > 1e-6) reg = [l[0], l[1], l[2], l[3]];
    if (!reg) { const v1 = lay.vps.find(v => v.id === 1 && v.w > 0); if (v1) reg = [v1.c[0] - v1.w / 2, v1.c[1] - v1.h / 2, v1.c[0] + v1.w / 2, v1.c[1] + v1.h / 2]; }
    if (!reg) { const b = RP.bbAll; if (isFinite(b[0]) && b[2] > b[0]) { const pw = (b[2] - b[0]) * 0.03, ph = (b[3] - b[1]) * 0.03; reg = [b[0] - pw, b[1] - ph, b[2] + pw, b[3] + ph]; } else reg = [0, 0, 420, 297]; }
    const rw = reg[2] - reg[0], rh = reg[3] - reg[1]; let mmW = rw, mmH = rh;
    if (lay.mm && lay.mm[0] > 10 && lay.mm[1] > 10) { let a = lay.mm[0], b = lay.mm[1]; if (lay.rot === 1 || lay.rot === 3) [a, b] = [b, a]; if ((a > b) === (rw > rh)) { mmW = a; mmH = b; } else { mmW = b; mmH = a; } } else { mmW = rw >= rh ? 420 : 420 * rw / rh; mmH = mmW * rh / rw; }
    const { c, g, pxW, pxH } = mkCanvas(mmW, mmH, rh / rw), s = pxW / rw;
    const MP = [s, 0, 0, -s, -reg[0] * s, pxH + reg[1] * s], base = { print: true, lw, W: pxW, H: pxH };
    for (const v of lay.vps) {
      if (v.id === 1 || !(v.st > 0) || !(v.w > 0) || !(v.h > 0) || !(v.vh > 0) || !v.plan || !Rm) continue;
      const cx = (v.c[0] - reg[0]) * s, cy = pxH - (v.c[1] - reg[1]) * s, w = v.w * s, h = v.h * s, ms = h / v.vh, o = Rm.org;
      const skip = new Set(); for (const hd of v.fr) { const nm = M.layerH.get(hd); if (nm) skip.add(nm); }
      g.save(); g.beginPath(); g.rect(cx - w / 2, cy - h / 2, w, h); g.clip();
      const T0 = [1, 0, 0, 1, cx, cy], S0 = [ms, 0, 0, -ms, 0, 0], Rt = rotM(-v.tw), Tc = [1, 0, 0, 1, -(v.vc[0] - o[0]), -(v.vc[1] - o[1])];
      dr(g, mulM(T0, mulM(S0, mulM(Rt, Tc))), { ...base, skip }); g.restore();
    }
    drawR(g, RP, MP, base);
    g.setTransform(1, 0, 0, 1, 0, 0); pages.push({ name: lay.name, canvas: c, pxW, pxH, mmW, mmH });
  }
  /* صفحات الـModel: ورقة كاملة، أو تقسيم ذكي لأوراق/بلوكات مرسومة جنب بعض */
  const wantLay = scope === 'layouts' || scope === 'auto' || scope === 'all';
  const needModel = scope === 'model' || scope === 'sheets' || scope === 'all' || !pages.length;
  if (needModel && Rm) {
    let regs = []; let splitInfo = null;
    if (scope !== 'model') { const d = detectSheets(Rm); regs = d.regions; splitInfo = d; }
    if (regs.length < 2) { const b = Rm.bb, pw = (b[2] - b[0]) * 0.04, ph = (b[3] - b[1]) * 0.04; regs = [{ r: [b[0] - pw, b[1] - ph, b[2] + pw, b[3] + ph], clip: false }]; }
    const out = [];
    for (let k = 0; k < regs.length; k++) {
      progress && progress('الصفحة ' + (pages.length + out.length + 1) + ': ' + (regs.length > 1 ? 'Sheet ' + (k + 1) + ' / ' + regs.length : 'Model')); await yield_();
      const reg = regs[k].r, rw = reg[2] - reg[0], rh = reg[3] - reg[1];
      const mmW = rw >= rh ? 420 : 297, mmH = rw >= rh ? 297 : 420, { c, g, pxW, pxH } = mkCanvas(mmW, mmH, mmH / mmW), mg = Math.round(pxW * 0.03);
      const s = Math.min((pxW - 2 * mg) / rw, (pxH - 2 * mg) / rh), cx = (reg[0] + reg[2]) / 2, cy = (reg[1] + reg[3]) / 2;
      if (regs[k].clip) { g.save(); g.beginPath(); const a = [pxW / 2 + (reg[0] - cx) * s, pxH / 2 - (reg[3] - cy) * s]; g.rect(a[0], a[1], rw * s, rh * s); g.clip(); }
      dr(g, [s, 0, 0, -s, pxW / 2 - cx * s, pxH / 2 + cy * s], { print: true, lw, W: pxW, H: pxH });
      if (regs[k].clip) g.restore();
      g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = '#000'; g.lineWidth = Math.max(2, dpi / 60); g.strokeRect(mg / 2, mg / 2, pxW - mg, pxH - mg);
      out.push({ name: regs.length > 1 ? 'Sheet ' + (k + 1) : 'Model', canvas: c, pxW, pxH, mmW, mmH });
    }
    pages.push(...out);
    pages.split = splitInfo;
  }
  return pages;
}

/* ---------- PDF متعدد الصفحات (كل صفحة صورة JPEG) ---------- */
export function makePdfMulti(pages) {
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const push = u => { parts.push(u); len += u.length; }, str = s => push(enc.encode(s));
  const n = pages.length, objN = 2 + n * 3; // 1 catalog, 2 pages, ثم لكل صفحة: page, image, content
  str('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  off[1] = len; str('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  off[2] = len; str('2 0 obj\n<< /Type /Pages /Kids [' + pages.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + n + ' >>\nendobj\n');
  pages.forEach((p, i) => {
    const a = 3 + i * 3, pw = (p.mmW * 72 / 25.4).toFixed(2), ph = (p.mmH * 72 / 25.4).toFixed(2), cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    off[a] = len; str(`${a} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${a + 1} 0 R >> >> /Contents ${a + 2} 0 R >>\nendobj\n`);
    off[a + 1] = len; str(`${a + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); str('\nendstream\nendobj\n');
    off[a + 2] = len; str(`${a + 2} 0 obj\n<< /Length ${cs.length} >>\nstream\n${cs}\nendstream\nendobj\n`);
  });
  const xr = len; str(`xref\n0 ${objN + 1}\n0000000000 65535 f \n`); for (let i = 1; i <= objN; i++) str(String(off[i]).padStart(10, '0') + ' 00000 n \n');
  str(`trailer\n<< /Size ${objN + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`);
  const out = new Uint8Array(len); let q = 0; for (const u of parts) { out.set(u, q); q += u.length; } return out;
}
export const canvasJpeg = (c, q = 0.9) => new Promise(r => c.toBlob(async b => r(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', q));
/* يحوّل صفحات renderPages إلى PDF ويفرّغ الذاكرة */
export async function pagesToPdf(pages) { for (const p of pages) { p.jpeg = await canvasJpeg(p.canvas); p.canvas.width = p.canvas.height = 1; p.canvas = null; } return makePdfMulti(pages); }

/* مساعدات للمحوّل: نص DXF من بايتات + بناء الـModel بإزاحة أصل مناسبة */
export function decodeDxf(u8) { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1256').decode(u8); } }
export function buildModel(M) {
  let R = build(M, [0, 0]); const c = [(R.bb[0] + R.bb[2]) / 2, (R.bb[1] + R.bb[3]) / 2];
  if (Math.hypot(c[0], c[1]) > 1000) R = build(M, [Math.round(c[0]), Math.round(c[1])]); return R;
}
