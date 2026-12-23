/* تحويل الكائنات لمسارات رسم (Path2D) + نقاط الإمساك + اختيار الكائنات + الأبعاد */
import { aciHex, txClean } from './dxf.js';
const PI2 = Math.PI * 2;
const mul = (P, Q) => [P[0] * Q[0] + P[2] * Q[1], P[1] * Q[0] + P[3] * Q[1], P[0] * Q[2] + P[2] * Q[3], P[1] * Q[2] + P[3] * Q[3], P[0] * Q[4] + P[2] * Q[5] + P[4], P[1] * Q[4] + P[3] * Q[5] + P[5]];
const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
const isT = M => Math.abs(M[0] - 1) < 1e-12 && Math.abs(M[3] - 1) < 1e-12 && Math.abs(M[1]) < 1e-12 && Math.abs(M[2]) < 1e-12;
const T = (x, y) => [1, 0, 0, 1, x, y], Rm = a => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], Sm = (x, y) => [x, 0, 0, y, 0, 0];
export const hexOf = (e, d) => e.tc != null ? '#' + (e.tc & 0xffffff).toString(16).padStart(6, '0') : aciHex(d);

/* بُعد من المستخدم → خطوط + نص (إحداثيات خام) */
export function dimEnts(e) {
  const [x1, y1] = e.p1, [x2, y2] = e.p2, [x3, y3] = e.d3, h = e.h, out = [];
  let q1, q2, val, ang;
  if (e.mode === 'h') { q1 = [x1, y3]; q2 = [x2, y3]; val = Math.abs(x2 - x1); ang = 0; }
  else if (e.mode === 'v') { q1 = [x3, y1]; q2 = [x3, y2]; val = Math.abs(y2 - y1); ang = Math.PI / 2; }
  else { const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, nx = -uy, ny = ux, off = (x3 - x1) * nx + (y3 - y1) * ny; q1 = [x1 + nx * off, y1 + ny * off]; q2 = [x2 + nx * off, y2 + ny * off]; val = d; ang = Math.atan2(dy, dx); }
  const base = { layer: e.layer || '0', color: e.color != null ? e.color : 256, tc: null, lt: null, user: 1 };
  const L = (a, b) => out.push({ ...base, t: 'LINE', a, b });
  const ext = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy); if (d < 1e-12) return; const ux = dx / d, uy = dy / d; L([p[0] + ux * h * 0.3, p[1] + uy * h * 0.3], [q[0] + ux * h * 0.6, q[1] + uy * h * 0.6]); };
  ext([x1, y1], q1); ext([x2, y2], q2);
  const dl = Math.hypot(q2[0] - q1[0], q2[1] - q1[1]); if (dl < 1e-12) return out;
  const ux = (q2[0] - q1[0]) / dl, uy = (q2[1] - q1[1]) / dl;
  L(q1, q2);
  const arr = (p, s) => { const a = h * 0.9, w = h * 0.3; L(p, [p[0] + s * ux * a - uy * w, p[1] + s * uy * a + ux * w]); L(p, [p[0] + s * ux * a + uy * w, p[1] + s * uy * a - ux * w]); };
  arr(q1, 1); arr(q2, -1);
  let tr = Math.atan2(uy, ux); if (tr > Math.PI / 2 + 1e-9 || tr <= -Math.PI / 2 + 1e-9) tr += Math.PI;
  const mx = (q1[0] + q2[0]) / 2, my = (q1[1] + q2[1]) / 2, nx = -Math.sin(tr), ny = Math.cos(tr);
  const dec = e.dec != null ? e.dec : 2; let s = val.toFixed(dec); if (dec > 0) s = s.replace(/\.?0+$/, '');
  out.push({ ...base, t: 'TEXT', p: [mx + nx * h * 0.6, my + ny * h * 0.6], h, txt: s, rot: tr, al: 1, vl: 1, xs: 1 });
  return out;
}

