const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('codevaultDesktop', {
  selectFolders: () => ipcRenderer.invoke('codevault:select-folders'),
  readFolder: (folderPath) => ipcRenderer.invoke('codevault:read-folder', folderPath),
  readFile: (fullPath) => ipcRenderer.invoke('codevault:read-file', fullPath),
  platform: process.platform,
});
