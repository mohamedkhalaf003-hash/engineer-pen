import { Capacitor, registerPlugin } from '@capacitor/core';
import { appFolder } from '../../common/appfolder.js';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { hifzOpen } from './hifz.js';
import { openIslam, tafsirOpen, listenOpen } from './islam.js';
import { TJ, rulesOf, lineRules, pageRules } from './tajweed.js';
import { Browser } from '@capacitor/browser';
import DATA_FULL from './data.json';
import { isOwner } from '../../common/owner.js';
const OWN = isOwner('khotati', 'khotati_v1');
const DATA0 = OWN ? DATA_FULL : { books: [], series: [], rules: [], weeks: [], batches: [], meta: { start: '', end: '', rs: '', re: '' }, plan: Array.from({ length: 7 }, () => ({})), wk: { heads: [], rows: [] }, hourly: [], fri: '', na: Array.from({ length: 7 }, () => ({})) };
import { CITIES, times as ptimes } from './prayer.js';
import { parseWorkbook, parseSpan } from './xl.js';
import * as pdfjs from 'pdfjs-dist/build/pdf.min.mjs';
import workerText from './worker.js';
import ADK from './adhkar.json';
import DHK from './dhikr100.json';
let _pw = 0; const pdfInit = () => { if (!_pw) { pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' })); _pw = 1; } };
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';
async function readPdf(buf) {
  pdfInit(); const pdf = await pdfjs.getDocument({ data: buf, useSystemFonts: true, disableFontFace: true }).promise, pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent(), rows = [];
    tc.items.forEach(it => { if (!it.str.trim()) return; const y = Math.round(it.transform[5] / 3); let r = rows.find(q => q.y === y); if (!r) rows.push(r = { y, a: [] }); r.a.push({ x: it.transform[4], s: it.str }); });
    pages.push(rows.sort((a, b) => b.y - a.y).map(r => r.a.sort((a, b) => a.x - b.x).map(z => z.s).join(' ').replace(/\s+/g, ' ').trim()).join('\n'));
  }
  return pages;
}
function pdfRows(pages) {
  const out = [], re = /(\d{1,2})[:.](\d{2})\s*([صم])?\s*[-–—~إلىالي]+\s*(\d{1,2})[:.](\d{2})\s*([صم])?/;
  const cv = (h, m, ap, ref) => { h = +h; m = +m; if (ap === 'م' && h < 12) h += 12; if (ap === 'ص' && h === 12) h = 0; if (!ap && ref != null && h < 12 && h * 60 + m < ref) h += 12; return h * 60 + m; };
  normD(pages.join('\n')).split('\n').forEach(l => { const m = re.exec(l); if (!m) return; const f = cv(m[1], m[2], m[3]), e = cv(m[4], m[5], m[6] || m[3], f); const t = l.replace(re, '').replace(/^[\s:\-–—|•*.]+|[\s:\-–—|•*.]+$/g, '').trim(); if (t && e > f && e <= 1440) out.push({ from: f, to: e, t: t.slice(0, 80) }); });
  return out;
}
const hk = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const itemOf = r => r.pdf ? { k: r.k, ic: r.ic || '📄', t: r.t, plan: () => '' } : ITEMS.find(x => x.k === r.k);

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const WK = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu'];
const dIdx = d => (d.getDay() + 1) % 7;
const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const LOC = 'ar-u-ca-gregory-nu-latn';
const fmt = d => d.toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
const fmtL = d => d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HJ = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const HJS = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric' });
const hij = d => { try { return HJ.format(d).replace(/\s*هـ$/, '') + ' هـ'; } catch (e) { return ''; } };
const hijD = d => { try { return HJS.format(d); } catch (e) { return ''; } };
const hm = d => d.toLocaleTimeString('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true });
const place = () => S.set.lat != null && S.set.city === 'gps' ? ['موقعي', S.set.lat, S.set.lng] : (CITIES[S.set.city] || CITIES.riyadh);
const prayers = d => { const [, la, ln] = place(); const t = ptimes(d, la, ln); return [['الفجر', t.fajr], ['الشروق', t.sunrise], ['الظهر', t.dhuhr], ['العصر', t.asr], ['المغرب', t.maghrib], ['العشاء', t.isha]]; };
const ST = ['تم', 'جزئي', 'لم يتم'];
const tsync = (k, on) => { const t = S.track[cur] = S.track[cur] || { s: {}, n: '' }; t.s = t.s || {}; if (on) t.s[k] = ST[0]; else delete t.s[k]; };
const SC = { 'تم': 100, 'جزئي': 50 };
const rate = p => p >= 80 ? 'ممتاز' : p >= 50 ? 'جيد' : 'يحتاج ضبط';
const rcls = p => p >= 80 ? 'g' : p >= 50 ? 'y' : 'r';

/* ---------- state ---------- */
const KEY = 'khotati_v1';
let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
S = S || {};
for (const k of ['track', 'books', 'series', 'weeks', 'batches']) S[k] = S[k] || {};
let pwarn = 0;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { if (Date.now() - pwarn > 60000) { pwarn = Date.now(); try { toast('⚠️ مساحة التخزين ممتلئة — خد «نسخة احتياطية» من الإعدادات دلوقتي'); } catch (x) { } } } };
function save() { if (S.sync) stamp0(); persist(); syncSoon(); try { AF.backup('khotati-backup.json', () => JSON.stringify(S, (k, v) => (k === 'sync' || k === 'mt' || k === 'sh') ? undefined : v)); } catch (e) { } }

for (const k of ['ev', 'acts', 'ad', 'work']) S[k] = S[k] || {};
if (S.set && !S.set.pre2) { S.set.pre2 = 1; S.set.preT = 2; }
if (S.set && !S.set.salm10) { S.set.salm = 10; S.set.salm10 = 1; }
S.set = Object.assign({ salm: 10, dhm: 30, near: 2, spshake: true, city: 'riyadh', pre: 10, preT: 2, daily: '', n: { pray: true, tasks: true, adhkar: true, ev: true, log: true } }, S.set || {});
const D = (S.custom && S.custom.books && S.custom.weeks) ? S.custom : DATA0;
let PLAN = D.plan || DATA0.plan;
PLAN.forEach((p, i) => { p.revit = i < 6 ? 'Revit' : ''; p.taf = i < 6 ? 'تفريغ دروس' : ''; });
/* ---------- plan (from the workbook) ---------- */
const NOTD = d => String(d || '').replace(/\r?\n/g, ' ');
/* تأجيل تلقائي للمنهج: لو الجزء المقرر ما اتعلّمش «تم» يفضل هو نقطة الوقوف ويتأخر اللي بعده */
const laneSlots = di => {
  const key = WK[di]; if (!key) return [];
  const out = [];
  for (const w of D.weeks) { if (!w[key]) continue; let x = parse(w.frm); const e = parse(w.to); while (x <= e && dIdx(x) !== di) x = addDays(x, 1); if (x <= e) out.push({ k: iso(x), t: w[key] }); }
  return out;
};
const shariaDone = k => ((S.track[k] || {}).s || {}).sharia === 'تم';
const wkTopic = (date, di) => {
  const k = iso(date), sl = laneSlots(di), pos = sl.findIndex(x => x.k === k);
  if (pos < 0 || isNA('sharia', di)) { const w = weekFor(k); return w && w[WK[di]] ? w[WK[di]] : ''; }
  const td = iso(new Date()); let idx = 0;
  if (k <= td) { for (const x of sl) if (x.k < k && shariaDone(x.k)) idx++; }
  else { for (const x of sl) { if (x.k < td) { if (shariaDone(x.k)) idx++; } else if (x.k < k && (x.k !== td || !['لم يتم', 'جزئي'].includes(((S.track[td] || {}).s || {}).sharia))) idx++; } }
  if (idx >= sl.length) return '✅ خلّصت المقرر المحدد — مراجعة وتثبيت';
  const prev = sl.slice(0, pos).reverse().find(x => x.k < k && x.k <= td), part = prev && ((S.track[prev.k] || {}).s || {}).sharia === 'جزئي' && idx === sl.slice(0, pos).filter(x => shariaDone(x.k)).length;
  return (idx < pos ? '↪ مؤجَّل (متأخر ' + (pos - idx) + '): ' : '') + sl[idx].t + (part ? ' (تكملة اللي وقفت عنده)' : '');
};
const ITEMS = [
  { k: 'adhkar_m', t: 'أذكار الصباح', tm: '6:00 – 6:15', ic: '📿', plan: () => 'الأذكار + تسابيح + الصلاة على النبي ﷺ' },
  { k: 'walk_m', t: 'مشي صباحي', tm: '6:15 – 6:30', ic: '🚶', plan: () => '15 دقيقة قبل الخروج' },
  { k: 'fnl', t: 'التخصص الفني', tm: '8:45 – 12:00', ic: '🏗', plan: (p) => [p.fnl, 'إنهاء كافة المهام'].filter(Boolean).join(' + ') },
  { k: 'duha', t: 'صلاة الضحى', tm: '10:00 – 10:15', ic: '☀️', plan: () => '4 ركعات' },
  { k: 'post', t: 'جدولة المنشورات', tm: '12:30 – 1:30', ic: '🗓', plan: () => 'جدولة كل حلقات الأسبوع الثابتة (منشورات فيسبوك مجدولة)' },
  { k: 'revit', t: 'Revit', tm: '12:30 – 1:30', ic: '🏛', plan: () => 'Revit' },
  { k: 'priv', t: 'الشغل الخاص', tm: '12:30 – 1:30', ic: '💼', plan: () => 'شغل خاص' },
  { k: 'sharia', t: 'العلم الشرعي', tm: '1:30 – 3:00', ic: '📖', plan: (p, di, d) => [p.sharia, wkTopic(d, di)].filter(Boolean).join(' — ') },
  { k: 'adhkar_e', t: 'أذكار المساء', tm: '3:10 – 3:30', ic: '🌇', plan: () => 'الأذكار + تسابيح + الصلاة على النبي ﷺ' },
  { k: 'taf', t: 'التفريغ', tm: '3:30 – 4:30', ic: '🎧', plan: (p) => p.taf },
  { k: 'sum', t: 'تلخيص الكتب', tm: '3:30 – 4:30', ic: '📚', plan: (p) => p.taf },
  { k: 'pmp', t: 'الإدارة (PMP)', tm: '3:30 – 4:30', ic: '🎓', plan: (p) => NOTD(p.taf || 'PMP ثم Primavera P6') },
  { k: 'walk', t: 'مشي', tm: '8:00 – 8:30 م', ic: '🚶', plan: () => 'نصف ساعة' },
  { k: 'quran', t: 'ورد القرآن', tm: '8:30 – 9 م', ic: '📗', plan: () => '6 صفحات من مصحف التهجد' },
  { k: 'hifz', t: 'حفظ القرآن', tm: '9:00 – 9:30 م', ic: '🧠', plan: (p, di) => dayPick(hrDet('حفظ'), di) || (di === 6 ? 'تسميع الجزء الحالي' : 'وجه يوميًا') },
  { k: 'rec', t: 'تسجيل حلقة', tm: '9:30 – 10:45 م', ic: '🎙', plan: (p, di) => dayPick(hrDet('تسجيل حلقة'), di) || p.content },
  { k: 'qiyam', t: 'قيام الليل + الوتر', tm: '11:30 – 11:50 م', ic: '🌙', plan: () => '4 ركعات بالمحفوظ الجديد + الوتر' },
  { k: 'nawafil', t: 'النوافل', tm: 'مع كل صلاة', ic: '🕌', plan: () => '12 راتبة + 4 ضحى + 4 قيام + 10 متفرقة' },
];
const hrDet = n => { const h = (D.hourly || DATA0.hourly || []).find(x => x.n.includes(n)); return h ? h.d : ''; };
const DNAMES = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
function dayPick(txt, di) {
  for (const seg of String(txt || '').split(/\s*[—،]\s*/)) {
    let rest = seg.trim(), set = new Set(), prev = null, sep = '';
    for (;;) { const m = new RegExp('^(' + DNAMES.join('|') + ')').exec(rest); if (!m) break; const x = DNAMES.indexOf(m[1]); if (sep === '–' && prev != null) { for (let q = Math.min(prev, x); q <= Math.max(prev, x); q++) set.add(q); } else set.add(x); prev = x; rest = rest.slice(m[0].length); const sm = /^\s*([–\/]|و)\s*/.exec(rest); if (sm) { sep = sm[1] === 'و' ? '/' : sm[1]; rest = rest.slice(sm[0].length); } else { rest = rest.trim(); break; } }
    if (set.size && set.has(di)) return rest.trim();
  }
  return '';
}
const NAM = di => ((D.na || DATA0.na || [])[di]) || {};
const isNA = (k, di) => !!NAM(di)[k];

function scoreOf(tr, k) { tr = tr || {}; const m = /(\d{1,3})\s*%/.exec(normD((tr.rn || {})[k] || '')); if (m) return Math.min(100, +m[1]); return SC[(tr.s || {})[k]] || 0; }
function dayPct(date) {
  const tr = S.track[date] || {}, rows = daySched(parse(date)).filter(r => !r.pdf || true);
  if (!rows.length) return 0;
  return Math.round(rows.reduce((a, r) => a + scoreOf(tr, r.k), 0) / rows.length);
}
const weekStart = date => addDays(parse(date), -dIdx(parse(date)));
function weekStats(date) {
  const ws = weekStart(date), days = [];
  for (let i = 0; i < 7; i++) { const d = iso(addDays(ws, i)); days.push({ d, i, p: dayPct(d) }); }
  const avg = Math.round(days.reduce((a, x) => a + x.p, 0) / 7);
  const cats = ITEMS.map(it => {
    let sum = 0, n = 0;
    days.forEach(x => { if (isNA(it.k, x.i)) return; n++; sum += scoreOf(S.track[x.d], it.k); });
    return { ...it, p: n ? Math.round(sum / n) : 0 };
  });
  return { ws, days, avg, hi: days.filter(x => x.p >= 80).length, mid: days.filter(x => x.p >= 50 && x.p < 80).length, lo: days.filter(x => x.p < 50).length, cats };
}

/* ---------- shell ---------- */
let gridT = 'wk', cur = iso(new Date()), tab = 'home', sheet = false, adkCat = 'sabah', qs = null;
if (Capacitor.isNativePlatform()) document.documentElement.classList.add('native');
document.body.innerHTML = `
<header><div style="display:flex;align-items:center;gap:10px"><img src="logo.png" alt="" style="width:38px;height:38px;border-radius:10px"><div><b id="ttl">${S.set.who ? 'خطة ' + esc(S.set.who) : 'خطتي'}</b><small id="sub"></small></div></div><button id="gear" aria-label="إعدادات">⚙️</button></header>
<main id="view"></main>
<nav id="nav">
 <button data-tab="home"><i>🏠</i>الرئيسية</button>
 <button data-tab="today"><i>✅</i>اليوم</button>
 <button data-tab="work"><i>💼</i>الشغل</button>
 <button data-tab="week"><i>📊</i>الأسبوع</button>
 <button data-tab="books"><i>📚</i>الكتب</button>
 <button data-tab="content"><i>✍️</i>المحتوى</button>
 <button data-tab="cal"><i>📅</i>المفكرة</button>
 <button data-tab="plan"><i>🗓</i>الخطة</button>
 <button data-tab="grid"><i>📋</i>الجدول</button>
</nav>
<div id="sheet" hidden></div><div id="toast"></div>`;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('s'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('s'), 3500); };

const chips = (cur, attr) => ST.map(s => `<button class="ch c${ST.indexOf(s)}${cur === s ? ' on' : ''}" ${attr} data-v="${s}">${s === 'تم' ? '✓ ' : s === 'جزئي' ? '◐ ' : '✗ '}${s}</button>`).join('');

/* ---------- views ---------- */
const weekFor = k => D.weeks.find(w => k >= w.frm && k <= w.to);
const activeWk = (str, n) => /كل/.test(str) || !n || (String(str).match(/\d+/g) || []).includes(String(n));
function gymParts(p) { const m = String(p.gym || '').match(/^(صالة|بيت)\s*:\s*(.*)$/); return m ? { where: m[1], parts: m[2].split('+').map(x => x.trim()).filter(Boolean) } : { where: '', parts: [] }; }
function extra(it, di, k, t) {
  const p = PLAN[di], w = weekFor(k), day = DAYS[di];
  if (it.k === 'sharia') {
    const bs = D.books.filter(b => b.day === day); if (!bs.length) return '';
    const topic = w && w[WK[di]];
    return bs.map(b => { const on = w && activeWk(b.weeks, w.n); return `<div class="mb${on ? ' on' : ''}"><div class="bh"><span class="tag">${esc(b.branch)}</span>${on ? '<span class="tag t3">هذا الأسبوع</span>' : ''}<span class="sm">أسابيع: ${esc(b.weeks)}</span></div>
<b>${esc(b.book)}</b><small>${esc(b.author)}</small>${on && topic ? `<div class="tp">📌 ${esc(topic)}</div>` : ''}<div class="kv"><b>الهدف:</b> ${esc(b.goal)}</div><div class="kv"><b>بعده:</b> ${esc(b.next)}</div></div>`; }).join('') + (!w ? '<small>تبدأ مواضيع الأسابيع من ' + fmt(parse(D.meta.start)) + '</small>' : '');
  }
  if (it.k === 'taf') return w ? `<div class="mb on"><div class="tp">🎧 ${esc(w.taf)}</div>${w.name ? `<small>${esc(w.name)}</small>` : ''}</div>` : '';
  if (it.k === 'gym') {
    const g = gymParts(p); if (!g.parts.length) return '';
    const done = t.g || [];
    return `<div class="gy"><small>${g.where === 'صالة' ? '🏋️ تمرين الصالة' : '🏠 نشاط البيت'} — اضغط لتحديد ما أنجزته</small><div class="gp">${g.parts.map((x, i) => `<button class="gb${done.includes(i) ? ' on' : ''}" data-gym="${i}">${done.includes(i) ? '✓ ' : ''}${esc(x)}</button>`).join('')}</div></div>`;
  }
  if (it.k === 'content') {
    const ss = D.series.map((x, i) => ({ x, i })).filter(({ x }) => x.day.includes(day) || x.day.includes('يوميًا'));
    return (w && w.content ? `<div class="mb on"><div class="tp">📌 هذا الأسبوع: ${esc(w.content)}</div></div>` : '') + ss.map(({ x, i }) => `<div class="mb"><b>${esc(x.file)}</b> <small>${esc(x.name)} — ${S.series[i] || 0}/${x.target}</small><div class="do">✅ ${esc(x.do)}</div><div class="dont">⛔ ${esc(x.dont)}</div></div>`).join('');
  }
  return '';
}

