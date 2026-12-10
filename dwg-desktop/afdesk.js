/* فولدر التطبيق على سطح مكتب ويندوز (العملية الرئيسية) */
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const clean = s => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim() || '_';
module.exports.register = ({ app, ipcMain, shell, root: ROOTNAME, short: SHORT }) => {
  const base = root => path.join(app.getPath('desktop'), clean(root));
  const safe = (root, rel) => { const b = base(root), f = path.normalize(path.join(b, rel)); return f.startsWith(b + path.sep) || f === b ? f : null; };
  const ensure = root => {
    const b = base(root); fs.mkdirSync(b, { recursive: true });
    try {
      const ini = path.join(b, 'desktop.ini');
      if (!fs.existsSync(ini)) {
        fs.writeFileSync(ini, '[.ShellClassInfo]\r\nIconResource=' + (process.env.PORTABLE_EXECUTABLE_FILE || process.execPath) + ',0\r\nInfoTip=' + root + '\r\n', 'utf16le');
        execFile('attrib', ['+s', b], () => { }); execFile('attrib', ['+s', '+h', ini], () => { });
      }
    } catch (e) { }
    return b;
  };
  if (ROOTNAME) app.whenReady().then(() => { try { ensure(ROOTNAME); } catch (e) { } });
  module.exports.base = base; module.exports.ensure = ensure;
  /* لو اختصار سطح المكتب اتمسح (مثلاً بعد تحديث)، يرجّعه بنفس الأيقونة */
  if (app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_FILE && SHORT) app.whenReady().then(() => {
    try { const lnk = path.join(app.getPath('desktop'), SHORT + '.lnk'); if (!fs.existsSync(lnk)) shell.writeShortcutLink(lnk, 'create', { target: process.execPath, cwd: path.dirname(process.execPath), icon: process.execPath, iconIndex: 0, description: SHORT }); } catch (e) { }
  });
  ipcMain.handle('af:ensure', (e, root) => ensure(root));
  ipcMain.handle('af:write', (e, root, rel, buf) => { ensure(root); const f = safe(root, rel); if (!f) return false; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(buf)); return true; });
  const walk = (b, d, depth, out) => { let it; try { it = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const x of it) { if (x.name.startsWith('.') || x.name.startsWith('~$') || x.name === 'desktop.ini') continue; const f = path.join(d, x.name); if (x.isDirectory()) { if (depth < 5) walk(b, f, depth + 1, out); } else if (out.length < 3000) { try { const st = fs.statSync(f); out.push({ rel: path.relative(b, f).split(path.sep).join('/'), name: x.name, size: st.size, mtime: st.mtimeMs }); } catch (e) { } } } };
  ipcMain.handle('af:scan', (e, root) => { const b = ensure(root), out = []; walk(b, b, 0, out); return out; });
  ipcMain.handle('af:dirs', (e, root) => { try { return fs.readdirSync(ensure(root), { withFileTypes: true }).filter(x => x.isDirectory() && !x.name.startsWith('.')).map(x => x.name); } catch (e) { return []; } });
  ipcMain.handle('af:read', (e, root, rel) => { const f = safe(root, rel); if (!f) return null; try { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } catch (e) { return null; } });
  ipcMain.handle('af:open', (e, root) => shell.openPath(ensure(root)));
};
