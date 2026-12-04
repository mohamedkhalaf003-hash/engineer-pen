import * as pdfjs from 'pdfjs-dist/build/pdf.min.mjs';
import workerText from './worker.js';
import DHK from './dhikr100.json';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const NATIVE = Capacitor.isNativePlatform();
if (NATIVE) document.documentElement.classList.add('native');
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('s'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('s'), 3500); };

/* ---------- تخزين ---------- */
const idb = new Promise((ok, no) => { const r = indexedDB.open('kutubi', 1); r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('books', { keyPath: 'id' }); d.createObjectStore('pdfs'); d.createObjectStore('txt'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (st, mode, fn) => idb.then(d => new Promise((ok, no) => { const t = d.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }));
const dbAll = () => tx('books', 'readonly', s => s.getAll());
const dbPut = b => tx('books', 'readwrite', s => s.put(b));
const dbDel = id => Promise.all([tx('books', 'readwrite', s => s.delete(id)), tx('pdfs', 'readwrite', s => s.delete(id)), tx('txt', 'readwrite', s => s.delete(id))]);
const putPdf = (id, blob) => tx('pdfs', 'readwrite', s => s.put(blob, id));
const getPdf = id => tx('pdfs', 'readonly', s => s.get(id));
const putTxt = (id, pages) => tx('txt', 'readwrite', s => s.put(pages, id));
const getTxt = id => tx('txt', 'readonly', s => s.get(id));

/* ---------- الإعدادات وطريقة التلخيص ---------- */
const BASE_RULES = `أنت مُلخِّص كتب محترف لقارئ يقرأ كثيرًا ويلخّص ويراجع. مهمتك: أعد ترتيب نص الجزء المعطى من الكتاب في شجرة منظّمة بنفس ترتيب الكتاب، تُبرز أهم النقاط وكل فكرة مع أدلتها.
الالتزامات (إلزامية):
1) لا تحذف فكرة أساسية، ولا تغيّر معنى المؤلف، ولا تضف رأيًا ولا معلومة من خارج النص، ولا تجامل ولا تُعلّق.
2) الحجم: لا يقل الملخص عن النسبة المطلوبة من كلمات النص المعطى (سيُذكر الحد الأدنى بالكلمات). هذا تلخيص مفصّل يُبرز النقاط المهمة، لا إيجاز مخلّ.
3) الترتيب: نفس ترتيب ورود الأفكار في النص. لا تقدّم ولا تؤخر.
4) الشجرة: العنوان الكبير (باب/فصل/موضوع) ← الفكرة الرئيسية ← التفريعات ← الأدلة ← الأمثلة والحجج ← الخلاصة. كل عقدة: t = جملة واضحة تحمل الفكرة، d = شرحها بعبارة المؤلف ومعناه (جملتان إلى أربع)، ev = قائمة الأدلة (نصوص، آيات، أحاديث، أرقام، أمثلة، اقتباسات قصيرة) كما وردت، p = أرقام الصفحات (مثل 12-14)، c = الأبناء.
5) استعمل أرقام الصفحات من علامات [ص n] الموجودة في النص.
6) اكتب بالعربية الفصحى المبسّطة الواضحة.`;
const KIND_FIKR = `\nالكتاب فكري. ركّز على: الفكرة المركزية للمؤلف، مقدماته وحجته ونتائجه، التعريفات والمصطلحات، التصنيفات والمقارنات، الأدلة والأمثلة والأرقام والقصص، الخلاصات والتوصيات، ونقد المؤلف لخصومه إن وُجد.`;
const KIND_SHARIA = `\nالكتاب شرعي. رتّب على طريقة أهل العلم: الكتاب/الباب/الفصل ← المسألة ← تعريفها ← الأقوال (قول كل مذهب أو عالم باسمه) ← أدلة كل قول (آية بنصها واسم السورة والرقم، حديث مع راويه ودرجته إن ذكرها المؤلف، إجماع، قياس، أثر) ← وجه الاستدلال والمناقشة إن وُجدت ← الراجح عند المؤلف وسببه. في العقيدة: المسألة ← الأدلة ← أقوال الفرق إن وُجدت ← قول أهل السنة والجماعة. في التفسير والحديث والأصول والمصطلح: العنوان ← القاعدة أو المعنى ← الأمثلة. انقل الآيات والأحاديث كما وردت في النص بلا تغيير ولا تصحيح من عندك، ولا تضف حكمًا أو ترجيحًا غير مذكور في النص.`;
const CFG0 = { key: '', model: 'claude-sonnet-5-5', minr: 25, chunk: 5000, fs: 18, pf: BASE_RULES + KIND_FIKR, ps: BASE_RULES + KIND_SHARIA };
let CFG = Object.assign({}, CFG0);
try { Object.assign(CFG, JSON.parse(localStorage.getItem('kb:cfg') || '{}')); } catch (e) { }
const saveCfg = () => localStorage.setItem('kb:cfg', JSON.stringify(CFG));

/* ---------- قراءة PDF ---------- */
let _pw = 0; const pdfInit = () => { if (!_pw) { pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' })); _pw = 1; } };
async function readPdf(buf, prog) {
  pdfInit(); const pdf = await pdfjs.getDocument({ data: buf, useSystemFonts: true, disableFontFace: true }).promise, pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent(); let s = '';
    tc.items.forEach(it => { s += it.str; s += it.hasEOL ? '\n' : (it.str && !/\s$/.test(it.str) ? ' ' : ''); });
    pages.push(s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim());
    if (prog && n % 10 === 0) prog(n, pdf.numPages);
  }
  return pages;
}
const wc = s => (String(s).match(/\S+/g) || []).length;
const needOf = pages => pages.filter(t => wc(t) < 15).length;
let _tess = null;
const loadTess = () => _tess || (_tess = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = () => ok(window.Tesseract); s.onerror = () => { _tess = null; no(new Error('ملفات OCR ناقصة')); }; document.head.appendChild(s); }));
async function pageCanvas(doc, n, scale) { const p = await doc.getPage(n), v = p.getViewport({ scale }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: v }).promise; return c; }
async function claudeOcr(canvases, signal) {
  if (!CFG.key) throw new Error('حط مفتاح Claude في الإعدادات');
  const content = [{ type: 'text', text: 'انسخ نص كل صورة من صور الكتاب هذه حرفيًا كما هو بالعربية (مع التشكيل والآيات والأحاديث كما هي)، بدون تلخيص ولا تعليق ولا ترجمة، وحافظ على الفقرات. اكتب قبل نص كل صورة سطرًا مستقلًا بالشكل ===1=== ثم ===2=== بحسب ترتيب الصور. لو الصورة فاضية اكتب علامتها فقط.' }];
  canvases.forEach(c => content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.78).split(',')[1] } }));
  for (let a = 0; a < 3; a++) {
    let r; try { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': CFG.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: CFG.model, max_tokens: 8000, messages: [{ role: 'user', content }] }) }); }
    catch (e) { if (e.name === 'AbortError') throw e; if (a === 2) throw new Error('مفيش اتصال بالإنترنت'); await new Promise(z => setTimeout(z, 4000)); continue; }
    if (r.status === 429 || r.status >= 500) { if (a === 2) throw new Error('الخدمة مشغولة'); await new Promise(z => setTimeout(z, 8000 * (a + 1))); continue; }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || ('خطأ ' + r.status));
    const txt = (j.content || []).map(x => x.text || '').join(''), out = canvases.map(() => ''), parts = txt.split(/^\s*===(\d+)===\s*$/m);
    for (let i = 1; i < parts.length; i += 2) { const k = +parts[i] - 1; if (k >= 0 && k < out.length) out[k] = (parts[i + 1] || '').trim(); }
    if (canvases.length === 1 && !out[0]) out[0] = txt.replace(/^\s*===\d+===\s*$/gm, '').trim();
    return out;
  }
}

