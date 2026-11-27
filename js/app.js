// ============ Piano piano: запуск приложения ============
// Пока это каркас: переключение вкладок, подсказка по установке
// и подключение service worker (работа без интернета).

const screenEl = document.getElementById('screen');

// Открыто ли приложение с экрана «Домой» (а не просто в Safari)
const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

// ---------- Экраны (временные заглушки, наполним на следующих шагах) ----------
const screens = {
  path: () => `
    ${!isInstalled && isIOS ? installHint() : ''}
    <section class="card hero">
      <div class="big">🐌</div>
      <h2>Benvenuto, Давид!</h2>
      <p>Piano piano — итальянский потихоньку.<br>Скоро здесь появится карта уроков от A0 до B2.</p>
      <button class="btn" id="start-btn">Начать занятие</button>
    </section>
    <section class="card">
      <span class="pill">Уровень A0</span>
      <h2 style="margin-top:10px">Твой путь</h2>
      <p>A0 → A1 → A2 → B1 → B2 · цель: декабрь 2028</p>
    </section>`,
  review: () => card('🔁', 'Повторение', 'Здесь будут карточки для интервального повторения.'),
  progress: () => card('📈', 'Прогресс', 'Здесь будут серия дней, выученные слова и график к B2.'),
  settings: () => card('⚙️', 'Настройки', 'Здесь будут план (1 или 2 года), звуки, напоминания и синхронизация.'),
};

function card(icon, title, text) {
  return `<section class="card hero"><div class="big">${icon}</div><h2>${title}</h2><p>${text}</p></section>`;
}

function installHint() {
  return `
    <section class="card install">
      <h2>📲 Установи на iPhone</h2>
      <p>Так Piano piano будет открываться как обычное приложение и сможет присылать напоминания.</p>
      <ol>
        <li>Нажми кнопку «Поделиться» <b>⬆︎</b> внизу Safari.</li>
        <li>Выбери «На экран „Домой“».</li>
        <li>Нажми «Добавить».</li>
      </ol>
    </section>`;
}

// ---------- Переключение вкладок ----------
function showTab(name) {
  if (!screens[name]) name = 'path';
  screenEl.innerHTML = screens[name]();
  // перезапускаем анимацию появления
  screenEl.style.animation = 'none';
  void screenEl.offsetWidth;
  screenEl.style.animation = '';

  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  location.hash = name; // чтобы при обновлении страницы остаться на той же вкладке

  const startBtn = document.getElementById('start-btn');
  if (startBtn) startBtn.onclick = () => alert('Уроки появятся на следующем шаге 🙂');
}

document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => showTab(t.dataset.tab)));
showTab(location.hash.slice(1) || 'path');

// ---------- Service worker: кэш для работы без интернета ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW не зарегистрирован:', err));
  });
}
