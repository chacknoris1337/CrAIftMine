'use strict';

/*
 * Мост между интерфейсом лаунчера и главным процессом Electron.
 * Наружу отдаётся только маленький и безопасный API.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcherAPI', {
  getVersions: () => ipcRenderer.invoke('versions:list'),
  getInfo: () => ipcRenderer.invoke('app:info'),
  launch: (id) => ipcRenderer.invoke('game:launch', id),
  openInBrowser: (id) => ipcRenderer.invoke('game:open-in-browser', id),
  openVersionsFolder: () => ipcRenderer.invoke('shell:open-versions')
});