/* ---------- الشجرة ---------- */
const nodeWords = n => wc(n.t) + wc(n.d) + (n.ev || []).reduce((a, e) => a + wc(e), 0) + (n.c || []).reduce((a, k) => a + nodeWords(k), 0);
const treeOf = b => (b.chunks || []).flatMap(c => c.tree || []);
const sumWords = b => (b.chunks || []).reduce((a, c) => a + (c.tree || []).reduce((x, n) => x + nodeWords(n), 0), 0);
function walk(nodes, fn, id = '') { nodes.forEach((n, i) => { const k = id === '' ? String(i) : id + '.' + i; fn(n, k); if (n.c) walk(n.c, fn, k); }); }
const getNode = (nodes, id) => { let cur = { c: nodes }; for (const i of id.split('.')) { cur = (cur.c || [])[+i]; if (!cur) return null; } return cur; };

function parseMd(text) {
  const root = [], stack = [{ d: -1, kids: root }]; let last = null, hd = 0;
  const push = (d, n) => { while (stack.length > 1 && stack[stack.length - 1].d >= d) stack.pop(); stack[stack.length - 1].kids.push(n); n.c = []; stack.push({ d, kids: n.c }); last = n; };
  text.split(/\r?\n/).forEach(l => {
    if (!l.trim()) return;
    let m = /^(#{1,6})\s+(.*)$/.exec(l);
    if (m) { hd = m[1].length - 1; push(hd, { t: m[2].trim() }); return; }
    m = /^(\s*)[-*•]\s+(.*)$/.exec(l);
    if (m) { push(hd + 1 + Math.floor(m[1].replace(/\t/g, '  ').length / 2), { t: m[2].trim() }); return; }
    m = /^\s*(?:>|📖|دليل[:：]?)\s*(.*)$/.exec(l);
    if (m && last) { (last.ev = last.ev || []).push(m[1].trim()); return; }
    if (last) last.d = (last.d ? last.d + ' ' : '') + l.trim();
  });
  const clean = ns => ns.forEach(n => { const mm = /\s*[\[(]ص\s*([\d\-–,،\s]+)[\])]\s*$/.exec(n.t); if (mm) { n.p = mm[1].trim(); n.t = n.t.replace(mm[0], ''); } if (!n.c.length) delete n.c; else clean(n.c); });
  clean(root); return root;
}
function toMd(b) {
  let out = `# ${b.title}\n\n`;
  const w = (ns, d) => ns.forEach(n => { out += d < 3 ? `${'#'.repeat(d + 2)} ${n.t}${n.p ? ` [ص ${n.p}]` : ''}\n` : `${'  '.repeat(d - 3)}- ${n.t}${n.p ? ` [ص ${n.p}]` : ''}\n`; if (n.d) out += (d < 3 ? '' : '  '.repeat(d - 2)) + n.d + '\n'; (n.ev || []).forEach(e => out += (d < 3 ? '' : '  '.repeat(d - 2)) + '> ' + e + '\n'); if (d < 3) out += '\n'; if (n.c) w(n.c, d + 1); });
  w(treeOf(b), 0); return out;
}

/* ---------- Claude ---------- */
const nodeSchema = d => { const o = { type: 'object', properties: { t: { type: 'string' }, d: { type: 'string' }, ev: { type: 'array', items: { type: 'string' } }, p: { type: 'string' } }, required: ['t'] }; if (d > 0) o.properties.c = { type: 'array', items: nodeSchema(d - 1) }; return o; };
const TOOL = { name: 'submit', description: 'سلّم الشجرة الكاملة للجزء', input_schema: { type: 'object', properties: { nodes: { type: 'array', items: nodeSchema(4) } }, required: ['nodes'] } };
let abortRun = null;
async function callClaude(system, user, signal) {
  if (!CFG.key) throw new Error('حط مفتاح Claude في الإعدادات');
  for (let a = 0; a < 4; a++) {
    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': CFG.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: CFG.model, max_tokens: 16000, system, tools: [TOOL], tool_choice: { type: 'tool', name: 'submit' }, messages: [{ role: 'user', content: user }] }) });
    } catch (e) { if (e.name === 'AbortError') throw e; if (a === 3) throw new Error('مفيش اتصال بالإنترنت'); await new Promise(z => setTimeout(z, 4000 * (a + 1))); continue; }
    if (r.status === 429 || r.status >= 500) { if (a === 3) throw new Error('الخدمة مشغولة (' + r.status + ')'); await new Promise(z => setTimeout(z, 8000 * (a + 1))); continue; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || ('خطأ ' + r.status));
    const tu = (j.content || []).find(x => x.type === 'tool_use');
    if (!tu || !tu.input || !Array.isArray(tu.input.nodes)) throw new Error('الرد مش مكتمل' + (j.stop_reason === 'max_tokens' ? ' (اتقطع)' : ''));
    return tu.input.nodes;
  }
}
function planChunks(pages) {
  const ch = []; let cur = null;
  pages.forEach((t, i) => { const w = wc(t); if (w < 3) return; if (!cur) cur = { a: i + 1, b: i + 1, w: 0 }; cur.b = i + 1; cur.w += w; if (cur.w >= CFG.chunk) { ch.push(cur); cur = null; } });
  if (cur) { if (ch.length && cur.w < CFG.chunk * 0.3) { const p = ch[ch.length - 1]; p.b = cur.b; p.w += cur.w; } else ch.push(cur); }
  return ch.map(c => Object.assign(c, { tree: null }));
}
async function summarizeChunk(b, i, pages, signal) {
  const c = b.chunks[i], ratio = Math.max(25, +CFG.minr || 25) / 100, need = Math.ceil(c.w * ratio);
  const sys = b.kind === 'sharia' ? CFG.ps : CFG.pf;
  const prev = b.chunks.slice(Math.max(0, i - 2), i).flatMap(x => (x.tree || []).slice(-3).map(n => n.t)).join(' | ');
  let body = ''; for (let p = c.a; p <= c.b; p++) body += `\n[ص ${p}]\n${pages[p - 1] || ''}\n`;
  const head = `الكتاب: ${b.title}\nالجزء ${i + 1} من ${b.chunks.length} (الصفحات ${c.a}–${c.b})\n${prev ? 'آخر عناوين الجزء السابق (للاستمرار في نفس السياق): ' + prev + '\n' : ''}عدد كلمات النص: ${c.w}\nالحد الأدنى المطلوب للملخص: ${need} كلمة (${Math.round(ratio * 100)}% من النص) — كلما كان الملخص أوفى كان أفضل.\n\n===== نص الكتاب =====`;
  let best = await callClaude(sys, head + body, signal), bw = best.reduce((a, n) => a + nodeWords(n), 0);
  for (let k = 0; k < 2 && bw < need; k++) {
    const again = await callClaude(sys, head + body + `\n\n===== ملخصك السابق (أقصر من الحد: ${bw} كلمة من ${need}) =====\n${JSON.stringify(best)}\n\nأعد الملخص كاملًا بنفس الترتيب بعد أن تضيف ما فاتك من أفكار وتفريعات وأدلة وأمثلة حتى لا يقل عن ${need} كلمة.`, signal);
    const aw = again.reduce((a, n) => a + nodeWords(n), 0); if (aw > bw) { best = again; bw = aw; }
  }
  c.tree = best; c.sw = bw; c.err = null; return bw >= need;
}

