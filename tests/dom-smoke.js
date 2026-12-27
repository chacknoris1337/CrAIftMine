'use strict';

/*
 * Дымовой тест движка в jsdom: реально запускаем shared/engine.js, подменяя только
 * WebGL-рендерер (в Node нет GPU) и захват курсора. Проверяем:
 *   • старт игры и отрисовку кадров;
 *   • ходьбу и гравитацию;
 *   • ломание левой кнопкой, постановку правой;
 *   • правило «на уровне травы — трава, иначе камень»;
 *   • сохранение/загрузку мира;
 *   • паузу, полёт, отладку;
 *   • что в версии 0.1.0 поставить блок нельзя.
 *
 * Запуск: node tests/dom-smoke.js
 */

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const THREE = require('three');

const { BLOCK } = require('../shared/world.js');

const ROOT = path.resolve(__dirname, '..');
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

function readScript(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

/** Поднимает отдельное окно jsdom с запущенным движком и возвращает удобные ручки. */
function createHarness(config, options) {
  const opts = options || {};
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
    url: 'http://localhost/versions/test/index.html',
    pretendToBeVisual: true,
    runScripts: 'outside-only'
  });
  const window = dom.window;
  const errors = [];

  window.addEventListener('error', (event) => {
    errors.push(event.error || new Error(String(event.message)));
  });

  // canvas 2d нужен только для процедурного атласа текстур
  window.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type !== '2d') return null;
    return {
      fillStyle: '#000000',
      fillRect() {},
      clearRect() {}
    };
  };

  // WebGL в Node недоступен — подменяем рендерер, интерфейс оставляем тем же
  const renderState = { renders: 0, size: null };
  class FakeWebGLRenderer {
    constructor() {
      this.domElement = window.document.createElement('canvas');
      this.domElement.width = 800;
      this.domElement.height = 600;
      this.outputEncoding = 0;
      this.info = { render: { calls: 0, triangles: 0 } };
    }

    setPixelRatio() {}

    setSize(width, height) {
      renderState.size = [width, height];
    }

    render() {
      renderState.renders++;
    }
  }
  THREE.WebGLRenderer = FakeWebGLRenderer;
  window.THREE = THREE;

  // кадры крутим руками, чтобы тест был детерминированным
  let frameQueue = [];
  window.requestAnimationFrame = (callback) => {
    frameQueue.push(callback);
    return frameQueue.length;
  };
  window.cancelAnimationFrame = () => {};

  // захват курсора
  const lock = { element: null };
  window.HTMLElement.prototype.requestPointerLock = function () {
    if (opts.failPointerLock) throw new Error('Pointer lock is not allowed here');
    lock.element = this;
    window.document.dispatchEvent(new window.Event('pointerlockchange'));
  };
  Object.defineProperty(window.document, 'pointerLockElement', {
    configurable: true,
    get() {
      return lock.element;
    }
  });

  window.eval(readScript('shared/world.js'));
  window.eval(readScript('shared/mesher.js'));
  window.eval(readScript('shared/engine.js'));

  const game = window.CrAIftMine.start(
    Object.assign(
      {
        id: 'test',
        version: 'v-test',
        name: 'CrAIftMine',
        tagline: 'тест',
        worldSize: 48,
        stoneDepth: 2,
        buildHeight: 16,
        canPlace: true,
        canBreak: true,
        canFly: true,
        sounds: false,
        saveSlot: null
      },
      config
    )
  );

  let clock = 1000;
  function frames(count, dtMs) {
    const step = dtMs === undefined ? 16 : dtMs;
    for (let i = 0; i < count; i++) {
      clock += step;
      const queue = frameQueue;
      frameQueue = [];
      for (const callback of queue) callback(clock);
    }
  }

  const document = window.document;
  const canvas = game ? game.renderer.domElement : document.querySelector('canvas');

  function click(selector) {
    const element = document.querySelector(selector);
    assert.ok(element, 'нет элемента ' + selector);
    element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  }

  function mouseDown(button) {
    canvas.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, button }));
  }

  function mouseUp(button) {
    window.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true, button }));
  }

  function key(code) {
    document.dispatchEvent(new window.KeyboardEvent('keydown', { code, bubbles: true }));
    document.dispatchEvent(new window.KeyboardEvent('keyup', { code, bubbles: true }));
  }

  function unlock() {
    lock.element = null;
    document.dispatchEvent(new window.Event('pointerlockchange'));
  }

  return { dom, window, document, game, canvas, errors, renderState, frames, click, mouseDown, mouseUp, key, unlock, lock };
}