/* ---------- daily activities ---------- */
const normD = s => String(s || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
const fmMin = m => { const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 || 12; return h12 + ':' + String(mm).padStart(2, '0') + ' ' + (h < 12 ? 'ص' : 'م'); };
function parseActs(txt) {
  return normD(txt).split(/\n/).map(l => l.trim()).filter(Boolean).map(l => {
    let m = l.match(/^(\d{1,2})\s*[:.]\s*(\d{2})(?:\s*(ص|م|am|pm)(?=\s|$|[-–:،.]))?/i), h, mi, sfx, rest;
    if (m) { h = +m[1]; mi = +m[2]; sfx = m[3]; rest = l.slice(m[0].length); }
    else { m = l.match(/^(\d{1,2})\s*(ص|م|am|pm)(?=\s|$|[-–:،])/i); if (m) { h = +m[1]; mi = 0; sfx = m[2]; rest = l.slice(m[0].length); } }
    if (m === null || h > 23 || mi > 59) return { min: null, title: l };
    if (sfx) { const pm = /^(م|pm)$/i.test(sfx); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    rest = rest.replace(/^\s*[-–—~]\s*\d{1,2}(\s*[:.]\s*\d{2})?(?:\s*(ص|م|am|pm)(?=\s|$|[-–:،.]))?/i, '').replace(/^[\s\-–—:،.]+/, '').trim();
    return { min: h * 60 + mi, title: rest || 'نشاط' };
  });
}
function dayActs(key) {
  const f = parseActs(S.set.daily).map(a => ({ ...a, src: 'f' })), o = parseActs((S.acts || {})[key]).map(a => ({ ...a, src: 'd' }));
  return [...f, ...o].sort((a, b) => (a.min ?? 9999) - (b.min ?? 9999));
}
const actKey = (key, a) => key + '|' + a.min + '|' + a.title;
function actListHTML(key) {
  const L = dayActs(key);
  if (!L.length) return '<div class="sm">لا توجد أنشطة بعد — اكتب في الخانة تحت: سطر لكل نشاط والوقت أولًا، مثال: 6:30 ص مشي</div>';
  return L.map((a, i) => { const k = actKey(key, a), dn = S.ad[k]; return `<div class="ar${dn ? ' dn2' : ''}"><button class="ak" data-ad="${i}">${dn ? '✔' : '○'}</button><b>${a.min == null ? '—' : fmMin(a.min)}</b><span>${esc(a.title)}</span><i>${a.src === 'f' ? 'كل يوم' : 'اليوم'}${a.min == null ? ' • بدون تنبيه' : ''}</i></div>`; }).join('');
}
function actCard(key) {
  return `<div class="card ac"><b>📌 أنشطتي اليومية</b><div id="actl">${actListHTML(key)}</div>
<div class="sm">أنشطة هذا اليوم فقط — سطر لكل نشاط، الوقت أولًا (ص/م أو 24 ساعة) ويصلك تنبيه به وقبله بـ ${S.set.preT || 0} دقائق:</div>
<textarea id="actd" rows="3" placeholder="6:30 ص مشي&#10;5:00 م اجتماع&#10;20:15 مكالمة">${esc((S.acts || {})[key] || '')}</textarea>
<details><summary>🔁 أنشطة ثابتة تتكرر كل يوم</summary><textarea id="actf" rows="4" placeholder="9:00 ص أذكار&#10;10:00 م نوم">${esc(S.set.daily || '')}</textarea></details></div>`;
}
const syncBanner = () => (!S.sync ? `<button class="nb sb" data-nsync="1">🔗 اربط هذا الجهاز بالجهاز الآخر لتتطابق بياناتك تلقائيًا</button>` : '');
const notifBanner = () => (NI.perm && NI.perm !== 'granted' && NI.perm !== 'unsupported') ? `<button class="nb" data-nfix="1">🔕 التنبيهات غير مفعّلة — اضغط هنا لتفعيلها</button>` : '';

/* ---------- شغل اليوم (المتغير اليومي) ---------- */
const WPROJ = ['بنيان نجد', 'الصندوق', 'موان', 'اشبيلية', 'تلال الوصيل', 'مدن', 'مستودع السلى', 'فيلا عوض', 'مسجد حريملاء', 'فيلا الكنانى'];
const nz = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْ]/g, '').toLowerCase();
const wid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function parseWork(txt) {
  const out = [];
  for (const raw of normD(txt).split(/\n|؛|;/)) {
    let line = raw.trim().replace(/^[\-–—•*·\d]+[.)\-–]\s*/, '').replace(/^[\-–—•*·]\s*/, ''); if (!line) continue;
    let pri = 0; if (/(^|\s)!+(\s|$)/.test(line) || /(^|\s)(عاجل|مهم|ضروري)(\s|$)/.test(line)) { pri = 1; line = line.replace(/(^|\s)!+(?=\s|$)/g, ' ').replace(/(^|\s)(عاجل|مهم|ضروري)(?=\s|$)/g, ' ').trim(); }
    const a = parseActs(line)[0]; let min = a && a.min != null ? a.min : null, t = a ? a.title : line;
    let proj = ''; const pm = t.match(/^([^:：]{2,28})[:：]\s*(.+)$/);
    if (pm) { proj = pm[1].trim(); t = pm[2].trim(); }
    const nt = nz(proj + ' ' + t); for (const n of WPROJ) if (nt.includes(nz(n))) { if (!proj) proj = n; else if (nz(proj) !== nz(n) && nz(proj).includes(nz(n))) proj = n; break; }
    if (!t) continue; out.push({ id: wid(), t: t.slice(0, 300), min, proj, pri, done: false });
  }
  return out;
}
const wList = key => S.work[key] || [];
const wSort = L => [...L].sort((a, b) => (a.min == null) - (b.min == null) || (a.min ?? 0) - (b.min ?? 0) || (b.pri || 0) - (a.pri || 0));
function carryList(key) {
  const out = []; for (let i = 1; i <= 7; i++) { const k = iso(addDays(parse(key), -i)); wList(k).forEach(w => { if (!w.done && !w.mv) out.push({ ...w, from: k }); }); } return out;
}
function workMini(key) {
  const L = wList(key), dn = L.filter(w => w.done).length;
  return `<div class="card wm"><div class="ih"><span class="ic">💼</span><div><b>شغل اليوم</b><small>${L.length ? `${dn} من ${L.length} خلصت` : 'لسه ما أضفتش شغل اليوم'}</small></div></div><button class="nb" data-tab="work" style="margin-top:8px">${L.length ? 'افتح شغل اليوم' : '➕ أضف شغل اليوم'}</button></div>`;
}
function workItem(w) {
  return `<div class="ar wi${w.done ? ' dn2' : ''}"><button class="ak" data-wd="${w.id}">${w.done ? '✔' : '○'}</button><div class="wb"><span>${w.pri ? '‼ ' : ''}${esc(w.t)}</span>${w.proj ? `<em class="wp">${esc(w.proj)}</em>` : ''}</div>${w.min != null ? `<b>${fmMin(w.min)}</b>` : ''}<button class="wx" data-we="${w.id}" title="تعديل">✎</button><button class="wx" data-wx="${w.id}" title="حذف">✕</button></div>`;
}
/* وقت الضغط 8:45 ص – 12:00 م: يفضّي وقت الصلوات ويوزّع الشغل */
const PK = [525, 720], PDUR = 30, PRAY = 20;
function prayBusy(d) { return prayers(d).filter(x => x[0] !== 'الشروق').map(x => [m2(x[1]), m2(x[1]) + PRAY, x[0]]).filter(b => b[1] > PK[0] && b[0] < PK[1]); }
function peakPlan(key) {
  const d = parse(key), L = wList(key), busy = prayBusy(d).map(b => [b[0], b[1]]);
  L.forEach(w => { if (w.auto) { w.min = null; delete w.auto; } });
  L.filter(w => w.min != null && !w.done).forEach(w => busy.push([w.min, w.min + PDUR]));
  busy.sort((a, b) => a[0] - b[0]);
  const free = (st, du) => busy.every(b => st + du <= b[0] || st >= b[1]);
  let n = 0;
  wSort(L).filter(w => w.min == null && !w.done).sort((a, b) => (b.pri || 0) - (a.pri || 0)).forEach(w => {
    for (let st = PK[0]; st + PDUR <= PK[1]; st += 5) if (free(st, PDUR)) { w.min = st; w.auto = 1; busy.push([st, st + PDUR]); n++; break; }
  });
  return n;
}
function peakH(key) {
  const d = parse(key), L = wList(key), rows = [];
  prayBusy(d).forEach(b => rows.push({ m: b[0], h: `<div class="pk pr"><span class="tm">${fm(b[0])} – ${fm(b[1])}</span><b>🕌 صلاة ${b[2]} (مخصومة من الشغل)</b></div>` }));
  L.filter(w => w.min != null && w.min >= PK[0] && w.min < PK[1]).forEach(w => rows.push({ m: w.min, h: `<div class="pk${w.done ? ' dn2' : ''}"><span class="tm">${fm(w.min)} – ${fm(w.min + PDUR)}</span><b>${w.pri ? '‼ ' : ''}${esc(w.proj ? w.proj + ': ' : '')}${esc(w.t)}</b><button class="ak" data-wd="${w.id}">${w.done ? '✔' : '○'}</button></div>` }));
  const out = L.filter(w => w.min == null && !w.done).length;
  return `<div class="card"><div class="th"><b>⚡ وقت الضغط</b><small>8:45 ص – 12:00 م</small></div>${rows.sort((a, b) => a.m - b.m).map(r => r.h).join('') || '<div class="sm">لسه ما فيش شغل في الفترة دي</div>'}${out ? `<div class="sm">${out} بند ما اتسعش في وقت الضغط وفضل تحت.</div>` : ''}<button class="nb" data-wplan="1">🔄 أعد توزيع الشغل على وقت الضغط</button></div>`;
}
function vWork() {
  const d = parse(cur), di = dIdx(d), isToday = cur === iso(new Date()), L = wSort(wList(cur)), dn = L.filter(w => w.done).length, carry = carryList(cur);
  const timed = L.filter(w => w.min != null), un = L.filter(w => w.min == null), pct = L.length ? Math.round(dn * 100 / L.length) : 0;
  const byP = {}; un.forEach(w => { (byP[w.proj || 'عام'] = byP[w.proj || 'عام'] || []).push(w); });
  return `
<div class="dn"><button data-nav="-1">‹</button><div><b>${DAYS[di]}</b><small>${fmt(d)}${isToday ? ' • اليوم' : ''}</small></div><button data-nav="1">›</button></div>
${isToday ? '' : '<button class="tdy" data-nav="0">العودة لليوم</button>'}
<div class="card hero"><div class="ring ${L.length ? rcls(pct) : ''}" style="--p:${pct}"><span>${pct}%</span></div><div><b>💼 شغل اليوم</b><div class="sm">${L.length ? `${dn} من ${L.length} خلصت` : 'اكتب شغل اليوم تحت وهيترتّب'}</div></div></div>
${peakH(cur)}
<div class="card"><b>➕ أضف شغل اليوم</b>
<button class="nb" id="wmic" data-wmic="1">🎙 املي بصوتك</button><div class="sm" id="wmicst">اضغط الميك وقول شغلك بالترتيب، وكل «بعدين» أو «وكمان» أو وقفة بتفصل بند. لو الجهاز ما بيدعمش الميك هنا، استخدم ميك الكيبورد داخل الخانة.</div>
<textarea id="wtxt" rows="5" placeholder="سطر لكل بند. مثال:&#10;8:00 ص مدن: مراجعة طلب اعتماد مواد&#10;بنيان نجد: رد على استفسار المقاول !&#10;10:30 اجتماع موقع الصندوق&#10;مراجعة مخطط فيلا عوض"></textarea>
<div class="sm">الوقت أولًا (اختياري) • اسم المشروع بيتعرف لوحده أو اكتبه قبل نقطتين • «!» أو «عاجل» يرفعه لفوق • تقدر تلصق من واتساب أو من هنا.</div>
<button class="nb" data-wadd="1">رتّب وأضف ووزّع على وقت الضغط</button></div>
${carry.length ? `<div class="card wc"><b>↪ شغل مرحّل (لسه ما خلصش)</b>${carry.map(w => `<div class="ar"><div class="wb"><span>${esc(w.t)}</span>${w.proj ? `<em class="wp">${esc(w.proj)}</em>` : ''}<small>من ${fmt(parse(w.from))}</small></div><button class="nb" data-wc="${w.from}|${w.id}">نقل لليوم</button></div>`).join('')}<button class="nb" data-wc="all">نقل الكل لليوم</button></div>` : ''}
${timed.length ? `<div class="card"><b>⏰ بمواعيد</b>${timed.map(workItem).join('')}</div>` : ''}
${Object.keys(byP).map(p => `<div class="card"><b>📋 ${esc(p)}</b>${byP[p].map(workItem).join('')}</div>`).join('')}
${L.length ? `<div class="card"><button class="nb" data-wcopy="1">📋 نسخ ملخص اليوم</button>${dn ? '<button class="nb" data-wclr="1">🧹 مسح اللي خلص</button>' : ''}</div>` : ''}`;
}
function workSummary(key) {
  const L = wSort(wList(key)); if (!L.length) return '';
  return `💼 شغل ${fmt(parse(key))}\n` + L.map(w => `${w.done ? '✔' : '○'} ${w.min != null ? fmMin(w.min) + ' ' : ''}${w.proj ? w.proj + ': ' : ''}${w.t}${w.pri ? ' ‼' : ''}`).join('\n');
}
const KhVoice = registerPlugin('KhVoice');
async function voice() {
  if (Capacitor.isNativePlatform()) {
    const ta = $('#wtxt'), st = $('#wmicst');
    try { if (st) st.textContent = 'بسمعك… اتكلم وبعدها اضغط تم في نافذة جوجل.'; const r = await KhVoice.listen({ lang: 'ar-EG' }); const x = String(r.text || '').replace(/\s*(بعدين|وكمان|كمان|ثم|التالي)\s+/g, '\n').trim(); if (x) ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + '\n' : '') + x; if (st) st.textContent = x ? 'تمام. راجع النص واضغط «رتّب وأضف».' : 'ما سمعتش حاجة، جرّب تاني.'; }
    catch (e) { if (st) st.textContent = 'الإملاء الصوتي مش متاح (محتاج تطبيق جوجل). استخدم ميك الكيبورد في الخانة.'; ta.focus(); }
    return;
  }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition, st = $('#wmicst'), ta = $('#wtxt');
  if (!R) { toast('الميك الداخلي مش متاح هنا، استخدم ميك الكيبورد'); ta.focus(); return; }
  if (window.__rec) { try { window.__rec.stop(); } catch (e) {} return; }
  const r = new R(); window.__rec = r; r.lang = 'ar-EG'; r.continuous = true; r.interimResults = false;
  r.onresult = e => { let x = ''; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) x += e.results[i][0].transcript + ' '; x = x.replace(/\s*(بعدين|وكمان|كمان|ثم|التالي)\s+/g, '\n'); ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + '\n' : '') + x.trim(); };
  r.onend = () => { window.__rec = null; const b = $('#wmic'); if (b) b.textContent = '🎙 املي بصوتك'; if (st) st.textContent = 'تمام. راجع النص واضغط «رتّب وأضف».'; };
  r.onerror = () => { toast('الميك مش شغال، جرّب ميك الكيبورد'); };
  try { r.start(); $('#wmic').textContent = '⏹ إيقاف التسجيل'; st.textContent = 'بسمعك… اتكلم.'; } catch (e) { window.__rec = null; }
}
function workClick(t) {
  const d = t.dataset;
  if (t.hasAttribute('data-wadd')) { const ta = $('#wtxt'), L = parseWork(ta.value); if (!L.length) { toast('اكتب شغل اليوم الأول'); return true; } S.work[cur] = (S.work[cur] || []).concat(L); const pn = peakPlan(cur); save(); render(); sched(); toast('✔ اتضاف ' + L.length + ' بند، ' + pn + ' اتوزّعوا على وقت الضغط'); return true; }
  if (t.hasAttribute('data-wplan')) { const pn = peakPlan(cur); save(); render(); sched(); toast('اتوزّع ' + pn + ' بند'); return true; }
  if (t.hasAttribute('data-wmic')) { voice(); return true; }
  if (d.wd) { const w = wList(cur).find(x => x.id === d.wd); if (w) { w.done = !w.done; tsync('w_' + w.id, w.done); save(); render(); } return true; }
  if (d.wx) { S.work[cur] = wList(cur).filter(x => x.id !== d.wx); if (!S.work[cur].length) delete S.work[cur]; save(); render(); sched(); return true; }
  if (d.we) { const w = wList(cur).find(x => x.id === d.we); if (w) { S.work[cur] = wList(cur).filter(x => x.id !== d.we); if (!S.work[cur].length) delete S.work[cur]; save(); render(); const ta = $('#wtxt'); ta.value = (w.min != null ? fmMin(w.min) + ' ' : '') + (w.proj ? w.proj + ': ' : '') + w.t + (w.pri ? ' !' : ''); ta.focus(); } return true; }
  if (d.wc) { const items = d.wc === 'all' ? carryList(cur) : carryList(cur).filter(x => d.wc === x.from + '|' + x.id); items.forEach(x => { const src = wList(x.from).find(w => w.id === x.id); if (src) src.mv = true; (S.work[cur] = S.work[cur] || []).push({ id: wid(), t: x.t, min: null, proj: x.proj, pri: x.pri, done: false }); }); save(); render(); sched(); return true; }
  if (t.hasAttribute('data-wclr')) { S.work[cur] = wList(cur).filter(x => !x.done); if (!S.work[cur].length) delete S.work[cur]; save(); render(); return true; }
  if (t.hasAttribute('data-wcopy')) { const tx = workSummary(cur); (navigator.clipboard ? navigator.clipboard.writeText(tx).then(() => toast('✔ اتنسخ')) : Promise.reject()).catch(() => out('khotati-work-' + cur + '.txt', tx, 'text/plain')); return true; }
  return false;
}

