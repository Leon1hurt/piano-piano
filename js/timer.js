// ============ Сколько минут занимался ============
// Считаем время, пока идёт урок или тренировка (у приложения класс in-lesson) и экран открыт.
// Если минуту ничего не нажимаешь и ничего не звучит — время не идёт: телефон, забытый
// на уроке, минуты не накручивает. Время — в дневнике дня: log['2026-12-15'].sec.
// Тикаем раз в 15 секунд и сохраняем тихо: в облако минуты уедут со следующим ответом.
import { data, save } from './storage.js';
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
