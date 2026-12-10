{
  const { contextBridge: __cb, ipcRenderer: __ir } = require('electron');
  const __i = (c, ...a) => __ir.invoke(c, ...a);
  __cb.exposeInMainWorld('appFolderDesk', {
    ensure: r => __i('af:ensure', r), write: (r, rel, buf) => __i('af:write', r, rel, buf), scan: r => __i('af:scan', r), dirs: r => __i('af:dirs', r),
    read: (r, rel) => __i('af:read', r, rel), open: r => __i('af:open', r)
  });
}
