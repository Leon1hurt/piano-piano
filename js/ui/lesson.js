// ============ Урок ============
// 1) Карточки: знакомство с новыми словами.
// 2) Упражнения: выбор, пары, собрать фразу, вписать слово.
//    5 жизней ❤️. Ошибка — минус жизнь, а упражнение повторится в конце.
//    Жизни кончились — урок начинается заново.
import { LANG } from '../lang.js';
import { findTopic, wordsUpTo } from '../content.js';
import { completeLesson, theorySeen, markTheorySeen } from '../storage.js';
import { makeExercises, renderExercise } from '../exercises.js';
import { addNewWords, logToday } from '../srs.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { showFeedback } from './feedback.js';
import { esc, genderHTML, genderLegend } from './util.js';
import { grammarCard } from './topic.js';
import { sayButtons } from '../speech.js';

const LIVES = 5;

/**
 * close    — выйти из урока (крестик или «Выйти»)
 * finished — урок пройден, нажали «Продолжить» (если не задано — то же, что close)
 */
export function renderLesson(el, topicId, lessonIndex, { close, finished = close }) {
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
        <div class="fc-it">${genderHTML(w.it, w.ru)}</div>
        ${sayButtons(w.it)}
        ${
          revealed
            ? `<div class="fc-ru">${esc(w.ru)}</div>
               ${w.ex ? `<div class="fc-ex"><i>${esc(w.ex)}</i> ${sayButtons(w.ex, { small: true })}<br><span>${esc(w.exRu)}</span></div>` : ''}`
            : `<div class="fc-tap">Нажми, чтобы увидеть перевод</div>`
        }
      </section>
      ${card === 0 ? genderLegend() : ''}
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
  let queue, lives, done, mistakes, hardWords;

  function startExercises() {
    queue = makeExercises(words, topic.grammar?.drills || []);
    queue.forEach((ex) => (ex.topic = topicId)); // для «слабых мест»: в какой теме ошибка в грамматике
    lives = LIVES;
    done = 0;
    mistakes = 0;
    hardWords = new Set(); // слова с ошибками — их повторим пораньше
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
          if (ex.word) hardWords.add(ex.word.it);
          if (ex.type !== 'pairs') queue.push(ex); // повторим в конце урока
        }
        el.querySelector('.bar > div').style.width = `${progress() * 100}%`;
        showFeedback(el.querySelector('#feedback'), ok, info, {
          button: lives === 0 ? 'Ох…' : 'Дальше',
          onNext: () => (lives === 0 ? fail() : drawExercise()),
        });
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

  // ---------- Конец урока ----------
  function finish() {
    completeLesson(topicId, lessonIndex);
    const added = addNewWords(topicId, words, hardWords); // слова уходят в интервальное повторение
    logToday('learned', added); // при повторе урока новых слов 0, но день всё равно засчитан
    playFinish();
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎉</div>
        <h2>${LANG.cheer.bravo}!</h2>
        <p>Урок пройден: +${words.length} слов.<br>
           ${mistakes === 0 ? `Без единой ошибки — ${LANG.cheer.perfect}! ⭐` : `Жизней осталось: ${'❤️'.repeat(lives)}`}</p>
        ${genderLegend()}
        <ul class="word-list">${words.map((w) => `<li><b>${genderHTML(w.it, w.ru)} ${sayButtons(w.it, { small: true })}</b><span>${esc(w.ru)}</span></li>`).join('')}</ul>
        <p class="muted">Эти слова появятся в повторении завтра 🔁</p>
        <button class="btn" id="done">Продолжить</button>
      </section>
      <div class="confetti" aria-hidden="true">${'<i></i>'.repeat(24)}</div>`;
    el.querySelector('#done').onclick = finished;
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

  // ---------- Часть 0: теория (перед первым уроком темы, один раз) ----------
  function drawTheory() {
    el.innerHTML = `
      ${header(0, null)}
      <p class="lesson-hint">📘 Сначала немного теории</p>
      ${grammarCard(topic.grammar, { open: true })}
      <button class="btn" id="got-it">Понятно! К словам →</button>`;
    el.querySelector('#close').onclick = close;
    el.querySelector('#got-it').onclick = () => {
      markTheorySeen(topicId);
      window.scrollTo(0, 0);
      drawCard();
    };
  }

  if (lessonIndex === 0 && topic.grammar && !theorySeen(topicId)) drawTheory();
  else drawCard();
}

// ---------- Помощники ----------
export function header(pct, lives) {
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
