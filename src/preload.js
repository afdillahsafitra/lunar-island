const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  onMedia: (cb) => ipcRenderer.on('media', (_e, data) => cb(data)),
  onLyrics: (cb) => ipcRenderer.on('lyrics', (_e, data) => cb(data)),
  control: (cmd) => ipcRenderer.send('control', cmd),
  hover: (over) => ipcRenderer.send('hover', over),
  getConfig: () => ipcRenderer.invoke('config'),
  onDockState: (cb) => ipcRenderer.on('dock-state', (_e, items) => cb(items)),
  dockClick: (key) => ipcRenderer.send('dock-click', key),
  dockMenu: (key) => ipcRenderer.send('dock-menu', key),
  shortcut: (name) => ipcRenderer.send('shortcut', name),
  appMenu: () => ipcRenderer.send('app-menu'),
  onWallCursor: (cb) => ipcRenderer.on('wall-cursor', (_e, p) => cb(p)),
  onWallClick: (cb) => ipcRenderer.on('wall-click', (_e, p) => cb(p)),
  onWallPause: (cb) => ipcRenderer.on('wall-pause', (_e, v) => cb(v)),
  onWeather: (cb) => ipcRenderer.on('weather', (_e, w) => cb(w)),
  getWallImage: () => ipcRenderer.invoke('wall-image'),
  onWallConfig: (cb) => ipcRenderer.on('wall-config', (_e, c) => cb(c)),
  onConfigChanged: (cb) => ipcRenderer.on('config-changed', (_e, c) => cb(c)),
  setConfig: (key, value) => ipcRenderer.invoke('set-config', key, value),
  resetSection: (section) => ipcRenderer.invoke('reset-section', section),
  pickImage: () => ipcRenderer.invoke('pick-image'),
  pickApp: () => ipcRenderer.invoke('pick-app'),
  appIcon: (p) => ipcRenderer.invoke('app-icon', p)
});
