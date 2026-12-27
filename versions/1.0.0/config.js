/*
 * CrAIftMine 1.0.0 — Классика
 * Версия игры — это набор настроек поверх общего движка (shared/engine.js).
 */
CrAIftMine.start({
  id: '1.0.0',
  version: 'v1.0.0',
  name: 'CrAIftMine',
  tagline: 'Классика',
  features: ['ставить и ломать', 'правило травы', '64 × 64'],
  worldSize: 64,
  stoneDepth: 3,
  buildHeight: 32,
  canPlace: true,
  canBreak: true,
  canFly: false,
  saveSlot: null,
  sounds: true
});
