// ============ Мягкая проверка ввода ============
// Засчитываем ответ, даже если:
//   • нет ударения (perche вместо perché),
//   • одна опечатка (grazei вместо grazie),
//   • забыт артикль (pane вместо il pane).
// Но в этих случаях показываем, как пишется правильно.

const ARTICLE = /^(il|lo|la|i|gli|le|un|uno|una) |^(l'|un')/;

/** Приводим к общему виду: строчные буквы, без знаков препинания и лишних пробелов */
export function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/[’`´ʼ]/g, "'")          // разные апострофы → обычный
    .replace(/[.,!?¿¡…;:«»"—–]/g, ' ') // знаки препинания не важны
    .replace(/'\s+/g, "'")             // «l' acqua» → «l'acqua»
    .replace(/\s+/g, ' ')
    .trim();
}

/** Убираем ударения: perché → perche */
export function stripAccents(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Сколько опечаток между словами: замена, лишняя или пропущенная буква,
 * а также две соседние буквы местами (grazei → grazie) — каждая считается за одну.
 */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/**
 * Проверяет ответ.
 * Возвращает { ok: true/false, note: 'подсказка или пусто' }.
 */
export function checkAnswer(input, expected) {
  const a = normalize(input);
  const e = normalize(expected);
  if (!a) return { ok: false, note: '' };
  if (a === e) return { ok: true, note: '' };

  const a0 = stripAccents(a);
  const e0 = stripAccents(e);
  if (a0 === e0) return { ok: true, note: `Обрати внимание на ударение: ${expected}` };

  // Артикль: забыл — засчитываем с подсказкой; перепутал — это ошибка
  if (ARTICLE.test(e0)) {
    const eBare = e0.replace(ARTICLE, '');
    if (!ARTICLE.test(a0) && (a0 === eBare || closeEnough(a0, eBare))) {
      return { ok: true, note: `Не забывай артикль: ${expected}` };
    }
    if (ARTICLE.test(a0) && a0.replace(ARTICLE, '') === eBare) {
      return { ok: false, note: `Другой артикль: ${expected}` };
    }
  }

  if (closeEnough(a0, e0)) return { ok: true, note: `Почти! Правильно пишется: ${expected}` };
  return { ok: false, note: '' };
}

// Одна опечатка допускается:
//   • только в словах от 4 букв (иначе «tre» и «re» совпадут);
//   • НЕ в окончании: parlo ≠ parla, rosso ≠ rossa, mio ≠ mia — это разные формы, а не опечатки.
function closeEnough(a, e) {
  if (e.length < 4 || distance(a, e) > 1) return false;
  const endingOnly =
    (a.length === e.length && a.slice(0, -1) === e.slice(0, -1)) || // другая последняя буква
    a === e.slice(0, -1) || e === a.slice(0, -1);                    // нет или лишняя последняя буква
  return !endingOnly;
}
