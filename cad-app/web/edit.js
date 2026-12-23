/* أوامر التعديل: تحويلات، Offset، Trim، Extend، Fillet، Explode (إحداثيات خام، كلها دوال نقية) */
import { dimEnts } from './geom.js';
const PI2 = Math.PI * 2, norm = a => ((a % PI2) + PI2) % PI2;
const hyp = Math.hypot;

/* ---------- مصفوفات التحويل: x' = a x + c y + tx ---------- */
export const Mat = {
  move: (dx, dy) => [1, 0, 0, 1, dx, dy],
  rot: (a, cx, cy) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; },
  scale: (k, cx, cy) => [k, 0, 0, k, cx * (1 - k), cy * (1 - k)],
  mirror: (p, q) => { const f = Math.atan2(q[1] - p[1], q[0] - p[0]), a = Math.cos(2 * f), b = Math.sin(2 * f); return [a, b, b, -a, p[0] - (a * p[0] + b * p[1]), p[1] - (b * p[0] - a * p[1])]; },
};
const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const det = m => m[0] * m[3] - m[1] * m[2];
const info = m => { const d = det(m), k = Math.sqrt(Math.abs(d)), th = Math.atan2(m[1], m[0]); return { k, flip: d < 0, th }; };
const clone = e => { const n = { ...e }; for (const k of ['a', 'b', 'c', 'p', 'p1', 'p2', 'd3']) if (e[k]) n[k] = e[k].slice(); if (e.pts) n.pts = e.pts.map(p => p.slice()); delete n.bb; delete n.src; delete n.del; n.user = 1; return n; };
export const SUPPORTED = new Set(['LINE', 'CIRCLE', 'ARC', 'POLY', 'TEXT', 'MTEXT', 'INSERT', 'DIMU']);

/* يرجّع [كيان جديد…] أو null لو النوع مش مدعوم */
export function xform(e, m) {
  const { k, flip, th } = info(m);
  switch (e.t) {
    case 'LINE': { const n = clone(e); n.a = ap(m, e.a); n.b = ap(m, e.b); return [n]; }
    case 'CIRCLE': { const n = clone(e); n.c = ap(m, e.c); n.r = e.r * k; return [n]; }
    case 'ARC': {
      const n = clone(e), P0 = ap(m, [e.c[0] + e.r * Math.cos(e.a0), e.c[1] + e.r * Math.sin(e.a0)]), P1 = ap(m, [e.c[0] + e.r * Math.cos(e.a1), e.c[1] + e.r * Math.sin(e.a1)]); n.c = ap(m, e.c); n.r = e.r * k;
      let a0 = Math.atan2(P0[1] - n.c[1], P0[0] - n.c[0]), a1 = Math.atan2(P1[1] - n.c[1], P1[0] - n.c[0]); if (flip) [a0, a1] = [a1, a0]; n.a0 = norm(a0); n.a1 = norm(a1); return [n];
    }
    case 'POLY': { const n = clone(e); n.pts = e.pts.map(p => { const q = ap(m, p); return [q[0], q[1], flip ? -(p[2] || 0) : (p[2] || 0)]; }); return [n]; }
    case 'TEXT': case 'MTEXT': { const n = clone(e); n.t = 'TEXT'; n.p = ap(m, e.p); n.h = e.h * k; n.rot = flip ? (e.rot || 0) : (e.rot || 0) + th; n.xs = e.xs || 1; return [n]; }
    case 'INSERT': {
      const n = clone(e); n.p = ap(m, e.p); n.attrs = null;
      if (flip) { n.sx = e.sx * k; n.sy = -e.sy * k; n.rot = th - e.rot; } else { n.sx = e.sx * k; n.sy = e.sy * k; n.rot = e.rot + th; }
      n.dc = (e.dc || 0) * k; n.dr = (e.dr || 0) * k; return [n];
    }
    case 'DIMU': {
      if (m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1) { const n = clone(e); n.p1 = ap(m, e.p1); n.p2 = ap(m, e.p2); n.d3 = ap(m, e.d3); return [n]; }
      const out = []; for (const s of dimEnts(e)) { const r = xform(Object.assign({ layer: e.layer, color: e.color }, s), m); if (r) out.push(...r.map(x => { x.layer = e.layer; return x; })); } return out;
    }
  }
  return null;
}

