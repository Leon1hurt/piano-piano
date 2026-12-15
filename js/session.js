// ============ Занятие дня ============
// Приложение само собирает занятие:
//   будни    (35–40 мин): повторение до 40 слов + 1 новый урок + до 6 трудных слов + аудирование 5 фраз + перевод 3 фразы + говорение 3 фразы
//   выходные (1,5–2 ч):   повторение до 80 слов + 3 новых урока + до 10 трудных слов + аудирование 10 фраз + перевод 6 фраз + говорение 5 фраз + 1 текст + 1 диалог + 1 письмо
// Сначала всегда повторение (пока свежая голова), потом новое, в конце — аудирование, перевод и чтение того, что уже знакомо.
// «⚡ 5 минут» (planQuick) — когда времени нет совсем: немного повторения и пара фраз. «Занятие дня» оно не закрывает,
// но серию дней продлевает (как любое занятие).
import { LANG } from './lang.js';
import { loadCourse } from './content.js';
import { lessonsDone } from './storage.js';
import { dueCards, isWeekend, todayLog, logToday, today } from './srs.js';
import { currentStreak, frozenYesterday } from './progress.js';
import { renderReview } from './ui/review.js';
import { renderLesson } from './ui/lesson.js';
import { renderPractice, phraseCount } from './ui/practice.js';
import { renderText, nextText } from './ui/reading.js';
import { renderDialogue, nextDialogue } from './ui/dialogues.js';
import { renderWriting, nextWriting } from './ui/writing.js';
import { esc } from './ui/util.js';
import { hardCards } from './weak.js';
import { isSilent } from './silent.js';
import { minutesOn } from './timer.js';

const PLANS = {
  weekday: { name: 'Будний день', reviews: 40, lessons: 1, weak: 6, listening: 5, translation: 3, speaking: 3, reading: false },
  weekend: { name: 'Выходной', reviews: 80, lessons: 3, weak: 10, listening: 10, translation: 6, speaking: 5, reading: true },
};

/** Составляет план на сегодня */
export async function planToday() {
  const course = await loadCourse();
  const kind = isWeekend() ? 'weekend' : 'weekday';
  const p = PLANS[kind];
  const reviews = dueCards(p.reviews);
  const lessons = nextLessons(course, p.lessons);
  // Слабое место: слова, в которых чаще всего ошибался (кроме тех, что уже есть в повторении)
  const weak = hardCards(p.weak).filter((c) => !reviews.includes(c));
  // Аудирование и перевод — только когда уже есть пройденные фразы (минимум 3)
  const available = await phraseCount();
  const listening = available >= 3 ? Math.min(p.listening, available) : 0;
  const translation = available >= 3 ? Math.min(p.translation, available) : 0;
  const speaking = available >= 3 ? Math.min(p.speaking, available) : 0;
  // Текст, диалог и письмо — только по выходным, если есть непройденные
  const text = p.reading ? await nextText() : null;
  const dialogue = p.reading ? await nextDialogue() : null;
  const writing = p.reading ? await nextWriting() : null;
  const minutes = Math.round(reviews.length * 0.25 + weak.length * 0.3 + lessons.length * 6 + listening * 0.7 + translation * 1 + speaking * 0.7 + (text ? 8 : 0) + (dialogue ? 8 : 0) + (writing ? 15 : 0));
  const plan = { kind, name: p.name, reviews, lessons, weak, listening, translation, speaking, text, dialogue, writing, minutes, done: todayLog().session };
  // 🔇 Без звука: аудирование и говорение не планируем — вместо них больше перевода
  return isSilent() ? withoutSound(plan) : plan;
}

function withoutSound(plan) {
  const translation = plan.translation + plan.listening + plan.speaking;
  return { ...plan, listening: 0, speaking: 0, translation, silent: true };
}

