// ============ Тема и цвет акцента ============
// Обычный (не модульный) скрипт в <head>: выполняется ДО того, как страница нарисуется,
// поэтому при запуске нет «вспышки» светлой темы, если выбрана тёмная.
// Выбор хранится на этом устройстве: 'aeterna-theme' (auto | light | dark), 'aeterna-accent'.
(function () {
  var ACCENTS = {
    tomato: ['#FF6B5B', '#E0483A'],
    gold: ['#D99A1E', '#B37A0C'],
    sea: ['#3B8BEB', '#2367C4'],
    violet: ['#8E6CEF', '#6A48CF'],
  };
  var DARK_BG = '#1F1A1A';

  function apply() {
    var theme = localStorage.getItem('aeterna-theme') || 'auto';
    var accent = localStorage.getItem('aeterna-accent') || 'tomato';
    var c = ACCENTS[accent] || ACCENTS.tomato;
    var root = document.documentElement;
    // «Одной рукой» (по умолчанию включено): крупные ответы ближе к большому пальцу, свайп влево — «Дальше»
    root.classList.toggle('onehand', localStorage.getItem('aeterna-onehand') !== '0');
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    root.style.setProperty('--tomato', c[0]);
    root.style.setProperty('--tomato-dark', c[1]);
    // Цвет полоски браузера / строки состояния
    var light = document.querySelector('meta[name="theme-color"][media*="light"]');
    var dark = document.querySelector('meta[name="theme-color"][media*="dark"]');
    if (light) light.content = theme === 'dark' ? DARK_BG : c[0];
    if (dark) dark.content = theme === 'light' ? c[0] : DARK_BG;
  }

  window.aeternaTheme = {
    ACCENTS: ACCENTS,
    get: function () {
      return { theme: localStorage.getItem('aeterna-theme') || 'auto', accent: localStorage.getItem('aeterna-accent') || 'tomato' };
    },
    set: function (key, value) {
      localStorage.setItem('aeterna-' + key, value);
      apply();
    },
    apply: apply,
  };
  apply();
})();
