const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path'), http = require('http'), fs = require('fs');
const __af = require('./afdesk'); { __af.register({ app, ipcMain: require('electron').ipcMain, shell: require('electron').shell, root: "تحويل الأوتوكاد", baseDir: require("path").join(require("os").tmpdir(), "DwgConverter"), short: "تحويل الأوتوكاد" }); }
app.setAppUserModelId('com.mohamed.dwgconv.desktop');
if (!app.requestSingleInstanceLock()) app.quit();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.data': 'application/octet-stream', '.dgn': 'application/octet-stream', '.png': 'image/png' };
// خادم محلي على بورت ثابت: عشان الـOCR (workers + wasm) وعشان بيانات الكتب تفضل في نفس المصدر
function serve() {
  const root = path.join(__dirname, 'app');
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = path.normalize(path.join(root, p)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  });
  return new Promise(ok => { srv.once('error', () => srv.listen(0, '127.0.0.1', () => ok(srv.address().port))); srv.listen(47641, '127.0.0.1', () => ok(47641)); });
}
let win; const RT = 'تحويل الأوتوكاد';
ipcMain.handle('dwg:open', async (e, rel) => { const f = path.normalize(path.join(__af.base(RT), rel)); if (!f.startsWith(__af.base(RT))) return 'مسار غلط'; return await shell.openPath(f); });
ipcMain.handle('dwg:export', async (e, rels) => {
  const r = await dialog.showOpenDialog(win, { title: 'اختار المكان اللي تتحفظ فيه الملفات', properties: ['openDirectory', 'createDirectory'], buttonLabel: 'احفظ هنا' }); if (r.canceled || !r.filePaths[0]) return null;
  const dest = r.filePaths[0], base = __af.base(RT); let n = 0;
  for (const rel of rels) { const f = path.normalize(path.join(base, rel)); if (!f.startsWith(base)) continue; try { fs.copyFileSync(f, path.join(dest, path.basename(f))); n++; } catch (x) { } }
  shell.openPath(dest); return { n, dest };
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  const port = await serve();
  win = new BrowserWindow({ width: 1100, height: 800, minWidth: 380, minHeight: 600, backgroundColor: '#0b1a2e', autoHideMenuBar: true, title: 'تحويل الأوتوكاد', icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  win.setMenuBarVisibility(false); win.maximize();
  win.loadURL('http://127.0.0.1:' + port + '/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
});
app.on('window-all-closed', () => app.quit());
