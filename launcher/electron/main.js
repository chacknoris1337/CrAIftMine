'use strict';

/*
 * CrAIftMine Launcher (Windows, Electron).
 * Показывает список версий из versions/manifest.js и запускает выбранную версию
 * в отдельном окне. В упакованном виде файлы игры лежат в resources/game/.
 */

const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

let launcherWindow = null;
const gameWindows = new Map();
let manifestCache = null;

function isPackaged() {
  return app.isPackaged;
}

/** Корень с файлами игры: versions/ и shared/. */
function gameRoot() {
  return isPackaged()
    ? path.join(process.resourcesPath, 'game')
    : path.resolve(__dirname, '..', '..');
}

function uiDir() {
  return isPackaged()
    ? path.join(app.getAppPath(), 'ui')
    : path.join(__dirname, '..', 'ui');
}

/** Иконка приложения: из shared/assets (dev) или из ui/ (упакованная сборка). */
function appIconPath() {
  const candidates = [
    path.join(gameRoot(), 'shared', 'assets', 'icon.png'),
    path.join(uiDir(), 'icon.png')
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function readManifest() {
  if (manifestCache) return manifestCache;
  const manifestPath = path.join(gameRoot(), 'versions', 'manifest.js');
  try {
    manifestCache = require(manifestPath);
  } catch (error) {
    console.error('[launcher] не удалось прочитать манифест версий', error);
    manifestCache = { name: 'CrAIftMine', latest: null, versions: [] };
  }
  if (!manifestCache || !Array.isArray(manifestCache.versions)) {
    manifestCache = { name: 'CrAIftMine', latest: null, versions: [] };
  }
  return manifestCache;
}

function findVersion(id) {
  if (typeof id !== 'string') return null;
  return readManifest().versions.find((version) => version.id === id) || null;
}

function resolveVersionFile(version) {
  const root = path.resolve(gameRoot());
  const file = path.resolve(root, version.entry);
  if (file !== root && !file.startsWith(root + path.sep)) {
    throw new Error('Некорректный путь версии: ' + version.entry);
  }
  if (!fs.existsSync(file)) {
    throw new Error('Файл версии не найден: ' + version.entry);
  }
  return file;
}

function createLauncherWindow() {
  launcherWindow = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: '#0d131b',
    title: 'CrAIftMine Launcher',
    icon: appIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  launcherWindow.setMenuBarVisibility(false);
  launcherWindow.once('ready-to-show', () => launcherWindow.show());
  launcherWindow.loadFile(path.join(uiDir(), 'index.html'));

  launcherWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  launcherWindow.on('closed', () => {
    launcherWindow = null;
  });
}

function launchGame(id) {
  const version = findVersion(id);
  if (!version) throw new Error('Версия «' + id + '» не найдена в versions/manifest.js');

  const running = gameWindows.get(version.id);
  if (running && !running.isDestroyed()) {
    if (running.isMinimized()) running.restore();
    running.focus();
    return { ok: true, focused: true };
  }

  const file = resolveVersionFile(version);
  const window = new BrowserWindow({
    width: 1280,
    height: 780,
    minWidth: 640,
    minHeight: 480,
    backgroundColor: '#87ceeb',
    title: 'CrAIftMine ' + version.label + ' — ' + version.name,
    icon: appIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  window.setMenuBarVisibility(false);
  window.loadFile(file);

  window.webContents.on('did-fail-load', (_event, code, description) => {
    dialog.showErrorBox('Не удалось открыть игру', description + ' (код ' + code + ')');
  });

  window.on('closed', () => {
    gameWindows.delete(version.id);
  });

  gameWindows.set(version.id, window);
  return { ok: true };
}

function registerIpc() {
  ipcMain.handle('versions:list', () => readManifest());

  ipcMain.handle('game:launch', (_event, id) => launchGame(id));

  ipcMain.handle('game:open-in-browser', async (_event, id) => {
    const version = findVersion(id);
    if (!version) throw new Error('Версия «' + id + '» не найдена');
    const file = resolveVersionFile(version);
    await shell.openExternal(pathToFileURL(file).href);
    return { ok: true };
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    platform: process.platform
  }));

  ipcMain.handle('shell:open-versions', async () => {
    const result = await shell.openPath(path.join(gameRoot(), 'versions'));
    if (result) throw new Error(result);
    return { ok: true };
  });
}

process.on('uncaughtException', (error) => {
  console.error('[launcher] uncaughtException', error);
  try {
    dialog.showErrorBox('Ошибка лаунчера', String(error && error.stack ? error.stack : error));
  } catch (_) {
    /* окно ещё не готово */
  }
});

app.whenReady().then(() => {
  registerIpc();
  createLauncherWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createLauncherWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
