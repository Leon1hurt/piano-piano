// ============ Вкладка «Прогресс» ============
import { loadCourse, topicStatus, findTopic } from '../content.js';
import { data, getSetting } from '../storage.js';
import { stats, today, addDays } from '../srs.js';
import {
  currentStreak, bestStreak, studiedToday, streakAtRisk, thisWeek,
  wordsKnown, milestones, scheduleStatus, currentPhase, learnedSeries, LEVELS, GOAL_WORDS, PLANS, planId, otherLang,
} from '../progress.js';
import { plural } from '../session.js';
import { examsSummaryHTML } from './exam.js';
import { weakSummary, hardCards } from '../weak.js';
import { lastDays, totalMinutes, minutesOn, weekProgress, weekRingSVG } from '../timer.js';
import { achievements } from '../achievements.js';
import { phraseCount } from './practice.js';
import { esc } from './util.js';
import { monthCardHTML, wireMonth } from './month.js';

const DAY_NAMES = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

export async function renderProgress(el, nav = {}) {
  const course = await loadCourse();
  const streak = currentStreak();
  const words = wordsKnown();
  const st = stats();
  const lessons = Object.values(data().lessonsDone).reduce((a, b) => a + b, 0);
  const daysStudied = Object.keys(data().log).length;
  const current = course.topics.find((t) => topicStatus(t) !== 'done');
  const level = current ? current.level : 'A1';
  const started = Boolean(data().startDate);

  el.innerHTML = `
    <section class="card hero streak-card">
      <div class="big">${streak ? '🔥' : '🌱'}</div>
      <h2>${streak ? `${streak} ${plural(streak, 'день', 'дня', 'дней')} подряд` : 'Начни серию сегодня'}</h2>
      <p>${studiedToday() ? 'Сегодня уже занимался — так держать!' : streakAtRisk() ? '❄️ Вчера пропустил — серия заморожена. Позанимайся сегодня, иначе сгорит!' : streak ? 'Позанимайся сегодня, чтобы не прервать серию.' : 'Один урок в день — и огонёк загорится.'}</p>
      <div class="week">
        ${thisWeek().map((d, i) => `
          <div class="week-day ${d.active ? 'active' : ''} ${d.frozen ? 'frozen' : ''} ${d.isToday ? 'today' : ''} ${d.future ? 'future' : ''}">
            <span>${d.active ? '🔥' : d.frozen ? '❄️' : ''}</span><small>${DAY_NAMES[i]}</small>
          </div>`).join('')}
      </div>
      <p class="muted">Лучшая серия: ${bestStreak()} ${plural(bestStreak(), 'день', 'дня', 'дней')}<br>❄️ Один пропущенный день серию не обрывает — он замерзает. Два подряд — серия сгорает.${otherLang().days ? `<br>🇮🇹🇩🇪 Серия общая: засчитывается день, когда занимался любым из двух языков.` : ''}</p>
    </section>

    <section class="card">
      <div class="row-between"><h2>Путь к C1</h2><span class="pill">Сейчас: ${level}</span></div>
      <p>Знаю слов: <b>${words}</b> из ~${GOAL_WORDS}</p>
      ${levelBar(words)}
    </section>

    ${started ? scheduleCard() : `
      <section class="card">
        <h2>График</h2>
        <p>Пройди первый урок — и с этого дня начнётся твой план к C1
           (за ${PLANS[planId()].name}).</p>
      </section>`}

    <section class="card">
      <h2>В цифрах</h2>
      <div class="stat-grid">
        <div><b>${words}</b><small>слов в повторении</small></div>
        <div><b>${st.solid}</b><small>знаю твёрдо</small></div>
        <div><b>${lessons}</b><small>${plural(lessons, 'урок пройден', 'урока пройдено', 'уроков пройдено')}</small></div>
        <div><b>${daysStudied}</b><small>${plural(daysStudied, 'день', 'дня', 'дней')} занятий</small></div>
      </div>
    </section>

    ${minutesCardHTML()}

    ${monthCardHTML()}

    ${yearCardHTML()}

    ${achievementsCardHTML()}

    ${await weakCardHTML()}

    ${await examsSummaryHTML()}`;
  wireWeak(el, nav);
  wireMonth(el);
  const heat = el.querySelector('#heat');
  if (heat) {
    heat.scrollLeft = heat.scrollWidth;
    heat.onclick = (e) => {
      const day = e.target.dataset?.day;
      if (day) el.querySelector('#heat-day').textContent = `📅 ${day}`;
    };
  }
}

