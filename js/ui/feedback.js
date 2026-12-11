// Общая панель «Верно! / Не совсем» — для уроков и повторения
import { esc } from './util.js';
import { sayButtons } from '../speech.js';

const PRAISE = ['Верно! 🎉', 'Bravo! 👏', 'Perfetto! ✨', 'Esatto! 💪'];

/**
 * Показывает панель в элементе fb и вызывает onNext по кнопке.
 * info: { correct, correctHtml (уже безопасный HTML), note, title — свой заголовок вместо похвалы (например, при пропуске) }
 */
export function showFeedback(fb, ok, { correct, correctHtml, label, note, say, title } = {}, { button = 'Дальше', onNext }) {
  fb.hidden = false;
  fb.className = `feedback ${ok ? 'ok' : 'bad'}`;
  fb.innerHTML = `
    <div class="fb-title">${title ? esc(title) : ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : 'Не совсем 😕'}</div>
    ${correctHtml ? `<div class="fb-correct">${label || (ok ? 'Звучало' : 'Правильно')}: <b>${correctHtml}</b></div>` : ''}
    ${!ok && correct && !correctHtml ? `<div class="fb-correct">Правильно: <b>${esc(correct)}</b></div>` : ''}
    ${note ? `<div class="fb-note">${esc(note)}</div>` : ''}
    ${say ? `<div class="fb-say">${sayButtons(say)} ${correctHtml ? '' : `<span>${esc(say)}</span>`}</div>` : ''}
    <button class="btn ${ok ? '' : 'secondary'}" id="go">${button}</button>`;
  const go = fb.querySelector('#go');
  go.focus();
  go.onclick = onNext;
}
