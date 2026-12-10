/* تجهيز الـDXF الطالع من LibreDWG عشان أوتوكاد يفتحه مباشرة:
   1) الإصدار ما يزيدش عن المطلوب (أقصى حاجة 2013)
   2) شيل العناصر اللي LibreDWG بيكتبها ناقصة وبتعلّق أوتوكاد: OLE2FRAME، TABLEGEOMETRY، الـthumbnail
   3) الجدول ACAD_TABLE يتحوّل لـINSERT على البلوك الجاهز بتاعه (نفس الشكل)
   4) شيل أي كائن في OBJECTS مالكه أو مدخل القاموس بتاعه مش موجود
   5) ظبط حدود الرسم (EXTMIN/EXTMAX) والـVPORT عشان الشاشة ما تفتحش سودا */
export const VER = { AC1009: 'R12', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' };
export const TARGETS = { 2007: 'AC1021', 2010: 'AC1024', 2013: 'AC1027' };
const BAD = new Set(['OLE2FRAME', 'TABLEGEOMETRY']);
export function fixDxf(u8, target) {
  const t = new TextDecoder('utf-8').decode(u8), nl = t.includes('\r\n') ? '\r\n' : '\n';
  const lines = t.split(/\r?\n/); if (lines[lines.length - 1] === '') lines.pop();
  const n = lines.length >> 1; const C = new Array(n), V = new Array(n);
  for (let i = 0; i < n; i++) { C[i] = lines[2 * i].trim(); V[i] = lines[2 * i + 1]; }
  /* الإصدار */
  let src = null; for (let i = 0; i < Math.min(n, 3000); i++) if (C[i] === '9' && V[i].trim() === '$ACADVER') { src = V[i + 1].trim(); break; }
  const info = { src: src ? VER[src] || src : '؟', out: src ? VER[src] || src : '؟', cleaned: 0 };
  if (!src || src < 'AC1021') return { bytes: u8, info };
  let tgt = TARGETS[target] || 'AC1027'; if (tgt > 'AC1027') tgt = 'AC1027';
  if (src > tgt) { for (let i = 0; i < Math.min(n, 3000); i++) if (C[i] === '9' && V[i].trim() === '$ACADVER') { V[i + 1] = tgt; info.out = VER[tgt]; break; } }
  /* قسّم لأقسام وكائنات */
  const secs = []; let i = 0;
  while (i < n) {
    if (C[i] === '0' && V[i].trim() === 'SECTION') {
      const name = V[i + 1].trim(); let j = i + 2; while (j < n && !(C[j] === '0' && V[j].trim() === 'ENDSEC')) j++;
      secs.push({ name, a: i + 2, b: j }); i = j + 1;
    } else i++;
  }
  const objsOf = s => { const o = []; let cur = null; for (let k = s.a; k < s.b; k++) { if (C[k] === '0') { cur = []; o.push(cur); } if (cur) cur.push([C[k], V[k]]); } return o; };
  const typeOf = o => o[0][1].trim();
  const body = {}; for (const s of secs) if (s.name !== 'HEADER' || true) body[s.name] = s.name === 'HEADER' ? null : objsOf(s);
  /* 3+2: جداول و OLE */
  let cleaned = 0;
  const fixEnts = list => list.flatMap(o => {
    const ty = typeOf(o);
    if (BAD.has(ty)) { cleaned++; return []; }
    if (ty === 'ACAD_TABLE') {
      const out = [['0', 'INSERT']]; let sub = '', pos = false, nm = false;
      for (let k = 1; k < o.length; k++) {
        const [c, v] = o[k];
        if (c === '100') { sub = v.trim(); if (sub === 'AcDbTable') break; out.push([c, v]); continue; }
        if (c === '102') { while (k < o.length && !(o[k][0] === '102' && o[k][1].trim() === '}')) k++; continue; }
        if (sub === 'AcDbBlockReference') { if (c === '2' && !nm) { out.push([c, v]); nm = true; } else if (['10', '20', '30'].includes(c) && !pos) { out.push([c, v]); if (c === '30') pos = true; } }
        else if (['5', '330', '67', '8', '6', '62', '370', '48', '60'].includes(c) && sub !== 'AcDbBlockReference') out.push([c, v]);
      }
      if (!nm) { cleaned++; return []; }
      /* لو الـ100 AcDbBlockReference اتحذف خلاصة: لازم نضمنه */
      if (!out.some(x => x[0] === '100' && x[1].trim() === 'AcDbBlockReference')) { const at = out.findIndex(x => x[0] === '2'); out.splice(at, 0, ['100', 'AcDbBlockReference']); }
      cleaned++; return [out];
    }
    return [o];
  });
  if (body.ENTITIES) body.ENTITIES = fixEnts(body.ENTITIES);
  if (body.BLOCKS) body.BLOCKS = fixEnts(body.BLOCKS);
  /* handles كلها */
  const H = new Set(); const addH = list => { for (const o of list) for (const [c, v] of o) if (c === '5' || c === '105') { H.add(v.trim().toUpperCase()); break; } };
  for (const k of ['TABLES', 'BLOCKS', 'ENTITIES', 'OBJECTS']) if (body[k]) addH(body[k]);
  /* 4: OBJECTS */
  const ownerOf = o => { let d = 0; for (const [c, v] of o) { if (c === '102') d += v.trim().startsWith('{') ? 1 : -1; else if (c === '330' && d === 0) return v.trim().toUpperCase(); } return null; };
  if (body.OBJECTS) {
    for (let pass = 0; pass < 6; pass++) {
      let ch = false; const keep = [];
      for (const o of body.OBJECTS) {
        const ow = ownerOf(o);
        if (BAD.has(typeOf(o)) || (ow && ow !== '0' && !H.has(ow))) { for (const [c, v] of o) if (c === '5') H.delete(v.trim().toUpperCase()); cleaned++; ch = true; continue; }
        keep.push(o);
      }
      body.OBJECTS = keep; if (!ch) break;
    }
    body.OBJECTS = body.OBJECTS.map(o => {
      const ty = typeOf(o); if (ty !== 'DICTIONARY') return o;
      const out = []; for (let k = 0; k < o.length; k++) { const nx = o[k + 1]; if (o[k][0] === '3' && nx && (nx[0] === '350' || nx[0] === '360') && nx[1].trim() !== '0' && !H.has(nx[1].trim().toUpperCase())) { k++; cleaned++; continue; } out.push(o[k]); }
      return out;
    });
  }
  /* 5: الحدود */
  const num = s => parseFloat(s), ok = x => isFinite(x) && Math.abs(x) < 1e9;
  let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30;
  for (const o of body.ENTITIES || []) { const ty = typeOf(o); if (ty === 'VIEWPORT') continue; let px = null; for (const [c, v] of o) { if (c === '10') px = num(v); else if (c === '20' && px !== null) { const py = num(v); if (ok(px) && ok(py)) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; } px = null; } } }
  const good = x1 >= x0 && y1 >= y0;
  for (let k = 0; good && k < n && !(C[k] === '0' && V[k].trim() === 'ENDSEC'); k++) {
    if (C[k] === '9' && (V[k].trim() === '$EXTMIN' || V[k].trim() === '$EXTMAX')) { const mn = V[k].trim() === '$EXTMIN'; for (let q = k + 1; q < k + 4; q++) { if (C[q] === '10') V[q] = String(mn ? x0 : x1); if (C[q] === '20') V[q] = String(mn ? y0 : y1); if (C[q] === '30') V[q] = '0'; } }
  }
  if (good && body.TABLES) for (const o of body.TABLES) if (typeOf(o) === 'VPORT' && o.some(([c, v]) => c === '2' && v.trim().toUpperCase() === '*ACTIVE')) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, h = Math.max((y1 - y0) * 1.1, 1);
    let ix = 0; for (const p of o) { if (p[0] === '12') p[1] = String(cx); else if (p[0] === '22') p[1] = String(cy); else if (p[0] === '40') p[1] = String(h); }
  }
  info.cleaned = cleaned;
  /* اكتب من جديد (من غير THUMBNAILIMAGE) */
  const out = []; const push = (c, v) => { out.push(c.length < 3 ? c.padStart(3, ' ') : c, v); };
  /* HEADER و CLASSES و باقي الأقسام زي ما هي */
  let pos = 0; const raw = (a, b) => { for (let k = a; k < b; k++) out.push(lines[2 * k], V[k]); };
  for (const s of secs) {
    raw(pos, s.a); pos = s.b;
    if (s.name === 'THUMBNAILIMAGE') { out.length -= 4; /* شيل 0 SECTION + اسمه */ pos = s.b + 1; /* اتخطّى ENDSEC */ continue; }
    if (body[s.name]) { for (const o of body[s.name]) for (const [c, v] of o) { out.push(c.length < 3 ? c.padStart(3, ' ') : c, v); } }
    else raw(s.a, s.b);
  }
  raw(pos, n);
  return { bytes: new TextEncoder().encode(out.join(nl) + nl), info };
}
