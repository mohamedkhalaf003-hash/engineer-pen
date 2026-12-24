/* إزالة عنصر (Inpaint): تعبئة المنطقة المظللة بنسيج من اللي حواليها. بيشتغل في Worker. */
self.onmessage = e => {
  const { id, w, h, rgba, mask } = e.data; const px = new Uint8ClampedArray(rgba), m = new Uint8Array(mask);
  try { run(px, m, w, h); self.postMessage({ id, ok: true, rgba: px.buffer }, [px.buffer]); }
  catch (err) { self.postMessage({ id, ok: false, err: String(err) }); }
};
function run(px, m, w, h) {
  const N = w * h; const known = new Uint8Array(N); let todo = 0;
  for (let i = 0; i < N; i++) { if (m[i]) todo++; else known[i] = 1; }
  if (!todo || todo === N) return;
  /* 1) ترتيب الطبقات من الحافة للداخل + لون أساسي بمتوسط الجيران المعروفين */
  const order = []; let frontier = []; const dist = new Int32Array(N).fill(-1);
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < N; i++) if (known[i]) dist[i] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (known[i]) continue; for (const [dx, dy] of nb) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && known[Y * w + X]) { frontier.push(i); dist[i] = 1; break; } } }
  let d = 1; const layers = [];
  while (frontier.length) {
    layers.push(frontier); const next = [];
    for (const i of frontier) { const x = i % w, y = (i / w) | 0; for (const [dx, dy] of nb) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (dist[j] < 0) { dist[j] = d + 1; next.push(j); } } }
    frontier = next; d++;
  }
  /* لون أساسي: انتشار متوسط */
  const base = new Uint8ClampedArray(px), have = new Uint8Array(known);
  for (const L of layers) {
    const upd = [];
    for (const i of L) {
      const x = i % w, y = (i / w) | 0; let r = 0, g = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (have[j]) { r += base[j * 4]; g += base[j * 4 + 1]; b += base[j * 4 + 2]; c++; } }
      if (c) upd.push(i, r / c, g / c, b / c);
    }
    for (let k = 0; k < upd.length; k += 4) { const i = upd[k]; base[i * 4] = upd[k + 1]; base[i * 4 + 1] = upd[k + 2]; base[i * 4 + 2] = upd[k + 3]; base[i * 4 + 3] = 255; have[i] = 1; }
  }
  /* 2) تركيب النسيج: لكل بكسل (من الحافة للداخل) نختار أقرب رقعة من منطقة معروفة */
  const R = 3, cand = []; // مرشحين: مراكز رقعها كلها معروفة
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < N; i++) if (m[i]) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const reach = Math.max(x1 - x0, y1 - y0) + 24;
  const sx0 = Math.max(R, x0 - reach), sx1 = Math.min(w - 1 - R, x1 + reach), sy0 = Math.max(R, y0 - reach), sy1 = Math.min(h - 1 - R, y1 + reach);
  const okc = new Uint8Array(N); // رقعة كاملة المعرفة؟
  for (let y = sy0; y <= sy1; y++) for (let x = sx0; x <= sx1; x++) { let ok = 1; for (let dy = -R; dy <= R && ok; dy++) for (let dx = -R; dx <= R; dx++) if (m[(y + dy) * w + x + dx]) { ok = 0; break; } if (ok) { okc[y * w + x] = 1; cand.push(y * w + x); } }
  if (!cand.length) { for (let i = 0; i < N; i++) if (m[i]) { px[i * 4] = base[i * 4]; px[i * 4 + 1] = base[i * 4 + 1]; px[i * 4 + 2] = base[i * 4 + 2]; px[i * 4 + 3] = 255; } return; }
  const K = Math.max(30, Math.min(160, Math.floor(4e6 / todo)));
  let seed = 1234567; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const cur = new Uint8Array(known); const out = new Uint8ClampedArray(px);
  for (const L of layers) {
    for (let a = L.length - 1; a > 0; a--) { const b = (rnd() * (a + 1)) | 0; const t = L[a]; L[a] = L[b]; L[b] = t; }
    const res = [];
    for (const p of L) {
      const x = p % w, y = (p / w) | 0; let best = 1e18, bi = -1;
      for (let k = 0; k < K; k++) {
        const c = cand[(rnd() * cand.length) | 0], cx = c % w, cy = (c / w) | 0; let s = 0, n = 0;
        for (let dy = -R; dy <= R; dy++) { const Y = y + dy; if (Y < 0 || Y >= h) continue; for (let dx = -R; dx <= R; dx++) { const X = x + dx; if (X < 0 || X >= w) continue; const q = Y * w + X; if (!cur[q]) continue; const o = ((cy + dy) * w + cx + dx) * 4, qq = q * 4; const e0 = out[qq] - px[o], e1 = out[qq + 1] - px[o + 1], e2 = out[qq + 2] - px[o + 2]; s += e0 * e0 + e1 * e1 + e2 * e2; n++; } }
        if (!n) continue; s = s / n + ((cx - x) * (cx - x) + (cy - y) * (cy - y)) * 0.002; if (s < best) { best = s; bi = c; }
      }
      if (bi < 0) res.push(p, base[p * 4], base[p * 4 + 1], base[p * 4 + 2]); else res.push(p, px[bi * 4], px[bi * 4 + 1], px[bi * 4 + 2]);
    }
    for (let k = 0; k < res.length; k += 4) { const p = res[k]; out[p * 4] = res[k + 1]; out[p * 4 + 1] = res[k + 2]; out[p * 4 + 2] = res[k + 3]; out[p * 4 + 3] = 255; cur[p] = 1; }
  }
  for (let i = 0; i < N; i++) if (m[i]) { px[i * 4] = out[i * 4]; px[i * 4 + 1] = out[i * 4 + 1]; px[i * 4 + 2] = out[i * 4 + 2]; px[i * 4 + 3] = 255; }
}
