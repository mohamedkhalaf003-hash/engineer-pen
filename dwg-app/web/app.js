import { appFolder } from './appfolder.js';
import { libSave, libList, libRead, libDelete, libShare, humanSize } from './library.js';
import { parseDxf } from './dxf.js';
import { renderPages, makePdfMulti, pagesToPdf, canvasJpeg, decodeDxf, buildModel } from './layoutpdf.js';
const $ = s => document.querySelector(s);
const AF = appFolder('تحويل الأوتوكاد');
let items = [], busy = false, stop = false, G = null, W = null, wseq = 0, gUses = 0; const wait = {};
/* حارس الوقت: أي خطوة تتأخر بزيادة تتوقف برسالة واضحة بدل ما البرنامج يفضل ساكت وكأنه هنج */
let skipNow = null; const MB = n => n / 1048576, sleep = ms => new Promise(r => setTimeout(r, ms));
const fmtSec = s => s < 60 ? s + ' ث' : Math.floor(s / 60) + ' د ' + String(s % 60).padStart(2, '0') + ' ث';
function guard(p, ms, kill, what) {
  return new Promise((res, rej) => {
    let done = false, t = null; const fin = f => v => { if (done) return; done = true; clearTimeout(t); skipNow = null; f(v); }, ok = fin(res), no = fin(rej);
    t = setTimeout(() => { try { kill && kill(); } catch (e) { } no(new Error(what + ' أخدت أكتر من ' + (ms / 60000).toFixed(1) + ' دقيقة واتوقفت — الملف تقيل. جرّبه لوحده أو اختار DXF بس')); }, ms);
    skipNow = () => { try { kill && kill(); } catch (e) { } no(new Error('اتخطّيت الملف ده')); };
    p.then(ok, no);
  });
}
const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 4000); };
const log = m => { $('#log').textContent = m; };
const human = n => '\u2066' + (n > 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB') + '\u2069';
const baseName = n => n.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*]/g, '_') || 'drawing';
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()); };

/* ---------- المحركات ---------- */
function dwgWorker() {
  if (W) return W; W = new Worker('./worker.js', { type: 'module' });
  W.onmessage = e => { const w = wait[e.data.id]; if (w) { delete wait[e.data.id]; e.data.ok ? w.res(e.data) : w.rej(new Error(e.data.err)); } };
  W.onerror = () => { for (const k in wait) { wait[k].rej(new Error('تعذر تشغيل محرك DWG (الملف كبير أو الذاكرة خلصت)')); delete wait[k]; } try { W.terminate(); } catch (e) { } W = null; };
  return W;
}
const endWorker = () => { if (W) { try { W.terminate(); } catch (e) { } W = null; } for (const k in wait) delete wait[k]; };
const toDxf = (buf, target, mode) => { const sz = buf.byteLength; return guard(new Promise((res, rej) => { const id = ++wseq; wait[id] = { res, rej }; dwgWorker().postMessage({ id, buf, target, mode }, [buf]); }), Math.min(900e3, 90e3 + 20e3 * MB(sz)), endWorker, 'قراءة الملف'); };
const loadScript = src => new Promise((res, rej) => { if (window.initGdalJs) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('تعذر تحميل محرك DGN')); document.head.appendChild(s); });
const killG = () => { if (G) { try { G.terminate(); } catch (e) { } G = null; gUses = 0; } };
const gstep = (p, bytes, what) => guard(p, Math.min(900e3, 120e3 + 40e3 * MB(bytes)), killG, what);
const gclose = async (g, ds) => { if (G !== g) return; try { await Promise.race([g.close(ds), sleep(5000)]); } catch (e) { } };
async function gdal(fresh) {
  if (fresh && G) { try { G.terminate(); } catch (e) { } G = null; gUses = 0; }
  if (G) return G; await loadScript('./lib/gdal/gdal3.js');
  G = await guard(window.initGdalJs({ path: 'lib/gdal', useWorker: true }), 240e3, killG, 'تشغيل محرك DGN'); return G;
}
async function toDgn(dxfBytes, name, threeD, big) {
  const g = await gdal(big || gUses >= 6), seedName = threeD ? 'seed_3d.dgn' : 'seed_2d.dgn', sz = dxfBytes.length; gUses++;
  const seed = new File([await (await fetch('./lib/' + seedName)).arrayBuffer()], seedName), src = new File([dxfBytes], name + '.dxf');
  const r = await gstep(g.open([src, seed]), sz, 'فتح الرسم'); const ds = r.datasets.find(d => /\.dxf$/i.test(d.path));
  if (!ds) throw new Error('GDAL ما قدرش يفتح الـDXF');
  let bytes; try {
    const out = await gstep(g.ogr2ogr(ds, ['-f', 'DGN', '-dsco', 'SEED=/input/' + seedName, '-skipfailures'], name), sz, 'تحويل DGN');
    bytes = await gstep(g.getFileBytes(out), sz, 'قراءة DGN');
  } finally { await gclose(g, ds); }
  if (!bytes || bytes.length < 100) throw new Error('التحويل لـDGN طلع فاضي');
  return bytes;
}

