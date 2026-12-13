// ============ Мягкая проверка ввода ============
// Засчитываем ответ, даже если:
//   • нет ударения (perche вместо perché),
//   • одна опечатка (grazei вместо grazie),
//   • забыт артикль (pane вместо il pane).
// Но в этих случаях показываем, как пишется правильно.

import { LANG } from './lang.js';

const ARTICLE = LANG.article; // il/la/lo… или der/die/das…
const DE = LANG.code === 'de';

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

/** Убираем ударения и умлауты: perché → perche, schön → schon; в немецком ещё ß → ss */
export function stripAccents(text) {
  const s = text.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return DE ? s.replace(/ß/g, 'ss') : s;
}

// Немецкий без умлаутов на клавиатуре пишут так: ä → ae, ö → oe, ü → ue. Это тоже засчитываем.
function foldUmlauts(text) {
  return DE ? text.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss') : text;
}

// Существительные в немецком пишутся с большой буквы: das Haus, nicht das haus.
// Ответ засчитываем, но подсказываем. Ищем слова, которые в эталоне с большой, а в ответе — с маленькой.
function capsNote(input, expected) {
  if (!DE) return '';
  const words = (s) => String(s).replace(/[.,!?¿¡…;:«»"—–]/g, ' ').split(/\s+/).filter(Boolean);
  const exp = words(expected).slice(1); // первое слово фразы и так с большой
  const got = new Set(words(input));
  const missed = exp.filter((w) => /^[A-ZÄÖÜ]/.test(w) && !got.has(w) && got.has(w.toLowerCase()));
  return missed.length ? `Существительные и имена пишутся с большой буквы: ${missed.join(', ')}.` : '';
}

/** Общий вид слова для сравнения по словам: в немецком schön = schon = schoen */
function canon(text) {
  const s = stripAccents(foldUmlauts(text));
  return DE ? s.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u') : s;
}

/** Добавить к результату подсказку про большие буквы (немецкий) */
function withCaps(res, input, expected) {
  const note = res.ok ? capsNote(input, expected) : '';
  const dot = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
  return note ? { ...res, note: [res.note && dot(res.note), note].filter(Boolean).join(' ') } : res;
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
  return withCaps(checkWord(input, expected), input, expected);
}

function checkWord(input, expected) {
  const a = normalize(input);
  const e = normalize(expected);
  if (!a) return { ok: false, note: '' };
  if (a === e) return { ok: true, note: '' };

  const a0 = stripAccents(a);
  const e0 = stripAccents(e);
  if (a0 === e0) return { ok: true, note: `Обрати внимание на ${LANG.accentWord}: ${expected}` };
  if (DE && foldUmlauts(a) === foldUmlauts(e)) return { ok: true, note: `Верно! С умлаутами пишется так: ${expected}` };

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

// ---------- Диктант: проверка целой фразы ----------
// Засчитываем, если фраза совпала (регистр и знаки препинания не важны), а также
//   • без ударений (perche вместо perché),
//   • с одной опечаткой во всей фразе (по правилам closeEnough — не в окончании).
// Возвращаем ещё и разметку слов правильной фразы: какие услышаны верно, какие нет.

/**
 * @returns {{ ok: boolean, note: string, marks: { w: string, ok: boolean }[] }}
 */
export function checkDictation(input, expected, opts) {
  return withCaps(dictation(input, expected, opts), input, expected);
}

function dictation(input, expected, { wrongLabel = 'Не так услышано' } = {}) {
  const shown = String(expected).replace(/\s+/g, ' ').trim().split(' '); // слова как в оригинале (с заглавными и знаками)
  const exp = shown.map((w) => canon(normalize(w)));
  const got = canon(normalize(input)).split(' ').filter(Boolean);
  const marks = align(exp, got).map((ok, i) => ({ w: shown[i], ok }));

  const a = normalize(input);
  const e = normalize(expected);
  if (!a) return { ok: false, note: '', marks: marks.map((m) => ({ ...m, ok: false })) };
  if (a === e) return { ok: true, note: '', marks };
  if (stripAccents(a) === stripAccents(e)) return { ok: true, note: DE ? 'Всё верно, только проверь умлауты (ä, ö, ü) и ß.' : 'Всё верно, только проверь ударения.', marks };
  if (DE && foldUmlauts(a) === foldUmlauts(e)) return { ok: true, note: 'Всё верно! С умлаутами: ' + expected, marks };

  const bad = marks.filter((m) => !m.ok);
  // Одна опечатка в одном слове при правильном количестве слов
  if (bad.length === 1 && got.length === exp.length) {
    const i = marks.indexOf(bad[0]);
    if (closeEnough(got[i], exp[i])) {
      const doubles = got[i].replace(/(.)\1/g, '$1') === exp[i].replace(/(.)\1/g, '$1');
      const note = doubles
        ? `Почти! Двойная согласная: «${clean(shown[i])}».`
        : `Почти! Опечатка в слове «${clean(shown[i])}».`;
      return { ok: true, note, marks };
    }
  }
  const words = bad.map((m) => `«${clean(m.w)}»`).join(', ');
  return { ok: false, note: bad.length ? `${wrongLabel}: ${words}` : 'Есть лишние слова.', marks };
}

const clean = (w) => w.replace(/[.,!?¿¡…;:«»"]/g, '');

/** Выравнивание слов (как «опечатки», только на уровне слов): для каждого слова оригинала — найдено ли оно на своём месте */
function align(exp, got) {
  const n = exp.length, m = got.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = exp[i - 1] === got[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  // Обратный проход: какие слова оригинала совпали
  const ok = Array(n).fill(false);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (exp[i - 1] === got[j - 1] && d[i][j] === d[i - 1][j - 1]) { ok[i - 1] = true; i--; j--; }
    else if (d[i][j] === d[i - 1][j - 1] + 1) { i--; j--; }
    else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return ok;
}

// ---------- Перевод с русского: проверка фразы ----------
// Как диктант, но ещё прощаем местоимение-подлежащее: «Io sono Davide» = «Sono Davide».
// Переводов бывает несколько — если ответ не совпал, пользователь сам может отметить «мой вариант тоже верный».
const SUBJECT = LANG.subject; // в немецком null: подлежащее обязательно

export function checkTranslation(input, expected) {
  const opts = { wrongLabel: 'Сравни с эталоном' };
  const res = checkDictation(input, expected, opts);
  if (res.ok || !SUBJECT) return res;
  const a = String(input).trim().replace(SUBJECT, '');
  const e = String(expected).trim().replace(SUBJECT, '');
  const bare = checkDictation(a, e, opts);
  if (bare.ok) {
    return { ...res, ok: true, note: [bare.note, LANG.subjectNote].filter(Boolean).join(' ') };
  }
  return res;
}