function faceDown(harness, pitch) {
  harness.game.player.pitch = pitch === undefined ? -1.5 : pitch;
}

/* ------------------------------------------------------- основной прогон */

console.log('Дымовой тест движка (jsdom)');

const harness = createHarness({ saveSlot: 'craiftmine-test-save' });
const game = harness.game;
const world = game.world;
const player = game.player;

test('игра запускается и создаёт мир, камеру и меши', () => {
  assert.ok(game, 'start() вернул null');
  assert.equal(typeof game.world.get, 'function');
  assert.ok(world.count() > 0);
  assert.ok(harness.document.querySelector('canvas.mc-canvas'), 'нет canvas');
  assert.ok(harness.document.querySelector('.mc-overlay'), 'нет стартового оверлея');
  harness.frames(3);
  assert.ok(harness.renderState.renders >= 3, 'рендерер не вызывался');
  assert.ok(game.scene.children.length > 3);
});

test('стартовый оверлей скрывается после клика «Играть»', () => {
  harness.click('[data-action="play"]');
  harness.frames(5);
  const startOverlay = harness.document.querySelectorAll('.mc-overlay')[0];
  assert.ok(startOverlay.classList.contains('is-hidden'), 'стартовый оверлей не скрылся');
});

test('игрок стоит на траве, гравитация не проваливает его вниз', () => {
  harness.frames(30);
  assert.ok(Math.abs(player.y - 1) < 0.05, 'игрок не на уровне травы: y=' + player.y);
  assert.equal(player.onGround, true);
});

