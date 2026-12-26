import DHK from './dhikr100.json';
import { hasAI } from './cli.js';
import { isOwner } from '../../common/owner.js';
const OWN = isOwner('kutubi');
import { appFolder } from '../../common/appfolder.js';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { S, CFG, CFG0, saveCfg, $, esc, uid, NATIVE, toast, wc, tx, dbAll, dbDel, save, putFile, trPut, trGet, pgPut, inkGet, inkPut, bookById, isDone, nodeWords, treeOf, sumWords, walk, getNode, loadTrees, peopleIndex, parseMd, toMd, toHtml, fmtT, BS, authorsOf } from './core.js';
import { ndHtml, nodeSheet, toggleOpen, toggleCg } from './tree.js';
import { isImg, extOf, extractText } from './parse.js';
import { hooks, enqueue, stopRun, resumeAll, findBook, openPdf } from './engine.js';
async function pdfToText(f) { const doc = await openPdf(f); let s = ''; for (let n = 1; n <= Math.min(doc.numPages, 60) && s.length < 6000; n++) { const tc = await (await doc.getPage(n)).getTextContent(); s += tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n'; } try { doc.destroy(); } catch (e) { } return s; }
import { openReader, openPair, renderCollect, inkOf } from './reader.js';

const newBook = (title, fmt) => ({ id: uid(), title, kind: 'fikr', t: Date.now(), status: 'prep', fmt, np: 0, words: 0, chunks: [], hl: {}, open: [], cg: [], v2: 1, rd: 0, wc: [] });
const OF = { tree: ['🌳 شجري (الافتراضي)', ''], bul: ['• نقاط مركّزة', 'نقاط مركّزة: كل فكرة في نقطة قصيرة واحدة، بدون فقرات طويلة، وعنوان واضح لكل فصل.'], pro: ['📝 فقرات متصلة', 'فقرات متصلة: اكتب الملخص كنص متصل بفقرات قصيرة مترابطة تحت عناوين الفصول، بدون تفريع كثير.'], tab: ['📊 جداول ونقاط', 'جداول ونقاط: لخّص التعريفات والمقارنات في جداول، والباقي في نقاط قصيرة.'], smp: ['📄 زي النموذج اللي برفعه', ''] };
S.cs = S.cs || { file: null, ratio: 25, of: 'tree', smp: null };
const csPanel = () => { const c = S.cs; return `<div class="card cz"><b>🎯 تلخيص مخصص</b><div class="sm">٣ خانات: الكتاب، نسبة التلخيص، والشكل النهائي</div><label>① الكتاب</label><label class="btn" for="cbk">${c.file ? '📘 ' + esc(c.file.name) : '📂 اختار الكتاب اللي هتلخّصه'}</label><input id="cbk" type="file" hidden><label>② نسبة التلخيص (٪ من صفحات الكتاب)</label><input id="crt" type="number" min="5" max="80" value="${c.ratio}"><label>③ الشكل النهائي</label><select id="cof">${Object.entries(OF).map(([k, v]) => `<option value="${k}"${c.of === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select><label class="btn" for="csm">${c.smp ? '📄 النموذج: ' + esc(c.smp.name) : '📄 ارفع ملف نموذج للشكل (اختياري)'}</label><input id="csm" type="file" hidden><button class="btn p" data-a="cgo" style="width:100%;margin-top:10px">▶ ابدأ التلخيص</button></div>`; };
const ratioOf = b => Math.round(sumWords(b) / (b.words || 1) * 100);
const pagesEq = b => b.np ? Math.round(sumWords(b) / ((b.words || 1) / b.np)) : 0;
const doneN = b => b.chunks.filter(isDone).length;

/* ---------- الواجهة ---------- */
let dk = Math.floor(Math.random() * DHK.length);
const banner = () => `<div class="dkb"><img src="${OWN ? 'hero.jpg' : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 3'%3E%3Cdefs%3E%3ClinearGradient id='g'%3E%3Cstop stop-color='%23123c3a'/%3E%3Cstop offset='1' stop-color='%23071c24'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='8' height='3' fill='url(%23g)'/%3E%3C/svg%3E"}" alt=""><div class="dx"><div class="dd">${new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}</div><div class="dz" id="dz">${esc(DHK[dk].t)}</div><div class="ds" id="ds">${esc(DHK[dk].s)}</div><div class="dka"><button data-dkp="1">›</button><button data-dkn="1">‹</button><button data-dkc="1">📋 نسخ</button></div></div></div>`;
const dkH = [dk]; let dkp = 0, dkTm = 0;
const dkGo = d => { if (d < 0) { if (dkp > 0) { dkp--; dk = dkH[dkp]; } } else if (dkp < dkH.length - 1) { dkp++; dk = dkH[dkp]; } else { dk = (dk + 1) % DHK.length; dkH.push(dk); dkp = dkH.length - 1; if (dkH.length > 300) { dkH.shift(); dkp--; } } };
function dkShow(d) { const z = $('#dz'); if (!z) return; dkGo(d); z.style.opacity = 0; setTimeout(() => { z.textContent = DHK[dk].t; z.style.fontSize = DHK[dk].t.length > 120 ? '15px' : ''; $('#ds').textContent = DHK[dk].s; z.style.opacity = 1; }, 250); }
const dkRestart = () => { clearInterval(dkTm); dkTm = setInterval(() => { if ($('#dz')) dkShow(1); }, 6000); }; dkRestart();
async function dkCopy(btn) { const txt = String(DHK[dk].t).replace(/^\(\(\s*/, '').replace(/\s*\)\)\.?$/, '').trim(); try { await navigator.clipboard.writeText(txt); } catch (e) { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (x) { } a.remove(); } const o = btn.textContent; btn.textContent = '✓'; setTimeout(() => btn.textContent = o, 1200); }
hooks.patch = () => { const r = $('#ro'); if (r && S.running) { r.textContent = '⏳ ' + S.running.msg; const bar = $('#rb'); if (bar) bar.style.width = (S.running.pct || 0) + '%'; } const l = $('#rl' + (S.running && S.running.id)); if (l && S.running) l.textContent = '⏳ ' + S.running.msg; };
hooks.render = () => { if (!$('#rd')) render(); };
S.rerender = () => render(); S.share = (n, t, m) => shareFile(n, t, m);

function render() {
  const app = $('#app'); document.body.style.setProperty('--fs', CFG.fs + 'px');
  app.innerHTML = S.view === 'lib' ? vLib() : S.view === 'set' ? vSet() : vBook();
  if (S.view === 'book' && S.tab === 'col') renderCollect($('#bd'), S.cur);
}
function status(b) {
  const r = S.running && S.running.id === b.id;
  if (r) return `<span id="rl${b.id}">⏳ ${esc(S.running.msg)}</span>`;
  if (!b.prepDone) return b.err ? '⚠ ' + esc(b.err) : '⏸ لسه بيتجهّز — اضغط وكمّل';
  if (!b.chunks.length) return b.np ? b.np + ' صفحة' : 'ملخص مستورد';
  if (b.status === 'done' && b.webDone) return '✅ جاهز — ملخص من الإنترنت';
  if (b.status === 'done') return `✅ ${b.np ? b.np + ' صفحة • ' : ''}ملخص ${ratioOf(b)}% (≈${pagesEq(b)} صفحة)`;
  return `⏸ ${doneN(b)} من ${b.chunks.length} جزء`;
}
const bcard = b => `<div class="bk" data-b="${b.id}"><div class="bt">${b.kind === 'sharia' ? '🕌' : '💡'} ${esc(b.title)}</div><div class="sm">${b.author ? '✍️ ' + esc(b.author) + ' • ' : ''}${status(b)}</div>${b.problem && !b.webDone ? '<div class="sm" style="color:#fca5a5">⚠ ' + esc(b.problem) + '</div>' : ''}${b.webDone ? '<div class="sm" style="color:#fcd34d">🌐 ملخص من الإنترنت</div>' : ''}</div>`;
function vLib() {
  const lt = S.lt || 'all', bs = [...S.books].sort((a, b) => b.t - a.t); let list;
  if (!bs.length) list = '<div class="empty">ارفع أي كتاب: PDF أو Word أو epub أو نص أو صور — وسيبه، الباقي أوتوماتيك: قراءة ← تلخيص شجري ← فهرس أعلام.</div>';
  else if (lt === 'all') list = bs.map(bcard).join('');
  else {
    const au = authorsOf(bs);
    if (S.au) { const a = au.find(x => x.key === S.au); list = a ? `<div class="row"><button class="btn" data-au="">‹ كل المؤلفين</button><b>✍️ ${esc(a.name)}</b><span class="sm">${a.books.length} كتاب</span></div>` + a.books.map(bcard).join('') : ''; }
    else list = au.map(a => `<div class="at" data-au="${esc(a.key)}"><div class="bt">✍️ ${esc(a.name)} <span class="pg">${a.books.length} كتاب</span></div><div class="sm">${a.books.slice(0, 4).map(b => esc(b.title.slice(0, 28))).join(' • ')}${a.books.length > 4 ? ' …' : ''}</div>${a.key === '_' ? '<div class="sm">افتح الكتاب ← ⋮ ← «المؤلف» وحدّد الاسم، أو سيبه وهو هيتعرّف عليه لوحده.</div>' : ''}</div>`).join('');
  }
  return `<header><div><b>كتبي</b><small>ارفع الكتاب وسيبه — ملخص شجري + قارئ + تظليل</small></div><button class="ib" data-a="set">⚙</button></header>${banner()}${csPanel()}
<div class="row"><label class="btn p" for="fb">📚 رفع كتب (أي صيغة)</label><button class="btn" data-a="reader">📖 القارئ</button><label class="btn" for="fmd">📥 ملخص جاهز</label><button class="btn" data-a="find">🔎 دوّر على كتاب</button></div>
<input id="fb" type="file" multiple hidden><input id="fmd" type="file" accept=".md,.txt,.json" hidden>
<div class="tabs"><button data-lt="all" class="${lt === 'all' ? 'on' : ''}">📚 كل الكتب</button><button data-lt="auth" class="${lt === 'auth' ? 'on' : ''}">✍️ ركن المؤلف</button></div>${list}
<div class="sm" style="text-align:center;margin:18px">إصدار ${esc(typeof __BUILD__ === 'string' ? __BUILD__ : '')}</div>`;
}
function vSet() {
  return `<header><button class="ib" data-a="back">‹</button><b>الإعدادات</b><span></span></header>
${window.kutubiCLI ? `<div class="card"><label><input type="checkbox" id="cli" ${CFG.cli ? 'checked' : ''}> استخدم Claude Code المثبّت على اللابتوب (من غير مفتاح — بيشتغل بحسابك على Claude)</label><div class="row"><button class="btn p" data-a="cliLogin">🔗 ربط حسابي</button><button class="btn" data-a="cliTest">🧪 اختبار</button></div><div class="sm">«ربط حسابي»: لو Claude Code مش متسطب بيتسطّب لوحده، وبعدها بيفتح المتصفح تسجّل بإيميلك مرة واحدة. بعد كده فعّل الخانة واضغط 💾 حفظ. مش بيقرا الصور (الـOCR يفضل محلي).</div></div>` : ''}
<div class="card"><label>مفتاح Claude API (للتلخيص)</label><input id="k" type="password" value="${esc(CFG.key)}" placeholder="sk-ant-..."><div class="sm">بيتحفظ على جهازك بس. بتحطه مرة واحدة والباقي أوتوماتيك.</div>
<label>الموديل</label><input id="m" type="text" value="${esc(CFG.model)}">
<label>أقل نسبة للملخص من الكتاب (٪) — الحد الأدنى 25</label><input id="mr" type="number" min="25" max="80" value="${CFG.minr}">
<label>حجم الجزء الواحد (كلمات)</label><input id="ck" type="number" min="1500" max="9000" step="500" value="${CFG.chunk}">
<label>عدد الأجزاء اللي بتتلخّص مع بعض (للكتب الكبيرة: 3–5)</label><input id="par" type="number" min="1" max="6" value="${CFG.par}">
<label>قراءة الصفحات الممسوحة</label><select id="ocr"><option value="local"${CFG.ocr === 'local' ? ' selected' : ''}>على الجهاز (مجاني، أوفلاين)</option><option value="claude"${CFG.ocr === 'claude' ? ' selected' : ''}>بـClaude (أدق، بمفتاحك)</option></select></div>
<div class="card"><b>أسماء ألوان التظليل</b><div class="row">${['y', 'g', 'p', 'b'].map(c => `<input id="cl${c}" value="${esc(CFG.cl[c])}" style="min-width:70px">`).join('')}</div></div>
<div class="card"><b>طريقة تلخيص الكتب الفكرية</b><textarea id="pf" rows="8">${esc(CFG.pf)}</textarea><button class="btn" data-a="rpf">↩️ الأصلية</button></div>
<div class="card"><b>طريقة تلخيص الكتب الشرعية</b><textarea id="ps" rows="8">${esc(CFG.ps)}</textarea><button class="btn" data-a="rps">↩️ الأصلية</button></div>
<div class="row"><button class="btn p" data-a="savecfg">💾 حفظ</button><button class="btn" data-a="bk">📦 نسخة احتياطية</button><label class="btn" for="frs">♻️ استرجاع</label></div><input id="frs" type="file" accept=".json" hidden>`;
}
function probCard(b) { return b.problem && !b.webDone ? `<div class="card" style="border-color:#f59e0b"><div>⚠ <b>الكتاب ده فيه مشكلة معايا</b></div><div class="sm">${esc(b.problem)}</div><div class="row"><button class="btn p" data-a="web">🌐 اشتغل عليه من الإنترنت</button></div><div class="sm">هدوّر على الكتاب وموضوعه وأبوابه من الشبكة وألخّصه منها (بيحتاج بحث الإنترنت مفعّل في حساب Claude)، والملخص هيتعلّم إنه «من الإنترنت».</div></div>` : ''; }
function progCard(b) {
  const r = S.running && S.running.id === b.id ? S.running : null, total = b.chunks.length, d = doneN(b);
  if (r) return `<div class="card"><div class="sm">${b.np ? b.np + ' صفحة' : ''}${total ? ' • ' + total + ' جزء' : ''}</div><div class="pb"><i id="rb" style="width:${r.pct || 0}%"></i></div><div id="ro" class="sm">⏳ ${esc(r.msg)}</div><div class="row"><button class="btn r" data-a="stop">⏹ إيقاف مؤقت</button></div><div class="sm">تقدر تقفل الشاشة؛ لو البرنامج اتقفل كمّل من هنا.</div></div>`;
  const err = b.chunks.find(c => c.err), short = b.chunks.filter(c => c.short).length;
  if (!b.prepDone) return `<div class="card"><div class="sm">${b.err ? '⚠ ' + esc(b.err) : 'الكتاب لسه بيتقرا.'}</div><div class="row"><button class="btn p" data-a="go">▶️ كمّل</button></div></div>`;
  if (!total) return '';
  if (d < total) return `<div class="card"><div class="sm">${d} من ${total} جزء • ملخص ${ratioOf(b)}%</div><div class="pb"><i style="width:${Math.round(d / total * 100)}%"></i></div>${CFG.key ? '<div class="row"><button class="btn p" data-a="go">▶️ كمّل التلخيص</button></div>' : '<div class="sm">⚠ حط مفتاح Claude مرة واحدة من ⚙ وهيكمّل لوحده.</div>'}${err ? `<div class="sm" style="color:#fca5a5">${esc(err.err)}</div>` : ''}</div>`;
  if (b.webDone) return '<div class="card"><div class="sm">🌐 الملخص ده اتجمّع من الإنترنت لأن الكتاب نفسه فيه مشكلة — راجع المصادر في كل نقطة.</div></div>';
  return `<div class="card"><div class="sm">${total} جزء • ملخص ${ratioOf(b)}% من الكتاب (≈ ${pagesEq(b)} من ${b.np || '؟'} صفحة)${ratioOf(b) < (b.ratio || 25) && b.np ? ' ⚠ أقل من 25%' : ''}${short ? ' • ' + short + ' جزء أقل من النسبة' : ''}</div></div>`;
}
function vBook() {
  const b = S.cur, tabs = [['sum', '🌳 الملخص'], ['ppl', '👥 الأعلام'], ['col', '⭐ تظليلاتي'], ['bm', '🔖 علاماتي']];
  return `<header class="bh"><button class="ib" data-a="back">‹</button><div class="bt2">${b.kind === 'sharia' ? '🕌' : '💡'} ${esc(b.title)}</div><button class="ib" data-a="menu">⋮</button></header>${b.author ? `<div class="sm" style="padding:0 12px">✍️ ${esc(b.author)}</div>` : ''}${probCard(b)}${progCard(b)}
<div class="tabs">${tabs.map(t => `<button data-tab="${t[0]}" class="${S.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}${b.np ? '<button data-a="read">📖 قراءة</button>' : ''}${b.np && b.chunks.length ? '<button data-a="pair">📖+🌳 الأصل والملخص</button>' : ''}</div><div id="bd">${S.tab === 'sum' ? vSum() : S.tab === 'ppl' ? vPpl() : S.tab === 'bm' ? vBm() : ''}</div>`;
}
const nd = (n, lv, id) => ndHtml(S.cur, n, lv, id);
function vSum() {
  const b = S.cur, t = treeOf(b);
  if (!t.length) return '<div class="empty">' + (S.running && S.running.id === b.id ? 'الملخص هيظهر هنا أول ما يخلص أول جزء…' : 'لسه مفيش ملخص.') + '</div>';
  const bar = `<div class="row"><input id="q" type="search" placeholder="🔎 ابحث في الملخص" value="${esc(S.q)}"><button class="btn" data-a="open">فتح الكل</button><button class="btn" data-a="close">طي الكل</button><button class="btn" data-a="fsm">A-</button><button class="btn" data-a="fsp">A+</button></div>`;
  if (S.q.trim()) { const k = S.q.trim(), res = []; walk(t, (n, id) => { if ((n.t + ' ' + (n.d || '') + ' ' + (n.ev || []).join(' ')).includes(k)) res.push([n, id]); }); return bar + `<div class="sm">${res.length} نتيجة</div>` + res.slice(0, 80).map(([n, id]) => nd(Object.assign({}, n, { c: [] }), 0, id)).join(''); }
  if (b.chunks.length > 8) { let off = 0, h = ''; b.chunks.forEach((c, ci) => { const n = (c.tree || []).length; if (!n) return; const op = (b.cg || []).includes(ci); h += `<div class="cg"><button class="tg" data-cg="${ci}">${op ? '▾' : '▸'}</button> الجزء ${ci + 1} • ص ${c.a}–${c.b} • ${n} نقطة</div>`; if (op) h += c.tree.map((x, i) => nd(x, 0, String(off + i))).join(''); off += n; }); return bar + h; }
  return bar + '<div class="tree">' + t.map((n, i) => nd(n, 0, String(i))).join('') + '</div>';
}
function vBm() {
  const b = S.cur, l = (b.bm || []).slice().sort((x, y) => x.p - y.p);
  if (!l.length) return '<div class="empty">لسه مفيش علامات. افتح الكتاب (📖 قراءة) واضغط 🔖 على أي صفحة تحب ترجعلها — بتتحفظ هنا مع ملاحظتك.</div>';
  return l.map(m => `<div class="nd l0"><div class="nt"><a class="pg" data-pg="${m.p}">ص <bdi>${m.p}</bdi></a> 🔖 ${esc(m.n || 'علامة')}</div><div class="row"><button class="btn" data-bmn="${m.p}">✏️ ملاحظة</button><button class="btn" data-bmd="${m.p}">🗑</button></div></div>`).join('');
}
let pq = '';
function vPpl() {
  const b = S.cur, pp = peopleIndex(b); if (!pp.length) return '<div class="empty">فهرس الأعلام بيتبني مع التلخيص: كل شخصية ورد اسمها + نبذة + أشهر كتبها + أشهر ما يتعلق بها في الكتاب.</div>';
  const l = pq ? pp.filter(p => (p.n + p.b + p.w + p.r.join(' ')).includes(pq)) : pp;
  return `<div class="row"><input id="pq" type="search" placeholder="🔎 ابحث في الأعلام" value="${esc(pq)}"><button class="btn" data-a="pcp">📋 نسخ</button></div><div class="sm">${l.length} علم • النبذة والكتب من معرفة Claude العامة وليست من نص الكتاب</div>` + l.slice(0, 400).map(p => `<div class="nd l0"><div class="nt">👤 ${esc(p.n)} ${p.p.length ? `<span class="pg">ص <bdi>${esc(p.p.slice(0, 3).join('، '))}</bdi></span>` : ''}</div>${p.b ? `<div class="ndd">${esc(p.b)}</div>` : ''}${p.w ? `<div class="ev">📚 أشهر كتبه: ${esc(p.w)}</div>` : ''}${p.r.length ? `<div class="ev">🔖 في الموضوع: ${esc(p.r.slice(0, 3).join('؛ '))}</div>` : ''}</div>`).join('') + (l.length > 400 ? '<div class="sm">اعرض أقل بالبحث… (فيه ' + l.length + ')</div>' : '');
}
function sheet(id) { nodeSheet(S.cur, id, () => { const y = $('#app').scrollTop; $('#bd').innerHTML = vSum(); $('#app').scrollTop = y; }); }

/* ---------- الأحداث ---------- */
const app = $('#app');
app.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'cbk') { S.cs.file = t.files[0] || null; t.value = ''; render(); }
  else if (t.id === 'csm') { const f = t.files[0]; t.value = ''; if (f) { try { const tx = extOf(f.name) === 'pdf' ? await pdfToText(f) : (await extractText(f)); if (extOf(f.name) === 'pdf' && String(tx).replace(/\s/g, '').length < 40) { toast('الـPDF ده صور من غير نص — مش هقدر أقرا منه النموذج'); return; } S.cs.smp = { name: f.name, text: String(typeof tx === 'string' ? tx : (tx && tx.text) || '').slice(0, 6000) }; S.cs.of = 'smp'; render(); } catch (er) { toast('مقدرتش أقرا النموذج'); } } }
  else if (t.id === 'crt') S.cs.ratio = Math.max(5, Math.min(80, +t.value || 25));
  else if (t.id === 'cof') { S.cs.of = t.value; if (t.value === 'smp' && !S.cs.smp) toast('ارفع ملف النموذج من الزرار اللي تحته'); }
  else if (t.id === 'fb') { const f = [...t.files]; t.value = ''; if (f.length) await ingest(f); }
  else if (t.id === 'fmd') { const f = t.files[0]; t.value = ''; if (f) await addSummary(f); }
  else if (t.id === 'frs') { const f = t.files[0]; t.value = ''; if (f) await restore(f); }
});
app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { S.q = t.value; $('#bd').innerHTML = vSum(); const n = $('#q'); n.focus(); n.setSelectionRange(S.q.length, S.q.length); }
  else if (t.id === 'pq') { pq = t.value; $('#bd').innerHTML = vPpl(); const n = $('#pq'); n.focus(); n.setSelectionRange(pq.length, pq.length); }
});
app.addEventListener('click', async e => {
  const g = s => e.target.closest(s);
  let x;
  if ((x = g('[data-bmn]'))) { const m = (S.cur.bm || []).find(z => z.p == x.dataset.bmn); if (m) { const n = prompt('ملاحظتك على الصفحة ' + m.p, m.n || ''); if (n !== null) { m.n = n.trim(); await save(S.cur); $('#bd').innerHTML = vBm(); } } return; }
  if ((x = g('[data-bmd]'))) { S.cur.bm = (S.cur.bm || []).filter(z => z.p != x.dataset.bmd); await save(S.cur); $('#bd').innerHTML = vBm(); return; }
  if ((x = g('[data-dkp]'))) { dkShow(-1); dkRestart(); return; }
  if ((x = g('[data-dkn]'))) { dkShow(1); dkRestart(); return; }
  if ((x = g('[data-dkc]'))) { dkCopy(x); return; }
  if ((x = g('[data-lt]'))) { S.lt = x.dataset.lt; S.au = ''; render(); return; }
  if ((x = g('[data-au]'))) { S.au = x.dataset.au; render(); return; }
  if ((x = g('[data-tg]'))) { e.stopPropagation(); const id = x.dataset.tg, b = S.cur; b.open = b.open || []; const i = b.open.indexOf(id); if (i < 0) b.open.push(id); else b.open = b.open.filter(z => z !== id && !z.startsWith(id + '.')); save(b); const y = app.scrollTop; $('#bd').innerHTML = vSum(); app.scrollTop = y; return; }
  if ((x = g('[data-cg]'))) { const ci = +x.dataset.cg, b = S.cur; b.cg = b.cg || []; const i = b.cg.indexOf(ci); if (i < 0) b.cg.push(ci); else b.cg.splice(i, 1); save(b); const y = app.scrollTop; $('#bd').innerHTML = vSum(); app.scrollTop = y; return; }
  if ((x = g('[data-pg]'))) { e.stopPropagation(); openReader(S.cur.id, +x.dataset.pg || 1); return; }
  if ((x = g('[data-sel]'))) { sheet(x.dataset.sel); return; }
  if ((x = g('[data-tab]'))) { S.tab = x.dataset.tab; render(); return; }
  if ((x = g('[data-b]'))) { const b = bookById(x.dataset.b); S.cur = b; await loadTrees(b); S.view = 'book'; S.tab = 'sum'; S.q = ''; render(); setTimeout(() => app.scrollTo(0, b.sy || 0), 50); return; }
  if ((x = g('[data-a]'))) await act(x.dataset.a);
});
app.addEventListener('scroll', () => { if (S.view === 'book' && S.tab === 'sum' && S.cur) { clearTimeout(app._t); app._t = setTimeout(() => { S.cur.sy = app.scrollTop; save(S.cur); }, 800); } });

