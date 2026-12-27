/*
 * CrAIftMine v0.2.0 — Постановка блоков
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '0.2.0',
  version: 'v0.2.0',
  name: 'CrAIftMine',
  tagline: 'постановка блоков и правило травы',
  features: ['постановка блоков', 'правило травы', 'подсветка цели'],
  worldSize: 32,
  grassLevel: 0,
  stoneDepth: 2,
  dirtDepth: 0,
  hills: 0,
  buildHeight: 16,
  reach: 5,
  hotbar: false,
  trees: false,
  caves: 0,
  mobs: false,
  canPlace: true,
  canBreak: true,
  canFly: false,
  highlight: true,
  rulePanel: true,
  debugPanel: false,
  sounds: false,
  saveSlot: null,
  autosave: false
});
