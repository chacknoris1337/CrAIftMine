/*
 * CrAIftMine Launcher — история версий и запуск выбранной сборки.
 *
 * Два режима работы:
 *   • Electron (Windows-приложение): данные и запуск через window.launcherAPI (IPC);
 *   • браузер (file:// или http://): список версий берётся из versions/manifest.js,
 *     «Запустить» открывает игру в текущей вкладке.
 */
(function () {
  'use strict';

  var api = window.launcherAPI || null;
  var manifest = null;
  var selectedId = null;

  var els = {
    list: document.getElementById('release-list'),
    content: document.getElementById('content'),
    status: document.getElementById('status'),
    envBadge: document.getElementById('env-badge'),
    envInfo: document.getElementById('env-info'),
    openFolder: document.getElementById('open-folder'),
    latestChip: document.getElementById('latest-chip'),
    versionCount: document.getElementById('version-count')
  };

  var CHANNELS = {
    stable: { label: 'стабильная', accent: '#7fc95b' },
    beta: { label: 'бета', accent: '#e0bd6a' },
    prototype: { label: 'прототип', accent: '#8a97a8' },
    archive: { label: 'архив', accent: '#76818e' }
  };

  /* ----------------------------------------------------------- утилиты */

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(isoDate) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
    if (!match) return String(isoDate || '');
    return match[3] + '.' + match[2] + '.' + match[1];
  }

  function channelOf(version) {
    return CHANNELS[version.channel] || CHANNELS.prototype;
  }

  function versionLabel(version) {
    return 'v' + version.version;
  }

  function gameUrl(version) {
    return '../../' + version.entry;
  }

  function latestVersion() {
    for (var i = 0; i < manifest.versions.length; i++) {
      if (manifest.versions[i].id === manifest.latest) return manifest.versions[i];
    }
    return manifest.versions[0];
  }

  function selectedVersion() {
    for (var i = 0; i < manifest.versions.length; i++) {
      if (manifest.versions[i].id === selectedId) return manifest.versions[i];
    }
    return manifest.versions[0];
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error('Не удалось загрузить ' + src)); };
      document.head.appendChild(script);
    });
  }

  function spec(label, value) {
    return '<div class="spec"><span>' + escapeHtml(label) + '</span><b>' + escapeHtml(value) + '</b></div>';
  }

  /* ---------------------------------------------------------- список */

  function renderList() {
    var latest = latestVersion();
    els.list.innerHTML = '';

    manifest.versions.forEach(function (version) {
      var channel = channelOf(version);
      var isLatest = version.id === latest.id;
      var isActive = version.id === selectedId;

      var item = document.createElement('li');
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'release-item' +
        (isActive ? ' is-active' : '') +
        (isLatest ? ' has-mark' : '');
      button.style.setProperty('--accent', channel.accent);
      button.setAttribute('data-id', version.id);
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', isActive ? 'true' : 'false');
      button.setAttribute('title', versionLabel(version) + ' — ' + version.title);
      button.innerHTML =
        '<span class="release-item-top">' +
        '  <span class="release-version">' + escapeHtml(versionLabel(version)) + '</span>' +
        '  <span class="release-date">' + escapeHtml(formatDate(version.date)) + '</span>' +
        '</span>' +
        '<span class="release-item-bottom">' +
        '  <span class="channel channel--' + escapeHtml(version.channel) + '">' + escapeHtml(channel.label) + '</span>' +
        '  <span class="release-title-text">' + escapeHtml(version.title) + '</span>' +
        '</span>' +
        (isLatest ? '<span class="latest-mark">последняя</span>' : '');

      button.addEventListener('click', function () {
        select(version.id);
      });
      button.addEventListener('dblclick', function () {
        select(version.id);
        launch(version);
      });

      item.appendChild(button);
      els.list.appendChild(item);
    });
  }

  /* ---------------------------------------------------------- карточка */

  function controlsMarkup(version) {
    var rows = [
      ['WASD', 'движение'],
      ['Пробел', 'прыжок'],
      ['Shift', version.canFly ? 'ускорение' : 'бег'],
      ['ЛКМ', 'сломать блок'],
      ['ПКМ', version.canPlace ? 'поставить блок' : 'недоступно в этой версии']
    ];
    if (version.canFly) rows.push(['F', 'режим полёта'], ['Ctrl', 'вниз (в полёте)']);
    if (version.debug) rows.push(['F3', 'отладка']);
    if (version.sounds) rows.push(['M', 'звук']);
    rows.push(['ESC', 'пауза']);

    return rows.map(function (row) {
      return '<b>' + escapeHtml(row[0]) + '</b><span>' + escapeHtml(row[1]) + '</span>';
    }).join('');
  }

  function changelogMarkup(version) {
    var items = version.changelog || [];
    if (!items.length) {
      return '<li>Изменения не указаны</li>';
    }
    return items.map(function (item) {
      return '<li>' + escapeHtml(item) + '</li>';
    }).join('');
  }

  function renderDetails() {
    var version = selectedVersion();
    var latest = latestVersion();
    var channel = channelOf(version);
    var isLatest = version.id === latest.id;
    var browserLabel = api ? 'Открыть в браузере' : 'Открыть в новой вкладке';

    var noticeMarkup = isLatest ? '' :
      '<div class="notice" data-role="update-notice">' +
      '  <div>' +
      '    <strong>Это не последняя версия</strong>' +
      '    <span>Актуальная сборка — ' + escapeHtml(versionLabel(latest)) + ' от ' + escapeHtml(formatDate(latest.date)) +
      ' · ' + escapeHtml(latest.title) + '</span>' +
      '  </div>' +
      '  <button type="button" class="secondary-btn" data-role="latest">К последней</button>' +
      '</div>';

    els.content.innerHTML =
      '<article class="release">' +
      '  <div class="release-head">' +
      '    <div class="release-head-main">' +
      '      <span class="release-kicker">Версия</span>' +
      '      <h2 class="release-number">' + escapeHtml(versionLabel(version)) + '</h2>' +
      '      <div class="release-meta">' +
      '        <span class="channel channel--' + escapeHtml(version.channel) + '">' + escapeHtml(channel.label) + '</span>' +
      '        <span>' + escapeHtml(formatDate(version.date)) + '</span>' +
      '        <span class="dot">·</span>' +
      '        <span>' + (version.changelog ? version.changelog.length : 0) + ' пунктов изменений</span>' +
      '      </div>' +
      '    </div>' +
      '    <div class="release-flag ' + (isLatest ? '' : 'is-old') + '">' +
      (isLatest ? 'последняя версия' : 'не последняя') +
      '    </div>' +
      '  </div>' +
      noticeMarkup +
      '  <h3 class="release-title">' + escapeHtml(version.title) + '</h3>' +
      '  <p class="release-summary">' + escapeHtml(version.summary) + '</p>' +
      '  <div class="actions">' +
      '    <button type="button" class="play-btn" data-role="play">▶ Запустить ' + escapeHtml(versionLabel(version)) + '</button>' +
      '    <button type="button" class="secondary-btn" data-role="browser">' + browserLabel + '</button>' +
      '  </div>' +
      '  <section class="panel">' +
      '    <h4>Что нового в ' + escapeHtml(versionLabel(version)) + '</h4>' +
      '    <ul class="changelog">' + changelogMarkup(version) + '</ul>' +
      '  </section>' +
      '  <section class="panel">' +
      '    <h4>Параметры сборки</h4>' +
      '    <div class="specs">' +
      spec('Мир', version.worldSize + ' × ' + version.worldSize) +
      spec('Высота стройки', version.buildHeight) +
      spec('Дальность', version.reach) +
      spec('Полёт', version.canFly ? 'да' : 'нет') +
      spec('Сохранения', version.saves ? 'да' : 'нет') +
      spec('Звуки', version.sounds ? 'да' : 'нет') +
      '    </div>' +
      '  </section>' +
      '  <div class="columns">' +
      '    <section class="panel">' +
      '      <h4>Управление</h4>' +
      '      <div class="keys">' + controlsMarkup(version) + '</div>' +
      '    </section>' +
      '    <section class="panel">' +
      '      <h4>Правило блоков</h4>' +
      '      <div class="rules">' +
      '        <div class="rule-line"><span class="rule-swatch" style="background:#6aaa44"></span>на уровне травы → Трава</div>' +
      '        <div class="rule-line"><span class="rule-swatch" style="background:#808086"></span>любой другой уровень → Камень</div>' +
      '      </div>' +
      '    </section>' +
      '  </div>' +
      '  <p class="file-note">Файл версии: <code>' + escapeHtml(version.entry) + '</code> — открывается напрямую в браузере.</p>' +
      '</article>';

    var playButton = els.content.querySelector('[data-role="play"]');
    var browserButton = els.content.querySelector('[data-role="browser"]');
    playButton.addEventListener('click', function () { launch(version); });
    browserButton.addEventListener('click', function () { openInBrowser(version); });

    var latestButton = els.content.querySelector('[data-role="latest"]');
    if (latestButton) {
      latestButton.addEventListener('click', function () {
        select(latest.id);
      });
    }
  }

  function renderHeader() {
    var latest = latestVersion();
    els.latestChip.textContent = 'последняя версия — ' + versionLabel(latest) + ' · ' + formatDate(latest.date);
    var oldest = manifest.versions[manifest.versions.length - 1];
    els.versionCount.textContent = manifest.versions.length + ' ' +
      (manifest.versions.length % 10 === 1 && manifest.versions.length % 100 !== 11 ? 'версия' : 'версий') +
      ' · ' + formatDate(oldest.date) + ' — ' + formatDate(latest.date);
  }

  /* ---------------------------------------------------------- действия */

  function select(id) {
    if (id === selectedId) return;
    selectedId = id;
    renderList();
    renderDetails();
    var version = selectedVersion();
    setStatus('Выбрана ' + versionLabel(version) + ' от ' + formatDate(version.date) + ' — «' + version.title + '»');
    var active = els.list.querySelector('.release-item.is-active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function moveSelection(delta) {
    var versions = manifest.versions;
    var index = 0;
    for (var i = 0; i < versions.length; i++) {
      if (versions[i].id === selectedId) index = i;
    }
    var next = Math.min(versions.length - 1, Math.max(0, index + delta));
    if (next !== index) select(versions[next].id);
  }

  function launch(version) {
    setStatus('Запускаем ' + versionLabel(version) + '…');
    if (api) {
      api.launch(version.id).then(function () {
        setStatus(versionLabel(version) + ' запущена в отдельном окне');
      }).catch(function (error) {
        setStatus('Ошибка запуска: ' + (error && error.message ? error.message : error));
      });
      return;
    }
    window.location.assign(gameUrl(version));
  }

  function openInBrowser(version) {
    if (api) {
      api.openInBrowser(version.id).catch(function (error) {
        setStatus('Не удалось открыть браузер: ' + error.message);
      });
      return;
    }
    window.open(gameUrl(version), '_blank', 'noopener');
  }

  function bindKeyboard() {
    document.addEventListener('keydown', function (event) {
      if (event.code === 'ArrowDown' || event.code === 'ArrowUp') {
        event.preventDefault();
        moveSelection(event.code === 'ArrowDown' ? 1 : -1);
      } else if (event.code === 'Enter') {
        // Enter на кнопке уже обрабатывается самой кнопкой — не запускаем дважды.
        if (event.target && event.target.tagName === 'BUTTON') return;
        event.preventDefault();
        launch(selectedVersion());
      }
    });
  }

  function showError(error) {
    els.content.innerHTML =
      '<div class="release-head"><div class="release-head-main">' +
      '<span class="release-kicker">Ошибка</span>' +
      '<h2 class="release-number">Нет версий</h2>' +
      '</div></div>' +
      '<p class="release-summary">' + escapeHtml(error && error.message ? error.message : String(error)) + '</p>' +
      '<section class="panel"><h4>Что проверить</h4>' +
      '<p class="release-summary">Файл <code>versions/manifest.js</code> должен лежать рядом с папками версий. ' +
      'Если лаунчер открыт из другой папки, вернитесь в корень проекта.</p></section>';
    setStatus('Ошибка загрузки списка версий');
  }

  function boot() {
    var init;
    if (api) {
      init = Promise.all([api.getVersions(), api.getInfo()]).then(function (results) {
        manifest = results[0];
        var info = results[1];
        els.envBadge.textContent = 'Windows · Electron ' + info.electron;
        els.envInfo.textContent = 'Electron ' + info.electron + ' · ' + info.platform + ' · лаунчер ' + info.version;
        els.openFolder.hidden = false;
        els.openFolder.addEventListener('click', function () {
          api.openVersionsFolder().catch(function (error) {
            setStatus('Не удалось открыть папку: ' + error.message);
          });
        });
      });
    } else {
      init = loadScript('../../versions/manifest.js').then(function () {
        manifest = window.CrAIftMineVersions;
        els.envBadge.textContent = 'Браузер';
        els.envInfo.textContent = 'без установки · ' +
          (location.protocol === 'file:' ? 'file://' : location.protocol + '//');
      });
    }

    init.then(function () {
      if (!manifest || !manifest.versions || !manifest.versions.length) {
        throw new Error('Список версий пуст');
      }
      var exists = manifest.versions.some(function (version) { return version.id === manifest.latest; });
      selectedId = exists ? manifest.latest : manifest.versions[0].id;
      renderHeader();
      renderList();
      renderDetails();
      var version = selectedVersion();
      setStatus('Готова к запуску ' + versionLabel(version) + ' — ' + version.title);
      bindKeyboard();
    }).catch(showError);
  }

  boot();
})();
