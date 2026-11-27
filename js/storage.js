// ============ Сохранение прогресса на устройстве ============
// Весь прогресс — один объект, который хранится в localStorage
// (это небольшая «память» браузера, она не стирается при закрытии).
// Позже этот же объект будем синхронизировать между iPhone и Mac.

const KEY = 'piano-piano-progress';

const EMPTY = {
  version: 1,
  lessonsDone: {}, // { 'a1/05-famiglia': 2 } — сколько уроков темы пройдено
  settings: {
    sounds: true, // звуки за правильный/неправильный ответ
  },
};

let state = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    return { ...EMPTY, ...saved, settings: { ...EMPTY.settings, ...saved.settings } };
  } catch {
    return structuredClone(EMPTY);
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Не удалось сохранить прогресс:', err);
  }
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
