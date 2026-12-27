/*
 * CrAIftMine v0.1.0 — Первый плоский мир
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '0.1.0',
  version: 'v0.1.0',
  name: 'CrAIftMine',
  tagline: 'первый плоский мир',
  features: ['мир 32 × 32', 'только ломать'],
  worldSize: 32,
  grassLevel: 0,
  stoneDepth: 2,
  dirtDepth: 0,
  hills: 0,
  buildHeight: 16,
  reach: 4,
  hotbar: false,
  trees: false,
  caves: 0,
  mobs: false,
  canPlace: false,
  canBreak: true,
  canFly: false,
  highlight: false,
  rulePanel: false,
  debugPanel: false,
  sounds: false,
  saveSlot: null,
  autosave: false
});
