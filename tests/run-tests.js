'use strict';

/*
 * Тесты чистой логики: мир, правило травы/камня, трассировка луча, мешер, атлас,
 * а также проверка того, что все версии из manifest.js действительно лежат на диске
 * и ссылаются на существующие файлы.
 *
 * Запуск: node tests/run-tests.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const THREE = require('three');

const { World, BLOCK, BLOCK_INFO } = require('../shared/world.js');
const mesher = require('../shared/mesher.js');
const manifest = require('../versions/manifest.js');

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

function section(name) {
  console.log('\n' + name);
}

/* ------------------------------------------------------------------ мир */

section('Мир и правило блоков');

test('плоский мир: трава сверху, камень снизу', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  assert.equal(world.count(), 32 * 32 * 3);
  assert.equal(world.get(0, 0, 0), BLOCK.GRASS);
  assert.equal(world.get(0, -1, 0), BLOCK.STONE);
  assert.equal(world.get(0, -2, 0), BLOCK.STONE);
  assert.equal(world.get(0, -3, 0), BLOCK.AIR);
  assert.equal(world.get(0, 1, 0), BLOCK.AIR);
  assert.equal(world.minX, -16);
  assert.equal(world.maxX, 15);
  assert.equal(world.minZ, -16);
  assert.equal(world.maxZ, 15);
});

test('за границами мира — воздух, ставить нельзя', () => {
  const world = new World({ size: 16, stoneDepth: 1 });
  assert.equal(world.get(100, 0, 0), BLOCK.AIR);
  assert.equal(world.get(0, 999, 0), BLOCK.AIR);
  assert.equal(world.set(100, 0, 0, BLOCK.STONE), false);
  assert.equal(world.set(0, 999, 0, BLOCK.STONE), false);
  assert.equal(world.inBounds(0, 0, 0), true);
});

test('правило: на уровне травы — трава, иначе камень', () => {
  const world = new World({ size: 16, stoneDepth: 3 });
  assert.equal(world.blockTypeForY(0), BLOCK.GRASS);
  assert.equal(world.blockTypeForY(1), BLOCK.STONE);
  assert.equal(world.blockTypeForY(7), BLOCK.STONE);
  assert.equal(world.blockTypeForY(-1), BLOCK.STONE);
  assert.equal(world.blockTypeForY(-3), BLOCK.STONE);

  // сломали траву и поставили блок обратно — снова трава
  assert.equal(world.set(0, 0, 0, BLOCK.AIR), true);
  assert.equal(world.get(0, 0, 0), BLOCK.AIR);
  assert.equal(world.set(0, 0, 0, world.blockTypeForY(0)), true);
  assert.equal(world.get(0, 0, 0), BLOCK.GRASS);

  // постройка выше травы — камень
  world.set(0, 1, 0, world.blockTypeForY(1));
  world.set(0, 2, 0, world.blockTypeForY(2));
  assert.equal(world.get(0, 1, 0), BLOCK.STONE);
  assert.equal(world.get(0, 2, 0), BLOCK.STONE);
});

test('сломанный блок исчезает из мира', () => {
  const world = new World({ size: 16, stoneDepth: 2 });
  const before = world.count();
  world.set(3, 0, 3, BLOCK.AIR);
  assert.equal(world.get(3, 0, 3), BLOCK.AIR);
  assert.equal(world.count(), before - 1);
  assert.equal(world.isSolid(3, 0, 3), false);
});

test('высота колонки и точка появления', () => {
  const world = new World({ size: 16, stoneDepth: 2 });
  assert.equal(world.columnHeight(0, 0), 0);
  world.set(0, 5, 0, BLOCK.STONE);
  assert.equal(world.columnHeight(0, 0), 5);
  world.set(0, 5, 0, BLOCK.AIR);
  assert.equal(world.columnHeight(0, 0), 0);
});

test('baselineAt совпадает с генерацией', () => {
  const world = new World({ size: 8, stoneDepth: 2 });
  let mismatches = 0;
  for (let y = world.minY; y <= world.maxY; y++) {
    for (let x = world.minX; x <= world.maxX; x++) {
      for (let z = world.minZ; z <= world.maxZ; z++) {
        if (world.get(x, y, z) !== world.baselineAt(x, y, z)) mismatches++;
      }
    }
  }
  assert.equal(mismatches, 0);
});

/* -------------------------------------------------------------- блоки */

section('Новые блоки');

