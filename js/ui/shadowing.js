// ============ Shadowing: повторяй за диктором ============
// Приложение произносит фразу → пауза примерно такой же длины → ты повторяешь вслух,
// копируя мелодию и ритм. Каждая фраза звучит 2 раза, потом следующая.
// Материал — открытые диалоги или фразы из пройденных уроков.
// Ничего не записываем и не проверяем: это тренировка произношения и беглости, как в спортзале.
// Звук стартует по кнопке ▶︎ (так требует iPhone), дальше идёт сам.
import { speak, stopSpeaking, isSupported } from '../speech.js';
import { logToday } from '../srs.js';
import { shuffle } from '../exercises.js';
import { phraseMaterial } from './practice.js';
import { dialoguesList } from './dialogues.js';
import { header } from './lesson.js';
import { esc } from './util.js';

const REPEATS = 2;

/** Список: фразы из уроков + открытые диалоги */
export async function renderShadowingMenu(el, { back, start }) {
  const [phrases, dlgs] = await Promise.all([phraseMaterial(), dialoguesList()]);
  const open = dlgs.filter((x) => x.open);
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">🎙️</div>
      <h2>Shadowing</h2>
      <p>Слушай фразу и сразу повторяй вслух — как тень за диктором. Копируй мелодию, паузы и ударения, даже если не всё понимаешь.</p>
      <p class="muted">Каждая фраза звучит 2 раза, после каждого раза — пауза, чтобы повторить. Лучше в наушниках.</p>
    </section>
    <section class="card my-entry">
      <div><h2>📚 Фразы из уроков</h2><p>${phrases.length >= 3 ? `10 случайных из ${phrases.length}` : 'Появятся после первых уроков'}</p></div>
      ${phrases.length >= 3 ? '<button class="btn small" id="phrases">Начать</button>' : ''}
    </section>
    <section class="card">
      <h2>💬 Диалоги</h2>
      ${open.length ? `<ul class="shadow-list">${open.map((x, i) => `
        <li><button data-d="${i}"><span>${x.dlg.emoji}</span><b>${esc(x.dlg.title)}</b><small>${x.dlg.level} · ${x.dlg.lines.length} фраз</small></button></li>`).join('')}</ul>`
        : '<p class="muted">Первый диалог откроется после первых тем.</p>'}
    </section>`;
  el.querySelector('#back').onclick = back;
  const pb = el.querySelector('#phrases');
  if (pb) pb.onclick = () => start({ title: 'Фразы из уроков', lines: shuffle(phrases).slice(0, 10).map((w) => ({ it: w.ex, ru: w.exRu })) });
  el.querySelectorAll('[data-d]').forEach((b) => {
    const d = open[+b.dataset.d].dlg;
    b.onclick = () => start({ title: `${d.emoji} ${d.title}`, lines: d.lines.map((l) => ({ it: l.it, ru: l.ru, who: d.speakers?.[l.who] ? `${d.speakers[l.who].emoji} ${d.speakers[l.who].name}` : '' })) });
  });
}

/** Сколько ждать, пока человек повторит фразу: по длине фразы, с запасом */
function pauseFor(text, slow) {
  return Math.round((900 + String(text).length * (slow ? 110 : 75)));
}

/**
 * set   — { title, lines: [{ it, ru, who? }] }
 * close — выйти
 */
export function renderShadowing(el, set, { close }) {
  if (!isSupported()) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">🎙️</div>
        <h2>Нужна озвучка</h2>
        <p>Этот браузер не умеет произносить фразы. Открой приложение в Safari на iPhone или Mac.</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }
  const lines = set.lines;
  let i = 0;        // текущая фраза
  let rep = 0;      // какой раз звучит (0, 1)
  let playing = false;
  let slow = false;
  let hideText = false;
  let timer = 0;
  let spoken = 0;

  el.innerHTML = `
    ${header(0, null)}
    <p class="lesson-hint">🎙️ Shadowing · ${esc(set.title)}</p>
    <section class="card shadow-card">
      <p class="shadow-pos" id="pos"></p>
      <p class="shadow-who" id="who"></p>
      <p class="shadow-line" id="line"></p>
      <p class="shadow-ru" id="ru"></p>
      <p class="shadow-state" id="state">Нажми ▶︎ и повторяй за диктором</p>
    </section>
    <div class="shadow-controls">
      <button class="say-big" id="prev" aria-label="Назад">⏮</button>
      <button class="say-big main" id="play" aria-label="Старт">▶︎</button>
      <button class="say-big" id="next" aria-label="Дальше">⏭</button>
    </div>
    <div class="shadow-toggles">
      <button class="pill-btn" id="slow">🐢 Медленно</button>
      <button class="pill-btn" id="hide">🙈 Без текста</button>
    </div>`;

  const $ = (id) => el.querySelector(`#${id}`);

  function show() {
    const l = lines[i];
    $('pos').textContent = `Фраза ${i + 1} из ${lines.length}`;
    $('who').textContent = l.who || '';
    $('line').textContent = hideText ? '• • •' : l.it;
    $('ru').textContent = hideText ? '' : l.ru || '';
    $('play').textContent = playing ? '⏸' : '▶︎';
    $('slow').classList.toggle('on', slow);
    $('hide').classList.toggle('on', hideText);
    el.querySelector('.bar > div').style.width = `${(i / lines.length) * 100}%`;
  }

  function state(text, cls = '') {
    $('state').textContent = text;
    $('state').className = `shadow-state ${cls}`;
  }

  function step() {
    if (!playing) return;
    if (i >= lines.length) return finish();
    show();
    state(rep === 0 ? '🔊 Слушай…' : '🔊 Ещё раз…');
    const text = lines[i].it;
    speak(text, slow, () => {
      if (!playing) return;
      state('🗣️ Твоя очередь — повтори вслух!', 'you');
      timer = setTimeout(() => {
        rep++;
        if (rep >= REPEATS) {
          rep = 0;
          i++;
          spoken++;
          logToday('spoken');
        }
        step();
      }, pauseFor(text, slow));
    });
  }

  function stop() {
    playing = false;
    clearTimeout(timer);
    stopSpeaking();
    state('Пауза. Нажми ▶︎, чтобы продолжить');
    show();
  }

  function go(to) {
    const wasPlaying = playing;
    stop();
    i = Math.max(0, Math.min(lines.length - 1, to));
    rep = 0;
    show();
    if (wasPlaying) { playing = true; step(); }
  }

  $('play').onclick = () => {
    if (playing) return stop();
    if (i >= lines.length) i = 0;
    playing = true;
    step();
  };
  $('prev').onclick = () => go(i - 1);
  $('next').onclick = () => go(i + 1);
  $('slow').onclick = () => { slow = !slow; show(); };
  $('hide').onclick = () => { hideText = !hideText; show(); };
  $('close').onclick = () => { stop(); close(); };

  function finish() {
    playing = false;
    stopSpeaking();
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎙️</div>
        <h2>Shadowing: готово!</h2>
        <p>Фраз повторено: ${spoken}</p>
        <p class="muted" style="margin-top:10px">Попробуй ещё раз этот же набор — без текста (🙈). Так тренируется понимание на слух.</p>
        <button class="btn" id="again">Ещё раз</button>
        <button class="btn secondary" id="done">Готово</button>
      </section>`;
    el.querySelector('#again').onclick = () => renderShadowing(el, set, { close });
    el.querySelector('#done').onclick = close;
  }

  show();
}
