import * as pdfjs from 'pdfjs-dist/build/pdf.min.mjs';
import workerText from './worker.js';
import { S, CFG, wc, save, bookById, getFile, putFile, pgGet, pgPut, pagesRange, trPut, toast, fmtT, nodeWords, isDone, loadTrees, BASE_RULES, KIND_FIKR, KIND_SHARIA, PEOPLE_RULE, STYLE_RULE, BS } from './core.js';
import { extractText, extOf, paginate, guessKind } from './parse.js';
import { apiFetch, hasAI } from './cli.js';
export { pdfjs };
export const hooks = { patch() { }, render() { } };

let _pw = 0; export const pdfInit = () => { if (!_pw) { pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' })); _pw = 1; } };
export const openPdf = async blob => { pdfInit(); return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), useSystemFonts: true, disableFontFace: true }).promise; };
export async function pageCanvas(doc, n, scale) { const p = await doc.getPage(n), v = p.getViewport({ scale }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: v }).promise; return c; }
const garbled = t => { if (t.length < 30) return false; const bad = (t.match(/[\uFB50-\uFDFF\uFE70-\uFEFF\uE000-\uF8FF\uFFFD]/g) || []).length; return bad / t.length > 0.25; };
async function pageText(doc, n) { const tc = await (await doc.getPage(n)).getTextContent(); let s = ''; tc.items.forEach(it => { s += it.str; s += it.hasEOL ? '\n' : (it.str && !/\s$/.test(it.str) ? ' ' : ''); }); return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }

/* ---------- قراءة الصور (تلقائي) ---------- */
let _tess = null, _pool = null;
const loadTess = () => _tess || (_tess = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = () => ok(window.Tesseract); s.onerror = () => { _tess = null; no(new Error('ملفات قراءة الصور ناقصة')); }; document.head.appendChild(s); }));
const cleanOcr = t => (t || '').replace(/‎[A-Za-z0-9]{1,4}‏/g, '').replace(/[‎‏]/g, '').replace(/[ \t]+/g, ' ').trim();
async function getPool() {
  if (_pool) return _pool; const T = await loadTess(), base = new URL('ocr/', location.href).href, sch = T.createScheduler(), n = S.native ? 2 : Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) >> 1));
  for (let i = 0; i < n; i++) sch.addWorker(await T.createWorker('ara+eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, logger: () => { } }));
  _pool = sch; return sch;
}
export async function dropPool() { if (_pool) { try { await _pool.terminate(); } catch (e) { } _pool = null; } }
async function claudeOcr(c, signal) {
  const content = [{ type: 'text', text: 'انسخ نص هذه الصورة حرفيًا كما هو بالعربية (مع التشكيل والآيات والأحاديث كما هي)، بدون تلخيص ولا تعليق. لو الصورة فاضية اكتب سطرًا فارغًا.' }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.78).split(',')[1] } }];
  for (let a = 0; a < 3; a++) {
    let r; try { r = await apiFetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: hdr(), body: JSON.stringify({ model: CFG.model, max_tokens: 6000, messages: [{ role: 'user', content }] }) }); } catch (e) { if (e.name === 'AbortError') throw e; await sleep(4000); continue; }
    if (r.status === 429 || r.status >= 500) { await sleep(8000 * (a + 1)); continue; }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || ('خطأ ' + r.status)); return (j.content || []).map(x => x.text || '').join('').trim();
  }
  return '';
}
export async function ocrCanvas(c, signal) { if (CFG.ocr === 'claude' && CFG.key) return claudeOcr(c, signal); const p = await getPool(); const r = await p.addJob('recognize', c); return cleanOcr(r.data.text); }