test('в игре шесть блоков плюс земля для генерации', () => {
  const names = Object.keys(BLOCK_INFO).map((id) => BLOCK_INFO[id].name);
  for (const name of ['Трава', 'Камень', 'Булыжник', 'Доски', 'Кирпичи', 'Шерсть']) {
    assert.ok(names.includes(name), 'нет блока ' + name);
  }
  assert.equal(BLOCK.DIRT, 3, 'земля потеряла свой id');
  assert.equal(BLOCK.COBBLESTONE, 4);
  assert.equal(BLOCK.PLANKS, 5);
  assert.equal(BLOCK.BRICKS, 6);
  assert.equal(BLOCK.WOOL, 7);

  const placeable = Object.keys(BLOCK_INFO)
    .map((id) => BLOCK_INFO[id])
    .filter((info) => info.placeable);
  assert.equal(placeable.length, 6, 'в хотбаре должно быть шесть блоков');
  assert.ok(!BLOCK_INFO[BLOCK.DIRT].placeable, 'земля не попадает в хотбар');
});

test('у каждого блока свои тайлы атласа и свой цвет для HUD', () => {
  const used = new Set();
  for (const id of [BLOCK.GRASS, BLOCK.STONE, BLOCK.DIRT, BLOCK.COBBLESTONE, BLOCK.PLANKS,
    BLOCK.BRICKS, BLOCK.WOOL, BLOCK.LOG, BLOCK.LEAVES]) {
    const info = BLOCK_INFO[id];
    assert.ok(info.color, 'нет цвета у блока ' + info.name);
    for (const kind of ['top', 'side', 'bottom']) {
      const tile = info.tiles[kind];
      assert.ok(Number.isInteger(tile) && tile >= 0 && tile < mesher.ATLAS_TILES, 'тайл вне атласа: ' + info.name);
    }
    used.add(info.tiles.side);
  }
  assert.equal(used.size, 9, 'боковые тайлы блоков должны различаться');
});

test('мешер: новые блоки рисуются своими тайлами', () => {
  const world = emptyWorld(16, 0);
  world.set(0, 0, 0, BLOCK.PLANKS);
  world.set(2, 0, 0, BLOCK.BRICKS);
  world.set(4, 0, 0, BLOCK.WOOL);
  world.set(6, 0, 0, BLOCK.COBBLESTONE);
  const data = mesher.buildChunkData(world, -8, -8, 16);

  const tiles = new Set();
  for (let vertex = 0; vertex + 3 < data.vertexCount; vertex += 4) {
    const us = [0, 1, 2, 3].map((i) => data.uvs[(vertex + i) * 2]);
    tiles.add(Math.round(Math.min(...us) * mesher.ATLAS_TILES));
  }
  assert.deepEqual([...tiles].sort((a, b) => a - b), [
    BLOCK_INFO[BLOCK.COBBLESTONE].tiles.top,
    BLOCK_INFO[BLOCK.PLANKS].tiles.top,
    BLOCK_INFO[BLOCK.BRICKS].tiles.top,
    BLOCK_INFO[BLOCK.WOOL].tiles.top
  ]);
  for (const uv of data.uvs) assert.ok(uv >= 0 && uv <= 1, 'UV вне [0,1]: ' + uv);
});

/* ------------------------------------------------------------- рельеф */

section('Рельеф');

test('холмистый мир: высота поверхности меняется, но не выходит за hills', () => {
  const world = new World({ size: 64, hills: 4, dirtDepth: 3, stoneDepth: 6, buildHeight: 24 });
  const heights = new Set();
  for (let x = world.minX; x <= world.maxX; x += 3) {
    for (let z = world.minZ; z <= world.maxZ; z += 3) {
      const surface = world.surfaceAt(x, z);
      heights.add(surface);
      assert.ok(surface >= world.grassLevel, 'поверхность ниже уровня травы');
      assert.ok(surface <= world.grassLevel + world.hills, 'поверхность выше лимита холмов');
      assert.equal(world.get(x, surface, z), BLOCK.GRASS, 'сверху должна быть трава');
      assert.equal(world.get(x, surface + 1, z), BLOCK.AIR, 'над поверхностью должен быть воздух');
    }
  }
  assert.ok(heights.size >= 3, 'мир должен быть холмистым, а не плоским');
});

test('под травой лежит земля, ниже — камень', () => {
  const world = new World({ size: 32, hills: 3, dirtDepth: 3, stoneDepth: 6 });
  let checked = 0;
  for (let x = world.minX; x <= world.maxX; x += 5) {
    for (let z = world.minZ; z <= world.maxZ; z += 5) {
      const surface = world.surfaceAt(x, z);
      assert.equal(world.get(x, surface - 1, z), BLOCK.DIRT, 'под травой должна быть земля');
      assert.equal(world.get(x, surface - 3, z), BLOCK.DIRT, 'слой земли толще одного блока');
      assert.equal(world.get(x, surface - 4, z), BLOCK.STONE, 'ниже земли должен быть камень');
      assert.equal(world.get(x, world.minY, z), BLOCK.STONE, 'самый низ — камень');
      checked++;
    }
  }
  assert.ok(checked > 0);
});

