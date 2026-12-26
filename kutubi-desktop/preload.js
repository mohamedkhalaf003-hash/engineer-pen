{
  const { contextBridge: __cb, ipcRenderer: __ir } = require('electron');
  const __i = (c, ...a) => __ir.invoke(c, ...a);
  __cb.exposeInMainWorld('appFolderDesk', {
    ensure: r => __i('af:ensure', r), write: (r, rel, buf) => __i('af:write', r, rel, buf), scan: r => __i('af:scan', r), dirs: r => __i('af:dirs', r),
    read: (r, rel) => __i('af:read', r, rel), open: r => __i('af:open', r)
  });
}

{
  const { contextBridge: __cb2, ipcRenderer: __ir2 } = require('electron');
  const __j = (c, ...a) => __ir2.invoke(c, ...a);
  __cb2.exposeInMainWorld('kutubiCLI', { run: r => __j('cli:run', r), check: () => __j('cli:check'), login: () => __j('cli:login'), install: () => __j('cli:install'), kill: () => __j('cli:kill') });
}