/* ---------- Claude ---------- */
const sleep = ms => new Promise(z => setTimeout(z, ms));
const hdr = () => ({ 'content-type': 'application/json', 'x-api-key': CFG.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
const nodeSchema = d => { const o = { type: 'object', properties: { t: { type: 'string' }, d: { type: 'string' }, ev: { type: 'array', items: { type: 'string' } }, p: { type: 'string' } }, required: ['t'] }; if (d > 0) o.properties.c = { type: 'array', items: nodeSchema(d - 1) }; return o; };
const TOOL = { name: 'submit', description: 'سلّم الشجرة الكاملة للجزء وفهرس الأعلام', input_schema: { type: 'object', properties: { nodes: { type: 'array', items: nodeSchema(4) }, people: { type: 'array', items: { type: 'object', properties: { n: { type: 'string' }, b: { type: 'string' }, w: { type: 'string' }, r: { type: 'string' }, p: { type: 'string' } }, required: ['n'] } } }, required: ['nodes'] } };
async function callClaude(system, user, signal) {
  if (!hasAI()) throw Object.assign(new Error('حط مفتاح Claude في الإعدادات'), { fatal: 1 });
  for (let a = 0; a < 6; a++) {
    let r;
    try { r = await apiFetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: hdr(), body: JSON.stringify({ model: CFG.model, max_tokens: 16000, system, tools: [TOOL], tool_choice: { type: 'tool', name: 'submit' }, messages: [{ role: 'user', content: user }] }) }); }
    catch (e) { if (e.name === 'AbortError') throw e; if (a === 5) throw new Error('مفيش اتصال بالإنترنت'); await sleep(5000 * (a + 1)); continue; }
    if (r.status === 429 || r.status === 529 || r.status >= 500) { if (a === 5) throw new Error('الخدمة مشغولة (' + r.status + ')'); const ra = +r.headers.get('retry-after') || 0; await sleep(Math.max(ra * 1000, 10000 * (a + 1))); continue; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || ('خطأ ' + r.status)), { fatal: r.status === 401 || r.status === 403 || r.status === 400 });
    const tu = (j.content || []).find(x => x.type === 'tool_use');
    if (!tu || !tu.input || !Array.isArray(tu.input.nodes)) { if (a < 2) { await sleep(3000); continue; } throw new Error('الرد مش مكتمل' + (j.stop_reason === 'max_tokens' ? ' (اتقطع)' : '')); }
    return { nodes: tu.input.nodes, people: Array.isArray(tu.input.people) ? tu.input.people : [] };
  }
}
export function planChunks(wcs) {
  const ch = []; let cur = null;
  wcs.forEach((w, i) => { if (w < 3) return; if (!cur) cur = { a: i + 1, b: i + 1, w: 0 }; cur.b = i + 1; cur.w += w; if (cur.w >= CFG.chunk) { ch.push(cur); cur = null; } });
  if (cur) { if (ch.length && cur.w < CFG.chunk * 0.3) { const p = ch[ch.length - 1]; p.b = cur.b; p.w += cur.w; } else ch.push(cur); }
  return ch.map(c => Object.assign(c, { tree: null, ok: 0 }));
}
async function summarizeChunk(b, i, signal) {
  const c = b.chunks[i], ratio = Math.max(b.ratio ? 5 : 25, +(b.ratio || CFG.minr) || 25) / 100, need = Math.ceil(c.w * ratio), sys = (b.kind === 'sharia' ? CFG.ps : CFG.pf) + PEOPLE_RULE + STYLE_RULE + (b.ofmt ? '\n\n=== الشكل النهائي المطلوب للملخص (التزم به في التنسيق والهيكل فقط) ===\n' + b.ofmt : '');
  let prev = ''; for (let k = i - 1; k >= Math.max(0, i - 6); k--) { if (b.chunks[k].tree) { prev = b.chunks[k].tree.slice(-3).map(n => n.t).join(' | '); break; } }
  const pages = await pagesRange(b.id, c.a, c.b); let body = ''; pages.forEach((t, k) => { body += `\n[ص ${c.a + k}]\n${t}\n`; });
  const head = `الكتاب: ${b.title}\nالجزء ${i + 1} من ${b.chunks.length} (الصفحات ${c.a}–${c.b})\n${prev ? 'آخر عناوين جزء سابق (للاستمرار في نفس السياق): ' + prev + '\n' : ''}عدد كلمات النص: ${c.w}\nالحد الأدنى المطلوب للملخص: ${need} كلمة (${Math.round(ratio * 100)}% من النص) — كلما كان الملخص أوفى كان أفضل.\n\n===== نص الكتاب =====`;
  let best = await callClaude(sys, head + body, signal), bw = best.nodes.reduce((a, n) => a + nodeWords(n), 0);
  for (let k = 0; k < 2 && bw < need; k++) {
    const again = await callClaude(sys, head + body + `\n\n===== ملخصك السابق (أقصر من الحد: ${bw} كلمة من ${need}) =====\n${JSON.stringify(best.nodes)}\n\nأعد الملخص كاملًا بنفس الترتيب بعد أن تضيف ما فاتك من أفكار وتفريعات وأدلة وأمثلة حتى لا يقل عن ${need} كلمة.`, signal);
    const aw = again.nodes.reduce((a, n) => a + nodeWords(n), 0); if (aw > bw) { best = again; bw = aw; }
  }
  c.tree = best.nodes; c.people = best.people; c.sw = bw; c.ok = 1; c.err = null; c.short = bw < need;
  await trPut(b.id, i, { tree: c.tree, people: c.people }); await save(b);
}

