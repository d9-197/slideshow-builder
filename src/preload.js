const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  selectFolders: () => ipcRenderer.invoke('select-folders'),
  selectAudio: () => ipcRenderer.invoke('select-audio'),
  readFolderImages: (folderPath) => ipcRenderer.invoke('read-folder-images', folderPath),
  exportConfig: (config) => ipcRenderer.invoke('export-config', config),
  saveProject: (projectData) => ipcRenderer.invoke('save-project', projectData),
  loadProject: () => ipcRenderer.invoke('load-project'),
});
