// ============ Интервальное повторение (алгоритм FSRS) ============
// Идея: слово показывается снова как раз тогда, когда ты начинаешь его забывать.
// FSRS (Free Spaced Repetition Scheduler) — современный алгоритм, как в Anki 23.10+.
// Для каждого слова он помнит две вещи:
//   «устойчивость» — сколько дней слово держится в памяти с вероятностью 90 %,
//   «трудность»    — насколько слово тебе тяжело даётся (1 — легко, 10 — очень трудно).
// Следующий показ — когда вероятность вспомнить падает до 90 %. Получается меньше повторений,
// чем в старом SM-2, при той же памяти: лёгкие слова уходят далеко, трудные возвращаются чаще.
//
// Карточка слова: { topic, it, s, d, last, reps, interval, due, lapses, ef, st, t }
//   s        — устойчивость в днях
//   d        — трудность (1–10)
//   last     — дата последнего ответа 'ГГГГ-ММ-ДД'
//   reps     — сколько раз подряд ответил правильно
//   interval — через сколько дней следующий показ
//   due      — дата следующего показа 'ГГГГ-ММ-ДД'
//   lapses   — сколько раз забывал
//   ef       — «лёгкость» из старого SM-2: держим, чтобы старая версия приложения на другом
//              устройстве (до обновления) не сломала карточку
//   st       — t на момент расчёта FSRS: если t другое, карточку меняла старая версия — пересчитаем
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

// ---------- Оценка ответа (как в FSRS: 1 — забыл, 2 — трудно, 3 — хорошо, 4 — легко) ----------
// 3 — правильно сразу, 2 — правильно, но с подсказкой (ударение/умлаут/опечатка), 1 — ошибка
export const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;

export function gradeOf(ok, note) {
  if (!ok) return AGAIN;
  return note ? HARD : GOOD;
}

// ---------- FSRS-5 ----------
// Параметры по умолчанию из FSRS-5 (подобраны на миллионах повторений в Anki)
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const RETENTION = 0.9;          // показываем слово, когда шанс вспомнить падает до 90 %
const DECAY = -0.5;
const FACTOR = 19 / 81;         // так, чтобы через s дней шанс вспомнить был ровно 90 %
const MAX_INTERVAL = 365 * 3;   // не дальше трёх лет

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round2 = (x) => Math.round(x * 100) / 100;

/** Вероятность вспомнить через t дней при устойчивости s */
export function retrievability(t, s) {
  return (1 + FACTOR * t / s) ** DECAY;
}

const initS = (g) => W[g - 1];
const initD = (g) => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

function nextD(d, g) {
  const delta = -W[6] * (g - 3);
  const d1 = d + delta * (10 - d) / 9;          // чем ближе к 10, тем медленнее растёт
  return clamp(W[7] * initD(EASY) + (1 - W[7]) * d1, 1, 10); // и чуть тянется к среднему
}

function nextS(s, d, r, g, elapsed) {
  if (elapsed < 1) return s * Math.exp(W[17] * (g - 3 + W[18])); // второй раз за день
  if (g === AGAIN) {
    const f = W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r));
    return Math.min(f, s);
  }
  const hard = g === HARD ? W[15] : 1;
  const easy = g === EASY ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
}

const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 864e5);

/**
 * Карточка из старого SM-2 (или изменённая старой версией приложения) → FSRS.
 * Интервал SM-2 и есть примерная устойчивость; «лёгкость» 2.5 ≈ трудность 5, 1.3 ≈ 9.
 */
function migrate(card) {
  const interval = Math.max(1, card.interval || 1);
  card.s = interval;
  card.d = round2(clamp(5 + (2.5 - (card.ef ?? 2.5)) * 3.5, 1, 10));
  card.last = addDays(card.due || today(), -interval);
}

/** Обновляет карточку после ответа с оценкой g (1–4). isNew — слово только что выучено на уроке. */
function apply(card, g, isNew = false) {
  const now = today();
  if (isNew) {
    card.s = initS(g);
    card.d = initD(g);
  } else {
    if (card.s == null || card.st !== card.t) migrate(card);
    const elapsed = Math.max(0, daysBetween(card.last || now, now));
    const r = retrievability(elapsed, card.s);
    card.s = nextS(card.s, card.d, r, g, elapsed);
    card.d = nextD(card.d, g);
  }
  card.s = round2(clamp(card.s, 0.1, 36500));
  card.d = round2(card.d);
  if (g === AGAIN) {
    card.reps = 0;
    card.lapses = (card.lapses || 0) + 1;
  } else {
    card.reps = (card.reps || 0) + 1;
  }
  const ivl = (card.s / FACTOR) * (RETENTION ** (1 / DECAY) - 1);
  card.interval = clamp(Math.round(ivl), 1, MAX_INTERVAL);
  if (g === AGAIN) card.interval = 1; // забыл — переучиваем: завтра ещё раз, дальше снова по FSRS
  card.last = now;
  card.due = addDays(now, card.interval);
  card.ef = round2(clamp(2.5 - (card.d - 5) / 3.5, 1.3, 3)); // для старой версии приложения
  card.t = Date.now();
  card.st = card.t;
}

const keyOf = (topicId, it) => `${topicId}|${it}`;

// ---------- Работа с карточками ----------

/**
 * После урока: новые слова попадают в повторение (первый показ — завтра).
 * Возвращает, сколько слов действительно новых (при повторе урока — 0).
 */
export function addNewWords(topicId, words, hardWords = new Set()) {
  const srs = data().srs;
  data().startDate ??= today(); // день первого урока — старт плана к C1
  let added = 0;
  for (const w of words) {
    const key = keyOf(topicId, w.it);
    if (srs[key]) continue; // слово уже в повторении (урок проходили раньше)
    const card = { topic: topicId, it: w.it, reps: 0, interval: 0, due: today(), lapses: 0 };
    apply(card, hardWords.has(w.it) ? HARD : GOOD, true);
    // Слово только что выучено: первый раз повторим завтра, дальше — по FSRS
    card.interval = 1;
    card.due = addDays(today(), 1);
    srs[key] = card;
    added++;
  }
  save();
  return added;
}

/** Ответ на повторении (g — оценка из gradeOf) */
export function review(card, q) {
  apply(card, q);
  save();
}

/** Карточки, которые пора повторить (самые «просроченные» — первыми) */
export function dueCards(limit = Infinity) {
  const t = today();
  return Object.values(data().srs)
    .filter((c) => c.due <= t)
    .sort((a, b) => a.due.localeCompare(b.due) || (b.d ?? 5) - (a.d ?? 5))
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
