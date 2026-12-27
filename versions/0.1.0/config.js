/*
 * CrAIftMine 0.1.0 — Прототип
 * Версия игры — это набор настроек поверх общего движка (shared/engine.js).
 */
CrAIftMine.start({
  id: '0.1.0',
  version: 'v0.1.0',
  name: 'CrAIftMine',
  tagline: 'Прототип',
  features: ['только ломать', '32 × 32'],
  worldSize: 32,
  stoneDepth: 2,
  buildHeight: 24,
  canPlace: false,
  canBreak: true,
  canFly: false,
  saveSlot: null,
  sounds: true
});
