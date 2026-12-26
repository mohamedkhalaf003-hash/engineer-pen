const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path'), http = require('http'), fs = require('fs');
{ const __af = require('./afdesk'); __af.register({ app, ipcMain: require('electron').ipcMain, shell: require('electron').shell, root: "كتب", short: "كتبي" }); }
app.setAppUserModelId('com.mohamed.kutubi.desktop');
if (!app.requestSingleInstanceLock()) app.quit();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png' };
// خادم محلي على بورت ثابت: عشان الـOCR (workers + wasm) وعشان بيانات الكتب تفضل في نفس المصدر
function serve() {
  const root = path.join(__dirname, 'app');
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = path.normalize(path.join(root, p)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  });
  return new Promise(ok => { srv.once('error', () => srv.listen(0, '127.0.0.1', () => ok(srv.address().port))); srv.listen(47631, '127.0.0.1', () => ok(47631)); });
}

/* ---- وضع Claude Code: تشغيل Claude Code المثبّت بحساب المستخدم (من غير مفتاح API) ---- */
const { spawn } = require('child_process'), os = require('os');
let cliProc = null;
const claudeBin = () => { const p = path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude'); return fs.existsSync(p) ? p : 'claude'; };
function runCli(args, input, timeout, bin) {
  return new Promise(res => {
    const cwd = path.join(os.tmpdir(), 'kutubi-cli'); try { fs.mkdirSync(cwd, { recursive: true }); } catch (e) { }
    const env = Object.assign({}, process.env); delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
    const b = bin || claudeBin(); let out = '', err = '', done = 0, c;
    try { c = spawn(b, args, { cwd, env, windowsHide: true, shell: process.platform === 'win32' && b === 'claude' }); } catch (e) { return res({ code: -1, err: 'NOCLI ' + e }); }
    cliProc = c; const t = setTimeout(() => { try { c.kill(); } catch (e) { } }, timeout || 600000);
    c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
    c.on('error', e => { clearTimeout(t); if (!done) { done = 1; res({ code: -1, out, err: (e && e.code === 'ENOENT' ? 'NOCLI' : String(e)) }); } });
    c.on('close', code => { clearTimeout(t); if (!done) { done = 1; res({ code, out, err }); } });
    try { if (input != null) c.stdin.write(input, 'utf8'); c.stdin.end(); } catch (e) { }
  });
}
ipcMain.handle('cli:check', async () => { const r = await runCli(['--version'], null, 30000); return { ok: r.code === 0, v: String(r.out || '').trim(), err: r.err }; });
ipcMain.handle('cli:kill', () => { try { cliProc && cliProc.kill(); } catch (e) { } return 1; });
ipcMain.handle('cli:login', async () => { const r = await runCli(['auth', 'login'], null, 600000); return { ok: r.code === 0, out: r.out, err: r.err }; });
ipcMain.handle('cli:install', async () => {
  if (process.platform !== 'win32') return { ok: false, err: 'install manually' };
  const r = await runCli(['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://claude.ai/install.ps1 | iex'], null, 600000, 'powershell.exe');
  return { ok: r.code === 0, out: r.out, err: r.err };
});
ipcMain.handle('cli:run', async (e, req) => {
  const args = ['-p', '--output-format', 'json', '--no-session-persistence', '--disallowedTools', '*'];
  if (req.model && /^claude-[a-z0-9.-]+$/.test(req.model)) args.push('--model', req.model);
  const r = await runCli(args, req.prompt, 900000);
  if (r.code === -1 && /NOCLI/.test(r.err || '')) return { ok: false, fatal: 1, msg: 'Claude Code مش متسطب — من ⚙ اضغط «ربط حسابي»' };
  let j = null; try { j = JSON.parse(String(r.out || '').trim()); } catch (x) { }
  const text = j && typeof j.result === 'string' ? j.result : '';
  if (j && !j.is_error && text) return { ok: true, text };
  const msg = (text || (j && j.error) || r.err || r.out || 'فشل Claude Code').toString().slice(0, 300);
  const login = /log ?in|auth|credential|token|401|subscription/i.test(msg);
  return { ok: false, fatal: login ? 1 : 0, msg: login ? 'محتاج تسجيل دخول — من ⚙ اضغط «ربط حسابي». (' + msg.slice(0, 120) + ')' : msg };
});
let win;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  const port = await serve();
  win = new BrowserWindow({ width: 1100, height: 800, minWidth: 380, minHeight: 600, backgroundColor: '#101826', autoHideMenuBar: true, title: 'كتبي', icon: path.join(__dirname, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  win.setMenuBarVisibility(false); win.maximize();
  win.loadURL('http://127.0.0.1:' + port + '/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
});
app.on('window-all-closed', () => app.quit());
