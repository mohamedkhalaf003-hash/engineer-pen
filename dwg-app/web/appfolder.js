/* تخزين مؤقت مخفي لملفات التحويل (من غير أي فولدر ظاهر):
   أندرويد = كاش التطبيق (Capacitor Filesystem) • ويندوز = فولدر مؤقت مخفي عبر window.appFolderDesk */
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function appFolder(root) {
  const C = typeof window !== 'undefined' ? window.Capacitor : null;
  const FS = C && C.isNativePlatform && C.isNativePlatform() && C.registerPlugin ? C.registerPlugin('Filesystem') : null;
  const D = typeof window !== 'undefined' ? window.appFolderDesk : null;
  const dir = 'CACHE', base = 'out/';
  const AF = { root, ok: !!(FS || D) };
  AF.ready = async () => AF.ok;
  AF.init = async () => {
    if (FS) { try { await FS.rmdir({ path: 'out', directory: dir, recursive: true }); } catch (e) { } }   /* تنضيف كاش الجلسة اللي فاتت (ملفات مؤقتة بتاعتنا بس) */
    return AF.ok;
  };
  AF.write = async (rel, data) => {
    if (!AF.ok) return false;
    const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    try {
      if (D) { await D.write(root, rel, u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)); return true; }
      const CH = 786432;
      if (!u8.length) await FS.writeFile({ path: base + rel, data: '', directory: dir, recursive: true });
      for (let i = 0; i < u8.length; i += CH) {
        const d = b64(u8.subarray(i, i + CH));
        if (i === 0) await FS.writeFile({ path: base + rel, data: d, directory: dir, recursive: true }); else await FS.appendFile({ path: base + rel, data: d, directory: dir });
      }
      return true;
    } catch (e) { return false; }
  };
  AF.read = async rel => {
    try {
      if (D) return await D.read(root, rel);
      const r = await FS.readFile({ path: base + rel, directory: dir }); return unb64(r.data).buffer;
    } catch (e) { return null; }
  };
  AF.open = async () => { };
  return AF;
}