test('правило постройки учитывает рельеф колонки', () => {
  const world = new World({ size: 32, hills: 4, dirtDepth: 2, stoneDepth: 6 });
  let high = null;
  for (let x = world.minX; x <= world.maxX && high === null; x++) {
    for (let z = world.minZ; z <= world.maxZ; z++) {
      if (world.surfaceAt(x, z) > world.grassLevel + 1) {
        high = { x, z, surface: world.surfaceAt(x, z) };
        break;
      }
    }
  }
  assert.ok(high, 'не нашлось холма для проверки');
  assert.equal(world.blockTypeForY(high.surface, high.x, high.z), BLOCK.GRASS, 'на поверхности — трава');
  assert.equal(world.blockTypeForY(high.surface + 1, high.x, high.z), BLOCK.STONE, 'выше поверхности — камень');
  assert.equal(world.blockTypeForY(world.grassLevel, high.x, high.z), BLOCK.STONE, 'внутри холма — камень');
});

test('плоский мир остался прежним: без холмов и земли', () => {
  const world = new World({ size: 16, stoneDepth: 2 });
  assert.equal(world.hills, 0);
  assert.equal(world.surfaceAt(3, 5), 0);
  assert.equal(world.get(3, 0, 5), BLOCK.GRASS);
  assert.equal(world.get(3, -1, 5), BLOCK.STONE);
  assert.equal(world.get(3, -3, 5), BLOCK.AIR);
});

test('сохранение поверх холмов: baselineAt совпадает с генерацией', () => {
  const world = new World({ size: 24, hills: 3, dirtDepth: 2, stoneDepth: 5 });
  let mismatches = 0;
  for (let x = world.minX; x <= world.maxX; x++) {
    for (let z = world.minZ; z <= world.maxZ; z++) {
      for (let y = world.minY; y <= world.maxY; y++) {
        if (world.get(x, y, z) !== world.baselineAt(x, y, z)) mismatches++;
      }
    }
  }
  assert.equal(mismatches, 0);
});

/* ------------------------------------------------- деревья и пещеры */

section('Деревья и пещеры');

test('деревья: ствол из брёвен, крона из листвы над травой', () => {
  const world = new World({ size: 64, hills: 2, dirtDepth: 3, stoneDepth: 8, buildHeight: 32, trees: true });
  const logs = new Map();
  world.blocks.forEach((type, key) => {
    if (type !== BLOCK.LOG) return;
    const [x, y, z] = key.split(',').map(Number);
    const column = x + ',' + z;
    const current = logs.get(column) || { x, z, min: y, max: y };
    current.min = Math.min(current.min, y);
    current.max = Math.max(current.max, y);
    logs.set(column, current);
  });
  assert.ok(logs.size >= 5, 'в лесу должно быть несколько деревьев, а не ' + logs.size);

  let trunks = 0;
  for (const tree of logs.values()) {
    const height = tree.max - tree.min + 1;
    if (height < 3) continue;
    trunks++;
    assert.ok(height >= 4 && height <= 6, 'высота ствола вне 4..6: ' + height);
    assert.equal(world.get(tree.x, tree.min - 1, tree.z), BLOCK.GRASS, 'ствол должен стоять на траве');
    // листва выше ствола
    const above = world.get(tree.x, tree.max + 1, tree.z);
    assert.ok(above === BLOCK.LEAVES || above === BLOCK.AIR, 'над стволом должна быть листва или воздух');
  }
  assert.ok(trunks >= 3, 'нашлось слишком мало стволов: ' + trunks);

  let leaves = 0;
  world.blocks.forEach((type) => { if (type === BLOCK.LEAVES) leaves++; });
  assert.ok(leaves > 100, 'листвы слишком мало: ' + leaves);
});

test('деревья детерминированы: одинаковый мир при генерации заново', () => {
  const options = { size: 32, hills: 2, dirtDepth: 2, stoneDepth: 6, buildHeight: 24, trees: true, caves: 40 };
  const first = new World(options);
  const second = new World(options);
  assert.equal(first.count(), second.count());
  assert.equal(first.get(0, 0, 0), second.get(0, 0, 0));
  let diff = 0;
  first.blocks.forEach((type, key) => { if (second.blocks.get(key) !== type) diff++; });
  assert.equal(diff, 0, 'генерация должна быть повторяемой');
});

