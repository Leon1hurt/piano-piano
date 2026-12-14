// ============ Повторение слов (интервальное) ============
// Каждое слово — одно упражнение:
//   слово ещё «свежее» (меньше 2 правильных повторов) → выбор из 4,
//   слово уже знакомое → вписать по-итальянски (сложнее, зато лучше запоминается).
// Оценка ставится по первой попытке. Ошибся — слово вернётся в конце, но оценка уже «забыл».
// Когда показать слово снова, решает алгоритм FSRS (srs.js).
// Жизней в повторении нет: это тренировка, а не экзамен.
import { findWord, poolFor } from '../content.js';
import { renderExercise, shuffle } from '../exercises.js';
import { review, gradeOf, logToday, today } from '../srs.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';

/**
 * cards    — карточки для повторения (из dueCards)
 * close    — выйти посреди повторения
 * finished — повторение закончено, нажали «Продолжить»
 */
export function renderReview(el, cards, { close, finished = close }) {
  const items = shuffle(cards.map((card) => ({ card, word: findWord(card.topic, card.it) })).filter((x) => x.word));
  const pool = poolFor(items.map((x) => x.card.topic));
  const queue = [...items];
  const graded = new Set();
  const total = items.length;
  let right = 0;

  function draw() {
    if (!queue.length) return finish();
    const item = queue[0];
    const ex =
      item.card.reps < 2
        ? { type: 'choice', word: item.word, dir: Math.random() < 0.5 ? 'it-ru' : 'ru-it' }
        : { type: 'type', word: item.word };

    el.innerHTML = `
      ${header(graded.size / total, null)}
      <p class="lesson-hint">🔁 Повторение · осталось ${queue.length}</p>
      <div class="exercise" id="ex"></div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить повторение? Уже повторённые слова сохранятся.')) close();
    };

    renderExercise(el.querySelector('#ex'), ex, pool, {
      lose: () => {},
      done: (ok, info) => {
        queue.shift();
        if (!graded.has(item)) {
          graded.add(item);
          // Сохраняем сразу — выход посередине ничего не потеряет.
          // Слово, которому ещё рано на повторение (тренировка трудных слов), график не меняет.
          if (item.card.due <= today()) review(item.card, gradeOf(ok, info.note));
          logToday('reviewed');
          if (ok) right++;
        }
        if (ok) playCorrect();
        else {
          playWrong();
          queue.push(item); // ещё раз в конце
        }
        el.querySelector('.bar > div').style.width = `${(graded.size / total) * 100}%`;
        showFeedback(el.querySelector('#feedback'), ok, info, { onNext: draw });
      },
    });
  }

  function finish() {
    playFinish();
    const pct = Math.round((right / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">${pct >= 80 ? '🧠' : '💪'}</div>
        <h2>Повторение готово!</h2>
        <p>Повторено слов: ${total}<br>С первого раза: ${right} (${pct}%)</p>
        <p class="muted" style="margin-top:10px">Забытые слова вернутся завтра,<br>остальные — через несколько дней.</p>
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  draw();
}