/**
 * План «5 минут»: до 12 слов на повторение (если повторять нечего — трудные слова),
 * 2 фразы на слух и 1 перевод. Если нет ни того, ни другого — один новый урок.
 */
export async function planQuick() {
  const course = await loadCourse();
  let reviews = dueCards(12);
  if (!reviews.length) reviews = hardCards(8);
  const available = await phraseCount();
  let listening = available >= 3 ? 2 : 0;
  let translation = available >= 3 ? 1 : 0;
  const lessons = reviews.length ? [] : nextLessons(course, 1);
  if (isSilent()) { translation += listening; listening = 0; } // 🔇 без звука — только перевод
  const minutes = Math.max(3, Math.round(reviews.length * 0.25 + lessons.length * 6 + listening * 0.7 + translation));
  return { quick: true, kind: 'quick', name: '5 минут', reviews, lessons, weak: [], listening, translation, speaking: 0, text: null, dialogue: null, writing: null, minutes };
}

/** Следующие n уроков по порядку курса (могут перейти в следующую тему) */
export function nextLessons(course, n) {
  const out = [];
  for (const t of course.topics) {
    for (let i = lessonsDone(t.id); i < t.lessons.length && out.length < n; i++) {
      out.push({ topic: t, index: i });
    }
    if (out.length >= n) break;
  }
  return out;
}

/**
 * Проводит занятие по плану: шаг за шагом.
 * exit — вернуться на главный экран.
 */
const STEP_NAMES = {
  review: '🔁 Повторение', lesson: '✨ Новый урок', weak: '🎯 Слабое место', listening: '🎧 На слух',
  translation: '✍️ Перевод', speaking: '🗣️ Говорение', reading: '📖 Чтение', dialogue: '💬 Диалог', writing: '📝 Письмо',
};