test('пещеры: полости под землёй, поверхность цела', () => {
  const world = new World({ size: 48, hills: 2, dirtDepth: 3, stoneDepth: 14, buildHeight: 28, caves: 50 });
  let undergroundAir = 0;
  let surfaceHoles = 0;
  for (let x = world.minX; x <= world.maxX; x++) {
    for (let z = world.minZ; z <= world.maxZ; z++) {
      const surface = world.surfaceAt(x, z);
      if (!world.get(x, surface, z)) surfaceHoles++;
      for (let y = world.minY + 1; y <= surface - 2; y++) {
        if (!world.get(x, y, z)) undergroundAir++;
      }
      assert.equal(world.get(x, world.minY, z), BLOCK.STONE, 'на самом дне не должно быть дыр');
    }
  }
  assert.equal(surfaceHoles, 0, 'пещеры не должны пробивать поверхность');
  assert.ok(undergroundAir > 500, 'пещеры не вырезались: ' + undergroundAir);
});

test('без флага пещер и деревьев мир как раньше', () => {
  const world = new World({ size: 16, stoneDepth: 4, buildHeight: 12 });
  assert.equal(world.trees, false);
  assert.equal(world.caves, 0);
  for (let x = world.minX; x <= world.maxX; x++) {
    for (let z = world.minZ; z <= world.maxZ; z++) {
      for (let y = world.minY + 1; y < 0; y++) assert.equal(world.get(x, y, z), BLOCK.STONE);
      assert.equal(world.get(x, 0, z), BLOCK.GRASS);
      assert.equal(world.get(x, 1, z), BLOCK.AIR);
    }
  }
});

test('baseline учитывает деревья и пещеры (сохранения не ломаются)', () => {
  const world = new World({ size: 24, hills: 2, dirtDepth: 2, stoneDepth: 10, buildHeight: 26, trees: true, caves: 40 });
  let mismatches = 0;
  for (let x = world.minX; x <= world.maxX; x++) {
    for (let z = world.minZ; z <= world.maxZ; z++) {
      for (let y = world.minY; y <= world.maxY; y++) {
        if (world.get(x, y, z) !== world.baselineAt(x, y, z)) mismatches++;
      }
    }
  }
  assert.equal(mismatches, 0);
  const surface = world.surfaceAt(0, 0);
  assert.equal(world.baselineAt(0, surface, 0), BLOCK.GRASS, 'слепок поверхности — трава');
  world.set(0, surface, 0, BLOCK.AIR);
  assert.equal(world.baselineAt(0, surface, 0), BLOCK.GRASS, 'baseline не должен меняться от действий игрока');
});

/* ------------------------------------------------------------- raycast */

section('Трассировка луча');

test('луч вниз попадает в траву сверху', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  const hit = world.raycast({ x: 0.5, y: 5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 8);
  assert.ok(hit, 'луч должен во что-то попасть');
  assert.deepEqual({ x: hit.x, y: hit.y, z: hit.z }, { x: 0, y: 0, z: 0 });
  assert.deepEqual({ nx: hit.nx, ny: hit.ny, nz: hit.nz }, { nx: 0, ny: 1, nz: 0 });
  assert.equal(hit.type, BLOCK.GRASS);
  assert.equal(hit.distance, 4); // от y=5 до верха блока (y=1)
});

test('луч снизу попадает в камень, нормаль вниз', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  const hit = world.raycast({ x: 0.5, y: -5, z: 0.5 }, { x: 0, y: 1, z: 0 }, 8);
  assert.ok(hit);
  assert.equal(hit.y, -2);
  assert.equal(hit.type, BLOCK.STONE);
  assert.equal(hit.ny, -1);
});

test('дальность луча ограничена', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  assert.equal(world.raycast({ x: 0.5, y: 30, z: 0.5 }, { x: 0, y: -1, z: 0 }, 5), null);
});

test('луч вбок не находит блок над землёй', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  assert.equal(world.raycast({ x: 0.5, y: 5.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 8), null);
});

test('если камера внутри блока, луч не ломает блок под собой', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  assert.equal(world.raycast({ x: 0.5, y: 0.5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 8), null);
});

/* --------------------------------------------------------------- мешер */

section('Мешер геометрии');

function emptyWorld(size, stoneDepth) {
  const world = new World({ size: size, stoneDepth: stoneDepth });
  world.blocks.clear();
  return world;
}

