/*
 * CrAIftMine v1.4.0 — Живой мир
 * Каждая версия игры — это конфигурация общего движка (shared/engine.js).
 * Что именно отличается от предыдущей версии — в versions/manifest.js.
 */
CrAIftMine.start({
  id: '1.4.0',
  version: 'v1.4.0',
  name: 'CrAIftMine',
  tagline: 'Стивы, деревья и пещеры',
  features: ['Стивы на G', 'деревья', 'пещеры'],
  worldSize: 96,
  grassLevel: 0,
  stoneDepth: 16,
  dirtDepth: 3,
  hills: 4,
  trees: true,
  caves: 45,
  mobs: true,
  buildHeight: 56,
  reach: 7,
  hotbar: true,
  canPlace: true,
  canBreak: true,
  canFly: true,
  highlight: true,
  rulePanel: true,
  debugPanel: true,
  sounds: true,
  saveSlot: 'craiftmine-world-1.4.0',
  autosave: true,
  intro: 'Лес, пещеры под землёй и Стивы в голубой майке. Клавиша G спавнит Стива, ' +
    '1–7 выбирают блок, ПКМ ставит, ЛКМ ломает.'
});
