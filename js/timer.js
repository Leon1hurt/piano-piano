// ============ Сколько минут занимался ============
// Считаем время, пока идёт урок или тренировка (у приложения класс in-lesson) и экран открыт.
// Если минуту ничего не нажимаешь и ничего не звучит — время не идёт: телефон, забытый
// на уроке, минуты не накручивает. Время — в дневнике дня: log['2026-12-15'].sec.
// Тикаем раз в 15 секунд и сохраняем тихо: в облако минуты уедут со следующим ответом.
import { data, save, getSetting } from './storage.js';
import { today, addDays } from './srs.js';

const TICK = 15000;
const IDLE = 60000;
let last = Date.now();

const touch = () => { last = Date.now(); };
['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, touch, { capture: true, passive: true }));

setInterval(() => {
  if (document.hidden || !document.querySelector('.app.in-lesson')) return;
  if (window.speechSynthesis?.speaking) touch(); // shadowing и озвучка — это тоже занятие
  if (Date.now() - last > IDLE) return;
  const day = data().log[today()];
  if (!day) return; // день начинается с первого ответа — одно открытое окно серию не продлевает
  day.sec = (day.sec || 0) + TICK / 1000;
  save({ quiet: true });
}, TICK);

/** Минут за день */
export function minutesOn(date = today()) {
  return Math.round((data().log[date]?.sec || 0) / 60);
}

/** Минуты за последние n дней: [{ date, min }], последний — сегодня */
export function lastDays(n = 7) {
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today(), i - n + 1);
    return { date, min: minutesOn(date) };
  });
}

/** Всего минут за всё время */
export function totalMinutes() {
  return Math.round(Object.values(data().log).reduce((s, d) => s + (d.sec || 0), 0) / 60);
}

// ---------- Недельная цель ----------
export const WEEK_GOALS = [60, 120, 180, 300]; // минут в неделю: выбор в настройках

/** Неделя с понедельника: { min, goal, pct } */
export function weekProgress() {
  const t = new Date(`${today()}T12:00`);
  const monday = addDays(today(), -((t.getDay() + 6) % 7));
  let min = 0;
  for (let d = monday; d <= today(); d = addDays(d, 1)) min += (data().log[d]?.sec || 0) / 60;
  const goal = getSetting('weekGoal') || 120;
  return { min: Math.round(min), goal, pct: Math.min(1, min / goal), monday };
}

/** Кольцо недельной цели (SVG). size — диаметр в px */
export function weekRingSVG({ min, goal, pct }, size = 88) {
  const r = 38;
  const len = 2 * Math.PI * r;
  return `
    <svg class="week-ring ${pct >= 1 ? 'full' : ''}" width="${size}" height="${size}" viewBox="0 0 88 88" role="img" aria-label="Неделя: ${min} из ${goal} минут">
      <circle cx="44" cy="44" r="${r}" class="ring-bg"/>
      <circle cx="44" cy="44" r="${r}" class="ring-fg" stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - pct)}" transform="rotate(-90 44 44)"/>
      <text x="44" y="42" text-anchor="middle" class="ring-n">${pct >= 1 ? '✓' : min}</text>
      <text x="44" y="58" text-anchor="middle" class="ring-of">${pct >= 1 ? `${min} мин` : `из ${goal}`}</text>
    </svg>`;
}

const DONE_KEY = 'aeterna-week-goal-done';
/** Цель недели выполнена только что (поздравляем один раз за неделю на устройстве) */
export function weekGoalJustDone() {
  const w = weekProgress();
  if (w.pct < 1 || localStorage.getItem(DONE_KEY) === w.monday) return false;
  localStorage.setItem(DONE_KEY, w.monday);
  return true;
}