test('одиночный блок — 6 граней, 24 вершины, 36 индексов', () => {
  const world = emptyWorld(16, 0);
  world.set(0, 0, 0, BLOCK.GRASS);
  const data = mesher.buildChunkData(world, -8, -8, 16);
  assert.equal(data.faceCount, 6);
  assert.equal(data.vertexCount, 24);
  assert.equal(data.indices.length, 36);
  assert.deepEqual(mesher.FACES.map((face) => face.dir.length), [3, 3, 3, 3, 3, 3]);
});

test('соседняя грань отсекается', () => {
  const world = emptyWorld(16, 0);
  world.set(0, 0, 0, BLOCK.GRASS);
  world.set(1, 0, 0, BLOCK.STONE);
  const data = mesher.buildChunkData(world, -8, -8, 16);
  assert.equal(data.faceCount, 10);
});

test('плоский слой: верх и низ у всех блоков, бока только по краю мира', () => {
  const world = new World({ size: 4, stoneDepth: 0 });
  const data = mesher.buildChunkData(world, -2, -2, 4);
  // 16 верхних + 16 нижних + 16 боковых граней по периметру (углы дают по две)
  assert.equal(data.faceCount, 48);
});

test('индексы, UV и цвета в допустимых пределах', () => {
  const world = new World({ size: 16, stoneDepth: 2 });
  world.set(0, 1, 0, BLOCK.STONE);
  const data = mesher.buildChunkData(world, -8, -8, 16);

  assert.ok(data.vertexCount > 0);
  assert.equal(data.uvs.length, data.vertexCount * 2);
  assert.equal(data.colors.length, data.vertexCount * 3);
  assert.equal(data.normals.length, data.vertexCount * 3);

  for (const index of data.indices) {
    assert.ok(index >= 0 && index < data.vertexCount, 'индекс вне диапазона: ' + index);
  }
  for (const uv of data.uvs) {
    assert.ok(uv >= 0 && uv <= 1, 'UV вне [0,1]: ' + uv);
  }
  for (const color of data.colors) {
    assert.ok(color > 0 && color <= 1, 'цвет AO вне (0,1]: ' + color);
  }
  for (let i = 0; i < data.normals.length; i += 3) {
    const length = Math.hypot(data.normals[i], data.normals[i + 1], data.normals[i + 2]);
    assert.ok(Math.abs(length - 1) < 1e-6, 'нормаль не единичная');
  }
});

test('вершины не выходят за пределы чанка', () => {
  const world = new World({ size: 32, stoneDepth: 2 });
  const x0 = -16;
  const z0 = -16;
  const data = mesher.buildChunkData(world, x0, z0, 16);
  for (let i = 0; i < data.positions.length; i += 3) {
    const x = data.positions[i];
    const y = data.positions[i + 1];
    const z = data.positions[i + 2];
    assert.ok(x >= x0 && x <= x0 + 16, 'x вне чанка: ' + x);
    assert.ok(z >= z0 && z <= z0 + 16, 'z вне чанка: ' + z);
    assert.ok(y >= world.minY && y <= world.maxY + 1, 'y вне мира: ' + y);
  }
});

test('ambient occlusion затемняет угол у соседнего блока', () => {
  const world = emptyWorld(16, 0);
  world.set(0, 0, 0, BLOCK.GRASS);
  world.set(1, 1, 0, BLOCK.STONE); // блок над правым соседом
  const data = mesher.buildChunkData(world, -8, -8, 16);
  const shades = new Set(data.colors);
  assert.ok(shades.size > 1, 'должны быть разные уровни AO');
  assert.ok(Math.min(...shades) < 1, 'хотя бы один угол должен быть темнее');
  assert.equal(Math.max(...shades), 1);
});

test('атлас: 11 тайлов, у травы разные тайлы для верха и боков', () => {
  assert.equal(mesher.ATLAS_TILES, 11);
  assert.equal(BLOCK_INFO[BLOCK.GRASS].tiles.top, 0);
  assert.equal(BLOCK_INFO[BLOCK.GRASS].tiles.side, 1);
  assert.equal(BLOCK_INFO[BLOCK.GRASS].tiles.bottom, 2);
  assert.equal(BLOCK_INFO[BLOCK.STONE].tiles.top, 3);

  const world = emptyWorld(16, 0);
  world.set(0, 0, 0, BLOCK.GRASS);
  const data = mesher.buildChunkData(world, -8, -8, 16);

  // каждая грань — это 4 вершины подряд; тайл определяем по минимальному u
  const byFaceKind = {};
  for (let vertex = 0; vertex + 3 < data.vertexCount; vertex += 4) {
    const normal = data.normals[vertex * 3 + 1];
    const us = [0, 1, 2, 3].map((i) => data.uvs[(vertex + i) * 2]);
    const tile = Math.round(Math.min(...us) * mesher.ATLAS_TILES);
    if (normal > 0.5) byFaceKind.top = tile;
    else if (normal < -0.5) byFaceKind.bottom = tile;
    else byFaceKind.side = tile;
  }
  assert.deepEqual(byFaceKind, { top: 0, bottom: 2, side: 1 });
});

