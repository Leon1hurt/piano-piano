// ============ Слова в файл и из файла (Anki, Numbers, Excel) ============
// Выгрузка: все слова из повторения — текстовый файл с табуляцией. Anki открывает его как есть
// (Файл → Импорт): строки с # в начале подсказывают ему, какие поля где.
// Загрузка: таблица «слово ; перевод ; пример ; перевод примера» → в «Мои слова».
// Разделитель угадываем сами: табуляция, точка с запятой или запятая.
import { data } from './storage.js';
import { findWord, loadCourse, findTopic } from './content.js';
import { addMyWord, findMine, MY } from './mywords.js';
import { LANG } from './lang.js';
import { today } from './srs.js';

const tsv = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim();

/** Текст файла со всеми словами из повторения */
export async function wordsFileText() {
  await loadCourse();
  const rows = [];
  for (const card of Object.values(data().srs)) {
    const w = findWord(card.topic, card.it);
    if (!w) continue;
    const topic = card.topic === MY ? null : findTopic(card.topic);
    const tags = [`aeterna_${LANG.code}`, topic ? topic.level : 'my', topic ? topic.id.split('/')[1] : 'my-words'].join(' ');
    rows.push([w.it, w.ru, w.ex, w.exRu, tags, card.due].map(tsv).join('\t'));
  }
  rows.sort((a, b) => a.localeCompare(b, LANG.code));
  const head = [
    '#separator:tab',
    '#html:false',
    '#tags column:5',
    `#columns:${LANG.name}\tРусский\tПример\tПеревод примера\tТеги\tСледующий повтор`,
  ];
  return { text: `${head.join('\n')}\n${rows.join('\n')}\n`, count: rows.length };
}

export function wordsFileName() {
  return `aeterna-${LANG.code}-slova-${today()}.txt`;
}

/** Разобрать таблицу: [{ it, ru, ex?, exRu? }] и сколько строк пропущено */
export function parseWords(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const sep = ['\t', ';', ','].find((s) => lines.filter((l) => l.includes(s)).length >= lines.length * 0.6) || '\t';
  const words = [];
  let skipped = 0;
  for (const line of lines) {
    const cells = splitLine(line, sep).map((c) => c.trim());
    if (!cells[0] || !cells[1]) { skipped++; continue; }
    if (/^(word|слово|front|wort|parola)$/i.test(cells[0])) continue; // строка-заголовок
    words.push({ it: cells[0], ru: cells[1], ex: cells[2] || '', exRu: cells[3] || '' });
  }
  return { words, skipped };
}

/** Строка CSV с кавычками: "a, b";c → ['a, b', 'c'] */
function splitLine(line, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (ch === sep && !q) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Добавить слова из таблицы в «Мои слова». Возвращает { added, dup, skipped } */
export function importWords(text) {
  const { words, skipped } = parseWords(text);
  let added = 0;
  let dup = 0;
  for (const w of words) {
    if (findMine(w.it)) { dup++; continue; }
    try {
      addMyWord(w);
      added++;
    } catch {
      dup++;
    }
  }
  return { added, dup, skipped };
}