export function runSession(el, plan, { exit: leave, onStep }) {
  const steps = [];
  if (plan.reviews.length) steps.push({ kind: 'review' });
  plan.lessons.forEach((l) => steps.push({ kind: 'lesson', ...l }));
  if (plan.weak?.length) steps.push({ kind: 'weak' });
  if (plan.listening) steps.push({ kind: 'listening' });
  if (plan.translation) steps.push({ kind: 'translation' });
  if (plan.speaking) steps.push({ kind: 'speaking' });
  if (plan.text) steps.push({ kind: 'reading' });
  if (plan.dialogue) steps.push({ kind: 'dialogue' });
  if (plan.writing) steps.push({ kind: 'writing' });

  // Полоска шагов над занятием: где я и сколько осталось
  const track = document.createElement('div');
  track.className = 'session-track';
  if (steps.length > 1) el.before(track);
  const exit = () => {
    track.remove();
    leave();
  };
  function showTrack(i) {
    track.innerHTML = `
      <div class="st-dots">${steps.map((s, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('')}</div>
      <span>Шаг ${i + 1} из ${steps.length} · ${STEP_NAMES[steps[i].kind]}</span>`;
  }

  function run(i) {
    onStep?.();
    window.scrollTo(0, 0);
    if (i >= steps.length) {
      track.remove();
      return summary();
    }
    showTrack(i);
    const s = steps[i];
    const next = () => run(i + 1);
    if (s.kind === 'review') renderReview(el, plan.reviews, { close: exit, finished: next });
    else if (s.kind === 'weak') renderReview(el, plan.weak, { close: exit, finished: next });
    else if (s.kind === 'listening' || s.kind === 'translation' || s.kind === 'speaking') {
      renderPractice(el, { mode: s.kind, count: plan[s.kind], close: exit, finished: next });
    }
    else if (s.kind === 'reading') renderText(el, plan.text, { close: exit, finished: next });
    else if (s.kind === 'dialogue') renderDialogue(el, plan.dialogue, { close: exit, finished: next });
    else if (s.kind === 'writing') renderWriting(el, plan.writing, { close: exit, finished: next });
    else renderLesson(el, s.topic.id, s.index, { close: exit, finished: next });
  }

  function summary() {
    if (plan.quick) return quickSummary();
    logToday('session', true);
    const log = todayLog();
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🏆</div>
        <h2>Занятие на сегодня выполнено!</h2>
        ${streakHTML()}
        ${minutesOn() ? `<p class="day-minutes">⏱ Сегодня: <b>${minutesOn()}</b> мин</p>` : ''}
        <p>Повторено слов: <b>${log.reviewed}</b><br>Новых слов: <b>${log.learned}</b>${log.listened ? `<br>Фраз на слух: <b>${log.listened}</b>` : ''}${log.translated ? `<br>Фраз переведено: <b>${log.translated}</b>` : ''}${log.spoken ? `<br>Фраз сказано вслух: <b>${log.spoken}</b>` : ''}${log.read ? `<br>Текстов прочитано: <b>${log.read}</b>` : ''}${log.dialogs ? `<br>Диалогов: <b>${log.dialogs}</b>` : ''}${log.written ? `<br>Текстов написано: <b>${log.written}</b>` : ''}${log.articles ? `<br>Артиклей угадано: <b>${log.articles}</b>` : ''}${log.cases ? `<br>Падежей: <b>${log.cases}</b>` : ''}${log.plurals ? `<br>Слов во мн. ч.: <b>${log.plurals}</b>` : ''}${log.wordorder ? `<br>Фраз собрано: <b>${log.wordorder}</b>` : ''}${log.verbs ? `<br>Глаголов: <b>${log.verbs}</b>` : ''}</p>
        <p class="muted" style="margin-top:10px">${
          plan.kind === 'weekend' ? `Отличный выходной — ${LANG.cheer.weekend}! ☀️` : `${LANG.cheer.bye} — до завтра! 👋`
        }</p>
        <div class="joke" id="joke" hidden>
          <p class="joke-head">😂 Анекдот дня</p>
          <p class="joke-text" id="joke-text"></p>
          <button class="link-btn" id="more-joke">Ещё один, такой же тупой</button>
        </div>
        <button class="btn" id="home">На главную</button>
      </section>
      <div class="confetti" aria-hidden="true">${'<i></i>'.repeat(24)}</div>`;
    el.querySelector('#home').onclick = leave;
    showJoke(el);
  }

  function quickSummary() {
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">⚡</div>
        <h2>5 минут — готово!</h2>
        ${streakHTML()}
        <p>Маленький шаг — тоже шаг. Серия продолжается.</p>
        <p class="muted" style="margin-top:10px">Будет время — загляни в «Занятие дня».</p>
        <button class="btn" id="home">На главную</button>
      </section>`;
    el.querySelector('#home').onclick = leave;
  }

  run(0);
}

/** Серия в итоге дня: число дней, и «спасена», если вчера был пропуск (заморозка) */
function streakHTML() {
  const n = currentStreak();
  const saved = frozenYesterday() ? '<br><small>❄️ → 🔥 Вчера был пропуск — серия была заморожена, а теперь спасена!</small>' : '';
  return `<div class="day-streak">🔥 <b>${n}</b> ${plural(n, 'день', 'дня', 'дней')} подряд${saved}</div>`;
}

// ---------- Анекдот дня ----------
// data/jokes.json — общий для обоих языков. Каждый день — следующий по кругу, «Ещё» — случайный.
let jokes = null;

async function showJoke(el) {
  try {
    jokes ??= (await (await fetch('data/jokes.json')).json()).jokes;
  } catch {
    return; // нет сети и нет в кэше — просто без анекдота
  }
  if (!jokes?.length) return;
  const day = Math.floor(new Date(`${today()}T12:00`).getTime() / 86400000);
  let i = day % jokes.length;
  const box = el.querySelector('#joke');
  if (!box) return;
  const text = el.querySelector('#joke-text');
  text.textContent = jokes[i];
  box.hidden = false;
  el.querySelector('#more-joke').onclick = () => {
    i = (i + 1 + Math.floor(Math.random() * (jokes.length - 1))) % jokes.length; // любой, кроме текущего
    text.textContent = jokes[i];
  };
}