test('WASD двигает игрока вперёд', () => {
  const startZ = player.z;
  harness.document.dispatchEvent(new harness.window.KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
  harness.frames(30);
  harness.document.dispatchEvent(new harness.window.KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
  assert.ok(player.z < startZ - 0.5, 'игрок не сдвинулся: z=' + player.z);
  harness.frames(5);
});

test('прыжок поднимает игрока', () => {
  harness.frames(20);
  const groundY = player.y;
  harness.document.dispatchEvent(new harness.window.KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
  harness.document.dispatchEvent(new harness.window.KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
  harness.frames(8);
  assert.ok(player.y > groundY + 0.3, 'прыжок не сработал: y=' + player.y);
  harness.frames(50);
});

test('левая кнопка ломает блок под прицелом', () => {
  // вернулись примерно в центр и смотрим вниз
  player.x = 0.5;
  player.z = 0.5;
  player.y = 1;
  player.vy = 0;
  faceDown(harness);
  harness.frames(2);

  const target = world.raycast(
    { x: game.camera.position.x, y: game.camera.position.y, z: game.camera.position.z },
    { x: 0, y: -1, z: 0 },
    6
  );
  assert.ok(target, 'под игроком нет блока');
  const broken = { x: target.x, y: target.y, z: target.z };
  assert.notEqual(world.get(broken.x, broken.y, broken.z), BLOCK.AIR);

  harness.mouseDown(0);
  harness.frames(2);
  harness.mouseUp(0);
  assert.equal(world.get(broken.x, broken.y, broken.z), BLOCK.AIR, 'блок не сломался');
});

test('правая кнопка ставит траву на уровень травы', () => {
  // летаем над дыркой, чтобы блок не оказался внутри игрока
  player.flying = true;
  player.x = 0.5;
  player.y = 3;
  player.z = 0.5;
  player.vy = 0;
  faceDown(harness);
  harness.frames(2);

  harness.mouseDown(2);
  harness.frames(2);
  harness.mouseUp(2);

  assert.equal(world.get(0, 0, 0), BLOCK.GRASS, 'на уровне травы должен появиться блок травы');
});

test('правая кнопка ставит камень выше уровня травы', () => {
  faceDown(harness);
  harness.frames(2);
  harness.mouseDown(2);
  harness.frames(2);
  harness.mouseUp(2);

  assert.equal(world.get(0, 1, 0), BLOCK.STONE, 'выше уровня травы должен появиться камень');
});

test('постройка выше травы — тоже камень', () => {
  faceDown(harness);
  harness.frames(2);
  harness.mouseDown(2);
  harness.frames(2);
  harness.mouseUp(2);

  assert.equal(world.get(0, 2, 0), BLOCK.STONE);
});

test('нельзя поставить блок внутрь себя', () => {
  player.y = 1;
  player.vy = 0;
  faceDown(harness);
  harness.frames(2);
  const before = world.count();
  harness.mouseDown(2);
  harness.frames(2);
  harness.mouseUp(2);
  assert.equal(world.count(), before, 'блок поставился в игрока');
});

test('сохранение и загрузка мира', () => {
  harness.mouseDown(0); // ломаем то, что перед нами
  harness.frames(2);
  harness.mouseUp(0);

  game.save();
  const raw = harness.window.localStorage.getItem('craiftmine-test-save');
  assert.ok(raw, 'сохранение не записалось в localStorage');
  const parsed = JSON.parse(raw);
  assert.equal(parsed.format, 'craiftmine-world');
  assert.ok(parsed.diff.length > 0);

  const savedGrass = world.get(0, 0, 0);
  const savedStone = world.get(0, 1, 0);

  // «портим» мир и загружаем сохранение
  world.set(0, 0, 0, BLOCK.AIR);
  world.set(0, 1, 0, BLOCK.AIR);
  game.rebuild();
  harness.frames(2);
  assert.equal(world.get(0, 1, 0), BLOCK.AIR);

  assert.equal(game.load(), true, 'загрузка не удалась');
  game.rebuild();
  harness.frames(2);
  assert.equal(world.get(0, 0, 0), savedGrass);
  assert.equal(world.get(0, 1, 0), savedStone);
});

test('F3 включает отладочную панель', () => {
  const debug = harness.document.querySelector('.mc-debug');
  assert.ok(debug.classList.contains('is-hidden'));
  harness.key('F3');
  assert.equal(debug.classList.contains('is-hidden'), false);
  harness.frames(2);
  harness.key('F3');
  assert.equal(debug.classList.contains('is-hidden'), true);
});

test('F включает и выключает полёт', () => {
  const before = player.flying;
  harness.key('KeyF');
  assert.equal(player.flying, !before);
  harness.key('KeyF');
  assert.equal(player.flying, before);
});

test('Escape (выход из pointer lock) ставит игру на паузу', () => {
  harness.frames(2);
  harness.unlock();
  harness.frames(2);
  const pauseOverlay = harness.document.querySelectorAll('.mc-overlay')[1];
  assert.equal(pauseOverlay.classList.contains('is-hidden'), false, 'пауза не показалась');
});

test('в игре не было ошибок JavaScript', () => {
  assert.deepEqual(harness.errors.map((error) => String(error && error.message ? error.message : error)), []);
});

/* ------------------------------------------- хотбар и новые блоки (1.3.0) */

console.log('\nХотбар и новые блоки');

const craft = createHarness({
  id: '1.3.0',
  version: 'v1.3.0',
  worldSize: 48,
  hills: 3,
  dirtDepth: 2,
  stoneDepth: 6,
  buildHeight: 24,
  hotbar: true
});
craft.frames(5);
craft.click('[data-action="play"]');
craft.frames(6);

function faceDownAgain(harness) {
  harness.game.player.flying = true;
  harness.game.player.vx = 0;
  harness.game.player.vy = 0;
  harness.game.player.vz = 0;
  harness.game.player.pitch = -Math.PI / 2 + 0.02;
  harness.game.player.yaw = 0;
  harness.frames(3);
}

test('в версии 1.3.0 есть хотбар из семи слотов', () => {
  const slots = craft.document.querySelectorAll('.mc-hotbar .mc-slot');
  assert.equal(slots.length, 7, 'слотов должно быть семь: «Авто» + шесть блоков');
  assert.equal(slots[0].getAttribute('data-block'), 'auto');
  const names = [...slots].map((slot) => slot.querySelector('.mc-slot-name').textContent);
  assert.deepEqual(names, ['Авто', 'Трава', 'Камень', 'Булыжник', 'Доски', 'Кирпичи', 'Шерсть']);
  assert.ok(slots[0].classList.contains('is-active'), 'по умолчанию выбран «Авто»');
});

test('клавиши 1–7 выбирают блок', () => {
  craft.key('Digit5');
  assert.equal(craft.game.selectedBlock(), 'planks');
  const active = craft.document.querySelector('.mc-slot.is-active');
  assert.equal(active.getAttribute('data-block'), 'planks', 'подсветка не переехала');
  craft.key('Digit7');
  assert.equal(craft.game.selectedBlock(), 'wool');
});

test('выбранный блок ставится вместо камня по умолчанию', () => {
  craft.key('Digit7');
  craft.game.player.flying = true;
  craft.game.player.x = 0.5;
  craft.game.player.y = 6;
  craft.game.player.z = 0.5;
  faceDownAgain(craft);
  craft.mouseDown(2);
  craft.frames(3);
  craft.mouseUp(2);

  const world = craft.game.world;
  const surface = world.surfaceAt(0, 0);
  assert.equal(world.get(0, surface + 1, 0), BLOCK.WOOL, 'должна появиться шерсть');
});

test('выбор «Авто» возвращает правило травы', () => {
  craft.key('Digit1');
  assert.equal(craft.game.selectedBlock(), 'auto');

  const world = craft.game.world;
  world.set(0, world.surfaceAt(0, 0) + 1, 0, BLOCK.AIR);
  craft.game.rebuild();
  faceDownAgain(craft);
  craft.mouseDown(2);
  craft.frames(3);
  craft.mouseUp(2);
  assert.equal(world.get(0, world.surfaceAt(0, 0) + 1, 0), BLOCK.STONE, 'над поверхностью снова камень');
});

test('колесо мыши переключает слот', () => {
  craft.key('Digit1');
  const before = craft.game.selectedBlock();
  craft.game.renderer.domElement.dispatchEvent(new craft.window.WheelEvent('wheel', { deltaY: 120, bubbles: true }));
  craft.frames(2);
  assert.notEqual(craft.game.selectedBlock(), before, 'колесо не сменило блок');
});

test('мир версии 1.3.0 холмистый', () => {
  const world = craft.game.world;
  const heights = new Set();
  for (let x = world.minX; x <= world.maxX; x += 4) {
    for (let z = world.minZ; z <= world.maxZ; z += 4) heights.add(world.surfaceAt(x, z));
  }
  assert.ok(heights.size >= 2, 'рельеф должен быть неровным');
  for (const height of heights) {
    assert.ok(height <= world.grassLevel + world.hills, 'холм выше лимита');
  }
});

test('в хотбарной версии нет ошибок JavaScript', () => {
  assert.deepEqual(craft.errors.map((error) => String(error && error.message ? error.message : error)), []);
});

/* ------------------------------------------------------------- Стивы */

console.log('\nСтивы (мобы)');

const life = createHarness({
  id: '1.4.0',
  version: 'v1.4.0',
  worldSize: 48,
  hills: 2,
  dirtDepth: 2,
  stoneDepth: 10,
  buildHeight: 26,
  trees: true,
  caves: 40,
  mobs: true,
  hotbar: true
});
life.frames(5);
life.click('[data-action="play"]');
life.frames(6);

function steveColors(steve) {
  const colors = new Set();
  steve.group.traverse((node) => {
    if (node.material && node.material.color) colors.add(node.material.color.getHexString());
  });
  return colors;
}

test('клавиша G спавнит Стива в голубой майке, синих штанах и коричневых ботинках', () => {
  assert.equal(life.game.mobs.length, 0);
  life.key('KeyG');
  assert.equal(life.game.mobs.length, 1, 'Стив не заспавнился');

  const steve = life.game.mobs[0];
  const colors = steveColors(steve);
  assert.ok(colors.has('4aa3df'), 'нет голубой майки');
  assert.ok(colors.has('2e4f9e'), 'нет синих штанов');
  assert.ok(colors.has('6b4a2f'), 'нет коричневых ботинок');
  assert.ok(colors.has('d9a06a'), 'нет кожи (голова и руки)');
  assert.ok(life.game.scene.children.indexOf(steve.group) !== -1, 'Стив не добавлен в сцену');
  assert.ok(steve.group.position.distanceTo(life.game.camera.position) > 1, 'Стив не должен появляться в игроке');

  // модель собрана без дыр: ноги стоят на земле, рост — как у игрока
  const box = new life.window.THREE.Box3().setFromObject(steve.group);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(box.min.y - steve.group.position.y) < 0.06, 'Стив висит в воздухе или утоплен в землю');
  assert.ok(height > 1.6 && height < 2.1, 'рост Стива вне разумных пределов: ' + height.toFixed(2));
  // AABB зависит от поворота, поэтому смотрим больший из горизонтальных размеров
  const footprint = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  assert.ok(footprint > 0.6, 'Стив слишком узкий: ' + footprint.toFixed(2));
});

test('Стивы бегут в случайную сторону и машут руками, ногами и головой', () => {
  life.key('KeyG');
  life.key('KeyG');
  assert.equal(life.game.mobs.length, 3);

  const steve = life.game.mobs[0];
  const start = { x: steve.x, z: steve.z };
  const before = {
    leg: steve.legLeft.rotation.x,
    arm: steve.armRight.rotation.x,
    head: steve.head.rotation.y
  };

  life.frames(40);

  const moved = Math.abs(steve.x - start.x) + Math.abs(steve.z - start.z);
  assert.ok(moved > 0.2, 'Стив должен куда-то бежать, сдвиг ' + moved.toFixed(3));
  assert.notEqual(steve.legLeft.rotation.x, before.leg, 'ноги не двигаются');
  assert.notEqual(steve.armRight.rotation.x, before.arm, 'руки не двигаются');
  assert.notEqual(steve.head.rotation.y, before.head, 'голова не двигается');
  assert.ok(Math.abs(steve.legLeft.rotation.x) <= 1, 'нога вращается вокруг бедра');
});

test('Стивы идут по рельефу и остаются в границах мира', () => {
  const world = life.game.world;
  for (let i = 0; i < 120; i++) {
    life.frames(2);
    for (const steve of life.game.mobs) {
      assert.ok(steve.x > world.minX && steve.x < world.maxX + 1, 'Стив вышел за границу по X');
      assert.ok(steve.z > world.minZ && steve.z < world.maxZ + 1, 'Стив вышел за границу по Z');
      assert.ok(steve.y >= world.minY && steve.y <= world.maxY, 'Стив улетел по высоте');
    }
  }
});

test('Стивы не спавнятся в версиях без флага mobs', () => {
  harness.key('KeyG');
  assert.equal(harness.game.mobs.length, 0, 'G не должен спавнить Стивов в старых версиях');
});

test('в версии с мобами нет ошибок JavaScript', () => {
  assert.deepEqual(life.errors.map((error) => String(error && error.message ? error.message : error)), []);
});

/* --------------------------------------------------- прототип 0.1.0 */

console.log('\nВерсия-прототип (постройка отключена)');

const proto = createHarness({
  id: '0.1.0',
  version: 'v0.1.0',
  worldSize: 32,
  stoneDepth: 2,
  canPlace: false,
  canFly: false,
  highlight: false,
  rulePanel: false,
  debugPanel: false
});
proto.frames(5);
proto.click('[data-action="play"]');
proto.frames(10);

test('в прототипе правая кнопка не ставит блоки', () => {
  proto.game.player.pitch = -1.5;
  proto.frames(2);
  const before = proto.game.world.count();
  proto.mouseDown(2);
  proto.frames(3);
  proto.mouseUp(2);
  assert.equal(proto.game.world.count(), before);
  const toast = proto.document.querySelector('.mc-toast');
  assert.ok(toast && toast.textContent.indexOf('нельзя') !== -1, 'нет подсказки про недоступную постройку');
});

test('в прототипе ломать всё ещё можно', () => {
  proto.frames(2);
  const target = proto.game.world.raycast(
    { x: proto.game.camera.position.x, y: proto.game.camera.position.y, z: proto.game.camera.position.z },
    { x: 0, y: -1, z: 0 },
    6
  );
  assert.ok(target);
  proto.mouseDown(0);
  proto.frames(2);
  proto.mouseUp(0);
  assert.equal(proto.game.world.get(target.x, target.y, target.z), BLOCK.AIR);
});

test('в прототипе нет панели правила и отладки', () => {
  assert.equal(proto.document.querySelector('.mc-rule'), null, 'панель правила не должна создаваться');
  const debug = proto.document.querySelector('.mc-debug');
  assert.ok(debug.classList.contains('is-hidden'));
  proto.key('F3');
  assert.ok(debug.classList.contains('is-hidden'), 'F3 не должен включать отладку в 0.1.0');
});

test('прототип работает без ошибок', () => {
  assert.deepEqual(proto.errors.map((error) => String(error && error.message ? error.message : error)), []);
});

/* ------------------------------------------- без захвата курсора (iframe) */

console.log('\nБез pointer lock (как в iframe-превью)');

const noLock = createHarness({ sounds: false, canFly: false }, { failPointerLock: true });
noLock.frames(5);
noLock.click('[data-action="play"]');
noLock.frames(10);

test('игра запускается, даже если браузер запретил захват курсора', () => {
  const startOverlay = noLock.document.querySelectorAll('.mc-overlay')[0];
  assert.ok(startOverlay.classList.contains('is-hidden'), 'оверлей не скрылся');
  assert.ok(noLock.renderState.renders > 0);
  const toast = noLock.document.querySelector('.mc-toast');
  assert.ok(toast.textContent.indexOf('без захвата') !== -1, 'нет подсказки: ' + toast.textContent);
});

test('мышь без захвата вращает камеру', () => {
  const yawBefore = noLock.game.player.yaw;
  const event = new noLock.window.MouseEvent('mousemove', { bubbles: true });
  Object.defineProperty(event, 'movementX', { value: 150 });
  Object.defineProperty(event, 'movementY', { value: 0 });
  noLock.document.dispatchEvent(event);
  assert.notEqual(noLock.game.player.yaw, yawBefore, 'камера не повернулась');
});

test('ходьба и ломание работают без захвата курсора', () => {
  const startZ = noLock.game.player.z;
  noLock.document.dispatchEvent(new noLock.window.KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
  noLock.frames(30);
  noLock.document.dispatchEvent(new noLock.window.KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
  assert.ok(noLock.game.player.z < startZ - 0.4, 'игрок не пошёл');

  noLock.game.player.pitch = -1.5;
  noLock.frames(2);
  const before = noLock.game.world.count();
  noLock.mouseDown(0);
  noLock.frames(3);
  noLock.mouseUp(0);
  assert.ok(noLock.game.world.count() < before, 'блок не сломался');
});

test('ESC ставит игру на паузу без захвата курсора', () => {
  noLock.key('Escape');
  noLock.frames(2);
  const pauseOverlay = noLock.document.querySelectorAll('.mc-overlay')[1];
  assert.equal(pauseOverlay.classList.contains('is-hidden'), false);
  noLock.click('[data-action="play"]');
  noLock.frames(2);
  assert.ok(pauseOverlay.classList.contains('is-hidden'), 'игра не продолжилась');
});

test('ошибок JavaScript без захвата курсора нет', () => {
  assert.deepEqual(noLock.errors.map((error) => String(error && error.message ? error.message : error)), []);
});

console.log('\n' + (failed ? 'ПРОВАЛЕНО: ' + failed + ', пройдено: ' + passed : 'Все тесты пройдены: ' + passed));
process.exit(failed ? 1 : 0);
