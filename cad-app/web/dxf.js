/* محلل DXF → كائنات رسم (بيحتفظ بمكان كل كائن في النص علشان الحفظ يعدّل الأصل) */
const ACI = (() => {
  const t = new Array(256); const base = ['#000000', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffffff', '#808080', '#c0c0c0'];
  base.forEach((c, i) => t[i] = c);
  const hsv = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(Math.min(k, 4 - k, 1), 0); }; return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
  const V = [1, .74, .51, .41, .31];
  for (let i = 10; i < 250; i++) { const k = i - 10, hue = Math.floor(k / 10) * 15, o = k % 10, lvl = V[o >> 1]; t[i] = o % 2 ? hsv(hue, .34 + (o >> 1) * .02, lvl) : hsv(hue, 1, lvl); }
  ['#333333', '#505050', '#696969', '#828282', '#bebebe', '#ffffff'].forEach((c, i) => t[250 + i] = c);
  return t;
})();
export const aciHex = n => ACI[n] || '#ffffff';
const lt = n => { n = String(n || '').toUpperCase(); return /HIDDEN|DASHED|DASH/.test(n) && !/DOT/.test(n) ? 'd' : /DOT/.test(n) && !/DASH|CENTER/.test(n) ? 'o' : /CENTER|DASHDOT|PHANTOM|DIVIDE|BORDER/.test(n) ? 'c' : 's'; };
export const ltClass = lt;

export function parseDxf(text) {
  const L = text.split(/\r?\n/), n = L.length;
  const M = { layers: new Map(), blocks: new Map(), ents: [], hdr: {}, lines: L, entRange: [0, 0], layerEnd: -1, ltypes: new Map(), pEnts: [], lay: [], layouts: [], brName: new Map(), layerH: new Map() };
  let i = 0, sec = '', blk = null, tbl = '';
  const rd = () => { const c = parseInt(L[i], 10), v = L[i + 1]; i += 2; return [c, v == null ? '' : v]; };
  /* يقرأ سجل واحد: [type, groups, startLine, endLine] ويقف عند الـ0 اللي بعده */
  const rec = () => { const s = i; const [, t] = rd(); const g = []; while (i < n - 1) { const c = parseInt(L[i], 10); if (c === 0) break; g.push([c, L[i + 1]]); i += 2; } return { t: t.trim(), g, s, e: i }; };
  const peek = () => parseInt(L[i], 10), peekV = () => (L[i + 1] || '').trim();
  const G = (r, c) => { for (const x of r.g) if (x[0] === c) return x[1]; return undefined; };
  const F = (r, c, d = 0) => { const v = G(r, c); return v === undefined ? d : parseFloat(v); };
  const A = (r, c) => r.g.filter(x => x[0] === c).map(x => x[1]);
  while (i < n - 1) {
    const c = peek(), v = peekV();
    if (c !== 0) { i += 2; continue; }
    if (v === 'SECTION') { i += 2; const [, nm] = rd(); sec = nm.trim(); if (sec === 'ENTITIES') M.entRange[0] = i; if (sec === 'HEADER') { let cur = ''; while (i < n - 1 && !(peek() === 0 && peekV() === 'ENDSEC')) { const [cc, vv] = rd(); if (cc === 9) cur = vv.trim(); else if (cur && !(cur in M.hdr)) M.hdr[cur] = vv.trim(); } } continue; }
    if (v === 'ENDSEC') { if (sec === 'ENTITIES') M.entRange[1] = i; i += 2; sec = ''; continue; }
    if (sec === 'TABLES') {
      if (v === 'TABLE') { i += 2; const [, nm] = rd(); tbl = nm.trim(); continue; }
      if (v === 'ENDTAB') { if (tbl === 'LAYER') M.layerEnd = i; i += 2; tbl = ''; continue; }
      const r = rec();
      if (tbl === 'BLOCK_RECORD' && r.t === 'BLOCK_RECORD') M.brName.set((G(r, 5) || '').toUpperCase(), G(r, 2) || '');
      if (tbl === 'LAYER' && r.t === 'LAYER') { M.layerH.set((G(r, 5) || '').toUpperCase(), G(r, 2) || '0'); const name = G(r, 2) || '0', col = parseInt(G(r, 62) || '7', 10), fl = parseInt(G(r, 70) || '0', 10); M.layers.set(name, { name, color: Math.abs(col) || 7, tc: G(r, 420) != null ? +G(r, 420) : null, off: col < 0 || !!(fl & 1), lt: lt(G(r, 6)) }); }
      continue;
    }
    if (sec === 'BLOCKS') {
      const r = rec();
      if (r.t === 'BLOCK') { blk = { name: G(r, 2) || '', base: [F(r, 10), F(r, 20)], ents: [], owner: (G(r, 330) || '').toUpperCase() }; M.blocks.set(blk.name, blk); }
      else if (r.t === 'ENDBLK') blk = null;
      else if (blk) { const e = conv(r, rec, peek, peekV, G, F, A, /^\*Paper_Space/i.test(blk.name)); if (e) blk.ents.push(e); }
      continue;
    }
    if (sec === 'ENTITIES') { const r = rec(), pp = G(r, 67) === '1'; const e = conv(r, rec, peek, peekV, G, F, A, pp); if (e) { if (pp) { e.owner = (G(r, 330) || '').toUpperCase(); M.pEnts.push(e); } else { e.src = [r.s, i]; M.ents.push(e); } } continue; }
    if (sec === 'OBJECTS') { const r = rec(); if (r.t === 'LAYOUT') { const nm = A(r, 1).filter(x => x.trim()); M.lay.push({ name: (nm.length ? nm[nm.length - 1] : 'Layout').trim(), tab: F(r, 71), br: (A(r, 330).pop() || '').toUpperCase(), lim: [F(r, 10), F(r, 20), F(r, 11), F(r, 21)], mm: [F(r, 44), F(r, 45)], rot: F(r, 73), pu: F(r, 72, 1) }); } continue; }
    rec();
  }
  makeLayouts(M);
  if (!M.layers.has('0')) M.layers.set('0', { name: '0', color: 7, off: false, lt: 's' });
  return M;
}

