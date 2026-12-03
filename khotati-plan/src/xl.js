import * as XLSX from 'xlsx';
const dt = v => { if (typeof v === 'number' && v > 30000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); } return v; };
const dash = v => { v = v == null ? '' : String(v).trim(); return v === '—' || v === '-' ? '' : v; };

const AR = s => String(s == null ? '' : s).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const tmv = (h, m, ap) => { h = +h; m = +m || 0; if (ap === 'م' && h < 12) h += 12; if (ap === 'ص' && h === 12) h = 0; return h * 60 + m; };
/** "5:00 – 5:10 ص" / "10:15 ص – 12:00 م" / "4:50 ص" → [من, إلى] بالدقائق */
export function parseSpan(x) {
  const re = /(\d{1,2})(?::(\d{2}))?\s*([صم])?/g, t = AR(x).split(/[–—-]/).map(z => { const m = /(\d{1,2})(?::(\d{2}))?\s*([صم])?/.exec(z); return m ? { h: m[1], m: m[2], ap: m[3] } : null; }).filter(Boolean);
  if (!t.length) return null;
  if (t.length === 1) return [tmv(t[0].h, t[0].m, t[0].ap), null];
  const ap2 = t[1].ap; let a = tmv(t[0].h, t[0].m, t[0].ap || ap2); const b = tmv(t[1].h, t[1].m, ap2);
  if (!t[0].ap && a > b) a = tmv(t[0].h, t[0].m, ap2 === 'م' ? 'ص' : 'م');
  if (a > b && b < 6 * 60) return [a, b + 1440];
  return [a, b];
}
const NAKEY = [[/التخصص/, 'fnl'], [/جدولة/, 'post'], [/Revit/i, 'revit'], [/شغل خاص/, 'priv'], [/العلم/, 'sharia'], [/التفريغ/, 'taf'], [/تلخيص/, 'sum'], [/الإدارة|PMP/, 'pmp'], [/مشي صباحي/, 'walk_m'], [/^مشي/, 'walk'], [/أذكار الصباح/, 'adhkar_m'], [/أذكار المساء/, 'adhkar_e'], [/الضحى/, 'duha'], [/ورد/, 'quran'], [/الحفظ/, 'hifz'], [/قيام/, 'qiyam'], [/النوافل/, 'nawafil'], [/تسجيل/, 'rec']];
const DN = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
/** الخطة بالساعة + جدول الأسبوع + مصفوفة «غير مطلوب» (التخطيط الجديد). يرجع null لو الملف بالتخطيط القديم. */
export function parseHourly(wb) {
  const rows = n => { const ws = wb.Sheets[n]; return ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) : null; };
  const wk = rows('الخطة الأسبوعية'); if (!wk) return null;
  const hi = wk.findIndex(r => r[0] === 'الوقت' && r[1] === 'البند'); if (hi < 0) return null;
  const wi = wk.findIndex(r => r[0] === 'اليوم'), out = {};
  if (wi >= 0) out.wk = { heads: wk[wi].slice(1, 9).map(x => String(x || '')), rows: wk.slice(wi + 1, wi + 8).map(r => r.slice(0, 9).map(x => x == null ? '' : String(x))) };
  out.hourly = []; out.fri = '';
  for (let i = hi + 1; i < wk.length; i++) { const r = wk[i]; if (r[0] === 'الجمعة') { out.fri = String(r[2] || ''); break; } if (r[0] === 'الإجمالي') break; const sp = parseSpan(r[0]); if (!sp || !r[1]) continue; out.hourly.push({ f: sp[0], t: sp[1], n: String(r[1]), d: r[2] == null || r[2] === '—' ? '' : String(r[2]) }); }
  const tr = rows('المتابعة اليومية');
  if (tr) { const h = tr.findIndex(r => r[0] === 'اليوم'); if (h >= 0) { const keys = tr[h].map(c => { const k = NAKEY.find(q => q[0].test(String(c || ''))); return k ? k[1] : null; }); out.na = DN.map(d => { const r = tr.slice(h + 1, h + 9).find(x => x[0] === d) || [], o = {}; r.forEach((c, i) => { if (c === 'غير مطلوب' && keys[i]) o[keys[i]] = 1; }); return o; }); } }
  return out.hourly.length > 10 ? out : null;
}
/** يحوّل ملف الإكسل إلى بيانات الخطة. ما لم يوجد في الملف يبقى كما هو في `old`. */
export function parseWorkbook(buf, old) {
  const wb = XLSX.read(buf, { type: 'array' });
  const rows = n => { const ws = wb.Sheets[n]; return ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) : null; };
  const out = { ...old }, found = [];
  const wk = rows('الخطة الأسبوعية');
  const hh0 = parseHourly(wb);
  if (hh0 && hh0.wk) { out.plan = hh0.wk.rows.map(r => ({ fnl: dash(r[3]).replace(/\s*\+?\s*إنهاء.*$/, '').replace(/\s*\+\s*$/, ''), priv: dash(r[4]), sharia: dash(String(r[5]).replace(/^[\d:–\s-]+[صم]?\s*/, '')), taf: dash(r[6]), gym: dash(r[7]), content: dash(r[8]), s1: dash(r[2]), s2: dash(r[1]) })); found.push('الخطة الأسبوعية'); }
  else if (wk && wk.length >= 10) { const p = wk.slice(3, 10).map(r => ({ fnl: dash(r[1]), priv: dash(r[3]), sharia: dash(r[4]), gym: dash(String(r[6] || '').replace(/^بعد الدوام\s*/, '')), content: dash(r[7]), s1: dash(r[8]), s2: dash(r[9]) })); if (p.length === 7 && p[0].gym) { out.plan = p; found.push('الخطة الأسبوعية'); } }
  const b = rows('الكتب الشرعية');
  if (b) { out.books = b.slice(3).filter(r => r[0]).map(r => ({ day: r[0], branch: r[1], book: r[2], author: r[3], why: r[4], weeks: r[5], goal: r[6], next: r[7] })); found.push('الكتب الشرعية'); }
  const c = rows('خطة المحتوى');
  if (c) {
    out.series = c.filter(r => Number.isInteger(r[5])).map(r => ({ day: r[0], file: r[1], name: r[2], do: r[3], dont: r[4], target: r[5] }));
    out.rules = c.filter(r => r[0] === 'افعل' || r[0] === 'لا تفعل').map(r => ({ k: r[0], t: r[1] })); found.push('خطة المحتوى');
  }
  const s = (wb.SheetNames.filter(n => /^الجدول الزمني/.test(n)).map(rows)[0]);
  if (s) {
    out.weeks = s.filter(r => Number.isInteger(r[0])).map(r => ({ n: r[0], frm: dt(r[1]), to: dt(r[2]), ram: !!r[3], sat: r[4], sun: r[5], mon: r[6], tue: r[7], wed: r[8], thu: r[9], taf: r[10], content: r[11], name: r[12] ?? null }));
    out.batches = s.filter(r => r[0] && String(r[0]).startsWith('الكتيب')).map(r => ({ n: r[0], series: r[1], lec: String(r[2]), weeks: String(r[3]), suggest: dt(r[4]), name: r[5] || '' }));
    if (s[1]) out.meta = { start: dt(s[1][1]), end: dt(s[1][3]), rs: dt(s[1][5]), re: dt(s[1][7]) };
    found.push('الجدول الزمني');
  }
  const hh = parseHourly(wb); if (hh) { Object.assign(out, hh); found.push('الخطة بالساعة'); }
  if (!found.length) throw new Error('الملف لا يشبه ملف الخطة');
  out.books = out.books || []; out.weeks = out.weeks || [];
  return { data: out, found };
}
