import { isOwner } from '../common/owner.js';
const WHO = isOwner('pen') ? 'المهندس محمد خلف (مهندس كهرباء، الرياض)' : 'مستخدم التطبيق (مهندس)';
import arAr from '@fontsource/aref-ruqaa/files/aref-ruqaa-arabic-400-normal.woff2';
import arLa from '@fontsource/aref-ruqaa/files/aref-ruqaa-latin-400-normal.woff2';
import caLa from '@fontsource/caveat/files/caveat-latin-500-normal.woff2';

/* ---------- handwriting font (bundled, offline) ---------- */
const ff = document.createElement('style');
ff.textContent = `@font-face{font-family:KhHand;src:url(${arAr}) format('woff2');unicode-range:U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF}
@font-face{font-family:KhHand;src:url(${caLa}) format('woff2');unicode-range:U+0020-007E,U+00A0-00FF}`;
document.head.appendChild(ff);
export const FONT_H = '"KhHand","Noto Naskh Arabic",cursive';
export const FONT_T = 'Tahoma,"Noto Naskh Arabic","Segoe UI",Arial,sans-serif';
export const fontOf = (s, px) => s.f === 'h' ? `${px * 1.18}px ${FONT_H}` : `${px}px ${FONT_T}`;
export const fontsReady = Promise.all([document.fonts.load('24px KhHand', 'مرحبا'), document.fonts.load('24px KhHand', 'Hello')]).catch(() => { });

/* ---------- text measuring / wrapping (normalized to page width) ---------- */
const mc = document.createElement('canvas').getContext('2d'), MW = 1000;
const isAr = t => (t.match(/[؀-ۿ]/g) || []).length > (t.match(/[A-Za-z]/g) || []).length;
export function wrap(text, fs, maxW, f) {
  mc.font = fontOf({ f }, fs * MW);
  const out = [];
  String(text).split('\n').forEach(par => {
    let line = '';
    par.split(/\s+/).filter(Boolean).forEach(w => {
      const t = line ? line + ' ' + w : w;
      if (line && mc.measureText(t).width / MW > maxW) { out.push(line); line = w; } else line = t;
    });
    if (line) out.push(line);
  });
  return out.length ? out : [''];
}
// fills s.l (if lines given), s.w, s.h from fs; g is the page ({w,h} in pt)
export function fitText(g, s) {
  mc.font = fontOf(s, s.fs * MW);
  s.w = +Math.max(...s.l.map(l => mc.measureText(l).width / MW), .01).toFixed(4);
  s.h = +(s.l.length * s.fs * 1.25 * g.w / g.h).toFixed(4);
  return s;
}
export const makeText = (g, text, x, y, o = {}) => {
  const fs = o.fs || (o.f === 'h' ? .019 : .017);
  const s = { t: 'tx', c: o.c || '#e11d1d', f: o.f === 'h' ? 'h' : undefined, fs, r: isAr(text) ? 1 : 0, x, y, l: o.noWrap ? String(text).split('\n') : wrap(text, fs, o.maxW || .4, o.f) };
  return fitText(g, s);
};

