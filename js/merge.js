// ============ Склейка прогресса с двух устройств ============
// Прогресс не перезаписывается целиком: из каждой части берём «лучшее»,
// чтобы ничего не потерялось, даже если занимался и на iPhone, и на Mac.
// Чистые функции без браузера — их легко проверить тестами (tools/test-merge.mjs).

/** Поля, которые не уезжают в облако: они касаются только этого устройства */
const LOCAL_ONLY = ['lastExport'];

export function syncable(state) {
  const out = { ...state };
  for (const k of LOCAL_ONLY) delete out[k];
  return out;
}

export function merge(a = {}, b = {}) {
  const deleted = mergeMax(a.deleted, b.deleted);
  const out = {
    version: Math.max(a.version || 1, b.version || 1),
    // Уроки: сколько пройдено — берём больше
    lessonsDone: mergeMax(a.lessonsDone, b.lessonsDone),
    // Теория: показывали хоть где-то — значит, показывали
    theorySeen: { ...a.theorySeen, ...b.theorySeen },
    srs: mergeCards(a.srs, b.srs, deleted),
    myWords: mergeWords(a.myWords, b.myWords, deleted),
    deleted,
    log: mergeLog(a.log, b.log),
    // Слабые места: по каждому дню и виду ошибки — большее
    weak: mergeWeak(a.weak, b.weak),
    // Письмо: у каждого задания — более свежая правка
    writing: mergeNewest(a.writing, b.writing),
    // Итоговые работы: запись с лучшим результатом; «устный сдан» — если сдан хоть где-то
    exams: mergeExams(a.exams, b.exams),
    // Настройки — с того устройства, где их меняли позже
    ...((b.settingsAt || 0) > (a.settingsAt || 0)
      ? { settings: { ...a.settings, ...b.settings }, settingsAt: b.settingsAt }
      : { settings: { ...b.settings, ...a.settings }, settingsAt: a.settingsAt }),
  };
  if (!out.settingsAt) delete out.settingsAt;
  // День первого урока — самый ранний
  const starts = [a.startDate, b.startDate].filter(Boolean).sort();
  if (starts.length) out.startDate = starts[0];
  return out;
}

function mergeExams(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, y] of Object.entries(b)) {
    const x = out[k];
    if (!x) { out[k] = y; continue; }
    const yWins = (y.best || 0) > (x.best || 0) || ((y.best || 0) === (x.best || 0) && (y.t || 0) > (x.t || 0));
    const rec = { ...(yWins ? y : x) };
    const orals = [x.oral, y.oral].filter(Boolean).sort();
    if (orals.length) rec.oral = orals[0];
    out[k] = rec;
  }
  return out;
}

function mergeNewest(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || (v.t || 0) > (out[k].t || 0)) out[k] = v;
  return out;
}

function mergeMax(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? -Infinity, v);
  return out;
}

const isMine = (key) => key.startsWith('my|');
const wasDeleted = (it, t, deleted) => (deleted[it] ?? -Infinity) > (t || 0);

/** Карточки повторения: у каждого слова — более свежая */
function mergeCards(a = {}, b = {}, deleted) {
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key];
    const y = b[key];
    const card = !x ? y : !y ? x : newer(x, y);
    if (isMine(key) && wasDeleted(card.it, card.t, deleted)) continue;
    out[key] = card;
  }
  return out;
}

function newer(x, y) {
  if ((x.t || 0) !== (y.t || 0)) return (x.t || 0) > (y.t || 0) ? x : y;
  // Старые карточки без времени: та, что дальше продвинулась
  if (x.due !== y.due) return x.due > y.due ? x : y;
  return (x.reps || 0) >= (y.reps || 0) ? x : y;
}

/** Мои слова: объединяем; одно и то же слово — более свежая правка; удалённые убираем */
function mergeWords(a = [], b = [], deleted) {
  const byIt = new Map();
  for (const w of [...a, ...b]) {
    const prev = byIt.get(w.it);
    if (!prev || (w.t || 0) > (prev.t || 0)) byIt.set(w.it, w);
  }
  return [...byIt.values()]
    .filter((w) => !wasDeleted(w.it, w.t, deleted))
    .sort((x, y) => (y.t || 0) - (x.t || 0) || (y.added || '').localeCompare(x.added || ''));
}

/** Дневник: по каждому дню берём больше (и «была сессия», если была хоть где-то) */
function mergeLog(a = {}, b = {}) {
  const out = {};
  for (const day of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[day] || {};
    const y = b[day] || {};
    out[day] = {
      learned: Math.max(x.learned || 0, y.learned || 0),
      reviewed: Math.max(x.reviewed || 0, y.reviewed || 0),
      listened: Math.max(x.listened || 0, y.listened || 0),
      translated: Math.max(x.translated || 0, y.translated || 0),
      read: Math.max(x.read || 0, y.read || 0),
      dialogs: Math.max(x.dialogs || 0, y.dialogs || 0),
      written: Math.max(x.written || 0, y.written || 0),
      spoken: Math.max(x.spoken || 0, y.spoken || 0),
      articles: Math.max(x.articles || 0, y.articles || 0),
      cases: Math.max(x.cases || 0, y.cases || 0),
      plurals: Math.max(x.plurals || 0, y.plurals || 0),
      wordorder: Math.max(x.wordorder || 0, y.wordorder || 0),
      verbs: Math.max(x.verbs || 0, y.verbs || 0),
      sec: Math.max(x.sec || 0, y.sec || 0),
      session: Boolean(x.session || y.session),
    };
  }
  return out;
}

function mergeWeak(a = {}, b = {}) {
  const out = {};
  for (const day of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[day] || {};
    const y = b[day] || {};
    const { g: gx, ...kx } = x;
    const { g: gy, ...ky } = y;
    out[day] = mergeMax(kx, ky);
    if (gx || gy) out[day].g = mergeMax(gx, gy);
  }
  return out;
}

/** Одинаковые ли данные (порядок ключей не важен) */
export function same(a, b) {
  return stable(a) === stable(b);
}

function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}
