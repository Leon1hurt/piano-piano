// ============ «Объясни ошибку» ============
// Бесплатно и без ключей: после неверного ответа приложение собирает запрос — задание,
// твой ответ и правильный — и отдаёт его в приложение Claude («Поделиться») или копирует.
// Задание и ответ читаем прямо с экрана: у всех тренажёров одинаковая разметка
// (.ex-task, .ex-prompt, поле ответа, неверная кнопка .wrong, собранная фраза .build-answer).
import { LANG } from './lang.js';

const text = (n) => (n?.innerText ?? n?.textContent ?? '').replace(/[🔊🐢]/gu, '').replace(/\s+/g, ' ').trim();

/** Что ответил ученик — из поля ввода, неверной кнопки или собранной из плиток фразы */
function myAnswer(root) {
  const input = root.querySelector('.answer-input');
  if (input?.value.trim()) return input.value.trim();
  const wrong = root.querySelector('button.wrong, .option.wrong');
  if (wrong) return text(wrong);
  const line = root.querySelector('.build-answer');
  if (line) return [...line.querySelectorAll('.tile')].map(text).join(' ');
  return '';
}

/** Запрос для Claude. root — экран упражнения, correct — правильный ответ, note — подсказка приложения */
export function explainPrompt(root, correct, note) {
  const task = text(root.querySelector('.ex-task'));
  const prompt = text(root.querySelector('.ex-prompt'));
  const mine = myAnswer(root);
  return [
    `Я учу ${LANG.acc} язык (начинающий, объясняй по-русски и просто). Я ошибся в упражнении — объясни, почему.`,
    '',
    task ? `Задание: ${task}` : null,
    prompt ? `Вопрос: ${prompt}` : null,
    `Мой ответ: ${mine || '(не ответил)'}`,
    `Правильный ответ: ${correct}`,
    note ? `Подсказка приложения: ${note}` : null,
    '',
    'Пожалуйста:',
    '1. Объясни в 2–3 предложениях, в чём моя ошибка и какое правило тут работает.',
    `2. Если мой ответ тоже возможен — скажи, когда так говорят ${LANG.adv}.`,
    '3. Дай 3 коротких похожих примера с переводом, чтобы закрепить.',
    '4. Дай мне одно похожее задание и проверь мой ответ.',
  ].filter((l) => l !== null).join('\n');
}

/** Отдать запрос: на телефоне — «Поделиться» (сразу в приложение Claude), иначе — копия в буфер */
export async function sendToClaude(prompt) {
  if (navigator.share && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ text: prompt });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancel';
    }
  }
  try {
    await navigator.clipboard.writeText(prompt);
    return 'copied';
  } catch {
    const box = Object.assign(document.createElement('textarea'), { value: prompt });
    box.style.cssText = 'position:fixed;opacity:0';
    document.body.append(box);
    box.select();
    box.setSelectionRange(0, prompt.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    box.remove();
    return ok ? 'copied' : 'fail';
  }
}
