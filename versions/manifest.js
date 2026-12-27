/*
 * CrAIftMine — список версий игры.
 * Один и тот же файл читает и лаунчер (Electron: require), и браузерная страница лаунчера
 * (обычный <script>, поэтому всё работает и с file:// без локального сервера).
 *
 * Чтобы добавить версию: создайте versions/<id>/index.html + config.js и допишите запись сюда.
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
    latest: '1.1.0',
    versions: [
      {
        id: '1.1.0',
        label: 'v1.1.0',
        name: 'Строитель',
        status: 'Последняя',
        date: '2026-12-27',
        entry: 'versions/1.1.0/index.html',
        canPlace: true,
        canFly: true,
        worldSize: 96,
        tagline: 'полёт, сохранения, мир 96 × 96',
        description: 'Расширенная версия: больше мир, режим полёта для удобной стройки, ' +
          'сохранение постройки в браузере и автоматическое сохранение при паузе.',
        features: ['Мир 96 × 96', 'Полёт (F)', 'Сохранение мира', 'Правило травы', 'Звуки блоков'],
        accent: '#7fc95b'
      },
      {
        id: '1.0.0',
        label: 'v1.0.0',
        name: 'Классика',
        status: 'Релиз',
        date: '2026-12-27',
        entry: 'versions/1.0.0/index.html',
        canPlace: true,
        canFly: false,
        worldSize: 64,
        tagline: 'та самая базовая игра',
        description: 'Плоский мир 64 × 64 только из травы и камня. Левый клик ломает блок, ' +
          'правый ставит. Блок на уровне травы становится травой, всё остальное — камнем.',
        features: ['Мир 64 × 64', 'Трава и камень', 'Ставим и ломаем', 'Правило уровня травы'],
        accent: '#6aaa44'
      },
      {
        id: '0.1.0',
        label: 'v0.1.0',
        name: 'Прототип',
        status: 'Архив',
        date: '2026-12-27',
        entry: 'versions/0.1.0/index.html',
        canPlace: false,
        canFly: false,
        worldSize: 32,
        tagline: 'только гулять и ломать',
        description: 'Первый набросок: маленький плоский мир 32 × 32, ходьба и разрушение блоков. ' +
          'Ставить блоки ещё нельзя — так и задумано.',
        features: ['Мир 32 × 32', 'Только ломать', 'Без сохранений'],
        accent: '#8a8f98'
      }
    ]
  };
});