async function toSafeDxf(dxfBytes, name, big) {
  const g = await gdal(big || gUses >= 6), sz = dxfBytes.length; gUses++;
  const src = new File([dxfBytes], name + '.dxf'), r = await gstep(g.open([src]), sz, 'فتح الرسم'); const ds = r.datasets.find(d => /\.dxf$/i.test(d.path));
  if (!ds) throw new Error('GDAL ما قدرش يفتح الـDXF');
  let bytes; try { const out = await gstep(g.ogr2ogr(ds, ['-f', 'DXF', '-skipfailures'], name + '_safe'), sz, 'تحويل DXF الآمن'); bytes = await gstep(g.getFileBytes(out), sz, 'قراءة DXF الآمن'); } finally { await gclose(g, ds); }
  if (!bytes || bytes.length < 100) throw new Error('التحويل لـDXF الآمن طلع فاضي');
  return bytes;
}

/* ---------- حفظ وتنزيل ---------- */
function saveBlob(name, bytes) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
async function share(name, bytes) {
  const C = window.Capacitor; if (!(C && C.isNativePlatform && C.isNativePlatform())) return false;
  try {
    const FS = C.registerPlugin('Filesystem'), SH = C.registerPlugin('Share'); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const w = await FS.writeFile({ path: name, data: btoa(s), directory: 'CACHE' }); await SH.share({ title: name, url: w.uri, dialogTitle: 'حفظ / إرسال ' + name }); return true;
  } catch (e) { return false; }
}
const getBytes = async o => { if (o.bytes) return o.bytes instanceof Blob ? new Uint8Array(await o.bytes.arrayBuffer()) : o.bytes; if (o.rel) { const ab = await AF.read(o.rel); if (ab) return new Uint8Array(ab); } return null; };
async function download(o) {
  const bytes = await getBytes(o);
  if (!bytes) { toast('الملف مش لاقيه — حوّل الملفات تاني'); return; }
  if (!(await share(o.name, bytes))) saveBlob(o.name, bytes);
}

