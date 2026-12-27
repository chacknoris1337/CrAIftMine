/*
 * CrAIftMine v0.3.0 — Больше мир, звуки и отладка
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '0.3.0',
  version: 'v0.3.0',
  name: 'CrAIftMine',
  tagline: 'мир 64 × 64, звуки и отладка',
  features: ['мир 64 × 64', 'звуки блоков', 'F3 — отладка'],
  worldSize: 64,
  grassLevel: 0,
  stoneDepth: 3,
  dirtDepth: 0,
  hills: 0,
  buildHeight: 32,
  reach: 6,
  hotbar: false,
  trees: false,
  caves: 0,
  mobs: false,
  canPlace: true,
  canBreak: true,
  canFly: false,
  highlight: true,
  rulePanel: true,
  debugPanel: true,
  sounds: true,
  saveSlot: null,
  autosave: false
});
