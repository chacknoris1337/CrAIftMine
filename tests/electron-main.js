'use strict';

/*
 * Проверка главного процесса Windows-лаунчера без запуска Electron:
 * модуль `electron` подменяется заглушкой, а мы дергаем IPC-обработчики напрямую.
 * Так проверяется контракт между интерфейсом, main.js и файлами версий.
 *
 * Запуск: node tests/electron-main.js
 */

const path = require('node:path');
const assert = require('node:assert/strict');
const Module = require('node:module');

const ROOT = path.resolve(__dirname, '..');
const manifest = require('../versions/manifest.js');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (error) {
    failed++;
    console.log('  FAIL ' + name);
    console.log('       ' + (error && error.message ? error.message : error));
  }
}

function createElectronStub() {
  const state = {
    windows: [],
    handlers: new Map(),
    openedExternal: [],
    openedPaths: []
  };

  class FakeBrowserWindow {
    constructor(options) {
      this.options = options || {};
      this.webContents = {
        on() {},
        setWindowOpenHandler() {}
      };
      this.destroyed = false;
      state.windows.push(this);
    }

    loadFile(file) {
      this.loadedFile = file;
    }

    setMenuBarVisibility() {}

    removeMenu() {}

    once() {}

    on() {}

    focus() {
      this.focused = true;
    }

    isMinimized() {
      return false;
    }

    isDestroyed() {
      return this.destroyed;
    }

    static getAllWindows() {
      return state.windows;
    }
  }

  const electron = {
    app: {
      isPackaged: false,
      getAppPath: () => path.join(ROOT, 'launcher', 'electron'),
      getVersion: () => '1.2.0',
      whenReady: () => Promise.resolve(),
      on() {},
      quit() {}
    },
    BrowserWindow: FakeBrowserWindow,
    ipcMain: {
      handle(channel, handler) {
        state.handlers.set(channel, handler);
      }
    },
    shell: {
      async openExternal(url) {
        state.openedExternal.push(url);
      },
      async openPath(target) {
        state.openedPaths.push(target);
        return '';
      }
    },
    dialog: {
      showErrorBox() {}
    }
  };

  return { electron, state, FakeBrowserWindow };
}

(async () => {
  console.log('Главный процесс Electron-лаунчера (заглушка)');

  const stub = createElectronStub();
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return stub.electron;
    return originalLoad.call(this, request, parent, isMain);
  };

  require('../launcher/electron/main.js');
  Module._load = originalLoad;

  // дождаться app.whenReady().then(...)
  await new Promise((resolve) => setTimeout(resolve, 50));

  await test('лаунчер открывает свой интерфейс', () => {
    assert.ok(stub.state.windows.length >= 1, 'окно лаунчера не создано');
    const launcherWindow = stub.state.windows[0];
    assert.ok(
      launcherWindow.loadedFile.endsWith(path.join('ui', 'index.html')),
      'загружен не тот файл: ' + launcherWindow.loadedFile
    );
    assert.equal(launcherWindow.options.webPreferences.contextIsolation, true);
    assert.equal(launcherWindow.options.webPreferences.nodeIntegration, false);
    assert.ok(launcherWindow.options.webPreferences.preload.endsWith('preload.js'));
  });

  await test('IPC отдаёт интерфейсу весь манифест версий', () => {
    const handler = stub.state.handlers.get('versions:list');
    assert.equal(typeof handler, 'function');
    const data = handler();
    assert.ok(data && Array.isArray(data.versions), 'манифест должен быть объектом с versions');
    assert.equal(data.versions.length, manifest.versions.length);
    assert.equal(data.latest, manifest.latest);
  });

  await test('запуск версии открывает её файл в новом окне', () => {
    const launch = stub.state.handlers.get('game:launch');
    assert.equal(typeof launch, 'function');
    const before = stub.state.windows.length;
    const result = launch(null, '1.0.0');
    assert.deepEqual(result, { ok: true });
    assert.equal(stub.state.windows.length, before + 1, 'окно игры не создано');
    const gameWindow = stub.state.windows[stub.state.windows.length - 1];
    assert.ok(
      gameWindow.loadedFile.endsWith(path.join('versions', '1.0.0', 'index.html')),
      'неверный файл версии: ' + gameWindow.loadedFile
    );
    assert.equal(gameWindow.options.width, 1280);
  });

  await test('повторный запуск версии фокусирует уже открытое окно', () => {
    const launch = stub.state.handlers.get('game:launch');
    const before = stub.state.windows.length;
    const gameWindow = stub.state.windows[stub.state.windows.length - 1];
    const result = launch(null, '1.0.0');
    assert.equal(result.focused, true);
    assert.equal(stub.state.windows.length, before, 'создалось лишнее окно');
    assert.equal(gameWindow.focused, true);
  });

  await test('неизвестная версия и путь вне проекта отклоняются', () => {
    const launch = stub.state.handlers.get('game:launch');
    assert.throws(() => launch(null, '9.9.9'), /не найдена/);
    assert.throws(() => launch(null, '../../etc/passwd'), /не найдена/);
    assert.throws(() => launch(null, { toString: () => '1.0.0' }), /не найдена/);
  });

  await test('«Открыть в браузере» отдаёт file://-ссылку на версию', async () => {
    const openInBrowser = stub.state.handlers.get('game:open-in-browser');
    await openInBrowser(null, '0.1.0');
    assert.equal(stub.state.openedExternal.length, 1);
    assert.ok(stub.state.openedExternal[0].startsWith('file://'));
    assert.ok(stub.state.openedExternal[0].endsWith('/versions/0.1.0/index.html'));
  });

  await test('«Открыть папку версий» открывает каталог versions', async () => {
    const openFolder = stub.state.handlers.get('shell:open-versions');
    await openFolder();
    assert.equal(stub.state.openedPaths.length, 1);
    assert.ok(stub.state.openedPaths[0].endsWith(path.join('', 'versions')));
  });

  await test('app:info отдаёт версию лаунчера и платформу', () => {
    const info = stub.state.handlers.get('app:info')();
    assert.equal(info.version, '1.2.0');
    assert.equal(typeof info.platform, 'string');
    assert.ok('electron' in info && 'chrome' in info);
  });

  await test('extraResources совпадает с путями упакованного приложения', () => {
    const pkg = require('../launcher/electron/package.json');
    const resources = pkg.build.extraResources;
    const byTarget = new Map(resources.map((item) => [item.to, item.from]));
    // main.js в упакованном виде ищет файлы в <resources>/game/...
    assert.equal(byTarget.get('game/versions'), '../../versions');
    assert.equal(byTarget.get('game/shared'), '../../shared');
    assert.ok(
      pkg.build.files.some((item) => typeof item === 'object' && item.to === 'ui'),
      'интерфейс лаунчера не попадает в сборку'
    );
    assert.equal(pkg.build.win.icon, 'build/icon.ico');
  });

  console.log('\n' + (failed ? 'ПРОВАЛЕНО: ' + failed + ', пройдено: ' + passed : 'Все тесты пройдены: ' + passed));
  process.exit(failed ? 1 : 0);
})();
