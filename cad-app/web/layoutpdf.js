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

/* ---------- صفحات الـLayouts ---------- */
const mulM = (P, Q) => [P[0] * Q[0] + P[2] * Q[1], P[1] * Q[0] + P[3] * Q[1], P[0] * Q[2] + P[2] * Q[3], P[1] * Q[2] + P[3] * Q[3], P[0] * Q[4] + P[2] * Q[5] + P[4], P[1] * Q[4] + P[3] * Q[5] + P[5]];
const rotM = a => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
const yield_ = () => new Promise(r => setTimeout(r, 0));

/* يرجّع: [{name, canvas, pxW, pxH, mmW, mmH}] — opts: {dpi, scope:'layouts'|'model'|'all', cap} */
export async function renderPages(M, Rm, opts, progress) {
  const dpi = opts.dpi || 150, cap = opts.cap || 14e6, pages = []; const scope = opts.scope || 'layouts';
  const mkCanvas = (mmW, mmH, aspect) => {
    let pxW = Math.round(mmW / 25.4 * dpi), pxH = Math.round(pxW * aspect); if (pxW * pxH > cap) { const f = Math.sqrt(cap / (pxW * pxH)); pxW = Math.round(pxW * f); pxH = Math.round(pxH * f); }
    const c = document.createElement('canvas'); c.width = pxW; c.height = pxH; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, pxW, pxH); return { c, g, pxW, pxH };
  };
  const lw = Math.max(1.2, dpi / 85);
  const layouts = scope === 'model' ? [] : M.layouts;
  let i = 0; const total = layouts.length + (scope === 'layouts' && layouts.length ? 0 : 1);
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
      drawR(g, Rm, mulM(T0, mulM(S0, mulM(Rt, Tc))), { ...base, skip }); g.restore();
    }
    drawR(g, RP, MP, base);
    g.setTransform(1, 0, 0, 1, 0, 0); pages.push({ name: lay.name, canvas: c, pxW, pxH, mmW, mmH });
  }
  if (scope === 'model' || scope === 'all' || !layouts.length) {
    if (Rm) {
      progress && progress('الصفحة ' + (++i) + ' من ' + total + ': Model'); await yield_();
      const b = Rm.bb, pw = (b[2] - b[0]) * 0.04, ph = (b[3] - b[1]) * 0.04, reg = [b[0] - pw, b[1] - ph, b[2] + pw, b[3] + ph], rw = reg[2] - reg[0], rh = reg[3] - reg[1];
      const mmW = rw >= rh ? 420 : 297, mmH = rw >= rh ? 297 : 420, { c, g, pxW, pxH } = mkCanvas(mmW, mmH, mmH / mmW), mg = Math.round(pxW * 0.03);
      const s = Math.min((pxW - 2 * mg) / rw, (pxH - 2 * mg) / rh), cx = (reg[0] + reg[2]) / 2, cy = (reg[1] + reg[3]) / 2;
      drawR(g, Rm, [s, 0, 0, -s, pxW / 2 - cx * s, pxH / 2 + cy * s], { print: true, lw, W: pxW, H: pxH });
      g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = '#000'; g.lineWidth = Math.max(2, dpi / 60); g.strokeRect(mg / 2, mg / 2, pxW - mg, pxH - mg);
      const mp = { name: 'Model', canvas: c, pxW, pxH, mmW, mmH }; if (scope === 'all') pages.unshift(mp); else pages.push(mp);
    }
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
