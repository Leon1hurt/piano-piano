// ============ Ошибка дня ============
// На главном экране — одно слово, в котором ты ошибался чаще всего (weak.js → hardCards).
// Каждый день — другое из пяти самых трудных: прочитай, послушай, вспомни пример.
// Можно скрыть до завтра.
import { hardCards } from '../weak.js';
import { findWord } from '../content.js';
import { today } from '../srs.js';
import { sayButtons } from '../speech.js';
import { plural } from '../session.js';
import { esc, genderHTML } from './util.js';

const HIDE = 'aeterna-mistake-hidden';

/** Слово дня: одно и то же весь день, завтра — следующее */
function pick() {
  const cards = hardCards(5).filter((c) => findWord(c.topic, c.it));
  if (!cards.length) return null;
  const day = Math.floor(new Date(`${today()}T12:00`).getTime() / 864e5);
  const card = cards[day % cards.length];
  return { card, word: findWord(card.topic, card.it) };
}

/** HTML карточки или пусто (трудных слов нет или скрыта на сегодня). Курс должен быть уже загружен. */
export function mistakeCardHTML() {
  if (localStorage.getItem(HIDE) === today()) return '';
  const m = pick();
  if (!m) return '';
  const { card, word: w } = m;
  const n = card.lapses || 0;
  return `
    <section class="card mistake" id="mistake">
      <div class="row-between">
        <h2>🎯 Ошибка дня</h2>
        <button class="icon-btn small" id="mistake-hide" aria-label="Скрыть до завтра">✕</button>
      </div>
      <p class="muted">Ты ${n} ${plural(n, 'раз', 'раза', 'раз')} забывал это слово. Посмотри ещё раз:</p>
      <p class="mistake-word"><b>${genderHTML(w.it, w.ru)}</b> ${sayButtons(w.it, { small: true })}</p>
      <p class="mistake-ru">${esc(w.ru)}</p>
      ${w.ex ? `<p class="mistake-ex"><i>${esc(w.ex)}</i> ${sayButtons(w.ex, { small: true })}<br><small>${esc(w.exRu || '')}</small></p>` : ''}
      <button class="link-btn" id="mistake-train">Потренировать трудные слова →</button>
    </section>`;
}

/** Кнопки карточки: train — открыть тренировку трудных слов */
export function wireMistake(el, { train }) {
  const box = el.querySelector('#mistake');
  if (!box) return;
  box.querySelector('#mistake-hide').onclick = () => {
    localStorage.setItem(HIDE, today());
    box.remove();
  };
  box.querySelector('#mistake-train').onclick = () => train(hardCards(15));
}
