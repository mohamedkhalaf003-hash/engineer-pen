/* تدقيق الحفظ: تسميع صوتي مباشر → مقارنة بنص صفحة المصحف → عدد الأخطاء */
import { SpeechRecognition as SR } from '@capacitor-community/speech-recognition';
import { Capacitor } from '@capacitor/core';
import { TJ, rulesOf } from './tajweed.js';
const AR9 = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const norm = w => w.replace(/<[^>]+>/g, '').replace(/[ؐ-ًؚ-ٰٟۖ-ۭـࣰ-ࣿ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^ء-ي]/g, '');
function lev(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
const sim = (a, b) => !a.length && !b.length ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length);
/* محاذاة كلمة بكلمة: ok / bad (قلت غيرها) / miss (نسيت) / extra (زيادة) */
export function compare(exp, heardTxt) {
  const E = exp.map(norm), H = heardTxt.split(/\s+/).map(norm).filter(Boolean), n = E.length, m = H.length;
  const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0)), P = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) { D[i][0] = i; P[i][0] = 1; } for (let j = 1; j <= m; j++) { D[0][j] = j; P[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const s = sim(E[i - 1], H[j - 1]), c = s >= .7 ? 0 : 1, a = D[i - 1][j - 1] + c, b = D[i - 1][j] + 1, d = D[i][j - 1] + 1, mn = Math.min(a, b, d);
    D[i][j] = mn; P[i][j] = mn === a ? (c ? 3 : 0) : mn === b ? 1 : 2;
  }
  const st = new Array(n).fill('miss'), hv = new Array(n).fill(''); let extra = 0, i = n, j = m;
  while (i > 0 || j > 0) { const p = i > 0 && j > 0 ? P[i][j] : i > 0 ? 1 : 2; if (p === 0) { st[i - 1] = 'ok'; i--; j--; } else if (p === 3) { st[i - 1] = 'bad'; hv[i - 1] = H[j - 1]; i--; j--; } else if (p === 1) { i--; } else { extra++; j--; } }
  const ok = st.filter(x => x === 'ok').length, bad = st.filter(x => x === 'bad').length, miss = st.filter(x => x === 'miss').length;
  return { st, hv, ok, bad, miss, extra, err: bad + miss + extra, n, acc: n ? Math.round(100 * ok / n) : 0 };
}
export function wordsOf(MUSHAF, pg, from, to) {
  const out = []; MUSHAF.p[pg - 1][1].forEach((l, i) => { if (l[0] !== 'w' || i + 1 < from || i + 1 > to) return; l[1].forEach(w => { if (!/^[۝۞]/.test(w) && norm(w)) out.push(w); }); }); return out;
}
export function hifzOpen({ pg, MUSHAF, S, save, toast, after }) {
  const nat = Capacitor.isNativePlatform(), WSR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let from = 1, to = 15, txt = '', part = '', rec = false, web = null, res = null;
  const ov = document.createElement('div'); ov.id = 'hfz'; document.body.appendChild(ov);
  const close = async () => { rec = false; try { if (nat) await SR.stop(); else if (web) web.stop(); } catch (e) { } ov.remove(); after && after(); };
  function view() {
    const ws = wordsOf(MUSHAF, pg, from, to);
    ov.innerHTML = `<div class="hz"><div class="hzh"><b>🎙 تدقيق الحفظ — صفحة ${AR9(pg)}</b><button id="hzx">✕</button></div>
    <div class="hzr"><label>من سطر <select id="hzf">${Array.from({ length: 15 }, (_, i) => `<option ${i + 1 === from ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><label>إلى سطر <select id="hzt">${Array.from({ length: 15 }, (_, i) => `<option ${i + 1 === to ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><small>${AR9(ws.length)} كلمة</small></div>
    <div class="sm">اقرأ من حفظك بصوت واضح بدون ما تفتح المصحف، وبعدها اضغط «انتهيت». هيتقارن بنص الصفحة ويتحسب لك عدد الأخطاء. النتيجة تقدير لأن التعرف على الصوت مش مضمون 100%.</div>
    <div class="hzb">${rec ? '<button class="big r" id="hzs">⏹ انتهيت</button>' : '<button class="big" id="hzr">🎙 ابدأ التسميع</button>'}<button id="hzw">✍ اكتب بدل الصوت</button></div>
    <div class="hzt" id="hzlive">${rec ? '🔴 بسمعك… ' + (txt + ' ' + part).trim().slice(-160) : ''}</div>
    ${res ? result(ws) : ''}</div>`;
    ov.querySelector('#hzx').onclick = close;
    ov.querySelector('#hzf').onchange = e => { from = +e.target.value; if (to < from) to = from; view(); };
    ov.querySelector('#hzt').onchange = e => { to = +e.target.value; if (from > to) from = to; view(); };
    const b = ov.querySelector('#hzr'); if (b) b.onclick = start;
    const s = ov.querySelector('#hzs'); if (s) s.onclick = stop;
    ov.querySelector('#hzw').onclick = () => { const t = prompt('اكتب اللي حفظته (كلمات مفصولة بمسافات):'); if (t) { txt = t; part = ''; finish(); } };
  }
  function result(ws) {
    const r = res, hist = (S.set.hifz = S.set.hifz || []);
    return `<div class="hzres"><div class="hzs"><div><b>${AR9(r.err)}</b><span>مجموع الأخطاء</span></div><div><b>${AR9(r.acc)}٪</b><span>الدقة</span></div><div><b>${AR9(r.miss)}</b><span>نسيتها</span></div><div><b>${AR9(r.bad)}</b><span>غيّرتها</span></div><div><b>${AR9(r.extra)}</b><span>زيادة</span></div></div>
    <div class="hzw">${ws.map((w, i) => `<span class="w-${r.st[i]}">${w.replace(/<[^>]+>/g, '')}</span>`).join(' ')}</div>
    ${r.st.some(x => x !== 'ok') ? `<div class="sm" style="margin-top:8px"><b>📋 كلمات تراجعها (${AR9(r.err)} خطأ):</b></div>${r.st.map((x, i) => { if (x === 'ok') return ''; const rs = [...new Set(rulesOf(ws[i]).map(q => TJ[q.k].n))]; const w = ws[i].replace(/<[^>]+>/g, ''); return `<div class="mgr"><b>${w}</b> — ${x === 'bad' ? 'قلت «' + r.hv[i] + '» بدلها' : 'نسيتها / ما اتسمعتش'}${rs.length ? `<span class="tjn">حكم فيها: ${rs.join('، ')} — راجعه في 📚 الصفحة</span>` : ''}</div>`; }).join('')}` : ''}
    <div class="sm"><span class="w-ok">أخضر</span> صح • <span class="w-bad">أحمر</span> غلط (قلت غيرها) • <span class="w-miss">برتقالي</span> نسيتها</div>
    ${r.st.some(x => x === 'bad') ? `<div class="sm">قلت بدل: ${r.st.map((x, i) => x === 'bad' ? `«${ws[i].replace(/<[^>]+>/g, '')}» ← «${r.hv[i]}»` : '').filter(Boolean).slice(0, 12).join(' • ')}</div>` : ''}
    <button class="big" id="hzl" ${S.set.hzSaved === r.t ? 'disabled' : ''}>💾 سجّل النتيجة عندي</button></div>`;
  }
  function finish() {
    rec = false; const ws = wordsOf(MUSHAF, pg, from, to); res = compare(ws, (txt + ' ' + part).trim()); res.t = Date.now(); view();
    const l = ov.querySelector('#hzl'); if (l) l.onclick = () => { (S.set.hifz = S.set.hifz || []).unshift({ pg, from, to, err: res.err, acc: res.acc, n: res.n, t: res.t }); S.set.hifz = S.set.hifz.slice(0, 60); S.set.hzSaved = res.t; save(); toast('اتسجّلت: ' + res.err + ' خطأ'); view(); };
  }
  async function start() {
    res = null; txt = ''; part = '';
    if (nat) {
      try { const p = await SR.requestPermissions(); if (p.speechRecognition !== 'granted') return toast('محتاج إذن الميكروفون'); const av = await SR.available(); if (!av.available) return toast('التعرف على الصوت مش متاح على الجهاز ده'); } catch (e) { return toast('مش قادر أفتح الميكروفون'); }
      rec = true; view();
      await SR.removeAllListeners(); SR.addListener('partialResults', d => { part = (d.matches && d.matches[0]) || ''; const el = ov.querySelector('#hzlive'); if (el) el.textContent = '🔴 بسمعك… ' + (txt + ' ' + part).trim().slice(-160); });
      const loop = async () => { while (rec) { try { part = ''; await SR.start({ language: 'ar-SA', maxResults: 1, partialResults: true, popup: false }); } catch (e) { if (rec) await new Promise(r => setTimeout(r, 400)); } if (part) { txt += ' ' + part; part = ''; } if (rec) await new Promise(r => setTimeout(r, 150)); } };
      SR.addListener('listeningState', d => { if (d.status === 'stopped' && part) { txt += ' ' + part; part = ''; } });
      loop();
    } else if (WSR) {
      web = new WSR(); web.lang = 'ar-SA'; web.continuous = true; web.interimResults = true; rec = true;
      web.onresult = e => { let f = '', i = ''; for (let k = 0; k < e.results.length; k++) (e.results[k].isFinal ? (f += ' ' + e.results[k][0].transcript) : (i += ' ' + e.results[k][0].transcript)); txt = f; part = i; const el = ov.querySelector('#hzlive'); if (el) el.textContent = '🔴 بسمعك… ' + (txt + ' ' + part).trim().slice(-160); };
      web.onend = () => { if (rec) { try { web.start(); } catch (e) { } } }; web.onerror = e => { if (e.error === 'not-allowed') { rec = false; toast('الميكروفون مقفول'); view(); } };
      try { web.start(); view(); } catch (e) { toast('تعذّر تشغيل الميكروفون'); }
    } else toast('التعرف على الصوت مش متاح هنا — استخدم «اكتب بدل الصوت» أو جرّب من الجوال');
  }
  async function stop() { rec = false; try { if (nat) await SR.stop(); else if (web) web.stop(); } catch (e) { } setTimeout(finish, 600); }
  view();
}
