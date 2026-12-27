#!/usr/bin/env node
'use strict';

/*
 * Синхронизация лаунчера с историей версий.
 *
 * Браузерный лаунчер не должен зависеть от загрузки `versions/manifest.js`:
 * если страницу открыли из просмотрщика файлов, из кэша или без сервера,
 * запрос к манифесту может не пройти. Поэтому список версий встраивается
 * прямо в `launcher/ui/index.html` между маркерами
 *   <!-- versions:data:start ... -->
 *   <!-- versions:data:end -->
 *
 * Единственный источник правды — `versions/manifest.js`. Этот скрипт
 * перегенерирует встроенный блок. Тест `tests/run-tests.js` падает, если
 * блок разошёлся с манифестом, а `npm test` пересобирает его автоматически.
 *
 * Запуск:
 *   node tools/sync-launcher.js          — обновить встроенную копию
 *   node tools/sync-launcher.js --check  — только проверить (для CI)
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'versions/manifest.js');
const PAGE_PATH = path.join(ROOT, 'launcher/ui/index.html');

const START = '<!-- versions:data:start';
const END = '<!-- versions:data:end -->';

function readManifest() {
  delete require.cache[require.resolve(MANIFEST_PATH)];
  const manifest = require(MANIFEST_PATH);
  if (!manifest || !Array.isArray(manifest.versions) || !manifest.versions.length) {
    throw new Error('versions/manifest.js не содержит списка версий');
  }
  if (!manifest.latest) {
    throw new Error('versions/manifest.js не содержит поле latest');
  }
  return manifest;
}

function stampOf(manifest) {
  const newest = manifest.versions[0] || {};
  return String(manifest.latest) + '-' + String(newest.date || '');
}

function dataBlock(manifest) {
  const json = JSON.stringify(manifest, null, 2).replace(/</g, '\\u003c');
  return [
    START + ' — блок генерируется командой `npm run versions:sync` -->',
    '<script id="versions-data">',
    'window.CrAIftMineVersionsStamp = ' + JSON.stringify(stampOf(manifest)) + ';',
    'window.CrAIftMineVersionsSnapshot = ' + json + ';',
    '</script>',
    END
  ].join('\n');
}

function replaceBlock(html, block) {
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error('в launcher/ui/index.html нет маркеров versions:data');
  }
  return html.slice(0, start) + block + html.slice(end + END.length);
}

function main() {
  const checkOnly = process.argv.indexOf('--check') !== -1;
  const manifest = readManifest();
  const html = fs.readFileSync(PAGE_PATH, 'utf8');
  const next = replaceBlock(html, dataBlock(manifest));

  if (checkOnly) {
    if (next !== html) {
      console.error('Встроенная копия версий устарела — запустите: npm run versions:sync');
      process.exit(1);
    }
    console.log('Встроенная копия версий совпадает с versions/manifest.js');
    return;
  }

  if (next !== html) {
    fs.writeFileSync(PAGE_PATH, next);
    console.log('Обновлено: launcher/ui/index.html ← versions/manifest.js (' +
      manifest.versions.length + ' версий, последняя v' + manifest.latest + ')');
  } else {
    console.log('Без изменений: встроенная копия уже совпадает с манифестом');
  }
}

if (require.main === module) {
  main();
}

module.exports = { readManifest, dataBlock, replaceBlock, stampOf };
