// ============ Загрузка учебного контента из папки data/ ============
import { lessonsDone } from './storage.js';
import { myWords, MY } from './mywords.js';

let course = null; // загружаем один раз и запоминаем

/**
 * Загружает levels.json и все темы. Возвращает:
 * { levels: [{ id, title, topics: [тема, ...] }], topics: [все темы по порядку] }
 */
export async function loadCourse() {
  if (course) return course;
  const levelsFile = await getJSON('data/levels.json');
  const size = levelsFile.lessonSize;

  const levels = await Promise.all(
    levelsFile.levels.map(async (level) => {
      const topics = await Promise.all(level.topics.map((path) => getJSON(`data/${path}.json`)));
      topics.forEach((t) => {
        t.level = level.id;
        t.lessons = splitIntoLessons(t.words, size);
      });
      return { ...level, topics };
    })
  );

  course = { levels, topics: levels.flatMap((l) => l.topics) };
  return course;
}

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Не удалось загрузить ${url}`);
  return res.json();
}

/** Делит слова на уроки по size штук. Слишком короткий хвост (1–2 слова) добавляет к последнему уроку. */
function splitIntoLessons(words, size) {
  const lessons = [];
  for (let i = 0; i < words.length; i += size) lessons.push(words.slice(i, i + size));
  const last = lessons[lessons.length - 1];
  if (lessons.length > 1 && last.length < 3) {
    lessons.pop();
    lessons[lessons.length - 1].push(...last);
  }
  return lessons;
}

/**
 * Состояние темы на карте:
 * 'done' — все уроки пройдены, 'current' — открыта, 'locked' — ещё закрыта.
 * Темы открываются строго по порядку.
 */
export function topicStatus(topic) {
  const i = course.topics.indexOf(topic);
  if (lessonsDone(topic.id) >= topic.lessons.length) return 'done';
  const prev = course.topics[i - 1];
  if (!prev || lessonsDone(prev.id) >= prev.lessons.length) return 'current';
  return 'locked';
}

export function findTopic(id) {
  return course.topics.find((t) => t.id === id);
}

/** Все слова от начала курса до этой темы включительно — из них берём неправильные варианты ответов */
export function wordsUpTo(topicId) {
  const i = course.topics.findIndex((t) => t.id === topicId);
  return course.topics.slice(0, i + 1).flatMap((t) => t.words);
}

/** Найти слово по теме и итальянскому написанию (для карточек повторения) */
export function findWord(topicId, it) {
  if (topicId === MY) return myWords().find((w) => w.it === it);
  return findTopic(topicId)?.words.find((w) => w.it === it);
}

/** Слова для неправильных вариантов при повторении: всё до самой дальней из тем + мои слова */
export function poolFor(topicIds) {
  const idx = topicIds.filter((id) => id !== MY).map((id) => course.topics.findIndex((t) => t.id === id));
  const last = idx.length ? Math.max(...idx) : 0;
  return [...course.topics.slice(0, last + 1).flatMap((t) => t.words), ...myWords()];
}
