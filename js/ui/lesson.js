// ============ Урок ============
// 1) Карточки: знакомство с новыми словами.
// 2) Упражнения: выбор, пары, собрать фразу, вписать слово.
//    5 жизней ❤️. Ошибка — минус жизнь, а упражнение повторится в конце.
//    Жизни кончились — урок начинается заново.
import { findTopic, wordsUpTo } from '../content.js';
import { completeLesson } from '../storage.js';
import { makeExercises, renderExercise } from '../exercises.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { esc } from './util.js';

const LIVES = 5;

export function renderLesson(el, topicId, lessonIndex, { close }) {
  const topic = findTopic(topicId);
  const words = topic.lessons[lessonIndex];
  const pool = wordsUpTo(topicId);

  // ---------- Часть 1: карточки ----------
  let card = 0;
  let revealed = false;

  function drawCard() {
    if (card >= words.length) return startExercises();
    const w = words[card];
    el.innerHTML = `
      ${header(card / (words.length * 3), null)}
      <p class="lesson-hint">Новое слово · ${card + 1} из ${words.length}</p>
      <section class="card flashcard ${revealed ? 'revealed' : ''}" id="card">
        <div class="fc-it">${esc(w.it)}</div>
        ${
          revealed
            ? `<div class="fc-ru">${esc(w.ru)}</div>
               ${w.ex ? `<div class="fc-ex"><i>${esc(w.ex)}</i><br><span>${esc(w.exRu)}</span></div>` : ''}`
            : `<div class="fc-tap">Нажми, чтобы увидеть перевод</div>`
        }
      </section>
      <button class="btn" id="next">${revealed ? (card === words.length - 1 ? 'К упражнениям 💪' : 'Дальше') : 'Показать перевод'}</button>`;

    el.querySelector('#close').onclick = close;
    const step = () => {
      if (revealed) { card++; revealed = false; } else { revealed = true; }
      drawCard();
    };
    el.querySelector('#card').onclick = () => { if (!revealed) step(); };
    el.querySelector('#next').onclick = step;
  }

  // ---------- Часть 2: упражнения ----------
  let queue, lives, done, mistakes;

  function startExercises() {
    queue = makeExercises(words);
    lives = LIVES;
    done = 0;
    mistakes = 0;
    drawExercise();
  }

  function progress() {
    // карточки — первая треть полосы, упражнения — остальное
    return 1 / 3 + (2 / 3) * (done / (done + queue.length));
  }

  function drawExercise() {
    if (!queue.length) return finish();
    const ex = queue[0];
    el.innerHTML = `
      ${header(progress(), lives)}
      <div class="exercise" id="ex"></div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Выйти из урока? Прогресс этого урока не сохранится.')) close();
    };

    renderExercise(el.querySelector('#ex'), ex, pool, {
      lose: () => {
        loseLife();
        if (lives === 0) setTimeout(fail, 500);
      },
      done: (ok, info) => {
        queue.shift();
        if (ok) {
          done++;
          playCorrect();
        } else {
          loseLife();
          if (ex.type !== 'pairs') queue.push(ex); // повторим в конце урока
        }
        showFeedback(ok, info);
      },
    });
  }

  function loseLife() {
    lives = Math.max(0, lives - 1);
    mistakes++;
    playWrong();
    const h = el.querySelector('.hearts');
    if (h) {
      h.innerHTML = heartsHTML(lives);
      h.classList.remove('hit');
      void h.offsetWidth;
      h.classList.add('hit');
    }
  }

  function showFeedback(ok, { correct, note } = {}) {
    const fb = el.querySelector('#feedback');
    fb.hidden = false;
    fb.className = `feedback ${ok ? 'ok' : 'bad'}`;
    fb.innerHTML = `
      <div class="fb-title">${ok ? pick(['Верно! 🎉', 'Bravo! 👏', 'Perfetto! ✨', 'Esatto! 💪']) : 'Не совсем 😕'}</div>
      ${!ok && correct ? `<div class="fb-correct">Правильно: <b>${esc(correct)}</b></div>` : ''}
      ${note ? `<div class="fb-note">${esc(note)}</div>` : ''}
      <button class="btn ${ok ? '' : 'secondary'}" id="go">${lives === 0 ? 'Ох…' : 'Дальше'}</button>`;
    el.querySelector('.bar > div').style.width = `${progress() * 100}%`;
    const go = el.querySelector('#go');
    go.focus();
    go.onclick = () => (lives === 0 ? fail() : drawExercise());
  }

  // ---------- Конец урока ----------
  function finish() {
    completeLesson(topicId, lessonIndex);
    playFinish();
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎉</div>
        <h2>Bravo!</h2>
        <p>Урок пройден: +${words.length} слов.<br>
           ${mistakes === 0 ? 'Без единой ошибки — perfetto! ⭐' : `Жизней осталось: ${'❤️'.repeat(lives)}`}</p>
        <ul class="word-list">${words.map((w) => `<li><b>${esc(w.it)}</b><span>${esc(w.ru)}</span></li>`).join('')}</ul>
        <button class="btn" id="done">Продолжить</button>
      </section>
      <div class="confetti" aria-hidden="true">${'<i></i>'.repeat(24)}</div>`;
    el.querySelector('#done').onclick = close;
  }

  function fail() {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">💔</div>
        <h2>Жизни закончились</h2>
        <p>Ничего страшного — piano piano!<br>Пройдём упражнения этого урока ещё раз.</p>
        <button class="btn" id="retry">Начать заново</button>
        <button class="btn secondary" id="quit">Выйти</button>
      </section>`;
    el.querySelector('#retry').onclick = startExercises;
    el.querySelector('#quit').onclick = close;
  }

  drawCard();
}

// ---------- Помощники ----------
function header(pct, lives) {
  return `
    <div class="lesson-top">
      <button class="icon-btn" id="close" aria-label="Закрыть урок">✕</button>
      <div class="bar"><div style="width:${pct * 100}%"></div></div>
      ${lives === null ? '' : `<div class="hearts" aria-label="Жизни: ${lives}">${heartsHTML(lives)}</div>`}
    </div>`;
}

function heartsHTML(n) {
  return `❤️ <b>${n}</b>`;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
