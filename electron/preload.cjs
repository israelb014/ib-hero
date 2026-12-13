const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  fetchText: (url) => ipcRenderer.invoke('net-text', url),
  fetchBinary: (url, id) => ipcRenderer.invoke('net-binary', url, id),
  onProgress: (cb) => ipcRenderer.on('net-progress', (_e, id, got, total) => cb(id, got, total)),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, state, version) => cb(state, version)),
  installUpdate: () => ipcRenderer.send('install-update'),
  toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
});
