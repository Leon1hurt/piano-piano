// ============ Мои слова ============
// Свои слова и фразы. Хранятся вместе с прогрессом и сразу уходят
// в интервальное повторение (тема 'my'), как слова из уроков.
import { data, save } from './storage.js';
import { addNewWords, logToday } from './srs.js';
import { normalize } from './check.js';

export const MY = 'my'; // «тема» для своих слов в повторении

export function myWords() {
  return data().myWords || [];
}

/** Убираем лишние пробелы; пустые необязательные поля не храним */
function clean(w) {
  const out = { it: w.it.trim().replace(/\s+/g, ' '), ru: w.ru.trim().replace(/\s+/g, ' ') };
  if (w.ex?.trim()) out.ex = w.ex.trim();
  if (w.exRu?.trim()) out.exRu = w.exRu.trim();
  return out;
}

export function findMine(it) {
  return myWords().find((w) => normalize(w.it) === normalize(it));
}

/** Добавить слово. Возвращает сохранённое слово или бросает ошибку с понятным текстом. */
export function addMyWord(raw) {
  const w = clean(raw);
  if (!w.it || !w.ru) throw new Error('Нужно заполнить слово и перевод');
  if (findMine(w.it)) throw new Error(`«${w.it}» уже есть в твоих словах`);
  w.added = new Date().toISOString().slice(0, 10);
  w.t = Date.now();
  (data().myWords ??= []).unshift(w);
  save();
  const added = addNewWords(MY, [w]);
  logToday('learned', added);
  return w;
}

/** Исправить слово. Если поменялось само итальянское слово — переносим его прогресс повторения. */
export function updateMyWord(oldIt, raw) {
  const w = clean(raw);
  if (!w.it || !w.ru) throw new Error('Нужно заполнить слово и перевод');
  const list = myWords();
  const i = list.findIndex((x) => x.it === oldIt);
  if (i === -1) throw new Error('Слово не найдено');
  const clash = findMine(w.it);
  if (clash && clash !== list[i]) throw new Error(`«${w.it}» уже есть в твоих словах`);
  const now = Date.now();
  list[i] = { ...w, added: list[i].added, t: now };
  const srs = data().srs;
  const card = srs[`${MY}|${oldIt}`];
  if (oldIt !== w.it) {
    markDeleted(oldIt, now); // старое написание удаляется и на других устройствах
    if (card) {
      delete srs[`${MY}|${oldIt}`];
      srs[`${MY}|${w.it}`] = { ...card, it: w.it, t: now };
    }
  }
  save();
}

export function removeMyWord(it) {
  data().myWords = myWords().filter((w) => w.it !== it);
  delete data().srs[`${MY}|${it}`];
  markDeleted(it, Date.now());
  save();
}

/** Запоминаем удаление, чтобы при синхронизации слово не «воскресло» с другого устройства */
function markDeleted(it, when) {
  (data().deleted ??= {})[it] = when;
}
