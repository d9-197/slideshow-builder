const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0f0f13',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    title: 'Slideshow Builder'
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Sélectionner un ou plusieurs dossiers
ipcMain.handle('select-folders', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'multiSelections'],
    title: 'Sélectionner des dossiers de photos'
  });
  if (result.canceled) return [];
  return result.filePaths;
});

// Sélectionner un fichier audio
ipcMain.handle('select-audio', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac'] }],
    title: 'Sélectionner une musique de fond'
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

// Lire les images d'un dossier
ipcMain.handle('read-folder-images', async (event, folderPath) => {
  const exts = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
  try {
    const files = fs.readdirSync(folderPath);
    return files
      .filter(f => exts.includes(path.extname(f).toLowerCase()))
      .map(f => ({
        filename: f,
        fullPath: path.join(folderPath, f),
        folder: path.basename(folderPath)
      }));
  } catch {
    return [];
  }
});

// Sauvegarder la sélection/projet en cours dans un fichier JSON
ipcMain.handle('save-project', async (event, projectData) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Enregistrer le projet',
    defaultPath: 'slideshow-project.json',
    filters: [{ name: 'Projet Slideshow Builder', extensions: ['json'] }]
  });
  if (result.canceled) return { success: false };
  try {
    fs.writeFileSync(result.filePath, JSON.stringify(projectData, null, 2), 'utf8');
    return { success: true, path: result.filePath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Charger un projet sauvegardé
ipcMain.handle('load-project', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Ouvrir un projet',
    properties: ['openFile'],
    filters: [{ name: 'Projet Slideshow Builder', extensions: ['json'] }]
  });
  if (result.canceled) return { success: false };
  try {
    const content = fs.readFileSync(result.filePaths[0], 'utf8');
    return { success: true, data: JSON.parse(content), path: result.filePaths[0] };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Sélectionner le dossier de sortie et exporter le JSON
ipcMain.handle('export-config', async (event, config) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Enregistrer la configuration Remotion',
    defaultPath: 'slideshow.config.json',
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (result.canceled) return { success: false };
  try {
    fs.writeFileSync(result.filePath, JSON.stringify(config, null, 2), 'utf8');
    return { success: true, path: result.filePath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
