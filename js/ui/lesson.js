// ============ Урок: знакомство с новыми словами ============
// Пока урок — это карточки: итальянское слово → нажал → перевод и пример.
// На шаге 3 сюда добавятся упражнения и жизни.
import { findTopic } from '../content.js';
import { completeLesson } from '../storage.js';
import { esc } from './util.js';

export function renderLesson(el, topicId, lessonIndex, { close }) {
  const topic = findTopic(topicId);
  const words = topic.lessons[lessonIndex];
  let i = 0;
  let revealed = false;

  function draw() {
    if (i >= words.length) return finish();
    const w = words[i];
    el.innerHTML = `
      <div class="lesson-top">
        <button class="icon-btn" id="close" aria-label="Закрыть урок">✕</button>
        <div class="bar"><div style="width:${(i / words.length) * 100}%"></div></div>
      </div>

      <p class="lesson-hint">Новое слово · ${i + 1} из ${words.length}</p>

      <section class="card flashcard ${revealed ? 'revealed' : ''}" id="card">
        <div class="fc-it">${esc(w.it)}</div>
        ${
          revealed
            ? `<div class="fc-ru">${esc(w.ru)}</div>
               ${w.ex ? `<div class="fc-ex"><i>${esc(w.ex)}</i><br><span>${esc(w.exRu)}</span></div>` : ''}`
            : `<div class="fc-tap">Нажми, чтобы увидеть перевод</div>`
        }
      </section>

      <button class="btn" id="next">${revealed ? (i === words.length - 1 ? 'Завершить' : 'Дальше') : 'Показать перевод'}</button>`;

    el.querySelector('#close').onclick = close;
    const reveal = () => {
      if (revealed) { i++; revealed = false; } else { revealed = true; }
      draw();
    };
    el.querySelector('#card').onclick = () => { if (!revealed) reveal(); };
    el.querySelector('#next').onclick = reveal;
  }

  function finish() {
    completeLesson(topicId, lessonIndex);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎉</div>
        <h2>Bravo!</h2>
        <p>Урок пройден: +${words.length} слов.<br>Ты молодец — piano piano!</p>
        <ul class="word-list">${words.map((w) => `<li><b>${esc(w.it)}</b><span>${esc(w.ru)}</span></li>`).join('')}</ul>
        <button class="btn" id="done">Продолжить</button>
      </section>
      <div class="confetti" aria-hidden="true">${'<i></i>'.repeat(24)}</div>`;
    el.querySelector('#done').onclick = close;
  }

  draw();
}
