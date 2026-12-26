import { Capacitor } from '@capacitor/core';
export const $ = s => document.querySelector(s);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const NATIVE = Capacitor.isNativePlatform();
if (NATIVE) document.documentElement.classList.add('native');
export const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('s'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('s'), 3800); };
export const wc = s => (String(s).match(/\S+/g) || []).length;
export const fmtT = s => s >= 3600 ? (s / 3600).toFixed(1) + ' ساعة' : Math.max(1, Math.ceil(s / 60)) + ' دقيقة';

/* ---------- قاعدة البيانات ---------- */
const idb = new Promise((ok, no) => {
  const r = indexedDB.open('kutubi', 2);
  r.onupgradeneeded = () => { const d = r.result; ['books', 'pdfs', 'txt', 'pg', 'tr', 'ink'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, n === 'books' ? { keyPath: 'id' } : {}); }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
export const tx = (st, mode, fn) => idb.then(d => new Promise((ok, no) => { const t = d.transaction(st, mode); let q; try { q = fn(t.objectStore(st)); } catch (e) { no(e); return; } t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }));
export const strip = b => Object.assign({}, b, { chunks: (b.chunks || []).map(c => ({ a: c.a, b: c.b, w: c.w, sw: c.sw || 0, ok: (c.tree || c.ok) ? 1 : 0, err: c.err || null })) });
export const dbAll = () => tx('books', 'readonly', s => s.getAll());
export const save = b => tx('books', 'readwrite', s => s.put(strip(b)));
const delP = (st, id) => tx(st, 'readwrite', s => s.delete(IDBKeyRange.bound(id + '|', id + '|￿')));
export const dbDel = id => Promise.all([tx('books', 'readwrite', s => s.delete(id)), tx('pdfs', 'readwrite', s => s.delete(id)), tx('txt', 'readwrite', s => s.delete(id)), tx('ink', 'readwrite', s => s.delete(id)), delP('pg', id), delP('tr', id)]);
export const putFile = (id, blob) => tx('pdfs', 'readwrite', s => s.put(blob, id));
export const getFile = id => tx('pdfs', 'readonly', s => s.get(id));
export const BS = 50;
export const pgPut = (id, k, arr) => tx('pg', 'readwrite', s => s.put(arr, id + '|' + k));
export const pgGet = (id, k) => tx('pg', 'readonly', s => s.get(id + '|' + k));
export async function pagesRange(id, a, b) {
  const out = []; for (let k = Math.floor((a - 1) / BS); k <= Math.floor((b - 1) / BS); k++) { const blk = (await pgGet(id, k)) || []; for (let i = 0; i < BS; i++) { const n = k * BS + i + 1; if (n >= a && n <= b) out.push(blk[i] || ''); } }
  return out;
}
export const trPut = (id, i, v) => tx('tr', 'readwrite', s => s.put(v, id + '|' + i));
export const trGet = (id, i) => tx('tr', 'readonly', s => s.get(id + '|' + i));
export async function loadTrees(b) { for (let i = 0; i < b.chunks.length; i++) { const c = b.chunks[i]; if (c.ok && !c.tree) { const v = await trGet(b.id, i); if (v) { c.tree = v.tree; c.people = v.people || []; } } } }
export const inkGet = id => tx('ink', 'readonly', s => s.get(id));
export const inkPut = (id, v) => tx('ink', 'readwrite', s => s.put(v, id));

/* ---------- الإعدادات ---------- */
export const BASE_RULES = `أنت مُلخِّص كتب محترف لقارئ يقرأ كثيرًا ويلخّص ويراجع. مهمتك: أعد ترتيب نص الجزء المعطى من الكتاب في شجرة منظّمة بنفس ترتيب الكتاب، تُبرز أهم النقاط وكل فكرة مع أدلتها.
الالتزامات (إلزامية):
1) لا تحذف فكرة أساسية، ولا تغيّر معنى المؤلف، ولا تضف رأيًا ولا معلومة من خارج النص، ولا تجامل ولا تُعلّق.
2) الحجم: لا يقل الملخص عن النسبة المطلوبة من كلمات النص المعطى (سيُذكر الحد الأدنى بالكلمات). هذا تلخيص مفصّل يُبرز النقاط المهمة، لا إيجاز مخلّ.
3) الترتيب: نفس ترتيب ورود الأفكار في النص. لا تقدّم ولا تؤخر.
4) الشجرة: العنوان الكبير (باب/فصل/موضوع) ← الفكرة الرئيسية ← التفريعات ← الأدلة ← الأمثلة والحجج ← الخلاصة. كل عقدة: t = جملة واضحة تحمل الفكرة، d = شرحها بعبارة المؤلف ومعناه (جملتان إلى أربع)، ev = قائمة الأدلة (نصوص، آيات، أحاديث، أرقام، أمثلة، اقتباسات قصيرة) كما وردت، p = أرقام الصفحات (مثل 12-14)، c = الأبناء.
5) استعمل أرقام الصفحات من علامات [ص n] الموجودة في النص.
6) اكتب بالعربية الفصحى المبسّطة الواضحة.`;
export const KIND_FIKR = `\nالكتاب فكري. ركّز على: الفكرة المركزية للمؤلف، مقدماته وحجته ونتائجه، التعريفات والمصطلحات، التصنيفات والمقارنات، الأدلة والأمثلة والأرقام والقصص، الخلاصات والتوصيات، ونقد المؤلف لخصومه إن وُجد.`;
export const KIND_SHARIA = `\nالكتاب شرعي. رتّب على طريقة أهل العلم: الكتاب/الباب/الفصل ← المسألة ← تعريفها ← الأقوال (قول كل مذهب أو عالم باسمه) ← أدلة كل قول (آية بنصها واسم السورة والرقم، حديث مع راويه ودرجته إن ذكرها المؤلف، إجماع، قياس، أثر) ← وجه الاستدلال والمناقشة إن وُجدت ← الراجح عند المؤلف وسببه. في العقيدة: المسألة ← الأدلة ← أقوال الفرق إن وُجدت ← قول أهل السنة والجماعة. في التفسير والحديث والأصول والمصطلح: العنوان ← القاعدة أو المعنى ← الأمثلة. انقل الآيات والأحاديث كما وردت في النص بلا تغيير ولا تصحيح من عندك، ولا تضف حكمًا أو ترجيحًا غير مذكور في النص.`;
export const PEOPLE_RULE = `\n7) فهرس الأعلام: في الحقل people استخرج كل شخص ورد اسمه في هذا الجزء (نبي، صحابي، عالم، فقيه، محدّث، مؤلف، فيلسوف، حاكم، قائد، شخصية تاريخية…) دون أسماء الأماكن والكتب. لكل شخص: n الاسم كما ورد، b نبذة مختصرة جدًا (جملة واحدة)، w أشهر كتبه أو أعماله إن كنت متأكدًا منها من معرفتك العامة (وإن لم تتأكد فاتركها فارغة ولا تخترع)، r أشهر ما يتعلق به في موضوع الكتاب (قوله أو مسألته أو موقفه في هذا الجزء)، p الصفحات. هذا الاستثناء الوحيد من منع المعلومات الخارجية.`;
export const CFG0 = { key: '', cli: false, model: 'claude-sonnet-5-5', minr: 25, chunk: 5000, par: 3, ocr: 'local', fs: 18, pf: BASE_RULES + KIND_FIKR, ps: BASE_RULES + KIND_SHARIA, cl: { y: 'مهم', g: 'دليل', p: 'سؤال', b: 'تعريف' } };
export let CFG = JSON.parse(JSON.stringify(CFG0));
try { const o = JSON.parse(localStorage.getItem('kb:cfg') || '{}'); Object.assign(CFG, o); CFG.cl = Object.assign({}, CFG0.cl, o.cl || {}); } catch (e) { }
export const saveCfg = () => localStorage.setItem('kb:cfg', JSON.stringify(CFG));

/* ---------- حالة مشتركة ---------- */
export const S = { native: NATIVE, books: [], cur: null, view: 'lib', tab: 'sum', q: '', running: null, abort: null };
export const bookById = id => S.books.find(b => b.id === id);
export const isDone = c => !!(c.tree || c.ok);

/* ---------- الشجرة ---------- */
export const nodeWords = n => wc(n.t) + wc(n.d) + (n.ev || []).reduce((a, e) => a + wc(e), 0) + (n.c || []).reduce((a, k) => a + nodeWords(k), 0);
export const treeOf = b => (b.chunks || []).flatMap(c => c.tree || []);
export const sumWords = b => (b.chunks || []).reduce((a, c) => a + (c.sw || 0), 0);
export function walk(nodes, fn, id = '') { nodes.forEach((n, i) => { const k = id === '' ? String(i) : id + '.' + i; fn(n, k); if (n.c) walk(n.c, fn, k); }); }
export const getNode = (nodes, id) => { let cur = { c: nodes }; for (const i of id.split('.')) { cur = (cur.c || [])[+i]; if (!cur) return null; } return cur; };

/* ---------- الأعلام ---------- */
const normN = s => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').replace(/^(ال)?(امام|شيخ|حافظ|علامه|دكتور|الدكتور|الشيخ|الامام)\s+/, '').replace(/^ال/, '').trim();
export function peopleIndex(b) {
  const m = new Map();
  (b.chunks || []).forEach(c => (c.people || []).forEach(p => {
    if (!p || !p.n) return; const k = normN(p.n); if (!k) return; let e = m.get(k);
    if (!e) { e = { n: p.n, b: p.b || '', w: p.w || '', r: [], p: [] }; m.set(k, e); }
    if ((p.b || '').length > e.b.length) e.b = p.b; if ((p.w || '').length > e.w.length) e.w = p.w; if (p.n.length > e.n.length) e.n = p.n;
    if (p.r && !e.r.includes(p.r)) e.r.push(p.r); if (p.p) e.p.push(String(p.p));
  }));
  return [...m.values()].sort((a, b) => (parseInt(a.p[0]) || 0) - (parseInt(b.p[0]) || 0));
}

/* ---------- Markdown / HTML ---------- */
export function parseMd(text) {
  const root = [], stack = [{ d: -1, kids: root }]; let last = null, hd = 0;
  const push = (d, n) => { while (stack.length > 1 && stack[stack.length - 1].d >= d) stack.pop(); stack[stack.length - 1].kids.push(n); n.c = []; stack.push({ d, kids: n.c }); last = n; };
  text.split(/\r?\n/).forEach(l => {
    if (!l.trim()) return; let m = /^(#{1,6})\s+(.*)$/.exec(l);
    if (m) { hd = m[1].length - 1; push(hd, { t: m[2].trim() }); return; }
    m = /^(\s*)[-*•]\s+(.*)$/.exec(l); if (m) { push(hd + 1 + Math.floor(m[1].replace(/\t/g, '  ').length / 2), { t: m[2].trim() }); return; }
    m = /^\s*(?:>|📖|دليل[:：]?)\s*(.*)$/.exec(l); if (m && last) { (last.ev = last.ev || []).push(m[1].trim()); return; }
    if (last) last.d = (last.d ? last.d + ' ' : '') + l.trim();
  });
  const clean = ns => ns.forEach(n => { const mm = /\s*[\[(]ص\s*([\d\-–,،\s]+)[\])]\s*$/.exec(n.t); if (mm) { n.p = mm[1].trim(); n.t = n.t.replace(mm[0], ''); } if (!n.c.length) delete n.c; else clean(n.c); });
  clean(root); return root;
}
export function toMd(b) {
  let out = `# ${b.title}\n\n`;
  const w = (ns, d) => ns.forEach(n => { out += d < 3 ? `${'#'.repeat(d + 2)} ${n.t}${n.p ? ` [ص ${n.p}]` : ''}\n` : `${'  '.repeat(d - 3)}- ${n.t}${n.p ? ` [ص ${n.p}]` : ''}\n`; if (n.d) out += (d < 3 ? '' : '  '.repeat(d - 2)) + n.d + '\n'; (n.ev || []).forEach(e => out += (d < 3 ? '' : '  '.repeat(d - 2)) + '> ' + e + '\n'); if (d < 3) out += '\n'; if (n.c) w(n.c, d + 1); });
  w(treeOf(b), 0);
  const pp = peopleIndex(b);
  if (pp.length) { out += `\n## فهرس الأعلام\n\n`; pp.forEach(p => { out += `- **${p.n}** — ${p.b || ''}${p.w ? ` | أشهر كتبه: ${p.w}` : ''}${p.r.length ? ` | في الموضوع: ${p.r.slice(0, 3).join('؛ ')}` : ''}${p.p.length ? ` [ص ${p.p.slice(0, 4).join('، ')}]` : ''}\n`; }); out += `\n> نبذة الأعلام وكتبهم من معرفة النموذج العامة وليست من نص الكتاب.\n`; }
  return out;
}
export const toHtml = b => {
  const r = (ns, d) => (ns || []).map(n => { const h = d < 2 ? 'h' + (d + 2) : 'b'; return `<div class="n"><${h}>${esc(n.t)}</${h}>${n.p ? `<span class="p"> [ص ${esc(n.p)}]</span>` : ''}${n.d ? `<div>${esc(n.d)}</div>` : ''}${(n.ev || []).map(e => `<div class="ev">📖 ${esc(e)}</div>`).join('')}${r(n.c, d + 1)}</div>`; }).join('');
  const pp = peopleIndex(b);
  const ptab = pp.length ? `<h2>فهرس الأعلام</h2><table><tr><th>العَلَم</th><th>نبذة</th><th>أشهر كتبه</th><th>في الموضوع</th><th>ص</th></tr>${pp.map(p => `<tr><td><b>${esc(p.n)}</b></td><td>${esc(p.b)}</td><td>${esc(p.w)}</td><td>${esc(p.r.slice(0, 3).join('؛ '))}</td><td>${esc(p.p.slice(0, 4).join('، '))}</td></tr>`).join('')}</table><p class="p">نبذة الأعلام وكتبهم من معرفة النموذج العامة وليست من نص الكتاب.</p>` : '';
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${esc(b.title)}</title><style>body{font-family:Tahoma,system-ui;max-width:860px;margin:20px auto;line-height:1.9;padding:0 14px}h1{border-bottom:3px solid #4338ca}.n{margin:6px 0;padding-right:14px;border-right:2px solid #c7d2fe}.ev{background:#f5f3ff;padding:4px 8px;border-radius:6px;font-size:.92em}.p{color:#6b7280;font-size:.8em}table{border-collapse:collapse;width:100%;font-size:.9em}td,th{border:1px solid #cbd5e1;padding:4px 6px;vertical-align:top}th{background:#eef2ff}</style><h1>${esc(b.title)}</h1>${r(treeOf(b), 0)}${ptab}</html>`;
};

/* ---------- المؤلفون ---------- */
export const STYLE_RULE = `\n8) الأسلوب: ادخل في صلب الموضوع مباشرة؛ لا إيجاز مخلّ بالمعنى ولا إطالة مملة ولا حشو ولا مقدمات إنشائية؛ كل جملة تحمل معلومة أو دليلًا. رتّب الأفكار بترتيب الكتاب وأرقام صفحاته (p) بدقة.`;
export const authorKey = n => String(n || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\(.*?\)|رحمه الله|حفظه الله|رضي الله عنه/g, ' ').replace(/(^|\s)(الشيخ|الامام|العلامه|الدكتور|الاستاذ|الحافظ|المهندس|د\.|ا\.د\.)(?=\s)/g, ' ').replace(/[.,،:;]/g, ' ').replace(/\s+/g, ' ').trim();
export function authorsOf(books) {
  const m = new Map();
  books.forEach(b => { const nm = (b.author || '').trim(), k = nm ? authorKey(nm) : ''; const key = k || '_', e = m.get(key) || { name: k ? nm : 'مؤلف غير محدد', key, books: [] }; if (k && nm.length > e.name.length) e.name = nm; e.books.push(b); m.set(key, e); });
  return [...m.values()].sort((a, b) => (a.key === '_') - (b.key === '_') || a.name.localeCompare(b.name, 'ar'));
}