/* ---------- منحنيات بسيطة ---------- */
/* {k:'L',a,b} أو {k:'A',c,r,a0,sw}  (sw = مدى القوس عكس الساعة؛ 2π = دائرة كاملة) */
const bulgeArc = (A, B, b) => { const dx = B[0] - A[0], dy = B[1] - A[1], d = hyp(dx, dy), off = d / 2 * (1 - b * b) / (2 * b), cx = (A[0] + B[0]) / 2 - dy / d * off, cy = (A[1] + B[1]) / 2 + dx / d * off, r = Math.abs(d / 2 * (1 + b * b) / (2 * b)), a0 = Math.atan2(A[1] - cy, A[0] - cx), sw = 4 * Math.atan(b); return b > 0 ? { k: 'A', c: [cx, cy], r, a0: norm(a0), sw } : { k: 'A', c: [cx, cy], r, a0: norm(a0 + sw), sw: -sw }; };
export function curvesOf(e) {
  if (e.t === 'LINE') return [{ k: 'L', a: e.a, b: e.b }];
  if (e.t === 'CIRCLE') return [{ k: 'A', c: e.c, r: e.r, a0: 0, sw: PI2 }];
  if (e.t === 'ARC') { let sw = e.a1 - e.a0; while (sw <= 0) sw += PI2; return [{ k: 'A', c: e.c, r: e.r, a0: norm(e.a0), sw }]; }
  if (e.t === 'POLY') { const o = [], n = e.pts.length; for (let i = 0; i < (e.closed ? n : n - 1); i++) { const A = e.pts[i], B = e.pts[(i + 1) % n]; if (Math.abs(A[2] || 0) > 1e-9) o.push(bulgeArc(A, B, A[2])); else o.push({ k: 'L', a: A, b: B }); } return o; }
  return [];
}
const onArc = (c, ang) => { if (c.sw >= PI2 - 1e-9) return true; return norm(ang - c.a0) <= c.sw + 1e-9; };
/* تقاطعات منحنيين: [{p,t1,t2}] حيث t للخط 0..1 (أو خارجه لو ext) وللقوس زاوية */
export function inter(c1, c2, ext1, ext2) {
  const out = [];
  if (c1.k === 'L' && c2.k === 'L') {
    const d1 = [c1.b[0] - c1.a[0], c1.b[1] - c1.a[1]], d2 = [c2.b[0] - c2.a[0], c2.b[1] - c2.a[1]], den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 1e-12) return out;
    const t = ((c2.a[0] - c1.a[0]) * d2[1] - (c2.a[1] - c1.a[1]) * d2[0]) / den, u = ((c2.a[0] - c1.a[0]) * d1[1] - (c2.a[1] - c1.a[1]) * d1[0]) / den, e = 1e-9;
    if ((ext1 || (t >= -e && t <= 1 + e)) && (ext2 || (u >= -e && u <= 1 + e))) out.push({ p: [c1.a[0] + t * d1[0], c1.a[1] + t * d1[1]], t1: t, t2: u });
  } else if (c1.k === 'L' && c2.k === 'A') {
    const d = [c1.b[0] - c1.a[0], c1.b[1] - c1.a[1]], f = [c1.a[0] - c2.c[0], c1.a[1] - c2.c[1]], A = d[0] * d[0] + d[1] * d[1], B = 2 * (f[0] * d[0] + f[1] * d[1]), C = f[0] * f[0] + f[1] * f[1] - c2.r * c2.r, D = B * B - 4 * A * C; if (D < 0 || A < 1e-18) return out;
    const sq = Math.sqrt(D); for (const t of D < 1e-12 ? [-B / (2 * A)] : [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) { if (!ext1 && (t < -1e-9 || t > 1 + 1e-9)) continue; const p = [c1.a[0] + t * d[0], c1.a[1] + t * d[1]], ang = Math.atan2(p[1] - c2.c[1], p[0] - c2.c[0]); if (!onArc(c2, ang)) continue; out.push({ p, t1: t, t2: ang }); }
  } else if (c1.k === 'A' && c2.k === 'L') { return inter(c2, c1, ext2, ext1).map(r => ({ p: r.p, t1: r.t2, t2: r.t1 })); }
  else {
    const dx = c2.c[0] - c1.c[0], dy = c2.c[1] - c1.c[1], d = hyp(dx, dy); if (d < 1e-12 || d > c1.r + c2.r + 1e-9 || d < Math.abs(c1.r - c2.r) - 1e-9) return out;
    const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d), h2 = c1.r * c1.r - a * a, h = h2 > 0 ? Math.sqrt(h2) : 0, mx = c1.c[0] + a * dx / d, my = c1.c[1] + a * dy / d;
    for (const sg of h < 1e-9 ? [0] : [-1, 1]) { const p = [mx + sg * h * dy / d, my - sg * h * dx / d], an1 = Math.atan2(p[1] - c1.c[1], p[0] - c1.c[0]), an2 = Math.atan2(p[1] - c2.c[1], p[0] - c2.c[0]); if (onArc(c1, an1) && onArc(c2, an2)) out.push({ p, t1: an1, t2: an2 }); }
  }
  return out;
}
const mkArc = (src, a0, sw) => { const n = clone(src); n.t = 'ARC'; delete n.pts; n.c = src.c.slice(); n.r = src.r; n.a0 = norm(a0); n.a1 = norm(a0 + sw); if (Math.abs(sw - PI2) < 1e-9) n.a1 = n.a0 + 1e-9; return n; };
const mkLine = (src, a, b) => { const n = clone(src); n.t = 'LINE'; delete n.pts; delete n.c; n.a = a.slice(); n.b = b.slice(); return n; };

