import HERO from './hero.js';
import DHK from './dhikr100.json';
export { DHK };
let i = Math.floor(Math.random() * DHK.length);
export const nextDhikr = () => (i = (i + 1) % DHK.length, DHK[i]);
export const curDhikr = () => DHK[i].t;
const D = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export function dateTxt() {
  const d = new Date(); let h = '';
  try { h = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(d).replace(/\s*هـ$/, '') + ' هـ'; } catch (e) { }
  return { day: D[d.getDay()], g: d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }), h };
}
export const dhikrCSS = `.dkb{display:flex;align-items:center;gap:12px;margin:12px 14px 0;padding:10px 12px;border-radius:18px;background:linear-gradient(135deg,#0e3b36,#14213d);color:#fff;border:1px solid #2c5f56;position:relative;z-index:1}
.dkb img{flex:none;width:64px;height:64px;border-radius:16px;object-fit:cover;object-position:50% 20%;border:2px solid #ffffff33}
.dkb .dx{flex:1;min-width:0}.dkb .dd{font-size:12px;color:#cfe9e4}.dkb .dd b{font-size:15px;color:#fff;margin-inline-end:6px}
.dka{display:flex;gap:8px;margin-top:6px}.dka button{background:#ffffff1f;border:1px solid #ffffff33;color:#d9fff6;border-radius:10px;min-width:38px;height:32px;font-size:16px;padding:0 10px}.dkb .ds{font-size:11px;color:#9fd9cf;margin-top:2px}.dkb .dz{font-family:KhHand,"Aref Ruqaa",serif;font-size:19px;line-height:1.6;margin-top:3px;color:#d9fff6;cursor:pointer}`;
const hist = [i]; let hp = 0;
export function dhikrGo(dir) {
  if (dir < 0) { if (hp > 0) { hp--; i = hist[hp]; } }
  else if (hp < hist.length - 1) { hp++; i = hist[hp]; }
  else { i = (i + 1) % DHK.length; hist.push(i); hp = hist.length - 1; if (hist.length > 300) { hist.shift(); hp--; } }
  return DHK[i];
}
export const dhikrPlain = t => String(t).replace(/^\(\(\s*/, '').replace(/\s*\)\)\.?$/, '').trim();
export async function dhikrCopy(btn) {
  const txt = dhikrPlain(DHK[i].t);
  try { await navigator.clipboard.writeText(txt); } catch (e) { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (x) { } a.remove(); }
  if (btn) { const o = btn.textContent; btn.textContent = '✓'; setTimeout(() => btn.textContent = o, 1200); }
}
export function dhikrBox() {
  const t = dateTxt();
  return `<div class="dkb"><img src="${HERO}" alt=""><div class="dx"><div class="dd"><b>${t.day}</b>${t.g} • ${t.h}</div><div class="dz" data-dk="1">${curDhikr()}</div><div class="ds">${DHK[i].s}</div><div class="dka"><button data-dkp="1" title="الذكر السابق">›</button><button data-dkn="1" title="الذكر التالي">‹</button><button data-dkc="1" title="نسخ الذكر">📋 نسخ</button></div></div></div>`;
}
let tm = 0;
export function dhikrBind(root) {
  const show = (e, dir) => { const d = dhikrGo(dir), b = e.closest('.dx'); e.style.opacity = 0; setTimeout(() => { e.textContent = d.t; e.style.fontSize = d.t.length > 120 ? '15px' : ''; const sEl = b && b.querySelector('.ds'); if (sEl) sEl.textContent = d.s; e.style.opacity = 1; }, 250); };
  root.querySelectorAll('[data-dk]').forEach(e => {
    e.style.transition = 'opacity .25s'; const box = e.closest('.dx');
    const restart = () => { clearInterval(tm); tm = setInterval(() => { if (!document.contains(e)) { clearInterval(tm); return; } show(e, 1); }, 6000); };
    e.onclick = () => { show(e, 1); restart(); };
    box.querySelector('[data-dkp]').onclick = () => { show(e, -1); restart(); };
    box.querySelector('[data-dkn]').onclick = () => { show(e, 1); restart(); };
    box.querySelector('[data-dkc]').onclick = ev => dhikrCopy(ev.currentTarget);
    restart();
  });
}

{ const st = document.createElement('style'); st.textContent = dhikrCSS + `#splash .sdk{color:#d9fff6;font-family:KhHand,serif;font-size:24px;text-align:center;max-width:90vw;line-height:1.6}`; document.head.appendChild(st); }
