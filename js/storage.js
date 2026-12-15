// ============ Сохранение прогресса на устройстве ============
// Весь прогресс — один объект, который хранится в localStorage
// (это небольшая «память» браузера, она не стирается при закрытии).
// Этот же объект синхронизируется между iPhone и Mac (см. sync.js).

import { LANG } from './lang.js';

// У каждого языка свой прогресс: итальянский — 'piano-piano-progress', немецкий — 'piano-piano-progress-de'
const KEY = LANG.storageKey;

const EMPTY = {
  version: 1,
  lessonsDone: {}, // { 'a1/05-famiglia': 2 } — сколько уроков темы пройдено
  srs: {},         // карточки интервального повторения (см. srs.js)
  theorySeen: {},  // { 'a0/03-chi-sono': true } — теорию темы уже показывали перед уроком
  myWords: [],     // мои слова: [{ it, ru, ex?, exRu?, added, t }]
  deleted: {},     // удалённые мои слова: { 'la spiaggia': время удаления } — чтобы удаление дошло до других устройств
  exams: {},       // итоговые работы: { A1: { best, last: { date, score, parts }, oral, oralAnswers, t } }
  writing: {},     // письмо: { 'write/a1-01-presentati': { text, fixed, t } } — черновик и исправленный вариант
  weak: {},        // слабые места: { '2026-12-14': { article: 2, accents: 1, g: { 'a2/33-einkaufen': 1 } } } — см. weak.js
  log: {},         // дневник занятий: { '2026-11-28': { learned: 6, reviewed: 20, listened: 5, translated: 3, read: 1, dialogs: 1, written: 1, spoken: 3, articles: 15, cases: 10, plurals: 10, wordorder: 6, verbs: 15, sec: 1260, session: true } — sec: секунд занятий (timer.js) }
  settings: {
    sounds: true, // звуки за правильный/неправильный ответ
    plan: 'c1',   // план к C1: 'c1' — 3 года (основной), 'fast' — 2 года (интенсив); см. PLANS в progress.js
    weekGoal: 120, // недельная цель в минутах (кольцо в «Прогрессе», timer.js)
  },
  // startDate: 'ГГГГ-ММ-ДД' — день первого урока, от него считается график
};

let state = load();

function load() {
  const fresh = structuredClone(EMPTY);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    return { ...fresh, ...saved, settings: { ...fresh.settings, ...saved.settings } };
  } catch {
    return fresh;
  }
}

export function save({ quiet = false } = {}) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Не удалось сохранить прогресс:', err);
  }
  // Сообщаем синхронизации, что есть изменения (quiet — когда сохраняем то, что пришло из облака)
  if (!quiet) window.dispatchEvent(new CustomEvent('progress-saved'));
}

/** Заменить прогресс склеенным с облаком (поля только этого устройства не трогаем) */
export function applySynced(merged) {
  const local = { lastExport: state.lastExport };
  state = { ...structuredClone(EMPTY), ...merged, ...local };
  state.settings = { ...EMPTY.settings, ...merged.settings };
  save({ quiet: true });
}

/** Прямой доступ к данным — для srs.js. После изменений нужно вызвать save(). */
export function data() {
  return state;
}

/** Сколько уроков темы пройдено */
export function lessonsDone(topicId) {
  return state.lessonsDone[topicId] || 0;
}

/** Отметить урок пройденным (если это следующий по порядку) */
export function completeLesson(topicId, lessonIndex) {
  if (lessonIndex >= lessonsDone(topicId)) {
    state.lessonsDone[topicId] = lessonIndex + 1;
    save();
  }
}

/** Настройки: getSetting('sounds') → true/false */
export function getSetting(name) {
  return state.settings[name];
}

export function setSetting(name, value) {
  state.settings[name] = value;
  state.settingsAt = Date.now(); // при синхронизации побеждают более свежие настройки
  save();
}

/** Теория темы: показывали ли её уже перед первым уроком */
export function theorySeen(topicId) {
  return Boolean(state.theorySeen?.[topicId]);
}

export function markTheorySeen(topicId) {
  (state.theorySeen ??= {})[topicId] = true;
  save();
}

// ---------- Резервная копия ----------
const APP_ID = LANG.appId; // в файле копии записано, чей это прогресс: итальянского или немецкого
const BACKUP_KEY = `${KEY}-before-import`; // копия «до импорта» — на случай, если файл был не тот

/** Весь прогресс одним объектом для файла */
export function exportData() {
  state.lastExport = new Date().toISOString();
  save();
  return { app: APP_ID, version: state.version, exportedAt: state.lastExport, data: state };
}

/**
 * Загружает прогресс из файла (заменяет текущий).
 * Перед заменой сохраняет текущий прогресс отдельно — его можно вернуть.
 */
export function importData(file) {
  if (!file || file.app !== APP_ID || typeof file.data !== 'object' || !file.data.lessonsDone) {
    throw new Error(file?.app?.startsWith?.('piano-piano')
      ? `Это копия другого языка. Сначала переключи язык в ⚙️ Настройках`
      : 'Это не файл Aeterna');
  }
  localStorage.setItem(BACKUP_KEY, JSON.stringify(state));
  localStorage.setItem(KEY, JSON.stringify(file.data));
  state = load();
}

export function hasBackupBeforeImport() {
  return Boolean(localStorage.getItem(BACKUP_KEY));
}

export function undoImport() {
  const prev = localStorage.getItem(BACKUP_KEY);
  if (!prev) return;
  localStorage.setItem(KEY, prev);
  localStorage.removeItem(BACKUP_KEY);
  state = load();
}

export function lastExport() {
  return state.lastExport || null;
}
