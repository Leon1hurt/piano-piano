// ============ Мои слабые места ============
// Приложение само замечает, на чём ты спотыкаешься, и предлагает тренировку.
// Ошибки считаются по видам (артикли, умлауты, опечатки…) по дням:
//   data().weak = { '2026-12-14': { article: 2, accents: 1, g: { 'a2/33-einkaufen': 1 } } }
// По дням — чтобы показывать последние 30 дней и чтобы склейка с другим устройством
// была простой (по каждому дню и виду берётся большее, см. merge.js).
// Трудные слова отдельно не храним: их видно по карточкам повторения (сколько раз забывал).
import { data, save } from './storage.js';
import { today, addDays } from './srs.js';
import { LANG } from './lang.js';

const DE = LANG.code === 'de';
const KEEP_DAYS = 90; // старше — удаляем, чтобы прогресс не разрастался

/** Виды ошибок: значок, название и совет. Порядок — порядок на экране. */
export const KINDS = {
  article: { icon: '🎨', title: 'Артикли', tip: DE ? 'Учи слово сразу с артиклем и смотри на цвет: der синий, die красный, das зелёный.' : 'Учи слово сразу с артиклем: il pane, la casa, lo zaino.' },
  cases: { icon: '🧩', title: 'Падежи', tip: 'Akkusativ: der → den. Dativ: der/das → dem, die → der. После mit и von — всегда Dativ.' },
  plural: { icon: '📚', title: 'Множественное число', tip: 'die → -(e)n, der → чаще -e, короткие das → -er с умлаутом. Учи мн. ч. вместе со словом: der Tisch, die Tische.' },
  order: { icon: '🔀', title: 'Порядок слов', tip: 'Глагол — на 2-м месте. Второй глагол, причастие и приставка — в конец. После weil, dass, wenn — глагол в самый конец.' },
  verbs: { icon: '🔤', title: 'Сильные глаголы', tip: 'Учи три формы вместе, как стишок: fahren – fuhr – ist gefahren. Движение и перемена состояния — с ist.' },
  grammar: { icon: '📘', title: 'Грамматика', tip: 'Перечитай теорию темы и сделай упражнения ещё раз.' },
  listening: { icon: '🎧', title: 'На слух', tip: 'Слушай фразы медленно (🐢), а потом обычной скоростью.' },
  translation: { icon: '✍️', title: 'Перевод с русского', tip: 'Сначала вспомни глагол и поставь его на место, потом остальное.' },
  accents: { icon: DE ? '🔤' : '✒️', title: DE ? 'Умлауты и ß' : 'Ударения', tip: DE ? 'Пиши ä, ö, ü и ß кнопками под полем ответа. Без них слово часто становится другим: schon ≠ schön.' : 'Ставь ударения кнопками под полем ответа: è ≠ e, perché.' },
  caps: { icon: '🔠', title: 'Большая буква', tip: 'Все существительные в немецком пишутся с большой буквы: das Haus, die Zeit.' },
  spelling: { icon: '🐛', title: 'Опечатки', tip: 'Перед «Проверить» перечитай слово по буквам. Особенно двойные согласные.' },
};

/** Какие виды ошибок видны в подсказке проверки (check.js) */
function kindsFromNote(note = '') {
  const out = [];
  if (/артикл/i.test(note)) out.push('article');
  if (/умлаут|ударени|ß/i.test(note)) out.push('accents');
  if (/большой буквы/i.test(note)) out.push('caps');
  if (/Почти|Опечатка|Двойная согласная/.test(note)) out.push('spelling');
  return out;
}

/** Вид ошибки по типу упражнения, если ответ неверный */
const BY_TYPE = { gap: 'grammar', dictation: 'listening', hear: 'listening', translate: 'translation' };

function bump(kind, topicId) {
  const all = (data().weak ??= {});
  const day = (all[today()] ??= {});
  if (kind === 'grammar' && topicId) {
    day.g ??= {};
    day.g[topicId] = (day.g[topicId] || 0) + 1;
  }
  day[kind] = (day[kind] || 0) + 1;
}

/**
 * Записать ответ упражнения.
 * type — тип упражнения (choice, type, gap, dictation…), ok — верно ли, note — подсказка проверки,
 * topicId — тема (для грамматики).
 */
export function noteAnswer(type, ok, note, topicId) {
  const kinds = new Set(kindsFromNote(note));
  if (!ok && BY_TYPE[type]) kinds.add(BY_TYPE[type]);
  if (!ok && type === 'article') kinds.add('article');
  if (!ok && type === 'case') kinds.add('cases');
  if (!ok && type === 'plural') kinds.add('plural');
  if (!ok && type === 'order') kinds.add('order');
  if (!ok && type === 'verbs') kinds.add('verbs');
  if (!kinds.size) return;
  for (const k of kinds) bump(k, topicId);
  trim();
  save({ quiet: true });
}

function trim() {
  const all = data().weak;
  const oldest = addDays(today(), -KEEP_DAYS);
  for (const d of Object.keys(all)) if (d < oldest) delete all[d];
}

/**
 * Сводка за последние days дней:
 * { kinds: [{ kind, n, icon, title, tip }] (по убыванию), grammar: [{ topicId, n }], total }
 */
export function weakSummary(days = 30) {
  const from = addDays(today(), -days + 1);
  const sums = {};
  const g = {};
  for (const [d, day] of Object.entries(data().weak || {})) {
    if (d < from) continue;
    for (const [k, n] of Object.entries(day)) {
      if (k === 'g') for (const [t, m] of Object.entries(n)) g[t] = (g[t] || 0) + m;
      else sums[k] = (sums[k] || 0) + n;
    }
  }
  const kinds = Object.keys(KINDS)
    .filter((k) => sums[k] && (DE || !['caps', 'cases', 'plural', 'order', 'verbs'].includes(k)))
    .map((k) => ({ kind: k, n: sums[k], ...KINDS[k] }))
    .sort((a, b) => b.n - a.n);
  const grammar = Object.entries(g).map(([topicId, n]) => ({ topicId, n })).sort((a, b) => b.n - a.n);
  return { kinds, grammar, total: kinds.reduce((s, k) => s + k.n, 0) };
}

/**
 * Трудные слова: которые забывал чаще всего (из карточек повторения).
 * Сначала — больше забываний, при равенстве — «тяжелее» по алгоритму повторения.
 */
export function hardCards(limit = 15) {
  return Object.values(data().srs)
    .filter((c) => (c.lapses || 0) > 0)
    .sort((a, b) => (b.lapses || 0) - (a.lapses || 0) || (b.d ?? 5) - (a.d ?? 5))
    .slice(0, limit);
}
