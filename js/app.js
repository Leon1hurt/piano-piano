// ============ Piano piano: запуск и переключение экранов ============
import { getSetting, setSetting } from './storage.js';
import { playCorrect } from './sound.js';
import { isSupported, italianVoices, voicesReady, sayButtons, speak, setVoice } from './speech.js';
import { esc } from './ui/util.js';
import { dueCards, forecast, stats, addDays, today } from './srs.js';
import { planToday, runSession, sessionCardHTML, plural } from './session.js';
import { renderPath } from './ui/path.js';
import { renderTopic } from './ui/topic.js';
import { renderLesson } from './ui/lesson.js';
import { renderReview } from './ui/review.js';

const screenEl = document.getElementById('screen');
const app = document.querySelector('.app');

// Открыто ли приложение с экрана «Домой» (а не просто в Safari)
const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

// ---------- Вкладки нижнего меню ----------
const tabs = {
  path: showPath,
  review: showReviewTab,
  progress: () => placeholder('📈', 'Прогресс', 'Здесь будут серия дней, выученные слова и график к B2 (шаг 6).'),
  settings: showSettings,
};

function showSettings() {
  screenEl.innerHTML = `
    <section class="card">
      <h2>⚙️ Настройки</h2>
      <label class="setting">
        <span>Звуки за ответы<small>«динь» за правильный, низкий звук за ошибку</small></span>
        <input type="checkbox" class="switch" id="sounds" ${getSetting('sounds') ? 'checked' : ''}>
      </label>
      <p class="muted" style="margin-top:14px">Скоро здесь появятся план (1 или 2 года), напоминания и синхронизация.</p>
    </section>
    <section class="card" id="voice-card"><h2>🔊 Озвучка</h2><p>Ищу итальянский голос…</p></section>`;
  screenEl.querySelector('#sounds').onchange = (e) => {
    setSetting('sounds', e.target.checked);
    if (e.target.checked) playCorrect(); // сразу дать послушать
  };
  renderVoiceSettings(screenEl.querySelector('#voice-card'));
}

async function renderVoiceSettings(card) {
  await voicesReady();
  if (!card.isConnected) return; // пока ждали голоса, ушли на другую вкладку
  const voices = italianVoices();
  const help = `
    <details class="voice-help">
      <summary>Как добавить итальянский голос получше</summary>
      <p><b>iPhone:</b> Настройки → Универсальный доступ → Устный контент → Голоса → Итальянский →
         выбери голос (например, Alice или Federica) и скачай версию «Улучшенный».</p>
      <p><b>Mac:</b> Системные настройки → Универсальный доступ → Устный контент → Системный голос →
         Управлять голосами… → Итальянский → отметь голос.</p>
      <p>После скачивания перезапусти Piano piano.</p>
    </details>`;

  if (!isSupported()) {
    card.innerHTML = `<h2>🔊 Озвучка</h2><p>Этот браузер не умеет озвучивать текст. Открой Piano piano в Safari.</p>`;
    return;
  }
  if (!voices.length) {
    card.innerHTML = `
      <h2>🔊 Озвучка</h2>
      <p>На этом устройстве нет итальянского голоса — слова будут звучать с акцентом или не прозвучат совсем.</p>
      ${help}`;
    return;
  }
  const current = getSetting('voice');
  card.innerHTML = `
    <h2>🔊 Озвучка</h2>
    <p>Звучит только по нажатию на 🔊 или 🐢 (медленно).</p>
    <label class="field">Голос
      <select id="voice">
        <option value="">Автоматически</option>
        ${voices.map((v) => `<option value="${esc(v.name)}" ${v.name === current ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
      </select>
    </label>
    <div class="voice-test"><span>Ciao! Come stai?</span> ${sayButtons('Ciao! Come stai?')}</div>
    ${help}`;
  card.querySelector('#voice').onchange = (e) => {
    setVoice(e.target.value);
    speak('Ciao! Come stai?');
  };
}

function showTab(name) {
  if (!tabs[name]) name = 'path';
  app.classList.remove('in-lesson');
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  history.replaceState(null, '', `#${name}`); // при обновлении страницы останемся на той же вкладке
  animate();
  window.scrollTo(0, 0);
  tabs[name]();
}

document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => showTab(t.dataset.tab)));

