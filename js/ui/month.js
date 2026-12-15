// ============ Итоги месяца (вкладка «Прогресс») ============
// Всё считается из дневника занятий data().log и ошибок data().weak — ничего нового не храним.
// Стрелки ‹ › листают месяцы; «Поделиться» отправляет короткий текст (iPhone: Сообщения, Telegram…).
import { data } from '../storage.js';
import { today } from '../srs.js';
import { LANG } from '../lang.js';
import { KINDS } from '../weak.js';
import { plural } from '../session.js';

const DE = LANG.code === 'de';
const FIELDS = [
  ['learned', '✨', 'новых слов', 'новое слово', 'новых слова'],
  ['reviewed', '🔁', 'повторений', 'повторение', 'повторения'],
  ['listened', '🎧', 'фраз на слух', 'фраза на слух', 'фразы на слух'],
  ['translated', '✍️', 'переводов', 'перевод', 'перевода'],
  ['spoken', '🗣️', 'фраз вслух', 'фраза вслух', 'фразы вслух'],
  ['read', '📖', 'текстов', 'текст', 'текста'],
  ['dialogs', '💬', 'диалогов', 'диалог', 'диалога'],
  ['written', '📝', 'сочинений', 'сочинение', 'сочинения'],
];

const pad = (n) => String(n).padStart(2, '0');
const monthKey = (y, m) => `${y}-${pad(m + 1)}`; // m — с нуля, как в Date
const monthName = (y, m) => new Date(y, m, 15).toLocaleDateString('ru-RU', { month: 'long' });

/** Сводка за месяц: { min, days, totalDays, sums, best: {date, min}, weak } */
export function monthStats(y, m) {
  const key = monthKey(y, m);
  const totalDays = new Date(y, m + 1, 0).getDate();
  const sums = {};
  let sec = 0;
  let days = 0;
  let best = null;
  for (const [date, d] of Object.entries(data().log)) {
    if (!date.startsWith(key)) continue;
    days++;
    sec += d.sec || 0;
    for (const [f] of FIELDS) sums[f] = (sums[f] || 0) + (d[f] || 0);
    const min = Math.round((d.sec || 0) / 60);
    if (min && (!best || min > best.min)) best = { date, min };
  }
  const weak = {};
  for (const [date, d] of Object.entries(data().weak || {})) {
    if (!date.startsWith(key)) continue;
    for (const [k, n] of Object.entries(d)) if (k !== 'g' && KINDS[k]) weak[k] = (weak[k] || 0) + n;
  }
  const topWeak = Object.entries(weak).sort((a, b) => b[1] - a[1])[0];
  return { min: Math.round(sec / 60), days, totalDays, sums, best, weak: topWeak ? { kind: topWeak[0], n: topWeak[1], ...KINDS[topWeak[0]] } : null };
}

/** Совет на следующий месяц — по самому слабому месту */
function advice(s) {
  if (!s.days) return 'В этом месяце занятий не было. Начни с «⚡ 5 минут» — даже это продлевает серию.';
  if (s.days < 10) return 'Главное — регулярность: лучше 10 минут каждый день, чем час раз в неделю. Поставь цель недели в настройках.';
  if (s.weak && s.weak.n >= 3) return `Больше всего ошибок — «${s.weak.title}». ${s.weak.tip}`;
  if (!(s.sums.listened || 0) && !(s.sums.spoken || 0)) return 'Добавь слух и речь: аудирование, «Без рук» на прогулке или Shadowing.';
  if (!(s.sums.read || 0)) return 'Попробуй читать: один короткий текст в неделю сильно растит словарь.';
  return `Отличный ритм — ${LANG.cheer.bravo.toLowerCase()}! Так держать и в следующем месяце.`;
}

function diffHTML(now, before) {
  if (!before) return '';
  const pct = Math.round(((now - before) / before) * 100);
  if (!pct) return '<small class="m-diff">как в прошлом месяце</small>';
  return `<small class="m-diff ${pct > 0 ? 'up' : 'down'}">${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% к прошлому</small>`;
}

