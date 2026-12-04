import { S, esc, treeOf, getNode, save, toast } from './core.js';
export const isOpen = (b, id) => (b.open || []).includes(id);
export function ndHtml(b, n, lv, id) {
  const h = (b.hl || {})[id] || {}, kids = n.c || [], op = isOpen(b, id), hasFile = !!b.np;
  const pg = n.p ? (hasFile ? ` <a class="pg" data-pg="${esc(String(n.p).split(/[-–,،]/)[0].trim())}">ص <bdi>${esc(n.p)}</bdi></a>` : ` <span class="pg">ص <bdi>${esc(n.p)}</bdi></span>`) : '';
  return `<div class="nd l${Math.min(lv, 3)}${h.c ? ' h' + h.c : ''}" data-id="${id}"><div class="nh">${kids.length ? `<button class="tg" data-tg="${id}">${op ? '▾' : '▸'}</button>` : '<span class="dt">•</span>'}<div class="nt" data-sel="${id}">${esc(n.t)}${pg}</div></div>${n.d ? `<div class="ndd">${esc(n.d)}</div>` : ''}${(n.ev || []).map(e => `<div class="ev">📖 ${esc(e)}</div>`).join('')}${h.n ? `<div class="nn">📝 ${esc(h.n)}</div>` : ''}${kids.length && op ? `<div class="kids">${kids.map((k, i) => ndHtml(b, k, lv + 1, id + '.' + i)).join('')}</div>` : ''}</div>`;
}
export function sumHtml(b, q) {
  const t = treeOf(b); if (!t.length) return '';
  if (q && q.trim()) { const k = q.trim(), res = []; (function w(ns, id) { ns.forEach((n, i) => { const kk = id === '' ? String(i) : id + '.' + i; if ((n.t + ' ' + (n.d || '') + ' ' + (n.ev || []).join(' ')).includes(k)) res.push([n, kk]); if (n.c) w(n.c, kk); }); })(t, ''); return `<div class="sm">${res.length} نتيجة</div>` + res.slice(0, 80).map(([n, id]) => ndHtml(b, Object.assign({}, n, { c: [] }), 0, id)).join(''); }
  if (b.chunks.length > 8) { let off = 0, h = ''; b.chunks.forEach((c, ci) => { const n = (c.tree || []).length; if (!n) return; const op = (b.cg || []).includes(ci); h += `<div class="cg" data-cgi="${ci}"><button class="tg" data-cg="${ci}">${op ? '▾' : '▸'}</button> الجزء ${ci + 1} • ص ${c.a}–${c.b} • ${n} نقطة</div>`; if (op) h += c.tree.map((x, i) => ndHtml(b, x, 0, String(off + i))).join(''); off += n; }); return h; }
  return '<div class="tree">' + t.map((n, i) => ndHtml(b, n, 0, String(i))).join('') + '</div>';
}
export function toggleOpen(b, id) { b.open = b.open || []; const i = b.open.indexOf(id); if (i < 0) b.open.push(id); else b.open = b.open.filter(z => z !== id && !z.startsWith(id + '.')); save(b); }
export function toggleCg(b, ci) { b.cg = b.cg || []; const i = b.cg.indexOf(ci); if (i < 0) b.cg.push(ci); else b.cg.splice(i, 1); save(b); }
const range = p => { const m = String(p || '').match(/\d+/g); return m ? [+m[0], +m[m.length - 1]] : null; };
export function locate(b, page) {
  let off = 0, best = null;
  b.chunks.forEach((c, ci) => {
    const n = (c.tree || []).length; if (!n) return;
    if (page >= c.a && page <= c.b) (function w(ns, id) { ns.forEach((nd, i) => { const k = id === '' ? String(off + i) : id + '.' + i, r = range(nd.p); if (r && page >= r[0] && page <= r[1]) { const sp = r[1] - r[0]; if (!best || sp < best.sp || (sp === best.sp && k.split('.').length > best.id.split('.').length)) best = { id: k, ci, sp }; } if (nd.c) w(nd.c, k); }); })(c.tree, '');
    off += n;
  });
  return best;
}
export function revealNode(b, loc) { const parts = loc.id.split('.'); b.open = b.open || []; for (let i = 1; i < parts.length; i++) { const p = parts.slice(0, i).join('.'); if (!b.open.includes(p)) b.open.push(p); } if (b.chunks.length > 8) { b.cg = b.cg || []; if (!b.cg.includes(loc.ci)) b.cg.push(loc.ci); } }
export function nodeSheet(b, id, after) {
  const n = getNode(treeOf(b), id); if (!n) return; const h = (b.hl || {})[id] || {};
  const d = document.createElement('div'); d.className = 'sh'; d.style.zIndex = 400; d.innerHTML = `<div class="shi"><div class="nt">${esc(n.t)}</div><div class="cols">${['y', 'g', 'p', 'b'].map(c => `<button class="cl c${c}${h.c === c ? ' on' : ''}" data-c="${c}"></button>`).join('')}<button class="btn" data-c="">❌</button></div><textarea id="nt" rows="3" placeholder="ملاحظتك…">${esc(h.n || '')}</textarea><div class="row"><button class="btn p" data-ok="1">حفظ</button><button class="btn" data-cp="1">نسخ النص</button><button class="btn" data-x="1">إغلاق</button></div></div>`;
  document.body.appendChild(d); let col = h.c || '';
  d.onclick = async e => {
    const t0 = e.target; if (t0 === d || t0.dataset.x) { d.remove(); return; }
    if (t0.dataset.c !== undefined) { col = t0.dataset.c; d.querySelectorAll('.cl').forEach(x => x.classList.toggle('on', x.dataset.c === col)); }
    if (t0.dataset.cp) { try { await navigator.clipboard.writeText(n.t + (n.d ? '\n' + n.d : '') + (n.ev || []).map(x => '\n' + x).join('')); toast('اتنسخ'); } catch (x) { } }
    if (t0.dataset.ok) { b.hl = b.hl || {}; const nt = d.querySelector('#nt').value.trim(); if (col || nt) b.hl[id] = { c: col, n: nt }; else delete b.hl[id]; await save(b); d.remove(); after && after(); }
  };
}
