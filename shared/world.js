/*
 * CrAIftMine — voxel world model.
 * Чистая логика: никакого DOM и никакого WebGL. Можно гонять в Node (см. tests/).
 *
 * Мир по умолчанию плоский: слой травы на уровне grassLevel, под ним камень.
 * Если задан `hills`, поверхность становится холмистой: высота каждой колонки
 * считается детерминированным шумом, сверху трава, под ней слой земли (`dirtDepth`),
 * ниже — камень.
 *
 * Правило постройки: блок, поставленный ровно на поверхность колонки, становится
 * травой, в любом другом слое — камнем. В версиях с хотбаром игрок может выбрать
 * конкретный блок — тогда ставится он.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.CrAIftMine = root.CrAIftMine || {};
    root.CrAIftMine.BLOCK = api.BLOCK;
    root.CrAIftMine.BLOCK_INFO = api.BLOCK_INFO;
    root.CrAIftMine.World = api.World;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BLOCK = {
    AIR: 0,
    GRASS: 1,
    STONE: 2,
    DIRT: 3,
    COBBLESTONE: 4,
    PLANKS: 5,
    BRICKS: 6,
    WOOL: 7,
    LOG: 8,
    LEAVES: 9
  };

  /*
   * tiles: индексы тайлов в атласе (ширина атласа — 8 тайлов):
   *   0 — трава сверху, 1 — бок травы, 2 — земля, 3 — камень,
   *   4 — булыжник, 5 — доски, 6 — кирпичи, 7 — шерсть.
   * placeable: попадает ли блок в хотбар версии с выбором блоков.
   */
  var BLOCK_INFO = {
    0: { id: 0, key: 'air', name: 'Воздух', tiles: { top: 0, side: 0, bottom: 0 }, placeable: false },
    1: { id: 1, key: 'grass', name: 'Трава', tiles: { top: 0, side: 1, bottom: 2 }, color: '#6aaa44', placeable: true },
    2: { id: 2, key: 'stone', name: 'Камень', tiles: { top: 3, side: 3, bottom: 3 }, color: '#808086', placeable: true },
    3: { id: 3, key: 'dirt', name: 'Земля', tiles: { top: 2, side: 2, bottom: 2 }, color: '#8a6444', placeable: false },
    4: { id: 4, key: 'cobblestone', name: 'Булыжник', tiles: { top: 4, side: 4, bottom: 4 }, color: '#7d7d82', placeable: true },
    5: { id: 5, key: 'planks', name: 'Доски', tiles: { top: 5, side: 5, bottom: 5 }, color: '#b58a4f', placeable: true },
    6: { id: 6, key: 'bricks', name: 'Кирпичи', tiles: { top: 6, side: 6, bottom: 6 }, color: '#a5503c', placeable: true },
    7: { id: 7, key: 'wool', name: 'Шерсть', tiles: { top: 7, side: 7, bottom: 7 }, color: '#ecebe4', placeable: true },
    8: { id: 8, key: 'log', name: 'Дерево', tiles: { top: 9, side: 8, bottom: 9 }, color: '#7a5a33', placeable: false },
    9: { id: 9, key: 'leaves', name: 'Листва', tiles: { top: 10, side: 10, bottom: 10 }, color: '#3f7a2e', placeable: false }
  };

  var AIR = BLOCK.AIR;
  var GRASS = BLOCK.GRASS;
  var STONE = BLOCK.STONE;
  var DIRT = BLOCK.DIRT;
  var LOG = BLOCK.LOG;
  var LEAVES = BLOCK.LEAVES;

  /* ------------------------------------------------------------- рельеф */

  function hash2(x, z, seed) {
    var h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 362437);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }

  function smoothStep(t) {
    return t * t * (3 - 2 * t);
  }

  /** Гладкий value-noise в точках (x, z), значения 0..1. */
  function valueNoise(x, z, seed) {
    var x0 = Math.floor(x);
    var z0 = Math.floor(z);
    var tx = smoothStep(x - x0);
    var tz = smoothStep(z - z0);
    var a = hash2(x0, z0, seed);
    var b = hash2(x0 + 1, z0, seed);
    var c = hash2(x0, z0 + 1, seed);
    var d = hash2(x0 + 1, z0 + 1, seed);
    var top = a + (b - a) * tx;
    var bottom = c + (d - c) * tx;
    return top + (bottom - top) * tz;
  }

  function hash3(x, y, z, seed) {
    var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) +
      Math.imul(z | 0, 2147483647) + Math.imul(seed | 0, 362437);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }

  function valueNoise3(x, y, z, seed) {
    var x0 = Math.floor(x);
    var y0 = Math.floor(y);
    var z0 = Math.floor(z);
    var tx = smoothStep(x - x0);
    var ty = smoothStep(y - y0);
    var tz = smoothStep(z - z0);

    function at(dx, dy, dz) {
      return hash3(x0 + dx, y0 + dy, z0 + dz, seed);
    }

    var x00 = at(0, 0, 0) + (at(1, 0, 0) - at(0, 0, 0)) * tx;
    var x10 = at(0, 1, 0) + (at(1, 1, 0) - at(0, 1, 0)) * tx;
    var x01 = at(0, 0, 1) + (at(1, 0, 1) - at(0, 0, 1)) * tx;
    var x11 = at(0, 1, 1) + (at(1, 1, 1) - at(0, 1, 1)) * tx;
    var y0v = x00 + (x10 - x00) * ty;
    var y1v = x01 + (x11 - x01) * ty;
    return y0v + (y1v - y0v) * tz;
  }

  function World(options) {
    var o = options || {};
    this.size = o.size || 64;
    this.grassLevel = o.grassLevel === undefined ? 0 : o.grassLevel | 0;
    this.stoneDepth = o.stoneDepth === undefined ? 3 : Math.max(0, o.stoneDepth | 0);
    this.buildHeight = o.buildHeight === undefined ? 32 : Math.max(1, o.buildHeight | 0);
    this.hills = o.hills === undefined ? 0 : Math.max(0, o.hills | 0);
    this.dirtDepth = o.dirtDepth === undefined ? 0 : Math.max(0, o.dirtDepth | 0);
    this.seed = o.seed === undefined ? 1 : o.seed | 0;
    this.trees = !!o.trees;
    this.caves = o.caves === undefined ? 0 : Math.max(0, Math.min(100, o.caves | 0));

    this.minX = -Math.floor(this.size / 2);
    this.maxX = this.minX + this.size - 1;
    this.minZ = this.minX;
    this.maxZ = this.minX + this.size - 1;
    this.minY = this.grassLevel - this.stoneDepth;
    this.maxY = this.grassLevel + this.buildHeight;

    this.blocks = new Map();
    this.revision = 0;
    this.generate();
  }

  World.prototype.key = function (x, y, z) {
    return x + ',' + y + ',' + z;
  };

  World.prototype.inBoundsXZ = function (x, z) {
    return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ;
  };

  World.prototype.inBoundsY = function (y) {
    return y >= this.minY && y <= this.maxY;
  };

  World.prototype.inBounds = function (x, y, z) {
    return this.inBoundsXZ(x, z) && this.inBoundsY(y);
  };

  /** Высота поверхности колонки: 0 при плоском мире, 0..hills при холмах. */
  World.prototype.hillHeight = function (x, z) {
    if (!this.hills) return 0;
    var broad = valueNoise(x / 26, z / 26, this.seed);
    var medium = valueNoise(x / 11, z / 11, this.seed + 17);
    var fine = valueNoise(x / 5, z / 5, this.seed + 41);
    var mixed = broad * 0.62 + medium * 0.28 + fine * 0.10;
    return Math.round(mixed * this.hills);
  };

  /** y-координата верхнего блока (травы) в колонке. */
  World.prototype.surfaceAt = function (x, z) {
    if (!this.hills) return this.grassLevel;
    return this.grassLevel + this.hillHeight(x, z);
  };

  /** Слой «уровня травы»: единственный, где автоматический блок становится травой. */
  World.prototype.blockTypeForY = function (y, x, z) {
    var surface = (x === undefined || z === undefined)
      ? this.grassLevel
      : this.surfaceAt(x | 0, z | 0);
    return y === surface ? GRASS : STONE;
  };

  /**
   * Каким был бы мир до любых действий игрока.
   * Слепок строится один раз при генерации: так деревья и пещеры попадают
   * в baseline, а сохранения остаются корректными.
   */
  World.prototype.baselineAt = function (x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    var value = this.initial.get(x + ',' + y + ',' + z);
    return value === undefined ? AIR : value;
  };

  World.prototype.get = function (x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    var value = this.blocks.get(x + ',' + y + ',' + z);
    return value === undefined ? AIR : value;
  };

  World.prototype.isSolid = function (x, y, z) {
    return this.get(x, y, z) !== AIR;
  };

  World.prototype.set = function (x, y, z, type) {
    if (!this.inBounds(x, y, z)) return false;
    var k = x + ',' + y + ',' + z;
    if (!type) {
      if (!this.blocks.delete(k)) return false;
    } else {
      this.blocks.set(k, type);
    }
    this.revision++;
    return true;
  };

  World.prototype.generate = function () {
    this.blocks.clear();

    for (var x = this.minX; x <= this.maxX; x++) {
      for (var z = this.minZ; z <= this.maxZ; z++) {
        var surface = this.surfaceAt(x, z);
        var dirtBottom = surface - this.dirtDepth;
        for (var y = this.minY; y <= surface; y++) {
          var type = STONE;
          if (y === surface) type = GRASS;
          else if (y >= dirtBottom && this.dirtDepth > 0) type = DIRT;
          this.blocks.set(x + ',' + y + ',' + z, type);
        }
      }
    }

    if (this.caves) this.carveCaves();
    if (this.trees) this.plantTrees();

    // слепок исходного мира — база для сохранений и диффов
    this.initial = new Map(this.blocks);
    this.revision++;
  };

  /** Пещеры: вырезаем полости в камне по 3D-шуму, не трогая поверхность и дно. */
  World.prototype.carveCaves = function () {
    if (!this.caves) return 0;
    // Полости — это «трубы» вокруг середины шума: узкие извилистые туннели.
    var band = 0.012 + (this.caves / 100) * 0.03;
    var carved = 0;

    for (var x = this.minX; x <= this.maxX; x++) {
      for (var z = this.minZ; z <= this.maxZ; z++) {
        var surface = this.surfaceAt(x, z);
        for (var y = this.minY + 1; y <= surface - 2; y++) {
          var k = x + ',' + y + ',' + z;
          if (this.blocks.get(k) !== STONE) continue;
          var broad = valueNoise3(x / 14, y / 10, z / 14, this.seed + 101);
          var fine = valueNoise3(x / 6, y / 4.5, z / 6, this.seed + 211);
          var value = broad * 0.62 + fine * 0.38;
          if (Math.abs(value - 0.5) < band) {
            this.blocks.delete(k);
            carved++;
          }
        }
      }
    }
    return carved;
  };

  /** Деревья: детерминированные посадки на ровных лужайках. */
  World.prototype.plantTrees = function (density) {
    if (!this.trees) return 0;
    var chance = density === undefined ? 0.02 : density;
    var placed = [];

    for (var x = this.minX + 2; x <= this.maxX - 2; x++) {
      for (var z = this.minZ + 2; z <= this.maxZ - 2; z++) {
        if (hash2(x, z, this.seed + 733) > chance) continue;

        var tooClose = false;
        for (var i = 0; i < placed.length && !tooClose; i++) {
          if (Math.abs(placed[i].x - x) < 4 && Math.abs(placed[i].z - z) < 4) tooClose = true;
        }
        if (tooClose) continue;

        var surface = this.surfaceAt(x, z);
        if (this.blocks.get(x + ',' + surface + ',' + z) !== GRASS) continue;

        var uneven = false;
        for (var dx = -1; dx <= 1 && !uneven; dx++) {
          for (var dz = -1; dz <= 1 && !uneven; dz++) {
            if (Math.abs(this.surfaceAt(x + dx, z + dz) - surface) > 1) uneven = true;
          }
        }
        if (uneven) continue;

        var height = 4 + Math.floor(hash2(x, z, this.seed + 91) * 2);
        var top = surface + height;
        if (top + 1 > this.maxY) continue;

        for (var ty = 1; ty <= height; ty++) {
          this.blocks.set(x + ',' + (surface + ty) + ',' + z, LOG);
        }

        for (var ly = top - 2; ly <= top + 1; ly++) {
          var radius = ly >= top ? 1 : 2;
          for (var lx = -radius; lx <= radius; lx++) {
            for (var lz = -radius; lz <= radius; lz++) {
              if (Math.abs(lx) === radius && Math.abs(lz) === radius) {
                if (radius === 1 || hash2(x + lx, z + lz, this.seed + 5) < 0.55) continue;
              }
              var px = x + lx;
              var py = ly;
              var pz = z + lz;
              if (!this.inBounds(px, py, pz)) continue;
              var key = px + ',' + py + ',' + pz;
              if (this.blocks.has(key)) continue;
              this.blocks.set(key, LEAVES);
            }
          }
        }

        placed.push({ x: x, z: z });
      }
    }
    return placed.length;
  };

  World.prototype.count = function () {
    return this.blocks.size;
  };

  World.prototype.columnHeight = function (x, z) {
    for (var y = this.maxY; y >= this.minY; y--) {
      if (this.isSolid(x, y, z)) return y;
    }
    return this.minY - 1;
  };

  /**
   * Трассировка луча по вокселям (Amanatides & Woo).
   * origin/direction — объекты {x, y, z}. Возвращает ближайший solid-блок и нормаль грани,
   * через которую луч вошёл: {x, y, z, nx, ny, nz, type, distance} или null.
   */
  World.prototype.raycast = function (origin, direction, maxDistance) {
    var maxDist = maxDistance === undefined ? 6 : maxDistance;
    var ox = origin.x;
    var oy = origin.y;
    var oz = origin.z;
    var dx = direction.x;
    var dy = direction.y;
    var dz = direction.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!len) return null;
    dx /= len;
    dy /= len;
    dz /= len;

    var x = Math.floor(ox);
    var y = Math.floor(oy);
    var z = Math.floor(oz);

    if (this.isSolid(x, y, z)) return null; // камера внутри блока — не ломаем под собой

    var stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    var stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    var stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    var tDeltaX = stepX ? Math.abs(1 / dx) : Infinity;
    var tDeltaY = stepY ? Math.abs(1 / dy) : Infinity;
    var tDeltaZ = stepZ ? Math.abs(1 / dz) : Infinity;

    var tMaxX = stepX ? (stepX > 0 ? x + 1 - ox : ox - x) / Math.abs(dx) : Infinity;
    var tMaxY = stepY ? (stepY > 0 ? y + 1 - oy : oy - y) / Math.abs(dy) : Infinity;
    var tMaxZ = stepZ ? (stepZ > 0 ? z + 1 - oz : oz - z) / Math.abs(dz) : Infinity;

    var nx = 0;
    var ny = 0;
    var nz = 0;
    var t = 0;

    for (var i = 0; i < 512; i++) {
      var axis;
      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
        axis = 0;
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
      } else if (tMaxY <= tMaxZ) {
        axis = 1;
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
      } else {
        axis = 2;
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
      }
      if (t > maxDist) return null;

      if (axis === 0) {
        nx = -stepX; ny = 0; nz = 0;
      } else if (axis === 1) {
        nx = 0; ny = -stepY; nz = 0;
      } else {
        nx = 0; ny = 0; nz = -stepZ;
      }

      var type = this.get(x, y, z);
      if (type !== AIR) {
        return { x: x, y: y, z: z, nx: nx, ny: ny, nz: nz, type: type, distance: t };
      }
    }
    return null;
  };

  /** Пересечение блока с AABB игрока. */
  World.prototype.blockIntersectsBox = function (bx, by, bz, box) {
    return (
      box.maxX > bx && box.minX < bx + 1 &&
      box.maxY > by && box.minY < by + 1 &&
      box.maxZ > bz && box.minZ < bz + 1
    );
  };

  return {
    BLOCK: BLOCK,
    BLOCK_INFO: BLOCK_INFO,
    World: World
  };
});