// Полоса A1 → A2 → B1 → B2 → C1 по числу слов
function levelBar(words) {
  const pct = Math.min(100, (words / GOAL_WORDS) * 100);
  return `
    <div class="level-track">
      <div class="level-fill" style="width:${pct}%"></div>
      ${LEVELS.map((l) => `
        <div class="level-mark ${words >= l.words ? 'reached' : ''}" style="left:${(l.words / GOAL_WORDS) * 100}%">
          <span>${l.id}</span><small>${l.words}</small>
        </div>`).join('')}
    </div>`;
}

function scheduleCard() {
  const s = scheduleStatus();
  const ph = currentPhase();
  const badge = {
    ahead: ['ahead', '🚀 Опережаешь график'],
    on: ['on', '✅ Идёшь по графику'],
    behind: ['behind', '🐢 Немного отстаёшь'],
  }[s.status];
  const text = {
    ahead: `На ${s.diff} ${plural(s.diff, 'слово', 'слова', 'слов')} впереди плана — это примерно ${s.days} ${plural(s.days, 'день', 'дня', 'дней')} запаса.`,
    on: `По плану к сегодня — около ${s.expected} слов, у тебя ${s.actual}. Отлично!`,
    behind: `До плана не хватает ${-s.diff} ${plural(-s.diff, 'слова', 'слов', 'слов')} (≈ ${s.days} ${plural(s.days, 'день', 'дня', 'дней')}). Пара лишних уроков в выходные — и догонишь. Piano piano!`,
  }[s.status];

  return `
    <section class="card">
      <div class="row-between"><h2>График</h2><span class="schedule-badge ${badge[0]}">${badge[1]}</span></div>
      <p>${text}</p>
      <h3 class="chart-title">Этап ${ph.id}: ${ph.fromWords} → ${ph.words} слов до ${fmtDate(ph.date)}</h3>
      ${phaseChart(ph)}
      <div class="chart-legend"><span class="lg-plan">план</span><span class="lg-fact">я</span></div>
      <ul class="milestones">
        ${milestones().map((m) => `
          <li class="${wordsKnown() >= m.words ? 'done' : ''}">
            <b>${m.id}</b>
            <span>~${m.words} слов · ${m.adds}</span>
            <small>${fmtDate(m.date)}</small>
          </li>`).join('')}
      </ul>
      <p class="muted">План: ${PLANS[planId()].name} · изменить можно в ⚙️ Настройках</p>
    </section>`;
}

// SVG-график текущего этапа: пунктир — план, сплошная линия — факт
function phaseChart(ph) {
  const W = 320, H = 150, pad = { l: 34, r: 10, t: 10, b: 22 };
  const start = new Date(`${ph.from}T12:00`).getTime();
  const end = new Date(`${ph.date}T12:00`).getTime();
  const series = learnedSeries();
  const factMax = series.length ? series[series.length - 1].words : 0;
  const yMax = Math.max(ph.words, factMax) * 1.05;
  const x = (date) => pad.l + ((new Date(`${date}T12:00`).getTime() - start) / (end - start)) * (W - pad.l - pad.r);
  const y = (w) => H - pad.b - (w / yMax) * (H - pad.t - pad.b);

  // Факт: от начала этапа до сегодня, ступеньками по дням
  const startWords = [...series].reverse().find((p) => p.date < ph.from)?.words ?? 0;
  const pts = [[ph.from, startWords], ...series.filter((p) => p.date >= ph.from && p.date <= today()).map((p) => [p.date, p.words])];
  pts.push([today(), pts[pts.length - 1][1]]);
  const fact = pts.map(([d, w]) => `${x(d).toFixed(1)},${y(w).toFixed(1)}`).join(' ');
  const tx = x(today());

  return `
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="График: план и факт по словам">
      ${[0, 0.5, 1].map((k) => `
        <line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(ph.words * k)}" y2="${y(ph.words * k)}"/>
        <text class="axis" x="${pad.l - 6}" y="${y(ph.words * k) + 4}" text-anchor="end">${Math.round(ph.words * k)}</text>`).join('')}
      <line class="plan" x1="${x(ph.from)}" y1="${y(ph.fromWords)}" x2="${x(ph.date)}" y2="${y(ph.words)}"/>
      <polyline class="fact" points="${fact}"/>
      <circle class="fact-dot" cx="${tx}" cy="${y(pts[pts.length - 1][1])}" r="4"/>
      <line class="today" x1="${tx}" x2="${tx}" y1="${pad.t}" y2="${H - pad.b}"/>
      <text class="axis" x="${pad.l}" y="${H - 6}">${fmtDate(ph.from, true)}</text>
      <text class="axis" x="${W - pad.r}" y="${H - 6}" text-anchor="end">${fmtDate(ph.date, true)}</text>
    </svg>`;
}