async function act(a) {
  const b = S.cur;
  if (a === 'set') { S.view = 'set'; render(); }
  else if (a === 'back') { S.view = 'lib'; S.cur = null; render(); }
  else if (a === 'cgo') { const c = S.cs; if (!c.file) { toast('اختار الكتاب الأول'); return; } if (!hasAI()) { toast('حط مفتاح Claude في ⚙ الأول'); return; } const instr = c.of === 'smp' ? (c.smp ? 'الشكل المطلوب مطابق لهذا النموذج في الهيكل والترتيب وأسلوب الكتابة والتنسيق فقط، ولا تنقل محتواه:\n' + c.smp.text : '') : OF[c.of][1]; const f = c.file; c.file = null; await ingest([f], { ratio: c.ratio, ofmt: instr }); }
  else if (a === 'reader') { const bb = S.books.find(x => x.np); if (!bb) { toast('ارفع كتاب الأول'); return; } openReader(bb.id); }
  else if (a === 'read') openReader(b.id, b.lp || 1);
  else if (a === 'find') finder();
  else if (a === 'pair') openPair(b.id, b.lp || 1);
  else if (a === 'web') { b.web = 1; b.webDone = 0; b.err = null; await save(b); enqueue(b.id); render(); }
  else if (a === 'savecfg') { CFG.cli = !!($('#cli') && $('#cli').checked); CFG.key = $('#k').value.trim(); CFG.model = $('#m').value.trim() || CFG0.model; CFG.minr = Math.max(25, +$('#mr').value || 25); CFG.chunk = Math.max(1500, +$('#ck').value || 5000); CFG.par = Math.max(1, Math.min(6, +$('#par').value || 3)); CFG.ocr = $('#ocr').value; ['y', 'g', 'p', 'b'].forEach(c => CFG.cl[c] = $('#cl' + c).value.trim() || CFG0.cl[c]); CFG.pf = $('#pf').value; CFG.ps = $('#ps').value; saveCfg(); toast('اتحفظ'); resumeAll(); }
  else if (a === 'rpf') { CFG.pf = CFG0.pf; $('#pf').value = CFG.pf; } else if (a === 'rps') { CFG.ps = CFG0.ps; $('#ps').value = CFG.ps; }
  else if (a === 'cliTest' || a === 'cliLogin') { const K = window.kutubiCLI; if (!K) return; try { let c = await K.check(); if (a === 'cliLogin') { if (!c.ok) { toast('Claude Code مش متسطب — بسطّبه دلوقتي (دقيقة أو اتنين)…', 8000); await K.install(); c = await K.check(); if (!c.ok) { toast('التسطيب ما نجحش — ثبّت Claude Code من claude.ai/download وجرب تاني', 9000); return; } } toast('هيفتح المتصفح — سجّل بنفس إيميل Claude بتاعك', 9000); await K.login(); } else if (!c.ok) { toast('Claude Code مش متسطب — اضغط «ربط حسابي»', 7000); return; } toast('بختبر الاتصال…', 20000); const r = await K.run({ prompt: 'رد بكلمة واحدة: تمام', model: '' }); toast(r.ok ? '✅ شغال: ' + String(r.text).slice(0, 40) + ' — فعّل الخانة واضغط حفظ' : '⚠️ ' + r.msg, 9000); } catch (e) { toast('خطأ: ' + (e.message || e), 8000); } }
  else if (a === 'bk') await backup();
  else if (a === 'open') { b.open = []; walk(treeOf(b), (n, id) => { if (n.c && n.c.length) b.open.push(id); }); await save(b); $('#bd').innerHTML = vSum(); }
  else if (a === 'close') { b.open = []; await save(b); $('#bd').innerHTML = vSum(); }
  else if (a === 'fsp' || a === 'fsm') { CFG.fs = Math.max(13, Math.min(30, CFG.fs + (a === 'fsp' ? 2 : -2))); saveCfg(); document.body.style.setProperty('--fs', CFG.fs + 'px'); }
  else if (a === 'go') enqueue(b.id);
  else if (a === 'stop') stopRun();
  else if (a === 'pcp') { const pp = peopleIndex(b); navigator.clipboard.writeText(pp.map(p => `${p.n} — ${p.b}${p.w ? ' | ' + p.w : ''}${p.r.length ? ' | ' + p.r.slice(0, 2).join('؛ ') : ''}`).join('\n')).then(() => toast('اتنسخ')); }
  else if (a === 'menu') bookMenu();
}
function bookMenu() {
  const b = S.cur, d = document.createElement('div'); d.className = 'sh';
  d.innerHTML = `<div class="shi"><button class="btn" data-m="kind">${b.kind === 'sharia' ? '💡 حوّله لكتاب فكري' : '🕌 حوّله لكتاب شرعي'}</button><button class="btn" data-m="redo">🔁 أعد التلخيص من الأول</button><button class="btn" data-m="md">📤 تصدير الملخص (Markdown)</button><button class="btn" data-m="html">🖨 تصدير الملخص (HTML للطباعة)</button><button class="btn" data-m="attach">📎 إرفاق ملخص جاهز (MD/JSON)</button><button class="btn" data-m="auth">✍️ المؤلف</button><button class="btn" data-m="web">🌐 لخّصه من الإنترنت</button><button class="btn" data-m="ren">✏️ تغيير الاسم</button><button class="btn r" data-m="del">🗑 حذف الكتاب</button><button class="btn" data-x="1">إغلاق</button></div>`;
  document.body.appendChild(d);
  d.onclick = async e => {
    const m = e.target.dataset.m; if (e.target === d || e.target.dataset.x) { d.remove(); return; } if (!m) return; d.remove();
    if (m === 'kind') { b.kind = b.kind === 'sharia' ? 'fikr' : 'sharia'; b.kindSet = 1; await save(b); render(); toast('الأجزاء الجاية هتتلخّص بالطريقة دي — «أعد التلخيص» لو عايز الكتاب كله'); }
    else if (m === 'redo') { if (!confirm('أعيد تلخيص الكتاب كله من الأول؟')) return; b.chunks.forEach(c => { c.tree = null; c.ok = 0; c.sw = 0; c.people = null; c.short = 0; c.err = null; }); b.status = 'working'; await save(b); enqueue(b.id); render(); }
    else if (m === 'md') await shareFile(b.title + '.md', toMd(b), 'text/markdown');
    else if (m === 'html') await shareFile(b.title + '.html', toHtml(b), 'text/html');
    else if (m === 'attach') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.md,.txt,.json'; i.onchange = async () => { if (i.files[0]) { const tr = await readSummary(i.files[0]); b.chunks = [{ a: 1, b: b.np || 1, w: b.words || 0, tree: tr, ok: 1, sw: tr.reduce((a, n) => a + nodeWords(n), 0) }]; await trPut(b.id, 0, { tree: tr, people: [] }); b.status = 'done'; b.prepDone = 1; await save(b); render(); toast('اتضاف الملخص'); } }; i.click(); }
    else if (m === 'auth') { const n = prompt('اسم المؤلف (الكتب بنفس الاسم بتتجمّع في ركن المؤلف)', b.author || ''); if (n !== null) { b.author = n.trim(); b.authorSet = 1; await save(b); render(); } }
    else if (m === 'web') { b.web = 1; b.webDone = 0; b.err = null; await save(b); enqueue(b.id); render(); }
    else if (m === 'ren') { const n = prompt('الاسم الجديد', b.title); if (n && n.trim()) { b.title = n.trim(); await save(b); render(); } }
    else if (m === 'del') { if (confirm('حذف الكتاب وملخصه وتعليقاتك؟')) { await dbDel(b.id); S.books = S.books.filter(x => x !== b); S.cur = null; S.view = 'lib'; render(); } }
  };
}
function finder() {
  const d = document.createElement('div'); d.className = 'sh';
  d.innerHTML = `<div class="shi"><b>🔎 دوّر على كتاب</b><input id="fq" type="text" placeholder="اسم الكتاب أو رابطه"><div class="row"><button class="btn p" data-go="1">ابحث</button><button class="btn" data-x="1">إغلاق</button></div><div id="fr" class="sm">هدوّر في الإنترنت وأقولك الكتاب متاح مجانًا ولا لأ، ومعاه الروابط.</div></div>`;
  document.body.appendChild(d); let ctl = null, last = null;
  d.onclick = async e => {
    const t = e.target; if (t === d || t.dataset.x) { if (ctl) ctl.abort(); d.remove(); return; }
    if (t.dataset.web) { const o = last, b = newBook(o.title || 'كتاب', 'web'); b.author = o.author || ''; b.authorSet = b.author ? 1 : 0; b.prepDone = 1; b.metaDone = 1; b.web = 1; b.status = 'new'; await save(b); S.books.push(b); d.remove(); S.cur = b; S.view = 'book'; S.tab = 'sum'; render(); enqueue(b.id); return; }
    if (!t.dataset.go) return; const q = $('#fq').value.trim(); if (!q) return; const out = $('#fr'); out.textContent = '⏳ بدوّر…'; ctl = new AbortController();
    try {
      const o = await findBook(q, ctl.signal); last = o; const badge = o.free === 'yes' ? '✅ متاح مجانًا' : o.free === 'no' ? '💰 مش مجاني (مدفوع)' : '❔ مقدرتش أتأكد إنه مجاني';
      out.innerHTML = `<div class="bt">${esc(o.title || q)}</div><div class="sm">${o.author ? '✍️ ' + esc(o.author) : ''}</div><div style="margin:6px 0"><b>${badge}</b></div><div class="sm">${esc(o.summary || '')}</div>` + (o.links || []).map(l => `<div class="ev"><a href="${esc(l.url)}" target="_blank" rel="noopener" style="color:#93c5fd">${esc(l.label || l.url)}</a> ${l.note ? '• ' + esc(l.note) : ''}</div>`).join('') + `<div class="row"><button class="btn" data-web="1">🌐 لخّصه من الإنترنت (من غير ما أحمّله)</button></div><div class="sm">لو نزّلت الكتاب من الرابط، ارفعه من «📚 رفع كتب» وهيتلخّص عادي.</div>`;
    } catch (er) { out.textContent = '⚠ ' + (er.message || er); }
  };
}
const AF = appFolder('كتب', 'كتب');
async function shareFile(name, text, mime) {
  name = name.replace(/[\\/:*?"<>|]/g, '_');
  try { AF.out(name, text); } catch (e) { }
  try {
    if (NATIVE) { const r = await Filesystem.writeFile({ path: name, data: btoa(unescape(encodeURIComponent(text))), directory: Directory.Cache }); await Share.share({ title: name, url: r.uri }); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  } catch (e) { toast('تعذّر التصدير'); }
}

/* ---------- إضافة كتب ---------- */
async function ingest(files, opt) {
  const imgs = files.filter(isImg).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), rest = files.filter(f => !isImg(f)); let last = null;
  for (const f of rest) { const ext = extOf(f.name), b = newBook(f.name.replace(/\.[^.]+$/, ''), ext === 'pdf' ? 'pdf' : 'txt'); b.src = ext; if (opt) Object.assign(b, opt); await putFile(b.id, f); await save(b); S.books.push(b); enqueue(b.id); last = b; }
  if (imgs.length) { const b = newBook(imgs.length === 1 ? imgs[0].name.replace(/\.[^.]+$/, '') : 'صور ' + new Date().toLocaleDateString('ar-EG'), 'img'); if (opt) Object.assign(b, opt); await putFile(b.id, imgs); await save(b); S.books.push(b); enqueue(b.id); last = b; }
  if (last) { S.cur = last; S.view = 'book'; S.tab = 'sum'; render(); toast(files.length > 1 ? 'اترفعوا — هيتجهّزوا واحد ورا التاني' : 'اترفع — شغّال عليه'); }
}
async function readSummary(file) { const txt = await file.text(); if (/\.json$/i.test(file.name)) { const j = JSON.parse(txt); return Array.isArray(j) ? j : (j.nodes || j.tree || []); } return parseMd(txt); }
async function addSummary(file) {
  try {
    const tr = await readSummary(file); if (!tr.length) { toast('الملف مفيهوش عناوين'); return; }
    const b = newBook(file.name.replace(/\.(md|txt|json)$/i, ''), 'txt'); b.status = 'done'; b.prepDone = 1; b.chunks = [{ a: 1, b: 1, w: 0, ok: 1, sw: tr.reduce((a, n) => a + nodeWords(n), 0) }]; b.chunks[0].tree = tr; await trPut(b.id, 0, { tree: tr, people: [] }); await save(b); S.books.push(b); S.cur = b; S.view = 'book'; render();
  } catch (e) { toast('الملف مش بصيغة صحيحة'); }
}
async function backup() {
  const out = []; for (const b of S.books) { await loadTrees(b); out.push({ b: Object.assign({}, b, { chunks: b.chunks.map(c => Object.assign({}, c)) }), ink: await inkOf(b.id) }); }
  await shareFile('kutubi-backup.json', JSON.stringify({ v: 2, items: out, cfg: Object.assign({}, CFG, { key: '' }) }), 'application/json');
}
async function restore(file) {
  try { const j = JSON.parse(await file.text()); let n = 0; for (const it of j.items || []) { const b = it.b; b.nofile = 1; b.v2 = 1; b.prepDone = 1; for (let i = 0; i < b.chunks.length; i++) { const c = b.chunks[i]; if (c.tree) await trPut(b.id, i, { tree: c.tree, people: c.people || [] }); } await inkPut(b.id, it.ink || {}); await save(b); if (!bookById(b.id)) S.books.push(b); n++; } toast('اتسترجع ' + n + ' كتاب (الملف الأصلي مش داخل النسخة)'); render(); } catch (e) { toast('ملف النسخة غلط'); }
}

/* ---------- ترحيل بيانات الإصدارات القديمة ---------- */
async function migrate(b) {
  if (b.v2) return;
  const old = await tx('txt', 'readonly', s => s.get(b.id)); if (old && old.length) { for (let k = 0; k * BS < old.length; k++) { const blk = old.slice(k * BS, k * BS + BS); while (blk.length < BS) blk.push(''); await pgPut(b.id, k, blk); } }
  b.v2 = 1; b.fmt = b.hasPdf ? 'pdf' : 'txt'; b.prepDone = 1; b.cg = [];
  for (let i = 0; i < b.chunks.length; i++) { const c = b.chunks[i]; if (c.tree) { c.sw = c.sw || c.tree.reduce((a, n) => a + nodeWords(n), 0); c.ok = 1; await trPut(b.id, i, { tree: c.tree, people: [] }); } }
  await save(b);
}
(async () => {
  S.books = await dbAll(); for (const b of S.books) { try { await migrate(b); b.chunks.forEach(c => { if (c.tree) delete c.tree; }); } catch (e) { } }
  render(); setTimeout(resumeAll, 600);
})();

/* ---- فولدر «كتب»: إنشاء + استيراد ---- */
setTimeout(async () => {
  try {
    if (!AF.ok) return;
    const ok = await AF.init(toast); if (!ok) return; toast('📁 فولدر «كتب» جاهز');
    AF.watch(async (name, buf) => {
      const f = new File([buf], name);
      if (/\.json$/i.test(name)) { await restore(f); return true; }
      if (/\.(pdf|txt|md|png|jpe?g|webp)$/i.test(name)) { await ingest([f]); return true; }
      return false;
    }, toast);
  } catch (e) { }
}, 3000);

/* ---- دخول بحساب Claude بضغطة واحدة (لابتوب) ---- */
setTimeout(() => {
  const K = window.kutubiCLI; if (!K || CFG.key || CFG.cli || localStorage.getItem('kb:nologin')) return;
  const o = document.createElement('div');
  o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(10,14,25,.92);display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl;font-family:inherit';
  o.innerHTML = '<div style="background:#fff;color:#111;border-radius:16px;padding:26px;max-width:380px;width:100%;text-align:center"><div style="font-size:22px;font-weight:700;margin-bottom:8px">أهلاً في كتبي</div><div id="lgm" style="font-size:15px;line-height:1.7;margin-bottom:16px">سجّل دخول بحساب Claude بتاعك مرة واحدة والتلخيص يشتغل — من غير مفاتيح.</div><button id="lgb" style="width:100%;padding:14px;font-size:17px;font-weight:700;border:0;border-radius:12px;background:#d97757;color:#fff;cursor:pointer">🔗 دخول بحساب Claude</button><div id="lgs" style="margin-top:12px;font-size:13px;color:#666;cursor:pointer">لاحقاً</div></div>';
  document.body.appendChild(o);
  const m = o.querySelector('#lgm'), b = o.querySelector('#lgb');
  o.querySelector('#lgs').onclick = () => { localStorage.setItem('kb:nologin', '1'); o.remove(); };
  b.onclick = async () => {
    b.disabled = true; b.style.opacity = .6;
    try {
      m.textContent = 'بشوف Claude Code…'; let c = await K.check();
      if (!c.ok) { m.textContent = 'بسطّب Claude Code (دقيقة أو اتنين، استنى)…'; await K.install(); c = await K.check(); if (!c.ok) throw new Error('التسطيب ما نجحش. ثبّته من claude.ai/download وافتح كتبي تاني'); }
      m.textContent = 'اتفتح المتصفح — سجّل بإيميل Claude بتاعك ورجّع هنا…'; await K.login();
      m.textContent = 'بتأكد إن الدخول اشتغل…'; const r = await K.run({ prompt: 'رد بكلمة: تمام', model: '' });
      if (!r.ok) throw new Error(r.msg || 'الدخول ما اكتملش');
      CFG.cli = true; saveCfg(); m.textContent = '✅ تمام! جاهز — حط الكتاب وابدأ'; b.style.display = 'none'; setTimeout(() => o.remove(), 1800);
    } catch (e) { m.textContent = '⚠️ ' + (e.message || e); b.disabled = false; b.style.opacity = 1; b.textContent = '🔁 جرّب تاني'; }
  };
}, 4500);