/* ---------- الحالة ---------- */
let books = [], cur = null, view = 'lib', tab = 'sum', q = '', pdfDoc = null, pdfPage = 1, running = null;
const save = b => dbPut(b || cur);
const bookById = id => books.find(b => b.id === id);
const ratioOf = b => { const w = b.words || 1; return Math.round(sumWords(b) / w * 100); };
const pagesEq = b => b.np ? Math.round(sumWords(b) / ((b.words || 1) / b.np)) : 0;

/* ---------- الواجهة ---------- */
let dk = Math.floor(Math.random() * DHK.length), dkt = 0;
function banner() { return `<div class="dkb"><img src="hero.jpg" alt=""><div class="dx"><div class="dd">${new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}</div><div class="dz" id="dz">${esc(DHK[dk].t)}</div><div class="ds" id="ds">${esc(DHK[dk].s)}</div></div></div>`; }
setInterval(() => { const z = $('#dz'); if (!z) return; dk = (dk + 1) % DHK.length; z.style.opacity = 0; setTimeout(() => { z.textContent = DHK[dk].t; z.style.fontSize = DHK[dk].t.length > 120 ? '15px' : ''; $('#ds').textContent = DHK[dk].s; z.style.opacity = 1; }, 300); }, 12000);

function render() {
  const app = $('#app');
  document.body.style.setProperty('--fs', CFG.fs + 'px');
  if (view === 'lib') app.innerHTML = vLib();
  else if (view === 'set') app.innerHTML = vSet();
  else app.innerHTML = vBook();
  bind();
}
function vLib() {
  const st = { done: '✅ جاهز', working: '⏳ جارٍ', new: '🆕 جديد' };
  return `<header><div><b>كتبي</b><small>ملخّص الكتب • ترتيب شجري • قراءة وتعليم</small></div><button class="ib" data-a="set">⚙</button></header>
${banner()}
<div class="row"><label class="btn p" for="fpdf">📚 رفع كتاب PDF</label><label class="btn" for="fmd">📥 ملخص جاهز (MD/JSON)</label></div>
<input id="fpdf" type="file" accept="application/pdf,.pdf" hidden><input id="fmd" type="file" accept=".md,.txt,.json,text/markdown,application/json" hidden>
${books.length ? books.sort((a, b) => b.t - a.t).map(b => `<div class="bk" data-b="${b.id}"><div class="bt">${b.kind === 'sharia' ? '🕌' : '💡'} ${esc(b.title)}</div><div class="sm">${b.np ? b.np + ' صفحة • ' : ''}${st[b.status] || ''}${b.status === 'working' || b.status === 'done' ? ' • ملخص ' + ratioOf(b) + '% (≈' + pagesEq(b) + ' صفحة)' : ''}</div></div>`).join('') : '<div class="empty">ارفع أول كتاب، أو استورد ملخصًا جاهزًا. بعد الرفع تختار نوع الكتاب (فكري/شرعي) ويبدأ التلخيص.</div>'}
<div class="sm" style="text-align:center;margin:18px">إصدار ${esc(typeof __BUILD__ === 'string' ? __BUILD__ : '')}</div>`;
}
function vSet() {
  return `<header><button class="ib" data-a="back">‹</button><b>الإعدادات</b><span></span></header>
<div class="card"><label>مفتاح Claude API (للتلخيص داخل البرنامج)</label><input id="k" type="password" value="${esc(CFG.key)}" placeholder="sk-ant-..."><div class="sm">بيتحفظ على جهازك بس. التلخيص بيحتاج إنترنت وبيتحسب عليك حسب حجم الكتاب.</div>
<label>الموديل</label><input id="m" type="text" value="${esc(CFG.model)}">
<label>أقل نسبة للملخص من الكتاب (٪) — الحد الأدنى 25</label><input id="mr" type="number" min="25" max="80" value="${CFG.minr}">
<label>حجم الجزء الواحد (كلمات)</label><input id="ck" type="number" min="1500" max="9000" step="500" value="${CFG.chunk}"></div>
<div class="card"><b>طريقة تلخيص الكتب الفكرية</b><textarea id="pf" rows="9">${esc(CFG.pf)}</textarea><button class="btn" data-a="rpf">↩️ رجوع للطريقة الأصلية</button></div>
<div class="card"><b>طريقة تلخيص الكتب الشرعية</b><textarea id="ps" rows="9">${esc(CFG.ps)}</textarea><button class="btn" data-a="rps">↩️ رجوع للطريقة الأصلية</button></div>
<div class="row"><button class="btn p" data-a="savecfg">💾 حفظ</button><button class="btn" data-a="bk">📦 نسخة احتياطية</button><label class="btn" for="frs">♻️ استرجاع نسخة</label></div><input id="frs" type="file" accept=".json" hidden>`;
}
function vBook() {
  const b = cur, ratio = ratioOf(b), total = b.chunks ? b.chunks.length : 0, doneN = (b.chunks || []).filter(c => c.tree).length;
  const head = `<header class="bh"><button class="ib" data-a="back">‹</button><div class="bt2">${b.kind === 'sharia' ? '🕌' : '💡'} ${esc(b.title)}</div><button class="ib" data-a="menu">⋮</button></header>`;
  let run = '';
  if (total) {
    const pct = Math.round(doneN / total * 100);
    run = `<div class="card"><div class="sm">${doneN} من ${total} جزء • ملخص ${ratio}% من الكتاب (≈ ${pagesEq(b)} من ${b.np} صفحة)${ratio < 25 && doneN === total ? ' ⚠ أقل من 25%' : ''}</div><div class="pb"><i style="width:${pct}%"></i></div><div id="ri" class="sm">${running ? '⏳ ' + esc(running.msg || '') : ''}</div>
<div class="row">${running ? '<button class="btn r" data-a="stop">⏹ إيقاف</button>' : (doneN < total ? `<button class="btn p" data-a="go">${doneN ? '▶️ كمّل التلخيص' : '▶️ ابدأ التلخيص'}</button>` : '<button class="btn" data-a="go">🔁 أعد التلخيص</button>')}</div>
${(b.chunks.some(c => c.err)) ? '<div class="sm" style="color:#fca5a5">' + esc(b.chunks.find(c => c.err).err) + '</div>' : ''}</div>`;
  } else if (!b.np) run = '';
  else run = `<div class="card"><div class="sm">${b.np} صفحة • ${b.words} كلمة${b.scan ? ' ⚠ يبدو الكتاب صور (مفيش نص)' : ''}</div><div class="row"><button class="btn p" data-a="plan">▶️ جهّز التلخيص</button></div></div>`;
  const need = b.need || 0;
  if (need && b.hasPdf) run = `<div class="card"><div class="sm">⚠ ${need} صفحة من ${b.np} من غير نص (صور ممسوحة)${running && running.ocr ? '' : ' — محتاجة OCR عشان تتلخّص'}</div>` + (running && running.ocr ? `<div class="pb"><i id="rb" style="width:${running.pct || 0}%"></i></div><div id="ro" class="sm">⏳ ${esc(running.msg || '')}</div><div class="row"><button class="btn r" data-a="stop">⏹ إيقاف (اللي اتعمل بيتحفظ)</button></div>` : `<div class="row"><button class="btn p" data-a="ocrl">🔍 OCR محلي (أوفلاين)</button><button class="btn" data-a="ocrc">✨ OCR بـClaude (أدق)</button></div>`) + '</div>' + (running && running.ocr ? '' : run);
  const tabs = `<div class="tabs"><button data-tab="sum" class="${tab === 'sum' ? 'on' : ''}">🌳 الملخص</button>${b.hasPdf ? `<button data-tab="orig" class="${tab === 'orig' ? 'on' : ''}">📄 الأصل</button>` : ''}<button data-tab="notes" class="${tab === 'notes' ? 'on' : ''}">✍️ تعليقاتي</button></div>`;
  return head + run + tabs + '<div id="bd">' + (tab === 'sum' ? vSum() : tab === 'orig' ? vOrig() : vNotes()) + '</div>';
}
const isOpen = id => (cur.open || []).includes(id);
function nd(n, lv, id) {
  const h = (cur.hl || {})[id] || {}, kids = n.c || [], op = isOpen(id);
  return `<div class="nd l${Math.min(lv, 3)}${h.c ? ' h' + h.c : ''}" data-id="${id}"><div class="nh">${kids.length ? `<button class="tg" data-tg="${id}">${op ? '▾' : '▸'}</button>` : '<span class="dt">•</span>'}<div class="nt" data-sel="${id}">${esc(n.t)}${n.p ? ` <a class="pg" data-pg="${esc(String(n.p).split(/[-–,،]/)[0].trim())}">ص <bdi>${esc(n.p)}</bdi></a>` : ''}</div></div>${n.d ? `<div class="ndd">${esc(n.d)}</div>` : ''}${(n.ev || []).map(e => `<div class="ev">📖 ${esc(e)}</div>`).join('')}${h.n ? `<div class="nn">📝 ${esc(h.n)}</div>` : ''}${kids.length && op ? `<div class="kids">${kids.map((k, i) => nd(k, lv + 1, id + '.' + i)).join('')}</div>` : ''}</div>`;
}
function vSum() {
  const t = treeOf(cur);
  if (!t.length) return '<div class="empty">لسه مفيش ملخص. ' + (cur.chunks && cur.chunks.length ? 'اضغط «ابدأ التلخيص».' : '') + '</div>';
  const bar = `<div class="row"><input id="q" type="search" placeholder="🔎 ابحث في الملخص" value="${esc(q)}"><button class="btn" data-a="open">فتح الكل</button><button class="btn" data-a="close">طي الكل</button><button class="btn" data-a="fsm">A-</button><button class="btn" data-a="fsp">A+</button></div>`;
  if (q.trim()) {
    const k = q.trim(), res = []; walk(t, (n, id) => { if ((n.t + ' ' + (n.d || '') + ' ' + (n.ev || []).join(' ')).includes(k)) res.push([n, id]); });
    return bar + `<div class="sm">${res.length} نتيجة</div>` + res.slice(0, 80).map(([n, id]) => nd(Object.assign({}, n, { c: [] }), 0, id)).join('');
  }
  return bar + '<div class="tree">' + t.map((n, i) => nd(n, 0, String(i))).join('') + '</div>';
}
function vNotes() {
  const hl = cur.hl || {}, ids = Object.keys(hl).filter(k => hl[k].c || hl[k].n); if (!ids.length) return '<div class="empty">اضغط على أي نقطة في الملخص لتعلّم عليها أو تكتب ملاحظة.</div>';
  const t = treeOf(cur);
  return ids.map(id => { const n = getNode(t, id); return n ? `<div class="nd h${hl[id].c || ''}" data-jump="${id}"><div class="nt">${esc(n.t)}</div>${hl[id].n ? `<div class="nn">📝 ${esc(hl[id].n)}</div>` : ''}</div>` : ''; }).join('');
}
function vOrig() { return `<div class="row"><button class="btn" data-a="pp">‹</button><input id="pn" type="number" min="1" max="${cur.np}" value="${pdfPage}" style="width:80px"><span class="sm">من ${cur.np}</span><button class="btn" data-a="pnx">›</button></div><div class="cv"><canvas id="cv"></canvas></div>`; }
async function drawPage() {
  const cv = $('#cv'); if (!cv) return;
  if (!pdfDoc) { const blob = await getPdf(cur.id); if (!blob) return; pdfInit(); pdfDoc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), useSystemFonts: true }).promise; }
  pdfPage = Math.max(1, Math.min(cur.np, pdfPage)); const p = await pdfDoc.getPage(pdfPage), w = ($('#bd').clientWidth || 360), v0 = p.getViewport({ scale: 1 }), sc = (w / v0.width) * Math.min(2, window.devicePixelRatio || 1.5), v = p.getViewport({ scale: sc });
  cv.width = v.width; cv.height = v.height; cv.style.width = '100%'; await p.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise; const pn = $('#pn'); if (pn) pn.value = pdfPage;
}
function sheet(id) {
  const t = treeOf(cur), n = getNode(t, id); if (!n) return; const h = (cur.hl || {})[id] || {};
  const d = document.createElement('div'); d.className = 'sh'; d.innerHTML = `<div class="shi"><div class="nt">${esc(n.t)}</div><div class="cols">${['y', 'g', 'p', 'b'].map(c => `<button class="cl c${c}${h.c === c ? ' on' : ''}" data-c="${c}"></button>`).join('')}<button class="btn" data-c="">❌</button></div><textarea id="nt" rows="3" placeholder="ملاحظتك…">${esc(h.n || '')}</textarea><div class="row"><button class="btn p" data-ok="1">حفظ</button><button class="btn" data-cp="1">نسخ النص</button><button class="btn" data-x="1">إغلاق</button></div></div>`;
  document.body.appendChild(d); let col = h.c || '';
  d.onclick = async e => {
    const t0 = e.target; if (t0 === d || t0.dataset.x) { d.remove(); return; }
    if (t0.dataset.c !== undefined) { col = t0.dataset.c; d.querySelectorAll('.cl').forEach(x => x.classList.toggle('on', x.dataset.c === col)); }
    if (t0.dataset.cp) { try { await navigator.clipboard.writeText(n.t + (n.d ? '\n' + n.d : '') + (n.ev || []).map(x => '\n' + x).join('')); toast('اتنسخ'); } catch (x) { } }
    if (t0.dataset.ok) { cur.hl = cur.hl || {}; const nt = $('#nt').value.trim(); if (col || nt) cur.hl[id] = { c: col, n: nt }; else delete cur.hl[id]; await save(); d.remove(); render(); }
  };
}

