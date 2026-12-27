'use strict';

/*
 * Проверка реальных страниц версий: открываем versions/<id>/index.html из файла,
 * как это сделает пользователь (file://), и убеждаемся, что движок стартует,
 * мир создаётся с нужным размером и никакой «фатальной» панели нет.
 *
 * WebGL и захват курсора подменяются заглушками — в Node нет ни GPU, ни курсора.
 * Запуск: node tests/pages-boot.js
 */

const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');
const THREE = require('three');

const ROOT = path.resolve(__dirname, '..');
const manifest = require('../versions/manifest.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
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
    await wait(25);
  }
  return false;
}

function bootPage(entry) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => {
    if (!/Not implemented/.test(String(error && error.message))) errors.push(error);
  });

  const fake2d = {
    fillStyle: '#000',
    fillRect() {},
    clearRect() {}
  };

  const dom = new JSDOM('', { url: 'about:blank' }); // только чтобы взять классы
  dom.window.close();

  return new Promise((resolve, reject) => {
    let jsdom;
    JSDOM.fromFile(path.join(ROOT, entry), {
      runScripts: 'dangerously',
      resources: 'usable',
      pretendToBeVisual: true,
      virtualConsole,
      beforeParse(window) {
        window.HTMLCanvasElement.prototype.getContext = function (type) {
          return type === '2d' ? fake2d : null;
        };

        // трёхмерный рендерер подменяем в момент, когда движок впервые читает THREE
        let threeRef = null;
        Object.defineProperty(window, 'THREE', {
          configurable: true,
          get() {
            if (threeRef && !threeRef.__stubbed) {
              threeRef.__stubbed = true;
              class FakeRenderer {
                constructor() {
                  this.domElement = window.document.createElement('canvas');
                  this.domElement.width = 800;
                  this.domElement.height = 600;
                  this.outputEncoding = 0;
                  this.info = { render: { calls: 0, triangles: 0 } };
                  this.renders = 0;
                }

                setPixelRatio() {}

                setSize() {}

                render() {
                  this.renders++;
                }
              }
              threeRef.WebGLRenderer = FakeRenderer;
            }
            return threeRef;
          },
          set(value) {
            threeRef = value;
          }
        });

        let locked = null;
        Object.defineProperty(window.document, 'pointerLockElement', {
          configurable: true,
          get() {
            return locked;
          }
        });
        window.HTMLElement.prototype.requestPointerLock = function () {
          locked = this;
          window.document.dispatchEvent(new window.Event('pointerlockchange'));
        };

        window.addEventListener('error', (event) => {
          errors.push(event.error || new Error(String(event.message)));
        });
      }
    }).then((instance) => {
      jsdom = instance;
      jsdom.__errors = errors;
      resolve(jsdom);
    }).catch(reject);
  });
}

