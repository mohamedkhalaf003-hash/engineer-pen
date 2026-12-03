import HERO from './hero.js';
export const DHK = ['سبحان الله', 'الحمد لله', 'لا إله إلا الله', 'الله أكبر', 'سبحان الله وبحمده، سبحان الله العظيم', 'لا حول ولا قوة إلا بالله', 'أستغفر الله وأتوب إليه', 'اللهم صلِّ وسلِّم على نبينا محمد', 'سبحان الله والحمد لله ولا إله إلا الله والله أكبر', 'حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم', 'لا إله إلا أنت سبحانك إني كنت من الظالمين', 'اللهم إنك عفوٌّ تحب العفو فاعفُ عني', 'ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار', 'يا حيُّ يا قيوم برحمتك أستغيث', 'اللهم أعنّي على ذكرك وشكرك وحسن عبادتك', 'رضيتُ بالله رباً وبالإسلام ديناً وبمحمد صلى الله عليه وسلم نبياً', 'ربِّ اشرح لي صدري ويسِّر لي أمري'];
let i = Math.floor(Math.random() * DHK.length);
export const nextDhikr = () => (i = (i + 1) % DHK.length, DHK[i]);
export const curDhikr = () => DHK[i];
const D = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export function dateTxt() {
  const d = new Date(); let h = '';
  try { h = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(d).replace(/\s*هـ$/, '') + ' هـ'; } catch (e) { }
  return { day: D[d.getDay()], g: d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }), h };
}
export const dhikrCSS = `.dkb{display:flex;align-items:center;gap:12px;margin:12px 14px 0;padding:10px 12px;border-radius:18px;background:linear-gradient(135deg,#0e3b36,#14213d);color:#fff;border:1px solid #2c5f56;position:relative;z-index:1}
.dkb img{flex:none;width:64px;height:64px;border-radius:16px;object-fit:cover;object-position:50% 20%;border:2px solid #ffffff33}
.dkb .dx{flex:1;min-width:0}.dkb .dd{font-size:12px;color:#cfe9e4}.dkb .dd b{font-size:15px;color:#fff;margin-inline-end:6px}
.dkb .dz{font-family:KhHand,"Aref Ruqaa",serif;font-size:19px;line-height:1.6;margin-top:3px;color:#d9fff6;cursor:pointer}`;
export function dhikrBox() {
  const t = dateTxt();
  return `<div class="dkb"><img src="${HERO}" alt=""><div class="dx"><div class="dd"><b>${t.day}</b>${t.g} • ${t.h}</div><div class="dz" data-dk="1">${curDhikr()}</div></div></div>`;
}
export function dhikrBind(root) { root.querySelectorAll('[data-dk]').forEach(e => e.onclick = () => { e.textContent = nextDhikr(); }); }

{ const st = document.createElement('style'); st.textContent = dhikrCSS + `#splash .sdk{color:#d9fff6;font-family:KhHand,serif;font-size:24px;text-align:center;max-width:90vw;line-height:1.6}`; document.head.appendChild(st); }
