// ============ Интервальное повторение (алгоритм SM-2) ============
// Идея: слово показывается снова как раз тогда, когда ты начинаешь его забывать.
// Ответил легко — следующий показ через 1 день, потом через 6, потом всё реже
// (интервал умножается на «лёгкость» слова, ~2.5). Ошибся — слово снова завтра.
//
// Карточка слова: { topic, it, ef, reps, interval, due, lapses, t }
//   ef       — «лёгкость» слова (от 1.3 до ~2.5+)
//   reps     — сколько раз подряд ответил правильно
//   interval — через сколько дней следующий показ
//   due      — дата следующего показа 'ГГГГ-ММ-ДД'
//   lapses   — сколько раз забывал
//   t        — когда карточку меняли последний раз (для синхронизации: побеждает свежая)
import { data, save } from './storage.js';

// ---------- Даты (по местному времени, без часов) ----------
export function today() {
  return fmt(new Date());
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return fmt(d);
}

function fmt(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isWeekend(date = new Date()) {
  return date.getDay() === 0 || date.getDay() === 6;
}

// ---------- Оценка ответа (0–5, как в SM-2) ----------
// 4 — правильно сразу, 3 — правильно, но с подсказкой (ударение/опечатка), 1 — ошибка
export function gradeOf(ok, note) {
  if (!ok) return 1;
  return note ? 3 : 4;
}

/** Главная формула SM-2: обновляет карточку после ответа с оценкой q */
function apply(card, q) {
  if (q < 3) {
    card.reps = 0;
    card.interval = 1;
    card.lapses = (card.lapses || 0) + 1;
  } else {
    card.reps += 1;
    card.interval = card.reps === 1 ? 1 : card.reps === 2 ? 6 : Math.round(card.interval * card.ef);
  }
  card.ef = Math.max(1.3, card.ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  card.ef = Math.round(card.ef * 100) / 100;
  card.due = addDays(today(), card.interval);
  card.t = Date.now();
}

const keyOf = (topicId, it) => `${topicId}|${it}`;

// ---------- Работа с карточками ----------

/**
 * После урока: новые слова попадают в повторение (первый показ — завтра).
 * Возвращает, сколько слов действительно новых (при повторе урока — 0).
 */
export function addNewWords(topicId, words, hardWords = new Set()) {
  const srs = data().srs;
  data().startDate ??= today(); // день первого урока — старт плана к B2
  let added = 0;
  for (const w of words) {
    const key = keyOf(topicId, w.it);
    if (srs[key]) continue; // слово уже в повторении (урок проходили раньше)
    const card = { topic: topicId, it: w.it, ef: 2.5, reps: 0, interval: 0, due: today(), lapses: 0 };
    apply(card, hardWords.has(w.it) ? 3 : 4);
    srs[key] = card;
    added++;
  }
  save();
  return added;
}

/** Ответ на повторении */
export function review(card, q) {
  apply(card, q);
  save();
}

/** Карточки, которые пора повторить (самые «просроченные» — первыми) */
export function dueCards(limit = Infinity) {
  const t = today();
  return Object.values(data().srs)
    .filter((c) => c.due <= t)
    .sort((a, b) => a.due.localeCompare(b.due) || a.ef - b.ef)
    .slice(0, limit);
}

/** Сколько слов к повторению на каждый из ближайших дней: [сегодня, завтра, …] */
export function forecast(days = 7) {
  const t = today();
  const out = Array(days).fill(0);
  for (const c of Object.values(data().srs)) {
    for (let i = 0; i < days; i++) {
      const d = addDays(t, i);
      if (i === 0 ? c.due <= d : c.due === d) { out[i]++; break; }
    }
  }
  return out;
}

/** Общая статистика: всего слов, «знаю твёрдо» (интервал ≥ 21 дня), «учу» */
export function stats() {
  const cards = Object.values(data().srs);
  const solid = cards.filter((c) => c.interval >= 21).length;
  return { total: cards.length, solid, learning: cards.length - solid };
}

// ---------- Дневник занятий (пригодится для серии дней и прогресса) ----------
export function logToday(field, n = 1) {
  const log = data().log;
  const firstToday = !log[today()];
  const day = (log[today()] ??= { learned: 0, reviewed: 0, session: false });
  // Первое занятие за день продлевает серию — сообщаем приложению, чтобы поздравить
  if (firstToday) setTimeout(() => window.dispatchEvent(new CustomEvent('streak-extended')), 0);
  if (typeof n === 'boolean') day[field] = n;
  else day[field] = (day[field] || 0) + n;
  save();
}

export function todayLog() {
  return data().log[today()] || { learned: 0, reviewed: 0, session: false };
}