test('обход вершин: все треугольники смотрят наружу', () => {
  const world = emptyWorld(16, 0);
  world.set(0, 0, 0, BLOCK.GRASS);
  world.set(2, 0, 0, BLOCK.STONE);
  const data = mesher.buildChunkData(world, -8, -8, 16);

  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const cross = (u, v) => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0]
  ];
  const vertex = (index) => [
    data.positions[index * 3],
    data.positions[index * 3 + 1],
    data.positions[index * 3 + 2]
  ];
  const normal = (index) => [
    data.normals[index * 3],
    data.normals[index * 3 + 1],
    data.normals[index * 3 + 2]
  ];

  for (let i = 0; i < data.indices.length; i += 3) {
    const ia = data.indices[i];
    const ib = data.indices[i + 1];
    const ic = data.indices[i + 2];
    const face = cross(sub(vertex(ib), vertex(ia)), sub(vertex(ic), vertex(ia)));
    const length = Math.hypot(face[0], face[1], face[2]);
    assert.ok(length > 1e-9, 'вырожденный треугольник');
    const expected = normal(ia);
    const dot = (face[0] * expected[0] + face[1] * expected[1] + face[2] * expected[2]) / length;
    assert.ok(dot > 0.999, 'треугольник смотрит внутрь, dot=' + dot);
  }
});

test('данные меша превращаются в BufferGeometry three.js', () => {
  const world = new World({ size: 16, stoneDepth: 2 });
  const data = mesher.buildChunkData(world, -8, -8, 16);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
  geometry.setIndex(data.indices);
  geometry.computeBoundingSphere();

  assert.equal(geometry.attributes.position.count, data.vertexCount);
  assert.equal(geometry.index.count, data.indices.length);
  assert.ok(geometry.boundingSphere.radius > 1);
  geometry.dispose();
});

/* ------------------------------------------------------ файлы версий */

section('Версии и файлы');