/** Карточка «Занятие дня» для главного экрана */
export function sessionCardHTML(plan) {
  if (plan.done) {
    return `
      <section class="card session done">
        <div class="session-head"><span class="pill">✅ Сегодня</span></div>
        <h2>Занятие выполнено — ${LANG.cheer.bravo.toLowerCase()}!</h2>
        <p>Можно отдохнуть, а можно ещё немного:</p>
        ${plan.lessons.length ? `<button class="btn" id="extra-lesson">Ещё один урок</button>` : ''}
        ${plan.reviews.length ? `<button class="btn secondary" id="extra-review">Повторить ${plan.reviews.length} слов</button>` : ''}
        <button class="link-btn" id="quick-session">⚡ Ещё 5 минут</button>
      </section>`;
  }
  const parts = [];
  if (plan.reviews.length) parts.push(`🔁 Повторить: <b>${plan.reviews.length}</b> ${plural(plan.reviews.length, 'слово', 'слова', 'слов')}`);
  if (plan.lessons.length) {
    const first = plan.lessons[0].topic;
    parts.push(`✨ Новое: <b>${plan.lessons.length}</b> ${plural(plan.lessons.length, 'урок', 'урока', 'уроков')} · ${first.emoji} ${esc(first.title)}`);
  }
  if (plan.weak?.length) parts.push(`🎯 Слабое место: <b>${plan.weak.length}</b> ${plural(plan.weak.length, 'трудное слово', 'трудных слова', 'трудных слов')}`);
  if (plan.listening) parts.push(`🎧 Аудирование: <b>${plan.listening}</b> ${plural(plan.listening, 'фраза', 'фразы', 'фраз')}`);
  if (plan.translation) parts.push(`✍️ Перевод: <b>${plan.translation}</b> ${plural(plan.translation, 'фраза', 'фразы', 'фраз')}`);
  if (plan.speaking) parts.push(`🗣️ Говорение: <b>${plan.speaking}</b> ${plural(plan.speaking, 'фраза', 'фразы', 'фраз')}`);
  if (plan.text) parts.push(`📖 Чтение: ${plan.text.emoji} ${esc(plan.text.title)}`);
  if (plan.dialogue) parts.push(`💬 Диалог: ${plan.dialogue.emoji} ${esc(plan.dialogue.title)}`);
  if (plan.writing) parts.push(`📝 Письмо: ${plan.writing.emoji} ${esc(plan.writing.title)}`);
  if (!parts.length) parts.push('Все уроки пройдены и всё повторено. Новые уроки скоро появятся!');
  return `
    <section class="card session">
      <div class="session-head">
        <span class="pill">${plan.kind === 'weekend' ? '☀️' : '📅'} ${plan.name}</span>
        ${plan.minutes ? `<span class="muted">~${plan.minutes} мин</span>` : ''}
      </div>
      <h2>Занятие дня</h2>
      ${plan.silent ? '<p class="muted">🔇 Без звука: аудирование и говорение сегодня заменены переводом.</p>' : ''}
      <ol class="session-parts">${parts.map((p) => `<li>${p}</li>`).join('')}</ol>
      ${plan.reviews.length || plan.lessons.length || plan.weak?.length || plan.listening || plan.translation || plan.speaking || plan.text || plan.dialogue || plan.writing ? `<button class="btn" id="start-session">Начать занятие</button>
        <button class="link-btn" id="quick-session">⚡ Нет времени? Только 5 минут</button>` : ''}
      <button class="link-btn small-link" id="silent-toggle">${plan.silent ? '🔈 Вернуть звук' : '🔇 Я без наушников'}</button>
    </section>`;
}

export function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