function conv(r, rec, peek, peekV, G, F, A, kp) {
  const t = r.t; if (G(r, 67) === '1' && !kp) { if (t === 'POLYLINE') { while (peek() === 0 && peekV() !== 'SEQEND') rec(); if (peekV() === 'SEQEND') rec(); } return null; }
  const e = { t, layer: G(r, 8) || '0', color: G(r, 62) != null ? parseInt(G(r, 62), 10) : 256, tc: G(r, 420) != null ? +G(r, 420) : null, lt: G(r, 6) ? lt(G(r, 6)) : null };
  const flip = F(r, 230, 0) < 0 || (G(r, 210) != null && F(r, 230, 1) < 0);
  const X = x => flip ? -x : x;
  switch (t) {
    case 'LINE': e.a = [F(r, 10), F(r, 20)]; e.b = [F(r, 11), F(r, 21)]; return e;
    case 'POINT': e.p = [F(r, 10), F(r, 20)]; return e;
    case 'CIRCLE': e.c = [X(F(r, 10)), F(r, 20)]; e.r = F(r, 40); return e;
    case 'ARC': { e.c = [X(F(r, 10)), F(r, 20)]; e.r = F(r, 40); let a0 = F(r, 50) * Math.PI / 180, a1 = F(r, 51) * Math.PI / 180; if (flip) { const s = a0; a0 = Math.PI - a1; a1 = Math.PI - s; } e.a0 = a0; e.a1 = a1; return e; }
    case 'ELLIPSE': e.c = [F(r, 10), F(r, 20)]; e.m = [F(r, 11), F(r, 21)]; e.k = F(r, 40, 1); e.p0 = F(r, 41, 0); e.p1 = F(r, 42, Math.PI * 2); return e;
    case 'LWPOLYLINE': {
      const pts = []; let cur = null; for (const [c, v] of r.g) { if (c === 10) { cur = [X(parseFloat(v)), 0, 0]; pts.push(cur); } else if (c === 20 && cur) cur[1] = parseFloat(v); else if (c === 42 && cur) cur[2] = flip ? -parseFloat(v) : parseFloat(v); }
      e.t = 'POLY'; e.pts = pts; e.closed = !!(F(r, 70) & 1); return e;
    }
    case 'POLYLINE': {
      const fl = F(r, 70); const pts = []; while (peek() === 0 && peekV() !== 'SEQEND') { const v = rec(); if (v.t === 'VERTEX' && !(F(v, 70) & 16) && !(F(v, 70) & 128 && !(F(v, 70) & 64))) pts.push([F(v, 10), F(v, 20), F(v, 42)]); else if (v.t === 'VERTEX' && (F(v, 70) & 192) === 192) { /* mesh vertex */ pts.push([F(v, 10), F(v, 20), 0]); } if (peek() !== 0) break; }
      if (peekV() === 'SEQEND') rec(); if (fl & 16 || fl & 64) { e.t = 'MESH'; e.pts = pts; return pts.length ? e : null; }
      e.t = 'POLY'; e.pts = pts; e.closed = !!(fl & 1); return pts.length > 1 ? e : null;
    }
    case 'SPLINE': { e.deg = F(r, 71, 3); e.knots = A(r, 40).map(parseFloat); const cp = [], fp = []; let cur; for (const [c, v] of r.g) { if (c === 10) { cur = [parseFloat(v), 0]; cp.push(cur); } else if (c === 20 && cur && !cur.done) { cur[1] = parseFloat(v); } if (c === 11) { cur = [parseFloat(v), 0]; fp.push(cur); } else if (c === 21 && cur) cur[1] = parseFloat(v); } e.cp = cp; e.fp = fp.length ? fp : null; e.closed = !!(F(r, 70) & 1); return e; }
    case 'TEXT': case 'ATTRIB': { const al = F(r, 72), vl = F(r, 73); const has = (al || vl) && G(r, 11) != null; e.t = 'TEXT'; e.p = has ? [F(r, 11), F(r, 21)] : [F(r, 10), F(r, 20)]; e.h = F(r, 40, 1); e.txt = G(r, 1) || ''; e.rot = F(r, 50) * Math.PI / 180; e.al = al; e.vl = vl; e.xs = F(r, 41, 1); if (flip) e.p[0] = -e.p[0]; return e.txt ? e : null; }
    case 'MTEXT': { e.t = 'MTEXT'; e.p = [F(r, 10), F(r, 20)]; e.h = F(r, 40, 1); let s = A(r, 3).join('') + (G(r, 1) || ''); e.txt = mtClean(s); e.at = F(r, 71, 1); e.w = F(r, 41, 0); e.rot = G(r, 11) != null ? Math.atan2(F(r, 21), F(r, 11)) : F(r, 50) * Math.PI / 180; return e.txt ? e : null; }
    case 'INSERT': { e.name = G(r, 2) || ''; e.p = [X(F(r, 10)), F(r, 20)]; e.sx = F(r, 41, 1); e.sy = F(r, 42, 1); e.rot = F(r, 50) * Math.PI / 180; e.nc = Math.max(1, F(r, 70, 1) | 0); e.nr = Math.max(1, F(r, 71, 1) | 0); e.dc = F(r, 44); e.dr = F(r, 45); if (G(r, 66) === '1') { const at = []; while (peek() === 0 && peekV() !== 'SEQEND') { const v = rec(); if (v.t === 'ATTRIB') { const q = conv(v, rec, peek, peekV, G, F, A); if (q) at.push(q); } if (peek() !== 0) break; } if (peekV() === 'SEQEND') rec(); e.attrs = at; } if (flip) { e.sx = -e.sx; } return e; }
    case 'DIMENSION': e.t = 'INSERT'; e.name = G(r, 2) || ''; e.p = [0, 0]; e.sx = 1; e.sy = 1; e.rot = 0; e.nc = 1; e.nr = 1; e.dc = 0; e.dr = 0; return e.name ? e : null;
    case 'SOLID': case 'TRACE': { const p = [[F(r, 10), F(r, 20)], [F(r, 11), F(r, 21)], [F(r, 13), F(r, 23)], [F(r, 12), F(r, 22)]]; e.t = 'SOLID'; e.pts = p; return e; }
    case '3DFACE': e.t = 'MESH'; e.pts = [[F(r, 10), F(r, 20), 0], [F(r, 11), F(r, 21), 0], [F(r, 12), F(r, 22), 0], [F(r, 13), F(r, 23), 0]]; e.closed = true; return e;
    case 'LEADER': { const pts = []; let cur; for (const [c, v] of r.g) { if (c === 10) { cur = [parseFloat(v), 0, 0]; pts.push(cur); } else if (c === 20 && cur) cur[1] = parseFloat(v); } e.t = 'POLY'; e.pts = pts; e.closed = false; return pts.length > 1 ? e : null; }
    case 'HATCH': {
      e.loops = []; e.solid = F(r, 70) === 1; let k = 0; const g = r.g; let nl = 0;
      while (k < g.length && g[k][0] !== 91) k++; nl = k < g.length ? parseInt(g[k][1], 10) : 0; k++;
      for (let li = 0; li < nl && k < g.length; li++) {
        while (k < g.length && g[k][0] !== 92) k++; if (k >= g.length) break; const fl = parseInt(g[k][1], 10); k++; const loop = [];
        if (fl & 2) { let hb = 0, cl = 0, nv = 0; while (k < g.length && g[k][0] !== 93) { if (g[k][0] === 72) hb = +g[k][1]; if (g[k][0] === 73) cl = +g[k][1]; k++; } nv = +g[k][1]; k++; for (let v = 0; v < nv; v++) { const p = [0, 0, 0]; while (k < g.length && g[k][0] !== 10) k++; p[0] = parseFloat(g[k][1]); k++; p[1] = parseFloat(g[k][1]); k++; if (hb && g[k] && g[k][0] === 42) { p[2] = parseFloat(g[k][1]); k++; } loop.push(p); } e.loops.push({ pts: loop, closed: true }); }
        else {
          while (k < g.length && g[k][0] !== 93) k++; const ne = +g[k][1]; k++; const edges = [];
          for (let q = 0; q < ne; q++) {
            while (k < g.length && g[k][0] !== 72) k++; const et = +g[k][1]; k++; const o = {}; const rdn = c => { while (k < g.length && g[k][0] !== c) k++; const v = parseFloat(g[k][1]); k++; return v; };
            if (et === 1) { o.a = [rdn(10), rdn(20)]; o.b = [rdn(11), rdn(21)]; o.k = 'L'; }
            else if (et === 2) { o.c = [rdn(10), rdn(20)]; o.r = rdn(40); o.a0 = rdn(50) * Math.PI / 180; o.a1 = rdn(51) * Math.PI / 180; o.ccw = rdn(73) !== 0; o.k = 'A'; }
            else if (et === 3) { o.c = [rdn(10), rdn(20)]; o.m = [rdn(11), rdn(21)]; o.ratio = rdn(40); o.a0 = rdn(50); o.a1 = rdn(51); o.ccw = rdn(73) !== 0; o.k = 'E'; }
            else { /* spline: تقريب بنقاط التحكم */ let nk = 0; o.k = 'S'; o.pts = []; while (k < g.length && g[k][0] !== 94) k++; k++; while (k < g.length && g[k][0] !== 95) k++; const nkn = +g[k][1]; k++; const ncp = +g[k][1]; k++; while (k < g.length && g[k][0] !== 40) k++; for (let z = 0; z < nkn; z++) { k++; } for (let z = 0; z < ncp; z++) { while (k < g.length && g[k][0] !== 10) k++; const x = parseFloat(g[k][1]); k++; const y = parseFloat(g[k][1]); k++; o.pts.push([x, y]); } }
            edges.push(o);
          }
          e.loops.push({ edges, closed: true });
        }
        while (k < g.length && g[k][0] !== 97) { if (g[k][0] === 92 || g[k][0] === 75) break; k++; } if (k < g.length && g[k][0] === 97) { const nsrc = +g[k][1]; k += 1 + nsrc; }
      }
      return e.loops.length ? e : null;
    }
    case 'VIEWPORT': e.t = 'VPORT'; e.c = [F(r, 10), F(r, 20)]; e.w = F(r, 40); e.h = F(r, 41); e.id = F(r, 69); e.st = F(r, 68); e.vc = [F(r, 12), F(r, 22)]; e.vh = F(r, 45); e.tw = F(r, 51) * Math.PI / 180; e.fr = A(r, 331).map(x => x.toUpperCase()); e.plan = Math.abs(F(r, 36, 1)) > 0.999; return e;
    default: return null;
  }
}
/* تجميع الـLayouts: كل واحد = كائنات ورق + Viewports + حدود الصفحة */
function makeLayouts(M) {
  const vp = e => e.t === 'VPORT', lays = [];
  const mk = (name, br, ents, l) => { const vps = ents.filter(vp), es = ents.filter(e => !vp(e)); if (es.length || vps.some(v => v.id !== 1)) lays.push({ name, br, ents: es, vps, lim: l ? l.lim : null, mm: l ? l.mm : null, rot: l ? l.rot : 0 }); };
  const L = M.lay.filter(l => l.tab > 0 || !/^model$/i.test(l.name)).sort((a, b) => a.tab - b.tab);
  const used = new Set();
  L.forEach((l, i) => {
    const bn = M.brName.get(l.br), blk = bn ? M.blocks.get(bn) : null; let ents = blk ? blk.ents.slice() : [];
    for (const e of M.pEnts) if (e.owner === l.br || (!e.owner && i === 0)) { ents.push(e); used.add(e); }
    if (blk) used.add(blk); mk(l.name, l.br, ents, l);
  });
  const rest = M.pEnts.filter(e => !used.has(e)); if (rest.length && !L.length) mk('Layout1', '', rest.concat([...M.blocks.values()].filter(b => /^\*Paper_Space/i.test(b.name)).flatMap(b => b.ents)), null);
  else if (rest.length && lays.length) lays[0].ents.push(...rest.filter(e => !vp(e))), lays[0].vps.push(...rest.filter(vp));
  M.layouts = lays;
}
function mtClean(s) {
  return s.replace(/\\P/g, '\n').replace(/\\~/g, ' ').replace(/\{?\\[fFcCHhWwQqTtAaLlOoKk][^;{}]*;/g, '').replace(/\\S([^;^]*)[\^\/#]([^;]*);/g, '$1/$2').replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '').replace(/\\\\/g, '\\').trim();
}
export const txClean = s => String(s).replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoO]/g, '');