async function openOut(o) {
  if (window.dwgDesk && o.rel) { const r = await window.dwgDesk.open(o.rel); if (r) toast('مفيش برنامج مرتبط بالامتداد ده: ' + r); return; }
  await download(o);
}
/* تنزيل الكل: لابتوب = تختار فولدر وبيتنسخوا فيه | جوال/متصفح = ملف ZIP واحد */
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0; const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
  for (const f of files) {
    const nm = enc.encode(f.name), c = f.crc, h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, c, true); h.setUint32(18, f.len, true); h.setUint32(22, f.len, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, f.bytes);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(12, dt, true); e.setUint16(14, dd, true); e.setUint32(16, c, true); e.setUint32(20, f.len, true); e.setUint32(24, f.len, true); e.setUint16(28, nm.length, true); e.setUint32(42, off, true);
    cen.push(new Uint8Array(e.buffer), nm); off += 30 + nm.length + f.len;
  }
  const cs = cen.reduce((a, x) => a + x.length, 0), z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, cs, true); z.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(z.buffer)]);
}
async function downloadAll() {
  const outs = items.flatMap(i => i.out || []); if (!outs.length) { toast('مفيش ملفات متحوّلة لسه'); return; }
  try {
    if (window.dwgDesk && outs.every(o => o.rel)) { const r = await window.dwgDesk.exportAll(outs.map(o => o.rel)); if (r && r.dest) toast('✔ اتنسخ ' + r.n + ' ملف إلى ' + r.dest); return; }
    if (window.showDirectoryPicker) {
      const dir = await window.showDirectoryPicker({ mode: 'readwrite' }); let n = 0;
      for (const o of outs) { const bytes = await getBytes(o); if (!bytes) continue; const fh = await dir.getFileHandle(o.name, { create: true }), w = await fh.createWritable(); await w.write(bytes); await w.close(); n++; }
      toast('✔ اتحفظ ' + n + ' ملف'); return;
    }
    toast('بجهّز ملف ZIP…'); const files = []; for (const o of outs) { const bytes = await getBytes(o); if (bytes) files.push({ name: o.name, bytes: new Blob([bytes]), len: bytes.length, crc: crc32(bytes) }); }
    const blob = zip(files), name = 'تحويل-الأوتوكاد-' + stamp() + '.zip', u8 = new Uint8Array(await blob.arrayBuffer());
    if (!(await share(name, u8))) saveBlob(name, u8);
  } catch (e) { if (e && e.name !== 'AbortError') toast('❌ ' + (e.message || e)); }
}
/* ---------- القايمة ---------- */
function draw() {
  const q = $('#q'); q.innerHTML = '';
  items.forEach((it, i) => {
    const d = document.createElement('div'); d.className = 'it ' + it.st;
    const ic = { wait: '⏳', run: '⚙️', ok: '✅', err: '❌' }[it.st];
    d.innerHTML = '<div class="h"><span class="ic"></span><div><b></b><small></small></div></div><div class="o"></div>';
    d.querySelector('.ic').textContent = ic; d.querySelector('b').textContent = it.file.name;
    d.querySelector('small').textContent = human(it.file.size) + (it.st === 'err' ? ' — ' + it.err : it.st === 'run' ? ' — ' + (it.msg || 'بيتحوّل…') : it.ver ? ' — ' + it.ver : '');
    const o = d.querySelector('.o');
    (it.out || []).forEach(x => { const w = document.createElement('span'); w.className = 'ob'; const a = document.createElement('button'); a.className = 'b'; a.textContent = '▶ ' + x.name; a.title = 'فتح بالأوتوكاد'; a.onclick = () => openOut(x); const b = document.createElement('button'); b.className = 'b s'; b.textContent = '💾'; b.title = 'حفظ ' + human(x.size); b.onclick = () => download(x); w.append(a, b); o.appendChild(w); });
    if (it.st === 'wait' && !busy) { const r = document.createElement('button'); r.className = 'x'; r.textContent = '✕'; r.onclick = () => { items.splice(i, 1); draw(); sum(); }; d.appendChild(r); }
    q.appendChild(d);
  });
}
function sum() {
  const tot = items.reduce((a, x) => a + x.file.size, 0), done = items.filter(x => x.st === 'ok' || x.st === 'err').length;
  $('#cnt').textContent = items.length ? items.length + ' ملف — ' + human(tot) : '';
  $('#pb').style.width = items.length ? Math.round(100 * done / items.length) + '%' : '0';
  $('#go').disabled = $('#gopdf').disabled = busy || !items.some(x => x.st === 'wait'); $('#clr').disabled = busy; $('#stp').hidden = !busy; $('#skp').hidden = !busy;
}
function add(files) {
  const ok = [...files].filter(f => /\.(dwg|dxf)$/i.test(f.name)); const bad = files.length - ok.length;
  const have = new Set(items.map(x => x.file.name + '|' + x.file.size));
  let n = 0; for (const f of ok) { const k = f.name + '|' + f.size; if (!have.has(k)) { have.add(k); items.push({ file: f, st: 'wait', out: [] }); n++; } }
  if (bad) toast('اتجاهلت ' + bad + ' ملف مش DWG/DXF'); if (!n && !bad) toast('الملفات دي موجودة في القايمة');
  draw(); sum(); log(items.length ? 'جاهز. اختار الصيغة واضغط «حوّل الكل».' : 'اختار ملفات الأول.'); $('#hintdxf').hidden = !items.some(x => /\.dxf$/i.test(x.file.name));
}

