/*
 * CrAIftMine v1.3.0 — Шесть блоков и холмы
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '1.3.0',
  version: 'v1.3.0',
  name: 'CrAIftMine',
  tagline: 'новые блоки и холмы',
  features: ['6 блоков', 'хотбар 1–7', 'холмы'],
  worldSize: 96,
  grassLevel: 0,
  stoneDepth: 6,
  dirtDepth: 3,
  hills: 4,
  buildHeight: 56,
  reach: 7,
  hotbar: true,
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
  saveSlot: 'craiftmine-world-1.3.0',
  autosave: true,
  intro: 'Холмистый мир из шести блоков: трава, камень, булыжник, доски, кирпичи и шерсть. ' +
    'Выбирайте блок клавишами 1–7, ПКМ ставит, ЛКМ ломает.'
});
