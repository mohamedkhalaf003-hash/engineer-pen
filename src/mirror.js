/* مزامنة الموبايل ↔ اللابتوب تلقائياً: أي PDF يتفتح أو يتخطط على واحد يظهر ويتحفظ على التاني */
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { createRemote } from './mirrorremote.js';
import { hasLink } from './rsync.js';

const PORT = 47840;
const PREFIXES = ['192.168.0', '192.168.1', '192.168.43', '192.168.42', '192.168.44', '192.168.137', '192.168.2', '192.168.8', '192.168.100', '172.20.10', '10.0.0', '10.0.1', '192.168.4', '192.168.3'];
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const off = { on: false, available: false, hook() { } };

export function initMirror(X) {
  const { S, toast, openBytes, redrawInk, drawStroke, autosave, savePane, REVIEW } = X;
  const desk = typeof window !== 'undefined' && window.epMirror;
  const phone = Capacitor.isNativePlatform();
  if (REVIEW || (!desk && !phone)) return off;

  const st = { peer: false, muteOpen: false, muteV: 0, lastLocalV: 0, liveT: 0, liveMeta: null, parts: {}, base: null, q: Promise.resolve(), live: null, force: false, rem: false };
  let remote = null; const CODE = lsGet('ep:code') || '2403';
  const dev = lsGet('ep:dev') || (() => { const d = Math.random().toString(36).slice(2) + Date.now().toString(36); lsSet('ep:dev', d); return d; })();
  const pdfPanes = () => S.panes.filter(p => p.kind === 'pdf' && p.bytes);
  const paneBy = did => S.panes.find(p => p.did === did);
  const pagesJson = p => p.pages.map(g => JSON.stringify(g.strokes.filter(s => s.t !== 'im')));

  /* ---------- النقل ---------- */
  let emit;
  if (desk) emit = m => { if (!st.peer) return; if (st.rem) remote.send(m); else window.epMirror.send(m); };
  else {
    st.post = async (m, tmo = 4000) => {
      const r = await CapacitorHttp.post({ url: st.base + '/m', headers: { 'Content-Type': 'application/json' }, data: { ...m, dev }, connectTimeout: tmo, readTimeout: 70000 });
      if (r.status !== 200) throw new Error('http ' + r.status);
      return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    };
    emit = m => { if (!st.peer) return; if (st.rem) { remote.send(m); return; } st.q = st.q.then(() => st.post(m, 6000)).catch(() => { }); };
  }

  /* ---------- هوية الملف ---------- */
  async function didOf(p) {
    if (p.did) return p.did;
    try { const h = await crypto.subtle.digest('SHA-1', new Uint8Array(p.bytes)); p.did = [...new Uint8Array(h)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join(''); }
    catch (e) { p.did = 'x' + p.bytes.byteLength + '-' + (p.name || ''); }
    return p.did;
  }

  /* ---------- إرسال ---------- */
  async function offer(p) {
    if (!st.peer || !p || p.kind !== 'pdf' || !p.bytes) return;
    const did = await didOf(p); emit({ t: 'offer', did, name: p.name, np: p.pages.length });
  }
  function sendPgs(p) {
    p.sh = true; p.snt = pagesJson(p);
    p.pages.forEach((g, i) => { const s = g.strokes.filter(x => x.t !== 'im'); if (s.length) emit({ t: 'pg', did: p.did, pi: i, s, mt: g.mt || 0 }); });
  }
  function sendFile(p) {
    const u = new Uint8Array(p.bytes), CH = 240 * 1024, n = Math.max(1, Math.ceil(u.length / CH));
    for (let i = 0; i < n; i++) emit({ t: 'file', did: p.did, name: p.name, n, i, d: b64(u.subarray(i * CH, (i + 1) * CH)) });
    sendPgs(p);
  }
  function sync() {
    if (!st.peer) return;
    S.panes.forEach(p => {
      if (!p.sh || !p.did || !p.snt) return; const now = pagesJson(p);
      now.forEach((j, i) => { if (j !== p.snt[i]) { p.snt[i] = j; p.pages[i].mt = Date.now(); emit({ t: 'pg', did: p.did, pi: i, s: JSON.parse(j), mt: p.pages[i].mt }); } });
    });
  }
  function view(p) {
    if (!st.peer || !p.sh) return; const now = Date.now(); if (now < st.muteV || now - st.lastLocalV < 120) return; st.lastLocalV = now;
    const b = p.body; emit({ t: 'v', did: p.did, y: b.scrollTop / Math.max(1, b.scrollHeight), x: b.scrollLeft / Math.max(1, b.scrollWidth) });
  }
  function live(p, g, s) {
    if (!st.peer || !p || !p.sh) return;
    if (!st.liveMeta || st.liveMeta.s !== s) st.liveMeta = { s, sent: 0 };
    const now = Date.now(); if (now - st.liveT < 70 && s.p.length > 1) return; st.liveT = now;
    const m = st.liveMeta, pts = s.p.slice(m.sent); if (!pts.length) return; const first = m.sent === 0; m.sent = s.p.length;
    emit({ t: 'lv', did: p.did, pi: g.i, st: s.t, c: s.c, w: s.w, p: pts, first });
  }

  /* ---------- استقبال ---------- */
  const okDevs = () => { try { return JSON.parse(lsGet('ep:mirok') || '[]'); } catch (e) { return []; } };
  async function handle(m) {
    if (m.t === 'hi' && m.rem) { if (!m.ack && remote) remote.send({ t: 'hi', rem: 1, ack: 1 }); return { ok: true }; }
    if (m.t === 'ka') return { ok: true };
    if (m.t === 'hi') {
      if (desk && !okDevs().includes(m.dev)) {
        if (!confirm('الموبايل «' + (m.name || 'جهاز') + '» عاوز يتوصّل بالبرنامج ده (ميرور وحفظ على الاتنين). تسمح؟')) return { ok: false, deny: true };
        lsSet('ep:mirok', JSON.stringify([...okDevs(), m.dev]));
      }
      return { ok: true };
    }
    if (m.t === 'offer') {
      const p = paneBy(m.did);
      if (!p) { emit({ t: 'want', did: m.did }); return { ok: true }; }
      p.sh = true; p.snt = pagesJson(p); emit({ t: 'have', did: m.did }); sendPgs(p); return { ok: true };
    }
    if (m.t === 'want') { const p = paneBy(m.did); if (p) sendFile(p); return { ok: true }; }
    if (m.t === 'have') { const p = paneBy(m.did); if (p) sendPgs(p); return { ok: true }; }
    if (m.t === 'file') {
      const a = st.parts[m.did] || (st.parts[m.did] = []); a[m.i] = m.d;
      if (a.filter(Boolean).length === m.n) {
        delete st.parts[m.did]; const u = a.map(unb64), len = u.reduce((s, x) => s + x.length, 0), all = new Uint8Array(len); let o = 0; u.forEach(x => { all.set(x, o); o += x.length; });
        st.muteOpen = true; let p; try { p = await openBytes(all.buffer, m.name); } finally { st.muteOpen = false; }
        if (p) {
          p.did = m.did; p.sh = true; p.snt = pagesJson(p); toast('📲 اتفتح من الجهاز التاني: ' + m.name);
          S.panes.filter(q => q !== p && q.kind === 'draft' && q.pages.every(g => !g.strokes.length)).forEach(q => q.el.querySelector('[data-p=x]').click());
        }
      }
      return { ok: true };
    }
    const p = paneBy(m.did); if (!p) return { ok: true };
    if (m.t === 'pg') {
      const g = p.pages[m.pi]; if (!g) return { ok: true };
      const has = g.strokes.some(s => s.t !== 'im');
      if (!has || (m.mt || 0) > (g.mt || 0)) {
        g.strokes = (m.s || []).concat(g.strokes.filter(s => s.t === 'im')); g.mt = m.mt || Date.now(); st.live = null;
        if (g.ink) redrawInk(g); p.snt = p.snt || []; p.snt[m.pi] = JSON.stringify(g.strokes.filter(s => s.t !== 'im')); autosave();
      }
      return { ok: true };
    }
    if (m.t === 'lv') {
      const g = p.pages[m.pi]; if (!g || !g.ink) return { ok: true };
      if (!st.live || st.live.g !== g || m.first) st.live = { g, s: { t: m.st, c: m.c, w: m.w, p: [] } };
      const c = g.ink, k = c.getContext('2d'), before = st.live.s.p.length; st.live.s.p.push(...m.p);
      if (before === 0) drawStroke(k, { ...st.live.s, p: st.live.s.p.slice(0, 1) }, c.width, c.height);
      if (st.live.s.p.length > 1) drawStroke(k, { ...st.live.s, p: st.live.s.p.slice(Math.max(0, before - 1)) }, c.width, c.height);
      return { ok: true };
    }
    if (m.t === 'v') {
      if (Date.now() - st.lastLocalV < 3000) return { ok: true };
      const b = p.body; st.muteV = Date.now() + 500; b.scrollTop = m.y * b.scrollHeight; b.scrollLeft = m.x * b.scrollWidth; return { ok: true };
    }
    if (m.t === 'save') { savePane(false, p, true); return { ok: true }; }
    return { ok: true };
  }
  const safe = async m => { try { if (desk && m.t !== 'bye' && !st.peer && m.t !== 'hi') connected(true); return await handle(m); } catch (e) { return { ok: true }; } };

  /* ---------- لما الطرف التاني يتوصّل / يفصل ---------- */
  function connected(on) {
    if (on === st.peer) return; st.peer = on; if (!on) st.rem = false;
    const b = document.querySelector(desk ? '#bmi small' : '#bmr small');
    const lk = document.querySelector('#blk'); if (lk) { lk.classList.toggle('on', on); lk.classList.remove('sr'); lk.title = on ? 'متصل — الشغل بيتحفظ على الاتنين' : 'اضغط للربط'; }
    if (b) b.textContent = on ? (desk ? 'الموبايل: متصل ✓' : 'اللابتوب: متصل ✓') : (desk ? 'ربط الموبايل' : 'ميرور اللابتوب');
    if (on) { toast(desk ? '📱 الموبايل اتوصّل — الشغل بيتحفظ على الاتنين' : '📺 اتوصّل باللابتوب — الشغل بيتحفظ على الاتنين'); pdfPanes().forEach(offer); }
    else { toast('انفصل الاتصال بالجهاز التاني'); S.panes.forEach(p => { p.sh = false; }); }
  }
  /* ---------- ربط بالرقم (2403) عبر الإنترنت ---------- */
  remote = createRemote({ dev, code: CODE, onMsg: m => safe(m), onSeen() { if (!st.peer) { st.rem = true; connected(true); } }, onLost() { if (st.rem) { st.rem = false; connected(false); } } });
  const lanUp = () => st.peer && !st.rem;
  async function ensureLink(ask) {
    return hasLink();
  }
  async function startRemote(ask) { if (lanUp()) return false; if (!(await ensureLink(ask))) return false; remote.start(); return true; }
  setInterval(() => { if (lanUp()) { if (remote.on) remote.stop(); } else if (!remote.on && hasLink()) remote.start(); }, 4000);
  setTimeout(() => startRemote(false), 1500);
  const common = {
    on: true, available: true, opened: p => { if (!st.muteOpen) offer(p); }, sync, view, live,
    liveEnd() { st.liveMeta = null; },
    resync() { if (st.peer) pdfPanes().forEach(offer); },
    saved: p => { if (st.peer && p.did) { emit({ t: 'save', did: p.did }); toast(desk ? '💾 اتحفظ هنا وبيتحفظ على الموبايل كمان' : '💾 اتحفظ هنا وبيتحفظ على اللابتوب كمان'); } }
  };

  /* ============ لابتوب ============ */
  if (desk) {
    window.epMirror.on(safe); window.epMirror.peers(n => { if (n > 0) { st.rem = false; connected(true); } else if (!st.rem) connected(false); });
    return { ...common, desk: true, async info() { return await window.epMirror.info(); }, code: CODE };
  }

  /* ============ موبايل: اكتشاف تلقائي + استماع ============ */
  const ping = async (ip, tmo = 700) => {
    try { const r = await CapacitorHttp.get({ url: 'http://' + ip + ':' + PORT + '/ping', connectTimeout: tmo, readTimeout: tmo }); const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; return d && d.app === 'ep' ? ip : null; } catch (e) { return null; }
  };
  /* كل شبكات الموبايل (واي فاي / هوت سبوت / كابل USB) من الجهاز نفسه، وكابل USB أولاً */
  const NI = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('AppFolder') : null;
  const nets = async () => { try { return NI && NI.netInfo ? (await NI.netInfo()).list || [] : []; } catch (e) { return []; } };
  const isUsb = n => /rndis|usb|ncm|eth/i.test(n);
  const prefixesNow = async () => { const l = await nets(); l.sort((a, b) => isUsb(b.n) - isUsb(a.n)); return [...new Set(l.map(x => x.ip.replace(/\.\d+$/, '')))]; };
  const sig = async () => (await nets()).map(x => x.n + x.ip).sort().join();
  const myPrefix = () => new Promise(res => {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] }); pc.createDataChannel('x'); let done = false;
      const fin = v => { if (!done) { done = true; try { pc.close(); } catch (e) { } res(v); } };
      pc.onicecandidate = e => { const m = e.candidate && /(\d+\.\d+\.\d+)\.\d+/.exec(e.candidate.candidate); if (m && !/^0\./.test(m[1])) fin(m[1]); };
      pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => fin(null)); setTimeout(() => fin(null), 1500);
    } catch (e) { res(null); }
  });
  async function scan(prefs, tmo = 450) {
    const ips = prefs.flatMap(pre => Array.from({ length: 254 }, (_, i) => pre + '.' + (i + 1)));
    let hit = null, k = 0;
    await Promise.all(Array.from({ length: 96 }, async () => { while (!hit && k < ips.length) { const r = await ping(ips[k++], tmo); if (r) { hit = r; return; } } }));
    return hit;
  }
  /* آخر عنوان محفوظ + مسح الشبكات الحالية في نفس الوقت، وأول واحد يلاقي اللابتوب يكسب. الشبكات الاحتياطية بعدين بس */
  async function find(full) {
    const saved = lsGet('ep:lap'), quick = saved ? ping(saved, 1200) : Promise.resolve(null);
    if (!full) return await quick;
    const own = await prefixesNow(); const mp = own.length ? null : await myPrefix();
    const first = own.concat(mp ? [mp] : []), rest = PREFIXES.filter(x => !first.includes(x));
    const sc = (first.length ? scan(first) : Promise.resolve(null)).then(h => h || scan(rest));
    return await new Promise(res => { let n = 0; const done = v => { if (v) res(v); else if (++n === 2) res(null); }; quick.then(done, () => done(null)); sc.then(done, () => done(null)); });
  }
  async function hello(ip) {
    st.base = 'http://' + ip + ':' + PORT;
    try { const r = await st.post({ t: 'hi', name: lsGet('ep:devname') || 'موبايل' }, 70000); if (!r.ok) { toast('اللابتوب رفض الاتصال'); return false; } } catch (e) { return false; }
    lsSet('ep:lap', ip); return true;
  }
  async function pollLoop() {
    while (st.peer) {
      if (document.visibilityState !== 'visible') { await sleep(1500); continue; }
      try {
        const r = await CapacitorHttp.get({ url: st.base + '/poll?dev=' + encodeURIComponent(dev), connectTimeout: 4000, readTimeout: 30000 });
        const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
        if (d && d.rehi) { if (!(await hello(st.base.replace(/^http:\/\/|:\d+$/g, '')))) throw new Error('rehi'); continue; }
        for (const m of (d && d.msgs) || []) await safe(m);
      } catch (e) { connected(false); return; }
    }
  }
  let loopOn = false, lastFull = 0, lastSig = '';
  setInterval(async () => { const g = await sig(); if (g !== lastSig) { const first = lastSig === ''; lastSig = g; if (!first && !st.peer) { lastFull = 0; st.force = false; st.fast = true; } } }, 2000);
  async function auto() {
    if (loopOn) return; loopOn = true;
    try {
      while (true) {
        const force = st.force; st.force = false;
        if (!st.peer && (force || document.visibilityState === 'visible')) {
          const full = force || st.fast || Date.now() - lastFull > 60000; st.fast = false; if (full) lastFull = Date.now();
          const ip = await find(full);
          if (!ip) { const l1 = document.querySelector('#blk'); if (l1) l1.classList.remove('sr'); }
          if (ip && await hello(ip)) { connected(true); await pollLoop(); }
          else if (force) {
            const lk0 = document.querySelector('#blk'); if (lk0) lk0.classList.remove('sr');
            if (!(await startRemote(false))) toast('مش لاقي اللابتوب — وصّل الكابل وشغّل «مشاركة الإنترنت عبر USB» في الموبايل وافتح البرنامج على اللابتوب');
          }
        }
        for (let i = 0; i < (st.peer ? 1 : 6) && !st.force && !st.fast; i++) await sleep(500);
      }
    } finally { loopOn = false; }
  }
  setTimeout(auto, 600);
  return {
    ...common, desk: false,
    toggle() { if (st.peer) toast('📺 متصل باللابتوب — الشغل بيتحفظ على الاتنين'); else { toast('🔎 بدوّر على اللابتوب…'); const lk = document.querySelector('#blk'); if (lk) lk.classList.add('sr'); st.force = true; auto(); } }
  };
}
