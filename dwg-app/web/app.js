import { appFolder } from './appfolder.js';
const $ = s => document.querySelector(s);
const AF = appFolder('تحويل الأوتوكاد');
let file = null, busy = false, G = null, W = null, wseq = 0; const wait = {};
const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 4000); };
const log = m => { $('#log').textContent = m; };
const human = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

function dwgWorker() {
  if (W) return W; W = new Worker('./worker.js', { type: 'module' });
  W.onmessage = e => { const w = wait[e.data.id]; if (w) { delete wait[e.data.id]; e.data.ok ? w.res(e.data.bytes) : w.rej(new Error(e.data.err)); } };
  W.onerror = e => { for (const k in wait) { wait[k].rej(new Error('تعذر تشغيل محرك DWG')); delete wait[k]; } W = null; };
  return W;
}
const toDxf = buf => new Promise((res, rej) => { const id = ++wseq; wait[id] = { res, rej }; dwgWorker().postMessage({ id, buf }, [buf]); });

function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('تعذر تحميل ' + src)); document.head.appendChild(s); }); }
async function gdal() {
  if (G) return G; await loadScript('./lib/gdal/gdal3.js');
  G = await window.initGdalJs({ path: 'lib/gdal', useWorker: true }); return G;
}
async function toDgn(dxfBytes, name, threeD) {
  const g = await gdal(), seedName = threeD ? 'seed_3d.dgn' : 'seed_2d.dgn';
  const seed = new File([await (await fetch('./lib/' + seedName)).arrayBuffer()], seedName);
  const src = new File([dxfBytes], name + '.dxf');
  const r = await g.open([src, seed]); const ds = r.datasets.find(d => /\.dxf$/i.test(d.path));
  if (!ds) throw new Error('GDAL ما قدرش يفتح الـDXF');
  const out = await g.ogr2ogr(ds, ['-f', 'DGN', '-dsco', 'SEED=/input/' + seedName, '-skipfailures'], name);
  const bytes = await g.getFileBytes(out); try { await g.close(ds); } catch (e) { }
  if (!bytes || bytes.length < 100) throw new Error('التحويل لـDGN طلع فاضي');
  return bytes;
}
const baseName = n => n.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*]/g, '_') || 'drawing';
function saveBlob(name, bytes) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
async function share(name, bytes) {
  const C = window.Capacitor; if (!(C && C.isNativePlatform && C.isNativePlatform())) return false;
  try {
    const FS = C.registerPlugin('Filesystem'), SH = C.registerPlugin('Share'); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const w = await FS.writeFile({ path: name, data: btoa(s), directory: 'CACHE' }); await SH.share({ title: name, url: w.uri, dialogTitle: 'حفظ / إرسال ' + name }); return true;
  } catch (e) { return false; }
}
function addResult(name, bytes) {
  const d = document.createElement('div'); d.className = 'res';
  d.innerHTML = '<div><b></b><small></small></div><button class="b">💾 تنزيل</button>'; d.querySelector('b').textContent = name; d.querySelector('small').textContent = human(bytes.length);
  d.querySelector('button').onclick = async () => { if (!(await share(name, bytes))) saveBlob(name, bytes); };
  $('#out').prepend(d);
}
async function go() {
  if (!file || busy) return; busy = true; $('#go').disabled = true; $('#go').textContent = '… بحوّل';
  const want = [...document.querySelectorAll('input[name=fmt]:checked')].map(x => x.value), threeD = $('#d3').checked, base = baseName(file.name), isDxf = /\.dxf$/i.test(file.name);
  try {
    if (!want.length) throw new Error('اختار DXF أو DGN (أو الاتنين)');
    const t0 = Date.now(); log('قراءة الملف…'); const src = await file.arrayBuffer(); let dxf;
    if (isDxf) dxf = new Uint8Array(src); else { log('تحويل DWG → DXF…'); dxf = new Uint8Array(await toDxf(src.slice(0))); }
    const made = [];
    if (want.includes('dxf') && !isDxf) { addResult(base + '.dxf', dxf); made.push(base + '.dxf'); AF.write(base + '.dxf', dxf); }
    if (want.includes('dgn')) { log('تحويل DXF → DGN (أول مرة بيحمّل المحرك، ممكن ياخد دقيقة)…'); const dgn = await toDgn(dxf.slice(), base, threeD); addResult(base + '.dgn', dgn); made.push(base + '.dgn'); AF.write(base + '.dgn', dgn); }
    log('✔ خلص في ' + Math.round((Date.now() - t0) / 1000) + ' ثانية — الملفات اتحفظت كمان في فولدر «تحويل الأوتوكاد»'); toast('✔ تم التحويل');
  } catch (e) { log('❌ ' + (e.message || e)); toast('❌ ' + (e.message || e)); }
  busy = false; $('#go').disabled = !file; $('#go').textContent = 'حوّل';
}
function pick(f) {
  if (!f) return; if (!/\.(dwg|dxf)$/i.test(f.name)) { toast('اختار ملف DWG (أو DXF)'); return; }
  file = f; $('#fname').textContent = f.name + ' — ' + human(f.size); $('#go').disabled = false; log('جاهز. اختار الصيغة واضغط «حوّل».');
  $('#hintdxf').hidden = !/\.dxf$/i.test(f.name);
}
$('#file').onchange = e => pick(e.target.files[0]);
$('#drop').onclick = () => $('#file').click();
['dragover', 'dragenter'].forEach(ev => addEventListener(ev, e => { e.preventDefault(); $('#drop').classList.add('on'); }));
['dragleave', 'drop'].forEach(ev => addEventListener(ev, e => { e.preventDefault(); $('#drop').classList.remove('on'); }));
addEventListener('drop', e => pick(e.dataTransfer.files[0]));
$('#go').onclick = go;
$('#openf').onclick = () => AF.open();
AF.init && AF.init(toast);