function readFile(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

function fileExists(file) {
  return fs.existsSync(path.join(ROOT, file));
}

test('все версии из манифеста лежат на диске', () => {
  assert.ok(Array.isArray(manifest.versions));
  assert.ok(manifest.versions.length >= 5, 'в истории должно быть несколько версий');
  for (const version of manifest.versions) {
    assert.equal(typeof version.id, 'string');
    assert.equal(typeof version.entry, 'string');
    assert.equal(version.id, version.version, 'id и version должны совпадать');
    assert.ok(fileExists(version.entry), 'нет файла версии: ' + version.entry);
    const dir = path.dirname(version.entry);
    assert.ok(fileExists(path.join(dir, 'config.js')), 'нет config.js в ' + dir);
    assert.ok(version.entry.startsWith('versions/' + version.id + '/'), 'entry не совпадает с id: ' + version.id);
  }
});

test('история версий: даты, каналы, changelog, latest', () => {
  const ids = manifest.versions.map((version) => version.id);
  assert.equal(new Set(ids).size, ids.length, 'версии повторяются');

  const channels = ['stable', 'beta', 'prototype', 'archive'];
  for (const version of manifest.versions) {
    assert.match(version.date, /^\d{4}-\d{2}-\d{2}$/, 'дата не в формате ISO: ' + version.date);
    assert.ok(channels.includes(version.channel), 'неизвестный канал: ' + version.channel);
    assert.ok(version.title && version.title.length > 3, 'нет заголовка релиза');
    assert.ok(version.summary && version.summary.length > 20, 'нет описания релиза');
    assert.ok(Array.isArray(version.changelog) && version.changelog.length >= 3, 'мало пунктов changelog');
    for (const item of version.changelog) {
      assert.equal(typeof item, 'string');
      assert.ok(item.length > 5, 'слишком короткий пункт changelog: ' + item);
    }
    assert.ok(Number.isInteger(version.worldSize) && version.worldSize >= 16, 'нет размера мира');
    assert.ok(Number.isInteger(version.buildHeight) && version.buildHeight > 0, 'нет лимита высоты');
    assert.ok(Number.isInteger(version.reach) && version.reach > 0, 'нет дальности');
    assert.ok(Number.isInteger(version.hills) && version.hills >= 0, 'нет высоты холмов');
    assert.ok(Number.isInteger(version.dirtDepth) && version.dirtDepth >= 0, 'нет слоя земли');
    assert.ok(Number.isInteger(version.caves) && version.caves >= 0 && version.caves <= 100, 'сила пещер 0..100');
    assert.ok(version.hotbar ? version.blocks >= 3 : version.blocks === 2, 'число блоков не совпадает с хотбаром');
    assert.ok(version.buildHeight > version.hills, 'лимит стройки должен быть выше холмов');
    for (const flag of ['canPlace', 'canFly', 'saves', 'sounds', 'debug', 'highlight', 'rulePanel', 'hotbar', 'trees', 'mobs']) {
      assert.equal(typeof version[flag], 'boolean', 'флаг ' + flag + ' должен быть boolean');
    }
  }

  assert.ok(ids.includes(manifest.latest), 'latest указывает на несуществующую версию');

  // новые версии идут первыми, даты не возрастают
  for (let i = 1; i < manifest.versions.length; i++) {
    assert.ok(
      manifest.versions[i - 1].date >= manifest.versions[i].date,
      'даты версий должны идти по убыванию: ' + manifest.versions[i - 1].id + ' / ' + manifest.versions[i].id
    );
  }
  assert.equal(manifest.versions[0].id, manifest.latest, 'первая в списке версия должна быть последней');
});

test('config.js каждой версии совпадает с манифестом', () => {
  for (const version of manifest.versions) {
    const dir = path.dirname(version.entry);
    const config = readFile(path.join(dir, 'config.js'));
    assert.ok(config.indexOf('CrAIftMine.start') !== -1, 'config.js без start: ' + dir);
    assert.ok(config.indexOf("id: '" + version.id + "'") !== -1, 'id в config.js не совпадает: ' + dir);

    function grab(key) {
      const match = new RegExp(key + ":\\s*('([^']*)'|true|false|\\d+|null)").exec(config);
      return match ? match[1] : undefined;
    }

    assert.equal(grab('worldSize'), String(version.worldSize), 'worldSize не совпадает: ' + version.id);
    assert.equal(grab('buildHeight'), String(version.buildHeight), 'buildHeight не совпадает: ' + version.id);
    assert.equal(grab('reach'), String(version.reach), 'reach не совпадает: ' + version.id);
    assert.equal(grab('canPlace'), String(version.canPlace), 'canPlace не совпадает: ' + version.id);
    assert.equal(grab('canFly'), String(version.canFly), 'canFly не совпадает: ' + version.id);
    assert.equal(grab('sounds'), String(version.sounds), 'sounds не совпадает: ' + version.id);
    assert.equal(grab('debugPanel'), String(version.debug), 'debugPanel не совпадает: ' + version.id);
    assert.equal(grab('highlight'), String(version.highlight), 'highlight не совпадает: ' + version.id);
    assert.equal(grab('rulePanel'), String(version.rulePanel), 'rulePanel не совпадает: ' + version.id);
    assert.equal(grab('hills'), String(version.hills), 'hills не совпадает: ' + version.id);
    assert.equal(grab('dirtDepth'), String(version.dirtDepth), 'dirtDepth не совпадает: ' + version.id);
    assert.equal(grab('hotbar'), String(version.hotbar), 'hotbar не совпадает: ' + version.id);
    assert.equal(grab('trees'), String(version.trees), 'trees не совпадает: ' + version.id);
    assert.equal(grab('caves'), String(version.caves), 'caves не совпадает: ' + version.id);
    assert.equal(grab('mobs'), String(version.mobs), 'mobs не совпадает: ' + version.id);
    assert.equal(grab('saveSlot') !== 'null', version.saves, 'сохранения не совпадают: ' + version.id);
  }
});

test('PowerShell-лаунчер сможет разобрать манифест', () => {
  const text = readFile('versions/manifest.js');
  const pattern = /id:\s*'([^']+)'[\s\S]*?version:\s*'([^']+)'[\s\S]*?date:\s*'([^']+)'[\s\S]*?channel:\s*'([^']+)'[\s\S]*?title:\s*'([^']+)'[\s\S]*?entry:\s*'([^']+)'[\s\S]*?hills:\s*(\d+)[\s\S]*?blocks:\s*(\d+)/g;
  const found = [];
  let match;
  while ((match = pattern.exec(text)) !== null) {
    found.push({
      id: match[1], version: match[2], date: match[3], channel: match[4], title: match[5],
      entry: match[6], hills: Number(match[7]), blocks: Number(match[8])
    });
  }
  assert.equal(found.length, manifest.versions.length, 'PowerShell-регулярка находит не все версии');
  assert.deepEqual(found.map((item) => item.id), manifest.versions.map((version) => version.id));
  assert.deepEqual(found.map((item) => item.hills), manifest.versions.map((version) => version.hills));
  assert.deepEqual(found.map((item) => item.blocks), manifest.versions.map((version) => version.blocks));
  const latestMatch = /latest:\s*'([^']+)'/.exec(text);
  assert.ok(latestMatch && latestMatch[1] === manifest.latest, 'PowerShell не сможет найти latest');
});

