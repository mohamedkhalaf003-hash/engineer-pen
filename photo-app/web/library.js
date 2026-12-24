/* المحفوظات: ملفات داخل بيانات التطبيق نفسه (مش فولدر ظاهر على الجوال/اللابتوب) */
const DIR = 'library';
const C = () => window.Capacitor, native = () => { const c = C(); return !!(c && c.isNativePlatform && c.isNativePlatform()); };
const FS = () => C().registerPlugin('Filesystem');
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const u8b = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
/* ---- متصفح/كمبيوتر: IndexedDB ---- */
let dbp = null; const idb = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('photo-library', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'name' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const tx = async (m, f) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction('f', m), s = t.objectStore('f'), q = f(s); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };

export async function libList() {
  let a = [];
  if (native()) { try { const r = await FS().readdir({ path: DIR, directory: 'DATA' }); a = (r.files || []).filter(f => f.type !== 'directory').map(f => ({ name: f.name, size: f.size || 0, mtime: f.mtime || f.ctime || 0 })); } catch (e) { a = []; } }
  else { const all = (await tx('readonly', s => s.getAll())) || []; a = all.map(f => ({ name: f.name, size: f.size, mtime: f.mtime })); }
  return a.sort((x, y) => y.mtime - x.mtime);
}
export async function libSave(name, u8) {
  const have = new Set((await libList()).map(f => f.name)); let nm = name;
  if (have.has(nm)) { const i = nm.lastIndexOf('.'), b = i > 0 ? nm.slice(0, i) : nm, e = i > 0 ? nm.slice(i) : ''; let k = 2; while (have.has(b + '_' + k + e)) k++; nm = b + '_' + k + e; }
  if (native()) await FS().writeFile({ path: DIR + '/' + nm, data: b64(u8), directory: 'DATA', recursive: true });
  else await tx('readwrite', s => s.put({ name: nm, size: u8.length, mtime: Date.now(), bytes: u8 }));
  return nm;
}
export async function libRead(name) {
  if (native()) { const r = await FS().readFile({ path: DIR + '/' + name, directory: 'DATA' }); return u8b(r.data); }
  const f = await tx('readonly', s => s.get(name)); return f ? new Uint8Array(f.bytes) : null;
}
export async function libDelete(name) { if (native()) await FS().deleteFile({ path: DIR + '/' + name, directory: 'DATA' }); else await tx('readwrite', s => s.delete(name)); }
export async function libShare(name) {
  const u8 = await libRead(name); if (!u8) return false;
  if (native()) { try { const w = await FS().writeFile({ path: name, data: b64(u8), directory: 'CACHE' }); await C().registerPlugin('Share').share({ title: name, url: w.uri, dialogTitle: name }); return true; } catch (e) { return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8])); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
}
export const humanSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
