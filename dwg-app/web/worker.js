/* تحويل DWG → DXF (LibreDWG WebAssembly) داخل الجهاز + تظبيط الإصدار */
import { LibreDwg } from './lib/rdwg/dist/libredwg-web.js';
import { fixDxf } from './dxfpost.js';
let lib = null;
self.onmessage = async e => {
  const { id, buf, target, mode } = e.data;
  try {
    let u;
    if (mode === 'fix') u = new Uint8Array(buf);
    else {
      if (!lib) lib = await LibreDwg.create(new URL('./lib/rdwg/wasm', self.location.href).href);
      const out = lib.dwg_write_dxf(buf);
      if (!out || !out.length) throw new Error('الملف ده مش DWG سليم أو إصداره مش مدعوم');
      u = new Uint8Array(out);
    }
    const r = fixDxf(u, target); const b = r.bytes.buffer.slice(r.bytes.byteOffset, r.bytes.byteOffset + r.bytes.byteLength);
    self.postMessage({ id, ok: true, bytes: b, info: r.info }, [b]);
  } catch (err) { self.postMessage({ id, ok: false, err: String(err && err.message || err) }); }
};
