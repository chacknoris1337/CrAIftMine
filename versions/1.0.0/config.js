/*
 * CrAIftMine v1.0.0 — Стабильный релиз и сохранения
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '1.0.0',
  version: 'v1.0.0',
  name: 'CrAIftMine',
  tagline: 'стабильный релиз с сохранением',
  features: ['сохранение мира', 'автосохранение', 'мир 64 × 64'],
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
  saveSlot: 'craiftmine-world-1.0.0',
  autosave: true
});
