/* قسم الشركات: شركات بمستخدمين وصلاحيات وبيانات منفصلة (محلي دلوقتي، جاهز للربط بالدومين) */
const ROLES = { owner: 'مالك', admin: 'مدير', eng: 'مهندس', view: 'مشاهد' };
const hash = async (pin, salt) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
export function initCompany(h) {
  const { root, api, modal, esc, projects, openProject, back } = h;
  let S = { companies: [], ses: null };
  const load = async () => { const d = await api.kvGet('co:data'); if (d && d.companies) S = d; };
  const save = () => api.kvSet('co:data', S);
  const me = () => { if (!S.ses) return null; const c = S.companies.find(x => x.id === S.ses.cid); const u = c && c.users.find(x => x.id === S.ses.uid); return u ? { c, u } : null; };
  const can = (u, a) => ({ owner: 1, admin: a !== 'owner', eng: 0, view: 0 })[u.role] ? true : false;
  async function list() {
    await load();
    root.innerHTML = `<div class="hd"><button data-h="back">→</button><h2>🏢 قسم الشركات</h2></div><div class="bd">
    <div class="sm">كل شركة ليها حساب مستقل، بمالك بيضيف أعضاءه ويحدد صلاحياتهم، وبيانات كل شركة منفصلة عن التانية. دلوقتي بيشتغل على الجهاز ده، والربط بين أجهزة الأعضاء بيتفعّل لما البرنامج ياخد الدومين.</div>
    ${S.companies.map(c => `<div class="rw"><span>🏢 <b>${esc(c.name)}</b><br><small>${c.users.length} عضو • ${c.pids.length} مشروع</small></span><button class="b" data-in="${c.id}">دخول</button></div>`).join('') || '<div class="sm">لسه مفيش شركات.</div>'}
    <button class="g" data-new style="width:100%;margin-top:10px">＋ شركة جديدة</button></div>`;
    root.querySelector('[data-h=back]').onclick = back;
    root.querySelector('[data-new]').onclick = async () => { const r = await modal(`<h3 style="margin:0 0 8px">شركة جديدة</h3><label>اسم الشركة</label><input name="n"><label>اسمك (المالك)</label><input name="u"><label>رقم سري (4 أرقام أو أكتر)</label><input name="p" type="password" inputmode="numeric"><button class="g" data-ok>إنشاء</button><button data-x="">إلغاء</button>`); if (!r || !r.n.trim() || !r.u.trim() || r.p.length < 4) return r && api.toast('كمّل الاسم واسمك ورقم سري 4 أرقام على الأقل'); const salt = rid(); S.companies.push({ id: rid(), name: r.n.trim(), salt, users: [{ id: rid(), name: r.u.trim(), role: 'owner', ph: await hash(r.p, salt) }], pids: [], t: Date.now() }); await save(); list(); };
    root.querySelectorAll('[data-in]').forEach(b => b.onclick = () => login(b.dataset.in));
  }
  async function login(cid) {
    const c = S.companies.find(x => x.id === cid);
    const r = await modal(`<h3 style="margin:0 0 8px">دخول: ${esc(c.name)}</h3><label>المستخدم</label><select name="u">${c.users.map(u => `<option value="${u.id}">${esc(u.name)} — ${ROLES[u.role]}</option>`).join('')}</select><label>الرقم السري</label><input name="p" type="password" inputmode="numeric"><button class="g" data-ok>دخول</button><button data-x="">إلغاء</button>`);
    if (!r) return; const u = c.users.find(x => x.id === r.u);
    if (!u || (await hash(r.p, c.salt)) !== u.ph) return api.toast('❌ الرقم السري غلط');
    S.ses = { cid, uid: u.id }; await save(); dash();
  }
  function dash(tab = 'm') {
    const s = me(); if (!s) return list(); const { c, u } = s, adm = can(u), all = projects();
    const vis = adm || u.role === 'owner' ? c.pids : c.pids.filter(p => (c.acc && c.acc[p] || []).includes(u.id));
    let body = '';
    if (tab === 'm') body = c.users.map(x => `<div class="rw"><span>👤 ${esc(x.name)}<br><small>${ROLES[x.role]}</small></span>${adm && x.role !== 'owner' && x.id !== u.id ? `<button data-rl="${x.id}">دور</button><button class="r" data-rm="${x.id}">🗑</button>` : ''}</div>`).join('') + (adm ? '<button class="g" data-au style="width:100%;margin-top:8px">＋ إضافة عضو</button>' : '');
    else if (tab === 'p') body = vis.map(pid => { const p = all.find(x => x.id === pid); return p ? `<div class="rw"><span>📁 ${esc(p.name)}${adm ? `<br><small>الوصول: ${(c.acc && c.acc[pid] || []).map(i => (c.users.find(z => z.id === i) || {}).name).filter(Boolean).join('، ') || 'المدراء بس'}</small>` : ''}</span><button class="b" data-op="${pid}">فتح</button>${adm ? `<button data-ac="${pid}">👥</button><button class="r" data-up="${pid}">إزالة</button>` : ''}</div>` : ''; }).join('') + (adm ? '<button class="g" data-ap style="width:100%;margin-top:8px">＋ ضم مشروع للشركة</button>' : '') || '<div class="sm">مفيش مشاريع متاحة ليك.</div>';
    else body = `<div class="sm">نسخة الشركة (الأعضاء والمشاريع المربوطة) تتصدّر كملف تقدر تنقله لجهاز تاني.</div><button class="b" data-ex style="width:100%">📤 تصدير نسخة الشركة</button><button class="g" data-im style="width:100%;margin-top:8px">📥 استيراد نسخة</button><div class="sm" style="margin-top:12px">☁️ الربط السحابي بين أجهزة الأعضاء: يتفعّل لما نربط البرنامج بالدومين والسيرفر (حسابات حقيقية، دخول من أي جهاز، وتحكم كامل في البيانات).</div>`;
    root.innerHTML = `<div class="hd"><button data-h="back">→</button><h2>🏢 ${esc(c.name)}</h2><button data-lo>خروج</button></div><div class="bd"><div class="sm">أنت: <b>${esc(u.name)}</b> (${ROLES[u.role]})</div><div class="tb"><button data-t="m" class="${tab === 'm' ? 'on' : ''}">👥 الأعضاء</button><button data-t="p" class="${tab === 'p' ? 'on' : ''}">📁 المشاريع</button><button data-t="d" class="${tab === 'd' ? 'on' : ''}">💾 البيانات</button></div>${body}</div>`;
    root.querySelector('[data-h=back]').onclick = list; root.querySelector('[data-lo]').onclick = async () => { S.ses = null; await save(); list(); };
    root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => dash(b.dataset.t));
    const q = (a, f) => root.querySelectorAll('[' + a + ']').forEach(b => b.onclick = () => f(b.getAttribute(a)));
    const au = root.querySelector('[data-au]'); if (au) au.onclick = async () => { const r = await modal(`<h3 style="margin:0 0 8px">عضو جديد</h3><label>الاسم</label><input name="n"><label>الدور</label><select name="r"><option value="eng">مهندس</option><option value="view">مشاهد</option>${u.role === 'owner' ? '<option value="admin">مدير</option>' : ''}</select><label>رقم سري له</label><input name="p" type="password" inputmode="numeric"><button class="g" data-ok>إضافة</button><button data-x="">إلغاء</button>`); if (!r || !r.n.trim() || r.p.length < 4) return r && api.toast('الاسم ورقم سري 4 أرقام على الأقل'); c.users.push({ id: rid(), name: r.n.trim(), role: r.r, ph: await hash(r.p, c.salt) }); await save(); dash('m'); };
    q('data-rl', async id => { const x = c.users.find(z => z.id === id), r = await modal(`<h3 style="margin:0 0 8px">دور ${esc(x.name)}</h3><select name="r">${Object.entries(ROLES).filter(([k]) => k !== 'owner' && (k !== 'admin' || u.role === 'owner')).map(([k, v]) => `<option value="${k}" ${k === x.role ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="g" data-ok>حفظ</button><button data-x="">إلغاء</button>`); if (r) { x.role = r.r; await save(); dash('m'); } });
    q('data-rm', async id => { if (!confirm('حذف العضو؟')) return; c.users = c.users.filter(z => z.id !== id); Object.keys(c.acc || {}).forEach(k => c.acc[k] = c.acc[k].filter(z => z !== id)); await save(); dash('m'); });
    const ap = root.querySelector('[data-ap]'); if (ap) ap.onclick = async () => { const free = all.filter(p => !c.pids.includes(p.id) && !S.companies.some(z => z.pids.includes(p.id))); if (!free.length) return api.toast('كل المشاريع مربوطة بشركة'); const r = await modal(`<h3 style="margin:0 0 8px">ضم مشروع</h3><select name="p">${free.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><button class="g" data-ok>ضم</button><button data-x="">إلغاء</button>`); if (r) { c.pids.push(r.p); await save(); dash('p'); } };
    q('data-up', async id => { if (!confirm('إزالة المشروع من الشركة؟ (الملفات ما بتتمسحش)')) return; c.pids = c.pids.filter(z => z !== id); delete (c.acc || {})[id]; await save(); dash('p'); });
    q('data-ac', async id => { c.acc = c.acc || {}; const cur = c.acc[id] || [], us = c.users.filter(x => x.role !== 'owner' && x.role !== 'admin'); if (!us.length) return api.toast('ضيف أعضاء الأول'); const r = await modal(`<h3 style="margin:0 0 8px">مين يشوف المشروع؟</h3>${us.map(x => `<label>${esc(x.name)} (${ROLES[x.role]})</label><select name="u_${x.id}"><option value="1" ${cur.includes(x.id) ? 'selected' : ''}>يشوف</option><option value="0" ${cur.includes(x.id) ? '' : 'selected'}>لا</option></select>`).join('')}<div class="sm">المالك والمدراء بيشوفوا كل مشاريع الشركة.</div><button class="g" data-ok>حفظ</button><button data-x="">إلغاء</button>`); if (!r) return; c.acc[id] = us.filter(x => r['u_' + x.id] === '1').map(x => x.id); await save(); dash('p'); });
    q('data-op', pid => openProject(pid));
    const ex = root.querySelector('[data-ex]'); if (ex) ex.onclick = () => { const blob = new Blob([JSON.stringify({ v: 1, company: c, projects: all.filter(p => c.pids.includes(p.id)) })], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'شركة-' + c.name + '.json'; a.click(); };
    const im = root.querySelector('[data-im]'); if (im) im.onclick = () => { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json'; f.onchange = async () => { try { const j = JSON.parse(await f.files[0].text()); if (!j.company || !j.company.users) throw 0; if (S.companies.some(z => z.id === j.company.id)) return api.toast('الشركة دي موجودة'); S.companies.push(j.company); await save(); api.toast('✅ اتستوردت'); list(); } catch (e) { api.toast('ملف مش صحيح'); } }; f.click(); };
  }
  return { open: list };
}
