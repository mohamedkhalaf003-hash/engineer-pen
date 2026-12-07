const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path'), http = require('http'), fs = require('fs');
{ const __af = require('./afdesk'); __af.register({ app, ipcMain: require('electron').ipcMain, shell: require('electron').shell, root: "انجينيرمنت", short: "Engineer Pen" }); }
app.setAppUserModelId('com.mohamed.engineerpen.desktop');
if (!app.requestSingleInstanceLock()) app.quit();
let win;
const ROOT = path.join(__dirname, 'app');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf' };
// Local server on a fixed port so the app has a stable origin (settings/sync token survive restarts)
function serve(port) {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html';
      const fp = path.normalize(path.join(ROOT, f));
      if (!fp.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
      fs.readFile(fp, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' }); r.end(d); });
    });
    srv.on('error', () => res(port < 47850 ? serve(port + 1) : serve(0)));
    srv.listen(port, '127.0.0.1', () => res(srv.address().port));
  });
}

/* ---- مزامنة الموبايل ↔ اللابتوب: سيرفر على الشبكة المحلية ---- */
const os = require('os'), { ipcMain: IPC } = require('electron');
const MPORT = 47840; let mseq = 0; const mwait = {}, okDev = new Set(), lastPoll = {}, outbox = {}; let wasN = 0;
IPC.on('mir:rep', (e, id, r) => { if (mwait[id]) { mwait[id](r); delete mwait[id]; } });
IPC.on('mir:out', (e, m) => { for (const d of okDev) { if (Date.now() - (lastPoll[d] || 0) > 40000) continue; const o = outbox[d] || (outbox[d] = { q: [], w: null }); if (o.q.length < 3000) o.q.push(m); if (o.w) { o.w(); o.w = null; } } });
IPC.handle('mir:info', () => { const o = []; const n = os.networkInterfaces(); for (const k in n) for (const a of n[k]) if (a.family === 'IPv4' && !a.internal) o.push(a.address); return o; });
setInterval(() => { const n = [...okDev].filter(d => Date.now() - (lastPoll[d] || 0) < 40000).length; if (n !== wasN) { wasN = n; if (win && !win.isDestroyed()) win.webContents.send('mir:peer', n); } }, 2000);
function mirAsk(m) { return new Promise(res => { if (!win || win.isDestroyed()) return res({ ok: false }); const id = ++mseq; mwait[id] = res; setTimeout(() => { if (mwait[id]) { delete mwait[id]; res({ ok: true }); } }, 90000); win.webContents.send('mir:msg', id, m); }); }
function mirServe() {
  const srv = http.createServer((q, r) => {
    const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
    if (q.method === 'OPTIONS') { r.writeHead(204, H); return r.end(); }
    if (q.url.startsWith('/ping')) { r.writeHead(200, H); return r.end(JSON.stringify({ app: 'ep', name: os.hostname() })); }
    if (q.url.startsWith('/poll')) {
      const dv = decodeURIComponent((/dev=([^&]*)/.exec(q.url) || [])[1] || '');
      if (!okDev.has(dv)) { r.writeHead(200, H); return r.end(JSON.stringify({ rehi: true })); }
      lastPoll[dv] = Date.now(); const o = outbox[dv] || (outbox[dv] = { q: [], w: null });
      const flush = () => { if (r.writableEnded) return; lastPoll[dv] = Date.now(); const msgs = o.q.splice(0, 8); r.writeHead(200, H); r.end(JSON.stringify({ msgs })); };
      if (o.q.length) return flush();
      let done = false; const fin = () => { if (done) return; done = true; clearTimeout(t); o.w = null; flush(); };
      const t = setTimeout(fin, 20000); o.w = fin; q.on('close', () => { done = true; clearTimeout(t); o.w = null; }); return;
    }
    if (q.method === 'POST' && q.url.startsWith('/m')) {
      const b = []; let n = 0; q.on('data', c => { n += c.length; if (n > 8e6) q.destroy(); else b.push(c); });
      q.on('end', async () => {
        try {
          const m = JSON.parse(Buffer.concat(b).toString('utf8')); const out = await mirAsk(m);
          if (m.t === 'hi' && out && out.ok) { okDev.add(m.dev); lastPoll[m.dev] = Date.now(); }
          if (m.dev) lastPoll[m.dev] = Date.now();
          r.writeHead(200, H); r.end(JSON.stringify(out || { ok: true }));
        } catch (e) { r.writeHead(400, H); r.end('{}'); }
      });
      return;
    }
    r.writeHead(404, H); r.end('{}');
  });
  srv.on('error', () => { });
  srv.listen(MPORT, '0.0.0.0');
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  const port = await serve(47831); mirServe();
  win = new BrowserWindow({ width: 1280, height: 860, minWidth: 600, minHeight: 500, backgroundColor: '#111827', autoHideMenuBar: true, title: 'Engineer Pen', icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: false } });
  win.setMenuBarVisibility(false); win.maximize();
  win.loadURL('http://127.0.0.1:' + port + '/');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
});
app.on('window-all-closed', () => app.quit());
