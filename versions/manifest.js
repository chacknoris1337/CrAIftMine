/*
 * CrAIftMine — история версий игры.
 *
 * Каждая запись — это отдельный билд: версия, дата, канал, список изменений
 * и параметры сборки. Все версии используют общий движок (shared/engine.js),
 * отличия между ними — это реальные настройки, перечисленные в changelog.
 *
 * Файл читают:
 *   • лаунчер в браузере (обычный <script>, работает и с file://);
 *   • Electron-лаунчер (require в главном процессе, IPC для интерфейса);
 *   • консольный лаунчер launcher/windows/launcher.ps1 (разбор регуляркой).
 *
 * Порядок полей в записи важен для PowerShell-лаунчера:
 *   id, version, date, channel, title, summary, entry, ...
 *
 * Чтобы выпустить новую версию: создайте versions/<id>/index.html + config.js,
 * допишите запись сюда (сверху, новые версии первыми) и обновите поле latest.
 */
(function (root, factory) {
  'use strict';
  var data = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = data;
  }
  if (root && typeof root === 'object') {
    root.CrAIftMineVersions = data;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  return {
    name: 'CrAIftMine',
    latest: '1.3.0',
    versions: [
      {
        id: '1.3.0',
        version: '1.3.0',
        date: '2026-12-27',
        channel: 'stable',
        title: 'Шесть блоков и холмы',
        summary: 'Крупное обновление строительства: булыжник, доски, кирпичи и шерсть, ' +
          'хотбар с выбором блока и холмистый рельеф вместо ровной плиты.',
        entry: 'versions/1.3.0/index.html',
        worldSize: 96,
        buildHeight: 56,
        reach: 7,
        hills: 4,
        dirtDepth: 3,
        blocks: 6,
        hotbar: true,
        canPlace: true,
        canFly: true,
        saves: true,
        sounds: true,
        debug: true,
        highlight: true,
        rulePanel: true,
        changelog: [
          'Четыре новых блока: булыжник, доски, кирпичи и шерсть',
          'Хотбар на 7 слотов: «Авто» и шесть блоков, выбор клавишами 1–7 и колесом мыши',
          'Мир больше не плоский: плавные холмы высотой до 4 блоков',
          'Под травой появился слой земли, ниже — камень',
          'Лимит постройки в высоту поднят до 56 блоков',
          'Правило травы осталось в слоте «Авто»: на поверхности трава, выше камень'
        ]
      },
      {
        id: '1.2.0',
        version: '1.2.0',
        date: '2026-12-26',
        channel: 'stable',
        title: 'Мир 96 × 96',
        summary: 'Самая большая карта в истории проекта: 96 × 96, стройка до 48 блоков ' +
          'в высоту и увеличенная дальность действия.',
        entry: 'versions/1.2.0/index.html',
        worldSize: 96,
        buildHeight: 48,
        reach: 7,
        hills: 0,
        dirtDepth: 0,
        blocks: 2,
        hotbar: false,
        canPlace: true,
        canFly: true,
        saves: true,
        sounds: true,
        debug: true,
        highlight: true,
        rulePanel: true,
        changelog: [
          'Мир увеличен с 64 × 64 до 96 × 96',
          'Лимит постройки в высоту поднят до 48 блоков',
          'Дальность действия увеличена до 7 блоков',
          'Под травой на один слой камня больше',
          'Полёт и сохранения из 1.1.0 на месте'
        ]
      },
      {
        id: '1.1.0',
        version: '1.1.0',
        date: '2026-12-24',
        channel: 'stable',
        title: 'Полёт',
        summary: 'Добавлен режим полёта, чтобы строить на высоте без прыжков. ' +
          'Размер мира и сохранения — как в 1.0.0.',
        entry: 'versions/1.1.0/index.html',
        worldSize: 64,
        buildHeight: 32,
        reach: 6,
        hills: 0,
        dirtDepth: 0,
        blocks: 2,
        hotbar: false,
        canPlace: true,
        canFly: true,
        saves: true,
        sounds: true,
        debug: true,
        highlight: true,
        rulePanel: true,
        changelog: [
          'Полёт: F включает и выключает режим',
          'Space — вверх, Ctrl — вниз, Shift — ускорение',
          'Сохранения и автосохранение из 1.0.0',
          'Отдельный слот сохранения для этой версии'
        ]
      },
      {
        id: '1.0.0',
        version: '1.0.0',
        date: '2026-12-21',
        channel: 'stable',
        title: 'Стабильный релиз и сохранения',
        summary: 'Первый стабильный релиз: постройка сохраняется в браузере ' +
          'и автоматически записывается при выходе в паузу.',
        entry: 'versions/1.0.0/index.html',
        worldSize: 64,
        buildHeight: 32,
        reach: 6,
        hills: 0,
        dirtDepth: 0,
        blocks: 2,
        hotbar: false,
        canPlace: true,
        canFly: false,
        saves: true,
        sounds: true,
        debug: true,
        highlight: true,
        rulePanel: true,
        changelog: [
          'Статус релиза: стабильный',
          'Сохранение постройки в браузере (localStorage)',
          'Автосохранение при выходе в паузу',
          'Кнопки «Сохранить», «Загрузить» и «Новый мир» в паузе'
        ]
      },
      {
        id: '0.3.0',
        version: '0.3.0',
        date: '2026-12-17',
        channel: 'beta',
        title: 'Больше мир, звуки и отладка',
        summary: 'Мир вырос до 64 × 64, появились звуки блоков и отладочная панель. ' +
          'Последняя версия без сохранений.',
        entry: 'versions/0.3.0/index.html',
        worldSize: 64,
        buildHeight: 32,
        reach: 6,
        hills: 0,
        dirtDepth: 0,
        blocks: 2,
        hotbar: false,
        canPlace: true,
        canFly: false,
        saves: false,
        sounds: true,
        debug: true,
        highlight: true,
        rulePanel: true,
        changelog: [
          'Мир увеличен до 64 × 64, толщина камня — 3 слоя',
          'Лимит постройки в высоту — 32 блока',
          'Дальность действия увеличена до 6 блоков',
          'Звуки постановки и ломания блоков',
          'F3 — отладочная панель'
        ]
      },
      {
        id: '0.2.0',
        version: '0.2.0',
        date: '2026-12-12',
        channel: 'prototype',
        title: 'Постановка блоков',
        summary: 'Главное обновление: блоки можно ставить правой кнопкой, ' +
          'и начинает работать правило уровня травы.',
        entry: 'versions/0.2.0/index.html',
        worldSize: 32,
        buildHeight: 16,
        reach: 5,
        hills: 0,
        dirtDepth: 0,
        blocks: 2,
        hotbar: false,
        canPlace: true,
        canFly: false,
        saves: false,
        sounds: false,
        debug: false,
        highlight: true,
        rulePanel: true,
        changelog: [
          'Правая кнопка мыши ставит блок',
          'Правило: на уровне травы — трава, иначе камень',
          'Подсветка блока под прицелом',
          'Подсказка, какой блок появится',
          'Дальность действия увеличена до 5 блоков'
        ]
      },
      {
        id: '0.1.0',
        version: '0.1.0',
        date: '2026-12-09',
        channel: 'prototype',
        title: 'Первый плоский мир',
        summary: 'Самый первый билд: маленький плоский мир, по которому можно ходить ' +
          'и который можно ломать. Ставить блоки ещё нельзя.',
        entry: 'versions/0.1.0/index.html',
        worldSize: 32,
        buildHeight: 16,
        reach: 4,
        hills: 0,
        dirtDepth: 0,
        blocks: 2,
        hotbar: false,
        canPlace: false,
        canFly: false,
        saves: false,
        sounds: false,
        debug: false,
        highlight: false,
        rulePanel: false,
        changelog: [
          'Плоский мир 32 × 32 из травы и камня',
          'Ходьба, прыжок, гравитация и коллизии',
          'Ломание блоков левой кнопкой мыши',
          'Голубое небо без облаков',
          'Подсветки и подсказок ещё нет'
        ]
      }
    ]
  };
});
