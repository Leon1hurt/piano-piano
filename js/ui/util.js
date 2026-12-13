// Мелкие помощники для экранов
import { LANG } from '../lang.js';

/** Экранирует текст перед вставкой в HTML (чтобы символы < > & не ломали страницу) */
export function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

// ---------- Цвет рода (только немецкий) ----------
// der — синий, die — красный, das — зелёный, слово только во мн. ч. (die Eltern) — оранжевый.
// Род берётся из артикля в начальной форме слова, мн. ч. — из пометки «(мн. ч.)» в переводе.
const GENDER = { der: 'g-m', die: 'g-f', das: 'g-n' };
const ARTICLE = /^(der|die|das) [A-ZÄÖÜ]/;

/** Класс рода для слова: 'g-m' | 'g-f' | 'g-n' | 'g-pl' | '' */
export function genderOf(word, ru = '') {
  if (LANG.code !== 'de') return '';
  const m = ARTICLE.exec(String(word ?? ''));
  if (!m) return '';
  return m[1] === 'die' && /мн\. ?ч/.test(ru) ? 'g-pl' : GENDER[m[1]];
}

/** Слово в HTML с цветом рода. «der Arzt / die Ärztin» — каждая половина своим цветом. */
export function genderHTML(word, ru = '') {
  const parts = String(word ?? '').split(' / ');
  if (!parts.some((p) => genderOf(p, ru))) return esc(word);
  return parts
    .map((p) => {
      const g = genderOf(p, ru);
      return g ? `<span class="${g}">${esc(p)}</span>` : esc(p);
    })
    .join(' / ');
}

/** Подсказка-легенда к цветам (только для немецкого) */
export function genderLegend() {
  if (LANG.code !== 'de') return '';
  return `<p class="g-legend"><span class="g-m">der</span> <span class="g-f">die</span> <span class="g-n">das</span> <span class="g-pl">мн. ч.</span></p>`;
}