export function build(M, org) {
  const R = { org, layers: new Map(), ents: [], snap: { x: [], y: [], t: [] }, bb: [Infinity, Infinity, -Infinity, -Infinity], n: 0 };
  const lay = name => { let l = R.layers.get(name); if (!l) { const d = M.layers.get(name) || { color: 7, off: false, lt: 's' }; l = { name, color: d.color, tc: d.tc, on: !d.off, groups: new Map(), fills: new Map(), texts: [] }; R.layers.set(name, l); } return l; };
  for (const [k] of M.layers) lay(k);
  const grp = (l, col, ltc) => { const k = col + '|' + ltc; let g = l.groups.get(k); if (!g) { g = { path: new Path2D(), col, ltc }; l.groups.set(k, g); } return g; };
  const fillg = (l, col) => { let g = l.fills.get(col); if (!g) { g = new Path2D(); l.fills.set(col, g); } return g; };
  const M0 = T(-org[0], -org[1]);
  const SN = R.snap, CAP = 3e6;
  const snap = (x, y, t) => { if (SN.x.length < CAP) { SN.x.push(x); SN.y.push(y); SN.t.push(t); } };
  let cb = null; const up = (x, y) => { if (x < cb[0]) cb[0] = x; if (y < cb[1]) cb[1] = y; if (x > cb[2]) cb[2] = x; if (y > cb[3]) cb[3] = y; };

  const ctxLayer = (e, cx) => (cx.layer && e.layer === '0') ? cx.layer : e.layer;
  function colorOf(e, cx, ly) {
    if (e.tc != null) return hexOf(e);
    if (e.color === 0) return cx.col || '#ffffff';
    if (e.color === 256 || e.color == null) { if (cx.col && e.layer === '0' && cx.layer) return cx.col; const L = M.layers.get(ly); return L ? (L.tc != null ? hexOf(L) : aciHex(L.color)) : '#ffffff'; }
    return aciHex(Math.abs(e.color));
  }
  const ltOf = (e, ly) => { if (e.lt) return e.lt; const L = M.layers.get(ly); return L ? L.lt || 's' : 's'; };

  function arcTo(g, Mx, c, r, a0, a1, ccw, move) {
    if (isT(Mx)) { const cc = ap(Mx, c[0], c[1]); let e1 = a1; if (ccw) { while (e1 <= a0) e1 += PI2; } else { while (e1 >= a0) e1 -= PI2; } const sx = cc[0] + r * Math.cos(a0), sy = cc[1] + r * Math.sin(a0); if (move) g.moveTo(sx, sy); else g.lineTo(sx, sy); g.arc(cc[0], cc[1], r, a0, e1, !ccw); up(cc[0] - r, cc[1] - r); up(cc[0] + r, cc[1] + r); return [sx, sy, cc[0] + r * Math.cos(e1), cc[1] + r * Math.sin(e1)]; }
    let sw = ccw ? a1 - a0 : a0 - a1; while (sw <= 0) sw += PI2; if (!ccw) sw = -sw; const n = Math.max(6, Math.ceil(Math.abs(sw) / PI2 * 72)); let first, last;
    for (let i = 0; i <= n; i++) { const a = a0 + sw * i / n, p = ap(Mx, c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)); if (i === 0) { first = p; if (move) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } else g.lineTo(p[0], p[1]); up(p[0], p[1]); last = p; }
    return [first[0], first[1], last[0], last[1]];
  }
  function polyTo(g, Mx, pts, closed, snapOn) {
    const n = pts.length; if (n < 2) return; const end = closed ? n : n - 1;
    const p0 = ap(Mx, pts[0][0], pts[0][1]); g.moveTo(p0[0], p0[1]); up(p0[0], p0[1]); if (snapOn) snap(p0[0], p0[1], 1);
    let prev = p0;
    for (let i = 0; i < end; i++) {
      const A = pts[i], B = pts[(i + 1) % n], b = A[2] || 0;
      if (Math.abs(b) > 1e-9) {
        const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy); if (d < 1e-12) continue;
        const off = d / 2 * (1 - b * b) / (2 * b), mx = (A[0] + B[0]) / 2 - dy / d * off, my = (A[1] + B[1]) / 2 + dx / d * off, r = Math.abs(d / 2 * (1 + b * b) / (2 * b)), a0 = Math.atan2(A[1] - my, A[0] - mx), sw = 4 * Math.atan(b);
        const ee = arcTo(g, Mx, [mx, my], r, a0, a0 + sw, b > 0, false); prev = [ee[2], ee[3]];
        if (snapOn) snap(ee[2], ee[3], 1);
      } else { const p = ap(Mx, B[0], B[1]); if (!(closed && i === n - 1)) { g.lineTo(p[0], p[1]); up(p[0], p[1]); if (snapOn) { snap(p[0], p[1], 1); snap((prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2, 2); } prev = p; } else if (snapOn) snap((prev[0] + p0[0]) / 2, (prev[1] + p0[1]) / 2, 2); }
    }
    if (closed) g.closePath();
  }
  function spline(e) {
    if (e.fp && e.fp.length > 1) { const P = e.fp, out = []; for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]; for (let s = 0; s < 8; s++) { const t = s / 8, t2 = t * t, t3 = t2 * t; out.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3), 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3), 0]); } } out.push([P[P.length - 1][0], P[P.length - 1][1], 0]); return out; }
    const P = e.cp, k = e.knots, p = e.deg, n = P.length - 1; if (n < 1 || k.length !== n + p + 2) return P.map(q => [q[0], q[1], 0]);
    const out = [], u0 = k[p], u1 = k[n + 1], N = Math.max(24, n * 8);
    for (let s = 0; s <= N; s++) { const u = Math.min(u0 + (u1 - u0) * s / N, u1 - 1e-9); let sp = p; while (sp < n && u >= k[sp + 1]) sp++; const d = []; for (let j = 0; j <= p; j++) d.push([P[sp - p + j][0], P[sp - p + j][1]]); for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) { const i = sp - p + j, den = k[i + p - r + 1] - k[i], al = den ? (u - k[i]) / den : 0; d[j] = [(1 - al) * d[j - 1][0] + al * d[j][0], (1 - al) * d[j - 1][1] + al * d[j][1]]; } out.push([d[p][0], d[p][1], 0]); }
    return out;
  }

  function emit(e, Mx, cx) {
    const ly = ctxLayer(e, cx), L = lay(ly), col = colorOf(e, cx, ly), lc = ltOf(e, ly);
    switch (e.t) {
      case 'LINE': { const g = grp(L, col, lc).path, a = ap(Mx, e.a[0], e.a[1]), b = ap(Mx, e.b[0], e.b[1]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); up(a[0], a[1]); up(b[0], b[1]); snap(a[0], a[1], 1); snap(b[0], b[1], 1); snap((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2); break; }
      case 'POINT': { const g = grp(L, col, 's').path, a = ap(Mx, e.p[0], e.p[1]); g.moveTo(a[0], a[1]); g.lineTo(a[0], a[1]); up(a[0], a[1]); snap(a[0], a[1], 4); break; }
      case 'CIRCLE': { const g = grp(L, col, lc).path, c = ap(Mx, e.c[0], e.c[1]), k = Math.sqrt(Math.abs(Mx[0] * Mx[3] - Mx[1] * Mx[2])); if (isT(Mx)) { g.moveTo(c[0] + e.r, c[1]); g.arc(c[0], c[1], e.r, 0, PI2); up(c[0] - e.r, c[1] - e.r); up(c[0] + e.r, c[1] + e.r); } else arcTo(g, Mx, e.c, e.r, 0, PI2 - 1e-9, true, true); snap(c[0], c[1], 3); for (let q = 0; q < 4; q++) snap(c[0] + e.r * k * Math.cos(q * Math.PI / 2), c[1] + e.r * k * Math.sin(q * Math.PI / 2), 5); break; }
      case 'ARC': { const g = grp(L, col, lc).path; const ee = arcTo(g, Mx, e.c, e.r, e.a0, e.a1, true, true); const c = ap(Mx, e.c[0], e.c[1]); snap(ee[0], ee[1], 1); snap(ee[2], ee[3], 1); snap(c[0], c[1], 3); break; }
      case 'ELLIPSE': { const g = grp(L, col, lc).path, mx = e.m[0], my = e.m[1], nx = -my * e.k, ny = mx * e.k; let sw = e.p1 - e.p0; while (sw <= 0) sw += PI2; const n = Math.max(16, Math.ceil(sw / PI2 * 96)); for (let i = 0; i <= n; i++) { const t = e.p0 + sw * i / n, p = ap(Mx, e.c[0] + mx * Math.cos(t) + nx * Math.sin(t), e.c[1] + my * Math.cos(t) + ny * Math.sin(t)); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); up(p[0], p[1]); } const c = ap(Mx, e.c[0], e.c[1]); snap(c[0], c[1], 3); break; }
      case 'POLY': polyTo(grp(L, col, lc).path, Mx, e.pts, e.closed, true); break;
      case 'MESH': polyTo(grp(L, col, lc).path, Mx, e.pts, e.closed, false); break;
      case 'SPLINE': { const pts = spline(e); polyTo(grp(L, col, lc).path, Mx, pts, e.closed, false); if (pts.length) { const a = ap(Mx, pts[0][0], pts[0][1]), b = ap(Mx, pts[pts.length - 1][0], pts[pts.length - 1][1]); snap(a[0], a[1], 1); snap(b[0], b[1], 1); } break; }
      case 'SOLID': { const g = fillg(L, col), q = e.pts.map(p => ap(Mx, p[0], p[1])); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) g.lineTo(q[i][0], q[i][1]); g.closePath(); q.forEach(p => up(p[0], p[1])); break; }
      case 'HATCH': {
        const g = fillg(L, e.solid ? col : col + '!');
        for (const lp of e.loops) {
          if (lp.pts) polyTo(g, Mx, lp.pts, true, false);
          else { let started = false; for (const ed of lp.edges) { if (ed.k === 'L') { const a = ap(Mx, ed.a[0], ed.a[1]), b = ap(Mx, ed.b[0], ed.b[1]); if (!started) { g.moveTo(a[0], a[1]); started = true; } else g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); up(a[0], a[1]); up(b[0], b[1]); } else if (ed.k === 'A') { arcTo(g, Mx, ed.c, ed.r, ed.a0, ed.a1, ed.ccw, !started); started = true; } else if (ed.k === 'E') { const mx = ed.m[0], my = ed.m[1], nx = -my * ed.ratio, ny = mx * ed.ratio, a0 = ed.a0 * Math.PI / 180, a1 = ed.a1 * Math.PI / 180; let sw = a1 - a0; while (sw <= 0) sw += PI2; for (let i = 0; i <= 48; i++) { const t = a0 + sw * i / 48, p = ap(Mx, ed.c[0] + mx * Math.cos(t) + nx * Math.sin(t), ed.c[1] + my * Math.cos(t) + ny * Math.sin(t)); if (!started && i === 0) { g.moveTo(p[0], p[1]); started = true; } else g.lineTo(p[0], p[1]); up(p[0], p[1]); } } else if (ed.k === 'S') { ed.pts.forEach((q, i) => { const p = ap(Mx, q[0], q[1]); if (!started && i === 0) { g.moveTo(p[0], p[1]); started = true; } else g.lineTo(p[0], p[1]); up(p[0], p[1]); }); } } g.closePath(); }
        }
        break;
      }
      case 'TEXT': case 'MTEXT': {
        const p = ap(Mx, e.p[0], e.p[1]), k = Math.sqrt(Math.abs(Mx[0] * Mx[3] - Mx[1] * Mx[2])), rot = (e.rot || 0) + Math.atan2(Mx[1], Mx[0]), h = (e.h || 1) * k, tx = txClean(e.txt);
        L.texts.push({ x: p[0], y: p[1], h, rot, txt: tx, col, al: e.al || 0, vl: e.vl || 0, mt: e.t === 'MTEXT' ? (e.at || 1) : 0, xs: e.xs || 1 });
        const w = h * Math.min(60, tx.length) * 0.6; up(p[0], p[1]); up(p[0] + w * Math.cos(rot), p[1] + w * Math.sin(rot)); snap(p[0], p[1], 4); break;
      }
      case 'DIMU': { for (const s of dimEnts(e)) emit(s, Mx, cx); break; }
      case 'INSERT': {
        if (cx.depth > 8) break; const B = M.blocks.get(e.name); if (!B) break;
        const nc = e.nc || 1, nr = e.nr || 1; if (nc * nr > 2500) break;
        const base = mul(Sm(e.sx, e.sy), T(-B.base[0], -B.base[1])), lyr = ctxLayer(e, cx), cl = colorOf(e, cx, lyr);
        for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
          const Mi = mul(Mx, mul(T(e.p[0], e.p[1]), mul(Rm(e.rot), mul(T(c * (e.dc || 0), r * (e.dr || 0)), base))));
          const sub = { depth: cx.depth + 1, layer: lyr, col: cl };
          for (const be of B.ents) emit(be, Mi, sub);
        }
        const q = ap(Mx, e.p[0], e.p[1]); snap(q[0], q[1], 4);
        if (e.attrs) for (const a of e.attrs) emit(a, Mx, { depth: cx.depth + 1, layer: null, col: null });
        break;
      }
    }
  }
  const t0 = performance.now();
  for (const e of M.ents) {
    if (e.del) continue;
    cb = [Infinity, Infinity, -Infinity, -Infinity];
    try { emit(e, M0, { depth: 0, layer: null, col: null }); } catch (er) { }
    e.bb = cb; if (isFinite(cb[0]) && isFinite(cb[2])) { R.ents.push(e); R.n++; }
  }
  R.ms = performance.now() - t0;
  const bs = R.ents.map(e => e.bb);
  if (bs.length) {
    const q = (f, p) => { const a = bs.map(f).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.floor(a.length * p)))]; };
    const mn = (f) => bs.reduce((m, b) => Math.min(m, f(b)), Infinity), mxx = (f) => bs.reduce((m, b) => Math.max(m, f(b)), -Infinity);
    R.bbAll = [mn(b => b[0]), mn(b => b[1]), mxx(b => b[2]), mxx(b => b[3])];
    R.bb = bs.length > 40 ? [q(b => b[0], 0.01), q(b => b[1], 0.01), q(b => b[2], 0.99), q(b => b[3], 0.99)] : R.bbAll;
  } else { R.bb = [-10, -10, 10, 10]; R.bbAll = R.bb; }
  return R;
}

