/* تجهيز الـDXF الطالع من LibreDWG: (1) رقم الإصدار ما يزيدش عن الإصدار المطلوب (أقصى حاجة 2013 = AC1027)
   (2) شيل العناصر المكسورة اللي بتخلّي أوتوكاد يطلب «Recover»: XRECORD مالكه مش موجود، ومداخل القواميس اللي بتشاور على عنصر مش موجود. */
export const VER = { AC1009: 'R12', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018' };
export const TARGETS = { 2007: 'AC1021', 2010: 'AC1024', 2013: 'AC1027' };
const verOf = t => { const m = /\$ACADVER\s*\r?\n\s*1\s*\r?\n(AC\d{4})/.exec(t.length > 400000 ? t.slice(0, 400000) : t); return m ? m[1] : null; };
export function fixDxf(u8, target) {
  const head = new TextDecoder('latin1').decode(u8.subarray(0, Math.min(u8.length, 400000))), src = verOf(head);
  const info = { src: src ? VER[src] || src : '؟', out: src ? VER[src] || src : '؟', cleaned: 0 };
  if (!src || src < 'AC1021') return { bytes: u8, info };            /* 2000/2004: ASCII قديم — سيبه زي ما هو (أقل من 2013 أصلًا) */
  let t = new TextDecoder('utf-8').decode(u8), tgt = TARGETS[target] || 'AC1027'; if (tgt > 'AC1027') tgt = 'AC1027';
  if (src > tgt) { t = t.replace(/(\$ACADVER\s*\r?\n\s*1\s*\r?\n)AC\d{4}/, '$1' + tgt); info.out = VER[tgt]; }
  /* كل الـhandles الموجودة */
  const H = new Set(); const re = /\r?\n\s*(?:5|105)\r?\n([0-9A-Fa-f]+)(?=\r?\n)/g; let m; while ((m = re.exec(t))) H.add(m[1].toUpperCase());
  const s0 = t.search(/\r?\n\s*0\r?\n\s*SECTION\r?\n\s*2\r?\nOBJECTS\r?\n/); if (s0 < 0) return { bytes: new TextEncoder().encode(t), info };
  const em = /\r?\n\s*0\r?\nENDSEC/g; em.lastIndex = s0 + 20; const emr = em.exec(t); if (!emr) return { bytes: new TextEncoder().encode(t), info }; const e0 = emr.index, body = t.slice(s0, e0), nl = body.includes('\r\n') ? '\r\n' : '\n';
  const lines = body.split(/\r?\n/); let drop = 0, ent = 0; const outL = [''];   /* lines[0] = '' (سطر فاضي قبل أول كود) */
  const objs = []; for (let i = 1; i + 1 < lines.length; i += 2) { if (lines[i].trim() === '0' || !objs.length) objs.push([]); objs[objs.length - 1].push([lines[i], lines[i + 1]]); }
  for (const g of objs) {
    const ty = (g[0][1] || '').trim();
    if (ty === 'XRECORD' || ty === 'DICTIONARY') {
      let depth = 0, owner = null; for (const [c, v] of g) { const k = c.trim(); if (k === '102') depth += v.trim().startsWith('{') ? 1 : -1; else if (k === '330' && depth === 0) { owner = v.trim().toUpperCase(); break; } }
      if (ty === 'XRECORD' && owner && owner !== '0' && !H.has(owner)) { drop++; continue; }
      if (ty === 'DICTIONARY') {
        const keep = []; for (let i = 0; i < g.length; i++) { const nx = g[i + 1]; if (g[i][0].trim() === '3' && nx && (nx[0].trim() === '350' || nx[0].trim() === '360') && nx[1].trim() !== '0' && !H.has(nx[1].trim().toUpperCase())) { i++; ent++; continue; } keep.push(g[i]); }
        for (const [c, v] of keep) outL.push(c, v); continue;
      }
    }
    for (const [c, v] of g) outL.push(c, v);
  }
  if (lines.length % 2 === 0) outL.push(lines[lines.length - 1]);
  info.cleaned = drop + ent;
  t = t.slice(0, s0) + outL.join(nl) + t.slice(e0); return { bytes: new TextEncoder().encode(t), info };
}
