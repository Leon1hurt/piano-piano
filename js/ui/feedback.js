// Общая панель «Верно! / Не совсем» — для уроков и повторения
import { esc } from './util.js';
import { sayButtons } from '../speech.js';

const PRAISE = ['Верно! 🎉', 'Bravo! 👏', 'Perfetto! ✨', 'Esatto! 💪'];

/**
 * Показывает панель в элементе fb и вызывает onNext по кнопке.
 * info: { correct, note }
 */
export function showFeedback(fb, ok, { correct, note, say } = {}, { button = 'Дальше', onNext }) {
  fb.hidden = false;
  fb.className = `feedback ${ok ? 'ok' : 'bad'}`;
  fb.innerHTML = `
    <div class="fb-title">${ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : 'Не совсем 😕'}</div>
    ${!ok && correct ? `<div class="fb-correct">Правильно: <b>${esc(correct)}</b></div>` : ''}
    ${note ? `<div class="fb-note">${esc(note)}</div>` : ''}
    ${say ? `<div class="fb-say">${sayButtons(say)} <span>${esc(say)}</span></div>` : ''}
    <button class="btn ${ok ? '' : 'secondary'}" id="go">${button}</button>`;
  const go = fb.querySelector('#go');
  go.focus();
  go.onclick = onNext;
}
