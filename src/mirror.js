/* ميرور الموبايل ← اللابتوب: الموبايل يرسل الـPDF والخطوط لحظياً، واللابتوب يعرضها */
import { Capacitor, CapacitorHttp } from '@capacitor/core';

const PORT = 47840;
const PREFIXES = ['192.168.0', '192.168.1', '192.168.43', '192.168.42', '192.168.137', '192.168.2', '192.168.8', '192.168.100', '172.20.10', '10.0.0', '10.0.1', '192.168.4', '192.168.3'];
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

export function initMirror(X) {
  const { S, toast, openBytes, redrawInk, drawStroke, setZoom } = X;
  const desk = typeof window !== 'undefined' && window.epMirror;
  const phone = Capacitor.isNativePlatform();
  if (!desk && !phone) return { on: false, hook() { }, available: false };

  /* ============ اللابتوب: استقبال وعرض ============ */
  if (desk) {
    const ok = () => { try { return JSON.parse(lsGet('ep:mirok') || '[]'); } catch (e) { return []; } };
    const parts = {}, panes = {}; let live = null;
    const paneOf = pid => panes[pid] && S.panes.includes(panes[pid]) ? panes[pid] : null;
    const handle = async m => {
      if (m.t === 'hi') {
        if (!ok().includes(m.dev)) {
          if (!confirm('الموبايل «' + (m.name || 'جهاز') + '» عاوز يعرض شغله على الشاشة دي (ميرور). تسمح؟')) return { ok: false, deny: true };
          lsSet('ep:mirok', JSON.stringify([...ok(), m.dev]));
        }
        toast('📱 الموبايل اتوصّل — افتح PDF عليه وهيظهر هنا'); return { ok: true };
      }
      if (!ok().includes(m.dev)) return { ok: false, deny: true };
      if (m.t === 'open') {
        const a = parts[m.pid] || (parts[m.pid] = []); a[m.i] = m.d;
        if (a.filter(Boolean).length === m.n) {
          delete parts[m.pid]; const u = []; a.forEach(x => u.push(unb64(x)));
          const len = u.reduce((s, x) => s + x.length, 0), all = new Uint8Array(len); let o = 0; u.forEach(x => { all.set(x, o); o += x.length; });
          const old = paneOf(m.pid); if (old) old.el.querySelector('[data-p=x]').click();
          const p = await openBytes(all.buffer, '📱 ' + m.name);
          if (p) {
            p.mirror = true; panes[m.pid] = p; try { setZoom(p, 0.62); } catch (e) { } toast('📺 ظهر على الشاشة: ' + m.name);
            S.panes.filter(q => q !== p && !q.mirror && q.kind === 'draft' && q.pages.every(g => !g.strokes.length)).forEach(q => q.el.querySelector('[data-p=x]').click());
            const h = document.querySelector('[data-a=hide]'); if (h && document.querySelector('#bar') && getComputedStyle(document.querySelector('#bar')).display !== 'none') h.click();
          }
        }
        return { ok: true };
      }
      const p = paneOf(m.pid); if (!p) return { ok: true, need: true };
      if (m.t === 'pg') { const g = p.pages[m.pi]; if (g) { g.strokes = m.s || []; live = null; if (g.ink) redrawInk(g); } return { ok: true }; }
      if (m.t === 'lv') {
        const g = p.pages[m.pi]; if (!g || !g.ink) return { ok: true };
        if (!live || live.g !== g || m.first) live = { g, s: { t: m.st, c: m.c, w: m.w, p: [] } };
        const c = g.ink, k = c.getContext('2d'), before = live.s.p.length;
        live.s.p.push(...m.p);
        if (before === 0) drawStroke(k, { ...live.s, p: live.s.p.slice(0, 1) }, c.width, c.height);
        if (live.s.p.length > 1) drawStroke(k, { ...live.s, p: live.s.p.slice(Math.max(0, before - 1)) }, c.width, c.height);
        return { ok: true };
      }
      if (m.t === 'v') {
        const b = p.body; b.scrollTop = m.y * b.scrollHeight; b.scrollLeft = m.x * b.scrollWidth; S.active = p; return { ok: true };
      }
      if (m.t === 'bye') { toast('📱 الموبايل فصل'); return { ok: true }; }
      return { ok: true };
    };
    window.epMirror.on(async m => { try { return await handle(m); } catch (e) { return { ok: true }; } });
    return {
      on: true, available: true, desk: true, hook() { },
      async info() { const ips = await window.epMirror.info(); return ips; }
    };
  }

  /* ============ الموبايل: اكتشاف وإرسال ============ */
  const dev = lsGet('ep:dev') || (() => { const d = Math.random().toString(36).slice(2) + Date.now().toString(36); lsSet('ep:dev', d); return d; })();
  const st = { on: false, base: null, q: Promise.resolve(), sent: new Map(), lastV: 0, liveBuf: [], liveT: 0, liveMeta: null, ids: new Map(), n: 0 };
  const call = async (base, m, tmo = 4000) => {
    const r = await CapacitorHttp.post({ url: base + '/m', headers: { 'Content-Type': 'application/json' }, data: m, connectTimeout: tmo, readTimeout: 60000 });
    if (r.status !== 200) throw new Error('http ' + r.status);
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  };
  const ping = async (ip, tmo = 700) => {
    try { const r = await CapacitorHttp.get({ url: 'http://' + ip + ':' + PORT + '/ping', connectTimeout: tmo, readTimeout: tmo }); const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; return d && d.app === 'ep' ? ip : null; } catch (e) { return null; }
  };
  const myPrefix = () => new Promise(res => {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] }); pc.createDataChannel('x'); let done = false;
      const fin = v => { if (!done) { done = true; try { pc.close(); } catch (e) { } res(v); } };
      pc.onicecandidate = e => { const m = e.candidate && /(\d+\.\d+\.\d+)\.\d+/.exec(e.candidate.candidate); if (m && !/^0\./.test(m[1])) fin(m[1]); };
      pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => fin(null)); setTimeout(() => fin(null), 1500);
    } catch (e) { res(null); }
  });
  async function scan(prefs, onP) {
    for (const pre of prefs) {
      onP && onP(pre);
      const ips = []; for (let i = 1; i < 255; i++) ips.push(pre + '.' + i);
      let hit = null, k = 0;
      await Promise.all(Array.from({ length: 64 }, async () => { while (!hit && k < ips.length) { const ip = ips[k++]; const r = await ping(ip, 600); if (r) { hit = r; return; } } }));
      if (hit) return hit;
    }
    return null;
  }
  async function find(onP) {
    const saved = lsGet('ep:lap'); if (saved && await ping(saved, 1500)) return saved;
    const mp = await myPrefix(); const prefs = (mp ? [mp] : []).concat(PREFIXES.filter(x => x !== mp));
    return await scan(prefs, onP);
  }
  const send = (m, tmo) => { const p = st.q.then(() => call(st.base, { ...m, dev }, tmo)); st.q = p.catch(() => { }); return p; };
  const pidOf = p => { if (!st.ids.has(p)) st.ids.set(p, 'p' + (++st.n) + Date.now().toString(36)); return st.ids.get(p); };
  const pagesJson = p => p.pages.map(g => JSON.stringify(g.strokes.filter(s => s.t !== 'im')));
  async function sendPane(p) {
    if (!p || p.kind !== 'pdf' || !p.bytes) return;
    const u = new Uint8Array(p.bytes), CH = 240 * 1024, n = Math.max(1, Math.ceil(u.length / CH)), pid = pidOf(p);
    toast('📤 بيتبعت للابتوب: ' + p.name);
    for (let i = 0; i < n; i++) {
      try { await send({ t: 'open', pid, name: p.name, n, i, d: b64(u.subarray(i * CH, (i + 1) * CH)) }, 6000); }
      catch (e) { toast('انقطع الاتصال باللابتوب'); st.on = false; return; }
    }
    st.sent.set(p, pagesJson(p).map(() => '[]')); sync(); view(p, true);
  }
  function sync() {
    if (!st.on) return;
    S.panes.forEach(p => {
      if (!st.ids.has(p)) return; const prev = st.sent.get(p); if (!prev) return;
      const now = pagesJson(p); now.forEach((j, i) => { if (j !== prev[i]) { prev[i] = j; send({ t: 'pg', pid: pidOf(p), pi: i, s: JSON.parse(j) }).catch(() => { }); } });
    });
  }
  function view(p, force) {
    if (!st.on || !st.ids.has(p)) return; const now = Date.now(); if (!force && now - st.lastV < 120) return; st.lastV = now;
    const b = p.body; send({ t: 'v', pid: pidOf(p), y: b.scrollTop / Math.max(1, b.scrollHeight), x: b.scrollLeft / Math.max(1, b.scrollWidth) }).catch(() => { });
  }
  function live(p, g, s) {
    if (!st.on || !st.ids.has(p)) return;
    if (!st.liveMeta || st.liveMeta.s !== s) { st.liveMeta = { s, sent: 0, p, g }; }
    const now = Date.now(); if (now - st.liveT < 70 && s.p.length > 1) return; st.liveT = now;
    const m = st.liveMeta, pts = s.p.slice(m.sent); if (!pts.length) return; const first = m.sent === 0; m.sent = s.p.length;
    send({ t: 'lv', pid: pidOf(p), pi: g.i, st: s.t, c: s.c, w: s.w, p: pts, first }).catch(() => { });
  }
  async function start() {
    toast('🔎 بدوّر على اللابتوب…');
    let ip = await find(pre => toast('🔎 بدوّر على الشبكة ' + pre + '.x'));
    if (!ip) {
      const t = prompt('ما لقيتش اللابتوب لوحدي. افتح Engineer Pen على اللابتوب (زر «📱 ربط الموبايل») واكتب الرقم اللي هيظهرلك هنا:', lsGet('ep:lap') || '');
      if (!t) return false; ip = t.trim(); if (!(await ping(ip, 2500))) { toast('مش واصل للابتوب على ' + ip + ' — اتأكد إنهم على نفس الواي فاي وإن اللابتوب فاتح البرنامج'); return false; }
    }
    st.base = 'http://' + ip + ':' + PORT;
    let r; try { r = await call(st.base, { t: 'hi', dev, name: lsGet('ep:devname') || 'موبايل Mohamed' }, 70000); } catch (e) { toast('فشل الاتصال باللابتوب'); return false; }
    if (!r.ok) { toast('اللابتوب رفض الاتصال'); return false; }
    lsSet('ep:lap', ip); st.on = true; toast('📺 ميرور شغّال مع اللابتوب'); return true;
  }
  async function toggle(btn) {
    if (st.on) { try { await send({ t: 'bye' }); } catch (e) { } st.on = false; st.ids.clear(); st.sent.clear(); btn && (btn.querySelector('small').textContent = 'ميرور اللابتوب'); toast('اتقفل الميرور'); return; }
    if (!(await start())) return;
    btn && (btn.querySelector('small').textContent = 'الميرور: شغّال ✓');
    const p = S.active; if (p && p.kind === 'pdf') sendPane(p); else toast('افتح PDF على الموبايل وهيظهر على اللابتوب');
  }
  return {
    on: true, available: true, desk: false, toggle,
    isOn: () => st.on,
    opened: p => { if (st.on) sendPane(p); },
    sync, view, live,
    liveEnd: () => { st.liveMeta = null; }
  };
}
