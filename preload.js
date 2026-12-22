const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("yozeeDesktop", {
  loadCatalog: () => ipcRenderer.sendSync("yozee:catalog-load"),
  saveCatalog: (json) => ipcRenderer.sendSync("yozee:catalog-save", json),
});