async function checkVersion(version) {
  const dom = await bootPage(version.entry);
  const window = dom.window;
  const document = window.document;

  const booted = await waitFor(() => !!window.craiftmine, 5000);
  const fatal = document.querySelector('.mc-fatal');
  if (fatal) throw new Error('страница показала ошибку: ' + fatal.textContent);
  if (!booted) throw new Error('движок не запустился за 5 секунд');

  const game = window.craiftmine;
  const label = 'v' + version.version;
  assert.equal(game.config.id, version.id, 'id версии в config.js не совпадает с манифестом');
  assert.equal(game.world.size, version.worldSize, 'размер мира не совпадает');
  assert.equal(game.config.buildHeight, version.buildHeight, 'лимит высоты не совпадает');
  assert.equal(game.config.reach, version.reach, 'дальность не совпадает');
  assert.ok(game.world.count() > 0, 'мир пуст');
  assert.ok(document.querySelector('canvas.mc-canvas'), 'нет игрового canvas');
  assert.ok(document.querySelector('.mc-overlay'), 'нет стартового оверлея');
  assert.ok(document.title.indexOf(label) !== -1, 'в title нет версии ' + label + ': ' + document.title);
  assert.equal(game.config.canPlace, version.canPlace, 'canPlace не совпадает с манифестом');
  assert.equal(game.config.canFly, version.canFly, 'canFly не совпадает с манифестом');
  assert.equal(game.config.sounds, version.sounds, 'sounds не совпадает с манифестом');
  assert.equal(game.config.debugPanel, version.debug, 'debugPanel не совпадает с манифестом');
  assert.equal(game.config.saveSlot !== null, version.saves, 'сохранения не совпадают с манифестом');
  assert.equal(game.config.highlight, version.highlight, 'highlight не совпадает с манифестом');
  assert.equal(game.config.rulePanel, version.rulePanel, 'rulePanel не совпадает с манифестом');
  assert.equal(!!document.querySelector('.mc-rule'), version.rulePanel, 'панель правила не совпадает с манифестом');
  assert.equal(game.config.hills, version.hills, 'hills не совпадает с манифестом');
  assert.equal(game.world.hills, version.hills, 'рельеф мира не совпадает с манифестом');
  assert.equal(game.config.hotbar, version.hotbar, 'hotbar не совпадает с манифестом');
  assert.equal(game.config.trees, version.trees, 'trees не совпадает с манифестом');
  assert.equal(game.config.caves, version.caves, 'caves не совпадает с манифестом');
  assert.equal(game.config.mobs, version.mobs, 'mobs не совпадает с манифестом');
  assert.equal(game.world.trees, version.trees, 'деревья в мире не совпадают с манифестом');
  assert.equal(game.world.caves, version.caves, 'пещеры в мире не совпадают с манифестом');
  if (version.mobs) {
    assert.equal(typeof game.spawnSteve, 'function', 'в версии с мобами нет spawnSteve');
    const steve = game.spawnSteve();
    assert.ok(steve && steve.group, 'Стив не создался');
    assert.equal(game.mobs.length, 1, 'Стив не попал в список мобов');
  }
  assert.equal(!!document.querySelector('.mc-hotbar'), version.hotbar, 'хотбар не совпадает с манифестом');
  if (version.hotbar) {
    const slots = document.querySelectorAll('.mc-hotbar .mc-slot');
    assert.equal(slots.length, version.blocks + 1, 'в хотбаре должно быть «Авто» + ' + version.blocks + ' блоков');
  }
  if (version.hills) {
    const heights = new Set();
    for (let x = game.world.minX; x <= game.world.maxX; x += 8) {
      for (let z = game.world.minZ; z <= game.world.maxZ; z += 8) heights.add(game.world.surfaceAt(x, z));
    }
    assert.ok(heights.size > 1, 'мир версии ' + version.id + ' должен быть холмистым');
  }

  await wait(120);
  assert.ok(game.renderer.renders > 0, 'рендерер не отрисовал ни одного кадра');

  // клик по «Играть» должен скрыть оверлей и запустить игру
  const play = document.querySelector('[data-action="play"]');
  assert.ok(play, 'нет кнопки «Играть»');
  play.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(100);
  assert.ok(document.pointerLockElement, 'курсор не захватился');
  const overlay = document.querySelectorAll('.mc-overlay')[0];
  assert.ok(overlay.classList.contains('is-hidden'), 'оверлей не скрылся после старта');

  assert.deepEqual(dom.__errors.map((error) => String(error && error.message ? error.message : error)), []);
  window.close();
}

(async () => {
  console.log('Запуск реальных страниц версий');

  for (const version of manifest.versions) {
    let name = 'v' + version.version + ' — ' + version.title;
    try {
      await checkVersion(version);
      passed++;
      console.log('  ok  ' + name);
    } catch (error) {
      failed++;
      console.log('  FAIL ' + name);
      console.log('       ' + (error && error.message ? error.message : error));
    }
  }

  test('манифест описывает всю историю версий', () => {
    assert.equal(manifest.versions.length, 8);
    assert.equal(manifest.versions[0].id, manifest.latest);
    assert.deepEqual(
      manifest.versions.map((version) => version.id),
      ['1.4.0', '1.3.0', '1.2.0', '1.1.0', '1.0.0', '0.3.0', '0.2.0', '0.1.0']
    );
    for (const version of manifest.versions) {
      assert.ok(version.title && version.title.length > 3, 'у обновления нет названия: ' + version.id);
    }
  });

  console.log('\n' + (failed ? 'ПРОВАЛЕНО: ' + failed + ', пройдено: ' + passed : 'Все страницы запустились: ' + passed));
  process.exit(failed ? 1 : 0);
})();
