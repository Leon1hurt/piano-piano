// ============ Piano piano: запуск и переключение экранов ============
import { loadCourse, topicStatus } from './content.js';
import { lessonsDone, getSetting, setSetting } from './storage.js';
import { playCorrect } from './sound.js';
import { renderPath } from './ui/path.js';
import { renderTopic } from './ui/topic.js';
import { renderLesson } from './ui/lesson.js';
import { esc } from './ui/util.js';

const screenEl = document.getElementById('screen');
const app = document.querySelector('.app');

// Открыто ли приложение с экрана «Домой» (а не просто в Safari)
const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

// ---------- Вкладки нижнего меню ----------
const tabs = {
  path: showPath,
  review: () => placeholder('🔁', 'Повторение', 'Здесь будут карточки для интервального повторения (шаг 4).'),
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
    </section>`;
  screenEl.querySelector('#sounds').onchange = (e) => {
    setSetting('sounds', e.target.checked);
    if (e.target.checked) playCorrect(); // сразу дать послушать
  };
}

function showTab(name) {
  if (!tabs[name]) name = 'path';
  app.classList.remove('in-lesson');
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  history.replaceState(null, '', `#${name}`); // при обновлении страницы останемся на той же вкладке
  animate();
  tabs[name]();
}

document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => showTab(t.dataset.tab)));

// ---------- Экраны ----------
async function showPath() {
  const course = await loadCourse();
  const current = course.topics.find((t) => topicStatus(t) === 'current');

  screenEl.innerHTML = `
    ${!isInstalled && isIOS ? installHint() : ''}
    ${
      current
        ? `<section class="card continue">
             <div class="continue-emoji">${current.emoji}</div>
             <div class="continue-text">
               <small>Продолжить · ${current.level}</small>
               <b>${esc(current.title)}</b>
               <span>Урок ${lessonsDone(current.id) + 1} из ${current.lessons.length}</span>
             </div>
             <button class="btn small" id="continue">▶</button>
           </section>`
        : ''
    }
    <div id="map"></div>`;

  if (current) {
    screenEl.querySelector('#continue').onclick = () => showLesson(current.id, lessonsDone(current.id));
  }
  await renderPath(screenEl.querySelector('#map'), { openTopic: showTopic });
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

function showLesson(topicId, lessonIndex) {
  app.classList.add('in-lesson'); // во время урока прячем меню
  animate();
  renderLesson(screenEl, topicId, lessonIndex, { close: () => showTopic(topicId) });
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
showTab(location.hash.slice(1));

// Service worker: кэш для работы без интернета
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW не зарегистрирован:', err));
  });
}
