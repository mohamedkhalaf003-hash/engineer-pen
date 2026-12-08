/* ميزات «إسلامية» مضافة لخطتي: تسبيح • قبلة • مناسبات هجرية • أحاديث • تفسير • استماع */
const AR9 = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const load = src => new Promise(ok => { if (document.querySelector(`script[data-s="${src}"]`)) return ok(); const sc = document.createElement('script'); sc.dataset.s = src; sc.src = src; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
function shell(title, body) {
  const ov = document.createElement('div'); ov.id = 'mpn'; ov.className = 'isl';
  ov.innerHTML = `<div class="mpb"><div class="hzh"><b>${title}</b><button id="mpx">✕</button></div><div id="islb">${body}</div></div>`;
  document.body.appendChild(ov); ov.onclick = e => { if (e.target === ov || e.target.id === 'mpx') { ov.remove(); ov._close && ov._close(); } };
  return ov;
}
const ISO = d => d.toISOString().slice(0, 10);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* ---------- التسبيح ---------- */
const TS = ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله', 'أستغفر الله', 'اللهم صلِّ وسلِّم على نبينا محمد', 'لا حول ولا قوة إلا بالله', 'سبحان الله وبحمده سبحان الله العظيم', 'حسبنا الله ونعم الوكيل'];
function tasbih({ S, save, toast }) {
  const T = (S.set.tsb = S.set.tsb || { i: 0, n: 0, goal: 33, day: today(), tot: 0 });
  if (T.day !== today()) { T.day = today(); T.tot = 0; T.n = 0; }
  const ov = shell('📿 المسبحة الإلكترونية', ''), b = ov.querySelector('#islb');
  const draw = () => {
    b.innerHTML = `<select id="tsz" style="width:100%">${TS.map((x, i) => `<option value="${i}" ${i === T.i ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <div style="text-align:center;margin:10px 0"><div style="font-size:22px">${esc(TS[T.i])}</div>
    <button id="tsc" style="width:190px;height:190px;border-radius:50%;font-size:56px;background:radial-gradient(#14806d,#0b4d42);border:6px solid #2e9e48;color:#fff;margin:10px 0">${AR9(T.n)}</button>
    <div class="sm">الهدف: ${[33, 99, 100, 1000].map(g => `<button class="tsg" data-g="${g}" style="${g === T.goal ? 'background:#14806d' : ''}">${AR9(g)}</button>`).join(' ')}</div>
    <div class="sm" style="margin-top:8px">إجمالي النهارده: <b>${AR9(T.tot)}</b> <button id="tsr">تصفير العدّاد</button></div></div>`;
    b.querySelector('#tsz').onchange = e => { T.i = +e.target.value; T.n = 0; save(); draw(); };
    b.querySelector('#tsc').onclick = () => { T.n++; T.tot++; try { navigator.vibrate && navigator.vibrate(T.goal && T.n % T.goal === 0 ? [80, 60, 80] : 12); } catch (e) { } if (T.goal && T.n % T.goal === 0) toast('أتممت ' + AR9(T.goal) + ' ✅'); save(); const c = b.querySelector('#tsc'); c.textContent = AR9(T.n); b.querySelector('b').textContent = AR9(T.tot); };
    b.querySelectorAll('.tsg').forEach(x => x.onclick = () => { T.goal = +x.dataset.g; save(); draw(); });
    b.querySelector('#tsr').onclick = () => { T.n = 0; save(); draw(); };
  };
  draw();
}

/* ---------- القبلة ---------- */
const KAABA = [21.4225, 39.8262];
export function qiblaBearing(la, lo) { const r = Math.PI / 180, p1 = la * r, p2 = KAABA[0] * r, dl = (KAABA[1] - lo) * r; return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / r + 360) % 360; }
function qibla({ place, S }) {
  const L = S.loc && S.loc.lat != null ? [S.loc.area || 'موقعي', S.loc.lat, S.loc.lng] : place(), q = qiblaBearing(L[1], L[2]);
  const ov = shell('🧭 اتجاه القبلة', `<div class="sm">من ${esc(L[0])}: القبلة <b>${AR9(Math.round(q))}°</b> من الشمال (باتجاه عقارب الساعة).</div>
  <div style="position:relative;width:240px;height:240px;margin:14px auto;border-radius:50%;border:4px solid #3a4d73;background:#16253f"><div id="qrs" style="position:absolute;inset:0;transition:transform .15s"><div style="position:absolute;top:4px;left:50%;transform:translateX(-50%);color:#ff6b6b;font-weight:bold">ش</div><div id="qar" style="position:absolute;left:50%;top:14px;width:0;height:0;border-left:12px solid transparent;border-right:12px solid transparent;border-bottom:100px solid #2e9e48;transform:translateX(-50%);transform-origin:50% 106px"><div style="position:absolute;top:30px;left:-9px;font-size:18px">🕋</div></div></div></div>
  <div class="sm" id="qst">⏳ جارٍ قراءة البوصلة… حرّك الجوال على شكل ٨ لو الدقة ضعيفة. الجوال لازم يكون مسطّح.</div>`);
  let got = false; const rs = ov.querySelector('#qrs'), ar = ov.querySelector('#qar');
  const on = e => {
    let h = e.webkitCompassHeading != null ? e.webkitCompassHeading : (e.alpha != null ? (360 - e.alpha) % 360 : null); if (h == null) return;
    got = true; rs.style.transform = `rotate(${-h}deg)`; ar.style.transform = `translateX(-50%) rotate(${q}deg)`;
    const d = Math.abs(((q - h + 540) % 360) - 180); ov.querySelector('#qst').textContent = d < 6 ? '✅ أنت متجه للقبلة' : 'لفّ الجوال لحد ما السهم الأخضر يبقى لفوق';
  };
  const evn = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  const go = () => window.addEventListener(evn, on, true);
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(go); else go(); } catch (e) { go(); }
  ar.style.transform = `translateX(-50%) rotate(${q}deg)`;
  setTimeout(() => { if (!got) ov.querySelector('#qst').textContent = 'البوصلة مش متاحة على الجهاز ده. اتجاه القبلة بالدرجات: ' + AR9(Math.round(q)) + '° من الشمال.'; }, 4000);
  ov._close = () => window.removeEventListener(evn, on, true);
}

/* ---------- التقويم الهجري والمناسبات ---------- */
const HP = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
const HN = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const hp = d => { const o = {}; HP.formatToParts(d).forEach(p => { if (p.type !== 'literal') o[p.type] = +p.value; }); return o; };
const OCC = [[1, 1, 'رأس السنة الهجرية'], [10, 1, 'يوم عاشوراء (صيامه سنّة)'], [9, 1, 'تاسوعاء (يُستحب صيامه مع عاشوراء)'], [12, 3, 'ذكرى مولد النبي ﷺ'], [27, 7, 'ذكرى الإسراء والمعراج'], [1, 9, 'أول رمضان'], [21, 9, 'بداية العشر الأواخر (ليلة القدر في الوتر منها)'], [27, 9, 'ليلة ٢٧ — يُرجى فيها ليلة القدر'], [1, 10, 'عيد الفطر'], [1, 12, 'بداية عشر ذي الحجة'], [9, 12, 'يوم عرفة (صيامه لغير الحاج سنّة)'], [10, 12, 'عيد الأضحى'], [11, 12, 'أول أيام التشريق'], [13, 12, 'آخر أيام التشريق']];
function hijri() {
  const now = new Date(), t = hp(now), out = [];
  for (let i = 0; i < 400 && out.length < 14; i++) {
    const d = new Date(now.getTime() + i * 864e5), h = hp(d);
    OCC.forEach(([dd, mm, n]) => { if (h.day === dd && h.month === mm) out.push([d, n, i]); });
    if (h.day >= 13 && h.day <= 15 && i < 45) { if (h.day === 13) out.push([d, 'أيام البيض (١٣–١٥) — صيامها سنّة', i]); }
  }
  out.sort((a, b) => a[2] - b[2]);
  shell('🗓 التقويم الهجري والمناسبات', `<div style="text-align:center;font-size:22px;margin:6px 0">${HN.format(now)}</div><div class="sm" style="text-align:center">${now.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
  <div class="sm" style="margin:10px 0 4px">⏭ المناسبات القادمة</div>${out.map(([d, n, i]) => `<div class="mgr"><b>${esc(n)}</b><br><small>${HN.format(d)} • ${d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })} • ${i === 0 ? 'النهارده' : 'بعد ' + AR9(i) + ' يوم'}</small></div>`).join('')}
  <div class="sm" style="margin-top:6px">التاريخ الهجري محسوب بتقويم أم القرى؛ قد يختلف يومًا عن الرؤية الشرعية.</div>`);
}

/* ---------- الأحاديث ---------- */
async function hadith() {
  const ov = shell('📜 الأحاديث', '<div class="sm">⏳ جارٍ التحميل…</div>'); await load('hadith.js'); const H = window.HADITH; if (!H) { ov.querySelector('#islb').innerHTML = 'تعذّر تحميل الأحاديث'; return; }
  let k = 'n', q = '';
  const draw = () => {
    const L = H[k][1].filter(h => h[0] > 0 && (!q || h[1].replace(/[ً-ْٰ]/g, '').includes(q.replace(/[ً-ْٰ]/g, ''))));
    ov.querySelector('#islb').innerHTML = `<div style="display:flex;gap:6px"><button data-k="n" style="${k === 'n' ? 'background:#14806d' : ''}">الأربعون النووية</button><button data-k="q" style="${k === 'q' ? 'background:#14806d' : ''}">الأربعون القدسية</button></div><input id="hq" value="${esc(q)}" placeholder="🔎 ابحث في نص الحديث" style="width:100%;margin:8px 0;padding:10px;border-radius:10px;background:#1c2a44;color:#fff;border:1px solid #3a4d73"><div class="sm">${AR9(L.length)} حديث</div>${L.slice(0, 60).map(h => `<div class="mgr"><b>${AR9(h[0])}</b> ${esc(h[1]).replace(/\[رقم:[^\]]*\]/g, '')}</div>`).join('')}<div class="sm" style="margin-top:6px">المصدر: مشروع hadith-api المفتوح (الأربعين النووية والقدسية) — مخزّن أوفلاين.</div>`;
    ov.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { k = x.dataset.k; draw(); });
    const i = ov.querySelector('#hq'); i.oninput = e => { q = e.target.value; clearTimeout(i._t); i._t = setTimeout(() => { draw(); const n = ov.querySelector('#hq'); n.focus(); n.setSelectionRange(q.length, q.length); }, 350); };
  };
  draw();
}

/* ---------- تفسير الصفحة + استماع ---------- */
export async function tafsirOpen(pg) {
  const ov = shell('📖 التفسير الميسر • ص ' + AR9(pg), '<div class="sm">⏳ جارٍ التحميل…</div>'); await Promise.all([load('pgmap.js'), load('tafsir.js')]);
  const P = (window.PGMAP || [])[pg - 1] || [], T = window.TAFSIR || {};
  ov.querySelector('#islb').innerHTML = P.map(([s, a]) => T[s] && T[s][a] ? `<div class="mgr"><b>﴿ ${AR9(a)} ﴾ سورة ${AR9(s)}</b><br>${esc(T[s][a])}</div>` : '').join('') + '<div class="sm" style="margin-top:6px">بعض الآيات يُفسَّر عدد منها معًا تحت أولها. المصدر: التفسير الميسر (مجمع الملك فهد) — مخزّن أوفلاين.</div>';
}
const REC = [['Abdul_Basit_Murattal_192kbps', 'عبد الباسط عبد الصمد (مرتّل)'], ['Husary_128kbps', 'محمود خليل الحصري'], ['Minshawy_Murattal_128kbps', 'محمد صديق المنشاوي'], ['Abdurrahmaan_As-Sudais_192kbps', 'عبد الرحمن السديس'], ['Maher_AlMuaiqly_128kbps', 'ماهر المعيقلي'], ['Abu_Bakr_Ash-Shaatree_128kbps', 'أبو بكر الشاطري']];
export async function listenOpen(pg, { S, save }) {
  const ov = shell('🔊 استماع • ص ' + AR9(pg), '<div class="sm">⏳…</div>'); await load('pgmap.js');
  const P = (window.PGMAP || [])[pg - 1] || []; let rec = S.set.rec || REC[0][0], rep = S.set.rrep || 1, i = 0, c = 0; const au = new Audio();
  const url = ([s, a]) => `https://everyayah.com/data/${rec}/${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
  const play = () => { au.src = url(P[i]); au.play().catch(() => { ov.querySelector('#lst').textContent = '⚠️ محتاج إنترنت للاستماع.'; }); ov.querySelector('#lst').textContent = `آية ${AR9(P[i][1])} من سورة ${AR9(P[i][0])} (${AR9(i + 1)}/${AR9(P.length)})`; };
  au.onended = () => { c++; if (c < rep) return play(); c = 0; i++; if (i < P.length) play(); else ov.querySelector('#lst').textContent = '✅ انتهت الصفحة'; };
  ov.querySelector('#islb').innerHTML = `<select id="lrc" style="width:100%">${REC.map(r => `<option value="${r[0]}" ${r[0] === rec ? 'selected' : ''}>${r[1]}</option>`).join('')}</select><div class="sm" style="margin:8px 0">تكرار كل آية: <select id="lrp">${[1, 2, 3, 5, 10].map(n => `<option ${n === rep ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div style="display:flex;gap:8px"><button class="big" id="lpl" style="flex:1;background:#14806d">▶️ ابدأ</button><button id="lps">⏹ إيقاف</button></div><div class="sm" id="lst" style="margin-top:8px"></div><div class="sm">الصوت يُبثّ من الإنترنت (everyayah.com) ويتوقف بإغلاق الشاشة أو هذه النافذة.</div>`;
  ov.querySelector('#lrc').onchange = e => { rec = e.target.value; S.set.rec = rec; save(); };
  ov.querySelector('#lrp').onchange = e => { rep = +e.target.value; S.set.rrep = rep; save(); };
  ov.querySelector('#lpl').onclick = () => { i = 0; c = 0; if (P.length) play(); };
  ov.querySelector('#lps').onclick = () => { au.pause(); };
  ov._close = () => { au.pause(); au.src = ''; };
}
export function openIslam(kind, ctx) { ({ tasbih, qibla, hijri, hadith }[kind] || (() => { }))(ctx); }
