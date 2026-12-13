// ============ Экран темы: уроки, выученные слова, грамматика ============
import { findTopic } from '../content.js';
import { lessonsDone } from '../storage.js';
import { esc, genderHTML, genderLegend } from './util.js';
import { sayButtons } from '../speech.js';

export function renderTopic(el, topicId, { back, startLesson }) {
  const t = findTopic(topicId);
  const done = lessonsDone(t.id);
  const total = t.lessons.length;
  const next = Math.min(done, total - 1); // какой урок предложить
  const learned = t.lessons.slice(0, done).flat();

  el.innerHTML = `
    <button class="back" id="back">← Назад</button>

    <section class="card hero topic-hero">
      <div class="big">${t.emoji}</div>
      <span class="pill">${t.level}</span>
      <h2>${esc(t.title)}</h2>
      <p class="it">${esc(t.titleIt)}</p>
      <div class="bar"><div style="width:${(Math.min(done, total) / total) * 100}%"></div></div>
      <p>${done >= total ? 'Тема пройдена! 🎉' : `Урок ${done + 1} из ${total}`}</p>
      <button class="btn" id="start">${done >= total ? 'Повторить последний урок' : `Начать урок ${done + 1}`}</button>
    </section>

    <section class="card">
      <h2>Уроки</h2>
      <div class="lessons">
        ${t.lessons
          .map((words, i) => {
            const state = i < done ? 'done' : i === done ? 'current' : 'locked';
            return `<button class="lesson-chip ${state}" data-i="${i}" ${state === 'locked' ? 'disabled' : ''}>
                      ${state === 'done' ? '✓' : state === 'locked' ? '🔒' : '▶'} ${i + 1}
                      <small>${words.length} слов</small>
                    </button>`;
          })
          .join('')}
      </div>
    </section>

    ${t.grammar ? grammarCard(t.grammar) : ''}

    <section class="card">
      <h2>Мои слова в теме <small class="muted">${learned.length}/${t.words.length}</small></h2>
      ${
        learned.length
          ? `${genderLegend()}<ul class="word-list">${learned
              .map((w) => `<li><b>${genderHTML(w.it, w.ru)} ${sayButtons(w.it, { small: true })}</b><span>${esc(w.ru)}</span></li>`)
              .join('')}</ul>`
          : '<p>Пройди первый урок — и слова появятся здесь.</p>'
      }
    </section>`;

  el.querySelector('#back').onclick = back;
  el.querySelector('#start').onclick = () => startLesson(t.id, next);
  el.querySelectorAll('.lesson-chip:not([disabled])').forEach((b) => (b.onclick = () => startLesson(t.id, +b.dataset.i)));
}

export function grammarCard(g, { open = false } = {}) {
  return `
    <details class="card grammar" ${open ? 'open' : ''}>
      <summary><h2>📘 ${esc(g.title)}</h2></summary>
      ${g.text.map((p) => `<p>${esc(p)}</p>`).join('')}
      <div class="table-wrap">
        <table>
          <thead><tr>${g.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${g.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
    </details>`;
}