/* ---------- Trim ---------- */
/* e: كيان (LINE/ARC/CIRCLE/POLY)، pick: نقطة النقر، edges: كل الكيانات التانية. يرجّع [كيانات بديلة] أو null */
export function trimEnt(e, pick, edges) {
  let parts;
  if (e.t === 'POLY') { parts = explode(e); if (!parts) return null; let best = null, bd = Infinity; for (const q of parts) { const d = distTo(q, pick); if (d < bd) { bd = d; best = q; } } const r = trimEnt(best, pick, edges.concat(parts.filter(x => x !== best))); if (!r) return null; return parts.filter(x => x !== best).concat(r); }
  const cs = curvesOf(e)[0]; if (!cs) return null; const cuts = [];
  for (const o of edges) { if (o === e) continue; for (const c2 of curvesOf(o)) for (const r of inter(cs, c2, false, false)) cuts.push(cs.k === 'L' ? r.t1 : norm(r.t1)); }
  if (cs.k === 'L') {
    const dx = cs.b[0] - cs.a[0], dy = cs.b[1] - cs.a[1], L2 = dx * dx + dy * dy, tp = ((pick[0] - cs.a[0]) * dx + (pick[1] - cs.a[1]) * dy) / L2, ins = cuts.filter(t => t > 1e-7 && t < 1 - 1e-7).sort((a, b) => a - b); if (!ins.length) return null;
    let lo = 0, hi = 1; for (const t of ins) { if (t <= tp) lo = t; else { hi = t; break; } } const at = t => [cs.a[0] + t * dx, cs.a[1] + t * dy], out = [];
    if (lo > 1e-7) out.push(mkLine(e, cs.a, at(lo))); if (hi < 1 - 1e-7) out.push(mkLine(e, at(hi), cs.b)); return out;
  }
  const full = cs.sw >= PI2 - 1e-9, ang = norm(Math.atan2(pick[1] - cs.c[1], pick[0] - cs.c[0]));
  if (full) { const cc = [...new Set(cuts.map(a => +norm(a).toFixed(9)))].sort((a, b) => a - b); if (cc.length < 2) return null; let i = cc.findIndex(a => a > ang); if (i < 0) i = 0; const hi = cc[i], lo = cc[(i + cc.length - 1) % cc.length]; return [mkArc(e, hi, norm(lo - hi) || PI2)]; }
  const rel = cuts.map(a => norm(a - cs.a0)).filter(u => u > 1e-7 && u < cs.sw - 1e-7).sort((a, b) => a - b); if (!rel.length) return null;
  const up = norm(ang - cs.a0); let lo = 0, hi = cs.sw; for (const u of rel) { if (u <= up) lo = u; else { hi = u; break; } } const out = [];
  if (lo > 1e-7) out.push(mkArc(e, cs.a0, lo)); if (hi < cs.sw - 1e-7) out.push(mkArc(e, cs.a0 + hi, cs.sw - hi)); return out;
}
function distTo(e, p) {
  const c = curvesOf(e)[0]; if (!c) return Infinity;
  if (c.k === 'L') { const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], l = dx * dx + dy * dy; let t = l ? ((p[0] - c.a[0]) * dx + (p[1] - c.a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return hyp(p[0] - c.a[0] - t * dx, p[1] - c.a[1] - t * dy); }
  return Math.abs(hyp(p[0] - c.c[0], p[1] - c.c[1]) - c.r);
}

/* ---------- Extend (خط واحد) ---------- */
export function extendEnt(e, pick, edges) {
  if (e.t !== 'LINE') return null; const a = e.a, b = e.b, dA = hyp(pick[0] - a[0], pick[1] - a[1]), dB = hyp(pick[0] - b[0], pick[1] - b[1]), atA = dA < dB;
  const from = atA ? a : b, to = atA ? b : a, dx = from[0] - to[0], dy = from[1] - to[1], L = hyp(dx, dy); if (L < 1e-12) return null; let best = null, bt = Infinity;
  const ray = { k: 'L', a: from, b: [from[0] + dx / L * 1e9, from[1] + dy / L * 1e9] };
  for (const o of edges) { if (o === e) continue; for (const c2 of curvesOf(o)) for (const r of inter(ray, c2, false, false)) { const t = r.t1 * 1e9; if (t > 1e-7 && t < bt) { bt = t; best = r.p; } } }
  if (!best) return null; return [atA ? mkLine(e, best, b) : mkLine(e, a, best)];
}

/* ---------- Fillet بين خطين ---------- */
export function fillet(e1, p1, e2, p2, r) {
  if (e1.t !== 'LINE' || e2.t !== 'LINE') return null;
  const I = inter({ k: 'L', a: e1.a, b: e1.b }, { k: 'L', a: e2.a, b: e2.b }, true, true)[0]; if (!I) return null; const X = I.p;
  const keep = (e, t) => { const tx = I.t1 === undefined ? 0 : null; return null; };
  const side = (e, pk, which) => { const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], l2 = dx * dx + dy * dy, tp = ((pk[0] - e.a[0]) * dx + (pk[1] - e.a[1]) * dy) / l2, tx = ((X[0] - e.a[0]) * dx + (X[1] - e.a[1]) * dy) / l2; return tp < tx ? { far: e.a, keepA: true } : { far: e.b, keepA: false }; };
  const s1 = side(e1, p1), s2 = side(e2, p2), u1 = [s1.far[0] - X[0], s1.far[1] - X[1]], u2 = [s2.far[0] - X[0], s2.far[1] - X[1]], l1 = hyp(...u1), l2 = hyp(...u2); if (l1 < 1e-9 || l2 < 1e-9) return null;
  const v1 = [u1[0] / l1, u1[1] / l1], v2 = [u2[0] / l2, u2[1] / l2], cosT = v1[0] * v2[0] + v1[1] * v2[1], th = Math.acos(Math.max(-1, Math.min(1, cosT)));
  const mk = (e, s, T) => s.keepA ? mkLine(e, e.a, T) : mkLine(e, T, e.b);
  if (!(r > 1e-9) || th < 1e-6 || Math.abs(th - Math.PI) < 1e-6) return { lines: [mk(e1, s1, X), mk(e2, s2, X)] };
  const t = r / Math.tan(th / 2); if (t > l1 || t > l2) return { err: 'نصف القطر كبير على الخطين دول' };
  const T1 = [X[0] + v1[0] * t, X[1] + v1[1] * t], T2 = [X[0] + v2[0] * t, X[1] + v2[1] * t], bi = [v1[0] + v2[0], v1[1] + v2[1]], bl = hyp(...bi), cd = r / Math.sin(th / 2), C = [X[0] + bi[0] / bl * cd, X[1] + bi[1] / bl * cd];
  const al1 = Math.atan2(T1[1] - C[1], T1[0] - C[0]), al2 = Math.atan2(T2[1] - C[1], T2[0] - C[0]), cr = (T1[0] - C[0]) * (T2[1] - C[1]) - (T1[1] - C[1]) * (T2[0] - C[0]);
  const arc = clone(e1); arc.t = 'ARC'; delete arc.a; delete arc.b; arc.c = C; arc.r = r; if (cr > 0) { arc.a0 = norm(al1); arc.a1 = norm(al2); } else { arc.a0 = norm(al2); arc.a1 = norm(al1); }
  return { lines: [mk(e1, s1, T1), mk(e2, s2, T2)], arc };
}

