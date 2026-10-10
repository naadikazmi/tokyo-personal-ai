const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tokyoDesktop', {
  getSession: () => ipcRenderer.invoke('tokyo:session'),
  chooseFolder: () => ipcRenderer.invoke('tokyo:choose-folder'),
  choosePdf: () => ipcRenderer.invoke('tokyo:choose-pdf'),
});