/* ---------- تجهيز الكتاب (قراءة + صور ممسوحة) ---------- */
async function prepPages(b, sig, getPage, total, label) {
  const blocks = new Map(), dirty = new Set(), K = S.native ? 4 : 8; b.wc = b.wc || [];
  const setPage = async (i, text) => { const k = Math.floor(i / BS); let blk = blocks.get(k); if (!blk) { blk = (await pgGet(b.id, k)) || new Array(BS).fill(''); blocks.set(k, blk); } blk[i % BS] = text; dirty.add(k); b.wc[i] = wc(text); };
  const flush = async () => { for (const k of dirty) await pgPut(b.id, k, blocks.get(k)); dirty.clear(); if (blocks.size > 4) for (const k of [...blocks.keys()].slice(0, blocks.size - 2)) blocks.delete(k); };
  let i = b.rd || 0; const t0 = Date.now(), i0 = i;
  while (i < total && !sig.aborted) {
    const idx = []; for (let k = i; k < Math.min(total, i + K); k++) idx.push(k);
    await Promise.all(idx.map(async k => { try { await setPage(k, await getPage(k, sig)); } catch (e) { if (e.name === 'AbortError') throw e; await setPage(k, ''); } }));
    if (sig.aborted) break; i += idx.length; b.rd = i; await flush(); await save(b);
    const el = (Date.now() - t0) / 1000, rate = (i - i0) / Math.max(1, el); S.running.msg = `${label} ${i} من ${total}${rate > 0 && i < total ? ' • باقي ≈ ' + fmtT((total - i) / rate) : ''}`; S.running.pct = Math.round(i / total * 100); hooks.patch();
  }
  await flush(); return i >= total;
}
async function prepare(b, sig) {
  S.running.stage = 'read'; S.running.msg = 'جارٍ قراءة الكتاب…'; hooks.patch();
  if (b.fmt === 'pdf') {
    const doc = await openPdf(await getFile(b.id)); b.np = doc.numPages; b.words = b.words || 0;
    const fin = await prepPages(b, sig, async (k, sg) => { let t = await pageText(doc, k + 1); if (garbled(t)) t = ''; if (wc(t) < 15) { const c = await pageCanvas(doc, k + 1, S.native ? 2 : 2.4); try { const o = await ocrCanvas(c, sg); if (wc(o) > wc(t)) t = o; } finally { c.width = c.height = 0; } } return t; }, b.np, 'قراءة الكتاب');
    await dropPool(); if (!fin) return false; try { doc.destroy(); } catch (e) { }
  } else if (b.fmt === 'img') {
    const imgs = await getFile(b.id); b.np = imgs.length;
    const fin = await prepPages(b, sig, async (k, sg) => { const bm = await createImageBitmap(imgs[k]), sc = Math.min(1, 2200 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * sc); c.height = Math.round(bm.height * sc); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); try { return await ocrCanvas(c, sg); } finally { c.width = c.height = 0; } }, b.np, 'قراءة الصور');
    await dropPool(); if (!fin) return false;
  } else {
    if (!b.np) { const pages = paginate(await extractText(await getFile(b.id))); if (!pages.length) throw Object.assign(new Error('الملف فاضي أو مش نص'), { fatal: 1 }); b.np = pages.length; b.rd = 0; b.wc = []; for (let k = 0; k * BS < pages.length; k++) { const blk = pages.slice(k * BS, k * BS + BS); while (blk.length < BS) blk.push(''); await pgPut(b.id, k, blk); } pages.forEach((p, i) => b.wc[i] = wc(p)); b.rd = b.np; }
  }
  b.words = b.wc.reduce((a, x) => a + x, 0);
  if (!b.kindSet) { const sample = (await pagesRange(b.id, 1, Math.min(b.np, 40))).join('\n'); b.kind = guessKind(sample); b.kindSet = 1; }
  b.chunks = planChunks(b.wc); b.status = b.chunks.length ? 'working' : 'new'; b.prepDone = 1; delete b.wc; b.wc0 = 1; await save(b); return true;
}