/* ---------- الجدول الزمني اليومي (من الفجر إلى 8:30 م) ---------- */
const m2 = d => d.getHours() * 60 + d.getMinutes();
const fm = m => { const h = Math.floor(m / 60) % 24, mi = m % 60; return (h % 12 || 12) + ':' + String(mi).padStart(2, '0') + ' ' + (h >= 12 ? 'م' : 'ص'); };
const toM = x => { const [h, m] = String(x).split(':').map(Number); return h * 60 + (m || 0); };
const fromM = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
function daySched(d) {
  const di = dIdx(d), T = S.set.times || {}, rows = [], fri = di === 6, H = D.hourly || DATA0.hourly || [], p = PLAN[di] || {};
  const put = (k, from, to, o = {}) => { const ov = T[k]; rows.push({ k, from: ov ? toM(ov[0]) : from, to: ov ? toM(ov[1]) : to, ...o }); };
  const info = (n, from, to, ic, t, det) => put('i_' + n, from, to, { info: 1, ic, t, det });
  const one = ks => ks.find(k => !isNA(k, di));
  H.forEach((h, n) => {
    const nm = h.n, to = h.t == null ? h.f + 15 : h.t;
    if (/الاستيقاظ|سنة الفجر|صلاة الفجر|الإفطار|سنة الظهر|صلاة الظهر|^راحة|العودة|وقت حر|ركعتان|ركعات قبل|صلاة المغرب|صلاة العشاء|^العشاء|الاستعداد|أذكار النوم/.test(nm)) {
      if (/أذكار النوم/.test(nm)) return info(n, h.f, h.f + 10, '😴', 'أذكار النوم والنوم');
      return info(n, h.f, to, /صلاة|سنة|ركع/.test(nm) ? '🕌' : /راحة|العودة|حر/.test(nm) ? '🛋' : '•', nm);
    }
    if (/أذكار الصباح/.test(nm)) return put('adhkar_m', h.f, to);
    if (/مشي صباحي/.test(nm)) return put('walk_m', h.f, to);
    if (/إشراف موقع/.test(nm)) { if (p.s2) fri ? info(n, h.f, to, '✍️', p.s2) : info(n, h.f, to, '🛠', nm, p.s2); return; }
    if (/زيارة موقع/.test(nm)) { if (p.s1) info(n, h.f, to, '🏢', nm, p.s1); return; }
    if (/مراجعة صباحية/.test(nm)) return put('i_' + n, h.f, to, { info: 1, ic: '📊', t: nm, rev: 1 });
    if (/التخصص الفني \(1\)/.test(nm)) return isNA('fnl', di) ? 0 : put('fnl', h.f, to);
    if (/التخصص الفني \(2\)/.test(nm)) return fri ? 0 : info(n, h.f, to, '🏗', nm, 'إنهاء كافة المهام');
    if (/صلاة الضحى/.test(nm)) return put('duha', h.f, to);
    if (/الفترة الأولى/.test(nm)) { const k = one(['post', 'revit', 'priv']); return fri ? 0 : k ? put(k, h.f, to) : info(n, h.f, to, '🤝', 'الفترة الأولى', NOTD(p.priv || '')); }
    if (/العلم الشرعي/.test(nm)) { if (isNA('sharia', di)) return; const sp = ((D.wk || DATA0.wk || {}).rows || [])[di], m = sp && /^\s*(\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2}\s*[صم]?)/.exec(String(sp[5])), pr = m && parseSpan(m[1]); return put('sharia', pr ? pr[0] : h.f, pr && pr[1] ? pr[1] : to); }
    if (/أذكار المساء/.test(nm)) { info(n, h.f, h.f + 10, '🕌', 'صلاة العصر'); return put('adhkar_e', h.f + 10, to); }
    if (/تفريغ \/ تلخيص/.test(nm)) { const k = one(['taf', 'sum', 'pmp']); return fri || !k ? 0 : put(k, h.f, to); }
    if (/^مشي$/.test(nm)) return put('walk', h.f, to);
    if (/ورد القرآن/.test(nm)) return put('quran', h.f, to);
    if (/حفظ القرآن/.test(nm)) return put('hifz', h.f, to);
    if (/تسجيل حلقة/.test(nm)) return isNA('rec', di) ? 0 : put('rec', h.f, to);
    if (/قيام الليل/.test(nm)) return put('qiyam', h.f, to);
  });
  if (fri) String((D.fri || DATA0.fri) || '').split(/\s*—\s*/).forEach((x, i) => { const sp = parseSpan(x); if (!sp || sp[0] >= 1200) return; info('f' + i, sp[0], sp[0] + 30, '🕌', x.replace(/^[\d:\s]+[صم]?\s*/, '')); });
  if (!isNA('nawafil', di)) put('nawafil', 1429, 1430, { tx: 'مع كل صلاة', o: 1429.5 });
  (S.set.pdfRows || []).forEach((q, i) => rows.push({ k: 'pdf' + i, from: q.from, to: q.to, pdf: 1, t: q.t }));
  const uk = iso(d);
  dayActs(uk).forEach(a => rows.push({ k: 'u_' + hk(actKey(uk, a)), usr: 1, pdf: 1, ic: '📌', t: a.title, from: a.min ?? 0, to: (a.min ?? 0) + 30, ...(a.min == null ? { tx: 'بدون وقت', o: 1428 } : {}) }));
  wList(uk).forEach(w => rows.push({ k: 'w_' + w.id, usr: 1, pdf: 1, ic: '💼', t: (w.proj ? w.proj + ': ' : '') + w.t, from: w.min ?? 0, to: (w.min ?? 0) + PDUR, ...(w.min == null ? { tx: 'بدون وقت', o: 1428.5 } : {}) }));
  return rows.sort((x, y) => (x.o ?? x.from) - (y.o ?? y.from) || (x.info ? -1 : 1));
}
const ACT = ['walk', 'walk_m'];
const RT = r => r.tx || (fm(r.from) + ' – ' + fm(r.to));
const cells = cur => ST.map((x, i) => `<button class="cl c${i}${cur === x ? ' on' : ''}" data-set data-v="${x}" title="${x}">${i === 0 ? '✓' : i === 1 ? '◐' : '✗'}</button>`).join('');
function rowT(r, i, t, di, d) {
  const it = r.info ? null : itemOf(r), v = (t.s || {})[r.k], nt = (t.rn || {})[r.k] || '';
  const pl = r.info ? (r.rev ? 'إنجاز أمس: ' + dayPct(iso(addDays(d, -1))) + '%' : (r.det || '')) : (it.plan(PLAN[di] || {}, di, d) || '');
  const ex = it && !r.pdf ? extra(it, di, cur, t) : '', ttl = r.info ? r.ic + ' ' + r.t : it.ic + ' ' + it.t;
  return `<div class="tb r ${v ? 'd' + ST.indexOf(v) : ''}${r.info ? ' inf' : ''}"><b class="no">${i + 1}</b><div class="ac"><b>${esc(ttl)}</b>${pl ? `<small>${esc(pl)}</small>` : ''}<span class="tm">${RT(r)}</span></div><div class="chs" data-item="${r.k}">${cells(v)}</div><input class="rn" data-rn="${r.k}" placeholder="%" value="${esc(nt)}">${ex ? `<details class="dt"><summary>تفاصيل</summary>${ex}</details>` : ''}</div>`;
}
function vToday() {
  const d = parse(cur), SC_ = daySched(d), di = dIdx(d), p = PLAN[di], t = S.track[cur] || { s: {}, n: '' };
  const pct = dayPct(cur), y = iso(addDays(d, -1)), yp = dayPct(y);
  const isToday = cur === iso(new Date());
  const sites = [p.s1 && `🏢 زيارة موقع (الشركة): <b>${esc(p.s1)}</b>`, p.s2 && `🛠 إشراف موقع (شغل خاص): <b>${esc(p.s2)}</b>`].filter(Boolean);
  return `
<div class="dn"><button data-nav="-1">‹</button><div><b>${DAYS[di]}</b><small>${fmt(d)}${isToday ? ' • اليوم' : ''}</small></div><button data-nav="1">›</button></div>
${isToday ? '' : '<button class="tdy" data-nav="0">العودة لليوم</button>'}
${notifBanner()}${syncBanner()}
<div class="ban"><img src="${OWN ? 'hero.jpg' : 'logo.png'}" alt=""><div class="ov"><div class="dl"><b>${hij(d)}</b><span>${fmt(d)} ${d.getFullYear()} م</span></div><div class="nx" id="nx">${isToday ? nextTxt() : ''}</div></div></div>
<div class="card pr"><div class="pg">${prayers(d).map(x => `<div class="${x[0] === 'الشروق' ? 'sr' : ''}"><small>${x[0]}</small><b>${hm(x[1])}</b></div>`).join('')}</div><small class="pc">📍 ${place()[0]}</small></div>
<div class="card hero"><div class="ring ${rcls(pct)}" style="--p:${pct}"><span>${pct}%</span></div>
 <div><b>إنجاز اليوم</b><div class="sm">${rate(pct)}</div><div class="sm">8:30 ص — مراجعة إنجاز أمس: <b>${yp}%</b></div></div></div>
${sites.length ? `<div class="card sites">${sites.join('<br>')}</div>` : ''}
${workMini(cur)}
${actCard(cur)}
<div class="card tl tbw"><div class="th"><b>📋 جدول اليوم</b><small>${SC_.length} نشاط • اختر الحالة واكتب نسبة في الملاحظات (مثل 70%)</small></div><div class="tb hd"><span>#</span><span>النشاط والوقت</span><span>تم</span><span>جزئي</span><span>لم</span><span>ملاحظات</span></div>${SC_.map((r, i) => rowT(r, i, t, di, d)).join('')}${di === 6 ? '<div class="sm">الجمعة: المهام الفنية والشغل والعلم والتفريغ غير مطلوبة.</div>' : ''}</div>
<div class="card"><b>ملاحظات اليوم</b><textarea id="note" rows="3" placeholder="اكتب ملاحظاتك…">${esc(t.n || '')}</textarea></div>`;
}

function vWeek() {
  const w = weekStats(cur), a = w.ws, b = addDays(a, 6);
  return `
<div class="dn"><button data-wk="-7">‹</button><div><b>تقييم الأسبوع</b><small>${fmt(a)} – ${fmt(b)}</small></div><button data-wk="7">›</button></div>
<div class="card hero"><div class="ring ${rcls(w.avg)}" style="--p:${w.avg}"><span>${w.avg}%</span></div>
 <div><b>متوسط إنجاز الأسبوع</b><div class="sm">${rate(w.avg)}</div></div></div>
<div class="grid3"><div class="card sc g"><b>${w.hi}</b><small>أيام ≥ 80%</small></div><div class="card sc y"><b>${w.mid}</b><small>أيام 50–79%</small></div><div class="card sc r"><b>${w.lo}</b><small>أيام &lt; 50%</small></div></div>
<h3>الأيام</h3>
${w.days.map(x => `<button class="card row" data-go="${x.d}"><span>${DAYS[x.i]}<small>${fmt(parse(x.d))}</small></span><div class="bar"><i class="${rcls(x.p)}" style="width:${x.p}%"></i></div><b>${x.p}%</b></button>`).join('')}
<h3>الفئات</h3>
${w.cats.map(c => `<div class="card row cat"><span>${c.ic} ${c.t}</span><div class="bar"><i class="${rcls(c.p)}" style="width:${c.p}%"></i></div><b>${c.p}%</b><em class="${rcls(c.p)}">${rate(c.p)}</em></div>`).join('')}
<div class="card sm">تم = 100% • جزئي = 50% • لم يتم = 0% • غير مطلوب لا يدخل في التقييم. التقييم: ≥80 ممتاز، 50–79 جيد، أقل يحتاج ضبط.</div>`;
}

function vBooks() {
  const done = D.books.filter((_, i) => S.books[i] === 'تم').length, part = D.books.filter((_, i) => S.books[i] === 'جزئي').length;
  return `<div class="card hero"><div class="ring ${rcls(Math.round((done + part / 2) * 10))}" style="--p:${Math.round((done + part / 2) * 10)}"><span>${done}/${D.books.length}</span></div><div><b>خطة الكتب الشرعية</b><div class="sm">فبراير ومارس 2027 • المخرج: مذكرة مبسطة بأسلوب الكشكول</div></div></div>
${D.books.map((b, i) => `<div class="card bk"><div class="bh"><span class="tag">${esc(b.day)}</span><span class="tag t2">${esc(b.branch)}</span></div>
<h4>${esc(b.book)}</h4><div class="sm">${esc(b.author)}</div>
<p>${esc(b.why)}</p><div class="kv"><b>أسابيع العمل:</b> ${esc(b.weeks)}</div><div class="kv"><b>الهدف:</b> ${esc(b.goal)}</div><div class="kv"><b>التالي:</b> ${esc(b.next)}</div>
<div class="chs" data-book="${i}">${chips(S.books[i], 'data-set')}</div></div>`).join('')}`;
}

function vContent() {
  return `<h3>السلاسل</h3>${D.series.map((s, i) => { const c = S.series[i] || 0, p = Math.min(100, Math.round(c * 100 / s.target)); return `<div class="card sr">
<div class="bh"><span class="tag">${esc(s.day)}</span><span class="tag t2">${esc(s.file)}</span></div><h4>${esc(s.name)}</h4>
<div class="do"><b>✅ اكتب:</b> ${esc(s.do)}</div><div class="dont"><b>⛔ تجنّب:</b> ${esc(s.dont)}</div>
<div class="cnt"><button data-sr="${i}" data-d="-1">−</button><div><b>${c} / ${s.target}</b><div class="bar"><i class="${rcls(p)}" style="width:${p}%"></i></div></div><button data-sr="${i}" data-d="1">+</button></div></div>`; }).join('')}
<h3>قواعد عامة</h3>${D.rules.map(r => `<div class="card rl ${r.k === 'افعل' ? 'do' : 'dont'}"><b>${r.k === 'افعل' ? '✅ افعل' : '⛔ لا تفعل'}</b><p>${esc(r.t)}</p></div>`).join('')}`;
}

function vPlan() {
  const st = parse(D.meta.start), en = parse(D.meta.end), now = new Date(), nowI = iso(now);
  const dd = Math.ceil((st - new Date(nowI.slice(0, 10) + 'T00:00:00')) / 864e5);
  const note = dd > 0 ? `تبدأ الخطة بعد ${dd} يوم (${fmt(st)})` : (nowI > D.meta.end ? 'انتهت الفترة' : 'الخطة جارية');
  return `<div class="card hero"><div class="ring g" style="--p:${Math.round(D.weeks.filter((_, i) => S.weeks[i] === 'تم').length * 100 / D.weeks.length)}"><span>${D.weeks.filter((_, i) => S.weeks[i] === 'تم').length}/${D.weeks.length}</span></div>
<div><b>خطة ${D.weeks.length} أسابيع</b><div class="sm">${fmt(st)} – ${fmt(en)} 2027</div><div class="sm">${note}</div><div class="sm">رمضان تقريبًا: ${fmt(parse(D.meta.rs))} – ${fmt(parse(D.meta.re))}</div></div></div>
<h3>🗺 خطة 9 شهور</h3>
<div class="card sm">من ${fmt(st)} 2027. الشهران الأولان مفصّلان بالأسابيع تحت من الشيت، وباقي الشهور اكتب هدفك لكل شهر وحدّد حالته.</div>
${Array.from({ length: 9 }, (_, m) => { const d0 = new Date(st.getFullYear(), st.getMonth() + m, 1), x = (S.set.ms || {})[m] || {}, ws = D.weeks.filter(w => parse(w.frm).getMonth() === d0.getMonth() && parse(w.frm).getFullYear() === d0.getFullYear()), cur_ = nowI.slice(0, 7) === iso(d0).slice(0, 7);
  return `<div class="card${cur_ ? ' wk now' : ''}"><div class="bh"><b>الشهر ${m + 1}: ${d0.toLocaleDateString('ar-u-nu-latn', { month: 'long', year: 'numeric' })}</b>${ws.length ? `<span class="sm">${ws.length} أسابيع مفصّلة</span>` : ''}</div>${ws.length ? `<div class="kv">${ws.map(w => `أسبوع ${w.n}: ${esc(w.sat)}`).join('<br>')}</div>` : ''}<input class="bn" data-mg="${m}" placeholder="هدف الشهر (اكتبه بنفسك)" value="${esc(x.g || '')}"><div class="chs" data-month="${m}">${chips(x.st, 'data-set')}</div></div>`; }).join('')}
<h3>تفصيل أسابيع الشهرين الأولين</h3>
${D.weeks.map((w, i) => {
    const now = nowI >= w.frm && nowI <= w.to;
    const rows = [['السبت', w.sat], ['الأحد', w.sun], ['الاثنين', w.mon], ['الثلاثاء', w.tue], ['الأربعاء', w.wed], ['الخميس', w.thu], ['التفريغ', w.taf], ['المحتوى', w.content]];
    return `<div class="card wk${now ? ' now' : ''}"><div class="bh"><b>الأسبوع ${w.n}</b><span class="sm">${fmt(parse(w.frm))} – ${fmt(parse(w.to))}</span>${w.ram ? '<span class="tag t3">رمضان</span>' : ''}${now ? '<span class="tag">الآن</span>' : ''}</div>
${rows.map(r => `<div class="kv"><b>${r[0]}:</b> ${esc(r[1])}</div>`).join('')}${w.name ? `<div class="kv"><b>الاسم:</b> ${esc(w.name)}</div>` : ''}
<div class="chs" data-week="${i}">${chips(S.weeks[i], 'data-set')}</div></div>`;
  }).join('')}
<h3>دفعات التفريغ — م. أيمن عبد الرحيم</h3>
${D.batches.map((b, i) => { const x = S.batches[i] || {}; return `<div class="card"><b>${esc(b.n)}: ${esc(b.series)}</b><div class="kv">المحاضرات ${esc(b.lec)} • الأسابيع ${esc(b.weeks)}</div><div class="kv">موعد اقتراح الاسم: ${fmt(parse(b.suggest))}</div>
<input class="bn" data-bn="${i}" placeholder="اسم الكتيب" value="${esc(x.name ?? b.name)}"><div class="chs" data-batch="${i}">${chips(x.st, 'data-set')}</div></div>`; }).join('')}
<div class="card sm">طريقة العمل: تفريغ آلي ← مراجعة على الصوت ← تقسيم وعناوين جانبية ← تخريج الآيات والأحاديث ← كتيب PDF.</div>`;
}

