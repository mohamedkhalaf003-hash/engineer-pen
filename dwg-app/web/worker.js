/* تحويل DWG → DXF (LibreDWG WebAssembly) داخل الجهاز */
import { LibreDwg } from './lib/rdwg/dist/libredwg-web.js';
let lib = null;
self.onmessage = async e => {
  const { id, buf } = e.data;
  try {
    if (!lib) lib = await LibreDwg.create(new URL('./lib/rdwg/wasm', self.location.href).href);
    const out = lib.dwg_write_dxf(buf);
    if (!out || !out.length) throw new Error('الملف ده مش DWG سليم أو إصداره مش مدعوم');
    const u = new Uint8Array(out); self.postMessage({ id, ok: true, bytes: u.buffer }, [u.buffer]);
  } catch (err) { self.postMessage({ id, ok: false, err: String(err && err.message || err) }); }
};