/* ---------- التلخيص (متوازي) ---------- */
async function summarizeAll(b, sig) {
  S.running.stage = 'sum'; const todo = b.chunks.map((c, i) => i).filter(i => !isDone(b.chunks[i])), total = b.chunks.length, par = Math.max(1, Math.min(6, +CFG.par || 3)); let next = 0, fails = 0, doneRun = 0, fatal = null; const t0 = Date.now(), done0 = total - todo.length;
  const worker = async () => {
    while (!sig.aborted && !fatal) {
      const k = next++; if (k >= todo.length) return; const i = todo[k];
      try { await summarizeChunk(b, i, sig); fails = 0; doneRun++; }
      catch (e) { if (e.name === 'AbortError') return; b.chunks[i].err = 'جزء ' + (i + 1) + ': ' + (e.message || e); await save(b); if (e.fatal || ++fails >= 3) { fatal = e; S.abort && S.abort.abort(); return; } continue; }
      const d = done0 + doneRun, el = (Date.now() - t0) / 1000, rate = doneRun / Math.max(1, el);
      S.running.msg = `تلخيص جزء ${d} من ${total}${par > 1 ? ' • ' + par + ' بالتوازي' : ''}${rate > 0 ? ' • باقي ≈ ' + fmtT((total - d) / rate) : ''}`; S.running.pct = Math.round(d / total * 100); hooks.patch();
      if (d === 1 && S.view === 'book' && S.cur && S.cur.id === b.id && S.tab === 'sum') hooks.render();
    }
  };
  await Promise.all(Array.from({ length: Math.min(par, todo.length) }, worker));
  if (fatal) throw fatal; if (sig.aborted) return false;
  if (b.chunks.every(isDone)) { b.status = 'done'; await save(b); return true; } return false;
}

/* ---------- بيانات الكتاب (مؤلف/نوع/مشكلة) ---------- */
const META = { name: 'meta', description: 'بيانات الكتاب', input_schema: { type: 'object', properties: { author: { type: 'string', description: 'اسم المؤلف كما هو على الغلاف أو أول الكتاب، فارغ إن لم يظهر' }, book_title: { type: 'string' }, kind: { type: 'string', enum: ['fikr', 'sharia'], description: 'فكري أو شرعي' }, readable: { type: 'boolean', description: 'هل النص المعطى مقروء ومفهوم وسليم؟' }, issue: { type: 'string', description: 'لو غير مقروء: ما المشكلة' } }, required: ['author', 'kind', 'readable'] } };
async function callMeta(user, signal) {
  for (let a = 0; a < 3; a++) {
    let r; try { r = await apiFetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: hdr(), body: JSON.stringify({ model: CFG.model, max_tokens: 800, system: 'استخرج بيانات الكتاب من النص المعطى فقط. لا تخمّن اسم مؤلف غير ظاهر.', tools: [META], tool_choice: { type: 'tool', name: 'meta' }, messages: [{ role: 'user', content: user }] }) }); } catch (e) { if (e.name === 'AbortError') throw e; await sleep(3000); continue; }
    if (r.status === 429 || r.status >= 500) { await sleep(6000 * (a + 1)); continue; }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || ('خطأ ' + r.status));
    const tu = (j.content || []).find(x => x.type === 'tool_use'); return tu && tu.input;
  }
  return null;
}
const authorGuess = t => { const m = /(?:تأليف|المؤلف|تصنيف|لمؤلفه|للإمام|للشيخ|للدكتور|بقلم)\s*[:：]?\s*([^\n]{3,50})/.exec(t); return m ? m[1].trim() : ''; };
async function metaStep(b, sig) {
  S.running.msg = 'بتعرّف على الكتاب (المؤلف والنوع)…'; hooks.patch();
  const first = (await pagesRange(b.id, 1, Math.min(b.np, 3))).map(x => x.slice(0, 2500)).join('\n---\n'), last = (await pagesRange(b.id, b.np, b.np))[0] || '';
  if (!b.author && !b.authorSet) b.author = authorGuess(first);
  if (hasAI()) { try { const m = await callMeta(`اسم الملف: ${b.title}\n\nأول صفحات الكتاب:\n${first}\n\nآخر صفحة:\n${last.slice(0, 800)}`, sig); if (m) { if (!b.authorSet && m.author && m.author.length < 80) b.author = m.author.trim(); if (!b.kindUser && m.kind) b.kind = m.kind; if (m.readable === false) b.problem = 'النص ده مش واضح/مش مقروء كويس' + (m.issue ? ' (' + m.issue + ')' : ''); } } catch (e) { if (e.name === 'AbortError') throw e; } }
  const per = b.np ? b.words / b.np : 0;
  if (b.words < 200 || (b.np >= 5 && per < 12)) { b.problem = 'مقدرتش أطلّع نص كافي من الكتاب ده (' + b.words + ' كلمة بس)'; b.severe = 1; }
  else if (b.np >= 5 && per < 40 && !b.problem) b.problem = 'النص المستخرج قليل (متوسط ' + Math.round(per) + ' كلمة للصفحة) — ممكن الكتاب فيه رسومات أو صور';
  b.metaDone = 1; await save(b);
}