/* فهرس الإمساك */
export function snapIndex(R) {
  const S = R.snap, n = S.x.length, w = Math.max(1e-9, (R.bb[2] - R.bb[0]) / 300), idx = new Map();
  for (let i = 0; i < n; i++) { const k = Math.floor(S.x[i] / w) * 100003 + Math.floor(S.y[i] / w); let a = idx.get(k); if (!a) idx.set(k, a = []); a.push(i); }
  return { idx, w };
}
export function nearestSnap(R, SI, x, y, rad, allow) {
  const S = R.snap, w = SI.w, cx = Math.floor(x / w), cy = Math.floor(y / w), nr = Math.min(40, Math.ceil(rad / w)); let best = null, bd = rad * rad;
  for (let i = -nr; i <= nr; i++) for (let j = -nr; j <= nr; j++) { const a = SI.idx.get((cx + i) * 100003 + (cy + j)); if (!a) continue; for (const k of a) { if (allow && !allow[S.t[k]]) continue; const dx = S.x[k] - x, dy = S.y[k] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { x: S.x[k], y: S.y[k], t: S.t[k] }; } } }
  return best;
}
const dseg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
/* اختيار كائن عند نقطة (إحداثيات مزاحة) */
export function pick(R, x, y, tol) {
  const o = R.org; let best = null, bd = Infinity;
  for (const e of R.ents) {
    if (R.layers.get(e.layer) && !R.layers.get(e.layer).on) continue;
    const b = e.bb; if (x < b[0] - tol || x > b[2] + tol || y < b[1] - tol || y > b[3] + tol) continue;
    let d = Infinity; const X = x + o[0], Y = y + o[1];
    if (e.t === 'LINE') d = dseg(X, Y, e.a[0], e.a[1], e.b[0], e.b[1]);
    else if (e.t === 'CIRCLE') d = Math.abs(Math.hypot(X - e.c[0], Y - e.c[1]) - e.r);
    else if (e.t === 'ARC') { let a = Math.atan2(Y - e.c[1], X - e.c[0]); const s = e.a0; let en = e.a1; while (en < s) en += PI2; while (a < s) a += PI2; d = a <= en ? Math.abs(Math.hypot(X - e.c[0], Y - e.c[1]) - e.r) : Math.min(Math.hypot(X - e.c[0] - e.r * Math.cos(s), Y - e.c[1] - e.r * Math.sin(s)), Math.hypot(X - e.c[0] - e.r * Math.cos(en), Y - e.c[1] - e.r * Math.sin(en))); }
    else if (e.t === 'POLY' || e.t === 'MESH') { const p = e.pts, n = p.length; for (let i = 0; i < (e.closed ? n : n - 1); i++) { const A = p[i], B = p[(i + 1) % n]; d = Math.min(d, dseg(X, Y, A[0], A[1], B[0], B[1])); } }
    else d = tol * 0.9;
    if (d <= tol && d < bd) { bd = d; best = e; }
  }
  return best;
}
export { mul, ap };
