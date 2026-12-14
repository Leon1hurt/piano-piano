// Общая панель «Верно! / Не совсем» — для уроков и повторения
import { LANG } from '../lang.js';
import { esc } from './util.js';
import { sayButtons } from '../speech.js';
import { explainPrompt, sendToClaude } from '../explain.js';

const PRAISE = LANG.cheer.praise;

/**
 * Показывает панель в элементе fb и вызывает onNext по кнопке.
 * info: { correct, correctHtml (уже безопасный HTML), note, title — свой заголовок вместо похвалы (например, при пропуске) }
 */
export function showFeedback(fb, ok, { correct, correctHtml, label, note, say, title } = {}, { button = 'Дальше', onNext }) {
  fb.hidden = false;
  // Правильный ответ простым текстом — для запроса «Почему?»
  const correctText = correct || (correctHtml ? correctHtml.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'") : '');
  fb.className = `feedback ${ok ? 'ok' : 'bad'}`;
  fb.innerHTML = `
    <div class="fb-title">${title ? esc(title) : ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : 'Не совсем 😕'}</div>
    ${correctHtml ? `<div class="fb-correct">${label || (ok ? 'Звучало' : 'Правильно')}: <b>${correctHtml}</b></div>` : ''}
    ${!ok && correct && !correctHtml ? `<div class="fb-correct">Правильно: <b>${esc(correct)}</b></div>` : ''}
    ${note ? `<div class="fb-note">${esc(note)}</div>` : ''}
    ${say ? `<div class="fb-say">${sayButtons(say)} ${correctHtml ? '' : `<span>${esc(say)}</span>`}</div>` : ''}
    ${!ok && !title && correctText ? '<button class="link-btn why-btn" id="why">🤔 Почему? Спросить Claude</button><p class="muted why-msg" id="why-msg" hidden></p>' : ''}
    <button class="btn ${ok ? '' : 'secondary'}" id="go">${button}</button>`;
  // «Объясни ошибку» (explain.js): запрос с заданием, моим и правильным ответом — в приложение Claude
  const why = fb.querySelector('#why');
  if (why) {
    const prompt = explainPrompt(fb.parentElement, correctText, note);
    why.onclick = async () => {
      const r = await sendToClaude(prompt);
      const msg = fb.querySelector('#why-msg');
      msg.hidden = r === 'shared' || r === 'cancel';
      msg.textContent = r === 'copied'
        ? '✓ Запрос скопирован. Открой чат с Claude (приложение или claude.ai), вставь и отправь.'
        : 'Не получилось скопировать. Попробуй ещё раз.';
    };
  }
  const go = fb.querySelector('#go');
  go.focus();
  go.onclick = onNext;
}
