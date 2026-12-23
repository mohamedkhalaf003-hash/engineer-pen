/* حفظ DXF: بيعدّل نص الملف الأصلي (يشيل المحذوف، ويضيف الجديد قبل نهاية ENTITIES) + تصدير PDF */
import { dimEnts } from './geom.js';
const esc = s => String(s).replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
const num = v => { const s = (+v).toFixed(6); return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s; };

export function entLines(e, h, mk) {
  const o = [];
  const head = (type, sub) => { o.push('0', type); if (h) o.push('5', h()); if (mk) o.push('100', 'AcDbEntity'); o.push('8', e.layer || '0'); if (e.color != null && e.color !== 256) o.push('62', String(e.color)); if (mk && sub) o.push('100', sub); };
  switch (e.t) {
    case 'LINE': head('LINE', 'AcDbLine'); o.push('10', num(e.a[0]), '20', num(e.a[1]), '30', '0', '11', num(e.b[0]), '21', num(e.b[1]), '31', '0'); break;
    case 'POLY': head('LWPOLYLINE', 'AcDbPolyline'); o.push('90', String(e.pts.length), '70', e.closed ? '1' : '0'); for (const p of e.pts) { o.push('10', num(p[0]), '20', num(p[1])); if (p[2]) o.push('42', num(p[2])); } break;
    case 'CIRCLE': head('CIRCLE', 'AcDbCircle'); o.push('10', num(e.c[0]), '20', num(e.c[1]), '30', '0', '40', num(e.r)); break;
    case 'ARC': head('ARC', 'AcDbCircle'); o.push('10', num(e.c[0]), '20', num(e.c[1]), '30', '0', '40', num(e.r)); if (mk) o.push('100', 'AcDbArc'); o.push('50', num(e.a0 * 180 / Math.PI), '51', num(e.a1 * 180 / Math.PI)); break;
    case 'INSERT': head('INSERT', 'AcDbBlockReference'); o.push('2', e.name, '10', num(e.p[0]), '20', num(e.p[1]), '30', '0'); if ((e.sx || 1) !== 1 || (e.sy || 1) !== 1) o.push('41', num(e.sx || 1), '42', num(e.sy || 1), '43', num(Math.abs(e.sx || 1))); if (e.rot) o.push('50', num(e.rot * 180 / Math.PI)); if ((e.nc || 1) > 1 || (e.nr || 1) > 1) o.push('70', String(e.nc || 1), '71', String(e.nr || 1), '44', num(e.dc || 0), '45', num(e.dr || 0)); break;
    case 'TEXT': head('TEXT', 'AcDbText'); o.push('10', num(e.p[0]), '20', num(e.p[1]), '30', '0', '40', num(e.h), '1', esc(e.txt), '50', num((e.rot || 0) * 180 / Math.PI)); if (e.al || e.vl) o.push('72', String(e.al || 0), '11', num(e.p[0]), '21', num(e.p[1]), '31', '0'); if (mk) o.push('100', 'AcDbText'); if (e.vl) o.push('73', String(e.vl)); break;
    case 'DIMU': for (const s of dimEnts(e)) o.push(...entLines(s, h, mk)); break;
  }
  return o;
}

export function saveDxf(M, user) {
  const L = M.lines.slice(), ver = (M.hdr['$ACADVER'] || 'AC1009'), mk = ver >= 'AC1015';
  let max = 0; for (let i = 0; i < L.length - 1; i += 2) if (L[i].trim() === '5') { const v = parseInt(L[i + 1], 16); if (v > max) max = v; }
  let hn = max; const h = mk ? () => (++hn).toString(16).toUpperCase() : null;
  const add = []; for (const e of user) add.push(...entLines(e, h, mk));
  /* لازم ندخل قبل الحذف علشان الأرقام تفضل صح */
  const at = M.entRange[1]; if (add.length && at > 0) L.splice(at, 0, ...add);
  const dels = M.ents.filter(e => e.del && e.src).map(e => e.src).sort((a, b) => b[0] - a[0]);
  for (const [s, en] of dels) L.splice(s, en - s);
  if (mk && hn > max) { for (let i = 0; i < L.length - 3; i += 2) if (L[i].trim() === '9' && L[i + 1].trim() === '$HANDSEED') { L[i + 3] = (hn + 1).toString(16).toUpperCase(); break; } }
  return encode(L.join('\r\n') + '\r\n', ver >= 'AC1021' ? '' : (M.hdr['$DWGCODEPAGE'] || ''));
}
const CP = { ANSI_1256: 'windows-1256', ANSI_1252: 'windows-1252', ANSI_1251: 'windows-1251', ANSI_1253: 'windows-1253', ANSI_1254: 'windows-1254', ANSI_1250: 'windows-1250' };
export const labelOf = cp => CP[String(cp || '').toUpperCase()] || 'utf-8';
function encode(txt, cp) {
  const lab = CP[String(cp || '').toUpperCase()];
  if (!lab) return new TextEncoder().encode(txt);
  const map = new Map(); const d = new TextDecoder(lab); for (let b = 128; b < 256; b++) map.set(d.decode(new Uint8Array([b])), b);
  const out = new Uint8Array(txt.length * 1.1 + 16); let n = 0;
  for (const ch of txt) { const c = ch.codePointAt(0); if (n + 6 > out.length) break; if (c < 128) out[n++] = c; else if (map.has(ch)) out[n++] = map.get(ch); else { const s = '\\U+' + c.toString(16).toUpperCase().padStart(4, '0'); for (let i = 0; i < s.length; i++) out[n++] = s.charCodeAt(i); } }
  return out.slice(0, n);
}

/* PDF بصفحة واحدة: صورة JPEG عالية الدقة */
export function makePdf(jpeg, iw, ih, pw, ph) {
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const push = u => { parts.push(u); len += u.length; };
  const str = s => push(enc.encode(s));
  const obj = (n, body) => { off[n] = len; str(n + ' 0 obj\n' + body + '\nendobj\n'); };
  str('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  off[4] = len; str(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); str('\nendstream\nendobj\n');
  const cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`; obj(5, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
  const xr = len; str('xref\n0 6\n0000000000 65535 f \n'); for (let i = 1; i <= 5; i++) str(String(off[i]).padStart(10, '0') + ' 00000 n \n');
  str(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`);
  const out = new Uint8Array(len); let p = 0; for (const u of parts) { out.set(u, p); p += u.length; } return out;
}
