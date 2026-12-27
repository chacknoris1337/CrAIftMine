/*
 * CrAIftMine — движок игры (three.js).
 * Загружается после shared/vendor/three.min.js, shared/world.js, shared/mesher.js.
 * Версия игры — это конфиг, который передаётся в CrAIftMine.start({...}).
 */
(function (global) {
  'use strict';

  var CM = global.CrAIftMine = global.CrAIftMine || {};

  var DEFAULTS = {
    id: 'dev',
    version: 'v0.0.0',
    name: 'CrAIftMine',
    tagline: '',
    features: [],
    worldSize: 64,
    grassLevel: 0,
    stoneDepth: 3,
    buildHeight: 32,
    spawnX: 0.5,
    spawnZ: 0.5,
    canPlace: true,
    canBreak: true,
    canFly: false,
    highlight: true,
    rulePanel: true,
    debugPanel: true,
    saveSlot: null,
    autosave: true,
    sounds: true,
    hills: 0,
    dirtDepth: 0,
    trees: false,
    caves: 0,
    mobs: false,
    mobLimit: 20,
    hotbar: false,
    intro: '',
    reach: 6,
    chunkSize: 16,
    sensitivity: 0.0022
  };

  var PLAYER_HALF = 0.3;
  var PLAYER_HEIGHT = 1.8;
  var EYE_HEIGHT = 1.62;
  var EPS = 0.001;
  var ACTION_INTERVAL = 0.18;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function createEl(tag, className, parent) {
    var node = global.document.createElement(tag);
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
  }

  function textEl(tag, className, parent, text) {
    var node = createEl(tag, className, parent);
    node.textContent = text;
    return node;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------------- атлас */

  function createAtlasTexture(THREE) {
    var TILE = 16;
    var TILES = CM.ATLAS_TILES || 11;
    var canvas = global.document.createElement('canvas');
    canvas.width = TILE * TILES;
    canvas.height = TILE;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var rand = mulberry32(0xc0ffee);

    function hexToRgb(hex) {
      var value = parseInt(String(hex).replace('#', ''), 16);
      return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    }

    function paint(tileIndex, colorFn) {
      for (var y = 0; y < TILE; y++) {
        for (var x = 0; x < TILE; x++) {
          var rgb = colorFn(x, y, rand());
          ctx.fillStyle = 'rgb(' + (rgb[0] | 0) + ',' + (rgb[1] | 0) + ',' + (rgb[2] | 0) + ')';
          ctx.fillRect(tileIndex * TILE + x, y, 1, 1);
        }
      }
    }

    // 0 — трава сверху
    paint(0, function (x, y, n) {
      var k = 0.86 + n * 0.28;
      var dark = ((x * 5 + y * 9) % 11 === 0) ? 0.82 : 1;
      return [104 * k * dark, 168 * k * dark, 66 * k * dark];
    });

    // 1 — бок травы: земля + рваная зелёная кромка сверху
    paint(1, function (x, y, n) {
      var k = 0.86 + n * 0.26;
      var edge = 3 + ((x * 7 + 3) % 3);
      if (y < edge) {
        return [98 * k, 156 * k, 62 * k];
      }
      var spec = ((x * 3 + y * 5) % 9 === 0) ? 0.86 : 1;
      return [136 * k * spec, 100 * k * spec, 70 * k * spec];
    });

    // 2 — земля
    paint(2, function (x, y, n) {
      var k = 0.82 + n * 0.3;
      var spec = ((x * 5 + y * 11) % 7 === 0) ? 0.85 : 1;
      return [134 * k * spec, 98 * k * spec, 68 * k * spec];
    });

    // 3 — камень
    paint(3, function (x, y, n) {
      var k = 0.8 + n * 0.3;
      var blotch = ((x * 3 + y * 5) % 11 < 2) ? 0.86 : 1;
      return [128 * k * blotch, 128 * k * blotch, 134 * k * blotch];
    });

    // 4 — булыжник: крупные округлые камни со швами
    paint(4, function (x, y, n) {
      var row = Math.floor(y / 5);
      var offset = row % 2 ? 2 : 0;
      var cellX = Math.floor((x + offset) / 5);
      var seam = y % 5 === 4 || (x + offset) % 5 === 4;
      var tones = ['#7f8086', '#8c8d93', '#73747a', '#94959b', '#7a7b81'];
      var rgb = hexToRgb(tones[(cellX * 7 + row * 13) % tones.length]);
      if (seam) {
        var dark = 0.45 + n * 0.1;
        return [rgb[0] * dark, rgb[1] * dark, rgb[2] * dark];
      }
      var k = 0.92 + n * 0.18;
      return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
    });

    // 5 — доски: горизонтальные половицы со швами и волокнами
    paint(5, function (x, y, n) {
      var board = Math.floor(y / 4);
      var seam = y % 4 === 3;
      var joint = (x + board * 5) % 16 === 0;
      var grain = ((x * 7 + y * 3 + board * 11) % 9 === 0) ? 0.88 : 1;
      var tones = ['#bd9155', '#b58a4f', '#a97f47', '#c09456'];
      var rgb = hexToRgb(tones[board % tones.length]);
      if (seam) return [rgb[0] * 0.62, rgb[1] * 0.62, rgb[2] * 0.6];
      if (joint) return [rgb[0] * 0.72, rgb[1] * 0.7, rgb[2] * 0.66];
      var k = (0.92 + n * 0.16) * grain;
      return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
    });

    // 6 — кирпичи: кладка со светлым раствором
    paint(6, function (x, y, n) {
      var row = Math.floor(y / 4);
      var shifted = (x + (row % 2 ? 4 : 0)) % 8;
      var mortar = y % 4 === 3 || shifted === 7;
      var tones = ['#a5503c', '#b25a44', '#944838', '#ad5540'];
      var rgb = hexToRgb(tones[(row * 3 + Math.floor(shifted / 4)) % tones.length]);
      if (mortar) {
        var m = 0.92 + n * 0.12;
        return [196 * m, 186 * m, 172 * m];
      }
      var k = 0.9 + n * 0.2;
      return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
    });

    // 7 — шерсть: мягкий светлый пух
    paint(7, function (x, y, n) {
      var fluff = ((x * 5 + y * 7) % 5 === 0) ? 0.94 : 1;
      var k = (0.94 + n * 0.1) * fluff;
      return [236 * k, 233 * k, 224 * k];
    });

    // 8 — бок дерева: вертикальные борозды коры
    paint(8, function (x, y, n) {
      var groove = (x % 4 === 1) || ((x * 3 + y) % 13 === 0);
      var k = 0.82 + n * 0.24;
      if (groove) {
        return [74 * k, 52 * k, 30 * k];
      }
      var bark = 0.95 + ((y * 5 + x * 3) % 7 === 0 ? 0.1 : 0);
      return [112 * k * bark, 80 * k * bark, 46 * k * bark];
    });

    // 9 — спил дерева: годовые кольца
    paint(9, function (x, y, n) {
      var dx = x - 7.5;
      var dy = y - 7.5;
      var radius = Math.sqrt(dx * dx + dy * dy);
      var ring = Math.floor(radius) % 3;
      var k = 0.88 + n * 0.16;
      if (radius > 6.6) {
        return [98 * k, 68 * k, 38 * k];
      }
      if (ring === 0) {
        return [176 * k, 132 * k, 78 * k];
      }
      return [146 * k, 106 * k, 60 * k];
    });

    // 10 — листва: плотная зелёная масса с просветами
    paint(10, function (x, y, n) {
      var hole = ((x * 7 + y * 11) % 17 === 0) || ((x * 3 + y * 5) % 23 === 0);
      var k = 0.78 + n * 0.34;
      if (hole) {
        return [30 * k, 62 * k, 24 * k];
      }
      var tint = ((x + y * 2) % 6 === 0) ? 1.12 : 1;
      return [62 * k * tint, 124 * k * tint, 48 * k * tint];
    });

    var texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    if ('encoding' in texture) texture.encoding = THREE.sRGBEncoding;
    texture.needsUpdate = true;
    return texture;
  }

  /* --------------------------------------------------------------- игрок */

  function start(userConfig) {
    var document = global.document;
    var THREE = global.THREE;

    var config = {};
    for (var key in DEFAULTS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULTS, key)) {
        config[key] = userConfig && userConfig[key] !== undefined ? userConfig[key] : DEFAULTS[key];
      }
    }
    if (userConfig) {
      for (var extra in userConfig) {
        if (Object.prototype.hasOwnProperty.call(userConfig, extra) && !(extra in config)) config[extra] = userConfig[extra];
      }
    }

    function fatal(message) {
      var panel = createEl('div', 'mc-fatal', document.body);
      textEl('h2', null, panel, 'CrAIftMine не запустился');
      textEl('p', null, panel, message);
      console.error('[CrAIftMine]', message);
      return null;
    }

    if (!THREE) return fatal('Библиотека three.js не загрузилась. Проверьте shared/vendor/three.min.js.');
    if (!CM.World || !CM.buildChunkData || !CM.BLOCK) return fatal('Не загрузился движок мира (shared/world.js, shared/mesher.js).');

    var BLOCK = CM.BLOCK;
    var BLOCK_INFO = CM.BLOCK_INFO;
    var world = new CM.World({
      size: config.worldSize,
      grassLevel: config.grassLevel,
      stoneDepth: config.stoneDepth,
      buildHeight: config.buildHeight,
      hills: config.hills,
      dirtDepth: config.dirtDepth,
      trees: config.trees,
      caves: config.caves
    });

    var player = {
      x: config.spawnX,
      y: world.grassLevel + 1,
      z: config.spawnZ,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      onGround: false,
      flying: false,
      wantJump: false
    };
    var savedPlayerRestored = false;

    /* ----------------------------------------------------------- renderer */

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      return fatal('WebGL недоступен в этом браузере. Включите аппаратное ускорение и обновите страницу.');
    }
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(global.innerWidth, global.innerHeight);
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.domElement.className = 'mc-canvas';
    document.body.appendChild(renderer.domElement);
    var canvas = renderer.domElement;

    var scene = new THREE.Scene();
    var horizonColor = 0xcfe7ff;
    scene.fog = new THREE.Fog(horizonColor, config.worldSize * 0.9, config.worldSize * 2.3);

    var camera = new THREE.PerspectiveCamera(75, global.innerWidth / global.innerHeight, 0.05, 2000);
    camera.rotation.order = 'YXZ';
    camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);

    scene.add(new THREE.HemisphereLight(0xdfefff, 0x78895f, 0.62));
    var sun = new THREE.DirectionalLight(0xfff8e8, 0.78);
    sun.position.set(0.45, 1, 0.35).normalize().multiplyScalar(100);
    scene.add(sun);

    // Небо: голубой градиент, без облаков.
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(800, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: {
          topColor: { value: new THREE.Color(0x3f86e0) },
          bottomColor: { value: new THREE.Color(0xdcf0ff) },
          exponent: { value: 0.8 }
        },
        vertexShader: [
          'varying vec3 vDir;',
          'void main() {',
          '  vDir = normalize(position);',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 topColor;',
          'uniform vec3 bottomColor;',
          'uniform float exponent;',
          'varying vec3 vDir;',
          'void main() {',
          '  float h = clamp(vDir.y, 0.0, 1.0);',
          '  vec3 color = mix(bottomColor, topColor, pow(h, exponent));',
          '  gl_FragColor = vec4(color, 1.0);',
          '}'
        ].join('\n'),
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      })
    );
    sky.frustumCulled = false;
    sky.renderOrder = -1000;
    sky.position.set(camera.position.x, camera.position.y, camera.position.z);
    scene.add(sky);

    /* ------------------------------------------------------------ блоки */

    var atlas = createAtlasTexture(THREE);
    var material = new THREE.MeshLambertMaterial({
      map: atlas,
      vertexColors: true
    });

    var CHUNK = config.chunkSize;
    var chunksPerSide = Math.ceil(world.size / CHUNK);
    var chunkMeshes = new Map();
    var dirtyChunks = new Set();

    function chunkKey(cx, cz) {
      return cx + ':' + cz;
    }

    function chunkCoord(value) {
      return Math.floor((value - world.minX) / CHUNK);
    }

    function chunkOrigin(index) {
      return world.minX + index * CHUNK;
    }

    function buildGeometry(data) {
      var geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
      geometry.setIndex(data.indices);
      geometry.computeBoundingSphere();
      return geometry;
    }

    function rebuildChunk(cx, cz) {
      if (cx < 0 || cz < 0 || cx >= chunksPerSide || cz >= chunksPerSide) return;
      var key = chunkKey(cx, cz);
      var existing = chunkMeshes.get(key);
      if (existing) {
        scene.remove(existing);
        existing.geometry.dispose();
        chunkMeshes.delete(key);
      }
      var data = CM.buildChunkData(world, chunkOrigin(cx), chunkOrigin(cz), CHUNK);
      if (!data.faceCount) return;
      var mesh = new THREE.Mesh(buildGeometry(data), material);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
      chunkMeshes.set(key, mesh);
    }

    function markBlockDirty(x, z) {
      var cx = chunkCoord(x);
      var cz = chunkCoord(z);
      dirtyChunks.add(chunkKey(cx, cz));
      var localX = x - chunkOrigin(cx);
      var localZ = z - chunkOrigin(cz);
      if (localX === 0) dirtyChunks.add(chunkKey(cx - 1, cz));
      if (localX === CHUNK - 1) dirtyChunks.add(chunkKey(cx + 1, cz));
      if (localZ === 0) dirtyChunks.add(chunkKey(cx, cz - 1));
      if (localZ === CHUNK - 1) dirtyChunks.add(chunkKey(cx, cz + 1));
    }

    function processDirtyChunks(limit) {
      var processed = 0;
      dirtyChunks.forEach(function (key) {
        if (processed >= limit) return;
        dirtyChunks.delete(key);
        var parts = key.split(':');
        rebuildChunk(parts[0] | 0, parts[1] | 0);
        processed++;
      });
    }

    function rebuildAllChunks() {
      chunkMeshes.forEach(function (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
      });
      chunkMeshes.clear();
      dirtyChunks.clear();
      for (var cx = 0; cx < chunksPerSide; cx++) {
        for (var cz = 0; cz < chunksPerSide; cz++) {
          rebuildChunk(cx, cz);
        }
      }
    }

    /* ------------------------------------------------------ подсветка цели */

    var highlight = null;
    if (config.highlight) {
      highlight = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
        new THREE.LineBasicMaterial({ color: 0x101010, transparent: true, opacity: 0.55 })
      );
      highlight.visible = false;
      scene.add(highlight);
    }

    var lookDir = new THREE.Vector3();

    function currentTarget() {
      camera.getWorldDirection(lookDir);
      return world.raycast(
        { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        { x: lookDir.x, y: lookDir.y, z: lookDir.z },
        config.reach
      );
    }

    function playerBox() {
      return {
        minX: player.x - PLAYER_HALF,
        maxX: player.x + PLAYER_HALF,
        minY: player.y,
        maxY: player.y + PLAYER_HEIGHT,
        minZ: player.z - PLAYER_HALF,
        maxZ: player.z + PLAYER_HALF
      };
    }

    function blockHitsPlayer(x, y, z) {
      return world.blockIntersectsBox(x, y, z, playerBox());
    }

    /* --------------------------------------------------------------- Стивы */

    var mobs = [];
    var MOB_LIMIT = Math.max(1, config.mobLimit | 0);
    var mobBox = null;
    var mobMaterials = {};

    function mobMaterial(color) {
      if (!mobMaterials[color]) {
        mobMaterials[color] = new THREE.MeshLambertMaterial({ color: color });
      }
      return mobMaterials[color];
    }

    function mobPart(parent, size, position, color) {
      var mesh = new THREE.Mesh(mobBox, mobMaterial(color));
      mesh.scale.set(size[0], size[1], size[2]);
      mesh.position.set(position[0], position[1], position[2]);
      parent.add(mesh);
      return mesh;
    }

    /** Стив: голубая майка, синие штаны, коричневые ботинки, шевелящиеся руки/ноги/голова. */
    function createSteve() {
      if (!mobBox) mobBox = new THREE.BoxGeometry(1, 1, 1);
      var SHIRT = 0x4aa3df;
      var PANTS = 0x2e4f9e;
      var BOOTS = 0x6b4a2f;
      var SKIN = 0xd9a06a;
      var HAIR = 0x4a3324;

      var group = new THREE.Group();
      group.name = 'steve';
      mobPart(group, [0.66, 0.72, 0.36], [0, 1.22, 0], SHIRT);

      var head = new THREE.Group();
      head.position.set(0, 1.58, 0);
      group.add(head);
      mobPart(head, [0.56, 0.56, 0.56], [0, 0.28, 0], SKIN);
      mobPart(head, [0.58, 0.12, 0.58], [0, 0.56, 0], HAIR);
      mobPart(head, [0.1, 0.1, 0.05], [-0.13, 0.3, 0.29], 0x2c2c2c);
      mobPart(head, [0.1, 0.1, 0.05], [0.13, 0.3, 0.29], 0x2c2c2c);

      function makeArm(side) {
        var pivot = new THREE.Group();
        pivot.position.set(side * 0.44, 1.54, 0);
        group.add(pivot);
        mobPart(pivot, [0.22, 0.62, 0.22], [0, -0.31, 0], SHIRT);
        mobPart(pivot, [0.2, 0.16, 0.2], [0, -0.67, 0], SKIN);
        return pivot;
      }

      function makeLeg(side) {
        var pivot = new THREE.Group();
        pivot.position.set(side * 0.17, 0.86, 0);
        group.add(pivot);
        mobPart(pivot, [0.24, 0.86, 0.24], [0, -0.43, 0], PANTS);
        mobPart(pivot, [0.26, 0.14, 0.3], [0, -0.79, 0.03], BOOTS);
        return pivot;
      }

      var steve = {
        group: group,
        head: head,
        armLeft: makeArm(1),
        armRight: makeArm(-1),
        legLeft: makeLeg(1),
        legRight: makeLeg(-1),
        x: 0, y: 0, z: 0,
        dir: 0,
        speed: 2,
        phase: 0,
        timer: 0,
        stride: 0
      };
      group.scale.set(0.88, 0.88, 0.88);
      return steve;
    }

    function groundHeightAt(x, z) {
      return world.columnHeight(Math.floor(x), Math.floor(z)) + 1;
    }

    function turnSteve(steve) {
      steve.dir += (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 3 + Math.random() * Math.PI * 0.7);
      steve.timer = 1.1 + Math.random() * 2.6;
    }

    function spawnSteve() {
      if (!config.mobs) {
        toast('В этой версии Стивы не спавнятся');
        return null;
      }
      if (mobs.length >= MOB_LIMIT) {
        toast('Стивов уже ' + MOB_LIMIT + ' — больше не помещается');
        return null;
      }
      var steve = createSteve();
      var angle = Math.random() * Math.PI * 2;
      var distance = 3 + Math.random() * 4;
      steve.x = clamp(player.x + Math.cos(angle) * distance, world.minX + 1.5, world.maxX + 0.5);
      steve.z = clamp(player.z + Math.sin(angle) * distance, world.minZ + 1.5, world.maxZ + 0.5);
      steve.dir = Math.random() * Math.PI * 2;
      steve.speed = 1.6 + Math.random() * 1.5;
      steve.timer = 0.8 + Math.random() * 2;
      steve.phase = Math.random() * Math.PI * 2;
      steve.y = groundHeightAt(steve.x, steve.z);
      steve.group.position.set(steve.x, steve.y, steve.z);
      steve.group.rotation.y = Math.PI / 2 - steve.dir;
      scene.add(steve.group);
      mobs.push(steve);
      toast('Стив заспавнен · всего ' + mobs.length);
      return steve;
    }

    function clearMobs() {
      for (var i = 0; i < mobs.length; i++) scene.remove(mobs[i].group);
      mobs.length = 0;
    }

    function updateMobs(dt) {
      for (var i = 0; i < mobs.length; i++) {
        var steve = mobs[i];
        steve.timer -= dt;
        if (steve.timer <= 0) turnSteve(steve);

        var nx = steve.x + Math.cos(steve.dir) * steve.speed * dt;
        var nz = steve.z + Math.sin(steve.dir) * steve.speed * dt;
        var moved = false;

        if (world.inBoundsXZ(Math.floor(nx), Math.floor(nz))) {
          var ground = groundHeightAt(nx, nz);
          if (ground <= steve.y + 1) {
            steve.x = nx;
            steve.z = nz;
            steve.y = ground;
            moved = true;
          }
        }
        if (!moved) turnSteve(steve);

        steve.stride = moved ? steve.speed : 0;
        steve.phase += dt * (3.4 + steve.stride * 2.4);
        var swing = moved ? 0.85 : 0.1;
        var sin = Math.sin(steve.phase);
        steve.legLeft.rotation.x = sin * swing;
        steve.legRight.rotation.x = -sin * swing;
        steve.armLeft.rotation.x = -sin * swing * 0.95;
        steve.armRight.rotation.x = sin * swing * 0.95;
        steve.armLeft.rotation.z = 0.07;
        steve.armRight.rotation.z = -0.07;
        steve.head.rotation.y = Math.sin(steve.phase * 0.42) * 0.5;
        steve.head.rotation.x = Math.sin(steve.phase * 0.9) * 0.09;

        steve.group.position.set(steve.x, steve.y, steve.z);
        steve.group.rotation.y = Math.PI / 2 - steve.dir;
      }
    }

    /* --------------------------------------------------------------- звук */

    var audioCtx = null;
    var noiseBuffer = null;
    var soundEnabled = !!config.sounds;

    function initAudio() {
      if (!config.sounds || audioCtx) return;
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return;
      try {
        audioCtx = new Ctx();
        var length = Math.floor(audioCtx.sampleRate * 0.16);
        noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
        var data = noiseBuffer.getChannelData(0);
        for (var i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
        }
      } catch (err) {
        audioCtx = null;
      }
    }

    function playSound(kind) {
      if (!soundEnabled || !audioCtx || !noiseBuffer) return;
      try {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var source = audioCtx.createBufferSource();
        source.buffer = noiseBuffer;
        var filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = kind === 'break' ? 850 : 1800;
        var gain = audioCtx.createGain();
        var now = audioCtx.currentTime;
        var duration = kind === 'break' ? 0.14 : 0.09;
        gain.gain.setValueAtTime(kind === 'break' ? 0.22 : 0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        source.start(now);
        source.stop(now + duration);
      } catch (err) {
        /* звук не критичен */
      }
    }

    /* ---------------------------------------------------------------- HUD */

    var hud = createEl('div', 'mc-hud', document.body);
    var crosshair = createEl('div', 'mc-crosshair', hud);

    var badge = createEl('div', 'mc-badge', hud);
    textEl('strong', 'mc-badge-name', badge, config.name);
    textEl('span', 'mc-badge-version', badge, config.version);
    if (config.tagline) textEl('span', 'mc-badge-tagline', badge, config.tagline);

    var fpsEl = textEl('div', 'mc-fps', hud, '— FPS');

    var controls = createEl('div', 'mc-controls-hint', hud);
    var hintParts = ['WASD — идти', 'Пробел — прыжок', 'Shift — бег'];
    if (config.canBreak) hintParts.push('ЛКМ — сломать');
    if (config.canPlace) hintParts.push('ПКМ — поставить');
    if (config.hotbar) hintParts.push('1–7 — блок');
    if (config.mobs) hintParts.push('G — Стив');
    if (config.canFly) hintParts.push('F — полёт');
    if (config.debugPanel) hintParts.push('F3 — отладка');
    hintParts.push('ESC — пауза');
    controls.textContent = hintParts.join(' · ');

    var rulePanel = null;
    var ruleSwatch = null;
    var ruleName = null;
    if (config.rulePanel) {
      rulePanel = createEl('div', 'mc-rule', hud);
      textEl('span', 'mc-rule-label', rulePanel, 'Поставится');
      var ruleBlock = createEl('span', 'mc-rule-block', rulePanel);
      ruleSwatch = createEl('i', 'mc-swatch', ruleBlock);
      ruleName = textEl('span', 'mc-rule-name', ruleBlock, '—');
    }

    /* -------------------------------------------------------------- хотбар */

    var hotbar = null;
    var hotbarSlots = [];
    var selectedSlot = 0;

    if (config.hotbar) {
      var hotbarTypes = [];
      Object.keys(BLOCK_INFO).forEach(function (idKey) {
        var info = BLOCK_INFO[idKey];
        if (info && info.placeable) hotbarTypes.push(info.id);
      });
      hotbarTypes.sort(function (a, b) { return a - b; });

      hotbarSlots = [{ type: null, name: 'Авто', color: '#8fbf74' }].concat(hotbarTypes.map(function (id) {
        return { type: id, name: BLOCK_INFO[id].name, color: BLOCK_INFO[id].color };
      }));

      hotbar = createEl('div', 'mc-hotbar', hud);
      hotbarSlots.forEach(function (slot, index) {
        var el = createEl('button', 'mc-slot' + (index === 0 ? ' is-active' : ''), hotbar);
        el.type = 'button';
        el.setAttribute('data-slot', String(index));
        el.setAttribute('data-block', slot.type === null ? 'auto' : BLOCK_INFO[slot.type].key);
        el.setAttribute('title', slot.name + ' — клавиша ' + (index + 1));
        var swatch = createEl('i', 'mc-slot-swatch', el);
        if (slot.type === null) {
          swatch.classList.add('mc-slot-auto');
          swatch.textContent = 'А';
        } else {
          swatch.style.background = slot.color;
        }
        textEl('span', 'mc-slot-name', el, slot.name);
        textEl('span', 'mc-slot-key', el, String(index + 1));
        el.addEventListener('click', function (event) {
          event.stopPropagation();
          selectSlot(index);
        });
      });
    }

    function selectSlot(index) {
      if (!hotbarSlots.length) return;
      var next = ((index % hotbarSlots.length) + hotbarSlots.length) % hotbarSlots.length;
      if (next === selectedSlot) return;
      selectedSlot = next;
      if (hotbar) {
        var nodes = hotbar.querySelectorAll('.mc-slot');
        for (var i = 0; i < nodes.length; i++) {
          nodes[i].classList.toggle('is-active', i === selectedSlot);
        }
      }
      toast('Блок: ' + hotbarSlots[selectedSlot].name);
      ruleKey = '';
    }

    /** Какой блок поставится в клетку (x, y, z) при текущем выборе в хотбаре. */
    function placeTypeAt(y, x, z) {
      var slot = hotbarSlots[selectedSlot];
      if (!slot || slot.type === null || slot.type === undefined) {
        return world.blockTypeForY(y, x, z);
      }
      return slot.type;
    }

    var debugEl = createEl('pre', 'mc-debug is-hidden', hud);

    var toastEl = createEl('div', 'mc-toast is-hidden', hud);
    var toastTimer = null;

    function toast(message) {
      toastEl.textContent = message;
      toastEl.classList.remove('is-hidden');
      if (toastTimer) global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(function () {
        toastEl.classList.add('is-hidden');
      }, 2200);
    }

    function keyList() {
      var rows = [
        ['WASD', 'движение'],
        ['Пробел', 'прыжок'],
        ['Shift', config.canFly ? 'ускорение' : 'бег'],
        ['ЛКМ', config.canBreak ? 'сломать блок' : 'недоступно'],
        ['ПКМ', config.canPlace ? 'поставить блок' : 'недоступно']
      ];
      if (config.canFly) rows.push(['F', 'режим полёта'], ['Ctrl', 'вниз (в полёте)']);
      if (config.hotbar) rows.push(['1–7', 'выбор блока'], ['Колесо', 'следующий блок']);
      if (config.mobs) rows.push(['G', 'заспавнить Стива']);
      if (config.debugPanel) rows.push(['F3', 'отладка']);
      if (config.sounds) rows.push(['M', 'звук']);
      rows.push(['ESC', 'пауза']);
      return rows;
    }

    function keysMarkup() {
      return keyList().map(function (row) {
        return '<div class="mc-key"><kbd>' + row[0] + '</kbd><span>' + row[1] + '</span></div>';
      }).join('');
    }

    function safeText(value) {
      return String(value === undefined || value === null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    var chipsMarkup = '';
    if (config.features && config.features.length) {
      chipsMarkup = '<div class="mc-chips">' + config.features.map(function (feature) {
        return '<span class="mc-chip">' + safeText(feature) + '</span>';
      }).join('') + '</div>';
    }

    function introText() {
      if (config.intro) return config.intro;
      var shape = config.hills ? 'Холмистый мир' : 'Плоский мир';
      var blocks = config.hotbar
        ? 'из травы, камня, булыжника, досок, кирпичей и шерсти'
        : 'из травы и камня';
      return shape + ' ' + blocks + '. Кликните по миру, чтобы захватить курсор.';
    }

    var startOverlay = createEl('div', 'mc-overlay', document.body);
    startOverlay.innerHTML =
      '<div class="mc-panel">' +
      '  <div class="mc-panel-head">' +
      '    <h1>CrAIftMine</h1>' +
      '    <span class="mc-panel-tag">' + safeText(config.version) + (config.tagline ? ' · ' + safeText(config.tagline) : '') + '</span>' +
      '  </div>' +
      '  <p class="mc-panel-text">' + safeText(introText()) + '</p>' +
      chipsMarkup +
      '  <button type="button" class="mc-btn mc-btn-primary" data-action="play">Играть</button>' +
      '  <div class="mc-keys">' + keysMarkup() + '</div>' +
      '  <p class="mc-panel-foot">Клик по фону тоже запускает игру.</p>' +
      '</div>';

    var pauseOverlay = createEl('div', 'mc-overlay is-hidden', document.body);
    var saveMarkup = '';
    if (config.saveSlot) {
      saveMarkup =
        '<div class="mc-panel-actions">' +
        '  <button type="button" class="mc-btn" data-action="save">Сохранить</button>' +
        '  <button type="button" class="mc-btn" data-action="load">Загрузить</button>' +
        '  <button type="button" class="mc-btn" data-action="new-world">Новый мир</button>' +
        '</div>' +
        '<p class="mc-panel-foot">Мир сохраняется в браузере и автоматически пишется при паузе.</p>';
    }
    pauseOverlay.innerHTML =
      '<div class="mc-panel">' +
      '  <div class="mc-panel-head">' +
      '    <h1>Пауза</h1>' +
      '    <span class="mc-panel-tag">' + safeText(config.version) + '</span>' +
      '  </div>' +
      '  <button type="button" class="mc-btn mc-btn-primary" data-action="play">Продолжить</button>' +
      saveMarkup +
      '  <div class="mc-keys">' + keysMarkup() + '</div>' +
      '</div>';

    /* ------------------------------------------------------------- ввод */

    var keys = new Set();
    var mouseLeft = false;
    var mouseRight = false;
    var breakCooldown = 0;
    var placeCooldown = 0;
    var locked = false;
    var started = false;
    var debugVisible = false;
    // если браузер не даёт захватить курсор (например, страница внутри iframe),
    // включаем «мышь без захвата» — игра остаётся полностью играбельной
    var fallbackLook = false;
    var fallbackPaused = false;

    function isRunning() {
      return locked || (fallbackLook && !fallbackPaused);
    }

    function enableFallbackLook() {
      if (fallbackLook) return;
      fallbackLook = true;
      fallbackPaused = false;
      started = true;
      setOverlays(false);
      toast('Курсор не захватился — играем без захвата. ESC — пауза');
    }

    function requestLock() {
      initAudio();
      if (document.pointerLockElement === canvas) return;
      if (fallbackLook) {
        fallbackPaused = false;
        started = true;
        setOverlays(false);
        return;
      }
      try {
        var result = canvas.requestPointerLock();
        if (result && typeof result.catch === 'function') {
          result.catch(enableFallbackLook);
        }
      } catch (err) {
        enableFallbackLook();
      }
    }

    function setOverlays(paused) {
      startOverlay.classList.add('is-hidden');
      if (paused) pauseOverlay.classList.remove('is-hidden');
      else pauseOverlay.classList.add('is-hidden');
    }

    function doBreak() {
      if (!config.canBreak) return;
      var hit = currentTarget();
      if (!hit) return;
      world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
      markBlockDirty(hit.x, hit.z);
      playSound('break');
      stats.broken++;
    }

    function doPlace() {
      if (!config.canPlace) {
        toast('В этой версии нельзя ставить блоки');
        return;
      }
      var hit = currentTarget();
      if (!hit) return;
      var tx = hit.x + hit.nx;
      var ty = hit.y + hit.ny;
      var tz = hit.z + hit.nz;
      if (!world.inBounds(tx, ty, tz)) {
        toast('Дальше границы мира нельзя');
        return;
      }
      if (world.isSolid(tx, ty, tz)) return;
      if (blockHitsPlayer(tx, ty, tz)) return;
      var type = placeTypeAt(ty, tx, tz);
      world.set(tx, ty, tz, type);
      markBlockDirty(tx, tz);
      playSound('place');
      stats.placed++;
    }

    var stats = { placed: 0, broken: 0 };

    canvas.addEventListener('mousedown', function (event) {
      if (!isRunning()) {
        requestLock();
        return;
      }
      if (event.button === 0) {
        mouseLeft = true;
        breakCooldown = 0;
      } else if (event.button === 2) {
        mouseRight = true;
        placeCooldown = 0;
      }
    });

    global.addEventListener('mouseup', function (event) {
      if (event.button === 0) mouseLeft = false;
      if (event.button === 2) mouseRight = false;
    });

    document.addEventListener('contextmenu', function (event) {
      event.preventDefault();
    });

    document.addEventListener('mousemove', function (event) {
      if (!isRunning()) return;
      if (!locked && !fallbackLook) return;
      player.yaw -= event.movementX * config.sensitivity;
      player.pitch -= event.movementY * config.sensitivity;
      player.pitch = clamp(player.pitch, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
    });

    document.addEventListener('pointerlockchange', function () {
      locked = document.pointerLockElement === canvas;
      if (locked) {
        started = true;
        setOverlays(false);
      } else {
        mouseLeft = false;
        mouseRight = false;
        keys.clear();
        if (started) {
          setOverlays(true);
          if (config.saveSlot && config.autosave) saveWorld(true);
        }
      }
    });

    document.addEventListener('pointerlockerror', function () {
      enableFallbackLook();
    });

    function onKeyDown(event) {
      if (event.code === 'Escape' && fallbackLook && started && !fallbackPaused) {
        fallbackPaused = true;
        mouseLeft = false;
        mouseRight = false;
        keys.clear();
        setOverlays(true);
        if (config.saveSlot && config.autosave) saveWorld(true);
        return;
      }
      if (event.code === 'F3') {
        if (!config.debugPanel) return;
        event.preventDefault();
        debugVisible = !debugVisible;
        debugEl.classList.toggle('is-hidden', !debugVisible);
        return;
      }
      if (event.code === 'KeyG' && config.mobs) {
        event.preventDefault();
        spawnSteve();
        return;
      }
      if (config.hotbar && /^Digit[1-9]$/.test(event.code)) {
        event.preventDefault();
        selectSlot(parseInt(event.code.slice(5), 10) - 1);
        return;
      }
      if (event.code === 'KeyM') {
        if (!config.sounds) return;
        soundEnabled = !soundEnabled;
        toast(soundEnabled ? 'Звук включён' : 'Звук выключен');
        return;
      }
      if (event.code === 'KeyF' && config.canFly) {
        player.flying = !player.flying;
        player.vy = 0;
        toast(player.flying ? 'Полёт включён' : 'Полёт выключен');
        return;
      }
      if (event.code === 'Space' || event.code === 'Tab' || event.code.indexOf('Arrow') === 0) {
        event.preventDefault();
      }
      if (event.code === 'Space') player.wantJump = true;
      keys.add(event.code);
    }

    if (config.hotbar) {
      canvas.addEventListener('wheel', function (event) {
        if (!isRunning()) return;
        event.preventDefault();
        selectSlot(selectedSlot + (event.deltaY > 0 ? 1 : -1));
      }, { passive: false });
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', function (event) {
      keys.delete(event.code);
    });
    global.addEventListener('blur', function () {
      keys.clear();
      mouseLeft = false;
      mouseRight = false;
    });

    function handleActionButtons(event) {
      var button = event.target.closest ? event.target.closest('[data-action]') : null;
      if (!button) return false;
      event.stopPropagation();
      var action = button.getAttribute('data-action');
      if (action === 'play') requestLock();
      else if (action === 'save') saveWorld(false);
      else if (action === 'load') {
        if (loadWorld(false)) {
          rebuildAllChunks();
          if (!savedPlayerRestored) respawn(false);
        } else {
          toast('Сохранений пока нет');
        }
      } else if (action === 'new-world') {
        clearMobs();
        world.generate();
        rebuildAllChunks();
        respawn(false);
        saveWorld(true);
        toast('Мир пересоздан');
      }
      return true;
    }

    startOverlay.addEventListener('click', function (event) {
      if (handleActionButtons(event)) return;
      requestLock();
    });
    pauseOverlay.addEventListener('click', function (event) {
      if (handleActionButtons(event)) return;
      requestLock();
    });

    /* ------------------------------------------------------------ физика */

    function moveAxis(axis, delta) {
      if (!delta) return false;
      var p = player;
      if (axis === 0) p.x += delta;
      else if (axis === 1) p.y += delta;
      else p.z += delta;

      var minX = Math.floor(p.x - PLAYER_HALF + EPS);
      var maxX = Math.floor(p.x + PLAYER_HALF - EPS);
      var minY = Math.floor(p.y + EPS);
      var maxY = Math.floor(p.y + PLAYER_HEIGHT - EPS);
      var minZ = Math.floor(p.z - PLAYER_HALF + EPS);
      var maxZ = Math.floor(p.z + PLAYER_HALF - EPS);

      var collided = false;
      for (var y = minY; y <= maxY; y++) {
        for (var z = minZ; z <= maxZ; z++) {
          for (var x = minX; x <= maxX; x++) {
            if (!world.isSolid(x, y, z)) continue;
            collided = true;
            if (axis === 0) {
              p.x = delta > 0 ? x - PLAYER_HALF - EPS : x + 1 + PLAYER_HALF + EPS;
            } else if (axis === 1) {
              p.y = delta > 0 ? y - PLAYER_HEIGHT - EPS : y + 1 + EPS;
            } else {
              p.z = delta > 0 ? z - PLAYER_HALF - EPS : z + 1 + PLAYER_HALF + EPS;
            }
          }
        }
      }

      if (collided) {
        if (axis === 0) player.vx = 0;
        else if (axis === 2) player.vz = 0;
        else {
          if (delta < 0) player.onGround = true;
          player.vy = 0;
        }
      }
      return collided;
    }

    function spawnPoint() {
      var x = clamp(config.spawnX, world.minX + 0.7, world.maxX + 1 - 0.7);
      var z = clamp(config.spawnZ, world.minZ + 0.7, world.maxZ + 1 - 0.7);
      var fx = Math.floor(x);
      var fz = Math.floor(z);
      var y = world.grassLevel + 1;
      if (world.isSolid(fx, y, fz) || world.isSolid(fx, y + 1, fz)) {
        y = world.columnHeight(fx, fz) + 1;
      }
      return { x: x, y: y, z: z };
    }

    function respawn(notify) {
      var point = spawnPoint();
      player.x = point.x;
      player.y = point.y;
      player.z = point.z;
      player.vx = player.vy = player.vz = 0;
      player.yaw = 0;
      player.pitch = 0;
      camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
      if (notify) toast('Вы вернулись на точку появления');
    }

    function updatePlayer(dt) {
      var forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      var strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      if (forward && strafe) {
        forward *= 0.70710678;
        strafe *= 0.70710678;
      }
      var sinY = Math.sin(player.yaw);
      var cosY = Math.cos(player.yaw);
      var dirX = -sinY * forward + cosY * strafe;
      var dirZ = -cosY * forward - sinY * strafe;
      var sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

      var speed;
      if (player.flying) speed = sprint ? 18 : 10;
      else speed = sprint ? 6.8 : 4.5;

      player.vx = dirX * speed;
      player.vz = dirZ * speed;

      if (player.flying) {
        var vy = 0;
        if (keys.has('Space')) vy += speed * 0.85;
        if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')) vy -= speed * 0.85;
        player.vy = vy;
      } else {
        player.vy -= 28 * dt;
        if (player.vy < -55) player.vy = -55;
        if (player.wantJump && player.onGround) {
          player.vy = 8.6;
          player.onGround = false;
        }
      }
      player.wantJump = false;

      player.onGround = false;
      moveAxis(0, player.vx * dt);
      moveAxis(2, player.vz * dt);
      moveAxis(1, player.vy * dt);

      player.x = clamp(player.x, world.minX + PLAYER_HALF, world.maxX + 1 - PLAYER_HALF);
      player.z = clamp(player.z, world.minZ + PLAYER_HALF, world.maxZ + 1 - PLAYER_HALF);

      if (player.y < world.minY - 12) respawn(true);

      camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
    }

    /* ---------------------------------------------------------- сохранения */

    function serializeWorld() {
      var diff = [];
      // блоки, которые отличаются от исходного мира (постройки и замены)
      world.blocks.forEach(function (type, key) {
        var parts = key.split(',');
        var x = parts[0] | 0;
        var y = parts[1] | 0;
        var z = parts[2] | 0;
        if (type !== world.baselineAt(x, y, z)) diff.push([x, y, z, type]);
      });
      // блоки, которые игрок сломал (в исходном мире они были)
      for (var y = world.minY; y <= world.grassLevel; y++) {
        for (var z = world.minZ; z <= world.maxZ; z++) {
          for (var x = world.minX; x <= world.maxX; x++) {
            if (world.get(x, y, z) === BLOCK.AIR) diff.push([x, y, z, BLOCK.AIR]);
          }
        }
      }
      return {
        format: 'craiftmine-world',
        version: 1,
        game: config.version,
        savedAt: new Date().toISOString(),
        diff: diff,
        player: {
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          pitch: player.pitch
        }
      };
    }

    function saveWorld(silent) {
      if (!config.saveSlot) return;
      try {
        global.localStorage.setItem(config.saveSlot, JSON.stringify(serializeWorld()));
        if (!silent) toast('Мир сохранён');
      } catch (err) {
        console.warn('[CrAIftMine] не удалось сохранить мир', err);
        if (!silent) toast('Браузер запретил сохранение в localStorage');
      }
    }

    function loadWorld(silent) {
      if (!config.saveSlot) return false;
      var raw = null;
      try {
        raw = global.localStorage.getItem(config.saveSlot);
      } catch (err) {
        return false;
      }
      if (!raw) return false;
      try {
        var data = JSON.parse(raw);
        if (!data || data.format !== 'craiftmine-world' || !Array.isArray(data.diff)) return false;
        world.generate();
        for (var i = 0; i < data.diff.length; i++) {
          var block = data.diff[i];
          world.set(block[0] | 0, block[1] | 0, block[2] | 0, block[3] | 0);
        }
        var saved = data.player;
        if (saved && isFinite(saved.x) && isFinite(saved.y) && isFinite(saved.z)) {
          player.x = saved.x;
          player.y = saved.y;
          player.z = saved.z;
          player.yaw = isFinite(saved.yaw) ? saved.yaw : 0;
          player.pitch = isFinite(saved.pitch) ? saved.pitch : 0;
          player.vx = player.vy = player.vz = 0;
          savedPlayerRestored = true;
          camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
          camera.rotation.set(player.pitch, player.yaw, 0);
        }
        if (!silent) toast('Мир загружен');
        return true;
      } catch (err) {
        console.warn('[CrAIftMine] не удалось загрузить мир', err);
        return false;
      }
    }

    /* ------------------------------------------------------------- заголовок */

    document.title = 'CrAIftMine ' + config.version + (config.tagline ? ' — ' + config.tagline : '');

    // стартовая позиция до применения сохранения
    respawn(false);
    if (config.saveSlot) {
      var restored = loadWorld(true);
      rebuildAllChunks();
      if (restored && !savedPlayerRestored) respawn(false);
    } else {
      rebuildAllChunks();
    }

    /* -------------------------------------------------------------- цикл */

    var lastTime = (global.performance && global.performance.now ? global.performance.now() : Date.now());
    var fpsSmooth = 60;
    var hudTimer = 0;
    var ruleKey = '';

    function updateHighlight() {
      if (!config.highlight && !config.rulePanel) return;
      var hit = currentTarget();

      if (highlight) {
        if (hit) {
          highlight.visible = true;
          highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
        } else {
          highlight.visible = false;
        }
      }

      if (!config.rulePanel || !ruleName) return;

      var placeType = null;
      if (hit) {
        var tx = hit.x + hit.nx;
        var ty = hit.y + hit.ny;
        var tz = hit.z + hit.nz;
        if (world.inBounds(tx, ty, tz) && !world.isSolid(tx, ty, tz) && !blockHitsPlayer(tx, ty, tz)) {
          placeType = placeTypeAt(ty, tx, tz);
        }
      }

      var nextKey;
      var nextName;
      var nextColor;
      if (!config.canPlace) {
        nextKey = 'off';
        nextName = 'постройка выключена';
        nextColor = '#7a7f88';
      } else if (placeType === null) {
        nextKey = 'none';
        nextName = '—';
        nextColor = '#7a7f88';
      } else {
        var info = BLOCK_INFO[placeType];
        nextKey = 't' + placeType;
        nextName = info.name;
        nextColor = info.color;
      }
      if (nextKey !== ruleKey) {
        ruleKey = nextKey;
        ruleName.textContent = nextName;
        ruleSwatch.style.background = nextColor;
      }
    }

    function handleActions(dt) {
      if (mouseLeft) {
        breakCooldown -= dt;
        if (breakCooldown <= 0) {
          doBreak();
          breakCooldown = ACTION_INTERVAL;
        }
      } else {
        breakCooldown = 0;
      }
      if (mouseRight) {
        placeCooldown -= dt;
        if (placeCooldown <= 0) {
          doPlace();
          placeCooldown = ACTION_INTERVAL;
        }
      } else {
        placeCooldown = 0;
      }
    }

    function updateHud() {
      fpsEl.textContent = Math.round(fpsSmooth) + ' FPS';
      if (!debugVisible) return;
      var lines = [
        'XYZ: ' + player.x.toFixed(2) + ' / ' + player.y.toFixed(2) + ' / ' + player.z.toFixed(2),
        'Блоков: ' + world.count() + ' · чанков: ' + chunkMeshes.size + ' / ' + (chunksPerSide * chunksPerSide),
        'Сломано: ' + stats.broken + ' · поставлено: ' + stats.placed,
        'Мир: ' + world.size + '×' + world.size + ' · рельеф: ' + (world.hills ? 'холмы до ' + world.hills : 'плоский'),
        'Блок: ' + (hotbarSlots.length ? hotbarSlots[selectedSlot].name : '—'),
        'Стивы: ' + mobs.length + ' · деревья: ' + (world.trees ? 'да' : 'нет') + ' · пещеры: ' + world.caves,
        'Полёт: ' + (player.flying ? 'да' : 'нет') + ' · на земле: ' + (player.onGround ? 'да' : 'нет')
      ];
      debugEl.textContent = lines.join('\n');
    }

    function animate(now) {
      global.requestAnimationFrame(animate);
      var dt = (now - lastTime) / 1000;
      lastTime = now;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.1) dt = 0.1;

      if (dt > 0) fpsSmooth = fpsSmooth * 0.9 + (1 / dt) * 0.1;

      if (started && isRunning()) {
        updatePlayer(dt);
        handleActions(dt);
      }

      processDirtyChunks(2);
      if (started) updateMobs(dt);
      updateHighlight();
      sky.position.copy(camera.position);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.2) {
        hudTimer = 0;
        updateHud();
      }
    }

    global.addEventListener('resize', function () {
      camera.aspect = global.innerWidth / global.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      renderer.setSize(global.innerWidth, global.innerHeight);
    });

    global.requestAnimationFrame(animate);

    var game = {
      config: config,
      world: world,
      player: player,
      camera: camera,
      scene: scene,
      renderer: renderer,
      save: function () { saveWorld(false); },
      load: function () { return loadWorld(false); },
      rebuild: rebuildAllChunks,
      respawn: respawn,
      toast: toast,
      hotbar: hotbar,
      mobs: mobs,
      spawnSteve: spawnSteve,
      clearMobs: clearMobs,
      selectSlot: selectSlot,
      selectedBlock: function () {
        var slot = hotbarSlots[selectedSlot];
        if (!slot) return null;
        return slot.type === null ? 'auto' : BLOCK_INFO[slot.type].key;
      },
      placeTypeAt: placeTypeAt
    };
    CM.game = game;
    global.craiftmine = game;
    return game;
  }

  CM.start = start;
  CM.DEFAULTS = DEFAULTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