/* ---------- Offset ---------- */
export function offsetEnt(e, d, side) {
  if (e.t === 'LINE') { const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], l = hyp(dx, dy); if (l < 1e-12) return null; const s = Math.sign(dx * (side[1] - e.a[1]) - dy * (side[0] - e.a[0])) || 1, nx = -dy / l * d * s, ny = dx / l * d * s; return [mkLine(e, [e.a[0] + nx, e.a[1] + ny], [e.b[0] + nx, e.b[1] + ny])]; }
  if (e.t === 'CIRCLE') { const inside = hyp(side[0] - e.c[0], side[1] - e.c[1]) < e.r, r = inside ? e.r - d : e.r + d; if (!(r > 0)) return null; const n = clone(e); n.r = r; return [n]; }
  if (e.t === 'ARC') { const inside = hyp(side[0] - e.c[0], side[1] - e.c[1]) < e.r, r = inside ? e.r - d : e.r + d; if (!(r > 0)) return null; const n = clone(e); n.r = r; return [n]; }
  if (e.t === 'POLY' && !e.pts.some(p => p[2])) {
    const P = e.pts, n = P.length, segs = []; for (let i = 0; i < (e.closed ? n : n - 1); i++) segs.push([P[i], P[(i + 1) % n]]); if (!segs.length) return null;
    let bi = 0, bd = Infinity; segs.forEach((s, i) => { const x = distTo({ t: 'LINE', a: s[0], b: s[1] }, side); if (x < bd) { bd = x; bi = i; } });
    const s0 = segs[bi], sg = Math.sign((s0[1][0] - s0[0][0]) * (side[1] - s0[0][1]) - (s0[1][1] - s0[0][1]) * (side[0] - s0[0][0])) || 1;
    const off = segs.map(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = hyp(dx, dy) || 1, nx = -dy / l * d * sg, ny = dx / l * d * sg; return { a: [a[0] + nx, a[1] + ny], b: [b[0] + nx, b[1] + ny] }; });
    const pts = [], m = off.length;
    const join = (s, t) => { const I = inter({ k: 'L', a: s.a, b: s.b }, { k: 'L', a: t.a, b: t.b }, true, true)[0]; return I ? I.p : s.b; };
    if (e.closed) for (let i = 0; i < m; i++) pts.push(join(off[(i + m - 1) % m], off[i])); else { pts.push(off[0].a); for (let i = 1; i < m; i++) pts.push(join(off[i - 1], off[i])); pts.push(off[m - 1].b); }
    const nn = clone(e); nn.pts = pts.map(p => [p[0], p[1], 0]); return [nn];
  }
  return null;
}

