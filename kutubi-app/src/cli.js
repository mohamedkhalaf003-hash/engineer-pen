/* وضع «Claude Code»: على اللابتوب بس — التلخيص بيمشي عبر Claude Code المثبّت وحسابك (من غير مفتاح API) */
import { CFG } from './core.js';
export const hasAI = () => !!(CFG.key || (CFG.cli && window.kutubiCLI));
const useCli = () => !!(CFG.cli && window.kutubiCLI);
const textOf = c => typeof c === 'string' ? c : (c || []).map(x => x.type === 'text' ? x.text : x.type === 'image' ? '\u0000IMG' : '').join('\n');
const jsonOf = s => { s = String(s || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim(); const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('رد غير مفهوم'); return JSON.parse(s.slice(a, b + 1)); };
const resp = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
export async function apiFetch(url, init) {
  if (!useCli()) return fetch(url, init);
  let b; try { b = JSON.parse(init.body); } catch (e) { return fetch(url, init); }
  const user = (b.messages || []).map(m => textOf(m.content)).join('\n\n');
  if (user.includes('\u0000IMG')) return resp(400, { error: { message: 'قراءة الصور (OCR بـClaude) مش متاحة في وضع Claude Code — استخدم الـOCR المحلي' } });
  const tool = (b.tools || []).find(t => t.input_schema);
  let prompt = (b.system ? textOf(b.system) + '\n\n---\n\n' : '') + user;
  if (tool) prompt += '\n\n---\nرد بـJSON صالح فقط، من غير أي شرح ولا علامات ```، وبنفس هذا الـschema بالظبط:\n' + JSON.stringify(tool.input_schema);
  else prompt += '\n\n(رد بالنص المطلوب فقط.)';
  const sig = init.signal; let off; if (sig) { off = () => window.kutubiCLI.kill(); sig.addEventListener('abort', off, { once: true }); }
  let r; try { r = await window.kutubiCLI.run({ prompt, model: CFG.model }); } finally { if (sig && off) sig.removeEventListener('abort', off); }
  if (sig && sig.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  if (!r || !r.ok) return resp(r && r.fatal ? 400 : 529, { error: { message: (r && r.msg) || 'تعذّر تشغيل Claude Code' } });
  if (!tool) return resp(200, { content: [{ type: 'text', text: r.text }], stop_reason: 'end_turn' });
  try { return resp(200, { content: [{ type: 'tool_use', name: tool.name, input: jsonOf(r.text) }], stop_reason: 'tool_use' }); }
  catch (e) { return resp(200, { content: [{ type: 'text', text: r.text }], stop_reason: 'end_turn' }); }
}
