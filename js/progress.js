// ============ Прогресс: серия дней и график к C1 ============
import { data, getSetting } from './storage.js';
import { today, addDays } from './srs.js';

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
// Программа — в docs/program.md (модель языкового вуза).
// Длительность этапов в месяцах: основной план — 4 + 5 + 7 + 9 + 11 = 36 месяцев (дек 2026 – дек 2029).
export const LEVELS = [
  { id: 'A1', words: 600,  months: 4,  adds: 'базовые фразы, presente, essere/avere, артикли' },
  { id: 'A2', words: 1300, months: 5,  adds: 'passato prossimo, imperfetto, futuro, предлоги' },
  { id: 'B1', words: 2300, months: 7,  adds: 'condizionale, congiuntivo presente, тексты и диалоги' },
  { id: 'B2', words: 3750, months: 9,  adds: 'все формы congiuntivo, passato remoto, сложные тексты' },
  { id: 'C1', words: 5500, months: 11, adds: 'свободная речь, оттенки смысла, пресса, литература, перевод' },
];
export const GOAL_WORDS = LEVELS[LEVELS.length - 1].words;

// Планы: основной — 3 года (~6–7 ч в неделю), интенсив — те же этапы за 2 года (~9–10 ч в неделю).
export const PLANS = {
  c1: { name: '3 года', hint: '~6–7 ч в неделю', speed: 1 },
  fast: { name: '2 года', hint: 'интенсив, ~9–10 ч в неделю', speed: 25 / 36 },
};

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