/* ---------- storage ---------- */
import { PDFDocument } from 'pdf-lib';
import { dhikrBox, dhikrBind, dhikrCSS } from './dhikr.js';
import { dxfSummary, dwgInfo } from './dxf.js';
import { initCompany } from './company.js';
import { initRepoSync, hasLink, linkInfo, link as rsLink, unlink as rsUnlink } from './rsync.js';
export const REVIEW = typeof APP_MODE !== 'undefined' && APP_MODE === 'review';
const DT = typeof window !== 'undefined' ? window.desktop : null;
const SECS = ['ref', 'in', 'out', 'ipc', 'boq', 'drw', 'mat', 'rep'];
let RS = null, mirrored = new Set();
let api = null;
const D = { projects: [], files: {}, stamps: [], gone: {}, cfg: { key: '', model: 'claude-sonnet-5-5', style: 'typed', disc: 'both' } };
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const GROUPS = [['lighting', 'إنارة شوارع وشبكات جهد متوسط'], ['buildings', 'مشاريع مباني كهرباء'], ['private', 'مشاريع خاصة كهرباء وميكانيكا']];
const SEED = { lighting: ['بنيان نجد', 'الصندوق', 'موان', 'اشبيلية', 'تلال الوصيل'], buildings: ['مدن'], private: ['مستودع السلى', 'فيلا عوض', 'مسجد حريملاء', 'فيلا الكنانى'] };
const LAP = !(typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); /* لابتوب بس */
const GS = [['infra', 'البنية التحتية', '🛣'], ['bld', 'المباني', '🏢'], ['modon', 'مدن', '🏭'], ['cat', 'الكتالوجات والأسعار', '📒'], ['paper', 'الأوراق', '📄']];
const GALL = ['all', 'غير مصنّف', '🗂'];
const gname = g => ((GS.find(x => x[0] === g) || GALL)[1]);
const gcnt = g => D.projects.filter(p => (p.group || 'all') === g).length;
let noMir = false;
const save = skip => { const r = api.kvSet('pj:data', D); if (!skip && RS) RS.soon(); return r; };
const bury = id => { D.gone[id] = Date.now(); };
async function load() {
  const d = await api.kvGet('pj:data');
  if (d && d.projects) Object.assign(D, d, { cfg: Object.assign({}, D.cfg, d.cfg) });
  else if (false) { GROUPS.forEach(([g]) => SEED[g].forEach((n, i) => D.projects.push({ id: 's_' + g + i, name: n, group: g }))); await save(); }
  D.gone = D.gone || {}; D.projects.forEach(p => { const F = D.files[p.id] = D.files[p.id] || {}; SECS.forEach(k => { F[k] = F[k] || []; }); });
  /* لابتوب: ابدأ فاضي — شيل أسماء المشاريع الفاضية والمجموعات الجاهزة */
  if (LAP && !(await api.kvGet('pj:blank5'))) { D.projects = D.projects.filter(p => SECS.some(k => D.files[p.id][k].length)); D.projects.forEach(p => { p.group = 'all'; }); await api.kvSet('pj:blank5', 1); await save(true); }
  /* مرة واحدة (لابتوب وجوال): شيل كل المشاريع والفولدرات القديمة، وتبدأ تضيف الحديثة بنفسك */
  if (!(await api.kvGet('pj:wipe6'))) {
    for (const p of D.projects) { const F = D.files[p.id] || {}; for (const k of SECS) for (const f of F[k] || []) { await api.kvSet('pjf:' + f.id, null); bury(f.id); } bury(p.id); }
    D.projects = []; D.files = {}; await api.kvSet('pj:mir', []); await api.kvSet('pj:wipe6', 1); await save();
  }
  /* مرة واحدة (طلب صريح 8 ديسمبر): امسح كل المشاريع القديمة وابدأ الأقسام فاضية */
  if (!(await api.kvGet('pj:wipe7'))) {
    for (const p of D.projects) { const F = D.files[p.id] || {}; for (const k of SECS) for (const f of F[k] || []) { await api.kvSet('pjf:' + f.id, null); bury(f.id); } bury(p.id); }
    D.projects = []; D.files = {}; await api.kvSet('pj:mir', []); await api.kvSet('pj:wipe7', 1); await save();
  }
  mirrored = new Set((await api.kvGet('pj:mir')) || []);
  /* تحديث لمرة واحدة (مراجعة مشاريع بس): مسح كل الملفات المرفوعة وإبقاء أسماء المشاريع */
  /* تنظيف لمرة واحدة: شيل كل الملفات اللي دخلت بالفحص التلقائي (من البرنامج بس، الملفات على الجهاز زي ما هي) */
  if (REVIEW && !(await api.kvGet('pj:clean4'))) {
    const gone = []; for (const p of D.projects) for (const k of SECS) { for (const f of D.files[p.id][k]) { gone.push(p.name + '/' + k + '/' + f.name); await api.kvSet('pjf:' + f.id, null); bury(f.id); } D.files[p.id][k] = []; }
    mirrored = new Set(); await api.kvSet('pj:mir', []); await api.kvSet('pj:removed4', gone.slice(0, 5000)); await api.kvSet('pj:clean4', 1); await api.kvSet('pj:data', D);
  }
  if (REVIEW && !(await api.kvGet('pj:wipe3'))) {
    for (const p of D.projects) for (const k of SECS) { for (const f of D.files[p.id][k]) { await api.kvSet('pjf:' + f.id, null); bury(f.id); } D.files[p.id][k] = []; }
    mirrored = new Set(); await api.kvSet('pj:mir', []); await api.kvSet('pj:wipe3', 1); await api.kvSet('pj:data', D);
  }
}
const isPdf = f => /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name);
const sizeTxt = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b64 = u8 => { let s = ''; const C = 0x8000; for (let i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); };
const dirOf = rel => { const a = String(rel || '').split(/[\\/]+/).filter(Boolean); a.pop(); return a.join('/'); };
async function addFile(pid, sec, f, dir, fp) { return addBytes(pid, sec, f.name, await f.arrayBuffer(), f.type, dir == null ? dirOf(f.webkitRelativePath) : dir, fp); }
async function addBytes(pid, sec, name, bytes, ftype, dir, fp) {
  const id = uid(), f = { name, type: ftype };
  await api.kvSet('pjf:' + id, bytes);
  D.files[pid][sec].push({ id, name: f.name, size: bytes.byteLength, type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : ''), t: Date.now(), ...(dir ? { p: dir } : {}), ...(fp != null ? { fp } : {}) });
  mirrorOne(pid, sec, f.name, id, bytes, dir, fp);
}
export async function addOutput(pid, name, u8, sec = 'out') {
  const id = uid(); await api.kvSet('pjf:' + id, u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
  const L = D.files[pid][sec], i = L.findIndex(x => x.name === name);
  if (i >= 0) { api.kvSet('pjf:' + L[i].id, null); bury(L[i].id); L.splice(i, 1); }
  L.push({ id, name, size: u8.byteLength, type: 'application/pdf', t: Date.now() }); await save();
  mirrorOne(pid, sec, name, id, u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
}

/* ---------- stamps & signatures ---------- */
const stampCache = {};
export function stampImg(sid, onload) {
  const c = stampCache[sid]; if (c) return c.complete ? c : (onload && (c.onload = onload), null);
  const s = D.stamps.find(x => x.id === sid); if (!s) return null;
  const im = new Image(); stampCache[sid] = im; im.onload = () => onload && onload(); im.src = s.png; return im.complete ? im : null;
}
export const stampData = sid => (D.stamps.find(x => x.id === sid) || {}).png;
async function addStamp(file) {
  const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode();
  const k = Math.min(1, 700 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), a = d.data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < a.length; i += 4) {
    const m = Math.min(a[i], a[i + 1], a[i + 2]), al = Math.max(0, Math.min(255, (255 - m) * 1.6 - 20)) * (a[i + 3] / 255);
    a[i + 3] = al;
    if (al > 40) { const p = i / 4, px = p % w, py = (p / w) | 0; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  }
  x.putImageData(d, 0, 0); URL.revokeObjectURL(url);
  if (x1 <= x0 || y1 <= y0) throw new Error('الصورة فاضية');
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, o = document.createElement('canvas'); o.width = cw; o.height = ch; o.getContext('2d').drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
  D.stamps.push({ id: uid(), name: file.name.replace(/\.[^.]+$/, ''), png: o.toDataURL('image/png'), ar: ch / cw }); await save();
}

/* ---------- UI helpers ---------- */
let root;
function css() {
  const st = document.createElement('style');
  st.textContent = `#pj{position:fixed;inset:0;z-index:800;background:#0b1220;color:#fff;display:flex;flex-direction:column;direction:rtl;font-family:system-ui,"Segoe UI",Tahoma,sans-serif}
html.native #pj{padding-top:max(env(safe-area-inset-top),40px);padding-bottom:max(env(safe-area-inset-bottom),20px)}
#pj[hidden]{display:none}
#pj .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#162033;border-bottom:1px solid #2b3a55}
#pj .hd h2{flex:1;margin:0;font-size:18px}
#pj button{border:0;border-radius:12px;background:#2a3a57;color:#fff;padding:10px 14px;font-size:15px;font-weight:700}
#pj button.g{background:#0f766e}#pj button.b{background:#2563eb}#pj button.r{background:#9f1239}
#pj .bd{flex:1;overflow:auto;padding:12px}
#pj h3{margin:14px 2px 8px;color:#7dd3c8;font-size:14px}
#pj .gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
#pj .pt{position:relative;display:flex}#pj .pt>button{flex:1;padding-left:34px!important;padding-right:10px!important}#pj .pf{position:absolute;top:4px;left:4px;font-style:normal;font-size:16px;padding:4px 6px;border-radius:8px;background:#e2e8f0;opacity:.7;cursor:pointer}#pj .pf.on{background:#0f766e;opacity:1}
#pj .gr button{padding:16px 8px;font-size:16px;background:#1e2d47;border:1px solid #2b3a55}
#pj .tb{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}#pj .tb button{flex:1 1 30%;padding:10px 6px;font-size:14px}#pj .tb button.on{background:#2563eb}
#pj .rw{display:flex;align-items:center;gap:6px;background:#162033;border:1px solid #2b3a55;border-radius:12px;padding:8px 10px;margin-bottom:8px}
#pj .rw span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#pj .rw small{color:#93a3bf;font-size:11px}
#pj .rw button{padding:7px 10px;font-size:13px}
#pj input[type=text],#pj input[type=password],#pj textarea,#pj select{width:100%;background:#0b1220;color:#fff;border:1px solid #34476a;border-radius:10px;padding:10px;font-size:15px;margin:4px 0 10px;font-family:inherit}
#pj .sm{color:#93a3bf;font-size:12px;margin:2px 0 8px;line-height:1.6}
#pj .st{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}
#pj .st div{background:#fff;border-radius:10px;padding:6px;text-align:center;color:#000;font-size:12px}#pj .st img{max-width:100%;max-height:70px;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/12px 12px}
#pjm{position:fixed;inset:0;z-index:900;background:#000a;display:flex;align-items:center;justify-content:center;padding:14px}
#pjm .bx{background:#162033;border:1px solid #2b3a55;border-radius:16px;padding:16px;width:min(520px,100%);max-height:92vh;overflow:auto;color:#fff;direction:rtl}
#pjm button{border:0;border-radius:12px;background:#2a3a57;color:#fff;padding:11px 16px;font-size:15px;font-weight:700;margin:2px}
#pjm button.g{background:#0f766e}
#pj .cr{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:8px 0;font-size:13px}#pj .cr button{background:#ece7da;border-radius:999px;padding:6px 10px;font-size:13px}#pj .cr span{color:#9a917a}#pj .fo{display:block;width:100%;text-align:right;background:#fff;border:1px solid #e8e2d4;border-right:5px solid #14b8a6;border-radius:16px;padding:13px 14px;margin:6px 0;font-size:15px;font-weight:700;color:#1b2430}#pj .fo small{color:#8a91a1}#pj .fo.up{border-right-color:#94a3b8;background:#f1ede3}
#pj details.fd{margin:6px 0}#pj details.fd>summary{cursor:pointer;list-style:none;background:#e9e4d6;color:#3b3526;border-radius:14px;padding:10px 12px;font-weight:700;font-size:14px}#pj details.fd>summary::-webkit-details-marker{display:none}#pj details.fd>summary small{color:#8a7f66;font-weight:600}#pj .fi{margin:6px 14px 0 0;padding-right:8px;border-right:2px solid #d9d2bd}
#pjm label{display:block;font-size:13px;color:#9fb3c8;margin-top:8px}
#pjm select,#pjm textarea,#pjm input{width:100%;background:#0b1220;color:#fff;border:1px solid #34476a;border-radius:10px;padding:10px;font-size:15px;margin:4px 0;font-family:inherit}
#pjm .st{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}#pjm .st div{background:#fff;border-radius:10px;padding:6px;text-align:center;color:#000;font-size:12px;cursor:pointer}#pjm .st img{max-width:100%;max-height:70px}`;
  if (REVIEW) st.textContent += `
#pj{background:#eef1f6;color:#0f172a}
#pj .hd{background:#fff;border-bottom:1px solid #d5dbe6}
#pj button{background:#e2e8f0;color:#0f172a}
#pj button.g{background:#0f766e;color:#fff}#pj button.b{background:#2563eb;color:#fff}#pj button.r{background:#be123c;color:#fff}
#pj h3{color:#0f766e}
#pj .gr button{background:#fff;border:1px solid #d5dbe6;box-shadow:0 1px 2px #0001}
#pj .gr button.g{background:#0f766e;border-color:#0f766e;color:#fff}
#pj .tb button.on{background:#2563eb;color:#fff}
#pj .rw{background:#fff;border-color:#d5dbe6}#pj .rw small,#pj .sm{color:#64748b}
#pj input[type=text],#pj input[type=password],#pj textarea,#pj select{background:#fff;color:#0f172a;border-color:#cbd5e1}
#pjm .bx{background:#fff;border-color:#d5dbe6;color:#0f172a}
#pjm button{background:#e2e8f0;color:#0f172a}#pjm button.g{background:#0f766e;color:#fff}
#pjm label{color:#475569}
#pjm select,#pjm textarea,#pjm input{background:#fff;color:#0f172a;border-color:#cbd5e1}
#pjm .sm{color:#64748b}
/* ===== تصميم جديد: «ورق الرسم» ===== */
#pj{background:#f6f3ec;color:#1b2430;font-family:"Segoe UI",Tahoma,system-ui,sans-serif}
#pj .hd{background:linear-gradient(135deg,#14213d,#1f3a68);color:#fff;border:0;padding:14px 14px 16px;border-radius:0 0 22px 22px;box-shadow:0 6px 18px #14213d33;position:relative;z-index:2}
#pj .hd h2{font-size:20px;letter-spacing:.2px}
#pj .hd button{background:#ffffff1f;color:#fff;border-radius:14px;padding:9px 12px;font-size:14px}
#pj .hd button.b{background:#f59e0b;color:#1b1204}
#pj .hd button.r{background:#e11d4888}
#pj .hero{display:flex;gap:10px;margin:-10px 14px 0;padding-top:20px;position:relative;z-index:1}
#pj .hero div{flex:1;background:#fff;border-radius:16px;padding:10px 12px;display:flex;align-items:baseline;gap:8px;box-shadow:0 2px 8px #1b24300f;border:1px solid #e8e2d4}
#pj .hero b{font-size:24px;color:#1f3a68}#pj .hero span{color:#7a8294;font-size:13px}
#pj .bd{padding:14px}
#pj .dkb{margin-top:12px}
#pj h3{display:flex;align-items:center;gap:8px;margin:20px 2px 10px;font-size:15px;color:#1b2430}
#pj h3::before{content:"";width:6px;height:18px;border-radius:4px;background:#f59e0b}
#pj h3.g-buildings::before{background:#3b82f6}#pj h3.g-private::before{background:#14b8a6}
#pj .gr{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
#pj .pt>button{background:#fff;border:1px solid #e8e2d4;box-shadow:0 2px 8px #1b24300d;border-radius:18px;padding:12px 12px!important;display:flex;align-items:center;gap:10px;text-align:right;color:#1b2430}
#pj .pt .bg{width:38px;height:38px;border-radius:12px;background:#fef3c7;color:#b45309;display:grid;place-items:center;font-size:17px;flex:none}
#pj .gr.g-buildings .pt .bg{background:#dbeafe;color:#1d4ed8}#pj .gr.g-private .pt .bg{background:#ccfbf1;color:#0f766e}
#pj .pt .nm{display:flex;flex-direction:column;min-width:0;font-size:15px;line-height:1.35}
#pj .pt .nm small{color:#8a91a1;font-size:11px;font-weight:600}
#pj .pf{top:8px!important;left:8px!important;background:#f6f3ec;border-radius:8px;padding:2px 5px!important}#pj .pf[data-mv]{left:auto!important;right:8px!important}#pj .pt>button{padding-right:34px!important}
#pj .gr>button.g{background:transparent;border:2px dashed #cfc7b4;color:#7a6f55;border-radius:18px;box-shadow:none}
#pj .tb{flex-wrap:nowrap;overflow-x:auto;gap:8px;padding-bottom:6px;scrollbar-width:none}
#pj .tb button{flex:0 0 auto;border-radius:999px;background:#fff;border:1px solid #e8e2d4;padding:9px 14px;font-size:13px;color:#4b5563;white-space:nowrap}
#pj .tb button.on{background:#14213d;color:#fff;border-color:#14213d}
#pj .rw{background:#fff;border:1px solid #e8e2d4;border-radius:16px;border-right:5px solid #f59e0b;padding:10px 12px;box-shadow:0 1px 6px #1b24300a}
#pj .rw button{border-radius:12px;background:#f1ede3}
#pj .rw button.b{background:#1f3a68;color:#fff}#pj .rw button.r{background:#fde2e7;color:#be123c}
#pj button.g{background:#0f766e}
#pj>.bd>button,#pj .bd>button.b,#pj .bd>button.g{border-radius:16px;padding:14px;font-size:16px;box-shadow:0 4px 12px #14213d22}
#pj input[type=text],#pj input[type=password],#pj textarea,#pj select{border-radius:14px;border-color:#ddd5c3;background:#fffdf8}
#pjm .bx{border-radius:22px;background:#fffdf8;border-color:#e8e2d4}
/* ===== «مشاريعي» — بطاقات ملوّنة ===== */
@keyframes pjUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
#pj{background:radial-gradient(700px 300px at 100% 0,#14b8a626,transparent 70%),radial-gradient(600px 300px at 0 40%,#f59e0b1f,transparent 70%),repeating-linear-gradient(0deg,#1b24300a 0 1px,transparent 1px 28px),repeating-linear-gradient(90deg,#1b24300a 0 1px,transparent 1px 28px),#f6f3ec}
#pj .hd{background:linear-gradient(135deg,#0b3b4a,#0f766e 60%,#14b8a6);box-shadow:0 10px 26px #0f766e44}
#pj .hd h2{font-size:22px;font-weight:900;letter-spacing:.3px}
#pj .hero div{background:linear-gradient(160deg,#fff,#fffaf0);border:1px solid #f1e7cf;box-shadow:0 6px 16px #1b24300f}
#pj .hero b{font-size:30px;font-weight:900;background:linear-gradient(135deg,#0f766e,#f59e0b);-webkit-background-clip:text;background-clip:text;color:transparent}
#pj #pjq{border-radius:999px;padding:12px 16px;background:#fff;border:1px solid #e8e2d4;box-shadow:0 4px 12px #1b24300a;margin-bottom:12px}
#pj .gr .pt{animation:pjUp .35s ease both}
#pj .pt>button{position:relative;overflow:hidden;border-radius:20px;padding:14px 14px!important;border:1px solid #ece4d0;box-shadow:0 8px 20px #1b24300f;transition:transform .15s}
#pj .pt>button:active{transform:scale(.97)}
#pj .pt>button::before{content:"";position:absolute;top:0;bottom:0;right:0;width:6px;background:var(--pc,#0f766e)}
#pj .gr .pt:nth-child(6n+1){--pc:#0f766e;--pb:#ccfbf1}#pj .gr .pt:nth-child(6n+2){--pc:#f59e0b;--pb:#fef3c7}#pj .gr .pt:nth-child(6n+3){--pc:#6366f1;--pb:#e0e7ff}
#pj .gr .pt:nth-child(6n+4){--pc:#ec4899;--pb:#fce7f3}#pj .gr .pt:nth-child(6n+5){--pc:#0ea5e9;--pb:#e0f2fe}#pj .gr .pt:nth-child(6n+6){--pc:#84cc16;--pb:#ecfccb}
#pj .pt .bg{background:var(--pb,#ccfbf1)!important;color:var(--pc,#0f766e)!important;width:44px;height:44px;border-radius:14px;font-size:20px;font-weight:900}
#pj .pt .nm{font-weight:800}
#pj .empty{text-align:center;padding:34px 18px;margin:8px 0;border:2px dashed #cfc7b4;border-radius:24px;background:#fffdf8aa;color:#5b5441;animation:pjUp .4s ease both}
#pj .eic{font-size:54px;line-height:1;margin-bottom:8px;filter:drop-shadow(0 6px 10px #0002)}
#pj #pjdz{border:0!important;border-radius:22px!important;background:linear-gradient(135deg,#0f766e,#14b8a6 55%,#f59e0b)!important;color:#fff!important;box-shadow:0 12px 28px #0f766e44;padding:18px!important}
#pj #pjdz *{color:#fff!important}
#pj #pjdz button{background:#ffffff2e!important;border:1px solid #ffffff55!important;border-radius:14px!important;box-shadow:none!important;backdrop-filter:blur(4px)}
#pj #pjdz button:active{background:#ffffff55!important}
#pjm button.g{background:#0f766e}
`;
  document.head.appendChild(st);
}
function modal(html) {
  return new Promise(res => {
    const m = document.createElement('div'); m.id = 'pjm'; m.innerHTML = `<div class="bx">${html}</div>`; document.body.appendChild(m);
    m.close = v => { m.remove(); res(v); }; m.onclick = e => { if (e.target === m) m.close(null); };
    m.querySelectorAll('[data-x]').forEach(b => b.onclick = () => m.close(b.dataset.x));
    m.collect = () => Object.fromEntries([...m.querySelectorAll('[name]')].map(i => [i.name, i.value]));
    m.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => m.close(m.collect()));
    root._m = m;
  });
}


/* ---------- ربط الفولدرات (الكمبيوتر فقط) ---------- */
const SECN = { ref: 'مراجع', in: 'مدخلات', out: 'مخرجات', ipc: 'مستخلصات', boq: 'جداول كميات', drw: 'مخططات', mat: 'مواد', rep: 'تقارير' };
const pname = pid => (D.projects.find(x => x.id === pid) || {}).name || pid;
async function mirrorOne(pid, sec, name, id, buf, sub, fp) {
  if (!DT) return; if (noMir) { mirrored.add(id); return; }
  try { if (fp != null) await DT.write(pid, pname(pid), '', name, buf, fp); else await DT.write(pid, pname(pid), SEC_K(sec), name, buf, sub); mirrored.add(id); api.kvSet('pj:mir', [...mirrored]); } catch (e) { }
}
const SEC_K = sec => SECN[sec];
const ALIAS = { 'عقد': 'ref', 'العقد': 'ref', 'مواصفات': 'ref', 'مراجع': 'ref', 'مدخلات': 'in', 'مخرجات': 'out', 'مستخلصات': 'ipc', 'جداول كميات': 'boq', 'كميات': 'boq', 'مخططات': 'drw', 'رسومات': 'drw', 'مواد': 'mat', 'اعتماد مواد': 'mat', 'تقارير': 'rep' };
/* تحديد قسم الملف: اسم الفولدر الفرعي أولًا، وبعدين كلمات في اسم الملف، وبعدين نوعه */
function classify(folder, name) {
  const f = (folder || '').trim(); if (ALIAS[f]) return ALIAS[f];
  const n = name.toLowerCase();
  if (/\.(dxf|dwg)$/.test(n)) return 'drw';
  if (/(عقد|contract|مواصفات|specification|\bspec\b|agreement)/.test(n)) return 'ref';
  if (/(مستخلص|\bipc\b|payment|invoice|interim)/.test(n)) return 'ipc';
  if (/(boq|كميات|bill of quantit)/.test(n)) return 'boq';
  if (/(مخطط|رسم|drawing|shop|layout|as.?built)/.test(n)) return 'drw';
  if (/(مادة|مواد|material|submittal|\bmar\b|datasheet|catalog)/.test(n)) return 'mat';
  if (/(تقرير|report)/.test(n)) return 'rep';
  if (/\.(xlsx|xls)$/.test(n)) return 'boq';
  return 'in';
}
const AUTO_IMPORT = false; /* الملفات اللي ترفعها بإيدك بس */
let fsBusy = false;
async function folderSync(quiet) {
  if (!DT || fsBusy) return; fsBusy = true; let imp = 0, bf = 0;
  try {
    if (!(await DT.getRoot())) return;
    for (const p of D.projects) {
      const F = D.files[p.id]; if (!F) continue;
      for (const sec of SECS) for (const f of F[sec]) if (!mirrored.has(f.id)) { const b = await api.kvGet('pjf:' + f.id); if (b) await mirrorOne(p.id, sec, f.name, f.id, b, f.p, f.fp); }
      if (!SECS.some(k => F[k].some(f => f.fp == null))) continue;
      const list = await DT.scan(p.id, p.name);
      for (const it of list) {
        let sec = classify(it.sec, it.name); if (!sec) continue;
        const dir = dirOf(ALIAS[(it.sec || '').trim()] ? it.rel.split(/[\\/]+/).slice(1).join('/') : it.rel), fdir = dirOf(it.rel), ALLF = SECS.flatMap(k => F[k].map(x => [k, x])), exs = ALLF.find(([k, x]) => x.name === it.name && (x.fp != null ? x.fp === fdir : x.size === it.size && (x.p || '') === dir)) || ALLF.find(([k, x]) => x.fp == null && x.name === it.name && x.size === it.size), ex = exs && exs[1], exSec = exs && exs[0];
        if (ex && ex.fp == null) { ex.fp = fdir; bf++; }
        if (!AUTO_IMPORT) continue;
        if (ex && (ex.size === it.size || it.mtime <= ex.t + 3000)) continue;
        if (ex) sec = exSec;
        const buf = await DT.read(p.id, p.name, it.rel); if (!buf) continue;
        const id = uid(); await api.kvSet('pjf:' + id, buf);
        if (ex) { api.kvSet('pjf:' + ex.id, null); bury(ex.id); F[exSec].splice(F[exSec].indexOf(ex), 1); }
        F[sec].push({ id, name: it.name, size: buf.byteLength, type: /\.pdf$/i.test(it.name) ? 'application/pdf' : /\.(png|jpe?g)$/i.test(it.name) ? 'image/' + (/png$/i.test(it.name) ? 'png' : 'jpeg') : /\.(xlsx|xls)$/i.test(it.name) ? 'application/vnd.ms-excel' : /\.(dxf|dwg)$/i.test(it.name) ? 'application/acad' : 'text/plain', t: Date.now(), ...(dir ? { p: dir } : {}), fp: fdir });
        mirrored.add(id); imp++;
      }
    }
    if (imp || bf) { await save(); api.kvSet('pj:mir', [...mirrored]); if (!root.hidden) cur.pid ? project(cur.pid) : home(); if (!quiet) api.toast('📥 دخل ' + imp + ' ملف من الفولدرات'); }
  } catch (e) { } finally { fsBusy = false; }
}
async function pickRootFlow() {
  const r = await DT.pickRoot(); if (r) { mirrored.clear(); await api.kvSet('pj:mir', []); api.toast('✔ الفولدر الرئيسي: ' + r); await folderSync(true); }
  return r;
}

/* ---------- screens ---------- */
const openDirs = new Set();
const OLD = '📦 ملفات قديمة (مش في الفولدر المربوط)';
const fpOf = f => f.fp != null ? f.fp : OLD;
const nat = (a, b) => String(a).localeCompare(String(b), 'ar', { numeric: true, sensitivity: 'base' });
function explorer(A) {
  if (cur.fdir == null) cur.fdir = '';
  const cd = cur.fdir, pre = cd ? cd + '/' : '', subs = {}, files = [];
  for (const f of A) { const x = fpOf(f); if (x === cd) files.push(f); else if (x.startsWith(pre)) { const g = x.slice(pre.length).split('/')[0]; subs[g] = (subs[g] || 0) + 1; } }
  const parts = cd ? cd.split('/') : [];
  const crumbs = `<div class="cr"><button data-fc="">🏠 الكل</button>${parts.map((g, i) => `<span>›</span><button data-fc="${esc(parts.slice(0, i + 1).join('/'))}">${esc(g)}</button>`).join('')}</div>`;
  const up = cd ? `<button class="fo up" data-fc="${esc(parts.slice(0, -1).join('/'))}">⬆️ فولدر أعلى</button>` : '';
  const ks = Object.keys(subs).sort((a, b) => (a === OLD) - (b === OLD) || nat(a, b)).map(k => `<button class="fo" data-fo="${esc(pre + k)}">📁 ${esc(k)} <small>(${subs[k]})</small></button>`).join('');
  const rn = D.files[cur.pid] ? D.files[cur.pid].rep.length : 0, rf = !cd ? `<button class="fo" data-s="rep">📝 تقارير <small>(${rn})</small></button>` : '';
  return crumbs + up + rf + ks + files.sort((a, b) => nat(a.name, b.name)).map(rowHtml).join('') + (!ks && !files.length && !rf ? '<div class="sm">الفولدر فاضي.</div>' : '');
}

function rowHtml(f) { return `<div class="rw"><span>${isPdf(f) ? '📄' : /\.(dxf|dwg)$/i.test(f.name) ? '📐' : /image/.test(f.type) ? '🖼' : /sheet|excel|csv|xls/i.test(f.type + f.name) ? '📊' : '📝'} ${esc(f.name)}<br><small>${sizeTxt(f.size)} • ${new Date(f.t).toLocaleDateString('ar-SA')}</small></span>
   ${isPdf(f) ? `<button data-o="${f.id}">فتح</button>` : `<button data-sh="${f.id}">📤 فتح</button>`}${['in', 'mat', 'drw'].includes(SECOF.get(f.id) || cur.sec) && isPdf(f) ? `<button class="b" data-rv="${f.id}">🤖 راجع</button>` : ''}${(SECOF.get(f.id) || cur.sec) === 'drw' && /\.dxf$/i.test(f.name) ? `<button class="b" data-dr="${f.id}">🤖 راجع المخطط</button>` : ''}${['out', 'rep'].includes(SECOF.get(f.id) || cur.sec) && isPdf(f) ? `<button data-sh="${f.id}">📤</button>` : ''}<button class="r" data-d="${f.id}">🗑</button></div>`; }
function tree(L) {
  const T = { f: [], d: {} };
  for (const f of L) { let n = T; for (const seg of String(f.p || '').split('/').filter(Boolean)) n = n.d[seg] || (n.d[seg] = { f: [], d: {} }); n.f.push(f); }
  const cnt = n => n.f.length + Object.values(n.d).reduce((a, x) => a + cnt(x), 0);
  const draw = (n, path) => Object.keys(n.d).sort((a, b) => a.localeCompare(b, 'ar')).map(k => { const pp = path + '/' + k, key = cur.pid + '|' + cur.sec + '|' + pp; return `<details class="fd" data-fk="${esc(key)}"${openDirs.has(key) ? ' open' : ''}><summary>📁 ${esc(k)} <small>(${cnt(n.d[k])})</small></summary><div class="fi">${draw(n.d[k], pp)}${n.d[k].f.map(rowHtml).join('')}</div></details>`; }).join('');
  return draw(T, '') + T.f.map(rowHtml).join('');
}

let cur = { pid: null, sec: 'in', fdir: null, grp: null };
const SECOF = new Map();
const joinP = (...a) => a.filter(Boolean).join('/');
const upSec = (dir, name) => { for (const g of String(dir || '').split('/')) if (ALIAS[g.trim()]) return ALIAS[g.trim()]; return classify('', name); };
const SEC = { ref: '📚 المراجع والعقد', in: '📥 المدخلات', out: '📤 المخرجات', ipc: '💰 المستخلصات', boq: '📊 جداول الكميات', drw: '📐 المخططات', mat: '🧱 المواد', rep: '📝 التقارير' };
const SEC_HELP = { fd: 'كل ملفات المشروع بنفس فولدراتها زي الكمبيوتر — ادخل الفولدر وطلّع من فوق.', ref: 'العقد والمواصفات والمخططات المعتمدة والكود — الذكاء بيراجع وبيكتب التقارير على أساسها.', in: 'تقارير ومخططات المقاول اللي عاوز تراجعها.', out: 'الملفات المراجَعة والمعدّلة (بتتحفظ هنا تلقائي).', ipc: 'المستخلصات الشهرية والنهائية (PDF أو Excel).', boq: 'جداول الكميات (BOQ) — PDF أو Excel.', drw: 'المخططات: PDF أو AutoCAD. الأفضل DXF لأن البرنامج يقدر يقراه ويستخرج منه الطبقات والبلوكات والنصوص والأطوال (DWG بيتخزن بس ومش مقروء، صدّره DXF).', mat: 'طلبات اعتماد المواد (Material Submittals) ومواصفاتها وكتالوجاتها — اضغط 🤖 راجع علشان يتراجع على المواصفات والكميات والمخططات.', rep: 'التقارير اللي بيولّدها البرنامج، وأي تقرير تحط فيه بنفسك.' };
const JUNKF = f => /^(~\$|\.|thumbs\.db$|desktop\.ini$)/i.test(f.name) || /\.(tmp|bak|lnk|crdownload)$/i.test(f.name);
const FPM = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('Folder') : null;
function addBox() { if (FPM) return `<div id="pjdz" style="border:2px dashed #0b8f78;border-radius:16px;padding:16px;margin:0 0 14px;text-align:center;background:#f0faf7;color:#0b4a3f"><button class="g" data-ad="one" style="width:100%;font-size:18px;padding:16px">📁 تحميل فولدر كامل (مشروع)</button><div class="sm" style="margin:8px 0">اضغط واختار الفولدر — يتحمل كله بنفس ترتيبه ويبقى مشروع بنفس اسمه.</div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button class="b" data-ad="many">📂 كذا مشروع (فولدر فيه مشاريع)</button><button data-ad="files">📄 ملفات متفرقة</button><button data-ad="empty">➕ مشروع فاضي</button></div></div>`; return `<div id="pjdz" style="border:2px dashed #0b8f78;border-radius:16px;padding:16px;margin:0 0 14px;text-align:center;background:#f0faf7;color:#0b4a3f"><div style="font-size:18px;font-weight:800">⬇ اسحب فولدر المشروع هنا</div><div class="sm" style="margin:4px 0 10px">كل فولدر تسحبه يبقى مشروع بنفس اسمه وبنفس ترتيب فولدراته. تقدر تسحب كذا فولدر مرة واحدة.</div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button class="g" data-ad="one">📁 مشروع من فولدر</button><button class="b" data-ad="many">📂 كذا مشروع (فولدر فيه مشاريع)</button><button data-ad="files">📄 ملفات متفرقة</button><button data-ad="empty">➕ مشروع فاضي</button></div><input type="file" id="pjad" webkitdirectory multiple hidden></div>`; }
async function importList(list) {
  list = list.filter(x => !JUNKF(x.f) && x.f.size && x.f.size <= 400 * 1048576); if (!list.length) return api.toast('مفيش ملفات تتضاف');
  noMir = true; let n = 0, made = 0; const seen = {};
  try {
    for (const x of list) {
      const parts = x.rel.split('/').filter(Boolean), pn = parts[0], dd = parts.slice(1, -1).join('/');
      let pr = D.projects.find(q => q.name === pn); if (!pr) { pr = { id: uid(), name: pn, group: cur.grp || 'all', t: Date.now() }; D.projects.push(pr); D.files[pr.id] = Object.fromEntries(SECS.map(k => [k, []])); made++; }
      if (SECS.some(k => D.files[pr.id][k].some(e => e.name === x.f.name && (e.fp || '') === dd && e.size === x.f.size))) continue;
      await addFile(pr.id, upSec(dd, x.f.name), x.f, '', dd); n++;
      if (n % 5 === 0) api.toast('جارٍ الإضافة… ' + n + '/' + list.length);
    }
    await save();
  } finally { noMir = false; }
  home(); api.toast('✔ اتضاف ' + n + ' ملف' + (made ? ' في ' + made + ' مشروع جديد' : ''));
}
async function walkEntry(en, prefix, out) {
  if (en.isFile) { const f = await new Promise((r, j) => en.file(r, j)); out.push({ f, rel: prefix + en.name }); }
  else if (en.isDirectory) { const rd = en.createReader(), all = []; for (;;) { const b = await new Promise((r, j) => rd.readEntries(r, j)); if (!b.length) break; all.push(...b); } for (const c of all) await walkEntry(c, prefix + en.name + '/', out); }
}
async function phoneAdd(many) {
  let r; try { r = await FPM.pick(); } catch (e) { return; }
  const fl = (r.files || []).filter(f => !/^(~\$|\.|thumbs\.db$|desktop\.ini$)/i.test(f.name) && !/\.(tmp|bak|lnk|crdownload)$/i.test(f.name) && f.size && f.size <= 400 * 1048576);
  if (!fl.length) return api.toast('الفولدر فاضي'); if (!confirm('تحميل ' + fl.length + ' ملف من «' + r.name + '»؟')) return;
  noMir = true; let n = 0, bad = 0, made = 0; const CH = 1048576;
  try {
    for (const f of fl) {
      const segs = String(f.dir || '').split('/').filter(Boolean); let pn = r.name, dd = segs.join('/');
      if (many) { if (segs.length) { pn = segs[0]; dd = segs.slice(1).join('/'); } else { pn = 'ملفات جديدة'; } }
      try {
        let pr = D.projects.find(q => q.name === pn); if (!pr) { pr = { id: uid(), name: pn, group: cur.grp || 'all', t: Date.now() }; D.projects.push(pr); D.files[pr.id] = Object.fromEntries(SECS.map(k => [k, []])); made++; }
        if (SECS.some(k => D.files[pr.id][k].some(e => e.name === f.name && (e.fp || '') === dd && e.size === f.size))) continue;
        const u = new Uint8Array(f.size); let got = 0;
        while (got < f.size) { const x = await FPM.read({ uri: f.uri, offset: got, length: Math.min(CH, f.size - got) }); if (!x.n) break; u.set(b64(x.b64), got); got += x.n; }
        if (got < f.size) throw new Error('short');
        await addBytes(pr.id, upSec(dd, f.name), f.name, u.buffer, '', '', dd); n++;
        api.toast('تحميل ' + n + '/' + fl.length + ' — ' + f.name.slice(0, 24));
      } catch (e) { bad++; }
    }
    await save();
  } finally { noMir = false; }
  home(); api.toast('✔ اتحمل ' + n + ' ملف' + (made ? ' في ' + made + ' مشروع' : '') + (bad ? ' — فشل ' + bad : ''));
}
function bindAdd() {
  const z = root.querySelector('#pjdz'), pad = root.querySelector('#pjad'); if (!z) return; let mode = 'one';
  const fb = root.querySelector('[data-ad=files]');
  if (fb) fb.onclick = async () => {
    const r = await modal(`<label>اسم المشروع (جديد أو موجود)</label><input name="n" type="text" list="pjnl" autocomplete="off"><datalist id="pjnl">${D.projects.map(q => `<option value="${esc(q.name)}">`).join('')}</datalist><button class="g" data-ok>التالي: اختيار الملفات</button><button data-x="">إلغاء</button>`);
    if (!(r && r.n && r.n.trim())) return; const pn = r.n.trim();
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
    inp.onchange = async () => {
      const fl = [...inp.files].filter(f => !JUNKF(f) && f.size && f.size <= 400 * 1048576); if (!fl.length) return api.toast('مفيش ملفات تتضاف');
      noMir = true; let n = 0;
      try {
        let pr = D.projects.find(q => q.name === pn); if (!pr) { pr = { id: uid(), name: pn, group: 'all', t: Date.now() }; D.projects.push(pr); D.files[pr.id] = Object.fromEntries(SECS.map(k => [k, []])); }
        for (const f of fl) { api.toast('رفع ' + (++n) + '/' + fl.length + ' — ' + f.name.slice(0, 22)); await addFile(pr.id, upSec('', f.name), f, '', ''); }
        pr.t = Date.now(); await save();
      } finally { noMir = false; }
      home(); api.toast('✔ اتضاف ' + n + ' ملف');
    };
    inp.click();
  };
  if (FPM) { root.querySelector('[data-ad=one]').onclick = () => phoneAdd(false); root.querySelector('[data-ad=many]').onclick = () => phoneAdd(true); root.querySelector('[data-ad=empty]').onclick = async () => { const r = await modal('<label>اسم المشروع</label><input name="n" type="text"><button class="g" data-ok>إضافة</button><button data-x="">إلغاء</button>'); if (r && r.n && r.n.trim()) { const p = { id: uid(), name: r.n.trim(), group: cur.grp || 'all', t: Date.now() }; D.projects.push(p); D.files[p.id] = Object.fromEntries(SECS.map(k => [k, []])); await save(); home(); } }; return; }
  root.querySelector('[data-ad=one]').onclick = () => { mode = 'one'; pad.click(); };
  root.querySelector('[data-ad=many]').onclick = () => { mode = 'many'; pad.click(); };
  root.querySelector('[data-ad=empty]').onclick = async () => { const r = await modal('<label>اسم المشروع</label><input name="n" type="text"><button class="g" data-ok>إضافة</button><button data-x="">إلغاء</button>'); if (r && r.n && r.n.trim()) { const p = { id: uid(), name: r.n.trim(), group: cur.grp || 'all', t: Date.now() }; D.projects.push(p); D.files[p.id] = Object.fromEntries(SECS.map(k => [k, []])); await save(); home(); } };
  pad.onchange = async () => { const fl = [...pad.files]; pad.value = ''; if (!fl.length) return; await importList(fl.map(f => { const rp = (f.webkitRelativePath || f.name).split('/'); return { f, rel: mode === 'many' ? (rp.length > 2 ? rp.slice(1).join('/') : 'ملفات جديدة/' + rp[rp.length - 1]) : rp.join('/') }; })); };
  z.ondragover = e => { e.preventDefault(); z.style.background = '#d8f3ea'; }; z.ondragleave = () => { z.style.background = '#f0faf7'; };
  z.ondrop = async e => {
    e.preventDefault(); z.style.background = '#f0faf7'; const ens = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (!ens.length) return; api.toast('جارٍ قراءة الفولدرات…'); const out = [];
    for (const en of ens) await walkEntry(en, en.isFile ? 'ملفات جديدة/' : '', out);
    await importList(out);
  };
}
function secTiles() {
  const L = [...GS]; if (gcnt('all')) L.push(GALL);
  return `<div class="sgrid" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0">${L.map(([g, n, ic]) => `<button data-sec="${g}" style="padding:18px 8px;border-radius:18px;border:1px solid #cfe3de;background:#f0faf7;color:#0b4d42;font-size:15px;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:30px">${ic}</span>${n}<small style="font-weight:400;color:#5a6a85">${gcnt(g)} ${g === 'cat' || g === 'paper' ? 'مجلد' : 'مشروع'}</small></button>`).join('')}</div>`;
}
function secList(g) {
  const L = D.projects.filter(p => (p.group || 'all') === g), one = g === 'cat' || g === 'paper';
  return `<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><button data-sec="" style="padding:8px 12px;border-radius:12px">‹ الأقسام</button><h3 style="margin:0">${gname(g)}</h3></div><div class="gr g-${g}">${L.map(p => `<div class="pt"><button data-p="${p.id}">${REVIEW ? `<b class="bg">${esc([...p.name][0] || '•')}</b><span class="nm">${esc(p.name)}<small>${SECS.reduce((a, k) => a + D.files[p.id][k].length, 0)} ملف</small></span>` : esc(p.name)}</button><i class="pf" data-mv="${p.id}" title="نقل لقسم تاني">↪</i>${DT ? `<i class="pf" data-pf="${p.id}" title="اختيار فولدر المشروع">📁</i>` : ''}</div>`).join('')}<button class="g" data-add="${g}">＋ ${one ? 'مجلد' : 'مشروع'}</button></div>`;
}
function flatList() {
  const L = [...D.projects].sort((a, b) => (b.t || 0) - (a.t || 0));
  if (!L.length) return `<div class="empty"><div class="eic">🗂</div><b>لسه مفيش مشاريع</b><div class="sm">اسحب فولدر المشروع هنا (اللابتوب)، أو اضغط «مشروع من فولدر» وارفع ملفاتك. كل مشروع هيتصنّف لوحده: مخططات، مستخلصات، جداول كميات، مواد…</div></div>`;
  return `${L.length > 6 ? '<input type="text" id="pjq" placeholder="🔍 دوّر على مشروع…" autocomplete="off">' : ''}<div class="gr">${L.map(p => `<div class="pt"><button data-p="${p.id}"><b class="bg">${esc([...p.name][0] || '•')}</b><span class="nm">${esc(p.name)}<small>${SECS.reduce((a, k) => a + (D.files[p.id] ? D.files[p.id][k].length : 0), 0)} ملف</small></span></button></div>`).join('')}</div>`;
}
async function wipeAll() {
  for (const p of D.projects) { const F = D.files[p.id] || {}; for (const k of SECS) for (const f of F[k] || []) { await api.kvSet('pjf:' + f.id, null); bury(f.id); } bury(p.id); }
  D.projects = []; D.files = {}; mirrored = new Set(); await api.kvSet('pj:mir', []); await save();
}
function home() {
  cur.pid = null;
  root.innerHTML = `<div class="hd"><h2>${REVIEW ? 'مشاريعي' : '🗂 مراجعة المشاريع'}</h2><button data-h="sync" title="مزامنة" ${REVIEW && !hasLink() ? 'hidden' : ''}>🔄</button>${DT && !REVIEW ? '<button data-h="rootf" title="الفولدر الرئيسي">📁</button>' : ''}<button data-h="co" ${REVIEW ? 'hidden' : ''}>🏢 الشركات</button><button data-h="stamps" ${REVIEW ? 'hidden' : ''}>🖋 أختام</button><button data-h="cfg">⚙</button>${REVIEW ? '<button class="b" data-h="x">📄 المحرر</button>' : '<button class="r" data-h="x">✕</button>'}</div>${REVIEW ? '' : dhikrBox()}${REVIEW ? `<div class="hero"><div><b>${D.projects.length}</b><span>مشروع</span></div><div><b>${D.projects.reduce((a, p) => a + SECS.reduce((x, k) => x + D.files[p.id][k].length, 0), 0)}</b><span>ملف</span></div></div>` : ''}<div class="bd">${addBox()}${!REVIEW && !hasLink() ? '<div class="rw" style="background:#fff7e0;border-color:#f0c040;color:#5b4300"><span>⚠ الجهاز مش مربوط — اربطه علشان المشاريع تظهر على الجوال واللابتوب</span><button class="g" data-h="cfg">اربط</button></div>' : ''}${REVIEW ? flatList() : cur.grp == null ? secTiles() : secList(cur.grp)}</div>`;
  if (!REVIEW) dhikrBind(root); bindAdd();
  const sq = root.querySelector('#pjq'); if (sq) sq.oninput = () => { const v = sq.value.trim(); root.querySelectorAll('.gr .pt').forEach(e => { e.style.display = v && !e.textContent.includes(v) ? 'none' : ''; }); };
  root.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { cur.grp = b.dataset.sec || null; home(); });
  root.querySelectorAll('[data-mv]').forEach(b => b.onclick = async e => { e.stopPropagation(); const pid = b.dataset.mv, r = await modal(`<h3 style="margin:0 0 8px">نقل «${esc(pname(pid))}» إلى:</h3>${GS.map(([g, n, ic]) => `<button class="g" data-x="${g}">${ic} ${n}</button>`).join('')}<button data-x="">إلغاء</button>`); if (r) { const p = D.projects.find(x => x.id === pid); if (p) { p.group = r; await save(); api.toast('اتنقل إلى ' + gname(r)); home(); } } });
  root.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { cur.sec = 'fd'; cur.fdir = null; project(b.dataset.p); });
  root.querySelectorAll('[data-pf]').forEach(b => { DT.folder(b.dataset.pf, pname(b.dataset.pf)).then(f => { if (f) b.classList.add('on'); }); b.onclick = async e => { e.stopPropagation(); const pid = b.dataset.pf, r = await DT.pickFolder(pid, pname(pid)); if (r) { SECS.forEach(k => D.files[pid][k].forEach(f => mirrored.delete(f.id))); await folderSync(); api.toast('📁 اتربط: ' + r); home(); } }; });
  root.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => { const r = await modal(`<label>اسم المشروع</label><input name="n" type="text"><button class="g" data-ok>إضافة</button><button data-x="">إلغاء</button>`); if (r && r.n.trim()) { const p = { id: uid(), name: r.n.trim(), group: b.dataset.add, t: Date.now() }; D.projects.push(p); D.files[p.id] = Object.fromEntries(SECS.map(k => [k, []])); await save(); home(); } });
  root.querySelector('[data-h=x]').onclick = () => { root.hidden = true; };
  root.querySelectorAll('[data-h=cfg]').forEach(b => b.onclick = settings);
  root.querySelector('[data-h=sync]').onclick = () => RS && RS.run(true).then(() => home());
  if (RS && hasLink()) { const st = RS.status(); if (!st.ok && st.msg) root.querySelector('.hd').insertAdjacentHTML('afterend', `<div class="sm" style="color:#c0392b;padding:6px 14px">⚠ المزامنة: ${esc(st.msg)}</div>`); }
  const rb = root.querySelector('[data-h=rootf]'); if (rb) rb.onclick = async () => { const cur0 = await DT.getRoot(); const r = await modal(`<h3 style="margin:0 0 8px">📁 الفولدر الرئيسي</h3><div class="sm">${cur0 ? esc(cur0) : 'لسه ما اخترتش'}<br>كل مشروع بيتعمله فولدر جواه بنفس اسمه (مراجع / مدخلات / مخرجات). تقدر تربط أي مشروع بفولدر تاني من جوّه المشروع.</div><button class="g" data-x="pick">اختيار / تغيير الفولدر</button><button data-x="">إغلاق</button>`); if (r === 'pick') await pickRootFlow(); home(); };
  root.querySelector('[data-h=stamps]').onclick = stampsScreen;
  root.querySelector('[data-h=co]').onclick = () => initCompany({ root, api, modal, esc, projects: () => D.projects, openProject: pid => { cur.sec = 'fd'; cur.fdir = null; project(pid); }, back: home }).open();
}
function project(pid, sec) {
  cur.pid = pid; if (sec) cur.sec = sec; const p = D.projects.find(x => x.id === pid); SECOF.clear(); const ALLF = SECS.flatMap(k => D.files[pid][k].map(f => (SECOF.set(f.id, k), f))), L = cur.sec === 'fd' ? ALLF : D.files[pid][cur.sec];
  root.innerHTML = `<div class="hd"><button data-h="back">→</button><h2>${esc(p.name)}</h2><button data-h="ren">✎</button><button class="r" data-h="del">🗑</button></div><div class="bd">
  <div class="tb"><button data-s="fd" class="${cur.sec === 'fd' ? 'on' : ''}">📁 الفولدرات (${ALLF.length})</button>${Object.entries(SEC).map(([k, n]) => `<button data-s="${k}" class="${k === cur.sec ? 'on' : ''}">${n} (${D.files[pid][k].length})</button>`).join('')}</div>
  <div class="sm">${SEC_HELP[cur.sec]}</div>
  <div style="display:flex;gap:8px;margin-bottom:8px"><button class="b" data-rp="1" style="flex:1;font-size:16px">📝 تقارير</button><button data-rpm="1" title="نوع تقرير تاني">⚙ نوع تاني</button></div>
  ${DT && !REVIEW ? '<div class="rw" id="pjfold"><span>📁 <small id="pjpath">…</small></span><button data-h="fopen">فتح</button><button data-h="fpick" class="g">📁 اختيار فولدر المشروع</button><button data-h="fscan">🔄</button></div>' : ''}
  <div style="display:flex;gap:8px;margin-bottom:10px"><button class="g" data-up="1" style="flex:1">＋ رفع ملفات</button><button class="b" data-fd="1" style="flex:1">📂 رفع فولدر كامل</button></div>
  ${cur.sec === 'fd' ? explorer(ALLF) : L.length ? tree(L) : '<div class="sm">لا يوجد ملفات بعد.</div>'}</div>
  <input type="file" id="pjup" multiple hidden><input type="file" id="pjfd" webkitdirectory multiple hidden>`;
  root.querySelector('[data-h=back]').onclick = home;
  if (DT && !REVIEW) {
    DT.folder(pid, p.name).then(f => { const e = root.querySelector('#pjpath'); if (e) e.textContent = f || 'اختار الفولدر الرئيسي الأول (📁 من الشاشة الرئيسية)'; });
    root.querySelector('[data-h=fopen]').onclick = () => DT.open(pid, p.name);
    root.querySelector('[data-h=fpick]').onclick = async () => { const r = await DT.pickFolder(pid, p.name); if (r) { for (const k of SECS) D.files[pid][k].forEach(f => mirrored.delete(f.id)); await folderSync(); project(pid); } };
    root.querySelector('[data-h=fscan]').onclick = async () => { await folderSync(); project(pid); api.toast('الاستيراد التلقائي موقوف — ارفع ملفاتك بإيدك'); };
  }
  root.querySelector('[data-h=ren]').onclick = async () => { const r = await modal(`<label>اسم المشروع</label><input name="n" type="text" value="${esc(p.name)}"><button class="g" data-ok>حفظ</button><button data-x="">إلغاء</button>`); if (r && r.n.trim()) { p.name = r.n.trim(); p.t = Date.now(); await save(); project(pid); } };
  root.querySelector('[data-h=del]').onclick = async () => { if (confirm('حذف المشروع «' + p.name + '» وكل ملفاته؟')) { for (const k of SECS) for (const f of D.files[pid][k]) api.kvSet('pjf:' + f.id, null); bury(pid); for (const k of SECS) D.files[pid][k].forEach(f => bury(f.id)); D.projects = D.projects.filter(x => x.id !== pid); delete D.files[pid]; await save(); home(); } };
  root.querySelectorAll('[data-s]').forEach(b => b.onclick = () => project(pid, b.dataset.s));
  root.querySelectorAll('[data-fc]').forEach(b => b.onclick = () => { cur.fdir = b.dataset.fc; project(pid, 'fd'); });
  root.querySelectorAll('[data-fo]').forEach(b => b.onclick = () => { cur.fdir = b.dataset.fo; project(pid, 'fd'); });
  root.querySelectorAll('details.fd').forEach(d => d.addEventListener('toggle', () => { const k = d.dataset.fk; d.open ? openDirs.add(k) : openDirs.delete(k); }));
  const up = root.querySelector('#pjup'); up.accept = '';
  root.querySelector('[data-up]').onclick = () => up.click();
  const fd = root.querySelector('#pjfd'), fdb = root.querySelector('[data-fd]');
  const FP = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('Folder') : null;
  const b64 = s => { const bs = atob(s), u = new Uint8Array(bs.length); for (let i = 0; i < bs.length; i++) u[i] = bs.charCodeAt(i); return u; };
  const BASEF = () => cur.sec === 'fd' ? (cur.fdir || '') : '';
  const nativeFolder = async () => {
    let r; try { r = await FP.pick(); } catch (e) { return; }
    const fl = (r.files || []).filter(f => !/^(~\$|\.|thumbs\.db$|desktop\.ini$)/i.test(f.name) && !/\.(tmp|bak|lnk|crdownload)$/i.test(f.name));
    if (!fl.length) return api.toast('الفولدر فاضي');
    if (!confirm('رفع ' + fl.length + ' ملف من فولدر «' + r.name + '» ' + (cur.sec === 'fd' ? 'إلى الفولدر الحالي' : 'إلى قسم «' + (SEC[cur.sec] || '') + '»') + '؟')) return;
    let n = 0, bad = 0, big = 0; const CH = 1048576, MAX = 400 * 1048576;
    for (const f of fl) {
      n++;
      try {
        if (!f.size || f.size > MAX) { big++; continue; }
        const u = new Uint8Array(f.size); let got = 0;
        while (got < f.size) {
          const x = await FP.read({ uri: f.uri, offset: got, length: Math.min(CH, f.size - got) });
          if (!x.n) break; u.set(b64(x.b64), got); got += x.n;
          api.toast('رفع ' + n + '/' + fl.length + ' — ' + f.name.slice(0, 22) + ' ' + Math.round(got * 100 / f.size) + '%');
        }
        if (got < f.size) throw new Error('short');
        const dd = joinP(BASEF(), f.dir || ''); await addBytes(pid, cur.sec === 'fd' ? upSec(dd, f.name) : cur.sec, f.name, u.buffer, '', cur.sec === 'fd' ? '' : (f.dir || ''), cur.sec === 'fd' ? dd : undefined);
        await save();
      } catch (e) { bad++; }
    }
    if (cur.sec === 'fd') cur.fdir = null; project(pid); api.toast('تم رفع ' + (fl.length - bad - big) + ' ملف ✔' + (bad ? ' — فشل ' + bad : '') + (big ? ' — اتخطّى ' + big + ' (فاضي أو أكبر من 400MB)' : ''));
  };
  fdb.onclick = () => { if (FP) return nativeFolder(); if (!('webkitdirectory' in fd)) { api.toast('الجهاز ده مش بيدعم اختيار فولدر — اختار كل الملفات مرة واحدة'); return up.click(); } fd.click(); };
  fd.onchange = async () => { const fl = [...fd.files].filter(f => !/^(~\$|\.|thumbs\.db$|desktop\.ini$)/i.test(f.name) && !/\.(tmp|bak|lnk|crdownload)$/i.test(f.name)); if (!fl.length) return api.toast('الفولدر فاضي'); let n = 0; for (const f of fl) { api.toast('جارٍ رفع الفولدر… ' + (++n) + '/' + fl.length); const dd = joinP(BASEF(), dirOf(f.webkitRelativePath)); await addFile(pid, cur.sec === 'fd' ? upSec(dd, f.name) : cur.sec, f, cur.sec === 'fd' ? '' : undefined, cur.sec === 'fd' ? dd : undefined); } await save(); if (cur.sec === 'fd') cur.fdir = null; project(pid); api.toast('تم رفع ' + fl.length + ' ملف ✔'); };
  up.onchange = async () => { api.toast('جارٍ الرفع…'); for (const f of up.files) await addFile(pid, cur.sec === 'fd' ? upSec(BASEF(), f.name) : cur.sec, f, '', cur.sec === 'fd' ? BASEF() : undefined); await save(); project(pid); api.toast('تم الرفع ✔'); };
  root.querySelectorAll('[data-o]').forEach(b => b.onclick = () => openFile(pid, b.dataset.o));
  root.querySelector('[data-rp]').onclick = () => reportFlow(pid, { kind: 'general' });
  root.querySelector('[data-rpm]').onclick = () => reportFlow(pid);
  root.querySelectorAll('[data-dr]').forEach(b => b.onclick = () => reportFlow(pid, { kind: 'drawing', focus: L.find(x => x.id === b.dataset.dr).name }));
  root.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => { const f = L.find(x => x.id === b.dataset.dl), u = URL.createObjectURL(new Blob([await api.kvGet('pjf:' + f.id)])), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); });
  root.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => reviewFlow(pid, b.dataset.rv));
  root.querySelectorAll('[data-sh]').forEach(b => b.onclick = async () => { const f = L.find(x => x.id === b.dataset.sh); const mm = f.name.match(/\.([^.\/]+)$/), ext = isPdf(f) ? 'pdf' : (mm ? mm[1].toLowerCase() : 'bin'); api.deliver(new Uint8Array(await api.kvGet('pjf:' + f.id)), f.name.replace(/\.[^.\/]+$/, ''), true, ext); });
  root.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { const f = L.find(x => x.id === b.dataset.d), RL = D.files[pid][SECOF.get(f.id) || cur.sec], i = RL.indexOf(f); if (confirm('حذف «' + f.name + '»؟')) { api.kvSet('pjf:' + f.id, null); bury(f.id); RL.splice(i, 1); await save(); project(pid); } });
}
async function openFile(pid, fid) {
  const sec = SECS.find(k => D.files[pid][k].some(f => f.id === fid)), f = D.files[pid][sec].find(x => x.id === fid), bytes = await api.kvGet('pjf:' + fid);
  if (!bytes) return api.toast('الملف مش موجود');
  root.hidden = true; await api.openBytes(bytes.slice(0), f.name, { pid, sec, fid });
}
function settings() {
  const c = D.cfg;
  root.innerHTML = `<div class="hd"><button data-h="back">→</button><h2>⚙ إعدادات المراجعة</h2></div><div class="bd">
  <label>مفتاح Claude API</label><input type="password" id="k" value="${esc(c.key)}" placeholder="sk-ant-..." autocomplete="off">
  <div class="sm">المفتاح بيتحفظ على الجهاز ده بس (مش بيتزامن ولا بيترفع). كل مراجعة بتتحاسب عليك حسب الاستخدام من حسابك في Anthropic. لازم نت وقت المراجعة بس.</div>
  <h3>🔗 الربط بين الجوال واللابتوب</h3>
  ${hasLink() ? `<div class="sm">✔ مربوط بالمستودع الخاص: <b>${esc(linkInfo().repo)}</b>${linkInfo().last ? '<br>آخر مزامنة: ' + new Date(linkInfo().last).toLocaleString('ar-SA') : ''}</div><button data-h="unlink">فك الربط من الجهاز ده</button>` : `<div class="sm">ادخل توكن GitHub مرة واحدة على كل جهاز (صلاحية Contents قراءة وكتابة على المستودع الخاص، أو repo للتوكن الكلاسيكي). البرنامج بينشئ مستودع خاص باسم mashari3-data لو مش موجود. الملفات والمشاريع بتتخزن هناك غير مشفّرة (المستودع خاص ليك بس).</div><input type="password" id="gt" placeholder="github_pat_… أو ghp_…" autocomplete="off"><input type="text" id="gr" value="mashari3-data"><button class="g" data-h="lnk">ربط الجهاز</button>`}
  <label>الموديل</label><input type="text" id="m" value="${esc(c.model)}">
  <label>طريقة كتابة الملاحظات</label><select id="s"><option value="typed">مطبوعة (كأنها مكتوبة على الكمبيوتر)</option><option value="hand">خط يد (كأنها مكتوبة بالقلم)</option></select>
  <label>التخصص</label><select id="d"><option value="both">كهرباء وميكانيكا</option><option value="elec">كهرباء</option><option value="mech">ميكانيكا</option></select>
  ${REVIEW ? '<h3>🧰 أدوات</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button data-h="co2">🏢 الشركات</button><button data-h="stamps2">🖋 الأختام</button></div><h3>🧹 تفضية التطبيق</h3><div class="sm">بيمسح كل المشاريع وملفاتها من التطبيق ده بس (الأصل اللي على جهازك مش بيتمس). مفيش رجوع.</div><button class="r" data-h="wipe">مسح كل المشاريع</button>' : ''}
  <button class="g" data-h="ok" style="width:100%;margin-top:12px">حفظ</button></div>`;
  root.querySelector('#s').value = c.style;
  const co2 = root.querySelector('[data-h=co2]'); if (co2) co2.onclick = () => initCompany({ root, api, modal, esc, projects: () => D.projects, openProject: pid => { cur.sec = 'fd'; cur.fdir = null; project(pid); }, back: home }).open();
  const st2 = root.querySelector('[data-h=stamps2]'); if (st2) st2.onclick = stampsScreen;
  const wp = root.querySelector('[data-h=wipe]'); if (wp) wp.onclick = async () => { if (!confirm('تمسح كل المشاريع وملفاتها من التطبيق؟')) return; if (!confirm('متأكد؟ مفيش رجوع بعد كده.')) return; await wipeAll(); api.toast('اتمسح كل شيء'); home(); }; root.querySelector('#d').value = c.disc;
  root.querySelector('[data-h=back]').onclick = home;
  const ul = root.querySelector('[data-h=unlink]'); if (ul) ul.onclick = () => { rsUnlink(); settings(); };
  const lk = root.querySelector('[data-h=lnk]'); if (lk) lk.onclick = async () => { lk.disabled = true; lk.textContent = '⏳ جارٍ الربط…'; try { const r = await rsLink(root.querySelector('#gt').value, root.querySelector('#gr').value); api.toast('✔ اتربط بـ ' + r); await RS.run(true); settings(); } catch (e) { api.toast('❌ ' + e.message); lk.disabled = false; lk.textContent = 'ربط الجهاز'; } };
  root.querySelector('[data-h=ok]').onclick = async () => { c.key = root.querySelector('#k').value.trim(); c.model = root.querySelector('#m').value.trim() || 'claude-sonnet-5-5'; c.style = root.querySelector('#s').value; c.disc = root.querySelector('#d').value; api.S.nstyle = c.style; await save(); api.toast('اتحفظ ✔'); home(); };
}
function stampsScreen() {
  root.innerHTML = `<div class="hd"><button data-h="back">→</button><h2>🖋 الأختام والتوقيعات</h2></div><div class="bd">
  <div class="sm">ارفع صورة الختم أو التوقيع (تصوير أو سكرين) وهيتشال الخلفية البيضاء تلقائياً. بعد كده تحطه على أي PDF من زرار «ختم» في الأدوات.</div>
  <button class="g" data-up="1" style="width:100%;margin-bottom:10px">＋ رفع ختم / توقيع</button><input type="file" id="su" accept="image/*" multiple hidden>
  <div class="st">${D.stamps.map(s => `<div><img src="${s.png}"><br>${esc(s.name)}<br><button class="r" data-d="${s.id}" style="padding:4px 10px;font-size:12px">حذف</button></div>`).join('') || '<div class="sm" style="grid-column:1/-1">لا يوجد أختام بعد.</div>'}</div></div>`;
  root.querySelector('[data-h=back]').onclick = home;
  const up = root.querySelector('#su'); root.querySelector('[data-up]').onclick = () => up.click();
  up.onchange = async () => { try { for (const f of up.files) await addStamp(f); api.toast('اتضاف ✔'); } catch (e) { api.toast('تعذر: ' + e.message); } stampsScreen(); };
  root.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { bury(b.dataset.d); D.stamps = D.stamps.filter(s => s.id !== b.dataset.d); await save(); stampsScreen(); });
}
export async function pickStamp() {
  if (!D.stamps.length) { api.toast('ارفع ختم أو توقيع الأول من «🗂 مشاريع ← أختام»'); return null; }
  const r = await modal(`<h3 style="margin:0 0 10px">اختار ختم / توقيع</h3><div class="st">${D.stamps.map(s => `<div data-x="${s.id}"><img src="${s.png}"><br>${esc(s.name)}</div>`).join('')}</div><button data-x="" style="margin-top:10px">إلغاء</button>`);
  return r ? D.stamps.find(s => s.id === r) : null;
}

