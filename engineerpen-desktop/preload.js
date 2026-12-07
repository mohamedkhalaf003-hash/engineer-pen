{
  const { contextBridge: __cb, ipcRenderer: __ir } = require('electron');
  const __i = (c, ...a) => __ir.invoke(c, ...a);
  __cb.exposeInMainWorld('appFolderDesk', {
    ensure: r => __i('af:ensure', r), write: (r, rel, buf) => __i('af:write', r, rel, buf), scan: r => __i('af:scan', r), dirs: r => __i('af:dirs', r),
    read: (r, rel) => __i('af:read', r, rel), open: r => __i('af:open', r)
  });
}
{
  const { contextBridge: __c2, ipcRenderer: __r2 } = require('electron');
  __c2.exposeInMainWorld('epMirror', {
    on: cb => __r2.on('mir:msg', async (e, id, m) => { let r; try { r = await cb(m); } catch (x) { r = { ok: true }; } __r2.send('mir:rep', id, r); }),
    send: m => __r2.send('mir:out', m),
    peers: cb => __r2.on('mir:peer', (e, n) => cb(n)),
    info: () => __r2.invoke('mir:info')
  });
}