/* ---------- التحويل ---------- */
let combined = [];
async function one(it, want, threeD, folder, ver) {
  const base = baseName(it.file.name), isDxf = /\.dxf$/i.test(it.file.name), big = it.file.size > 25e6;
  it.msg = 'قراءة الملف'; draw(); const src = await it.file.arrayBuffer(); let dxf, info;
  it.msg = isDxf ? 'تظبيط الـDXF' : 'DWG → DXF'; draw();
  try { const r = await toDxf(src, ver, isDxf ? 'fix' : 'dwg'); dxf = new Uint8Array(r.bytes); info = r.info; } finally { endWorker(); }
  it.ver = 'DXF ' + info.out + (info.src !== info.out ? ' (الأصل ' + info.src + ')' : '');
  const put = async (name, bytes) => { try { await libSave(name, bytes); } catch (e) { } const rel = folder + '/' + name, saved = await AF.write(rel, bytes); it.out.push({ name, size: bytes.length, rel: saved ? rel : null, bytes: saved ? null : new Blob([bytes]) }); };
  if (want.includes('dxf')) await put(base + (isDxf ? '_' + info.out : '') + '.dxf', dxf);
  if (want.includes('dxfs')) { it.msg = 'DXF آمن'; draw(); const sd = await toSafeDxf(dxf, base, big); await put(base + '_safe.dxf', sd); }
  if (want.includes('pdf')) {
    it.msg = 'قراءة الرسم'; draw(); await new Promise(r => setTimeout(r, 20)); const M = parseDxf(decodeDxf(dxf)); if (!M.ents.length && !M.layouts.length) throw new Error('الملف مفيهوش رسم يتحوّل PDF');
    const R = buildModel(M), pages = await renderPages(M, R, { dpi: +$('#pdpi').value, scope: $('#pscope').value }, m => { it.msg = 'PDF — ' + m; draw(); });
    if (!pages.length) throw new Error('مفيش صفحات تتحوّل');
    it.msg = 'تجميع الـPDF'; draw(); it.pages = pages.length;
    if ($('#pcomb').checked) { for (const p of pages) { p.jpeg = await canvasJpeg(p.canvas); p.canvas.width = p.canvas.height = 1; p.canvas = null; p.name = base + ' — ' + p.name; combined.push(p); } }
    else await put(base + '.pdf', await pagesToPdf(pages));
  }
  if (want.includes('dgn')) { it.msg = 'DXF → DGN'; draw(); const dgn = await toDgn(dxf, base, threeD, big); await put(base + '.dgn', dgn); }
}
async function go(only) {
  if (busy) return; combined = []; const want = only || [...document.querySelectorAll('input[name=fmt]:checked')].map(x => x.value).filter(v => v !== 'pdf'), threeD = $('#d3').checked, ver = +$('#ver').value;
  if (!want.length) { toast('اختار DXF أو DGN (أو الاتنين)'); return; }
  busy = true; stop = false; const folder = stamp(), t0 = Date.now(); await AF.init(toast).catch(() => { });
  const tick = setInterval(() => { const it = items.find(x => x.st === 'run'); if (!it) return; const sc = document.querySelector('.it.run small'); if (sc) sc.textContent = human(it.file.size) + ' — ' + (it.msg || 'بيتحوّل…') + ' · ' + fmtSec(Math.round((Date.now() - it.t0) / 1000)); }, 1000);
  const todo = items.filter(x => x.st === 'wait'); let ok = 0, bad = 0;
  for (let i = 0; i < todo.length; i++) {
    if (stop) break; const it = todo[i]; it.st = 'run'; it.out = []; it.t0 = Date.now(); log('(' + (i + 1) + ' / ' + todo.length + ') ' + it.file.name); draw(); sum();
    try { await one(it, want, threeD, folder, ver); it.st = 'ok'; ok++; } catch (e) { it.st = 'err'; it.err = e.message || String(e); bad++; }
    it.msg = ''; draw(); sum();
  }
  if (combined.length) { try { const pdf = makePdfMulti(combined), name = 'الكل-' + stamp() + '.pdf'; try { await libSave(name, pdf); } catch (e) { } const rel = folder + '/' + name, saved = await AF.write(rel, pdf); items.unshift({ file: { name: '📚 PDF واحد لكل الملفات', size: pdf.length }, st: 'ok', ver: combined.length + ' صفحة', out: [{ name, size: pdf.length, rel: saved ? rel : null, bytes: saved ? null : new Blob([pdf]) }] }); } catch (e) { log('فشل تجميع الـPDF: ' + (e.message || e)); } combined = []; }
  clearInterval(tick); skipNow = null; busy = false; items.filter(x => x.st === 'run').forEach(x => x.st = 'wait'); draw(); sum();
  const secs = Math.round((Date.now() - t0) / 1000);
  log((stop ? '⏹ اتوقف — ' : '✔ خلص — ') + 'نجح ' + ok + (bad ? ' وفشل ' + bad : '') + ' في ' + (secs > 90 ? Math.round(secs / 60) + ' دقيقة' : secs + ' ثانية') + '. اضغط «تنزيل الكل» أو ▶ على أي ملف.'); toast(bad ? 'خلص — في ' + bad + ' ملف فشل' : '✔ تم التحويل');
}