/* ---------- AI review ---------- */
const TOOL = {
  name: 'submit_review', description: 'تسليم نتيجة مراجعة الملف',
  input_schema: {
    type: 'object', required: ['decision', 'summary', 'notes'], properties: {
      decision: { type: 'string', enum: ['approved', 'approved_as_noted', 'revise_resubmit', 'rejected'] },
      summary: { type: 'string', description: 'ملخص قصير للقرار بالعربية (سطرين كحد أقصى)' },
      notes: { type: 'array', items: { type: 'object', required: ['page', 'box', 'text', 'severity'], properties: {
        page: { type: 'integer', description: 'رقم الصفحة تبدأ من 1' },
        box: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4, description: '[x0,y0,x1,y1] كنسب من 0 إلى 1 من أعلى يسار الصفحة، حول العنصر المقصود' },
        text: { type: 'string', description: 'الملاحظة بالعربية، قصيرة ومباشرة' },
        severity: { type: 'string', enum: ['critical', 'major', 'minor'] } } } } } }
};
const DECISION = { approved: 'معتمد', approved_as_noted: 'معتمد مع الملاحظات', revise_resubmit: 'يُعاد تقديمه بعد التعديل', rejected: 'مرفوض' };
const DISC = { both: 'الكهرباء والميكانيكا', elec: 'الكهرباء', mech: 'الميكانيكا' };
async function callClaude(pid, fid, o) {
  const c = D.cfg; if (!c.key) throw new Error('حط مفتاح API الأول من ⚙ الإعدادات');
  const proj = D.projects.find(x => x.id === pid), content = []; let total = 0;
  const refSecs = ['ref', 'boq'].concat(o.kind === 'material' ? ['drw'] : o.kind === 'drawing' ? [] : []);
  for (const sec of refSecs) for (const f of D.files[pid][sec]) { if (f.id === fid) continue; const r = await fileBlock(f, 'مرجع (' + SECN[sec] + '): ' + f.name); if (r) { total += r.n; content.push(r.b); } }
  const inf = ['in', 'mat', 'drw'].flatMap(k => D.files[pid][k]).find(x => x.id === fid), inb = new Uint8Array(await api.kvGet('pjf:' + fid)); total += inb.length;
  if (total > 30 * 1048576) throw new Error('حجم الملفات كبير (' + sizeTxt(total) + ') — الحد حوالي 30MB. قلّل المراجع.');
  content.push({ type: 'document', title: 'الملف المراد مراجعته: ' + inf.name, source: { type: 'base64', media_type: 'application/pdf', data: b64(inb) } });
  content.push({ type: 'text', text: `المشروع: ${proj.name}\nالتخصص: ${DISC[o.disc]}\n${o.kind === 'material' ? 'ده طلب اعتماد مادة: راجع المادة المقترحة' : o.kind === 'drawing' ? 'ده مخطط: راجعه' : 'راجع الملف'} الأخير («${inf.name}») على أساس ملفات المراجع أعلاه (وكود البناء السعودي والأكواد المعتمدة لما المرجع ما يغطيش النقطة).${o.extra ? '\nتعليمات إضافية من المهندس: ' + o.extra : ''}\nسلّم النتيجة عبر الأداة submit_review.` });
  const system = `أنت مهندس استشاري سعودي خبير في ${DISC[o.disc]}، بتراجع تقارير ومخططات المقاولين نيابة عن ${WHO}.
القواعد:
- راجع الملف على أساس المراجع المرفقة فقط، ولو النقطة مش مغطاة فيها استند للكود السعودي SBC أو الأكواد المعتمدة وقول المرجع في الملاحظة.
- ما تخترعش معلومات ولا أرقام. لو مش متأكد من نقطة اكتب «يُراجع/يُتأكد» بدل ما تحكم.
- كل ملاحظة: جملة أو جملتين بالعربية بأسلوب استشاري مباشر وقوي (مثال: «يُلتزم بمقاس الكابل المعتمد بالمخططات.»)، من غير مقدمات.
- حدد صفحة الملاحظة وصندوق box حول العنصر المقصود بنسب الصفحة (من أعلى يسار الصفحة).
- ركّز على الملاحظات المؤثرة (مطابقة المواصفات والكميات والموديلات والمقاسات والحسابات والاعتمادات). ما تكررش نفس الملاحظة، وحد أقصى 25 ملاحظة.
${o.kind === 'material' ? '- ده طلب اعتماد مواد: قارن الماركة والموديل والمواصفات والقدرات والشهادات وبلد المنشأ بالمواصفات والكميات والمخططات، وحدد البيانات الناقصة.\n' : o.kind === 'drawing' ? '- ده مخطط: راجع المطابقة للعقد والمواصفات والكميات، المقياس والرموز واللوحة الرئيسية، التنسيق بين الأنظمة والأخطاء الواضحة.\n' : ''}- القرار: approved لو مفيش ملاحظات جوهرية، approved_as_noted لو ملاحظات بسيطة، revise_resubmit لو ملاحظات جوهرية، rejected لو مخالف للمواصفات.`;
  const body = { model: c.model, max_tokens: 8000, system, tools: [TOOL], tool_choice: { type: 'tool', name: 'submit_review' }, messages: [{ role: 'user', content }] };
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 600000);
  let r;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) });
  } catch (e) { throw new Error(e.name === 'AbortError' ? 'انتهى الوقت' : 'مفيش اتصال بالإنترنت أو الاتصال اتحجب'); } finally { clearTimeout(tm); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || ('HTTP ' + r.status);
    throw new Error(r.status === 401 ? 'مفتاح API غلط أو منتهي' : r.status === 429 ? 'تجاوزت حد الاستخدام، جرّب بعد شوية' : r.status === 413 ? 'الملفات كبيرة على الـAPI' : m);
  }
  const tu = (j.content || []).find(x => x.type === 'tool_use'); if (!tu) throw new Error('الرد مش مفهوم، جرّب تاني');
  return tu.input;
}
function jitterRect(b, hand) {
  const [x0, y0, x1, y1] = b, P = [];
  const seg = (ax, ay, bx, by) => { const n = hand ? 8 : 1; for (let i = 0; i < n; i++) { const t = i / n, j = hand ? (Math.random() - .5) * .0025 : 0; P.push([ax + (bx - ax) * t + j, ay + (by - ay) * t + j, .5]); } };
  seg(x0, y0, x1, y0); seg(x1, y0, x1, y1); seg(x1, y1, x0, y1); seg(x0, y1, x0, y0); P.push([x0, y0, .5]);
  return { t: 'pen', c: '#e11d1d', w: .0024, p: P };
}
function applyReview(pane, res, style) {
  const hand = style === 'hand', placed = [];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const free = (g, s) => !placed.some(q => q.g === g && !(s.x + s.w < q.x || q.x + q.w < s.x || s.y + s.h < q.y || q.y + q.h < s.y));
  const put = (g, s) => { g.strokes.push(s); placed.push({ g, x: s.x, y: s.y, w: s.w, h: s.h }); };
  (res.notes || []).forEach((n, i) => {
    const g = pane.pages[clamp((n.page | 0) - 1, 0, pane.pages.length - 1)]; if (!g) return;
    let [x0, y0, x1, y1] = (n.box || [.1, .1, .5, .2]).map(v => clamp(+v || 0, 0, 1)); if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0];
    if (x1 - x0 < .02) x1 = x0 + .02; if (y1 - y0 < .015) y1 = y0 + .015;
    g.strokes.push(jitterRect([x0, y0, x1, y1], hand));
    const col = n.severity === 'critical' ? '#c01010' : '#e11d1d';
    const s = makeText(g, (i + 1) + '- ' + n.text, 0, 0, { f: hand ? 'h' : undefined, c: col, maxW: clamp((x1 - x0) * 1.3, .22, .42) });
    s.x = clamp(s.r ? x1 - s.w : x0, .01, .99 - s.w); s.y = y0 - s.h - .004; if (s.y < .008) s.y = y1 + .004;
    s.y = clamp(s.y, .008, .99 - s.h);
    for (let k = 0; k < 25 && !free(g, s); k++) s.y = clamp(s.y + s.h * .9 + .004, .008, .99 - s.h);
    put(g, s);
  });
  const g0 = pane.pages[0];
  if (g0) {
    const t = makeText(g0, 'قرار المراجعة: ' + (DECISION[res.decision] || '') + (res.summary ? '\n' + res.summary : ''), .02, .012, { f: hand ? 'h' : undefined, c: res.decision === 'approved' ? '#15803d' : '#c01010', fs: hand ? .024 : .021, maxW: .6 });
    t.r = isAr(res.summary || 'ع') ? 1 : 0; if (t.r) t.x = .98 - t.w; g0.strokes.unshift(t);
  }
}
/* ---------- التقارير ---------- */
const RTYPES = { general: 'تقرير عام عن المشروع (نظرة شاملة)', contract: 'ملخص العقد وشروطه', qty: 'تقرير الكميات (جداول الكميات)', ipc: 'تقرير المستخلصات والموقف المالي', drawing: 'مراجعة المخططات (مطابقة العقد والمواصفات والكميات)', material: 'مراجعة المواد (مطابقة المواصفات والكميات والمخططات)', custom: 'تقرير مخصص (أكتب طلبي)' };
const RTOOL = {
  name: 'submit_report', description: 'تسليم التقرير النهائي', input_schema: { type: 'object', required: ['title', 'sections'], properties: {
    title: { type: 'string' }, subtitle: { type: 'string' },
    sections: { type: 'array', items: { type: 'object', required: ['heading'], properties: {
      heading: { type: 'string' }, paragraphs: { type: 'array', items: { type: 'string' } }, bullets: { type: 'array', items: { type: 'string' } },
      table: { type: 'object', properties: { headers: { type: 'array', items: { type: 'string' } }, rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } } } } } } },
    missing: { type: 'array', items: { type: 'string' }, description: 'معلومات مطلوبة وغير واردة في المستندات' } } }
};
async function sheetText(u8, name) {
  try {
    const X = await import('xlsx'), wb = X.read(u8, { type: 'array' }); let t = '';
    for (const n of wb.SheetNames) t += '## ورقة: ' + n + '\n' + X.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false }) + '\n';
    return t.slice(0, 250000);
  } catch (e) { return '(تعذّر قراءة ملف Excel ' + name + ')'; }
}
async function fileBlock(f, lab) {
  const bytes = await api.kvGet('pjf:' + f.id); if (!bytes) return null; const u8 = new Uint8Array(bytes);
  if (/\.(xlsx|xls)$/i.test(f.name) || /sheet|excel/i.test(f.type || '')) { const t = await sheetText(u8, f.name); return { b: { type: 'text', text: '--- ' + lab + ' (جدول) ---\n' + t }, n: t.length }; }
  if (/\.dxf$/i.test(f.name)) { const t = dxfSummary(bytes, f.name); return { b: { type: 'text', text: '--- ' + lab + ' (ملخص مخطط AutoCAD مستخرج من DXF) ---\n' + t }, n: t.length }; }
  if (/\.dwg$/i.test(f.name)) { const t = dwgInfo(u8, f.name); return { b: { type: 'text', text: '--- ' + lab + ' ---\n' + t }, n: t.length }; }
  if (isPdf(f)) return { b: { type: 'document', title: lab, source: { type: 'base64', media_type: 'application/pdf', data: b64(u8) } }, n: u8.length, big: 1 };
  if (/^image\/(png|jpe?g)/.test(f.type || '')) return { b: { type: 'image', source: { type: 'base64', media_type: f.type.replace('jpg', 'jpeg'), data: b64(u8) } }, n: u8.length, big: 1 };
  if (/text|csv|markdown/i.test(f.type || '') || /\.(txt|md|csv)$/i.test(f.name)) { const t = new TextDecoder().decode(u8).slice(0, 200000); return { b: { type: 'text', text: '--- ' + lab + ' ---\n' + t }, n: t.length }; }
  return null;
}
async function reportContent(pid) {
  const content = [], used = []; let total = 0;
  for (const sec of ['ref', 'boq', 'ipc', 'drw', 'mat', 'in']) for (const f of D.files[pid][sec]) {
    const lab = SECN[sec] + ': ' + f.name, r = await fileBlock(f, lab); if (!r) continue;
    total += r.n; if (total > 30 * 1048576) throw new Error('حجم ملفات المشروع كبير (' + sizeTxt(total) + '). الحد حوالي 30MB — احذف ملفات مش لازمة أو قسّم الطلب.');
    content.push(r.b); used.push(lab);
  }
  return { content, used };
}
async function callReport(pid, o) {
  const c = D.cfg; if (!c.key) throw new Error('حط مفتاح API الأول من ⚙ الإعدادات');
  const proj = D.projects.find(x => x.id === pid), { content, used } = await reportContent(pid);
  if (!content.length) throw new Error('مفيش ملفات في المشروع — ارفع العقد وجداول الكميات الأول.');
  const ask = { general: 'اكتب تقريرًا عامًا شاملًا عن المشروع: نبذة عن المشروع والأطراف، نطاق الأعمال، قيمة العقد ومدته وتواريخه، أهم شروط العقد (الدفعات، الغرامات، الضمان، الاستقطاعات)، ملخص الكميات والبنود الرئيسية وقيمتها، موقف المستخلصات إن وُجدت، أهم المخاطر والملاحظات.', contract: 'لخّص العقد بالتفصيل: الأطراف، النطاق، القيمة، المدة، شروط الدفع، الغرامات، الضمانات، الاستقطاعات، التغييرات والمطالبات، إنهاء العقد، وأي شروط خاصة أو مخاطر.', qty: 'اكتب تقريرًا عن الكميات: ملخص جداول الكميات حسب القسم/النظام، أهم البنود وكمياتها وأسعارها وإجمالياتها كما وردت، ومقارنة بين الجداول إن تعددت، وأي ملاحظات على البنود (غياب سعر، اختلاف وحدة، تكرار).', ipc: 'اكتب تقريرًا عن المستخلصات: رقم كل مستخلص وتاريخه وقيمته والإجمالي التراكمي والنسبة المنفذة من قيمة العقد والاستقطاعات والمبلغ الصافي، وأي ملاحظات.', drawing: 'راجع المخططات بالمشروع' + (o.focus ? ' وركّز على الملف «' + o.focus + '»' : '') + ': مطابقتها للعقد والمواصفات وجداول الكميات، الطبقات والبلوكات والتاجات والأطوال المستخرجة من DXF، أخطاء أو نواقص أو تعارضات بين الأنظمة، بنود ناقصة أو زائدة عن الكميات، ملاحظات تنفيذية. اذكر كل ملاحظة بمرجعها (طبقة/بلوك/نص/بند).', material: 'راجع طلبات اعتماد المواد بالمشروع: مطابقة كل مادة (الماركة/الموديل/المواصفات الفنية/القدرات/الشهادات/المعايير/بلد المنشأ) للمواصفات وجداول الكميات والمخططات، البيانات والشهادات الناقصة، وأعطِ توصية لكل مادة (معتمدة / معتمدة بملاحظات / تُعاد / مرفوضة) في جدول.', custom: o.extra || '' }[o.kind] + (o.kind !== 'custom' && o.extra ? '\nتعليمات إضافية من المهندس: ' + o.extra : '');
  content.push({ type: 'text', text: `المشروع: ${proj.name}\nالملفات المرفقة: ${used.join(' | ')}\n\nالمطلوب: ${ask}\n\nسلّم التقرير عبر الأداة submit_report.` });
  const system = `أنت مهندس استشاري سعودي بتكتب تقارير هندسية وتعاقدية لـ${WHO}.
القواعد الصارمة:
- اكتب من واقع المستندات المرفقة فقط. ممنوع اختراع أي رقم أو بند أو تاريخ أو شرط. المعلومة اللي مش موجودة اكتبها في الحقل missing وفي النص «غير وارد في المستندات المرفقة».
- الأرقام والبنود والكميات تُنقل كما وردت بالحرف (الوحدة والعملة كما هي). لو حسبت مجموعًا أو نسبة، وضّح إنه محسوب من الأرقام الواردة وكيف.
- اذكر مصدر كل معلومة مهمة بين قوسين بصيغة [اسم الملف، ص#] قدر الإمكان.
- أسلوب مهني واضح بالعربية، مقسّم لعناوين، واستخدم جداول للأرقام المتعددة. لا مقدمات ولا حشو.`;
  const body = { model: c.model, max_tokens: 12000, stream: true, system, tools: [RTOOL], tool_choice: { type: 'tool', name: 'submit_report' }, messages: [{ role: 'user', content }] };
  const ac = new AbortController(); let tm = setTimeout(() => ac.abort(), 600000), r;
  try { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) }); }
  catch (e) { clearTimeout(tm); throw new Error(e.name === 'AbortError' ? 'انتهى الوقت' : 'مفيش اتصال بالإنترنت أو الاتصال اتحجب'); }
  if (!r.ok) { clearTimeout(tm); const j = await r.json().catch(() => ({})), m = (j.error && j.error.message) || ('HTTP ' + r.status); throw new Error(r.status === 401 ? 'مفتاح API غلط أو منتهي' : r.status === 429 ? 'تجاوزت حد الاستخدام، جرّب بعد شوية' : r.status === 413 ? 'الملفات كبيرة على الـAPI' : m); }
  let json = '', stop = '', buf = ''; const rd = r.body.getReader(), dec = new TextDecoder(); let last = 0;
  try {
    for (;;) {
      const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); clearTimeout(tm); tm = setTimeout(() => ac.abort(), 180000);
      let i; while ((i = buf.indexOf('\n')) >= 0) { const ln = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!ln.startsWith('data:')) continue;
        let ev; try { ev = JSON.parse(ln.slice(5)); } catch (e) { continue; }
        if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'input_json_delta') { json += ev.delta.partial_json || ''; if (o.onProg && json.length - last > 400) { last = json.length; o.onProg(json.length); } }
        else if (ev.type === 'message_delta' && ev.delta && ev.delta.stop_reason) stop = ev.delta.stop_reason;
        else if (ev.type === 'error') throw new Error((ev.error && ev.error.message) || 'خطأ من الخدمة'); }
    }
  } catch (e) { if (e.name === 'AbortError') throw new Error('الاتصال وقف في النص — جرّب تاني'); throw e; } finally { clearTimeout(tm); }
  let out; try { out = JSON.parse(json); } catch (e) { throw new Error('الرد اتقطع قبل ما يكمل، جرّب تاني'); }
  if (stop === 'max_tokens') out.missing = (out.missing || []).concat('⚠ التقرير اتقطع لطول الرد — اطلب جزء محدد منه.');
  return out;
}
async function renderReport(res, projName) {
  await fontsReady;
  const W = 1240, H = 1754, M = 90, pages = []; let x, y;
  const newPage = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); y = M; pages.push(c); };
  const font = (px, b) => `${b ? 'bold ' : ''}${px}px ${FONT_T}`;
  const lines = (t, px, b, maxW) => { x.font = font(px, b); const out = []; for (const para of String(t == null ? '' : t).split('\n')) { let ln = ''; for (const w of para.split(/\s+/)) { const tt = ln ? ln + ' ' + w : w; if (x.measureText(tt).width > maxW && ln) { out.push(ln); ln = w; } else ln = tt; } out.push(ln); } return out; };
  const put = (t, px, o = {}) => { const rtl = isAr(String(t == null ? '' : t)), maxW = W - 2 * M - (o.indent || 0); for (const ln of lines(t, px, o.b, maxW)) { if (y + px * 1.5 > H - M - 40) newPage(); x.font = font(px, o.b); x.fillStyle = o.c || '#111'; x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left'; x.fillText(ln, rtl ? W - M - (o.indent || 0) : M + (o.indent || 0), y + px); y += px * (o.g || 1.5); } };
  const table = t => {
    const hd = (t.headers || []).map(String), rows = (t.rows || []).map(r => r.map(String)), n = Math.max(hd.length, ...rows.map(r => r.length), 1), cw = (W - 2 * M) / n, rtl = isAr(hd.join(' ') + (rows[0] || []).join(' ')), px = 23, pad = 10;
    const cx = i => rtl ? W - M - (i + 1) * cw : M + i * cw;
    const drawRow = (r, head) => {
      x.font = font(px, head); const cl = Array.from({ length: n }, (_, i) => lines(r[i] || '', px, head, cw - 2 * pad)), h = Math.max(...cl.map(a => a.length)) * px * 1.35 + 2 * pad;
      if (y + h > H - M - 40) newPage();
      if (head) { x.fillStyle = '#d7efe9'; x.fillRect(M, y, W - 2 * M, h); }
      x.strokeStyle = '#9aa7b8'; x.lineWidth = 1;
      cl.forEach((a, i) => { x.strokeRect(cx(i), y, cw, h); a.forEach((ln, k) => { const r2 = isAr(ln); x.font = font(px, head); x.fillStyle = '#111'; x.direction = r2 ? 'rtl' : 'ltr'; x.textAlign = r2 ? 'right' : 'left'; x.fillText(ln, r2 ? cx(i) + cw - pad : cx(i) + pad, y + pad + px + k * px * 1.35); }); });
      y += h;
    };
    if (hd.length) drawRow(hd, true); rows.forEach(r => drawRow(r, false)); y += 18;
  };
  newPage();
  put(res.title || 'تقرير', 46, { b: 1, c: '#0f766e', g: 1.4 });
  put((res.subtitle ? res.subtitle + ' — ' : '') + projName + ' — ' + new Date().toLocaleDateString('en-GB'), 26, { c: '#555' });
  y += 8; x.fillStyle = '#0f766e'; x.fillRect(M, y, W - 2 * M, 3); y += 26;
  for (const sc of res.sections || []) {
    if (y > H - 300) newPage();
    put(sc.heading || '', 34, { b: 1, c: '#0f766e', g: 1.6 });
    (sc.paragraphs || []).forEach(t => { put(t, 27, { g: 1.6 }); y += 6; });
    (sc.bullets || []).forEach(t => put('• ' + t, 27, { indent: 18, g: 1.55 }));
    if (sc.table && (sc.table.rows || []).length) { y += 6; table(sc.table); }
    y += 14;
  }
  if ((res.missing || []).length) { if (y > H - 300) newPage(); put('معلومات غير واردة في المستندات', 32, { b: 1, c: '#b45309', g: 1.6 }); res.missing.forEach(t => put('• ' + t, 26, { indent: 18 })); }
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages.length; i++) {
    const g = pages[i].getContext('2d'); g.font = font(20); g.fillStyle = '#777'; g.direction = 'ltr'; g.textAlign = 'center'; g.fillText(`${i + 1} / ${pages.length}`, W / 2, H - 44);
    const d = atob(pages[i].toDataURL('image/png').split(',')[1]), u = new Uint8Array(d.length); for (let k = 0; k < d.length; k++) u[k] = d.charCodeAt(k);
    const im = await pdf.embedPng(u), pg = pdf.addPage([595.28, 841.89]); pg.drawImage(im, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  return await pdf.save();
}
async function reportFlow(pid, preset) {
  const c = D.cfg; if (!c.key) { api.toast('حط مفتاح API الأول'); return settings(); }
  const p = D.projects.find(x => x.id === pid), n = SECS.filter(k => k !== 'rep').reduce((a, k) => a + D.files[pid][k].length, 0);
  const o = preset ? { extra: '' } : await modal(`<h3 style="margin:0 0 8px">📝 تقرير عن «${esc(p.name)}»</h3>
  <div class="sm">هيتكتب من ${n} ملف في المشروع (عقد، كميات، مستخلصات، مدخلات) ومن غير ما يخترع أي رقم. بياخد من نص دقيقة لكام دقيقة وبيتحاسب من حسابك.</div>
  <label>نوع التقرير</label><select name="kind">${Object.entries(RTYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
  <label>طلبك / تفاصيل إضافية (اختياري، ومطلوب في المخصص)</label><textarea name="extra" rows="3" placeholder="مثال: ركز على بنود الإنارة وشروط الدفع، أو: قارن الكميات بالمستخلص رقم 2"></textarea>
  <button class="g" data-ok>ابدأ</button><button data-x="">إلغاء</button>`);
  if (!o) return; if (preset) Object.assign(o, preset); if (o.kind === 'custom' && !o.extra.trim()) return api.toast('اكتب طلبك للتقرير المخصص');
  api.toast('⏳ جارٍ كتابة التقرير… ممكن ياخد كام دقيقة'); root.querySelector('[data-rp]') && (root.querySelector('[data-rp]').disabled = true);
  try {
    const t0 = Date.now(); o.onProg = n => api.toast('✍️ بيكتب التقرير… ' + Math.round(n / 4) + ' كلمة تقريبًا • ' + Math.round((Date.now() - t0) / 1000) + ' ث');
    const res = await callReport(pid, o), pdf = await renderReport(res, p.name);
    const nm = 'تقرير - ' + RTYPES[o.kind].split(' (')[0] + ' - ' + p.name + ' - ' + new Date().toISOString().slice(0, 10) + '.pdf';
    await addOutput(pid, nm, pdf, 'rep'); project(pid, 'rep'); api.toast('✅ التقرير جاهز في 📝 التقارير' + ((res.missing || []).length ? ` — فيه ${res.missing.length} معلومة غير واردة، راجعها في آخر التقرير` : ''));
  } catch (e) { project(pid); api.toast('❌ ' + e.message); }
}
async function reviewFlow(pid, fid) {
  const c = D.cfg;
  if (!c.key) { api.toast('حط مفتاح API الأول'); return settings(); }
  const rsec = ['in', 'mat', 'drw'].find(k => D.files[pid][k].some(x => x.id === fid)), f = D.files[pid][rsec].find(x => x.id === fid), kind = { in: 'report', mat: 'material', drw: 'drawing' }[rsec];
  const o = await modal(`<h3 style="margin:0 0 8px">🤖 مراجعة «${esc(f.name)}»</h3>
  <div class="sm" style="color:#93a3bf;font-size:12px">هيراجع على ${D.files[pid].ref.length} ملف مرجعي. المراجعة بتاخد من نص دقيقة لكام دقيقة وبتتحاسب من حسابك.</div>
  <label>كتابة الملاحظات</label><select name="style"><option value="typed">مطبوعة</option><option value="hand">خط يد</option></select>
  <label>التخصص</label><select name="disc"><option value="both">كهرباء وميكانيكا</option><option value="elec">كهرباء</option><option value="mech">ميكانيكا</option></select>
  <label>تعليمات إضافية (اختياري)</label><textarea name="extra" rows="2" placeholder="مثال: ركز على الكابلات ولوحات التوزيع"></textarea>
  <button class="g" data-ok>ابدأ المراجعة</button><button data-x="">إلغاء</button>`);
  if (!o) return; o.kind = kind;
  c.style = o.style; c.disc = o.disc; api.S.nstyle = o.style; save();
  root.hidden = true; api.toast('⏳ جارٍ المراجعة… ممكن تاخد كام دقيقة');
  try {
    const res = await callClaude(pid, fid, o);
    const bytes = await api.kvGet('pjf:' + fid);
    const pane = await api.openBytes(bytes.slice(0), f.name.replace(/\.pdf$/i, '') + '-مراجعة.pdf', { pid, sec: rsec, fid, review: true });
    if (!pane) return;
    await fontsReady; applyReview(pane, res, o.style); pane.pages.forEach(g => api.redraw(g)); api.autosave();
    api.toast(`✅ ${DECISION[res.decision] || ''} — ${(res.notes || []).length} ملاحظة. راجعها وعدّل (أداة تحديد)، وبعدين 💾 حفظ`);
  } catch (e) { root.hidden = false; project(pid, 'in'); api.toast('❌ ' + e.message); }
}

export async function initProj(a) {
  api = a; css(); await load(); a.S.nstyle = D.cfg.style;
  root = document.createElement('div'); root.id = 'pj'; root.hidden = true; document.body.appendChild(root);
  RS = initRepoSync({ D, secs: SECS, save, kvGet: k => api.kvGet(k), kvSet: (k, v) => api.kvSet(k, v), toast: m => api.toast(m), rerender: () => { if (!root.hidden) cur.pid ? project(cur.pid) : home(); }, after: () => folderSync(true) });
  if (DT) { addEventListener('focus', () => folderSync(true)); setInterval(() => folderSync(true), 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) folderSync(true); }); setTimeout(async () => { if (!(await DT.getRoot())) { const r = await modal(`<h3 style="margin:0 0 8px">📁 فولدر مشاريعك الأصلية</h3><div class="sm">${window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? 'اختار الفولدر اللي جواه فولدرات المشاريع اللي رفعتها (أو فولدر مشروع واحد). البرنامج هيتابع فولدرات المشاريع المرفوعة بس، وأي ملف جديد جواها يظهر لوحده في ثواني، وبنفس ترتيب اللابتوب. باقي الملفات على الجوال ما بيلمسهاش.' : 'اختار فولدر (مثلاً على D: مش C:). هيتعمل جواه فولدر لكل مشروع، وأي ملف تضيفه أو تعدّله في البرنامج بيتكتب فيه تلقائي، وأي ملف تحطه في الفولدر بيظهر في البرنامج.'}</div><button class="g" data-x="pick">اختيار الفولدر</button><button data-x="">بعدين</button>`); if (r === 'pick') await pickRootFlow(); } else folderSync(true); }, 1200); }
  if (hasLink()) setTimeout(() => RS.run(false), 2500);
  return { open: () => { root.hidden = false; cur.pid ? project(cur.pid) : home(); }, addOutput, pickStamp };
}
