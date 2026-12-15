// ============ Достижения ============
// Значки считаются из того, что уже есть в прогрессе: серия, слова, уроки, минуты, тренажёры.
// Ничего нового в облако не пишем: значок получен, если цифра дошла до цели.
// Какие значки уже показаны (чтобы поздравить один раз) — помним на этом устройстве.
import { data } from './storage.js';
import { bestStreak } from './progress.js';
import { stats } from './srs.js';
import { totalMinutes } from './timer.js';
import { LANG } from './lang.js';

const sum = (field) => Object.values(data().log).reduce((s, d) => s + (d[field] || 0), 0);
const lessons = () => Object.values(data().lessonsDone).reduce((a, b) => a + b, 0);
const words = () => Object.keys(data().srs).length;
const examPassed = (level) => (data().exams?.[level]?.best || 0) >= 0.7; // как в exams.json: сдана — от 70%

// { id, icon, name, desc, goal, value() } — value считает, сколько уже есть
const BADGES = [
  { id: 'lesson1', icon: '🌱', name: 'Первый шаг', desc: 'Пройди первый урок', goal: 1, value: lessons },
  { id: 'lesson10', icon: '📗', name: '10 уроков', desc: 'Пройди 10 уроков', goal: 10, value: lessons },
  { id: 'lesson50', icon: '📚', name: '50 уроков', desc: 'Пройди 50 уроков', goal: 50, value: lessons },
  { id: 'lesson100', icon: '🎓', name: 'Сто уроков', desc: 'Пройди 100 уроков', goal: 100, value: lessons },
  { id: 'streak3', icon: '🔥', name: 'Три дня', desc: 'Занимайся 3 дня подряд', goal: 3, value: bestStreak },
  { id: 'streak7', icon: '🗓️', name: 'Неделя', desc: 'Занимайся 7 дней подряд', goal: 7, value: bestStreak },
  { id: 'streak30', icon: '🏆', name: 'Месяц', desc: 'Занимайся 30 дней подряд', goal: 30, value: bestStreak },
  { id: 'streak100', icon: '💎', name: 'Сто дней', desc: 'Занимайся 100 дней подряд', goal: 100, value: bestStreak },
  { id: 'words50', icon: '🔤', name: '50 слов', desc: '50 слов в повторении', goal: 50, value: words },
  { id: 'words250', icon: '🧠', name: '250 слов', desc: '250 слов в повторении', goal: 250, value: words },
  { id: 'words1000', icon: '🏛️', name: 'Тысяча слов', desc: '1000 слов в повторении', goal: 1000, value: words },
  { id: 'solid100', icon: '🪨', name: 'Крепкая сотня', desc: '100 слов знаешь твёрдо (повтор раз в 3 недели и реже)', goal: 100, value: () => stats().solid },
  { id: 'review500', icon: '🔁', name: '500 повторений', desc: 'Повтори слова 500 раз', goal: 500, value: () => sum('reviewed') },
  { id: 'hour1', icon: '⏱', name: 'Первый час', desc: 'Позанимайся в сумме 1 час', goal: 60, value: totalMinutes },
  { id: 'hour10', icon: '⌛', name: '10 часов', desc: 'Позанимайся в сумме 10 часов', goal: 600, value: totalMinutes },
  { id: 'listen100', icon: '🎧', name: 'Чуткое ухо', desc: 'Пойми на слух 100 фраз', goal: 100, value: () => sum('listened') },
  { id: 'speak50', icon: '🗣️', name: 'Голос', desc: 'Скажи вслух 50 фраз', goal: 50, value: () => sum('spoken') },
  { id: 'read5', icon: '📖', name: 'Читатель', desc: 'Прочитай 5 текстов', goal: 5, value: () => sum('read') },
  { id: 'write1', icon: '✍️', name: 'Перо', desc: 'Напиши первый текст', goal: 1, value: () => sum('written') },
  { id: 'mywords10', icon: '📝', name: 'Свой словарь', desc: 'Добавь 10 своих слов', goal: 10, value: () => (data().myWords || []).length },
  { id: 'examA1', icon: '🥉', name: 'Уровень A1', desc: 'Сдай итоговую работу A1', goal: 1, value: () => +examPassed('A1') },
  { id: 'examA2', icon: '🥈', name: 'Уровень A2', desc: 'Сдай итоговую работу A2', goal: 1, value: () => +examPassed('A2') },
  ...(LANG.code === 'de'
    ? [
        { id: 'articles300', icon: '🎨', name: 'der, die, das', desc: '300 ответов в тренажёре артиклей', goal: 300, value: () => sum('articles') },
        { id: 'cases200', icon: '🧩', name: 'Падежи', desc: '200 ответов в тренажёре падежей', goal: 200, value: () => sum('cases') },
        { id: 'verbs200', icon: '⚙️', name: 'Сильные глаголы', desc: '200 ответов в тренажёре глаголов', goal: 200, value: () => sum('verbs') },
      ]
    : []),
];

/** Все значки с прогрессом: [{ ...badge, have, done }] */
export function achievements() {
  return BADGES.map((b) => {
    const have = Math.min(b.goal, Math.floor(b.value() || 0));
    return { ...b, have, done: have >= b.goal };
  });
}

const SEEN = `aeterna-badges-${LANG.code}`;
const seen = () => new Set(JSON.parse(localStorage.getItem(SEEN) || '[]'));

/**
 * Новые значки с прошлой проверки. При самом первом запуске (ничего ещё не запомнено)
 * просто запоминаем уже полученные — чтобы не засыпать поздравлениями за старые успехи.
 */
export function newAchievements() {
  const first = localStorage.getItem(SEEN) === null;
  const known = seen();
  const fresh = achievements().filter((b) => b.done && !known.has(b.id));
  if (fresh.length) localStorage.setItem(SEEN, JSON.stringify([...known, ...fresh.map((b) => b.id)]));
  else if (first) localStorage.setItem(SEEN, '[]');
  return first ? [] : fresh;
}