/* ---------- الخطة كجدول إكسل ---------- */
function vGrid() {
  const cell = v => esc(String(v == null ? '' : v)).replace(/\r?\n/g, '<br>');
  const T = (heads, rows, cls = '') => `<div class="xl ${cls}"><table><thead><tr><th class="rn">#</th>${heads.map((h, i) => `<th>${cell(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr><td class="rn">${i + 1}</td>${r.map((c, j) => `<td${j === 0 ? ' class="c1"' : ''}>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const tabs = [['wk', '🗓 الأسبوع الثابت'], ['weeks', '📆 الأسابيع'], ['books', '📚 الكتب']];
  let body = '';
  if (gridT === 'wk') { const w = D.wk || {}; body = (w.rows || []).length ? T(['اليوم', ...(w.heads || []).slice(1)], w.rows) : '<div class="card sm">لسه مفيش خطة. ضيف خطتك الأول.</div>'; }
  else if (gridT === 'weeks') body = D.weeks.length ? T(['الأسبوع', 'من', 'إلى', 'السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'التفريغ', 'المحتوى', 'الحالة'], D.weeks.map((w, i) => [w.n, w.frm, w.to, w.sat, w.sun, w.mon, w.tue, w.wed, w.thu, w.taf, w.content, S.weeks[i] || ''])) : '<div class="card sm">لسه مفيش خطة. ضيف خطتك الأول.</div>';
  else body = D.books.length ? T(['اليوم', 'الفرع', 'الكتاب', 'المؤلف', 'الأسابيع', 'الهدف'], D.books.map(b => [b.day, b.branch, b.book, b.author, b.weeks, b.goal])) : '<div class="card sm">لسه مفيش كتب. ضيف كتبك الأول.</div>';
  return `<div class="gt">${tabs.map(t => `<button data-gt="${t[0]}" class="${gridT === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>${body}<div class="card sm">اسحب الجدول يمين وشمال وفوق وتحت. الصف الأول والعمود الأول ثابتين.</div>`;
}

function nextTxt() {
  const now = new Date();
  for (let k = 0; k < 2; k++) {
    const d = addDays(now, k);
    for (const [n, t] of prayers(d)) if (n !== 'الشروق' && t > now) { const m = Math.round((t - now) / 6e4), h = Math.floor(m / 60); return `الصلاة القادمة: <b>${n}</b> ${hm(t)} — بعد ${h ? h + ' س و ' : ''}${m % 60} د`; }
  }
  return '';
}
let cm = (() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; })();
function monthStats(y, m) {
  const nd = new Date(y, m + 1, 0).getDate(), todayK = iso(new Date()), days = [];
  for (let n = 1; n <= nd; n++) { const k = iso(new Date(y, m, n)); if (k <= todayK) days.push({ k, n, i: dIdx(parse(k)), p: dayPct(k) }); }
  const cnt = days.length, avg = cnt ? Math.round(days.reduce((a, x) => a + x.p, 0) / cnt) : 0;
  const cats = ITEMS.map(it => { let sum = 0, c = 0; days.forEach(x => { if (isNA(it.k, x.i)) return; c++; sum += scoreOf(S.track[x.k], it.k); }); return { ...it, p: c ? Math.round(sum / c) : 0 }; });
  const tr = days.filter(x => S.track[x.k] && x.p > 0);
  const best = days.reduce((a, x) => (!a || x.p > a.p ? x : a), null), worst = tr.length ? tr.reduce((a, x) => (x.p < a.p ? x : a), tr[0]) : null;
  return { nd, cnt, avg, days, cats, tracked: tr.length, hi: days.filter(x => x.p >= 80).length, mid: days.filter(x => x.p >= 50 && x.p < 80).length, lo: days.filter(x => x.p < 50).length, best, worst };
}
function vCal() {
  const first = new Date(cm.y, cm.m, 1), nd = new Date(cm.y, cm.m + 1, 0).getDate(), off = dIdx(first), today = iso(new Date());
  let cells = '';
  for (let i = 0; i < off; i++) cells += '<i></i>';
  for (let n = 1; n <= nd; n++) {
    const dt = new Date(cm.y, cm.m, n), k = iso(dt), has = (S.ev[k] || []).length, tp = S.track[k] ? dayPct(k) : 0, tr = tp > 0;
    cells += `<button class="cd${k === today ? ' tdy2' : ''}${k === cur ? ' sel' : ''}" data-cal="${k}"><b>${n}</b><small>${hijD(dt)}</small><u>${has ? '<s class="e"></s>' : ''}${tr ? `<s class="t ${rcls(tp)}"></s>` : ''}</u></button>`;
  }
  const mn = first.toLocaleDateString(LOC, { month: 'long', year: 'numeric' }), hmn = (() => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { month: 'long', year: 'numeric' }).format(new Date(cm.y, cm.m, 15)); } catch (e) { return ''; } })();
  const d = parse(cur), evs = S.ev[cur] || [];
  return `<div class="dn"><button data-cm="-1">‹</button><div><b>${mn}</b><small>${hmn}</small></div><button data-cm="1">›</button></div>
<div class="card cal"><div class="cw">${DAYS.map(x => `<small>${x.replace('ال', '')}</small>`).join('')}</div><div class="cg">${cells}</div></div>
${(() => { const M = monthStats(cm.y, cm.m); if (!M.cnt) return '<div class="card sm">الإنجاز الشهري يظهر بعد بداية الشهر.</div>'; return `<h3>📈 الإنجاز الشهري — ${mn}</h3>
<div class="card hero"><div class="ring ${rcls(M.avg)}" style="--p:${M.avg}"><span>${M.avg}%</span></div><div><b>متوسط إنجاز الشهر</b><div class="sm">${rate(M.avg)}</div><div class="sm">${M.tracked} يوم مسجّل من ${M.cnt}</div></div></div>
<div class="grid3"><div class="card sc g"><b>${M.hi}</b><small>أيام ≥ 80%</small></div><div class="card sc y"><b>${M.mid}</b><small>أيام 50–79%</small></div><div class="card sc r"><b>${M.lo}</b><small>أيام &lt; 50%</small></div></div>
<div class="card"><b>إنجاز كل يوم</b><div class="mc">${M.days.map(x => `<button data-go="${x.k}" title="${x.n}"><i class="${rcls(x.p)}" style="height:${Math.max(3, x.p)}%"></i><small>${x.n}</small></button>`).join('')}</div>
<div class="sm">${M.best && M.best.p > 0 ? `أفضل يوم: ${M.best.n} (${M.best.p}%)` : ''}${M.worst ? ` • أضعف يوم مسجّل: ${M.worst.n} (${M.worst.p}%)` : ''}</div></div>
${M.cats.map(c => `<div class="card row cat"><span>${c.ic} ${c.t}</span><div class="bar"><i class="${rcls(c.p)}" style="width:${c.p}%"></i></div><b>${c.p}%</b><em class="${rcls(c.p)}">${rate(c.p)}</em></div>`).join('')}
<button class="big" data-rep="1">📄 تقرير الشهر (ملف مستقل)</button>`; })()}
<div class="card"><b>${fmtL(d)}</b><small>${hij(d)}</small>
<div class="pg mini">${prayers(d).map(x => `<div><small>${x[0]}</small><b>${hm(x[1])}</b></div>`).join('')}</div>
<button class="big s" data-go="${cur}">فتح خطة هذا اليوم (${dayPct(cur)}%)</button></div>
<h3>مواعيد وملاحظات هذا اليوم</h3>
${evs.length ? evs.map(e => `<div class="card ev"><div><b>${esc(e.t)}</b><small>${e.tm ? '⏰ ' + e.tm : 'بدون وقت'}${e.rem && e.tm ? ' • مع تنبيه' : ''}</small></div><button data-evdel="${e.id}">🗑</button></div>`).join('') : '<div class="card sm">لا يوجد شيء — أضف موعدًا من الأسفل.</div>'}
<div class="card"><b>إضافة موعد / ملاحظة</b><input id="evt" class="bn" placeholder="العنوان (مثال: اجتماع، موعد دكتور، سداد فاتورة)"><div class="fr"><input id="evm" type="time" class="bn"><label><input type="checkbox" id="evr" checked> تنبيه</label></div><button class="big" data-evadd>➕ إضافة</button></div>`;
}


function reportHTML(y, m) {
  const M = monthStats(y, m), first = new Date(y, m, 1), mn = first.toLocaleDateString(LOC, { month: 'long', year: 'numeric' });
  let hmn = ''; try { hmn = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { month: 'long', year: 'numeric' }).format(new Date(y, m, 15)); } catch (e) { }
  const sym = (k, di, v) => isNA(k, di) ? '—' : v === 'تم' ? '✔' : v === 'جزئي' ? '◐' : v ? '✘' : '·';
  let acT = 0, acD = 0;
  const rows = M.days.map(x => {
    const t = S.track[x.k] || { s: {}, n: '' }, ac = dayActs(x.k), dn = ac.filter(a => S.ad[actKey(x.k, a)]).length; acT += ac.length; acD += dn;
    return `<tr><td>${x.n}</td><td>${DAYS[x.i]}</td>${ITEMS.map(it => `<td>${sym(it.k, x.i, (t.s || {})[it.k])}</td>`).join('')}<td>${ac.length ? dn + '/' + ac.length : '—'}</td><td class="${rcls(x.p)}"><b>${x.p}%</b></td><td class="n">${esc(t.n || '')}</td></tr>`;
  }).join('');
  const css = `*{box-sizing:border-box}body{font-family:Tahoma,Segoe UI,Arial,sans-serif;margin:0;padding:24px;color:#14213d;background:#fff;line-height:1.7}h1{margin:0;font-size:24px}h2{font-size:17px;margin:22px 0 8px;border-bottom:2px solid #17877c;padding-bottom:4px}.sub{color:#5b6b85;font-size:13px}
.k{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.k div{flex:1;min-width:120px;border:1px solid #d5dcea;border-radius:12px;padding:10px;text-align:center}.k b{display:block;font-size:24px}.g{color:#15803d}.y{color:#b45309}.r{color:#b91c1c}
.cat{display:flex;align-items:center;gap:10px;margin:6px 0}.cat span{width:150px}.bar{flex:1;height:12px;background:#e8edf6;border-radius:8px;overflow:hidden}.bar i{display:block;height:100%;background:#17877c}.bar i.y{background:#d97706}.bar i.r{background:#dc2626}.cat b{width:48px}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #d5dcea;padding:4px 5px;text-align:center}th{background:#eef2fa;font-size:11px}td.n{text-align:right;max-width:200px}.np{background:#17877c;color:#fff;border:0;border-radius:10px;padding:10px 18px;font:inherit;cursor:pointer;margin-top:14px}@media print{.np{display:none}body{padding:8px}}`;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الإنجاز الشهري — ${mn}</title><style>${css}</style></head><body>
<h1>📈 تقرير الإنجاز الشهري — ${mn}</h1><div class="sub">${hmn} • أُعدّ من تطبيق خطتي بتاريخ ${fmtL(new Date())}</div>
<div class="k"><div><b class="${rcls(M.avg)}">${M.avg}%</b>متوسط الإنجاز (${rate(M.avg)})</div><div><b>${M.tracked}/${M.cnt}</b>أيام مسجّلة</div><div><b class="g">${M.hi}</b>أيام ≥ 80%</div><div><b class="y">${M.mid}</b>أيام 50–79%</div><div><b class="r">${M.lo}</b>أيام &lt; 50%</div>${acT ? `<div><b>${acD}/${acT}</b>أنشطة منجزة</div>` : ''}</div>
<div class="sub">${M.best && M.best.p > 0 ? `أفضل يوم: ${M.best.n} (${M.best.p}%)` : ''}${M.worst ? ` • أضعف يوم مسجّل: ${M.worst.n} (${M.worst.p}%)` : ''}</div>
<h2>الإنجاز حسب الفئة</h2>${M.cats.map(c => `<div class="cat"><span>${c.ic} ${c.t}</span><div class="bar"><i class="${rcls(c.p)}" style="width:${c.p}%"></i></div><b>${c.p}%</b><em>${rate(c.p)}</em></div>`).join('')}
<h2>تفصيل الأيام</h2><table><thead><tr><th>اليوم</th><th></th>${ITEMS.map(it => `<th>${it.ic}<br>${it.t}</th>`).join('')}<th>الأنشطة</th><th>النسبة</th><th>ملاحظات</th></tr></thead><tbody>${rows}</tbody></table>
<div class="sub" style="margin-top:8px">✔ تم • ◐ جزئي • ✘ لم يتم • · غير مسجّل • — غير مطلوب</div>
<button class="np" onclick="window.print()">🖨 طباعة / حفظ PDF</button></body></html>`;
}


/* ---------- الرئيسية / الأذكار / المصحف ---------- */
let dk = Math.floor(Math.random() * DHK.length), dkn = 0;
const dkHist = [dk]; let dkp = 0, dkTm = 0;
function dkGo(dir) { if (dir < 0) { if (dkp > 0) { dkp--; dk = dkHist[dkp]; } } else if (dkp < dkHist.length - 1) { dkp++; dk = dkHist[dkp]; } else { dk = (dk + 1) % DHK.length; dkHist.push(dk); dkp = dkHist.length - 1; if (dkHist.length > 300) { dkHist.shift(); dkp--; } } }
function dkShow(dir) { const h = $('#dhk'); if (!h) return; dkGo(dir); const t = h.querySelector('.dt'), r = h.querySelector('.dr'); h.classList.add('fd'); setTimeout(() => { if (t) { t.textContent = DHK[dk].t; t.style.fontSize = DHK[dk].t.length > 120 ? '19px' : ''; } if (r) r.textContent = DHK[dk].s; dkn = 0; const n = $('#dkn'); if (n) n.textContent = 0; h.classList.remove('fd'); }, 250); }
const dkRestart = () => { clearInterval(dkTm); dkTm = setInterval(() => { if ($('#dhk') && tab === 'home') dkShow(1); }, 6000); };
dkRestart();
async function dkCopy(btn) { const txt = cleanZ(DHK[dk].t).trim(); try { await navigator.clipboard.writeText(txt); } catch (e) { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (x) { } a.remove(); } if (btn) { const o = btn.textContent; btn.textContent = '✓ اتنسخ'; setTimeout(() => btn.textContent = o, 1200); } }
const cleanZ = z => String(z).replace(/^\(\(\s*/, '').replace(/\s*\)\)\.?$/, '');
const AR9 = n => String(n).replace(/\d/g, c => '٠١٢٣٤٥٦٧٨٩'[c]);
function dhikrCard() {
  return `<div class="dhk" id="dhk"><div class="dt"${DHK[dk].t.length > 120 ? ' style="font-size:19px"' : ''}>${esc(DHK[dk].t)}</div><div class="dr">${esc(DHK[dk].s)}</div><div class="dh">اضغط للعدّ <span id="dkn">${dkn}</span></div><div class="dka"><button data-dkprev="1" title="الذكر السابق">›</button><button data-dknext="1" title="الذكر التالي">‹</button><button data-dkcopy="1">📋 نسخ</button></div></div>`;
}
function vHome() {
  const d = new Date(), t = iso(d), pct = dayPct(t), di = dIdx(d), wk = [];
  const sat = addDays(d, -((d.getDay() + 1) % 7));
  for (let k = 0; k < 7; k++) { const x = addDays(sat, k); wk.push(`<button class="wd${iso(x) === t ? ' on' : ''}" data-go="${iso(x)}"><small>${['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'][k]}</small><b>${x.getDate()}</b></button>`); }
  const now = d.getHours() * 60 + d.getMinutes(), rows = daySched(d).filter(r => r.to > now).slice(0, 4);
  return `
<div class="cov"><img src="${OWN ? 'hero.jpg' : 'logo.png'}" alt=""><div class="cvt"><b>${DAYS[di]}</b><span>${d.getDate()} ${MONTHS_AR[d.getMonth()]} ${d.getFullYear()} م</span><span class="hj">${hij(d)}</span><div class="nx" id="nx">${nextTxt()}</div></div></div>
<div class="lcb" id="lcb">${locHtml()}</div>
<div class="card smt" id="smt">${smartHtml()}</div>
<div class="wkb">${wk.join('')}</div>
${dhikrCard()}
<div class="tiles"><button data-tab="quran"><i>📖</i>المصحف الملوّن</button><button data-adk="sabah"><i>🌅</i>أذكار الصباح</button><button data-adk="masa"><i>🌙</i>أذكار المساء</button><button data-adk="nawm"><i>😴</i>أذكار النوم</button><button data-adk="salat"><i>🕌</i>بعد الصلاة</button><button data-tab="today"><i>✅</i>جدول اليوم</button><button data-isl="tasbih"><i>📿</i>المسبحة</button><button data-isl="qibla"><i>🧭</i>القبلة</button><button data-isl="hijri"><i>🗓</i>المناسبات الهجرية</button><button data-isl="hadith"><i>📜</i>الأحاديث</button></div>
<div class="card hero"><div class="ring ${rcls(pct)}" style="--p:${pct}"><span>${pct}%</span></div><div><b>إنجاز اليوم</b><div class="sm">${rate(pct)}</div></div></div>
<div class="card"><b>⏭ القادم في جدولك</b>${rows.length ? rows.map(r => `<div class="nr"><span>${r.ic || ''} ${esc(r.t)}</span><small>${fromM(r.from)} – ${fromM(r.to)}</small></div>`).join('') : '<div class="sm">خلّصت جدول النهارده 🌿</div>'}<button class="big s" data-tab="today">افتح جدول اليوم كامل</button></div>`;
}
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function adkKey(c) { return iso(new Date()) + ':' + c; }
function adkDone(c) { const m = (S.adk || {})[adkKey(c)] || {}; return ADK[c].i.every((x, i) => (m[i] || 0) >= x.c); }
function vAdhkar() {
  const A = ADK[adkCat], m = ((S.adk || {})[adkKey(adkCat)]) || {};
  const done = A.i.filter((x, i) => (m[i] || 0) >= x.c).length;
  return `<div class="adt">${Object.keys(ADK).map(k => `<button data-adk="${k}" class="${k === adkCat ? 'on' : ''}">${esc(ADK[k].t.replace('الأذكار بعد السلام من الصلاة', 'بعد الصلاة').replace('أذكار ', ''))}${adkDone(k) ? ' ✓' : ''}</button>`).join('')}</div>
<div class="card"><b>${esc(A.t)}</b><div class="sm">أنجزت ${done} من ${A.i.length} • اضغط على الذكر لتعدّه</div></div>
${A.i.map((x, i) => { const n = m[i] || 0, fin = n >= x.c; return `<div class="adi${fin ? ' fin' : ''}" data-ak="${i}"><div class="adh"><span class="adn">${AR9(i + 1)}</span>${x.c > 1 ? `<span class="adx">×${AR9(x.c)}</span>` : '<span class="adx">مرة واحدة</span>'}</div><div class="adz">${esc(cleanZ(x.z))}</div>${x.d ? `<div class="sm">${esc(x.d)}</div>` : ''}${x.r ? `<div class="sm">📖 ${esc(x.r)}</div>` : ''}<div class="adc">${fin ? '✅ تم' : (x.c > 1 ? `${n} / ${x.c}` : 'اضغط للإتمام')}</div></div>`; }).join('')}
<button class="big s" data-akreset="1">↩️ إعادة تعيين أذكار اليوم لهذا القسم</button>
<div class="sm">المصدر: حصن المسلم (الأذكار من القرآن والسنة).</div>`;
}
async function loadQ() {
  if (window.MUSHAF) return;
  await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'mushaf.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  await new Promise(ok => { const sc = document.createElement('script'); sc.src = 'gharib.js'; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
}
const mqFonts = {};
let mqBs = 0;
function mqBase() { if (mqBs) return; mqBs = 1; const st = document.createElement('style'); st.textContent = "@font-face{font-family:QCF4_QBSML;src:url(mushaf/QCF4_QBSML.woff2) format('woff2');font-display:block}@font-face{font-family:QCF4_Hafs_01;src:url(mushaf/QCF4_Hafs_01_W.woff2) format('woff2');font-display:block}@font-face{font-family:AmiriQ;src:url(mushaf/AmiriQuran.woff2) format('woff2');font-display:block}"; document.head.appendChild(st); }
function mqFont(n) {
  const nm = 'QCF4_Hafs_' + String(n).padStart(2, '0');
  if (!mqFonts[nm]) { mqFonts[nm] = 1; const st = document.createElement('style'); st.textContent = `@font-face{font-family:${nm};src:url(mushaf/${nm}_W.woff2) format('woff2');font-display:block}`; document.head.appendChild(st); }
  return nm;
}
function mqSurahOf(pg) { const L = window.MUSHAF.p[pg - 1][1]; let sa = null; for (const l of L) if (l[0] === 'h') sa = l[2]; if (sa) return sa; let best = 1; window.MUSHAF.s.forEach((x, i) => { if (x[1] <= pg) best = i + 1; }); return best; }
function mqChips(pg, l) {
  const r = lineRules(l[1]), ks = Object.keys(r); if (!ks.length) return '';
  return `<button class="mt" data-mt="${pg}:${window.MUSHAF.p[pg - 1][1].indexOf(l)}">${ks.slice(0, 5).map(k => `<i style="background:${TJ[k].c}"></i>`).join('')}</button>`;
}
function mqPanel(pg, ln) {
  const M = window.MUSHAF, L = ln != null ? M.p[pg - 1][1][ln] : null, R = L ? lineRules(L[1]) : pageRules(M, pg), G = (window.GHARIB && window.GHARIB[pg]) || [];
  const rules = Object.keys(R).map(k => `<div class="mpr"><b style="color:${TJ[k].c}">● ${TJ[k].n}</b> <small>×${AR9(R[k].length)}</small><div>${TJ[k].d}</div><div class="mpx">${[...new Set(R[k].map(x => x.replace(/\s/g, '')))].slice(0, 5).join(' • ')}</div></div>`).join('') || '<div class="sm">مفيش أحكام ملوّنة هنا.</div>';
  const ov = document.createElement('div'); ov.id = 'mpn';
  ov.innerHTML = `<div class="mpb"><div class="hzh"><b>${L ? 'أحكام السطر ' + AR9(ln + 1) : 'أحكام الصفحة'} • ص ${AR9(pg)}</b><button id="mpx">✕</button></div>${rules}${L ? '' : `<div class="sm" style="margin:10px 0 4px">📚 فهرس معاني الكلمات الصعبة (${AR9(G.length)})</div>${G.map(g => `<div class="mgr"><b>${g[0]}</b>: ${g[1]}</div>`).join('') || '<div class="sm">لا توجد كلمات غريبة في هذه الصفحة.</div>'}<div class="sm" style="margin-top:6px">المصدر: «الميسر في الغريب» — مجمع الملك فهد/المركز الإسلامي، مفتوح المصدر.</div>`}</div>`;
  document.body.appendChild(ov); ov.onclick = e => { if (e.target === ov || e.target.id === 'mpx') ov.remove(); };
}
function mqPageHtml(pg) {
  mqBase(); const D = window.MUSHAF.p[pg - 1], f = 'AmiriQ';
  return `<div class="mqp" data-pg="${pg}">` + D[1].map(l => l[0] === 'h' ? `<div class="mql mqh" style="font-family:QCF4_QBSML">${l[1]}</div>` : l[0] === 'b' ? `<div class="mql mqb" style="font-family:QCF4_Hafs_01">${l[1]}</div>` : `<div class="mql mqw${l[2] ? ' sh' : ''}" style="font-family:${f}">${mqChips(pg, l)}${l[1].map(c => `<span>${c}</span>`).join('')}</div>`).join('') + '</div>';
}
async function mqFit() {
  const el = document.querySelector('.mqp'); if (!el) return;
  const pg = +el.dataset.pg, D = window.MUSHAF.p[pg - 1];
  try { await Promise.all([document.fonts.load('40px AmiriQ'), document.fonts.load('40px QCF4_Hafs_01'), document.fonts.load('40px QCF4_QBSML')]); } catch (e) { }
  if (!document.contains(el)) return;
  const W = el.clientWidth - 8 - 30; el.style.fontSize = '40px';
  let mx = 1, hd = 1; el.querySelectorAll('.mqw:not(.sh)').forEach(l => { l.style.cssText += ';width:max-content;gap:.22em'; mx = Math.max(mx, l.getBoundingClientRect().width); l.style.width = ''; });
  const h = el.querySelector('.mqh'); if (h) { h.style.width = 'max-content'; hd = h.getBoundingClientRect().width; h.style.width = ''; }
  const fs = Math.max(12, Math.min(40 * W / mx, 44)); el.style.fontSize = fs + 'px';
  el.querySelectorAll('.mqh').forEach(x => x.style.fontSize = (fs * Math.min(1.6, W / (hd * fs / 40))) + 'px');
}
function vQuran() {
  if (!window.MUSHAF) { loadQ().then(() => { if (tab === 'quran') render(); }).catch(() => { const v = $('#view'); if (v && tab === 'quran') v.innerHTML = '<div class="card">تعذّر تحميل المصحف</div>'; }); return '<div class="card">⏳ جارٍ تجهيز المصحف…</div>'; }
  const M = window.MUSHAF, last = S.set.qpg || 0;
  if (qs == null) return `<div class="card hero"><div><b>📖 مصحف المدينة الملوّن بأحكام التجويد</b><div class="sm">٦٠٤ صفحة • ١٥ سطر • رواية حفص عن عاصم • بدون إنترنت</div></div></div>
${last ? `<button class="big" data-qp="${last}">▶️ كمّل من آخر صفحة: ${AR9(last)} — سورة ${M.s[mqSurahOf(last) - 1][0]}</button>` : `<button class="big" data-qp="1">▶️ ابدأ القراءة</button>`}
${(S.set.hifz || []).length ? `<div class="sm" style="margin:8px 2px">🎙 آخر تدقيقات حفظك</div>${S.set.hifz.slice(0, 5).map(h => `<div class="rowh">ص ${AR9(h.pg)} (سطر ${AR9(h.from)}–${AR9(h.to)}) — <b>${AR9(h.err)} خطأ</b> • دقة ${AR9(h.acc)}٪ <small>${new Date(h.t).toLocaleDateString('ar-SA')}</small></div>`).join('')}` : ''}
<div class="mjump"><input id="qj" type="number" min="1" max="604" inputmode="numeric" placeholder="رقم الصفحة"><button data-qjump="1">اذهب</button></div>
<div class="sm" style="margin:8px 2px">الأجزاء</div><div class="mjuz">${Array.from({ length: 30 }, (_, i) => `<button data-qp="${i ? 2 + 20 * i : 1}">${AR9(i + 1)}</button>`).join('')}</div>
<input id="qf" type="text" placeholder="🔎 ابحث عن سورة…" class="qfi">
<div class="qlist" id="ql">${M.s.map((n, i) => `<button data-qp="${n[1]}"><span>${AR9(i + 1)}</span> ${n[0]}<small>ص ${AR9(n[1])}</small></button>`).join('')}</div>`;
  const pg = qs;
  return `<div class="qh"><button data-qs="-1">‹ الفهرس</button><b>سورة ${M.s[mqSurahOf(pg) - 1][0]}</b><small>جزء ${AR9(Math.min(30, pg < 22 ? 1 : Math.floor((pg - 2) / 20) + 1))}</small></div>
<div class="mnav"><button data-qp="${Math.min(604, pg + 1)}" ${pg >= 604 ? 'disabled' : ''}>‹ التالية</button><span>صفحة <input id="qj" type="number" min="1" max="604" value="${pg}" inputmode="numeric"> / ٦٠٤</span><button data-qp="${Math.max(1, pg - 1)}" ${pg <= 1 ? 'disabled' : ''}>السابقة ›</button></div>
<div class="mnav"><button data-mpn="${pg}">📚 أحكام + معاني</button><button data-mtf="${pg}">📖 تفسير</button><button data-mls="${pg}">🔊 استماع</button></div>
<div class="mpaper" id="mpaper">${mqPageHtml(pg)}</div>
<button class="big" data-hifz="${pg}" style="margin:8px 0">🎙 دقّق حفظي لهذه الصفحة</button>
<div class="mnav"><button data-qp="${Math.min(604, pg + 1)}" ${pg >= 604 ? 'disabled' : ''}>‹ التالية</button><button data-qsave="${pg}">${S.set.qpg === pg ? '🔖 موضع قراءتي' : '🔖 احفظ موضعي هنا'}</button><button data-qp="${Math.max(1, pg - 1)}" ${pg <= 1 ? 'disabled' : ''}>السابقة ›</button></div>
<div class="sm" style="text-align:center">اسحب الصفحة بإصبعك يمين = التالية، شمال = السابقة</div>`;
}
function adkTap(i) {
  S.adk = S.adk || {}; const k = adkKey(adkCat), m = S.adk[k] = S.adk[k] || {}, x = ADK[adkCat].i[i];
  m[i] = Math.min(x.c, (m[i] || 0) + 1);
  if (adkDone(adkCat)) {
    const it = { sabah: 'adhkar_m', masa: 'adhkar_e' }[adkCat];
    if (it) { const t = S.track[iso(new Date())] = S.track[iso(new Date())] || { s: {}, n: '' }; t.s[it] = 'تم'; }
    toast('تم إكمال ' + ADK[adkCat].t + ' ✅');
  }
  save(); render();
}
document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-ak],#dhk'); if (!t) return;
  if (t.id === 'dhk') { dkn++; const n = $('#dkn'); if (n) n.textContent = dkn; return; }
  if (t.dataset.isl) { openIslam(t.dataset.isl, { S, save, toast, place }); return; }
  if (t.dataset.mtf) { tafsirOpen(+t.dataset.mtf); return; }
  if (t.dataset.mls) { listenOpen(+t.dataset.mls, { S, save }); return; }
  if (t.dataset.mpn) { mqPanel(+t.dataset.mpn); return; }
  if (t.dataset.mt) { const [a, b] = t.dataset.mt.split(':'); mqPanel(+a, +b); return; }
  if (t.dataset.hifz) { hifzOpen({ pg: +t.dataset.hifz, MUSHAF: window.MUSHAF, S, save, toast, after: render }); return; }
  if (t.dataset.dknext) { e.stopPropagation(); dkShow(1); dkRestart(); return; }
  if (t.dataset.dkprev) { e.stopPropagation(); dkShow(-1); dkRestart(); return; }
  if (t.dataset.dkcopy) { e.stopPropagation(); dkCopy(t); return; }
  if (t.dataset.adk) { adkCat = t.dataset.adk; tab = 'adhkar'; $('#view').scrollTop = 0; render(); return; }
  if (t.dataset.ak !== undefined) { adkTap(+t.dataset.ak); return; }
  if (t.dataset.akreset) { (S.adk = S.adk || {})[adkKey(adkCat)] = {}; save(); render(); return; }
  if (t.dataset.qp !== undefined) { const n = Math.max(1, Math.min(604, +t.dataset.qp || 1)); qs = n; S.set.qpg = n; save(); $('#view').scrollTop = 0; render(); return; }
  if (t.dataset.qs !== undefined) { const n = +t.dataset.qs; qs = n < 0 ? null : n; $('#view').scrollTop = 0; render(); return; }
  if (t.dataset.qjump) { const n = +($('#qj').value || 0); if (n >= 1 && n <= 604) { qs = n; S.set.qpg = n; save(); render(); } return; }
  if (t.dataset.qsave) { S.set.qpg = +t.dataset.qsave; save(); toast('تم حفظ موضع القراءة — صفحة ' + AR9(S.set.qpg)); render(); return; }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'qf') { const q = e.target.value.trim(); document.querySelectorAll('#ql button').forEach(b => b.style.display = !q || b.textContent.includes(q) ? '' : 'none'); } });

document.addEventListener('touchstart', e => { const p = e.target.closest && e.target.closest('#mpaper'); window.__sw = p ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', e => { const w = window.__sw; window.__sw = null; if (!w || qs == null) return; const dx = e.changedTouches[0].clientX - w[0], dy = e.changedTouches[0].clientY - w[1]; if (Math.abs(dx) > 70 && Math.abs(dx) > 1.6 * Math.abs(dy)) { const n = Math.max(1, Math.min(604, qs + (dx > 0 ? 1 : -1))); if (n !== qs) { qs = n; S.set.qpg = n; save(); $('#view').scrollTop = 0; render(); } } }, { passive: true });
document.addEventListener('change', e => { if (e.target.id === 'qj' && qs != null) { const n = +e.target.value; if (n >= 1 && n <= 604) { qs = n; S.set.qpg = n; save(); render(); } } });
window.addEventListener('resize', () => { if (tab === 'quran' && qs != null) mqFit(); });
/* الموقع الحالي: الحي + المدينة + الوقت (بيتحدّث لوحده) */
const distKm = (a, b, c, d) => { const r = x => x * Math.PI / 180, h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const clk = () => { const d = new Date(); return d.toLocaleTimeString('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }); };
const WXC = c => c === 0 ? ['☀️', 'صافي'] : c <= 2 ? ['⛅', 'غائم جزئياً'] : c === 3 ? ['☁️', 'غائم'] : c <= 48 ? ['🌫️', 'ضباب / غبار'] : c <= 57 ? ['🌦️', 'رذاذ'] : c <= 67 ? ['🌧️', 'مطر'] : c <= 77 ? ['❄️', 'ثلج'] : c <= 82 ? ['🌧️', 'زخات مطر'] : ['⛈️', 'عواصف رعدية'];
function wxHtml() { const w = S.wx; if (!w) return '<div class="lr3"><span class="lw">🌡️ جارٍ جلب الحرارة…</span></div>'; const [ic, tx] = WXC(w.code); return `<div class="lr3"><span class="lt1">${ic} ${Math.round(w.temp)}°</span><span class="lw">${tx}<br><small>يُحَس كأنها ${Math.round(w.feel)}° • رطوبة ${Math.round(w.hum)}%</small></span></div>`; }
function locHtml() { const L = S.loc, nm = L && L.area ? L.area : (L ? 'موقعي' : place()[0]); const co = L && L.lat != null ? `${(+L.lat).toFixed(5)}° ، ${(+L.lng).toFixed(5)}°` : ''; return `<div class="lr1"><span class="lp">📍</span><span class="lnm">${nm}</span><span class="lcc" id="lcc">${clk()}</span></div><div class="lr2">${L && L.city && L.city !== nm ? `<span class="lcy">${L.city}</span>` : ''}${co ? `<span class="lco" dir="ltr">${co}</span>` : ''}</div>${wxHtml()}`; }

/* ===== مساعد يومك الذكي: طقس + غبار + أشعة + GPS + الصلاة + جدولك ===== */
async function wxExtra(la, lo) {
  const x = {};
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=wind_speed_10m&daily=uv_index_max,precipitation_probability_max,temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto`); const j = await r.json(); if (j.current) x.wind = j.current.wind_speed_10m; if (j.daily) { x.uv = (j.daily.uv_index_max || [])[0]; x.rain = (j.daily.precipitation_probability_max || [])[0]; x.tmax = (j.daily.temperature_2m_max || [])[0]; x.tmin = (j.daily.temperature_2m_min || [])[0]; } } catch (e) { }
  try { const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${la}&longitude=${lo}&current=us_aqi,pm10,dust`); const c = (await r.json()).current; if (c) { x.aqi = c.us_aqi; x.pm10 = c.pm10; x.dust = c.dust; } } catch (e) { }
  return x;
}
function smartTips() {
  const d = new Date(), h = d.getHours(), now = h * 60 + d.getMinutes(), w = S.wx, x = (w && w.x) || {}, T = [];
  const feel = w ? w.feel : null, dow = d.getDay();
  const hd = +new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric' }).format(d);
  if (feel != null) {
    if (feel >= 42) T.push(['🥵', 'الحر شديد (محسوس ' + Math.round(feel) + '°): ماتقفش في الشمس من 11 لـ4، واشرب مية كل ساعة، وشغل الموقع يتأجل لو ينفع.']);
    else if (feel >= 36) T.push(['🌡️', 'الجو حر (محسوس ' + Math.round(feel) + '°): خد مية معاك واشرب على فترات، وخلّي الشغل بره الصبح بدري أو بعد العصر.']);
    else if (feel <= 12) T.push(['🧥', 'الجو بارد (محسوس ' + Math.round(feel) + '°): البس طبقات، خصوصاً بدري الصبح.']);
  }
  if (x.uv != null && x.uv >= 8) T.push(['🕶️', 'الأشعة فوق البنفسجية عالية (' + Math.round(x.uv) + '): نضارة وواقي شمس وكاب لو هتنزل موقع.']);
  if ((x.aqi != null && x.aqi > 100) || (x.pm10 != null && x.pm10 > 150) || (x.dust != null && x.dust > 150)) T.push(['😷', 'غبار/تلوث عالي النهارده' + (x.aqi != null ? ' (AQI ' + Math.round(x.aqi) + ')' : '') + ': ماسك لو هتتأخر بره، وخلّي التمرين جوّه.']);
  if (x.rain != null && x.rain >= 50) T.push(['🌧️', 'احتمال مطر ' + Math.round(x.rain) + '%: الطرق ممكن تتزحم، ومواقع المشاريع والحفريات محتاجة حذر، وتأكد إن اللوحات والكابلات مأمّنة.']);
  if (x.wind != null && x.wind >= 35) T.push(['💨', 'رياح قوية (' + Math.round(x.wind) + ' كم/س): مفيش شغل على سلالم أو سقالات أو رافعات النهارده.']);
  if (w && w.code >= 95) T.push(['⛈️', 'عواصف رعدية: بلاش شغل كهرباء مكشوف بره، وخلّي الأجهزة مفصولة.']);
  /* الصلاة والتركيز */
  try {
    const pr = []; for (let k = 0; k < 2; k++) for (const [n, t] of prayers(addDays(d, k))) if (n !== 'الشروق') pr.push([n, t]);
    const nxt = pr.find(p => p[1] > d), prv = [...pr].reverse().find(p => p[1] <= d);
    if (nxt) {
      const m = Math.round((nxt[1] - d) / 6e4);
      if (m <= 25) T.push(['🕌', 'فاضل ' + m + ' د على ' + nxt[0] + ': خلّص اللي في إيدك وتوضّا، ودور على أقرب مسجد.']);
      else if (m >= 75 && h >= 5 && h < 22 && !(nxt[0] === 'العشاء' && m > 180)) T.push(['🎯', 'عندك نافذة تركيز ' + Math.floor(m / 60) + ' س' + (m % 60 ? ' و' + (m % 60) + ' د' : '') + ' قبل ' + nxt[0] + ': ده وقت الشغل الثقيل (تصميم/مراجعة)، والموبايل صامت.']);
    }
    const mg = prayers(d).find(p => p[0] === 'المغرب'); if (mg && mg[1] > d && h >= 7) { const m = Math.round((mg[1] - d) / 6e4); if (m < 180) T.push(['🌇', 'الضوء الطبيعي ينتهي بعد ' + Math.floor(m / 60) + ' س و' + (m % 60) + ' د (المغرب ' + hm(mg[1]) + '): زيارات الموقع خلّصها قبله.']); }
    if (feel != null && feel >= 34 && prv && nxt) { const asr = prayers(d).find(p => p[0] === 'العصر'); if (asr && asr[1] > d) T.push(['🚶', 'لو هتمشي أو تتمرن: بعد العصر أو بعد المغرب، مش دلوقتي.']); }
  } catch (e) { }
  /* جدولك */
  try { const left = daySched(d).filter(r => r.to > now); if (left.length) T.push(['📋', 'فاضل ' + left.length + ' بند في جدول النهارده، وأقربهم: ' + (left[0].t || '') + ' الساعة ' + fromM(left[0].from) + '.']); else if (h >= 16) T.push(['🌿', 'خلّصت جدولك — وقت راحة أو مراجعة بكرة.']); } catch (e) { }
  /* سنن اليوم */
  if (dow === 5) T.push(['📿', 'يوم الجمعة: سورة الكهف، وكثرة الصلاة على النبي ﷺ، وساعة الإجابة قبل المغرب.']);
  if (dow === 1 || dow === 4) T.push(['🌙', 'النهارده ' + (dow === 1 ? 'الإثنين' : 'الخميس') + ': صيام مستحب لو نويت.']);
  if (hd >= 13 && hd <= 15) T.push(['🌕', 'الأيام البيض (' + hd + ' هجري): صيامها مستحب.']);
  if (h >= 22 || h < 4) T.push(['😴', 'الوقت متأخر: نام بدري علشان قيام الفجر ويوم بكرة، وأذكار النوم.']);
  return T;
}
function smartHtml() {
  const T = smartTips(), w = S.wx, x = (w && w.x) || {};
  const ch = [];
  if (x.tmax != null) ch.push('🌡️ ' + Math.round(x.tmin) + '–' + Math.round(x.tmax) + '°');
  if (x.uv != null) ch.push('☀️ UV ' + Math.round(x.uv));
  if (x.wind != null) ch.push('💨 ' + Math.round(x.wind) + ' كم/س');
  if (x.aqi != null) ch.push('🫁 AQI ' + Math.round(x.aqi));
  if (x.rain != null) ch.push('🌧️ ' + Math.round(x.rain) + '%');
  const gps = S.loc && S.loc.lat != null ? '<small class="gp">📡 مبني على موقعك الحالي (GPS)</small>' : '<small class="gp">⚠ شغّل الموقع علشان النصايح تبقى دقيقة</small>';
  return `<b>🧠 مساعد يومك</b>${ch.length ? '<div class="chs">' + ch.map(c => '<span>' + c + '</span>').join('') + '</div>' : ''}${T.length ? T.map(t => `<div class="tp"><i>${t[0]}</i><span>${esc(t[1])}</span></div>`).join('') : '<div class="sm">مفيش حاجة مهمة دلوقتي — يوم هادي 🌿</div>'}${gps}`;
}
const smartRefresh = () => { const e = $('#smt'); if (e) e.innerHTML = smartHtml(); };
let wxBusy = false;
async function wxUpdate(force) {
  const la = S.loc ? S.loc.lat : S.set.lat, lo = S.loc ? S.loc.lng : S.set.lng; if (la == null || lo == null || wxBusy) return;
  const w = S.wx; if (!force && w && w.x && Date.now() - w.t < 600000 && distKm(w.lat, w.lng, la, lo) < 5) return; wxBusy = true;
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code&timezone=auto`); const c = (await r.json()).current; if (c && c.temperature_2m != null) { S.wx = { lat: la, lng: lo, t: Date.now(), temp: c.temperature_2m, feel: c.apparent_temperature, hum: c.relative_humidity_2m, code: c.weather_code }; S.wx.x = await wxExtra(la, lo); save(); const b = $('#lcb'); if (b) b.innerHTML = locHtml(); smartRefresh(); } } catch (e) { }
  wxBusy = false;
}
let locBusy = false;
async function locUpdate(force) {
  if (locBusy || !navigator.geolocation || (S.set.autoLoc === false && !force)) return; locBusy = true;
  try {
    const p = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }));
    const la = p.coords.latitude, lo = p.coords.longitude, L = S.loc, moved = !L || distKm(L.lat, L.lng, la, lo) > 0.7;
    if (moved || !L.area || force) {
      let area = !moved && L ? L.area : '', city = !moved && L ? L.city : '';
      try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=ar&lat=${la}&lon=${lo}`); const a = (await r.json()).address || {}; area = a.suburb || a.neighbourhood || a.quarter || a.city_district || a.village || a.hamlet || area; city = a.city || a.town || a.state || a.county || city; } catch (e) { }
      S.loc = { lat: la, lng: lo, area, city, t: Date.now() };
    }
    if (S.set.autoLoc !== false && (S.set.lat == null || S.set.city !== 'gps' || distKm(S.set.lat, S.set.lng, la, lo) > 8)) { S.set.lat = la; S.set.lng = lo; S.set.city = 'gps'; save(); sched(); render(); }
    else { save(); const b = $('#lcb'); if (b) b.innerHTML = locHtml(); }
    wxUpdate(force);
    if (force) toast('📍 ' + ((S.loc && S.loc.area) || 'تم تحديد موقعك'));
  } catch (e) { if (force) toast('تعذر تحديد الموقع — فعّل الموقع وصلاحيته'); }
  locBusy = false;
}
function render() {
  const v = $('#view'), top = v.scrollTop;
  v.innerHTML = { home: vHome, adhkar: vAdhkar, quran: vQuran, today: vToday, work: vWork, week: vWeek, books: vBooks, content: vContent, cal: vCal, plan: vPlan, grid: vGrid }[tab]();
  v.scrollTop = top; document.body.classList.toggle('lt', tab === 'home');
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#sub').textContent = fmt(new Date()) + ' • ' + hij(new Date());
  if (tab === 'quran' && qs != null && window.MUSHAF) mqFit();
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (workClick(t)) return;
  if (t.dataset.gt) { gridT = t.dataset.gt; render(); return; }
  if (t.dataset.tab) { tab = t.dataset.tab; $('#view').scrollTop = 0; render(); return; }
  if (t.id === 'gear') { openSheet(); return; }
  if (t.dataset.nav !== undefined) { cur = t.dataset.nav === '0' ? iso(new Date()) : iso(addDays(parse(cur), +t.dataset.nav)); $('#view').scrollTop = 0; render(); return; }
  if (t.dataset.wk) { cur = iso(addDays(parse(cur), +t.dataset.wk)); render(); return; }
  if (t.dataset.cm) { cm.m += +t.dataset.cm; if (cm.m < 0) { cm.m = 11; cm.y--; } if (cm.m > 11) { cm.m = 0; cm.y++; } render(); return; }
  if (t.dataset.cal) { cur = t.dataset.cal; render(); return; }
  if (t.hasAttribute('data-evadd')) { const ti = $('#evt').value.trim(); if (!ti) { toast('اكتب العنوان'); return; } (S.ev[cur] = S.ev[cur] || []).push({ id: Date.now() + '', t: ti, tm: $('#evm').value, rem: $('#evr').checked }); S.ev[cur].sort((a, b) => (a.tm || '99').localeCompare(b.tm || '99')); save(); render(); sched(); return; }
  if (t.dataset.evdel) { S.ev[cur] = (S.ev[cur] || []).filter(e => e.id !== t.dataset.evdel); save(); render(); sched(); return; }
  if (t.dataset.ad !== undefined) { const a = dayActs(cur)[+t.dataset.ad]; if (a) { const k = actKey(cur, a); S.ad[k] = !S.ad[k]; tsync('u_' + hk(k), S.ad[k]); save(); render(); } return; }
  if (t.dataset.nfix) { nfix(); return; }
  if (t.dataset.nsync) { openSheet(); return; }
  if (t.dataset.rep) { if (!monthStats(cm.y, cm.m).cnt) { toast('لا توجد أيام في هذا الشهر بعد'); return; } out('khotati-report-' + cm.y + '-' + String(cm.m + 1).padStart(2, '0') + '.html', reportHTML(cm.y, cm.m), 'text/html'); return; }
  if (t.dataset.go) { cur = t.dataset.go; tab = 'today'; $('#view').scrollTop = 0; render(); return; }
  if (t.dataset.sr !== undefined) { const i = t.dataset.sr; S.series[i] = Math.max(0, (S.series[i] || 0) + +t.dataset.d); save(); render(); return; }
  if (t.dataset.gym !== undefined) { const x = S.track[cur] = S.track[cur] || { s: {}, n: '' }, i = +t.dataset.gym, n = gymParts(PLAN[dIdx(parse(cur))]).parts.length; x.g = x.g || []; x.g = x.g.includes(i) ? x.g.filter(a => a !== i) : [...x.g, i]; x.s.gym = x.g.length === 0 ? undefined : x.g.length >= n ? 'تم' : 'جزئي'; save(); render(); return; }
  if (t.hasAttribute('data-set')) {
    const box = t.parentElement, v = t.dataset.v;
    const flip = o => { o[box.dataset.k] = undefined; };
    if (box.dataset.item) { const x = S.track[cur] = S.track[cur] || { s: {}, n: '' }; x.s[box.dataset.item] = x.s[box.dataset.item] === v ? undefined : v; }
    else if (box.dataset.book !== undefined) { const i = box.dataset.book; S.books[i] = S.books[i] === v ? undefined : v; }
    else if (box.dataset.month !== undefined) { const i = box.dataset.month; S.set.ms = S.set.ms || {}; const x = S.set.ms[i] = S.set.ms[i] || {}; x.st = x.st === v ? undefined : v; }
    else if (box.dataset.week !== undefined) { const i = box.dataset.week; S.weeks[i] = S.weeks[i] === v ? undefined : v; }
    else if (box.dataset.batch !== undefined) { const i = box.dataset.batch, x = S.batches[i] = S.batches[i] || {}; x.st = x.st === v ? undefined : v; }
    save(); render();
  }
});
document.addEventListener('change', e => { if (e.target.id === 'actd' || e.target.id === 'actf') { sched(); render(); } if (e.target.dataset.rn !== undefined) render(); });
document.addEventListener('input', e => {
  if (e.target.id === 'actd') { const v = e.target.value; if (v.trim()) S.acts[cur] = v; else delete S.acts[cur]; save(); $('#actl').innerHTML = actListHTML(cur); }
  if (e.target.id === 'actf') { S.set.daily = e.target.value; save(); $('#actl').innerHTML = actListHTML(cur); }
  if (e.target.dataset.rn !== undefined) { const x = S.track[cur] = S.track[cur] || { s: {}, n: '' }; x.rn = x.rn || {}; x.rn[e.target.dataset.rn] = e.target.value; save(); }
  if (e.target.id === 'note') { const x = S.track[cur] = S.track[cur] || { s: {}, n: '' }; x.n = e.target.value; save(); }
  if (e.target.dataset.mg !== undefined) { S.set.ms = S.set.ms || {}; const x = S.set.ms[e.target.dataset.mg] = S.set.ms[e.target.dataset.mg] || {}; x.g = e.target.value; save(); }
  if (e.target.dataset.bn !== undefined) { const x = S.batches[e.target.dataset.bn] = S.batches[e.target.dataset.bn] || {}; x.name = e.target.value; save(); }
});

/* ---------- backup / export ---------- */
const AF = appFolder('خطتي', 'خطتي');
async function out(name, text, mime) {
  try { AF.out(name, text); } catch (e) { }
  if (Capacitor.isNativePlatform()) {
    try {
      const r = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: name, files: [r.uri], dialogTitle: 'حفظ أو مشاركة' });
    } catch (e) { if (!/cancel/i.test(String(e.message))) toast('تعذر: ' + e.message); }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast('تم التنزيل: ' + name);
  }
}
const stamp = () => iso(new Date());
function csv() {
  const head = ['التاريخ', 'اليوم', ...ITEMS.map(i => i.t), 'نسبة اليوم', 'ملاحظات'];
  const rows = Object.keys(S.track).sort().map(d => { const x = S.track[d], di = dIdx(parse(d)); return [d, DAYS[di], ...ITEMS.map(i => isNA(i.k, di) ? 'غير مطلوب' : (x.s[i.k] || 'لم يتم')), dayPct(d) + '%', (x.n || '').replace(/\n/g, ' ')]; });
  return '\ufeff' + [head, ...rows].map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
}
/* ---------- notifications ---------- */
const NI = { perm: '', exact: '' };
const KhAlarm = registerPlugin('KhAlarm');
const KhSpeak = registerPlugin('KhSpeak');
const DESK = () => (typeof window !== 'undefined' && window.khotatiDesk) || null;
function buildList(back = 0) {
  const now = new Date(), from = new Date(now.getTime() - back), N = S.set.n, pT = +S.set.preT || 0, list = []; let evn = 0;
  const add = (id, at, title, body, ch, pre, speak, snd) => { if (at > from) list.push({ id, title, body, channelId: ch, pre: !!pre, speak: speak || '', snd: snd || '', schedule: { at, allowWhileIdle: true } }); };
  const addT = (id, at, title, body, ch = 'plan') => { add(id, at, title, body, ch); if (pT > 0) add(id + 200, new Date(at.getTime() - pT * 6e4), `⏰ بعد ${pT === 1 ? 'دقيقة' : pT === 2 ? 'دقيقتين' : pT + ' د'}: ${title}`, body, ch, 1); };
  const atT = (d, hh, mm) => { const x = new Date(d); x.setHours(hh, mm, 0, 0); return x; };
  for (let k = 0; k < 7; k++) {
    const d = addDays(now, k), di = dIdx(d), base = (k + 1) * 1000, pr = prayers(d), pp = p => pr.find(x => x[0] === p)[1], hd = hij(d), key = iso(d);
    if (N.pray) {
      ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'].forEach((n, i) => {
        const t = pp(n); add(base + i, t, `🕌 حان وقت صلاة ${n}`, `${hm(t)} • ${hd}`, 'pray', 0, S.set.adhan === false ? '' : `حان الآن موعد أذان ${n}`, S.set.adhan === false ? '' : (n === 'الفجر' ? 'adhan_fajr' : 'adhan'));
        if (S.set.pre > 0) add(base + 10 + i, new Date(t.getTime() - S.set.pre * 6e4), `بعد ${S.set.pre} دقائق: صلاة ${n}`, hm(t), 'pray', 1);
        if (+S.set.near > 0) add(base + 70 + i, new Date(t.getTime() - S.set.near * 6e4), `🕌 اقتربت صلاة ${n}`, `بعد ${S.set.near === 1.5 ? 'دقيقة ونصف' : S.set.near === 2 ? 'دقيقتين' : S.set.near + ' دقائق'} — ${hm(t)}`, 'pray', 1, `اقتربت صلاة ${n}`);
      });
      add(base + 5, pp('الشروق'), '🌅 الشروق', 'انتهى وقت الفجر — الضحى بعد 15 دقيقة', 'plan');
    }
    if (+S.set.salm > 0 && k < 3) { let j = 0; for (let m = 5 * 60; m <= 23 * 60 + 30; m += +S.set.salm) { add(base + 900 + j, atT(d, Math.floor(m / 60), m % 60), '﷽ الصلاة على النبي ﷺ', 'اللهم صلِّ وسلِّم على نبينا محمد', 'sal', 1, 'اللهم صل على محمد', 'tsb'); j++; if (j > 140) break; } }
    if (+S.set.dhm > 0 && k < 3) { const AD = ['سبحان الله', 'الحمد لله', 'لا إله إلا الله', 'الله أكبر', 'لا حول ولا قوة إلا بالله']; let j = 0; for (let m = 5 * 60 + 4; m <= 23 * 60 + 30; m += +S.set.dhm) { const z = AD[j % 5]; add(base + 1100 + j, atT(d, Math.floor(m / 60), m % 60), '🤲 ' + z, 'اذكر الله — ' + z, 'dhk', 1, z, 'dhikr'); j++; if (j > 140) break; } }
    if (N.adhkar) { add(base + 20, new Date(pp('الفجر').getTime() + 30 * 6e4), '📿 أذكار الصباح', 'ابدأ يومك بالأذكار والورد', 'plan', 0, '', 'dhk_m'); add(base + 21, new Date(pp('العصر').getTime() + 20 * 6e4), '📿 أذكار المساء', 'أذكار المساء + الصلاة على النبي ﷺ', 'plan', 0, '', 'dhk_e'); }
    if (N.tasks) {
      const p = PLAN[di];
      add(base + 31, atT(d, 8, 30), '📊 مراجعة إنجاز أمس', `إنجاز أمس: ${dayPct(iso(addDays(d, -1)))}%`, 'plan');
      daySched(d).forEach((r, i) => { if (r.info || r.tx || r.usr || r.pdf === undefined && ['adhkar_m', 'adhkar_e', 'duha'].includes(r.k) || i > 40) return; const it = itemOf(r); if (!it) return; addT(base + 600 + i, atT(d, Math.floor(r.from / 60), r.from % 60), it.ic + ' ' + it.t, (it.plan(p, di, d) || '') + ' • ' + fm(r.from) + ' – ' + fm(r.to)); });
    }
    if (N.log) add(base + 40, atT(d, 22, 45), '✅ سجّل إنجاز اليوم', 'افتح خطتي وحدّد تم / جزئي / لم يتم', 'plan');
    if (N.acts !== false) wList(key).forEach((w, i) => { if (w.min == null || w.done || i > 60) return; addT(base + 500 + i, atT(d, Math.floor(w.min / 60), w.min % 60), '💼 ' + w.t, w.proj || 'شغل اليوم'); });
    if (N.acts !== false) dayActs(key).forEach((a, i) => { if (a.min == null || i > 99) return; addT(base + 100 + i, atT(d, Math.floor(a.min / 60), a.min % 60), '📌 ' + a.title, a.src === 'f' ? 'نشاط يومي ثابت' : 'نشاط اليوم'); });
    if (N.ev) (S.ev[key] || []).forEach(e => { if (e.rem && e.tm) { const [h, m] = e.tm.split(':').map(Number), at = atT(d, h, m); evn++; add(50000 + evn, at, '📅 ' + e.t, hij(d), 'plan'); if (pT > 0) add(70000 + evn, new Date(at.getTime() - pT * 6e4), `⏰ بعد ${pT} د: 📅 ${e.t}`, hij(d), 'plan', 1); } });
  }
  list.sort((a, b) => a.schedule.at - b.schedule.at);
  return list.slice(0, 400);
}
const isElectron = /Electron/i.test(navigator.userAgent);
let wl = [], wlT = 0; const fired = new Set();
function playSal() { try { const a = new Audio('salat.wav'); a.volume = .8; a.play().catch(() => { }); } catch (e) { } try { const b = new Audio('salawat.mp3'); b.volume = .8; setTimeout(() => b.play().catch(() => { }), 2600); } catch (e) { } }
function webTick() {
  const now = Date.now(); if (now - wlT > 300000) { wl = buildList(); wlT = now; }
  for (const n of wl) { const t = n.schedule.at.getTime(), k = n.id + '-' + t; if (t <= now && t > now - 120000 && !fired.has(k)) { fired.add(k); toast(n.title + ' — ' + n.body); if (n.channelId === 'sal') playSal(); try { const x = new Notification(n.title, { body: n.body, silent: false }); x.onclick = () => window.focus(); } catch (e) { } } }
}
async function sched0(ask) {
  if (DESK()) {
    try { const l = buildList(600000).map(n => ({ id: n.id, title: n.title, body: n.body, pre: n.pre, snd: n.snd, at: n.schedule.at.getTime() })); DESK().setList(l); try { DESK().setAlarm(S.set.alarm !== false); DESK().setDur && DESK().setDur(S.set.adur || 5); } catch (e) { } NI.perm = 'granted'; S.set.scheduled = l.length; S.set.err = ''; } catch (e) { NI.perm = 'error'; S.set.err = String(e.message || e); }
    save(); return;
  }
  if (!Capacitor.isNativePlatform()) {
    wlT = 0; if (!('Notification' in window)) { NI.perm = 'unsupported'; return; }
    if (Notification.permission === 'default' && ask) await Notification.requestPermission();
    NI.perm = Notification.permission; S.set.scheduled = buildList().length; save(); return;
  }
  try {
    let pm = await LocalNotifications.checkPermissions();
    if (pm.display !== 'granted' && ask) pm = await LocalNotifications.requestPermissions();
    NI.perm = pm.display; if (pm.display !== 'granted') return;
    try { await LocalNotifications.createChannel({ id: 'pray', name: 'مواقيت الصلاة', importance: 5, vibration: true, visibility: 1 }); await LocalNotifications.createChannel({ id: 'sal', name: 'الصلاة على النبي ﷺ', importance: 4, vibration: false, visibility: 1, sound: 'salat.wav' }); await LocalNotifications.createChannel({ id: 'dhk', name: 'أذكار على مدار اليوم', importance: 4, vibration: false, visibility: 1 }); await LocalNotifications.createChannel({ id: 'plan', name: 'الخطة والمفكرة', importance: 4, vibration: true, visibility: 1 }); } catch (e) { }
    const pend = await tmo(LocalNotifications.getPending(), 5000, { notifications: [] }); if (pend.notifications.length) await tmo(LocalNotifications.cancel({ notifications: pend.notifications.map(x => ({ id: x.id })) }), 5000);
    const list = buildList();
    const useAlarm = S.set.alarm !== false;
    let spk = []; try { const av = await tmo(KhSpeak.arabic(), 3000, { ok: true }); NI.tts = !!av.ok; spk = list.filter(x => x.snd || (av.ok && x.speak)); } catch (e) { NI.tts = false; spk = list.filter(x => x.snd); }
    const rest = spk.length ? list.filter(x => !spk.includes(x)) : list;
    const al = useAlarm ? rest.filter(x => !x.pre) : [], nn = useAlarm ? rest.filter(x => x.pre) : rest;
    try { await tmo(KhSpeak.set({ items: spk.map(x => ({ id: x.id, at: x.schedule.at.getTime(), text: x.speak || x.body, title: x.title, snd: x.snd })), shake: S.set.spshake !== false }), 8000); } catch (e) { S.set.err = 'speak: ' + (e.message || e); }
    if (nn.length) await tmo(LocalNotifications.schedule({ notifications: nn.map(({ pre, speak, ...x }) => x) }), 10000);
    try { await KhAlarm.shake({ on: S.set.shake !== false }); } catch (e) { }
    try { await KhAlarm.config({ uri: S.set.snd || '', dur: S.set.adur || 5 }); } catch (e) { }
    try { await tmo(KhAlarm.set({ alarms: al.map(x => ({ id: x.id, at: x.schedule.at.getTime(), title: x.title, body: x.body })) }), 8000); } catch (e) { S.set.err = 'alarm: ' + (e.message || e); }
    S.set.scheduled = list.length; S.set.err = '';
    try { NI.exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch (e) { }
  } catch (e) { S.set.err = String(e.message || e); }
  save();
}
const tmo = (p, ms, d) => Promise.race([p, new Promise(r => setTimeout(() => r(d), ms))]);
let sq = Promise.resolve();
const sched = ask => (sq = sq.then(() => sched0(ask)).catch(() => { }));
async function nfix() {
  await sched(true);
  if (Capacitor.isNativePlatform() && NI.perm === 'granted') {
    try {
      const st = await KhAlarm.status();
      if (!st.battery) { toast('اختر «السماح» عشان الجوال ما يقفلش التنبيهات'); await KhAlarm.battery(); }
      else if (!st.fullscreen) { toast('فعّل «عرض الإشعارات بملء الشاشة» لخطتي'); await KhAlarm.fullscreen(); }
    } catch (e) { }
  }
  if (NI.perm !== 'granted') toast(Capacitor.isNativePlatform() ? 'الإذن مرفوض — افتح إعدادات الجوال ← التطبيقات ← خطتي ← الإشعارات وفعّلها' : 'فعّل الإشعارات من إعدادات المتصفح للموقع');
  else toast('تم تفعيل التنبيهات ✔');
  render();
}
async function testNotif() {
  const title = '🔔 اختبار خطتي', body = 'لو وصلتك هذه الرسالة فالتنبيهات تعمل';
  if (DESK()) { const ok = await DESK().test(title, body); toast(ok ? 'أُرسل تنبيه الآن — إن لم يظهر راجع «المساعد في التركيز» (Focus Assist) في ويندوز' : 'إشعارات ويندوز غير مدعومة على هذا الجهاز'); return; }
  if (Capacitor.isNativePlatform()) {
    await sched(true); if (NI.perm !== 'granted') return nfix();
    if (S.set.alarm !== false) { try { await KhAlarm.test(); toast('هيرنّ الألارم بعد 5 ثوانٍ — اقفل الشاشة وانتظر'); return; } catch (e) { } }
    try { await LocalNotifications.schedule({ notifications: [{ id: 99999, title, body, channelId: 'plan', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] }); toast('سيصلك تنبيه بعد 5 ثوانٍ — اقفل الشاشة وانتظر'); } catch (e) { toast('تعذر الجدولة: ' + (e.message || e)); }
    return;
  }
  if ('Notification' in window) { if (Notification.permission === 'default') await Notification.requestPermission(); try { new Notification(title, { body }); toast('أُرسل تنبيه الآن'); } catch (e) { toast('المتصفح لا يسمح بالإشعارات'); } }
}

/* ---------- sync between devices (encrypted secret Gist) ---------- */
const SYNC_SEC = ['track', 'books', 'series', 'weeks', 'batches', 'ev', 'acts', 'ad', 'work'], SYNC_SET = ['salm', 'dhm', 'adhan', 'city', 'lat', 'lng', 'pre', 'preT', 'n', 'daily', 'alarm', 'shake', 'near', 'spshake', 'autoLoc'];
const hs = x => { let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return h + ':' + x.length; };
function flat() {
  const m = {};
  for (const sec of SYNC_SEC) for (const k of Object.keys(S[sec] || {})) if (S[sec][k] !== undefined) m[sec + '|' + k] = JSON.stringify(S[sec][k]);
  for (const k of SYNC_SET) if (S.set[k] !== undefined) m['set|' + k] = JSON.stringify(S.set[k]);
  if (S.custom) m['custom|'] = JSON.stringify(S.custom);
  return m;
}
function stamp0(t0) {
  const f = flat(), now = t0 == null ? Date.now() : t0; S.mt = S.mt || {}; S.sh = S.sh || {};
  for (const k in f) { const h = hs(f[k]); if (S.sh[k] !== h) { S.sh[k] = h; S.mt[k] = now; } }
  for (const k in S.sh) if (!(k in f) && S.sh[k] !== 0) { S.sh[k] = 0; S.mt[k] = now; }
}
function applyKey(key, v) {
  const i = key.indexOf('|'), sec = key.slice(0, i), k = key.slice(i + 1);
  if (sec === 'set') { if (v === null) delete S.set[k]; else S.set[k] = JSON.parse(v); }
  else if (sec === 'custom') { if (v === null) delete S.custom; else S.custom = JSON.parse(v); }
  else if (SYNC_SEC.includes(sec)) { S[sec] = S[sec] || {}; if (v === null) delete S[sec][k]; else S[sec][k] = JSON.parse(v); }
}
function mergeRemote(items, ties) {
  const f = flat(); let changed = false, reload = false;
  for (const key in items) {
    const r = items[key], t = S.mt[key] || 0;
    if (r.t > t || (ties && r.t === t && (r.v !== (f[key] ?? null)))) {
      applyKey(key, r.v); S.mt[key] = r.t; S.sh[key] = r.v === null ? 0 : hs(r.v); changed = true; if (key.startsWith('custom|')) reload = true;
    }
  }
  return { changed, reload };
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
let ck = null;
async function ckey(tok) {
  if (ck && ck.t === tok) return ck.k;
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(tok), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: new TextEncoder().encode('khotati-sync-v1'), iterations: 100000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  ck = { t: tok, k }; return k;
}
async function enc(obj, tok) {
  const txt = JSON.stringify(obj); if (!(window.crypto && crypto.subtle)) return JSON.stringify({ v: 0, d: txt });
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await ckey(tok), new TextEncoder().encode(txt)));
  return JSON.stringify({ v: 1, iv: b64(iv), ct: b64(ct) });
}
async function dec(txt, tok) {
  const j = JSON.parse(txt); if (j.v === 0) return JSON.parse(j.d);
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, await ckey(tok), unb64(j.ct)))); } catch (e) { throw new Error('المفتاح مختلف عن المفتاح المستخدم في الجهاز الأول — استخدم نفس المفتاح'); }
}
const GH = 'https://api.github.com', FN = 'khotati.json';
async function gh(path, tok, opt = {}) {
  const r = await fetch(GH + path, { ...opt, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (!r.ok) throw new Error(r.status === 401 ? 'المفتاح غير صالح أو منتهي' : r.status === 403 || r.status === 404 ? 'المفتاح لا يملك صلاحية gist (أنشئ مفتاحًا جديدًا بصلاحية gist)' : 'خطأ GitHub ' + r.status);
  return r.json();
}
const RP = 'mashari3-data', RFN = 'khotati.json';
function gistT(sy) {
  const findG = async () => (await gh('/gists?per_page=100', sy.token)).filter(x => x.description === 'khotati-sync' && x.files && x.files[FN]).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))[0];
  return {
    async read() {
      if (!sy.gid) { const g = await findG(); if (g) sy.gid = g.id; }
      if (!sy.gid) return null;
      const g = await gh('/gists/' + sy.gid, sy.token); const f = g.files[FN];
      if (f && f.truncated) f.content = await (await fetch(f.raw_url, { headers: { Authorization: 'Bearer ' + sy.token } })).text();
      return (f && f.content) || null;
    },
    async write(content) {
      if (!sy.gid) { const g = await gh('/gists', sy.token, { method: 'POST', body: JSON.stringify({ description: 'khotati-sync', public: false, files: { [FN]: { content } } }) }); sy.gid = g.id; const g2 = await findG(); if (g2 && g2.id !== g.id) { sy.gid = g2.id; try { await fetch(GH + '/gists/' + g.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + sy.token } }); } catch (e) { } SY.again = true; } }
      else await gh('/gists/' + sy.gid, sy.token, { method: 'PATCH', body: JSON.stringify({ files: { [FN]: { content } } }) });
    }
  };
}
function repoT(sy) {
  let sha = null; const H = { Authorization: 'Bearer ' + sy.token, Accept: 'application/vnd.github+json' };
  const owner = async () => {
    if (sy.owner) return sy.owner;
    const r = await fetch(GH + '/user', { headers: H });
    if (r.status === 401) throw new Error('المفتاح غير صالح أو منتهي');
    if (!r.ok) throw new Error('خطأ GitHub ' + r.status);
    sy.owner = (await r.json()).login; return sy.owner;
  };
  const url = async () => GH + '/repos/' + await owner() + '/' + RP + '/contents/sync/' + RFN;
  return {
    async read() {
      const u = await url(), m = await fetch(u, { headers: H });
      if (m.status === 404) { const rr = await fetch(GH + '/repos/' + sy.owner + '/' + RP, { headers: H }); if (!rr.ok) throw Object.assign(new Error('no repo'), { fb: 1 }); sha = null; return null; }
      if (m.status === 401) throw new Error('المفتاح غير صالح أو منتهي');
      if (m.status === 403) throw Object.assign(new Error('403'), { fb: 1 });
      if (!m.ok) throw new Error('خطأ GitHub ' + m.status);
      const j = await m.json(); sha = j.sha;
      if (j.content && j.encoding === 'base64') return new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g, '')), c => c.charCodeAt(0)));
      return await (await fetch(u, { headers: { ...H, Accept: 'application/vnd.github.raw+json' } })).text();
    },
    async write(content) {
      const r = await fetch(await url(), { method: 'PUT', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'sync', content: b64(new TextEncoder().encode(content)), ...(sha ? { sha } : {}) }) });
      if (!r.ok) { if (r.status === 409 || r.status === 422) { SY.again = true; return; } throw new Error(r.status === 403 || r.status === 404 ? 'المفتاح بلا صلاحية كتابة (Contents: Read and write) على ريبو mashari3-data' : 'خطأ GitHub ' + r.status); }
      const j = await r.json(); sha = j.content && j.content.sha;
    }
  };
}
async function transport(sy) {
  if (sy.mode === 'gist') return gistT(sy);
  const t = repoT(sy); if (sy.mode === 'repo') return t;
  try { await t.read(); sy.mode = 'repo'; return t; } catch (e) { if (e.fb) { sy.mode = 'gist'; return gistT(sy); } throw e; }
}
const SY = { busy: false, again: false, err: '', last: 0 };
async function syncNow(first) {
  const sy = S.sync; if (!sy || !sy.token) return;
  if (SY.busy) { SY.again = true; return; }
  SY.busy = true; SY.err = '';
  try {
    const T = await transport(sy);
    let remote = null; const txt0 = await T.read(); if (txt0) remote = await dec(txt0, sy.token);
    if (!S.mt) stamp0(1); else stamp0();
    let rep = { changed: false, reload: false };
    if (remote && remote.items) rep = mergeRemote(remote.items, !!first);
    const f = flat(), items = {}; let need = !txt0;
    for (const k of new Set([...Object.keys(S.mt), ...Object.keys((remote && remote.items) || {})])) {
      const t = S.mt[k] || 0, r = remote && remote.items && remote.items[k];
      if (r && r.t >= t) { items[k] = r; continue; }
      items[k] = { t, v: f[k] ?? null }; need = true;
    }
    if (need) {
      const content = await enc({ v: 1, items }, sy.token);
      await T.write(content);
    }
    SY.last = Date.now(); persist();
    if (rep.reload) { toast('وصلت خطة جديدة من الجهاز الآخر — جارٍ التحديث'); setTimeout(() => location.reload(), 900); }
    else if (rep.changed) { render(); sched(); }
  } catch (e) { SY.err = String(e.message || e) + (sy.mode === 'gist' ? ' — الحل: أنشئ مفتاحًا (Fine-grained) بصلاحية Contents: Read and write على ريبو mashari3-data' : ''); }
  SY.busy = false;
  if (SY.again) { SY.again = false; setTimeout(() => syncNow(), 1500); }
}
function syncSoon() { if (!S.sync || !S.sync.token) return; clearTimeout(syncSoon.t); syncSoon.t = setTimeout(() => syncNow(), 4000); }

/* ---------- updates ---------- */
let VER = 0; fetch('version.json').then(r => r.json()).then(j => { VER = j.v || 0; }).catch(() => { });
async function checkUpdate() {
  try {
    const r = await fetch('https://api.github.com/repos/mohamedkhalaf003-hash/engineer-pen/releases?per_page=40'); const j = await r.json();
    const rel = j.filter(x => (isElectron ? /^khotati-desktop-v1\.\d+$/ : /^khotati-plan-v1\.\d+$/).test(x.tag_name)).sort((a, b) => +b.tag_name.split('.').pop() - +a.tag_name.split('.').pop())[0];
    if (!rel) return toast('لا توجد نسخة منشورة');
    const n = +rel.tag_name.split('.').pop(); if (n <= VER) return toast('أنت على آخر نسخة ✔ (' + VER + ')');
    const as = rel.assets.find(a => isElectron ? /Setup\.exe$/.test(a.name) : /\.apk$/.test(a.name)); if (!as) return toast('النسخة غير جاهزة بعد');
    if (confirm('يوجد تحديث جديد (' + n + '). تنزيله الآن؟ (بياناتك تبقى كما هي إن كان التوقيع نفسه، وخذ نسخة احتياطية أولًا)')) (isElectron ? window.open(as.browser_download_url, '_blank') : Browser.open({ url: as.browser_download_url }));
  } catch (e) { toast('تعذر الاتصال بالإنترنت'); }
}

function openSheet() {
  const s = $('#sheet'); s.hidden = false; const N = S.set.n;
  s.innerHTML = `<div class="box scr"><h3>⚙️ الإعدادات</h3>
<b>📍 المدينة (مواقيت الصلاة)</b>
<select id="city">${Object.entries(CITIES).map(([k, v]) => `<option value="${k}"${S.set.city === k ? ' selected' : ''}>${v[0]}</option>`).join('')}${S.set.lat != null ? `<option value="gps"${S.set.city === 'gps' ? ' selected' : ''}>موقعي الحالي (GPS)</option>` : ''}</select>
<button class="big s" id="gps">📡 استخدم موقعي الحالي</button>
<b>👤 اسم صاحب الخطة</b>
<input id="who" type="text" maxlength="24" placeholder="مثلاً: محمد" value="${esc(S.set.who || '')}">
<details class="tmed"><summary><b>⏱ أوقات جدول اليوم</b></summary><div class="sm">عدّل وقت البداية والنهاية لأي مهمة (تتغير الإشعارات تلقائيًا)</div>${ITEMS.map(it => { const r = daySched(new Date()).find(x => x.k === it.k), v = (S.set.times || {})[it.k] || (r ? [fromM(r.from), fromM(r.to)] : ['', '']); return `<div class="tmr"><span>${it.ic} ${it.t}</span><input type="time" data-tm="${it.k}" data-i="0" value="${v[0]}"><input type="time" data-tm="${it.k}" data-i="1" value="${v[1]}"></div>`; }).join('')}<button class="big s" id="tmreset">↩️ رجوع للأوقات الافتراضية</button></details>
<b>🎵 نغمة التنبيه ومدتها</b>
<div class="sm">الافتراضي: صوت منبّه الجوال نفسه لمدة 5 ثواني.${Capacitor.isNativePlatform() ? '<br>النغمة الحالية: <b>' + esc(S.set.sndn || 'منبّه الجوال (الافتراضي)') + '</b>' : ''}</div>
<label class="tg">﷽ تذكير بالصلاة على النبي ﷺ: <select id="salm"><option value="0">بدون</option><option value="10">كل 10 دقايق</option><option value="15">كل 15 دقيقة</option><option value="20">كل 20 دقيقة</option><option value="30">كل نصف ساعة</option><option value="60">كل ساعة</option><option value="120">كل ساعتين</option></select></label><label class="tg">🤲 أذكار منفصلة (سبحان الله، الحمد لله، لا إله إلا الله، الله أكبر، لا حول ولا قوة إلا بالله) — ذكر لوحده كل: <select id="dhm"><option value="0">بدون</option><option value="15">15 دقيقة</option><option value="20">20 دقيقة</option><option value="30">نصف ساعة</option><option value="45">45 دقيقة</option><option value="60">ساعة</option><option value="90">ساعة ونصف</option><option value="120">ساعتين</option></select></label><label class="tg"><input type="checkbox" id="aloc"> 📍 تتبّع موقعي تلقائي (الحي والمدينة ومواقيت الصلاة تتغيّر لوحدها)</label><button class="big s" id="spk">🔊 جرّب نطق «اقتربت صلاة…»</button><button class="big s" id="spsal">🔊 جرّب الصلاة على النبي ﷺ (صوت رجل)</button><label class="tg">🕌 أذان صوتي عند دخول وقت كل صلاة: <select id="adh"><option value="1">شغّال</option><option value="0">بدون</option></select></label><button class="big s" id="spadh">🔊 جرّب الأذان</button><label class="tg">🕌 تنبيه «اقتربت صلاة…» قبل الأذان بـ: <select id="near"><option value="1.5">دقيقة ونصف</option><option value="2">دقيقتين</option><option value="3">3 دقائق</option><option value="5">5 دقائق</option><option value="0">بدون</option></select></label><label class="tg"><input type="checkbox" id="spshk"> 📳 هزّ التليفون يوقف الأذان وتذكير الصلاة على النبي والأذكار</label><button class="big s" id="spdhk">🔊 جرّب تنبيه الأذكار (صوت رجل)</button>
<label class="tg">⏱ مدة الرنين (ثواني): <input id="adur" type="number" min="1" max="120" step="1" value="${S.set.adur || 5}" style="width:70px"></label>
${Capacitor.isNativePlatform() ? '<button class="big s" id="snp">🎵 اختيار نغمة من الجوال</button><button class="big s" id="snf">📁 اختيار ملف صوتي (أغنية / تسجيل)</button><button class="big s" id="snd0">↩️ رجوع لمنبّه الجوال الافتراضي</button>' : ''}
<button class="big s" id="sntest">▶️ جرّب النغمة والمدة الآن</button>
<b>🔔 التنبيهات</b>
<label class="tg"><input type="checkbox" id="alm"${S.set.alarm !== false ? ' checked' : ''}> 🔔 صوت ألارم يرنّ حتى توقفه (بدل إشعار عادي)</label>
<label class="tg"><input type="checkbox" id="shk"${S.set.shake !== false ? ' checked' : ''}> 📳 هزّ الموبايل بقوة يوقف الألارم (الجوال فقط)</label>
${[['pray', 'مواقيت الصلاة'], ['adhkar', 'الأذكار'], ['tasks', 'مهام الخطة اليومية'], ['log', 'تذكير تسجيل الإنجاز'], ['acts', 'أنشطتي اليومية'], ['ev', 'مواعيد المفكرة']].map(x => `<label class="tg"><input type="checkbox" data-n="${x[0]}"${(x[0] === 'acts' ? N.acts !== false : N[x[0]]) ? ' checked' : ''}> ${x[1]}</label>`).join('')}
<label class="tg">تنبيه قبل الأذان: <select id="pre"><option value="0">بدون</option><option value="5">5 د</option><option value="10">10 د</option><option value="15">15 د</option><option value="20">20 د</option></select></label>
<label class="tg">تنبيه قبل كل مهمة ونشاط: <select id="preT"><option value="0">بدون</option><option value="1">دقيقة</option><option value="2">دقيقتين</option><option value="5">5 د</option><option value="10">10 د</option></select></label>
<button class="big" id="nt">🔔 تفعيل / تحديث التنبيهات الآن</button>
<button class="big s" id="tn">🧪 اختبار تنبيه الآن</button>
<div class="sm">${(() => { const L = buildList().filter(x => !x.pre), n = L[0]; return n ? '📍 أقرب المنبّهات:<br>' + L.slice(0, 4).map(x => '• <b>' + esc(x.title) + '</b> ' + hm(x.schedule.at)).join('<br>') + '<br>المجدول: ' + (S.set.scheduled || 0) + (S.set.err ? '<br>⚠️ ' + esc(S.set.err) : '') : 'لا يوجد منبّه مجدول'; })()}</div>
<div class="sm">${NI.perm === 'granted' ? '✅ الإذن مفعّل' : '❌ الإذن غير مفعّل (' + esc(NI.perm || '—') + ')'}${Capacitor.isNativePlatform() ? ' • المنبّه الدقيق: ' + (NI.exact === 'granted' ? '✅' : NI.exact ? '❌ ' + esc(NI.exact) : '—') : ''}<br>${S.set.scheduled != null ? 'مجدولة: ' + S.set.scheduled + ' تنبيه — تتجدد تلقائيًا كل مرة تفتح فيها التطبيق' : 'اضغط الزر لمنح الإذن'}${S.set.err ? '<br>⚠️ ' + esc(S.set.err) : ''}</div>
${Capacitor.isNativePlatform() ? '<div class="sm">لو التنبيهات تتأخر أو تختفي على سامسونج: الإعدادات ← البطارية ← حدود الاستخدام في الخلفية، وأوقف «وضع السكون للتطبيقات غير المستخدمة» أو أضف «خطتي» إلى «التطبيقات التي لا تنام أبدًا» (قد يختلف المسار قليلًا حسب إصدار One UI).</div>' : DESK() ? '<div class="sm">التنبيهات تعمل طالما البرنامج مفتوح أو في صينية النظام (بجوار الساعة). اضغط خروج من أيقونة الصينية يوقفها. ثبّته بملف Khotati-Setup وليس النسخة المحمولة.</div>' : ''}
<b>📊 ملف الإكسل</b>
<button class="big" id="xl">📊 إضافة / تحديث ملف الإكسل (xlsx)</button>
<div class="sm">${S.xl ? 'آخر ملف: ' + esc(S.xl.name) + ' — ' + esc(new Date(S.xl.at).toLocaleDateString(LOC)) + '<br>' : ''}اختر ملف الخطة المحدّث في أي وقت: يتحدّث الجدول الأسبوعي والكتب والمحتوى والجدول الزمني تلقائيًا، وبياناتك ومتابعتك لا تُمسح.</div>
<b>📄 ملف PDF</b>
<button class="big" id="pdfb">📄 رفع ملف PDF (جدول أو خطة)</button><input type="file" id="fpdf" accept=".pdf,application/pdf" hidden>
<div class="sm">${S.pdf ? 'آخر ملف: ' + esc(S.pdf.name) + ' • ' + S.pdf.pages.length + ' صفحة • ' + (S.set.pdfRows || []).length + ' موعد معتمد<br>' : ''}أي سطر فيه «من – إلى» (مثل 9:00 – 10:30 مراجعة) يتحول لموعد في جدول اليوم، بعد ما توافق على القائمة. الإكسل والـPDF يشتغلوا سوا.</div>
${S.pdf ? `<button class="big s" id="pdfv">👁 عرض النص المقروء / اختيار المواعيد</button>${(S.set.pdfRows || []).length ? '<button class="big s" id="pdfx">🗑 إلغاء مواعيد الـPDF</button>' : ''}` : ''}
<b>🔗 الربط بين الجوال والكمبيوتر</b>
${S.sync ? `<div class="sm">✅ مربوط — أي تغيير يظهر على الجهاز الآخر تلقائيًا${SY.last ? ' • آخر مزامنة ' + hm(new Date(SY.last)) : ''}${SY.err ? '<br>⚠️ ' + esc(SY.err) : ''}</div><button class="big s" id="sy">🔄 مزامنة الآن</button><button class="big s" id="su">فك الربط عن هذا الجهاز</button>` : `<div class="sm">خطوة واحدة على كل جهاز: ١) اضغط الزر الأول لإنشاء مفتاح (اختر «No expiration» وتأكد أن «gist» فقط مفعّل) ٢) انسخ المفتاح والصقه هنا ٣) اضغط ربط. استخدم <b>نفس المفتاح</b> على الجهازين. البيانات مشفّرة قبل رفعها.</div><button class="big s" id="sk">🔑 صفحة إنشاء المفتاح</button><input id="st" class="bn" placeholder="الصق المفتاح هنا (ghp_…)" autocomplete="off" spellcheck="false"><button class="big s" id="sp">📋 لصق من الحافظة</button><button class="big" id="sl">🔗 ربط هذا الجهاز</button>`}
<b>🔄 التحديث</b>
<div class="sm">النسخة المثبتة عندك: <b>${esc(BUILD)}</b> — لو الرقم قديم يبقى التحديث ما اتثبتش.</div>
<button class="big s" id="up">⬇️ البحث عن نسخة جديدة (يحتاج إنترنت)</button>
<button class="big s" id="ip">📋 استيراد ملف الخطة المحدّثة (plan.json)</button>
<button class="big s" id="ep">📤 تصدير ملف الخطة الحالية</button>
<div class="sm">نسخة التطبيق: ${VER || '—'}${S.custom ? ' • الخطة المستوردة مفعّلة' : ''}</div>
<b>💾 النسخ الاحتياطي</b>
<button class="big" id="ex1">💾 حفظ نسخة احتياطية (JSON)</button>
<button class="big" id="ex2">📊 تصدير المتابعة اليومية (Excel / CSV)</button>
<button class="big s" id="im">📥 استرجاع نسخة احتياطية</button>
<button class="big danger" id="rs">🗑 مسح كل البيانات</button>
<button class="big s" id="cl">إغلاق</button><input type="file" id="fx" accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden><input type="file" id="fi" accept=".json,application/json" hidden><input type="file" id="fp" accept=".json,application/json" hidden></div>`;
  $('#pre').value = String(S.set.pre); $('#preT').value = String(S.set.preT || 0);
  $('#cl').onclick = () => s.hidden = true;
  $('#city').onchange = e => { S.set.city = e.target.value; save(); render(); sched(); };
  $('#pre').onchange = e => { S.set.pre = +e.target.value; save(); sched(); };
  $('#alm').onchange = e => { S.set.alarm = e.target.checked; save(); sched(); };
  s.querySelectorAll('[data-tm]').forEach(i => i.onchange = () => { const k = i.dataset.tm, b = s.querySelectorAll(`[data-tm="${k}"]`); if (b[0].value && b[1].value) { S.set.times = S.set.times || {}; S.set.times[k] = [b[0].value, b[1].value]; save(); sched(); render(); } });
  $('#tmreset').onclick = () => { delete S.set.times; save(); sched(); render(); toast('رجعت الأوقات الافتراضية'); };
  $('#who').onchange = e => { S.set.who = e.target.value.trim(); save(); const t = $('#ttl'); if (t) t.textContent = S.set.who ? 'خطة ' + S.set.who : 'خطتي'; };
  $('#shk').onchange = e => { S.set.shake = e.target.checked; save(); try { KhAlarm.shake({ on: e.target.checked }); } catch (x) { } };
  $('#preT').onchange = e => { S.set.preT = +e.target.value; save(); sched(); };
  const aset = async () => { save(); try { if (Capacitor.isNativePlatform()) await KhAlarm.config({ uri: S.set.snd || '', dur: S.set.adur || 5 }); else if (DESK() && DESK().setDur) DESK().setDur(S.set.adur || 5); } catch (x) { } };
  $('#adur').onchange = e => { S.set.adur = Math.max(1, Math.min(120, Math.round(+e.target.value) || 5)); e.target.value = S.set.adur; aset(); toast('مدة الرنين ' + S.set.adur + ' ثانية'); };
  const sp = async m => { try { const r = await KhAlarm[m](); S.set.snd = r.uri; S.set.sndn = r.name; await aset(); render(); openSheet(); toast('تم اختيار: ' + r.name); } catch (x) { if (String(x && (x.message || x)).indexOf('cancel') < 0) toast('تعذّر فتح الاختيار'); } };
  if ($('#snp')) { $('#snp').onclick = () => sp('pick'); $('#snf').onclick = () => sp('pickFile'); $('#snd0').onclick = async () => { delete S.set.snd; delete S.set.sndn; await aset(); render(); openSheet(); toast('رجعت لمنبّه الجوال'); }; }
  $('#sntest').onclick = async () => { await aset(); testNotif(); };
  $('#spk').onclick = async () => { try { const a = await KhSpeak.arabic(); if (!a.ok) { toast('مفيش صوت عربي في الجهاز — هفتح لك إعدادات النطق علشان تنزّله'); await KhSpeak.install(); return; } await KhSpeak.test({ text: 'اقتربت صلاة الظهر' }); } catch (e) { toast('الاختبار شغّال على الجوال بس'); } };
  $('#spsal').onclick = async () => { if (DESK() && DESK().snd) { DESK().snd('salawat'); return; } try { await KhSpeak.test({ text: 'اللهم صل على محمد', snd: 'salawat' }); } catch (e) { toast('الاختبار شغّال على الجوال بس'); } };
  $('#spadh').onclick = async () => { if (DESK() && DESK().snd) { DESK().snd('adhan'); toast('الأذان شغّال — من أيقونة الصينية تقدر توقفه'); return; } try { await KhSpeak.test({ text: 'حان الآن موعد أذان الظهر', snd: 'adhan' }); toast('الأذان شغّال — من الإشعار تقدر توقفه'); } catch (e) { toast('الاختبار شغّال على الجوال بس'); } };
  $('#adh').value = S.set.adhan === false ? '0' : '1'; $('#adh').onchange = e => { S.set.adhan = e.target.value === '1'; save(); sched(); toast(S.set.adhan ? 'الأذان الصوتي شغّال' : 'اتقفل الأذان الصوتي'); };
  $('#near').value = String(S.set.near); $('#near').onchange = e => { S.set.near = +e.target.value; save(); sched(); toast('اتحفظ'); };
  $('#spshk').checked = S.set.spshake !== false; $('#spshk').onchange = e => { S.set.spshake = e.target.checked; save(); sched(); toast(e.target.checked ? 'هزّ التليفون هيوقف الصوت' : 'الهزّ مقفول'); };
  $('#spdhk').onclick = async () => { if (DESK() && DESK().snd) { DESK().snd('dhk_m'); return; } try { await KhSpeak.test({ text: 'أذكار الصباح', snd: 'dhk_m' }); } catch (e) { toast('الاختبار شغّال على الجوال بس'); } };
  $('#dhm').value = String(S.set.dhm); $('#dhm').onchange = e => { S.set.dhm = +e.target.value; save(); sched(); toast(S.set.dhm ? 'هيجيلك كل ذكر لوحده على مدار اليوم' : 'اتقفلت الأذكار المنفصلة'); };
  $('#salm').value = String(S.set.salm); $('#salm').onchange = e => { S.set.salm = +e.target.value; save(); sched(); toast(S.set.salm ? 'هيجيلك تذكير بالصلاة على النبي ﷺ' : 'اتقفل التذكير'); };
  $('#tn').onclick = testNotif;
  s.querySelectorAll('[data-n]').forEach(c => c.onchange = () => { S.set.n[c.dataset.n] = c.checked; save(); sched(); });
  $('#nt').onclick = async () => { await sched(true); if (Capacitor.isNativePlatform()) { try { const x = await LocalNotifications.checkExactNotificationSetting(); if (x.exact_alarm !== 'granted') { toast('فعّل «المنبهات والتذكيرات» للتطبيق ليصل التنبيه في وقته بالضبط'); await LocalNotifications.changeExactNotificationSetting(); } } catch (e) { } } openSheet(); };
  $('#aloc').checked = S.set.autoLoc !== false; $('#aloc').onchange = e => { S.set.autoLoc = e.target.checked; save(); if (e.target.checked) locUpdate(true); };
  $('#gps').onclick = () => { navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { S.set.lat = p.coords.latitude; S.set.lng = p.coords.longitude; S.set.city = 'gps'; save(); render(); sched(); openSheet(); toast('تم تحديد موقعك'); }, () => toast('تعذر تحديد الموقع — فعّل الموقع وصلاحيته'), { timeout: 15000 }) : toast('الموقع غير متاح'); };
  $('#up').onclick = checkUpdate;
  $('#xl').onclick = () => $('#fx').click();
  $('#pdfb').onclick = () => $('#fpdf').click();
  $('#fpdf').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { toast('بقرأ الملف…'); const pages = await readPdf(new Uint8Array(await f.arrayBuffer())); S.pdf = { name: f.name, at: Date.now(), pages }; const rows = pdfRows(pages); save(); if (rows.length >= 2) { S.pdfCand = rows; } toast(rows.length ? 'لقيت ' + rows.length + ' موعد' : 'اتقرأ الملف، مفيش مواعيد من–إلى'); render(); } catch (x) { toast('تعذر قراءة الـPDF: ' + (x.message || x)); } };
  if ($('#pdfv')) $('#pdfv').onclick = () => { const rows = pdfRows(S.pdf.pages); const w = document.createElement('div'); w.className = 'card'; w.innerHTML = '<b>المواعيد اللي اتعرفت (' + rows.length + ')</b><div class="sm">' + (rows.map(r => fm(r.from) + ' – ' + fm(r.to) + ' • ' + esc(r.t)).join('<br>') || 'ما لقيتش') + '</div>' + (rows.length ? '<button class="big" id="pdfok">✔ اعتمدها في جدول اليوم</button>' : '') + '<details><summary>النص كامل</summary><pre style="white-space:pre-wrap;font:inherit;font-size:12px">' + esc(S.pdf.pages.join('\n\n').slice(0, 20000)) + '</pre></details>'; $('#pdfv').after(w); if ($('#pdfok')) $('#pdfok').onclick = () => { S.set.pdfRows = rows; save(); sched(); render(); toast('اتضافت ' + rows.length + ' موعد لجدول اليوم'); }; };
  if ($('#pdfx')) $('#pdfx').onclick = () => { delete S.set.pdfRows; save(); sched(); render(); toast('اتلغت مواعيد الـPDF'); };
  $('#fx').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const { data, found } = parseWorkbook(new Uint8Array(await f.arrayBuffer()), D); S.custom = data; S.xl = { name: f.name, at: Date.now() }; save(); toast('تم تحديث الخطة من: ' + found.join('، ')); setTimeout(() => location.reload(), 1000); } catch (x) { toast('تعذر قراءة الملف: ' + (x.message || x)); } };
  const openUrl = u => Capacitor.isNativePlatform() ? Browser.open({ url: u }) : window.open(u, '_blank');
  if ($('#sk')) { $('#sk').onclick = () => openUrl('https://github.com/settings/tokens/new?scopes=gist&description=khotati-sync');
    $('#sp').onclick = async () => { try { $('#st').value = (await navigator.clipboard.readText()).trim(); } catch (e) { toast('اضغط مطولًا داخل الخانة واختر لصق'); $('#st').focus(); } };
    $('#sl').onclick = async () => { const tk = $('#st').value.trim(); if (!tk) { toast('الصق المفتاح أولًا'); return; } S.sync = { token: tk }; persist(); toast('جارٍ الربط…'); await syncNow(true); if (SY.err) { const er = SY.err; delete S.sync; persist(); toast(er); } else toast('تم الربط ✔'); openSheet(); }; }
  if ($('#sy')) { $('#sy').onclick = async () => { toast('جارٍ المزامنة…'); await syncNow(); toast(SY.err || 'تمت المزامنة ✔'); openSheet(); }; $('#su').onclick = () => { if (confirm('فك الربط عن هذا الجهاز؟ بياناتك تبقى عليه.')) { delete S.sync; delete S.mt; delete S.sh; persist(); openSheet(); } }; }
  $('#ep').onclick = () => out('khotati-plan-' + stamp() + '.json', JSON.stringify(D), 'application/json');
  $('#ip').onclick = () => $('#fp').click();
  $('#fp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.books || !j.weeks || !j.plan) throw 0; S.custom = j; save(); toast('تم تحديث الخطة'); setTimeout(() => location.reload(), 800); } catch (x) { toast('ملف الخطة غير صالح'); } };
  $('#ex1').onclick = () => out('khotati-backup-' + stamp() + '.json', JSON.stringify(S, (k, v) => (k === 'sync' || k === 'mt' || k === 'sh') ? undefined : v), 'application/json');
  $('#ex2').onclick = () => out('khotati-daily-' + stamp() + '.csv', csv(), 'text/csv');
  $('#im').onclick = () => $('#fi').click();
  $('#fi').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); for (const k of ['track', 'books', 'series', 'weeks', 'batches', 'ev', 'acts', 'ad']) S[k] = j[k] || {}; if (j.set) S.set = j.set; if (j.custom) S.custom = j.custom; save(); s.hidden = true; toast('تم الاسترجاع'); setTimeout(() => location.reload(), 600); } catch (x) { toast('الملف غير صالح'); } };
  $('#rs').onclick = () => { if (confirm('مسح كل البيانات؟ لا يمكن التراجع.\nنصيحة: اعمل «نسخة احتياطية» الأول من نفس الصفحة.')) { localStorage.removeItem(KEY); location.reload(); } };
}
render(); sched(true).then(render);
if (DESK()) { try { DESK().onFired(m => { toast(m); if (/^﷽/.test(m)) playSal(); else if (/^🤲/.test(m)) { try { DESK().snd('dhikr'); } catch (e) { } } }); } catch (e) { } setInterval(() => sched(), 300000); }
else if (!Capacitor.isNativePlatform()) { setInterval(webTick, 15000); webTick(); }
setInterval(() => { const n = $('#nx'); if (n && tab === 'today' && cur === iso(new Date())) n.innerHTML = nextTxt(); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { persist(); } catch (e) { } } });
/* إغلاق الإعدادات بزر Esc أو بالضغط على الخلفية */
document.addEventListener('keydown', e => { const sh = $('#sheet'); if (e.key === 'Escape' && sh && !sh.hidden) sh.hidden = true; });
{ const sh = $('#sheet'); if (sh) sh.addEventListener('click', e => { if (e.target === sh) sh.hidden = true; }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); sched(); syncNow(); locUpdate(); } });
addEventListener('pagehide', () => { try { persist(); } catch (e) { } });
addEventListener('offline', () => toast('📴 مفيش إنترنت — خطتي شغالة عادي وبياناتك محفوظة على الجهاز'));
addEventListener('online', () => { toast('🌐 رجع الاتصال'); try { syncNow(); } catch (e) { } });
setInterval(() => { const c = $('#lcc'); if (c) c.textContent = clk(); }, 1000); setInterval(smartRefresh, 60000); setInterval(() => { if (!document.hidden) locUpdate(); }, 180000); setTimeout(() => locUpdate(), 1500); setTimeout(() => wxUpdate(), 2500); setInterval(() => { if (!document.hidden) wxUpdate(); }, 600000);
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#lcb')) locUpdate(true); });
syncNow(); setInterval(() => syncNow(), 60000);

/* ---- فولدر «خطتي»: إنشاء + استيراد نسخة احتياطية ---- */
setTimeout(async () => {
  try {
    if (!AF.ok) return;
    const ok = await AF.init(toast); if (!ok) return; toast('📁 فولدر «خطتي» جاهز');
    AF.backup('khotati-backup.json', () => JSON.stringify(S, (k, v) => (k === 'sync' || k === 'mt' || k === 'sh') ? undefined : v));
    AF.watch(async (name, buf) => {
      if (!/\.json$/i.test(name)) return false;
      const j = JSON.parse(new TextDecoder().decode(buf)); if (!j || !j.track) return false;
      if (!confirm('لقيت نسخة احتياطية «' + name + '» في الفولدر. أسترجعها؟ (هتغيّر بيانات خطتي الحالية)')) return false;
      for (const k of ['track', 'books', 'series', 'weeks', 'batches', 'ev', 'acts', 'ad']) S[k] = j[k] || {};
      if (j.set) S.set = j.set; if (j.custom) S.custom = j.custom; save(); toast('تم الاسترجاع'); setTimeout(() => location.reload(), 600); return true;
    }, toast);
  } catch (e) { }
}, 3500);
