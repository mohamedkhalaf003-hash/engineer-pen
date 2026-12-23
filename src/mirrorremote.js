/* ربط الجوال واللابتوب بالرقم (افتراضي 2403) عبر المستودع الخاص: كل جهاز بيكتب رسائله في mirror/<الرقم>/ والتاني بيقراها ويمسحها.
   بيشتغل حتى لو الجهازين على شبكات مختلفة. بيستخدم نفس مفتاح GitHub بتاع مزامنة «مشاريعي» (rs_tok / rs_repo). */
const GH = 'https://api.github.com';
const L = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const tsOf = n => +(/_(\d+)\.json$/.exec(n) || [])[1] || 0;
export function createRemote({ dev, code, onMsg, onSeen, onLost }) {
  let on = false, q = [], busy = false, lastSeen = 0, tm = null, lastKa = 0, seen = new Set(), polling = false, fails = 0, etag = null, t0 = 0, fl = null;
  const api = (p, o = {}) => fetch(GH + '/repos/' + L('rs_repo') + p, { ...o, headers: { Authorization: 'Bearer ' + L('rs_tok'), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(o.body ? { 'Content-Type': 'application/json' } : {}), ...(o.headers || {}) } });
  const dir = () => '/contents/mirror/' + code;
  async function flush() {
    if (busy || !q.length) return; busy = true;
    try {
      while (q.length) {
        const batch = []; let size = 0;
        while (q.length && size < 2.5e6) { const m = q.shift(); batch.push(m); size += JSON.stringify(m).length; }
        const name = dev + '_' + String(Date.now()).padStart(14, '0') + '.json';
        const r = await api(dir() + '/' + name, { method: 'PUT', body: JSON.stringify({ message: 'm', content: b64(new TextEncoder().encode(JSON.stringify(batch))) }) });
        if (!r.ok) { q.unshift(...batch); throw new Error('put ' + r.status); }
      }
      fails = 0;
    } catch (e) { fails++; } finally { busy = false; }
  }
  async function poll() {
    if (polling) return; polling = true;
    try {
      const r = await api(dir(), etag ? { headers: { 'If-None-Match': etag } } : {}); if (r.status === 304) { fails = 0; return; } if (r.status === 404) { fails = 0; etag = null; return; } if (!r.ok) throw new Error('ls ' + r.status); etag = r.headers.get('etag') || null;
      const now = Date.now(), list = (await r.json()).filter(x => x.type === 'file' && !seen.has(x.sha)).sort((a, b) => tsOf(a.name) - tsOf(b.name));
      for (const f of list) {
        seen.add(f.sha); if (f.name.startsWith(dev + '_')) continue;
        if (now - tsOf(f.name) > 5 * 60000) { await api(dir() + '/' + f.name, { method: 'DELETE', body: JSON.stringify({ message: 'old', sha: f.sha }) }); etag = null; continue; }
        const g = await api(dir() + '/' + f.name, { headers: { Accept: 'application/vnd.github.raw+json' } }); if (!g.ok) continue;
        let arr = []; try { arr = await g.json(); } catch (e) { }
        lastSeen = Date.now(); onSeen(); for (const m of arr) await onMsg(m);
        await api(dir() + '/' + f.name, { method: 'DELETE', body: JSON.stringify({ message: 'r', sha: f.sha }) }); etag = null;
      }
      fails = 0;
    } catch (e) { fails++; } finally { polling = false; }
  }
  async function tick() {
    if (!on || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) return;
    await poll(); await flush();
    if (lastSeen && Date.now() - lastSeen > 25000 && Date.now() - lastKa > 20000) { lastKa = Date.now(); q.push({ t: 'ka' }); }
    if (lastSeen && Date.now() - lastSeen > 120000) { lastSeen = 0; onLost(); }
  }
  /* سريع جداً (0.5 ث) لما فيه اتصال شغّال، 0.9 ث أول دقيقتين، وبعدها 3.5 ث. الطلبات الفاضية (304) مش بتتحسب من حد GitHub */
  const loop = async () => { if (!on) return; try { await tick(); } catch (e) { } if (on) tm = setTimeout(loop, lastSeen ? 500 : (Date.now() - t0 < 120000 ? 900 : 3500)); };
  const soonFlush = () => { if (fl || !on) return; fl = setTimeout(() => { fl = null; flush(); }, 40); };
  return {
    get on() { return on; },
    start() { if (on) return; on = true; seen = new Set(); lastSeen = 0; etag = null; t0 = Date.now(); q.push({ t: 'hi', rem: 1, name: 'جهاز' }); clearTimeout(tm); loop(); },
    stop() { on = false; clearTimeout(tm); clearTimeout(fl); fl = null; q = []; lastSeen = 0; },
    send(m) { if (on) { q.push(m); soonFlush(); } },
    kick() { tick(); }
  };
}
