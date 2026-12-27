/*
 * CrAIftMine — построение геометрии чанка.
 * На вход: World. На выход: обычные массивы (positions/normals/uvs/colors/indices),
 * которые движок заворачивает в THREE.BufferGeometry. Без зависимостей — тестируется в Node.
 *
 * Фичи: отсечение невидимых граней, атлас на 11 тайлов, ambient occlusion по углам.
 */
(function (root, factory) {
  'use strict';
  var worldApi = {};
  if (typeof module === 'object' && module.exports) {
    worldApi = require('./world.js');
  } else if (root && root.CrAIftMine) {
    worldApi = root.CrAIftMine;
  }
  var api = factory(worldApi);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.CrAIftMine = root.CrAIftMine || {};
    root.CrAIftMine.ATLAS_TILES = api.ATLAS_TILES;
    root.CrAIftMine.AO_LEVELS = api.AO_LEVELS;
    root.CrAIftMine.FACES = api.FACES;
    root.CrAIftMine.buildChunkData = api.buildChunkData;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (worldApi) {
  'use strict';

  var ATLAS_TILES = 11;
  var BLOCK_INFO = (worldApi && worldApi.BLOCK_INFO) || {};

  // Множители затенения для 4 уровней AO (0 — самый затенённый угол).
  var AO_LEVELS = [0.55, 0.72, 0.87, 1.0];

  /*
   * Порядок углов у всех граней один и тот же: индексы (0,1,2, 2,1,3)
   * дают два треугольника с правильным обходом против часовой стрелки.
   * axisA/axisB — две оси, лежащие в плоскости грани (нужны для AO).
   */
  var FACES = [
    {
      dir: [-1, 0, 0], kind: 'side', axisA: 1, axisB: 2,
      corners: [
        { pos: [0, 1, 0], uv: [0, 1] },
        { pos: [0, 0, 0], uv: [0, 0] },
        { pos: [0, 1, 1], uv: [1, 1] },
        { pos: [0, 0, 1], uv: [1, 0] }
      ]
    },
    {
      dir: [1, 0, 0], kind: 'side', axisA: 1, axisB: 2,
      corners: [
        { pos: [1, 1, 1], uv: [0, 1] },
        { pos: [1, 0, 1], uv: [0, 0] },
        { pos: [1, 1, 0], uv: [1, 1] },
        { pos: [1, 0, 0], uv: [1, 0] }
      ]
    },
    {
      dir: [0, -1, 0], kind: 'bottom', axisA: 0, axisB: 2,
      corners: [
        { pos: [1, 0, 1], uv: [1, 0] },
        { pos: [0, 0, 1], uv: [0, 0] },
        { pos: [1, 0, 0], uv: [1, 1] },
        { pos: [0, 0, 0], uv: [0, 1] }
      ]
    },
    {
      dir: [0, 1, 0], kind: 'top', axisA: 0, axisB: 2,
      corners: [
        { pos: [0, 1, 1], uv: [1, 1] },
        { pos: [1, 1, 1], uv: [0, 1] },
        { pos: [0, 1, 0], uv: [1, 0] },
        { pos: [1, 1, 0], uv: [0, 0] }
      ]
    },
    {
      dir: [0, 0, -1], kind: 'side', axisA: 0, axisB: 1,
      corners: [
        { pos: [1, 0, 0], uv: [0, 0] },
        { pos: [0, 0, 0], uv: [1, 0] },
        { pos: [1, 1, 0], uv: [0, 1] },
        { pos: [0, 1, 0], uv: [1, 1] }
      ]
    },
    {
      dir: [0, 0, 1], kind: 'side', axisA: 0, axisB: 1,
      corners: [
        { pos: [0, 0, 1], uv: [0, 0] },
        { pos: [1, 0, 1], uv: [1, 0] },
        { pos: [0, 1, 1], uv: [0, 1] },
        { pos: [1, 1, 1], uv: [1, 1] }
      ]
    }
  ];

  function tileFor(type, kind) {
    var info = BLOCK_INFO[type];
    if (!info || !info.tiles) return 3;
    return info.tiles[kind];
  }

  /**
   * AO для одного угла грани.
   * Смотрим три соседа у грани: side1, side2 и угол между ними.
   */
  function cornerShade(world, bx, by, bz, face, corner) {
    var a = face.axisA;
    var b = face.axisB;
    var sa = corner.pos[a] ? 1 : -1;
    var sb = corner.pos[b] ? 1 : -1;

    var d1 = [face.dir[0], face.dir[1], face.dir[2]];
    d1[a] += sa;
    var d2 = [face.dir[0], face.dir[1], face.dir[2]];
    d2[b] += sb;
    var d3 = [face.dir[0], face.dir[1], face.dir[2]];
    d3[a] += sa;
    d3[b] += sb;

    var s1 = world.isSolid(bx + d1[0], by + d1[1], bz + d1[2]) ? 1 : 0;
    var s2 = world.isSolid(bx + d2[0], by + d2[1], bz + d2[2]) ? 1 : 0;
    var s3 = world.isSolid(bx + d3[0], by + d3[1], bz + d3[2]) ? 1 : 0;

    var level = (s1 && s2) ? 0 : 3 - (s1 + s2 + s3);
    return AO_LEVELS[level];
  }

  /**
   * Собирает данные меша для квадратного участка мира [x0..x0+size-1] × [z0..z0+size-1].
   */
  function buildChunkData(world, x0, z0, size) {
    var positions = [];
    var normals = [];
    var uvs = [];
    var colors = [];
    var indices = [];

    var x1 = x0 + size - 1;
    var z1 = z0 + size - 1;

    for (var y = world.minY; y <= world.maxY; y++) {
      for (var z = z0; z <= z1; z++) {
        for (var x = x0; x <= x1; x++) {
          var type = world.get(x, y, z);
          if (!type) continue;

          for (var f = 0; f < FACES.length; f++) {
            var face = FACES[f];
            var fx = face.dir[0];
            var fy = face.dir[1];
            var fz = face.dir[2];
            if (world.isSolid(x + fx, y + fy, z + fz)) continue;

            var tile = tileFor(type, face.kind);
            var base = positions.length / 3;

            for (var c = 0; c < 4; c++) {
              var corner = face.corners[c];
              positions.push(x + corner.pos[0], y + corner.pos[1], z + corner.pos[2]);
              normals.push(fx, fy, fz);
              uvs.push((tile + corner.uv[0]) / ATLAS_TILES, corner.uv[1]);
              var shade = cornerShade(world, x, y, z, face, corner);
              colors.push(shade, shade, shade);
            }

            indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
          }
        }
      }
    }

    return {
      positions: positions,
      normals: normals,
      uvs: uvs,
      colors: colors,
      indices: indices,
      faceCount: indices.length / 6,
      vertexCount: positions.length / 3
    };
  }

  return {
    ATLAS_TILES: ATLAS_TILES,
    AO_LEVELS: AO_LEVELS,
    FACES: FACES,
    buildChunkData: buildChunkData
  };
});