/* ---------- إدخال الملفات ---------- */
$('#file').onchange = e => { add(e.target.files); e.target.value = ''; };
$('#dir').onchange = e => { add(e.target.files); e.target.value = ''; };
$('#drop').onclick = () => $('#file').click();
async function walk(entry, out) {
  if (entry.isFile) await new Promise(r => entry.file(f => { out.push(f); r(); }, r));
  else if (entry.isDirectory) { const rd = entry.createReader(); for (;;) { const es = await new Promise(r => rd.readEntries(r, () => r([]))); if (!es.length) break; for (const x of es) await walk(x, out); } }
}
['dragover', 'dragenter'].forEach(ev => addEventListener(ev, e => { e.preventDefault(); $('#drop').classList.add('on'); }));
addEventListener('dragleave', e => { e.preventDefault(); $('#drop').classList.remove('on'); });
addEventListener('drop', async e => {
  e.preventDefault(); $('#drop').classList.remove('on'); const out = [], its = e.dataTransfer.items;
  if (its && its.length && its[0].webkitGetAsEntry) { const es = [...its].map(i => i.webkitGetAsEntry()).filter(Boolean); for (const en of es) await walk(en, out); } else out.push(...e.dataTransfer.files);
  add(out);
});
$('#go').onclick = () => go(); $('#gopdf').onclick = () => go(['pdf']); $('#stp').onclick = () => { stop = true; log('بوقف…'); if (skipNow) skipNow(); };
$('#skp').onclick = () => { if (skipNow) { log('بتخطّى الملف الحالي…'); skipNow(); } };
$('#clr').onclick = () => { items = []; draw(); sum(); log('اختار ملفات الأول.'); };
$('#dlall').onclick = downloadAll;
$('#dirb').onclick = () => $('#dir').click();
if (!window.Capacitor || !(window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) $('#dirb').hidden = false;
AF.init && AF.init(toast).catch(() => { }); draw(); sum();

/* ---------- المحفوظات (جوه التطبيق بس) ---------- */
async function libSheet() {
  let sh = document.getElementById('shLib');
  if (!sh) { sh = document.createElement('div'); sh.id = 'shLib'; sh.style.cssText = 'position:fixed;inset:0;background:#000b;z-index:50;display:flex;align-items:flex-end;justify-content:center'; document.body.appendChild(sh); sh.onclick = e => { if (e.target === sh) sh.style.display = 'none'; }; }
  sh.style.display = 'flex'; sh.innerHTML = '';
  const box = document.createElement('div'); box.style.cssText = 'background:#0f2238;color:#e8f1ff;width:100%;max-width:560px;max-height:80vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px;direction:rtl'; sh.appendChild(box);
  const h = document.createElement('div'); h.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px'; h.innerHTML = '<b>📁 المحفوظات</b>'; const x = document.createElement('button'); x.textContent = '✕'; x.onclick = () => sh.style.display = 'none'; h.appendChild(x); box.appendChild(h);
  const fl = await libList();
  if (!fl.length) { const p = document.createElement('p'); p.style.color = '#8fb0d0'; p.textContent = 'مفيش حاجة محفوظة لسه. كل ملف تحوّله هيتحفظ هنا لوحده.'; box.appendChild(p); return; }
  for (const f of fl) {
    const d = document.createElement('div'); d.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #16314f';
    const n = document.createElement('div'); n.style.cssText = 'flex:1;min-width:0;direction:ltr;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; n.textContent = (/\.pdf$/i.test(f.name) ? '📄 ' : '📐 ') + f.name; const sm = document.createElement('small'); sm.style.cssText = 'display:block;color:#8fb0d0'; sm.textContent = humanSize(f.size) + ' · ' + new Date(f.mtime).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }); n.appendChild(sm); d.appendChild(n);
    const mk = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; d.appendChild(b); };
    mk('مشاركة', () => libShare(f.name)); mk('🗑', async () => { if (confirm('تمسح ' + f.name + ' ؟')) { await libDelete(f.name); libSheet(); } }); box.appendChild(d);
  }
}
{ const b = document.createElement('button'); b.id = 'blib'; b.textContent = '📁 المحفوظات'; b.style.cssText = 'margin-top:8px;width:100%'; b.onclick = libSheet; const g = document.getElementById('gopdf'); g.parentNode.insertBefore(b, g.nextSibling); }

/* ---------- تبويبات: DXF/DGN و PDF قسمين منفصلين ---------- */
document.querySelectorAll('#mtabs button').forEach(b => b.onclick = () => { document.querySelectorAll('#mtabs button').forEach(x => x.classList.toggle('on', x === b)); $('#pcad').hidden = b.dataset.m !== 'cad'; $('#ppdf').hidden = b.dataset.m !== 'pdf'; });
