/*
 * CrAIftMine 1.1.0 — Строитель
 * Версия игры — это набор настроек поверх общего движка (shared/engine.js).
 */
CrAIftMine.start({
  id: '1.1.0',
  version: 'v1.1.0',
  name: 'CrAIftMine',
  tagline: 'Строитель',
  features: ['полёт', 'сохранения', '96 × 96'],
  worldSize: 96,
  stoneDepth: 4,
  buildHeight: 48,
  canPlace: true,
  canBreak: true,
  canFly: true,
  saveSlot: 'craiftmine-world-1.1.0',
  sounds: true
});