function cardHTML(y, m) {
  const s = monthStats(y, m);
  const prev = m ? monthStats(y, m - 1) : monthStats(y - 1, 11);
  const [ty, tm] = today().split('-').map(Number);
  const isCurrent = y === ty && m === tm - 1;
  const first = Object.keys(data().log).sort()[0] || today();
  const canBack = monthKey(y, m) > first.slice(0, 7);
  const items = FIELDS.filter(([f]) => s.sums[f]).map(([f, icon, many, one, few]) =>
    `<li>${icon} <b>${s.sums[f]}</b> ${plural(s.sums[f], one, few, many)}</li>`);
  const bestDay = s.best ? new Date(`${s.best.date}T12:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : '';
  return `
    <div class="row-between month-head">
      <button class="month-nav" id="month-prev" ${canBack ? '' : 'disabled'} aria-label="Предыдущий месяц">‹</button>
      <h2>📅 ${monthName(y, m)} ${y !== ty ? y : ''}</h2>
      <button class="month-nav" id="month-next" ${isCurrent ? 'disabled' : ''} aria-label="Следующий месяц">›</button>
    </div>
    ${isCurrent ? '<p class="muted center">Месяц ещё идёт — итоги на сегодня</p>' : ''}
    <div class="stat-row month-big">
      <div><b>${s.min}</b><small>минут</small>${diffHTML(s.min, prev.min)}</div>
      <div><b>${s.days}</b><small>из ${s.totalDays} дней</small>${diffHTML(s.days, prev.days)}</div>
    </div>
    ${items.length ? `<ul class="month-list">${items.join('')}</ul>` : ''}
    ${s.best ? `<p>🏆 Лучший день: <b>${bestDay}</b> — ${s.best.min} мин</p>` : ''}
    ${s.weak ? `<p>${s.weak.icon} Слабое место: <b>${s.weak.title}</b> (${s.weak.n} ${plural(s.weak.n, 'ошибка', 'ошибки', 'ошибок')})</p>` : ''}
    <p class="month-advice">💡 ${advice(s)}</p>
    ${s.days ? '<button class="btn secondary" id="month-share">📤 Поделиться итогами</button><p class="muted center" id="month-msg" hidden></p>' : ''}`;
}

function shareText(y, m) {
  const s = monthStats(y, m);
  const lines = [
    `📅 Мой ${monthName(y, m)} в Aeterna — ${LANG.flag} ${LANG.name.toLowerCase()}`,
    `⏱ ${s.min} мин · 🔥 ${s.days} ${plural(s.days, 'день', 'дня', 'дней')} занятий`,
    ...FIELDS.filter(([f]) => s.sums[f]).slice(0, 4).map(([f, icon, many, one, few]) => `${icon} ${s.sums[f]} ${plural(s.sums[f], one, few, many)}`),
    DE ? 'Schritt für Schritt! 🇩🇪' : 'Piano piano! 🇮🇹',
  ];
  return lines.join('\n');
}

/** Пустая карточка для экрана «Прогресс»; заполняет wireMonth */
export function monthCardHTML() {
  return '<section class="card month-card" id="month-card"></section>';
}

export function wireMonth(root) {
  const box = root.querySelector('#month-card');
  if (!box) return;
  const [ty, tm, td] = today().split('-').map(Number);
  // В первые три дня месяца показываем итоги прошлого — они уже готовы
  let y = ty;
  let m = tm - 1;
  if (td <= 3 && Object.keys(data().log).some((d) => d < `${ty}-${pad(tm)}`)) {
    m -= 1;
    if (m < 0) { m = 11; y -= 1; }
  }
  const draw = () => {
    box.innerHTML = cardHTML(y, m);
    box.querySelector('#month-prev').onclick = () => {
      m -= 1;
      if (m < 0) { m = 11; y -= 1; }
      draw();
    };
    box.querySelector('#month-next').onclick = () => {
      m += 1;
      if (m > 11) { m = 0; y += 1; }
      draw();
    };
    const share = box.querySelector('#month-share');
    if (share) share.onclick = async () => {
      const text = shareText(y, m);
      const msg = box.querySelector('#month-msg');
      try {
        if (navigator.share) {
          await navigator.share({ text });
          return;
        }
        await navigator.clipboard.writeText(text);
        msg.textContent = '✓ Текст скопирован — вставь его в сообщение';
      } catch (e) {
        if (e?.name === 'AbortError') return; // закрыл окно «Поделиться»
        msg.textContent = 'Не получилось поделиться. Попробуй ещё раз.';
      }
      msg.hidden = false;
    };
  };
  draw();
}
