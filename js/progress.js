// ============ Прогресс: серия дней и график к C1 ============
import { data, getSetting } from './storage.js';
import { today, addDays } from './srs.js';
import { LANG } from './lang.js';

// ---------- Серия дней ----------
// День засчитан, если в нём было хоть какое-то занятие (урок или повторение).

function activeDays() {
  return new Set(Object.keys(data().log));
}

/** Текущая серия. Если сегодня ещё не занимался — серия жива, считаем со вчера. */
export function currentStreak() {
  const days = activeDays();
  let d = today();
  if (!days.has(d)) d = addDays(d, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function bestStreak() {
  const sorted = [...activeDays()].sort();
  let best = 0, run = 0, prev = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function studiedToday() {
  return activeDays().has(today());
}

/** Последние 7 дней: [{ date, active, isToday }] — от понедельника этой недели */
export function thisWeek() {
  const days = activeDays();
  const t = new Date(`${today()}T12:00`);
  const monday = addDays(today(), -((t.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { date, active: days.has(date), isToday: date === today(), future: date > today() };
  });
}

// ---------- План к C1 («свободно владею») ----------
// Программы — docs/program.md (итальянский) и docs/program-de.md (немецкий), модель языкового вуза.
// Длительность этапов в месяцах и сами планы — в lang.js: итальянский — 36 месяцев (3 года),
// немецкий — 48 месяцев (4 года): он требует примерно на 30% больше часов.
export const LEVELS = LANG.levels;
export const GOAL_WORDS = LEVELS[LEVELS.length - 1].words;

// Планы: основной (~6–7 ч в неделю) и интенсив (~9–10 ч в неделю) — те же этапы быстрее.
export const PLANS = LANG.plans;

/** Выбранный план. Старые значения ('2y', '1y') превращаются в основной план. */
export function planId() {
  return PLANS[getSetting('plan')] ? getSetting('plan') : 'c1';
}

const DAYS_IN_MONTH = 30.44;

/** Сколько слов уже выучено (попали в повторение) */
export function wordsKnown() {
  return Object.keys(data().srs).length;
}

/** Даты окончания этапов по выбранному плану */
export function milestones() {
  const start = data().startDate || today();
  const speed = PLANS[planId()].speed;
  let offset = 0;
  return LEVELS.map((l) => {
    offset += l.months * DAYS_IN_MONTH * speed;
    return { ...l, date: addDays(start, Math.round(offset)) };
  });
}

function daysBetween(a, b) {
  return Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 86400000);
}

/** Сколько слов должно быть выучено к дате по плану (линейно внутри каждого этапа) */
export function expectedWords(date = today()) {
  const start = data().startDate || today();
  let prevDate = start, prevWords = 0;
  for (const m of milestones()) {
    if (date <= m.date) {
      const k = daysBetween(prevDate, date) / Math.max(1, daysBetween(prevDate, m.date));
      return Math.round(prevWords + Math.max(0, k) * (m.words - prevWords));
    }
    prevDate = m.date;
    prevWords = m.words;
  }
  return GOAL_WORDS;
}

/** Текущий этап по плану (тот, что идёт сейчас) */
export function currentPhase(date = today()) {
  const ms = milestones();
  const i = ms.findIndex((m) => date <= m.date);
  const idx = i === -1 ? ms.length - 1 : i;
  return { ...ms[idx], index: idx, from: idx === 0 ? data().startDate || today() : ms[idx - 1].date, fromWords: idx === 0 ? 0 : ms[idx - 1].words };
}

/**
 * Иду ли по графику?
 * status: 'ahead' | 'on' | 'behind'; diff — разница в словах; days — примерно сколько это дней по плану.
 */
export function scheduleStatus() {
  const actual = wordsKnown();
  const expected = expectedWords();
  const diff = actual - expected;
  const ph = currentPhase();
  const perDay = (ph.words - ph.fromWords) / Math.max(1, daysBetween(ph.from, ph.date));
  const days = Math.round(Math.abs(diff) / Math.max(0.1, perDay));
  // Небольшой запас в обе стороны: ±10% или ±1 урок — это ещё «по графику»
  const margin = Math.max(6, expected * 0.1);
  const status = diff > margin ? 'ahead' : diff < -margin ? 'behind' : 'on';
  return { status, actual, expected, diff, days, perDay };
}

/** Накопленное число выученных слов по дням (для графика «факт») */
export function learnedSeries() {
  const log = data().log;
  let sum = 0;
  return Object.keys(log)
    .sort()
    .map((date) => ({ date, words: (sum += log[date].learned || 0) }));
}
