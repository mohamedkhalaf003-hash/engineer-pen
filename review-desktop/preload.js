const { contextBridge, ipcRenderer } = require('electron');
const i = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('desktop', {
  getRoot: () => i('getRoot'), pickRoot: () => i('pickRoot'),
  folder: (pid, name) => i('folder', pid, name), pickFolder: (pid, name) => i('pickFolder', pid, name),
  write: (pid, name, sec, fname, buf, sub) => i('write', pid, name, sec, fname, buf, sub),
  scan: (pid, name) => i('scan', pid, name), read: (pid, name, sec, fname) => i('read', pid, name, sec, fname),
  dirs: () => i('dirs'), open: (pid, name) => i('open', pid, name), update: url => i('update', url)
});

{
  const { contextBridge: __cb, ipcRenderer: __ir } = require('electron');
  const __i = (c, ...a) => __ir.invoke(c, ...a);
  __cb.exposeInMainWorld('appFolderDesk', {
    ensure: r => __i('af:ensure', r), write: (r, rel, buf) => __i('af:write', r, rel, buf), scan: r => __i('af:scan', r), dirs: r => __i('af:dirs', r),
    read: (r, rel) => __i('af:read', r, rel), open: r => __i('af:open', r)
  });
}