/* ---------- الأحداث ---------- */
function bind() {
  const app = $('#app');
  const f = $('#fpdf'); if (f) f.onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (file) await addPdf(file); };
  const fm = $('#fmd'); if (fm) fm.onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (file) await addSummary(file); };
  const fr = $('#frs'); if (fr) fr.onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (file) await restore(file); };
  const qi = $('#q'); if (qi) { qi.oninput = () => { q = qi.value; const bd = $('#bd'); bd.innerHTML = vSum(); bind(); const n = $('#q'); n.focus(); n.setSelectionRange(q.length, q.length); }; }
  const pn = $('#pn'); if (pn) pn.onchange = () => { pdfPage = +pn.value || 1; drawPage(); };
  if (tab === 'orig' && view === 'book') drawPage();
  app.querySelectorAll('[data-b]').forEach(x => x.onclick = () => { cur = bookById(x.dataset.b); view = 'book'; tab = 'sum'; q = ''; pdfDoc = null; render(); const y = cur.sy || 0; setTimeout(() => $('#app').scrollTo(0, y), 50); });
  app.querySelectorAll('[data-tab]').forEach(x => x.onclick = () => { tab = x.dataset.tab; render(); });
  app.querySelectorAll('[data-tg]').forEach(x => x.onclick = e => { e.stopPropagation(); const id = x.dataset.tg; cur.open = cur.open || []; const i = cur.open.indexOf(id); if (i < 0) cur.open.push(id); else cur.open = cur.open.filter(z => z !== id && !z.startsWith(id + '.')); save(); const y = app.scrollTop; $('#bd').innerHTML = vSum(); bind(); app.scrollTop = y; });
  app.querySelectorAll('[data-sel]').forEach(x => x.onclick = e => { if (e.target.closest('.pg')) return; sheet(x.dataset.sel); });
  app.querySelectorAll('[data-pg]').forEach(x => x.onclick = e => { e.stopPropagation(); if (!cur.hasPdf) { toast('الكتاب الأصلي مش مرفوع'); return; } pdfPage = +x.dataset.pg || 1; tab = 'orig'; render(); });
  app.querySelectorAll('[data-jump]').forEach(x => x.onclick = () => { const id = x.dataset.jump, parts = id.split('.'); cur.open = cur.open || []; for (let i = 1; i < parts.length; i++) { const p = parts.slice(0, i).join('.'); if (!cur.open.includes(p)) cur.open.push(p); } tab = 'sum'; q = ''; render(); setTimeout(() => { const el = document.querySelector(`[data-id="${id}"]`); if (el) el.scrollIntoView({ block: 'center' }); }, 60); });
  app.querySelectorAll('[data-a]').forEach(x => x.onclick = () => act(x.dataset.a));
  app.onscroll = () => { if (view === 'book' && tab === 'sum') { clearTimeout(app._t); app._t = setTimeout(() => { cur.sy = app.scrollTop; save(); }, 600); } };
}
async function act(a) {
  if (a === 'set') { view = 'set'; render(); }
  else if (a === 'back') { if (view === 'set') { view = cur ? 'lib' : 'lib'; } else { view = 'lib'; cur = null; } books = await dbAll(); render(); }
  else if (a === 'savecfg') { CFG.key = $('#k').value.trim(); CFG.model = $('#m').value.trim() || CFG0.model; CFG.minr = Math.max(25, +$('#mr').value || 25); CFG.chunk = Math.max(1500, +$('#ck').value || 5000); CFG.pf = $('#pf').value; CFG.ps = $('#ps').value; saveCfg(); toast('اتحفظ'); }
  else if (a === 'rpf') { CFG.pf = CFG0.pf; $('#pf').value = CFG.pf; }
  else if (a === 'rps') { CFG.ps = CFG0.ps; $('#ps').value = CFG.ps; }
  else if (a === 'bk') { const all = await dbAll(); await shareFile('kutubi-backup.json', JSON.stringify({ v: 1, books: all, cfg: Object.assign({}, CFG, { key: '' }) }), 'application/json'); }
  else if (a === 'open') { cur.open = []; walk(treeOf(cur), (n, id) => { if (n.c && n.c.length) cur.open.push(id); }); await save(); $('#bd').innerHTML = vSum(); bind(); }
  else if (a === 'close') { cur.open = []; await save(); $('#bd').innerHTML = vSum(); bind(); }
  else if (a === 'fsp' || a === 'fsm') { CFG.fs = Math.max(13, Math.min(30, CFG.fs + (a === 'fsp' ? 2 : -2))); saveCfg(); document.body.style.setProperty('--fs', CFG.fs + 'px'); }
  else if (a === 'pp') { pdfPage--; drawPage(); } else if (a === 'pnx') { pdfPage++; drawPage(); }
  else if (a === 'plan') { const pages = await getTxt(cur.id); cur.chunks = planChunks(pages || []); cur.status = 'working'; await save(); render(); }
  else if (a === 'go') await runSummary();
  else if (a === 'ocrl') await runOcr('local');
  else if (a === 'ocrc') await runOcr('claude');
  else if (a === 'stop') { if (abortRun) abortRun.abort(); }
  else if (a === 'menu') bookMenu();
}
function bookMenu() {
  const d = document.createElement('div'); d.className = 'sh';
  d.innerHTML = `<div class="shi"><button class="btn" data-m="kind">${cur.kind === 'sharia' ? '💡 حوّله لكتاب فكري' : '🕌 حوّله لكتاب شرعي'}</button><button class="btn" data-m="md">📤 تصدير الملخص (Markdown)</button><button class="btn" data-m="html">🖨 تصدير الملخص (HTML للطباعة)</button><button class="btn" data-m="attach">📎 إرفاق ملخص جاهز (MD/JSON)</button><button class="btn" data-m="ren">✏️ تغيير الاسم</button><button class="btn r" data-m="del">🗑 حذف الكتاب</button><button class="btn" data-x="1">إغلاق</button></div>`;
  document.body.appendChild(d);
  d.onclick = async e => {
    const m = e.target.dataset.m; if (e.target === d || e.target.dataset.x) { d.remove(); return; } if (!m) return; d.remove();
    if (m === 'kind') { cur.kind = cur.kind === 'sharia' ? 'fikr' : 'sharia'; await save(); render(); }
    else if (m === 'md') await shareFile(cur.title + '.md', toMd(cur), 'text/markdown');
    else if (m === 'html') await shareFile(cur.title + '.html', toHtml(cur), 'text/html');
    else if (m === 'attach') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.md,.txt,.json'; i.onchange = async () => { if (i.files[0]) { const tr = await readSummary(i.files[0]); cur.chunks = [{ a: 1, b: cur.np || 1, w: cur.words || 0, tree: tr }]; cur.status = 'done'; await save(); render(); toast('اتضاف الملخص'); } }; i.click(); }
    else if (m === 'ren') { const n = prompt('الاسم الجديد', cur.title); if (n && n.trim()) { cur.title = n.trim(); await save(); render(); } }
    else if (m === 'del') { if (confirm('حذف الكتاب وملخصه وتعليقاتك؟')) { await dbDel(cur.id); books = await dbAll(); cur = null; view = 'lib'; render(); } }
  };
}
const toHtml = b => `<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${esc(b.title)}</title><style>body{font-family:Tahoma,system-ui;max-width:800px;margin:20px auto;line-height:1.9;padding:0 14px}h1{border-bottom:3px solid #4338ca}.n{margin:6px 0 6px 0;padding-right:14px;border-right:2px solid #c7d2fe}.ev{background:#f5f3ff;padding:4px 8px;border-radius:6px;font-size:.92em}.p{color:#6b7280;font-size:.8em}</style><h1>${esc(b.title)}</h1>${(function r(ns, d) { return (ns || []).map(n => `<div class="n"><${d < 2 ? 'h' + (d + 2) : 'b'}>${esc(n.t)}</${d < 2 ? 'h' + (d + 2) : 'b'}>${n.p ? `<span class="p"> [ص ${esc(n.p)}]</span>` : ''}${n.d ? `<div>${esc(n.d)}</div>` : ''}${(n.ev || []).map(e => `<div class="ev">📖 ${esc(e)}</div>`).join('')}${r(n.c, d + 1)}</div>`).join(''); })(treeOf(b), 0)}</html>`;
async function shareFile(name, text, mime) {
  name = name.replace(/[\\/:*?"<>|]/g, '_');
  try {
    if (NATIVE) { const r = await Filesystem.writeFile({ path: name, data: btoa(unescape(encodeURIComponent(text))), directory: Directory.Cache }); await Share.share({ title: name, url: r.uri }); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  } catch (e) { toast('تعذّر التصدير'); }
}

/* ---------- إضافة كتب ---------- */
async function addPdf(file) {
  const kind = await ask('نوع الكتاب؟', [['fikr', '💡 فكري'], ['sharia', '🕌 شرعي']]); if (!kind) return;
  const b = { id: uid(), title: file.name.replace(/\.pdf$/i, ''), kind, t: Date.now(), status: 'new', np: 0, words: 0, chunks: [], hl: {}, open: [], hasPdf: true };
  try {
    toast('بقرأ الكتاب…'); const buf = new Uint8Array(await file.arrayBuffer()), copy = buf.slice();
    const pages = await readPdf(buf, (n, t) => { const e = $('#app .bt'); toast(`قراءة ${n}/${t}`); });
    b.np = pages.length; b.words = pages.reduce((a, p) => a + wc(p), 0); b.scan = b.words < b.np * 20; b.need = needOf(pages);
    await putPdf(b.id, new Blob([copy], { type: 'application/pdf' })); await putTxt(b.id, pages);
    if (!b.need) b.chunks = planChunks(pages), b.status = 'working';
    await save(b); books = await dbAll(); cur = bookById(b.id); view = 'book'; tab = 'sum'; render();
    if (b.need) { const e = await ask(`فيه ${b.need} صفحة صور من غير نص. أعمل OCR دلوقتي؟`, [['local', '🔍 محلي (أوفلاين)'], ['claude', '✨ Claude (أدق)']]); if (e) { await runOcr(e); return; } if (!b.scan) { b.chunks = planChunks(pages); b.status = 'working'; await save(b); render(); } }
    else if (CFG.key) { if (confirm(`${b.np} صفحة، ${b.chunks.length} جزء. أبدأ التلخيص دلوقتي؟`)) runSummary(); } else toast('حط مفتاح Claude من الإعدادات وبعدين ابدأ التلخيص');
  } catch (e) { toast('تعذّر قراءة الملف'); }
}
async function readSummary(file) {
  const txt = await file.text();
  if (/\.json$/i.test(file.name)) { const j = JSON.parse(txt); return Array.isArray(j) ? j : (j.nodes || j.tree || []); }
  return parseMd(txt);
}
async function addSummary(file) {
  try {
    const tr = await readSummary(file); if (!tr.length) { toast('الملف مفيهوش عناوين'); return; }
    const kind = await ask('نوع الكتاب؟', [['fikr', '💡 فكري'], ['sharia', '🕌 شرعي']]) || 'fikr';
    const b = { id: uid(), title: file.name.replace(/\.(md|txt|json)$/i, ''), kind, t: Date.now(), status: 'done', np: 0, words: 0, chunks: [{ a: 1, b: 1, w: 0, tree: tr }], hl: {}, open: [], hasPdf: false };
    await save(b); books = await dbAll(); cur = bookById(b.id); view = 'book'; render();
  } catch (e) { toast('الملف مش بصيغة صحيحة'); }
}
async function restore(file) {
  try { const j = JSON.parse(await file.text()); for (const b of j.books || []) await save(b); books = await dbAll(); toast('اتسترجع ' + (j.books || []).length + ' كتاب (الـPDF الأصلي مش داخل النسخة)'); render(); } catch (e) { toast('ملف النسخة غلط'); }
}
function ask(msg, opts) {
  return new Promise(ok => { const d = document.createElement('div'); d.className = 'sh'; d.innerHTML = `<div class="shi"><b>${esc(msg)}</b><div class="row">${opts.map(o => `<button class="btn p" data-v="${o[0]}">${o[1]}</button>`).join('')}</div><button class="btn" data-x="1">إلغاء</button></div>`; document.body.appendChild(d); d.onclick = e => { if (e.target.dataset.v || e.target.dataset.x || e.target === d) { d.remove(); ok(e.target.dataset.v || null); } }; });
}

/* ---------- OCR ---------- */
async function runOcr(engine) {
  if (running) return; const b = cur; if (engine === 'claude' && !CFG.key) { toast('حط مفتاح Claude في الإعدادات'); view = 'set'; render(); return; }
  const pages = await getTxt(b.id), blob = await getPdf(b.id); if (!pages || !blob) { toast('ملف الكتاب مش موجود'); return; }
  const todo = []; pages.forEach((t, i) => { if (wc(t) < 15) todo.push(i); });
  running = { ocr: true, msg: 'تجهيز…', pct: 0 }; abortRun = new AbortController(); render();
  let w = null, done = 0, fail = 0; const sig = abortRun.signal, upd = () => { running.pct = Math.round(done / todo.length * 100); running.msg = `${done} من ${todo.length} صفحة`; const r = $('#ro'); if (r) r.textContent = '⏳ ' + running.msg; const bar = $('#rb'); if (bar) bar.style.width = running.pct + '%'; };
  try {
    pdfInit(); const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), useSystemFonts: true }).promise;
    if (engine === 'local') { const T = await loadTess(), base = new URL('ocr/', location.href).href; w = await T.createWorker('ara+eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, logger: () => { } }); }
    const step = engine === 'claude' ? 3 : 1;
    for (let i = 0; i < todo.length; i += step) {
      if (sig.aborted) break; const grp = todo.slice(i, i + step);
      try {
        if (engine === 'local') { const c = await pageCanvas(doc, grp[0] + 1, 2.4); const r = await w.recognize(c); pages[grp[0]] = (r.data.text || '').replace(/[ \t]+/g, ' ').trim(); c.width = c.height = 0; }
        else { const cs = []; for (const k of grp) cs.push(await pageCanvas(doc, k + 1, 1.7)); const out = await claudeOcr(cs, sig); grp.forEach((k, j) => pages[k] = out[j] || ''); cs.forEach(c => c.width = c.height = 0); }
      } catch (e) { if (e.name === 'AbortError') break; if (engine === 'claude' && fail++ > 2) throw e; if (engine === 'local') fail++; }
      done += grp.length; upd(); if ((i / step) % 5 === 4) await putTxt(b.id, pages);
    }
    await putTxt(b.id, pages);
  } catch (e) { toast('وقف OCR: ' + (e.message || e)); await putTxt(b.id, pages); }
  if (w) { try { await w.terminate(); } catch (e) { } }
  b.words = pages.reduce((a, p) => a + wc(p), 0); b.need = needOf(pages); b.scan = b.words < b.np * 20;
  if (!(b.chunks || []).some(c => c.tree) && !b.need) { b.chunks = planChunks(pages); b.status = 'working'; }
  await save(b); running = null; abortRun = null; render();
  toast(b.need ? `فاضل ${b.need} صفحة من غير نص` : 'خلص OCR ✅');
  if (!b.need && b.chunks.length && CFG.key && confirm(`اتقرا ${b.np} صفحة، ${b.chunks.length} جزء. أبدأ التلخيص؟`)) runSummary();
}

/* ---------- تشغيل التلخيص ---------- */
async function runSummary() {
  if (running) return; if (!CFG.key) { toast('حط مفتاح Claude في الإعدادات'); view = 'set'; render(); return; }
  const b = cur, pages = await getTxt(b.id); if (!pages) { toast('نص الكتاب مش موجود'); return; }
  if (!b.chunks.length) b.chunks = planChunks(pages);
  if (b.chunks.every(c => c.tree)) b.chunks.forEach(c => { c.tree = null; });
  running = { msg: 'بدأ…' }; abortRun = new AbortController(); render();
  let short = 0;
  try {
    for (let i = 0; i < b.chunks.length; i++) {
      if (b.chunks[i].tree) continue;
      running.msg = `جزء ${i + 1} من ${b.chunks.length} (ص ${b.chunks[i].a}–${b.chunks[i].b})`; const ri = $('#ri'); if (ri) ri.textContent = '⏳ ' + running.msg;
      try { const okLen = await summarizeChunk(b, i, pages, abortRun.signal); if (!okLen) short++; await save(b); render(); }
      catch (e) { if (e.name === 'AbortError') throw e; b.chunks[i].err = 'جزء ' + (i + 1) + ': ' + (e.message || e); await save(b); throw e; }
    }
    b.status = 'done'; await save(b); toast(short ? `خلص — ${short} جزء أقل من النسبة المطلوبة` : 'خلص التلخيص ✅');
  } catch (e) { toast(e.name === 'AbortError' ? 'اتوقف — تقدر تكمّل بعدين' : ('وقف: ' + (e.message || e))); }
  running = null; abortRun = null; render();
}

/* ---------- تشغيل ---------- */
(async () => { books = await dbAll(); render(); })();
