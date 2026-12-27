/*
 * CrAIftMine v1.2.0 — Мир 96 × 96
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '1.2.0',
  version: 'v1.2.0',
  name: 'CrAIftMine',
  tagline: 'мир 96 × 96 и высокая стройка',
  features: ['мир 96 × 96', 'лимит 48', 'дальность 7'],
  worldSize: 96,
  grassLevel: 0,
  stoneDepth: 4,
  dirtDepth: 0,
  hills: 0,
  buildHeight: 48,
  reach: 7,
  hotbar: false,
  trees: false,
  caves: 0,
  mobs: false,
  canPlace: true,
  canBreak: true,
  canFly: true,
  highlight: true,
  rulePanel: true,
  debugPanel: true,
  sounds: true,
  saveSlot: 'craiftmine-world-1.2.0',
  autosave: true
});
