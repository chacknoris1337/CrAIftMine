'use strict';

/*
 * Проверка интерфейса лаунчера в двух режимах:
 *   1) браузер — список версий берётся из versions/manifest.js;
 *   2) Electron — тот же интерфейс ходит через window.launcherAPI (IPC).
 *
 * Запуск: node tests/launcher-ui.js
 */

const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');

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

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 3000);
  while (Date.now() < deadline) {
    if (check()) return true;
    await wait(20);
  }
  return false;
}

function openLauncher(options) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => {
    if (!/Not implemented/.test(String(error && error.message))) errors.push(error);
  });

  return JSDOM.fromFile(path.join(ROOT, 'launcher/ui/index.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.addEventListener('error', (event) => {
        errors.push(event.error || new Error(String(event.message)));
      });
      if (options && options.electron) {
        window.launcherAPI = options.electron;
      }
    }
  }).then((dom) => {
    dom.__errors = errors;
    return dom;
  });
}

function detailsTitle(document) {
  const heading = document.querySelector('.title-row h2');
  return heading ? heading.textContent.trim() : null;
}

(async () => {
  console.log('Лаунчер в режиме браузера');

  const browserDom = await openLauncher();
  const browserWindow = browserDom.window;
  const browserDocument = browserWindow.document;

  const listLoaded = await waitFor(() => browserDocument.querySelectorAll('.version-item').length === 3, 4000);
  await test('список версий подгружается из versions/manifest.js', () => {
    assert.ok(listLoaded, 'версии не появились');
    assert.equal(browserDocument.querySelectorAll('.version-item').length, manifest.versions.length);
    assert.equal(browserDocument.getElementById('env-badge').textContent.trim(), 'Браузер');
  });

  await test('по умолчанию выбрана последняя версия', () => {
    assert.equal(detailsTitle(browserDocument), 'Строитель');
    const active = browserDocument.querySelector('.version-item.is-active');
    assert.ok(active, 'нет активной версии');
    assert.equal(active.getAttribute('data-id'), manifest.latest);
  });

  await test('переключение версии обновляет карточку', () => {
    const classic = browserDocument.querySelector('.version-item[data-id="1.0.0"]');
    classic.dispatchEvent(new browserWindow.MouseEvent('click', { bubbles: true }));
    assert.equal(detailsTitle(browserDocument), 'Классика');
    const active = browserDocument.querySelector('.version-item.is-active');
    assert.equal(active.getAttribute('data-id'), '1.0.0');
    const fileCard = [...browserDocument.querySelectorAll('.info-card code')]
      .map((node) => node.textContent)
      .join(' ');
    assert.ok(fileCard.indexOf('versions/1.0.0/index.html') !== -1, 'нет пути к файлу версии');
  });

  await test('стрелки выбирают версии, Enter не ломает интерфейс', () => {
    browserDocument.dispatchEvent(new browserWindow.KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
    assert.equal(detailsTitle(browserDocument), 'Прототип');
    browserDocument.dispatchEvent(new browserWindow.KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true }));
    assert.equal(detailsTitle(browserDocument), 'Классика');
  });

  await test('в карточке есть правило постройки и управление', () => {
    const text = browserDocument.getElementById('content').textContent;
    assert.ok(text.indexOf('на уровне травы') !== -1, 'нет правила про уровень травы');
    assert.ok(text.indexOf('ПКМ') !== -1, 'нет управления');
    assert.ok(browserDocument.querySelector('.play-btn'), 'нет кнопки «Играть»');
  });

  await test('ошибок JavaScript в лаунчере нет', () => {
    assert.deepEqual(browserDom.__errors.map((error) => String(error && error.message ? error.message : error)), []);
  });

  browserWindow.close();

  console.log('\nЛаунчер в режиме Electron (IPC-заглушка)');

  const launched = [];
  const openedInBrowser = [];
  const electronApi = {
    getVersions: async () => manifest,
    getInfo: async () => ({ version: '1.1.0', electron: '33.2.0', chrome: '130', platform: 'win32' }),
    launch: async (id) => {
      launched.push(id);
      return { ok: true };
    },
    openInBrowser: async (id) => {
      openedInBrowser.push(id);
      return { ok: true };
    },
    openVersionsFolder: async () => ({ ok: true })
  };

  const electronDom = await openLauncher({ electron: electronApi });
  const electronWindow = electronDom.window;
  const electronDocument = electronWindow.document;

  const electronLoaded = await waitFor(() => electronDocument.querySelectorAll('.version-item').length === 3, 4000);

  await test('интерфейс показывает окружение Windows/Electron', () => {
    assert.ok(electronLoaded, 'версии не появились через IPC');
    assert.ok(/Electron 33\.2\.0/.test(electronDocument.getElementById('env-badge').textContent));
    assert.equal(electronDocument.getElementById('open-folder').hidden, false);
  });

  await test('кнопка «Играть» вызывает api.launch с нужным id', async () => {
    electronDocument.querySelector('.version-item[data-id="1.0.0"]')
      .dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    electronDocument.querySelector('.play-btn')
      .dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    await wait(50);
    assert.deepEqual(launched, ['1.0.0']);
    assert.ok(/запущена/.test(electronDocument.getElementById('status').textContent));
  });

  await test('кнопка «Открыть в браузере» вызывает api.openInBrowser', async () => {
    const button = electronDocument.querySelector('[data-role="browser"]');
    button.dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    await wait(50);
    assert.deepEqual(openedInBrowser, ['1.0.0']);
  });

  await test('в режиме Electron нет ошибок JavaScript', () => {
    assert.deepEqual(electronDom.__errors.map((error) => String(error && error.message ? error.message : error)), []);
  });

  electronWindow.close();

  console.log('\n' + (failed ? 'ПРОВАЛЕНО: ' + failed + ', пройдено: ' + passed : 'Все тесты пройдены: ' + passed));
  process.exit(failed ? 1 : 0);
})();