/* ---------- Explode ---------- */
export function explode(e, M, ctxLayer) {
  if (e.t === 'POLY') { const out = [], n = e.pts.length; for (let i = 0; i < (e.closed ? n : n - 1); i++) { const A = e.pts[i], B = e.pts[(i + 1) % n]; if (Math.abs(A[2] || 0) > 1e-9) { const c = bulgeArc(A, B, A[2]); out.push(mkArc({ ...e, c: c.c, r: c.r }, c.a0, c.sw)); } else out.push(mkLine(e, A, B)); } return out; }
  if (e.t === 'DIMU') return dimEnts(e).map(s => { const n = clone(Object.assign({ layer: e.layer, color: e.color }, s)); n.layer = e.layer; return n; });
  if (e.t === 'INSERT' && M) {
    const B = M.blocks.get(e.name); if (!B) return null; const out = []; let skipped = 0;
    if (Math.abs(Math.abs(e.sx) - Math.abs(e.sy)) > 1e-9) skipped++;
    const nc = e.nc || 1, nr = e.nr || 1; if (nc * nr > 400) return null;
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const cs = Math.cos(e.rot), sn = Math.sin(e.rot), lx = -B.base[0] + c * (e.dc || 0), ly = -B.base[1] + r * (e.dr || 0);
      const m = [e.sx * cs, e.sx * sn, -e.sy * sn, e.sy * cs, 0, 0]; const t0 = ap(m, [lx, ly]); m[4] = e.p[0] + t0[0]; m[5] = e.p[1] + t0[1];
      for (const be of B.ents) { if (be.t === 'INSERT') { const sub = explode(Object.assign({}, be, { layer: be.layer === '0' ? e.layer : be.layer }), M); if (sub) for (const s of sub) { const q = xform(s, m); if (q) out.push(...q.map(z => { if (z.layer === '0') z.layer = e.layer; return z; })); } continue; } if (!SUPPORTED.has(be.t)) { skipped++; continue; } if (skipped && (be.t === 'CIRCLE' || be.t === 'ARC')) continue; const q = xform(be, m); if (q) for (const z of q) { if (!z.layer || z.layer === '0') z.layer = e.layer; out.push(z); } }
    }
    out.skipped = skipped; return out;
  }
  return null;
}