/* ---------- لو الكتاب فيه مشكلة: من الإنترنت ---------- */
async function webStep(b, sig) {
  if (!hasAI()) throw Object.assign(new Error('حط مفتاح Claude في الإعدادات'), { fatal: 1 });
  S.running.msg = 'الكتاب ده فيه مشكلة معايا — بدوّر عليه في الإنترنت…'; S.running.pct = 20; hooks.patch();
  const q = `ابحث على الإنترنت عن كتاب «${b.title}»${b.author ? ' للمؤلف ' + b.author : ''} (فهرسه، أبوابه وفصوله بترتيبها، ملخصاته، ونصه إن وُجد من مصدر موثوق). اكتب نتائج مفصّلة ومنظمة بترتيب أبواب الكتاب: لكل باب/فصل أهم أفكاره وأدلته، مع ذكر المصدر (الرابط) لكل معلومة. لا تخترع؛ وإن لم تجد معلومات كافية فاذكر ذلك صراحة.`;
  let messages = [{ role: 'user', content: q }], text = '';
  for (let k = 0; k < 6; k++) {
    const r = await apiFetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: sig, headers: hdr(), body: JSON.stringify({ model: CFG.model, max_tokens: 8000, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 10 }], messages }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(/web search/i.test((j.error && j.error.message) || '') ? 'البحث على الإنترنت مش مفعّل في حساب Claude بتاعك (Console)' : ((j.error && j.error.message) || 'خطأ ' + r.status)), { fatal: 1 });
    text += (j.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n') + '\n';
    if (j.stop_reason === 'pause_turn') { messages = [messages[0], { role: 'assistant', content: j.content }]; continue; } break;
  }
  if (wc(text) < 150) throw new Error('ملقيتش معلومات كافية عن الكتاب في الإنترنت');
  S.running.msg = 'بنظّم اللي لقيته في شجرة…'; S.running.pct = 70; hooks.patch();
  const sys = (b.kind === 'sharia' ? CFG.ps : CFG.pf) + PEOPLE_RULE + STYLE_RULE + '\nملاحظة: النص المعطى نتائج بحث من الإنترنت عن الكتاب وليس نص الكتاب نفسه. نظّمها بترتيب أبواب الكتاب، واحتفظ بالمصدر (الرابط) في ev لكل معلومة، وابدأ بعقدة أولى عنوانها «⚠ ملخص من الإنترنت — مش من نص الكتاب». لا تضف شيئًا غير موجود في النتائج.';
  const out = await callClaude(sys, `الكتاب: ${b.title}${b.author ? ' — ' + b.author : ''}\n\n===== نتائج البحث =====\n${text}`, sig), w = out.nodes.reduce((a, n) => a + nodeWords(n), 0);
  b.chunks = [{ a: 1, b: b.np || 1, w: b.words || 0, tree: out.nodes, people: out.people, sw: w, ok: 1, web: 1 }]; await trPut(b.id, 0, { tree: out.nodes, people: out.people }); b.webDone = 1; b.status = 'done'; await save(b); return true;
}

