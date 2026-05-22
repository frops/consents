/**
 * Cookie Consent Manager — GDPR/CCPA-compliant
 *
 * Usage:
 *   <script src="consent.js"></script>
 *   <link rel="stylesheet" href="consent.css">
 *   <script>ConsentManager.init();</script>
 *
 * API:
 *   ConsentManager.init()              — show banner if not yet decided
 *   ConsentManager.hasConsent(cat)     — boolean check per category
 *   ConsentManager.getAll()            — all choices object, or null if undecided
 *   ConsentManager.onChange(fn)        — subscribe; returns unsubscribe fn
 *   ConsentManager.openSettings()      — open modal from a "Cookie settings" link
 */

(function (root) {
  'use strict';

  const STORAGE_KEY = '__consent_v1';
  const SCHEMA_VERSION = 1;

  const CATEGORIES = {
    necessary: {
      label: 'Необходимые',
      description:
        'Обеспечивают базовую работу сайта (сессии, безопасность). Всегда включены.',
      locked: true,
    },
    analytics: {
      label: 'Аналитика',
      description:
        'Помогают понять, как посетители используют сайт (Google Analytics, Яндекс.Метрика и др.).',
      locked: false,
    },
    marketing: {
      label: 'Маркетинг',
      description:
        'Используются для показа персонализированной рекламы и ретаргетинга.',
      locked: false,
    },
    preferences: {
      label: 'Настройки',
      description:
        'Запоминают ваши предпочтения: язык, регион, тему оформления.',
      locked: false,
    },
  };

  /* ─── Storage ────────────────────────────────────────────── */

  function loadChoices() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed.v !== SCHEMA_VERSION) return null;
      return parsed.choices;
    } catch (_) {
      return null;
    }
  }

  function saveChoices(choices) {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: SCHEMA_VERSION, choices: choices, ts: Date.now() })
    );
  }

  function clearChoices() {
    localStorage.removeItem(STORAGE_KEY);
  }

  /* ─── ConsentManager ─────────────────────────────────────── */

  function ConsentManagerFactory() {
    var _choices = null; // null = undecided
    var _listeners = [];

    function _dispatch() {
      var snap = _choices ? Object.assign({}, _choices) : null;
      _listeners.forEach(function (fn) {
        fn(snap);
      });
    }

    function _applyAll(value) {
      var choices = {};
      Object.keys(CATEGORIES).forEach(function (key) {
        choices[key] = CATEGORIES[key].locked ? true : value;
      });
      return choices;
    }

    function _commit(choices) {
      Object.keys(CATEGORIES).forEach(function (key) {
        if (CATEGORIES[key].locked) choices[key] = true;
      });
      _choices = choices;
      saveChoices(choices);
      _dispatch();
      _removeBanner();
      _removeModal();
    }

    /* ─── Public API ──────────────────────────────────────── */

    function init() {
      var stored = loadChoices();
      if (stored) {
        _choices = stored;
        _dispatch();
      } else {
        _renderBanner();
      }
    }

    function hasConsent(category) {
      if (category === 'necessary') return true;
      return !!(_choices && _choices[category]);
    }

    function getAll() {
      return _choices ? Object.assign({}, _choices) : null;
    }

    function onChange(fn) {
      _listeners.push(fn);
      return function () {
        _listeners = _listeners.filter(function (l) { return l !== fn; });
      };
    }

    function openSettings() {
      _renderModal(_choices || {});
    }

    function reset() {
      clearChoices();
      _choices = null;
      _renderBanner();
    }

    /* ─── Banner ──────────────────────────────────────────── */

    function _renderBanner() {
      if (document.getElementById('consent-banner')) return;

      var el = document.createElement('div');
      el.id = 'consent-banner';
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', 'Управление файлами cookie');
      el.innerHTML =
        '<div class="consent-banner__inner">' +
          '<div class="consent-banner__body">' +
            '<p class="consent-banner__text">' +
              'Мы используем файлы cookie для обеспечения работы сайта, анализа трафика и ' +
              'персонализации. Ваши данные не передаются третьим лицам без согласия. ' +
              '<a href="/privacy" class="consent-link" target="_blank" rel="noopener">' +
                'Политика конфиденциальности' +
              '</a>' +
            '</p>' +
          '</div>' +
          '<div class="consent-banner__actions">' +
            '<button class="consent-btn consent-btn--ghost" id="consent-btn-customize">Настроить</button>' +
            '<button class="consent-btn consent-btn--outline" id="consent-btn-reject">Отклонить необязательные</button>' +
            '<button class="consent-btn consent-btn--primary" id="consent-btn-accept">Принять все</button>' +
          '</div>' +
        '</div>';

      document.body.appendChild(el);

      el.querySelector('#consent-btn-accept').addEventListener('click', function () {
        _commit(_applyAll(true));
      });
      el.querySelector('#consent-btn-reject').addEventListener('click', function () {
        _commit(_applyAll(false));
      });
      el.querySelector('#consent-btn-customize').addEventListener('click', function () {
        _renderModal(_choices || {});
      });

      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          el.classList.add('consent-banner--visible');
        });
      });
    }

    function _removeBanner() {
      var el = document.getElementById('consent-banner');
      if (!el) return;
      el.classList.remove('consent-banner--visible');
      el.addEventListener('transitionend', function () { el.remove(); }, { once: true });
    }

    /* ─── Modal ───────────────────────────────────────────── */

    function _renderModal(current) {
      if (document.getElementById('consent-modal')) return;

      var rows = Object.entries
        ? Object.entries(CATEGORIES).map(buildRow).join('')
        : Object.keys(CATEGORIES).map(function (key) { return buildRow([key, CATEGORIES[key]]); }).join('');

      function buildRow(entry) {
        var key = entry[0];
        var cat = entry[1];
        var checked = cat.locked || !!current[key];
        return (
          '<div class="consent-row">' +
            '<div class="consent-row__info">' +
              '<span class="consent-row__label">' + cat.label + (cat.locked ? ' <span class="consent-badge">Всегда вкл.</span>' : '') + '</span>' +
              '<span class="consent-row__desc">' + cat.description + '</span>' +
            '</div>' +
            '<label class="consent-toggle' + (cat.locked ? ' consent-toggle--locked' : '') + '" aria-label="' + cat.label + '">' +
              '<input type="checkbox" data-cat="' + key + '"' +
                (checked ? ' checked' : '') +
                (cat.locked ? ' disabled' : '') + '>' +
              '<span class="consent-toggle__track">' +
                '<span class="consent-toggle__thumb"></span>' +
              '</span>' +
            '</label>' +
          '</div>'
        );
      }

      var overlay = document.createElement('div');
      overlay.id = 'consent-modal';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Настройки конфиденциальности');
      overlay.innerHTML =
        '<div class="consent-modal__box" role="document">' +
          '<button class="consent-modal__close" aria-label="Закрыть">' +
            '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">' +
              '<path d="M1 1l16 16M17 1L1 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
            '</svg>' +
          '</button>' +
          '<h2 class="consent-modal__title">Настройки конфиденциальности</h2>' +
          '<p class="consent-modal__subtitle">' +
            'Выберите, какие категории cookies вы разрешаете. Необходимые файлы включены всегда.' +
          '</p>' +
          '<div class="consent-rows">' + rows + '</div>' +
          '<div class="consent-modal__actions">' +
            '<button class="consent-btn consent-btn--ghost consent-btn--sm" id="modal-btn-reject">Отклонить необязательные</button>' +
            '<div class="consent-modal__actions-right">' +
              '<button class="consent-btn consent-btn--outline consent-btn--sm" id="modal-btn-save">Сохранить выбор</button>' +
              '<button class="consent-btn consent-btn--primary consent-btn--sm" id="modal-btn-accept">Принять все</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      document.body.appendChild(overlay);

      // focus trap first interactive element
      var firstBtn = overlay.querySelector('button');
      if (firstBtn) firstBtn.focus();

      overlay.querySelector('.consent-modal__close').addEventListener('click', _removeModal);
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) _removeModal();
      });
      document.addEventListener('keydown', _onKeyDown);

      overlay.querySelector('#modal-btn-accept').addEventListener('click', function () {
        _commit(_applyAll(true));
      });
      overlay.querySelector('#modal-btn-reject').addEventListener('click', function () {
        _commit(_applyAll(false));
      });
      overlay.querySelector('#modal-btn-save').addEventListener('click', function () {
        var choices = {};
        overlay.querySelectorAll('input[data-cat]').forEach(function (inp) {
          choices[inp.dataset.cat] = inp.checked;
        });
        _commit(choices);
      });

      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          overlay.classList.add('consent-modal--visible');
        });
      });
    }

    function _onKeyDown(e) {
      if (e.key === 'Escape') _removeModal();
    }

    function _removeModal() {
      var el = document.getElementById('consent-modal');
      if (!el) return;
      document.removeEventListener('keydown', _onKeyDown);
      el.classList.remove('consent-modal--visible');
      el.addEventListener('transitionend', function () { el.remove(); }, { once: true });
    }

    return {
      init: init,
      hasConsent: hasConsent,
      getAll: getAll,
      onChange: onChange,
      openSettings: openSettings,
      reset: reset,
      CATEGORIES: CATEGORIES,
    };
  }

  root.ConsentManager = ConsentManagerFactory();
})(window);
