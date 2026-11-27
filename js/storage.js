// ============ Сохранение прогресса на устройстве ============
// Весь прогресс — один объект, который хранится в localStorage
// (это небольшая «память» браузера, она не стирается при закрытии).
// Позже этот же объект будем синхронизировать между iPhone и Mac.

const KEY = 'piano-piano-progress';

const EMPTY = {
  version: 1,
  lessonsDone: {}, // { 'a1/05-famiglia': 2 } — сколько уроков темы пройдено
  srs: {},         // карточки интервального повторения (см. srs.js)
  theorySeen: {},  // { 'a0/03-chi-sono': true } — теорию темы уже показывали перед уроком
  myWords: [],     // мои слова: [{ it, ru, ex?, exRu?, added }]
  log: {},         // дневник занятий: { '2026-11-28': { learned: 6, reviewed: 20, session: true } }
  settings: {
    sounds: true, // звуки за правильный/неправильный ответ
    plan: '2y',   // план к B2: '2y' — 2 года, '1y' — 1 год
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

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Не удалось сохранить прогресс:', err);
  }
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
const APP_ID = 'piano-piano';
const BACKUP_KEY = 'piano-piano-before-import'; // копия «до импорта» — на случай, если файл был не тот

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
    throw new Error('Это не файл Piano piano');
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
