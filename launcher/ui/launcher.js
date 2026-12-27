/*
 * CrAIftMine Launcher — логика интерфейса.
 * Работает в двух режимах:
 *  • Electron (Windows-приложение): версии и запуск идут через window.launcherAPI;
 *  • браузер (file:// или http://): список версий подгружается из versions/manifest.js,
 *    «Играть» открывает игру в текущей вкладке.
 */
(function () {
  'use strict';

  var api = window.launcherAPI || null;
  var manifest = null;
  var selectedId = null;

  var els = {
    list: document.getElementById('version-list'),
    content: document.getElementById('content'),
    status: document.getElementById('status'),
    envBadge: document.getElementById('env-badge'),
    envInfo: document.getElementById('env-info'),
    openFolder: document.getElementById('open-folder')
  };

  function setStatus(text) {
    els.status.textContent = text;
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function gameUrl(version) {
    return '../../' + version.entry;
  }

  function selectedVersion() {
    for (var i = 0; i < manifest.versions.length; i++) {
      if (manifest.versions[i].id === selectedId) return manifest.versions[i];
    }
    return manifest.versions[0];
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

  function renderList() {
    els.list.innerHTML = '';
    manifest.versions.forEach(function (version) {
      var item = document.createElement('li');
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'version-item' + (version.id === selectedId ? ' is-active' : '');
      button.style.setProperty('--accent', version.accent || '#6aaa44');
      button.setAttribute('data-id', version.id);
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', version.id === selectedId ? 'true' : 'false');
      button.innerHTML =
        '<span class="version-main">' +
        '  <span class="version-name">' + escapeHtml(version.name) + '</span>' +
        '  <span class="version-label">' + escapeHtml(version.label) + ' · ' + escapeHtml(version.tagline) + '</span>' +
        '</span>' +
        '<span class="version-status">' + escapeHtml(version.status) + '</span>';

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

  function controlsMarkup(version) {
    var rows = [
      ['WASD', 'движение'],
      ['Пробел', 'прыжок'],
      ['Shift', version.canFly ? 'ускорение' : 'бег'],
      ['ЛКМ', 'сломать блок'],
      ['ПКМ', version.canPlace ? 'поставить блок' : 'недоступно в этой версии']
    ];
    if (version.canFly) rows.push(['F', 'режим полёта'], ['Ctrl', 'вниз (в полёте)']);
    rows.push(['F3', 'отладка'], ['ESC', 'пауза']);

    return rows.map(function (row) {
      return '<b>' + escapeHtml(row[0]) + '</b><span>' + escapeHtml(row[1]) + '</span>';
    }).join('');
  }

  function renderDetails() {
    var version = selectedVersion();
    var browserLabel = api ? 'Открыть в браузере' : 'Открыть в новой вкладке';

    var chips = (version.features || []).map(function (feature) {
      return '<span class="chip">' + escapeHtml(feature) + '</span>';
    }).join('');

    els.content.innerHTML =
      '<div class="preview">' +
      '  <span class="preview-tag">' + escapeHtml(version.label) + '</span>' +
      '  <div class="preview-horizon"></div>' +
      '</div>' +
      '<div class="title-row">' +
      '  <h2>' + escapeHtml(version.name) + '</h2>' +
      '  <span class="title-version">' + escapeHtml(version.label) + '</span>' +
      '  <span class="title-tag">' + escapeHtml(version.tagline) + '</span>' +
      '</div>' +
      '<p class="description">' + escapeHtml(version.description) + '</p>' +
      '<div class="chips">' + chips + '</div>' +
      '<div class="actions">' +
      '  <button type="button" class="play-btn" data-role="play">▶ Играть</button>' +
      '  <button type="button" class="secondary-btn" data-role="browser">' + browserLabel + '</button>' +
      '</div>' +
      '<div class="info-grid">' +
      '  <div class="info-card">' +
      '    <h3>Правило постройки</h3>' +
      '    <div class="rules">' +
      '      <div class="rule-line"><span class="rule-swatch" style="background:#6aaa44"></span>на уровне травы → Трава</div>' +
      '      <div class="rule-line"><span class="rule-swatch" style="background:#808086"></span>любой другой уровень → Камень</div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="info-card">' +
      '    <h3>Управление</h3>' +
      '    <div class="keys-table">' + controlsMarkup(version) + '</div>' +
      '  </div>' +
      '  <div class="info-card">' +
      '    <h3>Файл версии</h3>' +
      '    <p><code>' + escapeHtml(version.entry) + '</code><br>' +
      '    Открывается напрямую в браузере — локальный сервер не нужен.</p>' +
      '  </div>' +
      '</div>';

    var playButton = els.content.querySelector('[data-role="play"]');
    var browserButton = els.content.querySelector('[data-role="browser"]');
    playButton.addEventListener('click', function () { launch(version); });
    browserButton.addEventListener('click', function () { openInBrowser(version); });
  }

  function select(id) {
    if (id === selectedId) return;
    selectedId = id;
    renderList();
    renderDetails();
    var version = selectedVersion();
    setStatus('Выбрана версия ' + version.label + ' — «' + version.name + '»');
    var active = els.list.querySelector('.version-item.is-active');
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
    setStatus('Запускаем ' + version.label + ' — ' + version.name + '…');
    if (api) {
      api.launch(version.id).then(function () {
        setStatus('Игра ' + version.label + ' запущена в отдельном окне');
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
        event.preventDefault();
        launch(selectedVersion());
      }
    });
  }

  function showError(error) {
    els.content.innerHTML =
      '<div class="title-row"><h2>Не удалось загрузить версии</h2></div>' +
      '<p class="description">' + escapeHtml(error && error.message ? error.message : String(error)) + '</p>' +
      '<div class="info-card"><h3>Что проверить</h3><p>' +
      'Файл <code>versions/manifest.js</code> должен лежать рядом с папками версий. ' +
      'Если лаунчер открыт из другой папки, вернитесь в корень проекта.</p></div>';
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
        els.envInfo.textContent = 'без установки · ' + (location.protocol === 'file:' ? 'file://' : location.protocol + '//');
      });
    }

    init.then(function () {
      if (!manifest || !manifest.versions || !manifest.versions.length) {
        throw new Error('Список версий пуст');
      }
      var exists = manifest.versions.some(function (version) { return version.id === manifest.latest; });
      selectedId = exists ? manifest.latest : manifest.versions[0].id;
      renderList();
      renderDetails();
      var version = selectedVersion();
      setStatus('Готово к запуску · ' + version.label + ' ' + version.name);
      bindKeyboard();
    }).catch(showError);
  }

  boot();
})();
