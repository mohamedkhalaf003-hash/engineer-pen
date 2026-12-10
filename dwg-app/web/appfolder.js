/* فولدر التطبيق (أندرويد: ذاكرة داخلية عبر AppFolder • ويندوز: سطح المكتب عبر window.appFolderDesk) */
const clean = s => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim() || '_';
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function appFolder(root, label) {
  const C = typeof window !== 'undefined' ? window.Capacitor : null;
  const P = C && C.isNativePlatform && C.isNativePlatform() && C.registerPlugin ? C.registerPlugin('AppFolder') : null;
  const D = typeof window !== 'undefined' ? window.appFolderDesk : null;
  const AF = { root, ok: !!(P || D), native: !!P, desk: !!D, _ready: null };
  AF.access = async () => P ? (await P.access()).granted : !!D;
  AF.request = async () => { if (P) await P.requestAccess(); };
  AF.ready = async () => { if (!AF.ok) return false; try { if (P) { if (!(await P.access()).granted) return false; await P.ensure({ root }); } else await D.ensure(root); return true; } catch (e) { return false; } };
  AF.write = async (rel, data) => {
    if (!(await AF.ready())) return false;
    const u8 = typeof data === 'string' ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data);
    try {
      if (D) { await D.write(root, rel, u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)); return true; }
      const CH = 786432; if (!u8.length) await P.write({ root, rel, data: '', append: false });
      for (let i = 0; i < u8.length; i += CH) await P.write({ root, rel, data: b64(u8.subarray(i, i + CH)), append: i > 0 });
      return true;
    } catch (e) { return false; }
  };
  AF.scan = async () => { if (!(await AF.ready())) return []; try { return P ? (await P.scan({ root })).files : await D.scan(root); } catch (e) { return []; } };
  AF.dirs = async () => { if (!(await AF.ready())) return []; try { return P ? (await P.scan({ root })).dirs || [] : await D.dirs(root); } catch (e) { return []; } };
  AF.read = async rel => {
    try {
      if (D) return await D.read(root, rel);
      const parts = []; let off = 0, size = 1; const CH = 1500000;
      while (off < size) { const r = await P.read({ root, rel, offset: off, length: CH }); size = r.size; const u = unb64(r.data); if (!u.length) break; parts.push(u); off += u.length; }
      const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out.buffer;
    } catch (e) { return null; }
  };
  AF.open = async () => { try { if (P) await P.open({ root }); else if (D) await D.open(root); } catch (e) { } };
  /* أول تشغيل: يطلب إذن الملفات (ضغطة واحدة) وبعدين يعمل الفولدر ويثبّت اختصاره على شاشة الجوال */
  AF.init = async (toast) => {
    if (!AF.ok) return false;
    let g = await AF.access();
    if (!g && P) {
      toast && toast('📁 اسمح للتطبيق بالوصول للملفات علشان يعمل فولدر «' + root + '»');
      await AF.request();
      await new Promise(res => { const f = async () => { if (await AF.access()) { document.removeEventListener('visibilitychange', f); res(); } }; document.addEventListener('visibilitychange', f); setTimeout(res, 120000); });
      g = await AF.access();
    }
    if (!g) return false;
    const ok = await AF.ready();
    if (ok && P) { try { if (!localStorage.getItem('af:pin:' + root)) { localStorage.setItem('af:pin:' + root, '1'); await P.pin({ root, label: label || root }); } } catch (e) { } }
    return ok;
  };
  AF.out = (name, data) => AF.write('مخرجات/' + clean(name), data);
  AF.backup = (name, getText) => { clearTimeout(AF._bt); AF._bt = setTimeout(async () => { try { await AF.write('نسخة احتياطية/' + clean(name), getText()); } catch (e) { } }, 6000); };
  /* استيراد: أي ملف يتحط في «استيراد» يدخل التطبيق مرة واحدة */
  AF.watch = (handler, toast) => {
    const KEY = 'af:done:' + root; let done = {}; try { done = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { }
    let busy = false;
    const run = async () => {
      if (busy || !(await AF.ready())) return; busy = true;
      try {
        const all = await AF.scan();
        if (!all.some(f => f.rel === 'استيراد/اقرأني.txt')) await AF.write('استيراد/اقرأني.txt', 'أي ملف تحطه في الفولدر ده بيدخل «' + (label || root) + '» لوحده أول ما تفتح التطبيق.');
        const L = all.filter(f => f.rel.startsWith('استيراد/') && f.name !== 'اقرأني.txt'); let n = 0;
        for (const f of L) {
          const k = f.rel + '|' + f.size + '|' + Math.round(f.mtime); if (done[k]) continue;
          const buf = await AF.read(f.rel); if (!buf) continue;
          let ok = false; try { ok = await handler(f.name, buf); } catch (e) { }
          done[k] = 1; if (ok) n++;
        }
        try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { }
        if (n && toast) toast('📥 دخل ' + n + ' ملف من فولدر «' + (label || root) + '»');
      } finally { busy = false; }
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
    setInterval(run, 45000); setTimeout(run, 4000); return run;
  };
  return AF;
}
/* واجهة «desktop» لمراجعة المشاريع على الجوال (نفس عقد نسخة اللابتوب) فوق فولدر التطبيق */
export function desktopShim(AF) {
  const rootPath = '/storage/emulated/0/' + AF.root, pdir = n => clean(n);
  return {
    getRoot: async () => (await AF.ready()) ? rootPath : '', pickRoot: async () => (await AF.init()) ? rootPath : null,
    folder: async (pid, name) => (await AF.ready()) ? rootPath + '/' + pdir(name) : null, pickFolder: async (pid, name) => (await AF.ready()) ? rootPath + '/' + pdir(name) : null,
    write: async (pid, name, sec, fname, buf, sub) => { const p = [pdir(name)]; if (sec) p.push(sec); if (sub) String(sub).split(/[\\/]+/).filter(Boolean).forEach(x => p.push(clean(x))); p.push(clean(fname)); return (await AF.write(p.join('/'), buf)) ? p.join('/') : null; },
    scan: async (pid, name) => { const pre = pdir(name) + '/', L = await AF.scan(); return L.filter(f => f.rel.startsWith(pre)).map(f => { const rel = f.rel.slice(pre.length); return { sec: rel.includes('/') ? rel.split('/')[0] : '', rel, name: f.name, size: f.size, mtime: f.mtime }; }); },
    dirs: async () => AF.dirs(),
    read: async (pid, name, rel) => AF.read(pdir(name) + '/' + rel), open: async () => AF.open()
  };
}

/* واجهة «desktop» لمراجعة المشاريع على الجوال فوق الفولدر الرئيسي اللي اخترته (SAF دائم) */
export function desktopShimSAF(FP) {
  const pdir = n => clean(n); let linkedName = null; const PC = {};
  const name = async () => { if (linkedName) return linkedName; try { const r = await FP.linked(); if (r.linked) linkedName = r.name; } catch (e) { } return linkedName; };
  const guard = async f => { if (!(await name())) return null; try { return await f(); } catch (e) { return null; } };
  /* بنفحص فولدر المشروع ده بس (مش الفولدر المربوط كله) */
  const P = async n => { const k = pdir(n), c = PC[k]; if (c && Date.now() - c.t < 2500) return c.r; const r = await FP.lscan({ dir: k }); PC[k] = { t: Date.now(), r }; return r; };
  return {
    getRoot: async () => (await name()) || '',
    pickRoot: async () => { try { const r = await FP.link(); linkedName = r.name; for (const k in PC) delete PC[k]; return r.name; } catch (e) { return null; } },
    folder: async (pid, n) => { const r = await name(); return r ? r + '/' + pdir(n) : null; },
    pickFolder: async (pid, n) => { const r = await name(); return r ? r + '/' + pdir(n) : null; },
    dirs: async () => (await guard(async () => (await FP.lscan({})).dirs)) || [],
    write: async (pid, n, sec, fname, buf, sub) => guard(async () => {
      const r = await P(n), p = r.found ? (r.actual ? [r.actual] : []) : [pdir(n)]; if (sec) p.push(sec); if (sub) String(sub).split(/[\\/]+/).filter(Boolean).forEach(x => p.push(clean(x))); p.push(clean(fname));
      const u8 = new Uint8Array(buf), CH = 786432, rel = p.join('/');
      if (!u8.length) await FP.lwrite({ rel, data: '', append: false });
      for (let i = 0; i < u8.length; i += CH) await FP.lwrite({ rel, data: b64(u8.subarray(i, i + CH)), append: i > 0 });
      delete PC[pdir(n)]; return rel;
    }),
    scan: async (pid, n) => (await guard(async () => { const r = await P(n); if (!r.found) return []; return (r.files || []).map(f => ({ sec: f.rel.includes('/') ? f.rel.split('/')[0] : '', rel: f.rel, name: f.name, size: f.size, mtime: f.mtime })); })) || [],
    read: async (pid, n, rel) => guard(async () => {
      const r = await P(n); if (!r.found) return null;
      const parts = []; let off = 0, size = 1; const CH = 1500000, full = (r.actual ? r.actual + '/' : '') + rel;
      while (off < size) { const q = await FP.lread({ rel: full, offset: off, length: CH }); const u = unb64(q.b64 || ''); if (!u.length) break; parts.push(u); off += u.length; if (q.n < CH) break; }
      const out = new Uint8Array(parts.reduce((a, q) => a + q.length, 0)); let o = 0; parts.forEach(q => { out.set(q, o); o += q.length; }); return out.buffer;
    }),
    open: async () => { }
  };
}
