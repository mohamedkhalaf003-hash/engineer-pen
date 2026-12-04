import JSZip from 'jszip';
export const isImg = f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(f.name);
export const extOf = n => (String(n).split('.').pop() || '').toLowerCase();
const blocksText = root => { root.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,tr,blockquote,section,br').forEach(n => n.append('\n')); return root.textContent.replace(/[ \t ]+/g, ' ').replace(/\n\s*\n+/g, '\n'); };
async function decodeText(buf) {
  const u = new Uint8Array(buf); if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  let t = new TextDecoder('utf-8').decode(buf); const bad = (t.match(/�/g) || []).length;
  if (bad > t.length / 200) { try { t = new TextDecoder('windows-1256').decode(buf); } catch (e) { } }
  return t.replace(/^﻿/, '');
}
const xml = s => new DOMParser().parseFromString(s, 'application/xml');
async function docxText(buf) {
  const z = await JSZip.loadAsync(buf), f = z.file('word/document.xml'); if (!f) throw new Error('ملف Word مش سليم');
  const d = xml(await f.async('string')), out = [];
  for (const p of d.getElementsByTagName('w:p')) { let t = ''; for (const e of p.getElementsByTagName('*')) { const n = e.localName; if (n === 't') t += e.textContent; else if (n === 'tab') t += '\t'; else if (n === 'br' || n === 'cr') t += '\n'; } out.push(t); }
  return out.join('\n');
}
async function pptxText(buf) {
  const z = await JSZip.loadAsync(buf), names = Object.keys(z.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0])), out = [];
  for (const n of names) { const d = xml(await z.file(n).async('string')); const ps = []; for (const p of d.getElementsByTagName('a:p')) { let t = ''; for (const e of p.getElementsByTagName('a:t')) t += e.textContent; if (t) ps.push(t); } out.push(ps.join('\n')); }
  return out.join('\n\n');
}
async function odtText(buf) {
  const z = await JSZip.loadAsync(buf), f = z.file('content.xml'); if (!f) throw new Error('ملف ODT مش سليم'); const d = xml(await f.async('string')), out = [];
  for (const e of d.getElementsByTagName('*')) if ((e.localName === 'p' || e.localName === 'h') && e.namespaceURI && /text/.test(e.namespaceURI)) out.push(e.textContent);
  return out.join('\n');
}
async function epubText(buf) {
  const z = await JSZip.loadAsync(buf), cont = await z.file('META-INF/container.xml').async('string'), opfPath = /full-path="([^"]+)"/.exec(cont)[1];
  const od = xml(await z.file(opfPath).async('string')), man = {}; for (const i of od.getElementsByTagName('item')) man[i.getAttribute('id')] = i.getAttribute('href');
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '', out = [];
  for (const r of od.getElementsByTagName('itemref')) { const h = man[r.getAttribute('idref')]; if (!h) continue; const f = z.file(decodeURIComponent(base + h)) || z.file(base + h); if (!f) continue; const d = new DOMParser().parseFromString(await f.async('string'), 'text/html'); out.push(blocksText(d.body)); }
  return out.join('\n');
}
function rtfText(s) {
  const dec = new TextDecoder('windows-1256');
  s = s.replace(/\{\\\*[^{}]*\}/g, '').replace(/\\par[d]?\b/g, '\n').replace(/\\tab\b/g, '\t').replace(/\\line\b/g, '\n');
  s = s.replace(/\\'([0-9a-fA-F]{2})/g, (m, h) => dec.decode(new Uint8Array([parseInt(h, 16)]))).replace(/\\u(-?\d+)\??/g, (m, n) => String.fromCharCode(n < 0 ? +n + 65536 : +n));
  return s.replace(/\\[a-zA-Z]+-?\d* ?/g, '').replace(/[{}]/g, '');
}
function docText(buf) {
  const runs = (str, re) => (str.match(re) || []).filter(x => x.length > 15).join('\n'), a = runs(new TextDecoder('utf-16le').decode(buf), /[؀-ۿ -~  -⁯\n\r]{16,}/g), b = runs(new TextDecoder('windows-1256').decode(buf), /[؀-ۿ -~]{16,}/g);
  const ar = s => (s.match(/[؀-ۿ]/g) || []).length; return ar(a) >= ar(b) ? a : b;
}
export async function extractText(file) {
  const ext = extOf(file.name), buf = await file.arrayBuffer();
  if (['docx', 'docm', 'dotx'].includes(ext)) return docxText(buf);
  if (ext === 'epub') return epubText(buf);
  if (ext === 'pptx') return pptxText(buf);
  if (['odt', 'odp'].includes(ext)) return odtText(buf);
  if (ext === 'rtf') return rtfText(new TextDecoder('latin1').decode(buf));
  if (['html', 'htm', 'xhtml'].includes(ext)) return blocksText(new DOMParser().parseFromString(await decodeText(buf), 'text/html').body);
  if (ext === 'doc') return docText(buf);
  const u = new Uint8Array(buf, 0, 4);
  if (u[0] === 0x50 && u[1] === 0x4b) { const z = await JSZip.loadAsync(buf); if (z.file('word/document.xml')) return docxText(buf); if (z.file('content.xml')) return odtText(buf); if (z.file('META-INF/container.xml')) return epubText(buf); throw new Error('صيغة الملف مش معروفة'); }
  return decodeText(buf);
}
export function paginate(text, LIM = 1000) {
  const paras = text.split(/\n+/).map(s => s.trim()).filter(Boolean), pages = []; let cur = '';
  const flush = () => { if (cur) { pages.push(cur); cur = ''; } };
  for (let p of paras) {
    while (p.length > LIM) { let cut = p.lastIndexOf(' ', LIM); if (cut < LIM * .5) cut = LIM; if (cur && cur.length + cut > LIM * 1.15) flush(); cur += (cur ? '\n' : '') + p.slice(0, cut); p = p.slice(cut).trim(); if (cur.length >= LIM) flush(); }
    if (cur && cur.length + p.length > LIM * 1.15) flush(); cur += (cur ? '\n' : '') + p; if (cur.length >= LIM) flush();
  }
  flush(); return pages;
}
const SH = /(قال الله|قال رسول الله|صلى الله عليه وسلم|ﷺ|رواه|أخرجه|البخاري|مسلم|الفقه|المذهب|الحنفية|الشافعية|المالكية|الحنابلة|الإجماع|الاستدلال|الآية|يجوز|لا يجوز|يحرم|المسألة|الراجح|حديث|الإسناد|الجرح)/g;
export const guessKind = s => { const w = (s.match(/\S+/g) || []).length || 1; return ((s.match(SH) || []).length / w) * 1000 >= 6 ? 'sharia' : 'fikr'; };