/* ---------- البحث عن كتاب (اسم أو رابط) ---------- */
export async function findBook(q, sig) {
  if (!hasAI()) throw new Error('حط مفتاح Claude الأول من ⚙');
  const ask = `ابحث على الإنترنت عن هذا الكتاب (قد يكون اسم كتاب أو رابط): ${q}\n\nحدّد: العنوان الصحيح والمؤلف، وهل الكتاب متاح مجانًا بشكل قانوني (مثل: مؤلفه أتاحه مجانًا، أو ملك عام، أو نسخة رسمية مجانية من الناشر أو المؤلف أو مكتبة رقمية معروفة) أم هو بمقابل فقط أم غير معروف، مع روابط فعلية وجدتها في بحثك (لا تخترع رابطًا). لا تُدرج روابط لنسخ مقرصنة.\nاختم ردك بكتلة JSON واحدة فقط بهذا الشكل بدون أي نص بعدها:\n{"title":"","author":"","free":"yes|no|unknown","summary":"سطرين عن الكتاب","links":[{"url":"","label":"","note":"مجاني/مدفوع/معاينة"}]}`;
  let messages = [{ role: 'user', content: ask }], text = '';
  for (let k = 0; k < 5; k++) {
    const r = await apiFetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: sig, headers: hdr(), body: JSON.stringify({ model: CFG.model, max_tokens: 3000, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 6 }], messages }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(/web search/i.test((j.error && j.error.message) || '') ? 'البحث على الإنترنت مش مفعّل في حساب Claude بتاعك (Console)' : ((j.error && j.error.message) || 'خطأ ' + r.status));
    text = (j.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n');
    if (j.stop_reason === 'pause_turn') { messages = [messages[0], { role: 'assistant', content: j.content }]; continue; } break;
  }
  const m = text.match(/\{[\s\S]*\}\s*$/) || text.match(/\{[\s\S]*\}/); if (!m) throw new Error('ملقيتش نتيجة واضحة');
  try { const o = JSON.parse(m[0]); o.links = (o.links || []).filter(l => /^https?:\/\//.test(l.url || '')); return o; } catch (e) { throw new Error('النتيجة جت بصيغة مش مفهومة — جرّب تاني'); }
}

/* ---------- الطابور ---------- */
let Q = [], busy = false, wl = null;
const wake = async () => { try { if ('wakeLock' in navigator && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) { } };
const unwake = () => { try { wl && wl.release(); } catch (e) { } wl = null; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.running) wake(); });
export function enqueue(id) { if (!Q.includes(id) && !(S.running && S.running.id === id)) Q.push(id); kick(); }
async function kick() {
  if (busy) return; busy = true;
  try { while (Q.length) { const b = bookById(Q.shift()); if (!b) continue; await pipeline(b); } } finally { busy = false; unwake(); }
}
async function pipeline(b) {
  S.running = { id: b.id, msg: 'بدأ…', pct: 0 }; S.abort = new AbortController(); const sig = S.abort.signal; wake(); hooks.render();
  try {
    if (!b.prepDone) { const ok = await prepare(b, sig); if (!ok) { S.running = null; hooks.render(); return; } hooks.render(); }
    if (!b.metaDone) await metaStep(b, sig);
    if (b.problem && b.severe && !b.webDone && b.web == null) { b.web = 1; await save(b); toast('⚠ الكتاب ده فيه مشكلة معايا (' + b.problem + ') — هشتغل عليه من الإنترنت'); }
    if (b.web && !b.webDone) { try { if (await webStep(b, sig)) toast('خلص «' + b.title.slice(0, 30) + '» من الإنترنت ✅'); } catch (e) { if (e.name === 'AbortError') throw e; b.err = e.message; await save(b); toast('الإنترنت: ' + e.message); } }
    else if (b.webDone) { }
    else if (!b.chunks.length) { toast('مفيش نص في الكتاب'); }
    else if (!hasAI()) { toast('حط مفتاح Claude مرة واحدة من ⚙ وهيكمّل لوحده'); }
    else { const ok = await summarizeAll(b, sig); if (ok) toast('خلص تلخيص «' + b.title.slice(0, 30) + '» ✅'); }
  } catch (e) { if (e.name !== 'AbortError') { toast('وقف: ' + (e.message || e)); if (!b.prepDone) { b.err = e.message; await save(b); } } }
  await dropPool(); S.running = null; S.abort = null; hooks.render();
}
export const stopRun = () => { if (S.abort) S.abort.abort(); };
export async function resumeAll() { for (const b of S.books) if (b.status === 'prep' || (b.status === 'working' && hasAI())) enqueue(b.id); }