// ---------- Экраны ----------
async function showPath() {
  if (!screenEl.innerHTML.trim()) screenEl.innerHTML = '<p class="loading">🐌 Загружаю уроки…</p>';
  const plan = await planToday();
  screenEl.innerHTML = `
    ${!isInstalled && isIOS ? installHint() : ''}
    ${sessionCardHTML(plan)}
    <div id="map"></div>`;

  const on = (id, fn) => { const b = screenEl.querySelector(id); if (b) b.onclick = fn; };
  on('#start-session', () => {
    app.classList.add('in-lesson');
    runSession(screenEl, plan, { exit: () => showTab('path'), onStep: animate });
  });
  on('#extra-lesson', () => showLesson(plan.lessons[0].topic.id, plan.lessons[0].index, () => showTab('path')));
  on('#extra-review', () => startReview(dueCards(80)));

  await renderPath(screenEl.querySelector('#map'), { openTopic: showTopic });
}

// Вкладка «Повтор»: сколько слов ждут, прогноз на неделю, кнопка «Повторить»
function showReviewTab() {
  const due = dueCards(80);
  const st = stats();
  const fc = forecast(7);
  const max = Math.max(1, ...fc);
  const dayName = (i) => (i === 0 ? 'сег' : i === 1 ? 'завт' : new Date(`${addDays(today(), i)}T12:00`).toLocaleDateString('ru-RU', { weekday: 'short' }));

  screenEl.innerHTML = `
    <section class="card hero">
      <div class="big">🔁</div>
      <h2>${due.length ? `Пора повторить ${due.length} ${plural(due.length, 'слово', 'слова', 'слов')}` : 'Сегодня повторять нечего 🎉'}</h2>
      <p>${due.length ? 'Повторение по интервалам: слово возвращается, когда ты начинаешь его забывать.' : st.total ? 'Все слова повторены вовремя. Загляни завтра!' : 'Пройди первый урок — и слова появятся здесь.'}</p>
      ${due.length ? '<button class="btn" id="review-now">Повторить сейчас</button>' : ''}
    </section>

    <section class="card">
      <h2>Мои слова</h2>
      <div class="stat-row">
        <div><b>${st.total}</b><small>всего</small></div>
        <div><b>${st.learning}</b><small>учу</small></div>
        <div><b>${st.solid}</b><small>знаю твёрдо</small></div>
      </div>
      <p class="muted" style="margin-top:8px">«Знаю твёрдо» — следующий повтор не раньше чем через 3 недели.</p>
    </section>

    <section class="card">
      <h2>Прогноз на неделю</h2>
      <div class="forecast">
        ${fc.map((n, i) => `
          <div class="fc-col">
            <span class="fc-n">${n || ''}</span>
            <div class="fc-bar" style="height:${(n / max) * 80}px"></div>
            <small>${dayName(i)}</small>
          </div>`).join('')}
      </div>
    </section>`;

  const btn = screenEl.querySelector('#review-now');
  if (btn) btn.onclick = () => startReview(due);
}

function startReview(cards) {
  app.classList.add('in-lesson');
  animate();
  renderReview(screenEl, cards, { close: () => showTab('review'), finished: () => showTab('review') });
  window.scrollTo(0, 0);
}

function showTopic(topicId) {
  app.classList.remove('in-lesson');
  animate();
  renderTopic(screenEl, topicId, {
    back: () => showTab('path'),
    startLesson: showLesson,
  });
  window.scrollTo(0, 0);
}

function showLesson(topicId, lessonIndex, after = () => showTopic(topicId)) {
  app.classList.add('in-lesson'); // во время урока прячем меню
  animate();
  renderLesson(screenEl, topicId, lessonIndex, { close: after });
  window.scrollTo(0, 0);
}

function placeholder(icon, title, text) {
  screenEl.innerHTML = `<section class="card hero"><div class="big">${icon}</div><h2>${title}</h2><p>${text}</p></section>`;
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

// Перезапуск анимации появления экрана
function animate() {
  screenEl.style.animation = 'none';
  void screenEl.offsetWidth;
  screenEl.style.animation = '';
}

// ---------- Старт ----------
history.scrollRestoration = 'manual'; // при открытии всегда начинаем сверху
showTab(location.hash.slice(1));

// Service worker: кэш для работы без интернета
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW не зарегистрирован:', err));
  });
}