test('все версии ссылаются на существующие ресурсы', () => {
  for (const version of manifest.versions) {
    const html = readFile(version.entry);
    const dir = path.dirname(version.entry);
    const refs = [];
    const pattern = /(?:src|href)="([^"]+)"/g;
    let match;
    while ((match = pattern.exec(html)) !== null) refs.push(match[1]);
    assert.ok(refs.length >= 5, 'в ' + version.entry + ' слишком мало подключений');
    for (const ref of refs) {
      const file = ref.split('?')[0];
      const resolved = path.normalize(path.join(dir, file));
      assert.ok(fileExists(resolved), 'в ' + version.entry + ' нет файла ' + file);
      if (/\.(js|css)$/.test(file) && file.indexOf('vendor/') === -1) {
        assert.ok(ref.indexOf('?v=') !== -1, 'нет метки версии для сброса кэша: ' + ref);
      }
    }
    assert.ok(refs.some((ref) => ref.indexOf('engine.js') !== -1), 'нет движка в ' + version.entry);
  }
});

test('лаунчер и его ресурсы на месте', () => {
  for (const file of [
    'launcher/ui/index.html',
    'launcher/ui/style.css',
    'launcher/ui/launcher.js',
    'launcher/ui/icon.png',
    'launcher/ui/favicon.png',
    'launcher/electron/build/icon.ico',
    'shared/assets/icon.png',
    'shared/assets/favicon.png',
    'launcher/electron/main.js',
    'launcher/electron/preload.js',
    'launcher/electron/package.json',
    'launcher/electron/start-launcher.bat',
    'launcher/electron/build-windows.bat',
    'launcher/windows/Play.bat',
    'launcher/windows/launcher.ps1',
    'shared/hud.css',
    'shared/vendor/three.min.js'
  ]) {
    assert.ok(fileExists(file), 'нет файла: ' + file);
  }
});

test('в лаунчере нет абсолютных путей, всё работает из любой папки', () => {
  const launcher = readFile('launcher/ui/launcher.js');
  assert.ok(launcher.indexOf('../../versions/manifest.js') !== -1);
  for (const version of manifest.versions) {
    assert.ok(version.entry.indexOf('..') === -1);
  }
});

test('лаунчер: встроенная копия версий совпадает с versions/manifest.js', () => {
  const html = readFile('launcher/ui/index.html');
  const match = /window\.CrAIftMineVersionsSnapshot = ([\s\S]*?);\s*<\/script>/.exec(html);
  assert.ok(match, 'в launcher/ui/index.html нет встроенной копии версий');
  const snapshot = JSON.parse(match[1]);
  assert.deepEqual(snapshot, JSON.parse(JSON.stringify(manifest)),
    'встроенная копия разошлась с манифестом — запустите: npm run versions:sync');
});

test('лаунчер: метка версии для сброса кэша и подключение файлов с ?v=', () => {
  const html = readFile('launcher/ui/index.html');
  const stamp = /window\.CrAIftMineVersionsStamp = "([^"]+)"/.exec(html);
  assert.ok(stamp, 'нет метки версии для сброса кэша');
  assert.ok(stamp[1].indexOf(manifest.latest) === 0, 'метка не начинается с последней версии');
  assert.match(html, /href="style\.css\?v=\d+"/);
  assert.match(html, /src="launcher\.js\?v=\d+"/);
});

test('синхронизация лаунчера: npm run versions:sync не находит расхождений', () => {
  const sync = require('../tools/sync-launcher.js');
  const html = readFile('launcher/ui/index.html');
  const block = sync.dataBlock(manifest);
  assert.equal(sync.replaceBlock(html, block), html, 'запустите: npm run versions:sync');
  assert.equal(sync.stampOf(manifest), manifest.latest + '-' + manifest.versions[0].date);
});

console.log('\n' + (failed ? 'ПРОВАЛЕНО: ' + failed + ', пройдено: ' + passed : 'Все тесты пройдены: ' + passed));
process.exit(failed ? 1 : 0);
