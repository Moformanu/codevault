const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', 'coverage', '.next',
  '.cache', '__pycache__', 'vendor', 'target', 'venv', '.venv', '.idea', '.vscode',
]);
const MAX_FILES = 1500;
const MAX_DEPTH = 12;

let mainWindow = null;

async function walkFolder(root, relative, depth, files) {
  if (depth > MAX_DEPTH || files.length >= MAX_FILES) return;
  const fullDir = relative ? path.join(root, relative) : root;
  let entries;
  try {
    entries = await fs.readdir(fullDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (files.length >= MAX_FILES) break;
    const rel = relative ? path.join(relative, entry.name) : entry.name;
    const full = path.join(root, rel);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      await walkFolder(root, rel, depth + 1, files);
    } else if (entry.isFile()) {
      try {
        const stat = await fs.stat(full);
        files.push({
          name: entry.name,
          relativePath: rel.split(path.sep).join('/'),
          fullPath: full,
          size: stat.size,
          lastModified: stat.mtimeMs,
        });
      } catch {
        // Skip inaccessible files.
      }
    }
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#04050d',
    title: 'CodeVault',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.CODEVAULT_DEV_URL;
  const distIndex = app.isPackaged
    ? path.join(process.resourcesPath, 'dist', 'index.html')
    : path.join(__dirname, '..', 'dist', 'index.html');
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(distIndex);
  }
}

app.whenReady().then(() => {
  ipcMain.handle('codevault:select-folders', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select study note folders',
      properties: ['openDirectory', 'multiSelections'],
    });
    if (result.canceled) return [];
    return result.filePaths.map((folderPath) => ({
      name: path.basename(folderPath),
      path: folderPath,
    }));
  });

  ipcMain.handle('codevault:read-folder', async (_event, folderPath) => {
    if (typeof folderPath !== 'string' || !path.isAbsolute(folderPath)) {
      throw new Error('Invalid folder path');
    }
    const files = [];
    await walkFolder(folderPath, '', 0, files);
    return files;
  });

  ipcMain.handle('codevault:read-file', async (_event, fullPath) => {
    if (typeof fullPath !== 'string' || !path.isAbsolute(fullPath)) {
      throw new Error('Invalid file path');
    }
    const bytes = await fs.readFile(fullPath);
    return { base64: bytes.toString('base64') };
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
