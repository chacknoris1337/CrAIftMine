'use strict';

/*
 * Проверка интерфейса лаунчера версий в двух режимах:
 *   1) браузер — история версий берётся из versions/manifest.js;
 *   2) Electron — тот же интерфейс ходит через window.launcherAPI (IPC).
 *
 * Проверяем именно «версии и обновления»: номер, дату, канал, changelog,
 * предупреждение о том, что выбрана не последняя сборка, и кнопку запуска.
 *
 * Запуск: node tests/launcher-ui.js
 */

const fs = require('node:fs');
const os = require('node:os');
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
  const deadline = Date.now() + (timeoutMs || 4000);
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

const latest = manifest.versions.find((version) => version.id === manifest.latest);
const versionNumber = (dom) => {
  const node = dom.window.document.querySelector('.release-number');
  return node ? node.textContent.trim() : null;
};
const activeId = (dom) => {
  const node = dom.window.document.querySelector('.release-item.is-active');
  return node ? node.getAttribute('data-id') : null;
};

(async () => {
  console.log('Лаунчер версий в режиме браузера');

  const browserDom = await openLauncher();
  const browserWindow = browserDom.window;
  const browserDocument = browserWindow.document;

  const listLoaded = await waitFor(
    () => browserDocument.querySelectorAll('.release-item').length === manifest.versions.length
  );

  await test('список версий подгружается из versions/manifest.js', () => {
    assert.ok(listLoaded, 'версии не появились');
    assert.equal(browserDocument.querySelectorAll('.release-item').length, manifest.versions.length);
    assert.equal(browserDocument.getElementById('env-badge').textContent.trim(), 'Браузер');
    assert.ok(
      browserDocument.getElementById('latest-chip').textContent.indexOf('v' + manifest.latest) !== -1,
      'в шапке нет последней версии'
    );
    assert.ok(/версий|версия/.test(browserDocument.getElementById('version-count').textContent));
  });

  await test('в списке видны номер версии и дата в формате ДД.ММ.ГГГГ', () => {
    const dates = [...browserDocument.querySelectorAll('.release-date')].map((node) => node.textContent.trim());
    assert.equal(dates.length, manifest.versions.length);
    for (const date of dates) {
      assert.match(date, /^\d{2}\.\d{2}\.\d{4}$/, 'дата не отформатирована: ' + date);
    }
    const versions = [...browserDocument.querySelectorAll('.release-version')].map((node) => node.textContent.trim());
    assert.deepEqual(versions, manifest.versions.map((version) => 'v' + version.version));
  });

  await test('по умолчанию открыта последняя версия', () => {
    assert.equal(versionNumber(browserDom), 'v' + latest.version);
    assert.equal(activeId(browserDom), manifest.latest);
    assert.ok(browserDocument.querySelector('.latest-mark'), 'нет отметки «последняя»');
    assert.ok(
      browserDocument.querySelector('.play-btn').textContent.indexOf('v' + latest.version) !== -1,
      'в кнопке запуска нет версии'
    );
  });

  await test('карточка показывает changelog и параметры сборки', () => {
    const items = [...browserDocument.querySelectorAll('.changelog li')].map((node) => node.textContent.trim());
    assert.deepEqual(items, latest.changelog);
    const specs = browserDocument.querySelector('.specs').textContent;
    assert.ok(specs.indexOf(latest.worldSize + ' × ' + latest.worldSize) !== -1, 'нет размера мира');
    assert.ok(specs.indexOf(String(latest.buildHeight)) !== -1, 'нет лимита высоты');
    assert.ok(specs.indexOf(String(latest.reach)) !== -1, 'нет дальности');
    const contentText = browserDocument.getElementById('content').textContent;
    assert.ok(/Что нового в v/.test(contentText), 'нет блока «Что нового»');
  });

  await test('выбор старой версии показывает её изменения и предупреждение', () => {
    const old = browserDocument.querySelector('.release-item[data-id="1.0.0"]');
    old.dispatchEvent(new browserWindow.MouseEvent('click', { bubbles: true }));

    assert.equal(versionNumber(browserDom), 'v1.0.0');
    assert.equal(activeId(browserDom), '1.0.0');

    const notice = browserDocument.querySelector('.notice');
    assert.ok(notice, 'нет предупреждения об обновлении');
    assert.ok(notice.textContent.indexOf('не последняя') !== -1 || notice.textContent.indexOf('не последняя версия') !== -1);
    assert.ok(notice.textContent.indexOf('v' + manifest.latest) !== -1, 'в предупреждении нет актуальной версии');

    const flag = browserDocument.querySelector('.release-flag');
    assert.ok(flag.classList.contains('is-old'));
    assert.ok(flag.textContent.indexOf('не последняя') !== -1);

    const changelog = browserDocument.querySelector('.changelog').textContent;
    assert.ok(changelog.indexOf('Автосохранение') !== -1, 'в changelog 1.0.0 нет сохранений');
  });

  await test('кнопка «К последней» возвращает на актуальную версию', () => {
    const button = browserDocument.querySelector('[data-role="latest"]');
    assert.ok(button, 'нет кнопки перехода к последней версии');
    button.dispatchEvent(new browserWindow.MouseEvent('click', { bubbles: true }));
    assert.equal(versionNumber(browserDom), 'v' + latest.version);
    assert.equal(activeId(browserDom), manifest.latest);
    assert.equal(browserDocument.querySelector('.notice'), null);
  });

  await test('стрелки выбирают версии по истории', () => {
    const at = (index) => 'v' + manifest.versions[index].version;
    browserDocument.dispatchEvent(new browserWindow.KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
    assert.equal(versionNumber(browserDom), at(1));
    browserDocument.dispatchEvent(new browserWindow.KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
    assert.equal(versionNumber(browserDom), at(2));
    browserDocument.dispatchEvent(new browserWindow.KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true }));
    assert.equal(versionNumber(browserDom), at(1));

    // возвращаем актуальную версию, дальше её проверяют другие тесты
    browserDocument.querySelector('[data-role="latest"]')
      .dispatchEvent(new browserWindow.MouseEvent('click', { bubbles: true }));
    assert.equal(versionNumber(browserDom), at(0));
  });

  await test('в карточке видны природа и Стивы последнего обновления', () => {
    const specs = browserDocument.querySelector('.specs').textContent;
    assert.ok(specs.indexOf('деревья') !== -1, 'нет деревьев в карточке');
    assert.ok(specs.indexOf('пещеры') !== -1, 'нет пещер в карточке');
    assert.ok(specs.indexOf('ключ G') !== -1, 'нет строки про Стивов');
    const keys = browserDocument.querySelector('.keys').textContent;
    assert.ok(keys.indexOf('G') !== -1, 'в управлении нет клавиши G');
  });

  await test('в карточке видны рельеф, число блоков и хотбар', () => {
    const specs = browserDocument.querySelector('.specs').textContent;
    assert.ok(specs.indexOf('холмы до ' + latest.hills) !== -1, 'нет строки про рельеф');
    assert.ok(specs.indexOf(String(latest.blocks)) !== -1, 'нет числа блоков');
    const keys = browserDocument.querySelector('.keys').textContent;
    assert.ok(keys.indexOf('1–7') !== -1, 'в управлении нет выбора блока');
    const rules = browserDocument.querySelector('.rules').textContent;
    assert.ok(rules.indexOf('хотбаре') !== -1, 'нет пояснения про выбранный блок');
  });

  await test('в карточке есть управление и правило блоков', () => {
    const text = browserDocument.getElementById('content').textContent;
    assert.ok(text.indexOf('Управление') !== -1);
    assert.ok(text.indexOf('ПКМ') !== -1);
    assert.ok(text.indexOf('на уровне травы') !== -1);
    assert.ok(text.indexOf('Файл версии') !== -1);
  });

  await test('ошибок JavaScript в лаунчере нет', () => {
    assert.deepEqual(browserDom.__errors.map((error) => String(error && error.message ? error.message : error)), []);
  });

  browserWindow.close();

  console.log('\nЛаунчер без versions/manifest.js (встроенная копия)');

  // Копируем только сам лаунчер: по относительным путям манифеста ничего нет,
  // поэтому список версий должен прийти из встроенного блока в index.html.
  const isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craiftmine-launcher-'));
  for (const file of ['index.html', 'style.css', 'launcher.js']) {
    fs.copyFileSync(path.join(ROOT, 'launcher/ui', file), path.join(isolatedDir, file));
  }

  const isolatedDom = await JSDOM.fromFile(path.join(isolatedDir, 'index.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: new VirtualConsole()
  });
  const isolatedDocument = isolatedDom.window.document;
  const isolatedLoaded = await waitFor(
    () => isolatedDocument.querySelectorAll('.release-item').length === manifest.versions.length,
    6000
  );

  await test('без versions/manifest.js список берётся из встроенной копии', () => {
    assert.ok(isolatedLoaded, 'версии не появились без манифеста');
    assert.equal(isolatedDocument.querySelectorAll('.release-item').length, manifest.versions.length);
    const note = isolatedDocument.getElementById('fallback-note');
    assert.equal(note.hidden, false, 'нет пояснения, что показана встроенная копия');
    assert.ok(note.textContent.indexOf('versions/manifest.js') !== -1);
    assert.equal(isolatedDocument.querySelector('.release-number').textContent.trim(), 'v' + manifest.latest);
  });

  await test('с встроенной копией можно выбрать версию и открыть карточку', () => {
    isolatedDocument.querySelector('.release-item[data-id="0.3.0"]')
      .dispatchEvent(new isolatedDom.window.MouseEvent('click', { bubbles: true }));
    assert.equal(isolatedDocument.querySelector('.release-number').textContent.trim(), 'v0.3.0');
    assert.ok(isolatedDocument.querySelector('.notice'), 'нет предупреждения о старой версии');
  });

  isolatedDom.window.close();
  fs.rmSync(isolatedDir, { recursive: true, force: true });

  console.log('\nЛаунчер версий в режиме Electron (IPC-заглушка)');

  const launched = [];
  const openedInBrowser = [];
  let folderOpened = 0;
  const electronApi = {
    getVersions: async () => manifest,
    getInfo: async () => ({ version: '1.2.0', electron: '33.2.0', chrome: '130', platform: 'win32' }),
    launch: async (id) => {
      launched.push(id);
      return { ok: true };
    },
    openInBrowser: async (id) => {
      openedInBrowser.push(id);
      return { ok: true };
    },
    openVersionsFolder: async () => {
      folderOpened++;
      return { ok: true };
    }
  };

  const electronDom = await openLauncher({ electron: electronApi });
  const electronWindow = electronDom.window;
  const electronDocument = electronWindow.document;

  const electronLoaded = await waitFor(
    () => electronDocument.querySelectorAll('.release-item').length === manifest.versions.length
  );

  await test('интерфейс показывает окружение Windows/Electron', () => {
    assert.ok(electronLoaded, 'версии не появились через IPC');
    assert.ok(/Electron 33\.2\.0/.test(electronDocument.getElementById('env-badge').textContent));
    assert.equal(electronDocument.getElementById('open-folder').hidden, false);
    assert.equal(versionNumber(electronDom), 'v' + latest.version);
  });

  await test('кнопка «Запустить» передаёт выбранную версию в api.launch', async () => {
    electronDocument.querySelector('.release-item[data-id="1.1.0"]')
      .dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    electronDocument.querySelector('.play-btn')
      .dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    await wait(60);
    assert.deepEqual(launched, ['1.1.0']);
    assert.ok(/запущена/.test(electronDocument.getElementById('status').textContent));
  });

  await test('Enter на кнопке запуска не дублирует запуск', async () => {
    const play = electronDocument.querySelector('.play-btn');
    play.dispatchEvent(new electronWindow.KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
    await wait(40);
    assert.deepEqual(launched, ['1.1.0']);
  });

  await test('кнопка «Открыть в браузере» передаёт ту же версию', async () => {
    electronDocument.querySelector('[data-role="browser"]')
      .dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    await wait(60);
    assert.deepEqual(openedInBrowser, ['1.1.0']);
  });

  await test('кнопка «Открыть папку версий» работает', async () => {
    electronDocument.getElementById('open-folder')
      .dispatchEvent(new electronWindow.MouseEvent('click', { bubbles: true }));
    await wait(60);
    assert.equal(folderOpened, 1);
  });

  await test('в режиме Electron нет ошибок JavaScript', () => {
    assert.deepEqual(electronDom.__errors.map((error) => String(error && error.message ? error.message : error)), []);
  });

  electronWindow.close();

  const brokenElectron = await openLauncher({
    electron: {
      getVersions: async () => { throw new Error('IPC недоступен'); },
      getInfo: async () => ({ version: '1.2.0', electron: '33.2.0', chrome: '130', platform: 'win32' }),
      launch: async () => ({ ok: true }),
      openInBrowser: async () => ({ ok: true }),
      openVersionsFolder: async () => ({ ok: true })
    }
  });
  const brokenDocument = brokenElectron.window.document;
  const brokenLoaded = await waitFor(
    () => brokenDocument.querySelectorAll('.release-item').length === manifest.versions.length
  );

  await test('если IPC не отдал версии, Electron-лаунчер использует встроенную копию', () => {
    assert.ok(brokenLoaded, 'версии не появились при ошибке IPC');
    assert.equal(brokenDocument.getElementById('fallback-note').hidden, false);
    assert.equal(brokenDocument.querySelector('.release-number').textContent.trim(), 'v' + manifest.latest);
  });

  brokenElectron.window.close();

  console.log('\n' + (failed ? 'ПРОВАЛЕНО: ' + failed + ', пройдено: ' + passed : 'Все тесты пройдены: ' + passed));
  process.exit(failed ? 1 : 0);
})();