function fmtDate(d, short = false) {
  return new Date(`${d}T12:00`).toLocaleDateString('ru-RU', short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' });
}

// ---------- Мои слабые места (weak.js) ----------
// Что тренировать по каждому виду ошибок: kind для nav.train (практика, артикли) или null — только совет
const TRAIN = { article: 'article', cases: 'cases', plural: 'plural', order: 'order', verbs: 'verbs', listening: 'listening', translation: 'translation' };

async function weakCardHTML() {
  const w = weakSummary(30);
  const hard = hardCards(15);
  const phrases = await phraseCount();
  if (!w.total && !hard.length) {
    return `
    <section class="card">
      <h2>🎯 Мои слабые места</h2>
      <p class="muted">Пока ошибок почти нет. Здесь появится, на чём ты чаще всего спотыкаешься, — и тренировка как раз на это.</p>
    </section>`;
  }
  const max = Math.max(1, ...w.kinds.map((k) => k.n));
  const canTrain = (kind) => TRAIN[kind] && (['article', 'cases', 'plural', 'order', 'verbs'].includes(kind) || phrases >= 3);
  return `
    <section class="card weak">
      <h2>🎯 Мои слабые места</h2>
      <p class="muted">Ошибки за последние 30 дней — сверху то, где их больше всего.</p>
      ${hard.length ? `
        <div class="weak-hard">
          <div><b>🧠 Трудные слова: ${hard.length}</b><small>${hard.slice(0, 4).map((c) => esc(c.it)).join(', ')}${hard.length > 4 ? '…' : ''}</small></div>
          <button class="btn small" data-train="hard">Тренировать</button>
        </div>` : ''}
      <ul class="weak-list">
        ${w.kinds.map((k) => `
          <li>
            <div class="weak-row">
              <span class="weak-name">${k.icon} ${esc(k.title)}</span>
              <span class="weak-n">${k.n}</span>
            </div>
            <div class="weak-bar"><div style="width:${(k.n / max) * 100}%"></div></div>
            <p class="weak-tip">${esc(k.tip)}</p>
            ${k.kind === 'grammar' && w.grammar.length ? `
              <div class="weak-topics">${w.grammar.slice(0, 3).map((g) => {
                const t = findTopic(g.topicId);
                return t ? `<button class="link-btn" data-grammar="${esc(t.id)}">${t.emoji} ${esc(t.grammar?.title || t.title)} · ${g.n}</button>` : '';
              }).join('')}</div>` : ''}
            ${canTrain(k.kind) ? `<button class="btn small" data-train="${TRAIN[k.kind]}">Тренировать</button>` : ''}
          </li>`).join('')}
      </ul>
    </section>`;
}

function wireWeak(el, nav) {
  el.querySelectorAll('[data-train]').forEach((b) => {
    b.onclick = () => nav.train?.(b.dataset.train, b.dataset.train === 'hard' ? hardCards(15) : null);
  });
  el.querySelectorAll('[data-grammar]').forEach((b) => {
    b.onclick = () => nav.grammar?.(b.dataset.grammar);
  });
  // Значок достижения: по нажатию — за что он (на iPhone нет наведения)
  const desc = el.querySelector('#badge-desc');
  el.querySelectorAll('.badge').forEach((b) => {
    b.onclick = () => {
      el.querySelectorAll('.badge.picked').forEach((x) => x.classList.remove('picked'));
      b.classList.add('picked');
      desc.textContent = `${b.querySelector('.badge-icon').textContent} ${b.dataset.desc}`;
    };
  });
}

// ---------- Минуты занятий (timer.js) ----------
function minutesCardHTML() {
  const days = lastDays(7);
  const week = days.reduce((s, d) => s + d.min, 0);
  const max = Math.max(15, ...days.map((d) => d.min));
  const total = totalMinutes();
  const hours = Math.floor(total / 60);
  const name = (date) => new Date(`${date}T12:00`).toLocaleDateString('ru-RU', { weekday: 'short' });
  return `
    <section class="card">
      <div class="row-between"><h2>⏱ Время занятий</h2><span class="pill">сегодня ${minutesOn()} мин</span></div>
      <div class="week-goal">
        ${weekRingSVG(weekProgress())}
        <div>
          <b>Цель недели: ${weekProgress().goal} мин</b>
          <p class="muted">${weekProgress().pct >= 1 ? '🎯 Выполнена! Отличная неделя.' : `Осталось ${weekProgress().goal - weekProgress().min} мин до воскресенья. Цель меняется в настройках.`}</p>
        </div>
      </div>
      <div class="forecast minutes-chart">
        ${days.map((d, i) => `
          <div class="fc-col">
            <span class="fc-n">${d.min || ''}</span>
            <div class="fc-bar ${i === days.length - 1 ? 'today' : ''}" style="height:${(d.min / max) * 80}px"></div>
            <small>${i === days.length - 1 ? 'сег' : name(d.date)}</small>
          </div>`).join('')}
      </div>
      <p class="muted">За 7 дней: <b>${week}</b> мин · в среднем ${Math.round(week / 7)} мин в день${total ? ` · всего ${hours ? `${hours} ч ` : ''}${total % 60} мин` : ''}</p>
      <p class="muted">Считается время в уроках и тренировках. Минута без нажатий — пауза.</p>
    </section>`;
}

// ---------- Достижения (achievements.js) ----------
function achievementsCardHTML() {
  // Сначала полученные, потом — самые близкие к цели
  const all = achievements().sort((a, b) => b.done - a.done || b.have / b.goal - a.have / a.goal);
  const got = all.filter((b) => b.done).length;
  return `
    <section class="card">
      <div class="row-between"><h2>🏅 Достижения</h2><span class="pill">${got} из ${all.length}</span></div>
      <div class="badges">
        ${all.map((b) => `
          <div class="badge ${b.done ? 'done' : ''}" data-desc="${esc(b.desc)}${b.done ? ' — получено ✓' : ''}">
            <span class="badge-icon">${b.icon}</span>
            <b>${esc(b.name)}</b>
            <small>${b.done ? '✓' : `${b.have} / ${b.goal}`}</small>
            ${b.done ? '' : `<i style="width:${(b.have / b.goal) * 100}%"></i>`}
          </div>`).join('')}
      </div>
      <p class="muted" id="badge-desc">Нажми на значок, чтобы узнать, за что он.</p>
    </section>`;
}

// ---------- Год занятий: квадратик на каждый день, как на GitHub ----------
// Яркость — по минутам (timer.js), а для дней до таймера — по числу ответов.
function dayScore(d) {
  if (!d) return 0;
  if (d.sec) return d.sec / 60;
  const answers = Object.entries(d).reduce((s, [k, v]) => s + (typeof v === 'number' && k !== 'sec' ? v : 0), 0);
  return answers / 3; // примерно 3 ответа в минуту
}
const heatLevel = (min) => (min <= 0 ? 0 : min < 5 ? 1 : min < 15 ? 2 : min < 30 ? 3 : 4);

function yearCardHTML() {
  const log = data().log;
  const end = today();
  const t = new Date(`${end}T12:00`);
  // 53 недели, колонка — неделя с понедельника; последняя колонка — текущая неделя
  const lastMonday = addDays(end, -((t.getDay() + 6) % 7));
  const firstMonday = addDays(lastMonday, -52 * 7);
  const weeks = [];
  let active = 0;
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(firstMonday, w * 7 + i);
      const score = date > end ? -1 : dayScore(log[date]);
      if (score > 0) active++;
      days.push({ date, score });
    }
    weeks.push(days);
  }
  const month = (date) => new Date(`${date}T12:00`).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');
  const label = (d) => `${new Date(`${d.date}T12:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}: ${d.score > 0 ? `~${Math.max(1, Math.round(d.score))} мин` : 'не занимался'}`;
  return `
    <section class="card">
      <div class="row-between"><h2>📅 Год занятий</h2><span class="pill">${active} ${plural(active, 'день', 'дня', 'дней')}</span></div>
      <div class="heat-scroll" id="heat">
        <div class="heat-months">${weeks.map((w, i) => `<span>${i === 0 || w[0].date.slice(5, 7) !== weeks[i - 1][0].date.slice(5, 7) ? month(w[0].date) : ''}</span>`).join('')}</div>
        <div class="heat">
          ${weeks.map((w) => `<div class="heat-week">${w.map((d) => (d.score < 0 ? '<i class="future"></i>' : `<i class="h${heatLevel(d.score)}${d.date === end ? ' today' : ''}" data-day="${label(d)}"></i>`)).join('')}</div>`).join('')}
        </div>
      </div>
      <p class="muted heat-day" id="heat-day">Нажми на квадратик — покажу день.</p>
      <div class="heat-legend"><small>меньше</small><i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i><small>больше</small></div>
    </section>`;
}
