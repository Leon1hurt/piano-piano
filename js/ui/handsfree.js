// ============ Режим «без рук» 🎧 ============
// Для прогулки и дороги: смотреть в телефон не нужно. Приложение говорит слово по-русски,
// ждёт, пока ты вспомнишь и скажешь вслух, потом произносит ответ (и пример) — и дальше по кругу.
// Слова — из повторения: сначала те, что пора повторить, потом недавние. Повторение (FSRS) не меняется:
// это прослушивание, оценки нет. Экран не гаснет, если браузер это умеет (Wake Lock): на iPhone
// озвучка останавливается, когда экран блокируется.
import { data } from '../storage.js';
import { dueCards, logToday } from '../srs.js';
import { findWord, loadCourse } from '../content.js';
import { speak, speakRu, stopSpeaking, isSupported } from '../speech.js';
import { shuffle } from '../exercises.js';
import { LANG } from '../lang.js';
import { header } from './lesson.js';
import { esc } from './util.js';

const COUNT = 20;
const THINK = 3500; // пауза, чтобы вспомнить и сказать вслух

/** До 20 слов: сначала «пора повторить», потом самые недавние */
async function pickWords() {
  await loadCourse();
  const due = dueCards(COUNT);
  const rest = Object.values(data().srs)
    .filter((c) => !due.includes(c))
    .sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')))
    .slice(0, COUNT - due.length);
  return shuffle([...due, ...rest])
    .map((c) => findWord(c.topic, c.it))
    .filter(Boolean);
}

export async function renderHandsFree(el, { close }) {
  const words = isSupported() ? await pickWords() : [];
  if (!words.length) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">🎧</div>
        <h2>${isSupported() ? 'Пока нечего слушать' : 'Нужна озвучка'}</h2>
        <p>${isSupported() ? 'Пройди первый урок — его слова появятся здесь.' : 'Этот браузер не умеет говорить. Открой приложение в Safari на iPhone или Mac.'}</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }

  let i = 0;
  let playing = false;
  let reverse = false;   // false: русский → язык; true: язык → русский
  let examples = true;   // после ответа — пример
  let timer = 0;
  let heard = 0;
  let lock = null;

  el.innerHTML = `
    ${header(0, null)}
    <p class="lesson-hint">🎧 Без рук · ${words.length} слов</p>
    <section class="card shadow-card">
      <p class="shadow-pos" id="pos"></p>
      <p class="shadow-line" id="line"></p>
      <p class="shadow-ru" id="ru"></p>
      <p class="shadow-state" id="state">Нажми ▶︎ и убери телефон в карман. Вспоминай и говори вслух.</p>
    </section>
    <div class="shadow-controls">
      <button class="say-big" id="prev" aria-label="Назад">⏮</button>
      <button class="say-big main" id="play" aria-label="Старт">▶︎</button>
      <button class="say-big" id="next" aria-label="Дальше">⏭</button>
    </div>
    <div class="shadow-toggles">
      <button class="pill-btn" id="dir"></button>
      <button class="pill-btn" id="ex">📝 С примером</button>
    </div>
    <p class="muted center hf-note">На iPhone не блокируй экран: тогда озвучка останавливается.</p>`;

  const $ = (id) => el.querySelector(`#${id}`);

  function show(revealed = false) {
    const w = words[i];
    $('pos').textContent = `Слово ${i + 1} из ${words.length}`;
    const ask = reverse ? w.it : w.ru;
    const answer = reverse ? w.ru : w.it;
    $('line').textContent = ask;
    $('ru').textContent = revealed ? answer : '• • •';
    $('play').textContent = playing ? '⏸' : '▶︎';
    $('dir').textContent = reverse ? `${LANG.flag} → 🇷🇺` : `🇷🇺 → ${LANG.flag}`;
    $('ex').classList.toggle('on', examples);
    el.querySelector('.bar > div').style.width = `${(i / words.length) * 100}%`;
  }

  const state = (text, cls = '') => { $('state').textContent = text; $('state').className = `shadow-state ${cls}`; };
  const wait = (ms, fn) => { timer = setTimeout(() => playing && fn(), ms); };
  const say = (text, ru, fn) => (ru ? speakRu(text, () => playing && fn()) : speak(text, false, () => playing && fn()));

  function step() {
    if (!playing) return;
    if (i >= words.length) return finish();
    const w = words[i];
    show(false);
    state('🔊 Слушай…');
    // Вопрос → пауза «вспомни и скажи» → ответ → (пример) → следующее слово
    say(reverse ? w.it : w.ru, !reverse, () => {
      state('🤔 Вспомни и скажи вслух!', 'you');
      wait(THINK, () => {
        show(true);
        state('✅ Ответ');
        say(reverse ? w.ru : w.it, reverse, () => {
          const next = () => wait(1200, () => { i++; heard++; logToday('listened'); step(); });
          if (examples && w.ex) wait(500, () => say(w.ex, false, next));
          else next();
        });
      });
    });
  }

  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !lock) lock = await navigator.wakeLock.request('screen');
      if (!on && lock) { await lock.release(); lock = null; }
    } catch { lock = null; /* не дали — ничего страшного */ }
  }

  function stop() {
    playing = false;
    clearTimeout(timer);
    stopSpeaking();
    keepAwake(false);
    state('Пауза. Нажми ▶︎, чтобы продолжить');
    show();
  }

  function go(to) {
    const was = playing;
    stop();
    i = Math.max(0, Math.min(words.length - 1, to));
    show();
    if (was) { playing = true; keepAwake(true); step(); }
  }

  $('play').onclick = () => {
    if (playing) return stop();
    if (i >= words.length) i = 0;
    playing = true;
    keepAwake(true);
    step();
  };
  $('prev').onclick = () => go(i - 1);
  $('next').onclick = () => go(i + 1);
  $('dir').onclick = () => { reverse = !reverse; go(i); };
  $('ex').onclick = () => { examples = !examples; show(); };
  $('close').onclick = () => { stop(); close(); };

  function finish() {
    playing = false;
    stopSpeaking();
    keepAwake(false);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎧</div>
        <h2>Круг пройден!</h2>
        <p>Слов прослушано: ${heard}</p>
        <button class="btn" id="again">Ещё круг</button>
        <button class="btn secondary" id="done">Готово</button>
      </section>`;
    el.querySelector('#again').onclick = () => renderHandsFree(el, { close });
    el.querySelector('#done').onclick = close;
  }

  show();
}
