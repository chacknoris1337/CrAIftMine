/*
 * CrAIftMine — voxel world model.
 * Чистая логика: никакого DOM и никакого WebGL. Можно гонять в Node (см. tests/).
 *
 * Мир плоский: слой травы на уровне grassLevel, под ним stoneDepth слоёв камня.
 * Правило постройки: блок, поставленный ровно на уровень травы, становится травой,
 * в любом другом слое — камнем.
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
    STONE: 2
  };

  // tiles: индексы тайлов в атласе (0 — трава сверху, 1 — бок травы, 2 — земля, 3 — камень)
  var BLOCK_INFO = {
    0: { id: 0, key: 'air', name: 'Воздух', tiles: { top: 0, side: 0, bottom: 0 } },
    1: { id: 1, key: 'grass', name: 'Трава', tiles: { top: 0, side: 1, bottom: 2 }, color: '#6aaa44' },
    2: { id: 2, key: 'stone', name: 'Камень', tiles: { top: 3, side: 3, bottom: 3 }, color: '#808086' }
  };

  var AIR = BLOCK.AIR;
  var GRASS = BLOCK.GRASS;
  var STONE = BLOCK.STONE;

  function World(options) {
    var o = options || {};
    this.size = o.size || 64;
    this.grassLevel = o.grassLevel === undefined ? 0 : o.grassLevel | 0;
    this.stoneDepth = o.stoneDepth === undefined ? 3 : Math.max(0, o.stoneDepth | 0);
    this.buildHeight = o.buildHeight === undefined ? 32 : Math.max(1, o.buildHeight | 0);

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

  /** Слой «уровня травы» — единственный, где новые блоки становятся травой. */
  World.prototype.blockTypeForY = function (y) {
    return y === this.grassLevel ? GRASS : STONE;
  };

  /** Каким был бы мир до любых действий игрока (нужно для сохранений и диффов). */
  World.prototype.baselineAt = function (x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    if (y === this.grassLevel) return GRASS;
    if (y < this.grassLevel) return STONE;
    return AIR;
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
        for (var y = this.minY; y <= this.grassLevel; y++) {
          this.blocks.set(x + ',' + y + ',' + z, y === this.grassLevel ? GRASS : STONE);
        }
      }
    }
    this.revision++;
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
