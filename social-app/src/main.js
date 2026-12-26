/* منشوراتي — تطبيق كتابة منشورات السوشيال: أقسام + طريقة كتابة + طريقة شغل + دستور، والمسؤول عن كل حاجة هو أنت */
import { appFolder } from '../../common/appfolder.js';
const AF = appFolder('منشوراتي', 'منشوراتي');
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 3500); };
if (/Capacitor|Android/i.test(navigator.userAgent) && window.Capacitor) document.documentElement.classList.add('native');
import { isOwner } from '../../common/owner.js';
const OWN = isOwner('manshurati', 'ms:data');
const WHO = OWN ? 'المهندس محمد خلف' : 'صاحب التطبيق';
const CONST0 = `١) أنا المسؤول عن كل فكرة ورأي في المنشور. الكاتب ينفّذ اللي أطلبه بصياغتي أنا، وما يضيفش حجج ولا آراء ولا معلومات من عنده.
٢) يتسلّم نص المنشور الجاهز للنسخ فقط، من أول سطر، بدون تعريفات ولا ملاحظات جانبية ولا تعليق حواليه.
٣) الجزء الرأي يعبّر عن رأيي أنا. والجزء المعلوماتي (آية، حديث، رقم، تاريخ، كود) لازم يكون موثّق وصحيح، وأي معلومة مش متأكد منها تتعلّم بـ[للتأكد].
٤) لغة بسيطة وواضحة، وجمل قصيرة، من غير حشو.`;
const SEC0 = [['✍️', 'منشور رأي'], ['📚', 'منشور معلومة'], ['🕌', 'منشور ديني'], ['🏗️', 'منشور هندسي'], ['📖', 'قصة وتجربة']];
let S = { sections: SEC0.map(([ic, n]) => ({ id: uid(), ic, n, prompt: '' })), cons: OWN ? CONST0 : '', posts: [], key: '', model: 'claude-sonnet-5-5' };
try { const d = JSON.parse(localStorage.getItem('ms:data') || 'null'); if (d && d.sections) S = Object.assign(S, d); } catch (e) { }
const mig = () => S.sections.forEach(x => { if (x.prompt == null) { x.prompt = [x.method, x.work && ('طريقة الشغل:\n' + x.work), x.ex && ('نماذج من كتابتي:\n' + x.ex)].filter(Boolean).join('\n\n'); x.method = x.work = x.ex = ''; } }); mig();
const numOf = (sid, p) => S.posts.filter(q => q.sid === sid).sort((a, b) => a.t - b.t).findIndex(q => q.id === p.id) + 1;
const postsOf = sid => S.posts.filter(q => q.sid === sid).sort((a, b) => b.t - a.t);
const postCard = (p, n) => `<div class="card"><span class="tag">#${n}</span> <span class="tag">${new Date(p.t).toLocaleDateString('ar-SA')}</span><div class="out" style="margin:8px 0;font-size:15px;max-height:200px;overflow:auto">${esc(p.text)}</div><div class="row"><button class="btn g" data-pc="${p.id}">📋 نسخ</button><button class="btn r" data-pd="${p.id}">🗑</button></div></div>`;
const bkTxt = () => JSON.stringify(Object.assign({}, S, { key: '' }));
const save = () => { try { localStorage.setItem('ms:data', JSON.stringify(S)); } catch (e) { toast('مفيش مساحة تخزين كفاية'); } try { AF.backup('manshurati-backup.json', bkTxt); } catch (e) { } };
const copy = async t => { try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); } toast('✅ اتنسخ'); };
let cur = { v: 'home' };
function go(v, o = {}) { cur = Object.assign({ v }, o); render(); app.scrollTop = 0; }
const hdr = (t, back) => `<header>${back ? `<button class="ib" data-go="${back}">→</button>` : ''}<b>${t}</b></header>`;
function render() {
  const f = { home, sec: secEdit, write, cons, hist, cfg }[cur.v]; app.innerHTML = f(); bind();
}
function home() {
  return `<header><b>✍️ منشوراتي</b><button class="ib" data-go="cons" title="الدستور">📜</button><button class="ib" data-go="hist" title="السجل">🗂</button><button class="ib" data-go="cfg" title="الإعدادات">⚙</button></header>
  <div class="sm">اختار القسم وابدأ اكتب. كل قسم ليه خانة أوامر أنت اللي بتكتبها، وتحتها سجل منشوراته من الأحدث للأقدم، والدستور بيحكم كل الأقسام.</div>
  ${S.sections.map(s => { const L = postsOf(s.id), last = L[0]; return `<div class="sec" data-w="${s.id}"><span class="ic">${esc(s.ic)}</span><div style="flex:1"><b>${esc(s.n)}</b><small>${s.prompt.trim() ? 'الأوامر مضبوطة' : 'لسه ما حطيتش أوامر للقسم'} • ${L.length} منشور</small>${last ? `<small style="display:block;margin-top:4px;opacity:.85">آخر منشور #${L.length}: ${esc(last.text.replace(/\s+/g, ' ').slice(0, 90))}…</small>` : ''}</div><button class="ib" data-e="${s.id}" title="تعديل القسم">✎</button></div>`; }).join('')}
  <div class="row"><button class="btn p" data-add>＋ قسم جديد</button></div>`;
}
function secEdit() {
  const s = S.sections.find(x => x.id === cur.id) || { id: '', ic: '📝', n: '', prompt: '' };
  return `${hdr(s.id ? 'تعديل القسم' : 'قسم جديد', 'home')}<div class="card">
  <label>الأيقونة والاسم</label><div class="row" style="margin:0"><input id="si" value="${esc(s.ic)}" style="width:70px;text-align:center"><input id="sn" value="${esc(s.n)}" placeholder="اسم القسم" style="flex:1"></div>
  <label>أوامر القسم (الأسلوب والتنسيق وطريقة الشغل وأي نموذج — كل حاجة هنا في خانة واحدة)</label><textarea id="sp" rows="16" placeholder="مثال: عنوان من سطرين، بعدها أقسام مرقّمة بـ🔴، وأسئلة منطقية، وخاتمة بميزان واحد للجميع. الخطوات: حدّد محل الخلاف ثم اعرض الأطراف…">${esc(s.prompt)}</textarea>
  <div class="row"><button class="btn p" data-ss="${s.id}">💾 حفظ</button>${s.id ? `<button class="btn r" data-sd="${s.id}">🗑 حذف القسم</button>` : ''}</div></div>`;
}
function write() {
  const s = S.sections.find(x => x.id === cur.id); if (!s) return home();
  const r = cur.res;
  return `${hdr(esc(s.ic + ' ' + s.n), 'home')}<div class="card"><b>📜 دستور القسم — طريقة الكتابة (ثابتة، بتتحفظ تلقائي)</b><textarea id="sp" rows="6" placeholder="اكتب هنا أسلوبك وتنسيقك وأوامرك للقسم ده مرة واحدة…">${esc(s.prompt || '')}</textarea><div class="sm" id="spm">${s.prompt.trim() ? '✔ محفوظ' : '⚠ لسه فاضي'}</div></div>
  <h3 style="margin:14px 4px 6px">📝 المنشورات — حط هنا كل مرة اللي هيشتغل عليه</h3>
  <div class="card"><label>① المادة / الموضوع وأفكارك (إنت صاحب الأفكار والرأي، والكاتب بيصيغها)</label><textarea id="wt" rows="7" placeholder="اكتب الموضوع، وأهم نقاطك، ورأيك…">${esc(cur.topic || '')}</textarea>
  <label>② طريقة التنسيق (إطار شكلي بس — هاخد منه الشكل والترتيب، مش الأفكار ولا الكلام)</label><textarea id="wf" rows="5" placeholder="حط منشور قديم أو وصف الشكل: عنوان من سطرين، أقسام مرقّمة، أسئلة، خاتمة…">${esc(cur.fmt || '')}</textarea>
  <label>ملاحظات لهذا المنشور بس (اختياري)</label><input id="wn" value="${esc(cur.note || '')}" placeholder="مثال: قصير، أو اختم بسؤال">
  <label class="tg"><input type="checkbox" id="ws" ${cur.web ? 'checked' : ''}> 🔎 تأكد من المعلومات والمصادر من النت قبل الكتابة</label>
  <div class="row"><button class="btn p" id="wg" ${cur.busy ? 'disabled' : ''}>${cur.busy ? '⏳ بيكتب…' : '✍️ اكتب المنشور'}</button></div></div>
  ${r ? `<h3 style="margin:14px 4px 6px">③ المنشور الناتج</h3><div class="row"><button class="btn g" id="wc">📋 نسخ المنشور</button><button class="btn" id="wsv">💾 احفظه في السجل</button></div><div class="out" id="wo" contenteditable="true">${esc(r)}</div>
  <div class="card"><b>🧐 رأيي في المنتج</b><div class="sm">اضغط وأنا أقيّم المنشور بصراحة (قوته وضعفه وإيه اللي يتحسّن)، وبعدها قولّي عدّل إزاي.</div><div class="row"><button class="btn" id="wop" ${cur.busy ? 'disabled' : ''}>🧐 قيّم المنشور</button></div>${cur.opn ? `<div class="out" style="white-space:pre-wrap">${esc(cur.opn)}</div>` : ''}<label>عدّل عليه (اطلب تعديل محدد)</label><input id="wr" placeholder="مثال: اختصره، أو غيّر الافتتاحية، أو شيل الفقرة التالتة"><div class="row"><button class="btn" id="wrb" ${cur.busy ? 'disabled' : ''}>🔁 نفّذ التعديل</button></div></div>` : ''}
  <h3 style="margin:18px 4px 6px">📚 المنشورات (${postsOf(s.id).length}) — الأحدث فوق</h3>${postsOf(s.id).map(p => postCard(p, numOf(s.id, p))).join('') || '<div class="sm">لسه مفيش منشورات محفوظة في القسم ده.</div>'}`;
}
function cons() {
  return `${hdr('📜 الدستور', 'home')}<div class="card"><div class="sm">القواعد اللي بتحكم كتابة كل المنشورات في كل الأقسام. اكتبها بأسلوبك وعدّلها في أي وقت — الكاتب بيلتزم بيها حرفيًا قبل أي حاجة تانية.</div><textarea id="ct" rows="16">${esc(S.cons)}</textarea><div class="row"><button class="btn p" id="cs">💾 حفظ الدستور</button></div></div>`;
}
function hist() {
  const L = S.posts;
  return `${hdr('🗂 سجل المنشورات', 'home')}${L.map(p => { const s = S.sections.find(x => x.id === p.sid); return `<div class="card"><span class="tag">${esc(s ? s.ic + ' ' + s.n : 'قسم محذوف')}</span> <span class="tag">#${numOf(p.sid, p)}</span> <span class="tag">${new Date(p.t).toLocaleDateString('ar-SA')}</span><div class="out" style="margin:8px 0;font-size:15px;max-height:200px;overflow:auto">${esc(p.text)}</div><div class="row"><button class="btn g" data-pc="${p.id}">📋 نسخ</button><button class="btn r" data-pd="${p.id}">🗑</button></div></div>`; }).join('') || '<div class="sm">لسه مفيش منشورات محفوظة.</div>'}`;
}
function cfg() {
  return `${hdr('⚙ الإعدادات', 'home')}<div class="card"><label>مفتاح Claude API (بيتخزّن على جهازك بس)</label><input id="ck" type="password" value="${esc(S.key)}" placeholder="sk-ant-…">
  <label>النموذج</label><select id="cm">${[['claude-sonnet-5-5', 'Sonnet 5.5 (سريع ومتوازن)'], ['claude-opus-5-5', 'Opus 5.5 (أقوى)'], ['claude-haiku-5-5', 'Haiku 5.5 (أرخص)']].map(([v, n]) => `<option value="${v}" ${S.model === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
  <div class="row"><button class="btn p" id="cv">💾 حفظ</button></div></div>
  <div class="card"><div class="sm">نسخة احتياطية من الأقسام والدستور والسجل:</div><div class="row"><button class="btn" id="ex">📤 تصدير</button><button class="btn" id="im">📥 استيراد</button></div></div>`;
}
function bind() {
  app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  app.querySelectorAll('[data-w]').forEach(b => b.onclick = () => go('write', { id: b.dataset.w }));
  app.querySelectorAll('[data-e]').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); go('sec', { id: b.dataset.e }); });
  const A = (id, f) => { const e = $(id); if (e) e.onclick = f; };
  A('[data-add]', () => go('sec', { id: '' }));
  const ss = $('[data-ss]'); if (ss) ss.onclick = () => { const n = $('#sn').value.trim(); if (!n) return toast('اكتب اسم القسم'); const id = ss.dataset.ss, o = { ic: $('#si').value.trim() || '📝', n, prompt: $('#sp').value }; if (id) Object.assign(S.sections.find(x => x.id === id), o); else S.sections.push(Object.assign({ id: uid() }, o)); save(); toast('اتحفظ'); go('home'); };
  const sd = $('[data-sd]'); if (sd) sd.onclick = () => { if (confirm('حذف القسم؟ (منشوراته المحفوظة هتفضل في السجل)')) { S.sections = S.sections.filter(x => x.id !== sd.dataset.sd); save(); go('home'); } };
  A('#cs', () => { S.cons = $('#ct').value; save(); toast('اتحفظ الدستور'); });
  A('#cv', () => { S.key = $('#ck').value.trim(); S.model = $('#cm').value; save(); toast('اتحفظ'); });
  app.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => copy(S.posts.find(p => p.id === b.dataset.pc).text));
  app.querySelectorAll('[data-pd]').forEach(b => b.onclick = () => { if (confirm('حذف المنشور؟')) { S.posts = S.posts.filter(p => p.id !== b.dataset.pd); save(); render(); } });
  A('#ex', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'manshurati-backup.json'; a.click(); });
  A('#im', () => { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json'; f.onchange = async () => { try { const d = JSON.parse(await f.files[0].text()); if (!d.sections) throw 0; S = Object.assign(S, d, { key: S.key }); mig(); save(); toast('✅ اتستورد'); go('home'); } catch (e) { toast('ملف مش صحيح'); } }; f.click(); });
  if (cur.v === 'write') {
    const spb = $('#sp'); if (spb) spb.onchange = () => { const sc = S.sections.find(x => x.id === cur.id); if (sc) { sc.prompt = spb.value; save(); const m = $('#spm'); if (m) m.textContent = '✔ محفوظ'; } };
    const keep = () => { cur.fmt = $('#wf').value; cur.topic = $('#wt').value; cur.note = $('#wn').value; cur.web = $('#ws').checked; };
    A('#wg', () => { keep(); if (!cur.topic.trim()) return toast('اكتب الموضوع الأول'); gen(false); });
    A('#wop', () => { keep(); cur.res = $('#wo').innerText; opine(); });
    A('#wc', () => copy($('#wo').innerText));
    A('#wsv', () => { const tx0 = $('#wo').innerText, sc = S.sections.find(x => x.id === cur.id); try { AF.out('منشورات/' + (sc ? sc.n : 'عام') + '/' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.txt', tx0); } catch (e) { } S.posts.unshift({ id: uid(), sid: cur.id, text: $('#wo').innerText, t: Date.now() }); S.posts = S.posts.slice(0, 300); save(); toast('اتحفظ في السجل'); });
    A('#wrb', () => { keep(); const r = $('#wr').value.trim(); if (!r) return toast('اكتب التعديل المطلوب'); cur.res = $('#wo').innerText; gen(r); });
  }
}
function sysPrompt(s) {
  return `أنت كاتب منشورات سوشيال ميديا بتكتب باسم ${WHO} وبصوته. هو المسؤول عن كل فكرة ورأي، وإنت منفّذ بتصيغ اللي هو عاوزه بس.

## الدستور (التزم به حرفيًا، وله الأولوية على أي حاجة تانية)
${S.cons.trim() || '(لا يوجد)'}

## القسم: ${s.n}
### أوامر القسم (الأسلوب والتنسيق وطريقة الشغل — نفّذها حرفيًا)
${s.prompt.trim() || '(لم تُحدد — اكتب بأسلوب واضح ومباشر)'}
## قواعد ثابتة
- سلّم نص المنشور الجاهز للنسخ فقط، من أول سطر، بدون مقدمات أو شرح أو تعليق أو عناوين من عندك.
- ما تضيفش حجج أو آراء أو معلومات من عندك. استخدم أفكاره هو بس. المعلومة الواقعية لازم تكون صحيحة، ولو مش متأكد علّمها بـ[للتأكد].
- اكتب بنفس لغة الطلب.`;
}
async function opine() {
  if (!S.key) { toast('حط مفتاح API الأول من ⚙'); return go('cfg'); }
  cur.busy = true; render();
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': S.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: S.model, max_tokens: 900, system: 'أنت محرر منشورات صريح. قيّم المنشور المعطى كمنتج نهائي بأسلوب مصري مباشر وقصير: (1) أقوى ما فيه، (2) أضعف ما فيه أو غير الواضح، (3) تعديلان أو ثلاثة مقترحة محددة. لا تجامل، ولا تعدّل النص نفسه، ولا تضف معلومات من عندك. اختم بسطر: قولّي أعدّل إزاي.', messages: [{ role: 'user', content: 'الموضوع:\n' + cur.topic + '\n\nالمنشور:\n' + cur.res }] }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || 'HTTP ' + r.status);
    cur.opn = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
  } catch (e) { toast('❌ ' + (e.message === 'Failed to fetch' ? 'مفيش اتصال بالإنترنت' : e.message)); }
  cur.busy = false; render();
}
async function gen(revise) {
  if (!S.key) { toast('حط مفتاح API الأول من ⚙'); return go('cfg'); }
  const s = S.sections.find(x => x.id === cur.id); cur.busy = true; render();
  const msgs = [{ role: 'user', content: `الموضوع وأفكاري:\n${cur.topic}${cur.fmt && cur.fmt.trim() ? '\n\n=== طريقة التنسيق (إطار شكلي فقط: الهيكل والترتيب والعناوين والرموز. ممنوع تنقل أي فكرة أو معلومة أو جملة منه، وأفكاري أنا هي الأساس) ===\n' + cur.fmt : ''}${cur.note ? '\n\nملاحظات لهذا المنشور: ' + cur.note : ''}` }];
  if (revise) { msgs.push({ role: 'assistant', content: cur.res }); msgs.push({ role: 'user', content: 'عدّل المنشور حسب التالي وسلّمه كاملًا (النص فقط): ' + revise }); }
  const body = { model: S.model, max_tokens: 4000, system: sysPrompt(s), messages: msgs };
  if (cur.web && !revise) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }];
  try {
    let text = '';
    for (let i = 0; i < 4; i++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': S.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 401 ? 'مفتاح API غلط أو منتهي' : r.status === 429 ? 'تجاوزت حد الاستخدام، جرّب بعد شوية' : (j.error && j.error.message) || 'HTTP ' + r.status);
      text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
      if (j.stop_reason === 'pause_turn') { body.messages = msgs.concat([{ role: 'assistant', content: j.content }]); continue; }
      break;
    }
    if (!text) throw new Error('الرد فاضي، جرّب تاني');
    cur.res = text; cur.opn = '';
  } catch (e) { toast('❌ ' + (e.message === 'Failed to fetch' ? 'مفيش اتصال بالإنترنت' : e.message)); }
  cur.busy = false; render();
}
render();

/* ---- فولدر «منشوراتي»: إنشاء + استيراد ---- */
setTimeout(async () => {
  try {
    if (!AF.ok) return;
    const ok = await AF.init(toast); if (!ok) return; toast('📁 فولدر «منشوراتي» جاهز');
    AF.backup('manshurati-backup.json', bkTxt);
    AF.watch(async (name, buf) => {
      const t = new TextDecoder().decode(buf);
      if (/\.json$/i.test(name)) { const d = JSON.parse(t); if (!d.sections || !confirm('لقيت نسخة احتياطية «' + name + '» في الفولدر. أسترجعها؟')) return false; S = Object.assign(S, d, { key: S.key }); mig(); save(); render(); return true; }
      if (/\.(txt|md)$/i.test(name) && t.trim()) { S.posts.unshift({ id: uid(), sid: (S.sections[0] || {}).id || '', text: t.trim(), t: Date.now() }); save(); return true; }
      return false;
    }, toast);
  } catch (e) { }
}, 3000);
