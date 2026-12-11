// ============ Письмо ============
// Задания (data/writing.json): пишешь короткий текст по плану.
// Приложение само считает слова и отмечает, что из нужного уже есть в тексте
// (например, «passato prossimo с essere»). Проверить ошибки по-настоящему помогает ИИ:
// кнопка «Скопировать для проверки ИИ» кладёт в буфер готовый запрос — его вставляешь в чат с Claude.
// Исправленный вариант можно вставить обратно и сохранить рядом со своим.
// Черновик сохраняется сам и синхронизируется между устройствами (поле writing в прогрессе).
import { loadCourse } from '../content.js';
import { data, save, lessonsDone, completeLesson } from '../storage.js';
import { logToday } from '../srs.js';
import { stripAccents } from '../check.js';
import { ACCENTS_HTML, wireAccents } from '../exercises.js';
import { playFinish } from '../sound.js';
import { sayButtons } from '../speech.js';
import { esc } from './util.js';

let cache = null;

async function loadWriting() {
  if (!cache) {
    const res = await fetch('data/writing.json');
    if (!res.ok) throw new Error('Не удалось загрузить задания на письмо');
    cache = (await res.json()).tasks;
  }
  return cache;
}

/** Сохранённый текст задания: { text, fixed, t, done } */
const saved = (task) => (data().writing ||= {})[task.id] || {};
export const isDone = (task) => lessonsDone(task.id) > 0;

/** Список заданий с пометками */
export async function writingList() {
  const [tasks, course] = await Promise.all([loadWriting(), loadCourse()]);
  return tasks.map((task) => {
    const topic = course.topics.find((t) => t.id === task.after);
    const open = !topic || lessonsDone(topic.id) >= topic.lessons.length;
    return { task, topic, open, done: isDone(task), draft: Boolean(saved(task).text) };
  });
}

/** Следующее задание для занятия дня: открытое и не сданное */
export async function nextWriting() {
  return (await writingList()).find((x) => x.open && !x.done)?.task || null;
}

/** Сколько слов в тексте */
export function countWords(text) {
  return (String(text).match(/[A-Za-zÀ-ÿ]+(?:'[A-Za-zÀ-ÿ]+)?/g) || []).length;
}

/** Есть ли в тексте хоть одно из слов/выражений (без учёта регистра и ударений) */
export function hasAny(text, list) {
  const t = ` ${stripAccents(String(text).toLowerCase().replace(/’/g, "'")).replace(/\s+/g, ' ')} `;
  return list.some((w) => {
    if (!/[a-z]/.test(w)) return t.includes(w); // знак, например «?»
    const re = new RegExp(`(^|[^a-z'])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`);
    return re.test(t);
  });
}

/** Запрос для ИИ: задание, уровень, текст и что именно сделать */
export function aiPrompt(task, text) {
  return [
    `Я изучаю итальянский, мой уровень — ${task.level}. Проверь, пожалуйста, мой текст.`,
    '',
    `Задание: ${task.task}`,
    `План: ${task.plan.join('; ')}.`,
    '',
    'Мой текст:',
    text.trim(),
    '',
    'Что нужно:',
    '1. Найди все ошибки (грамматика, орфография, выбор слов) и объясни каждую по-русски простыми словами.',
    `2. Перепиши мой текст без ошибок — сохрани мои мысли и уровень ${task.level}, не усложняй.`,
    '3. Предложи 2–3 полезных слова или выражения по этой теме.',
    '4. Оцени текст от 1 до 5 и скажи, что получилось хорошо.',
  ].join('\n');
}

/** Скопировать текст: сначала современным способом, потом старым (через скрытое поле) */
async function copyText(text, box) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    box.value = text;
    box.hidden = false;
    box.select();
    box.setSelectionRange(0, text.length); // для iPhone
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    return ok;
  }
}

/** Экран со списком заданий */
export async function renderWritingList(el, { back, openTask }) {
  const list = await writingList();
  const levels = [...new Set(list.map((x) => x.task.level))];
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">📝</div>
      <h2>Письмо</h2>
      <p>Пиши короткие тексты по плану. Ошибки поможет найти ИИ: одна кнопка — и запрос для проверки уже скопирован.</p>
      <p class="muted">Сдано: ${list.filter((x) => x.done).length} из ${list.length}</p>
    </section>
    ${levels.map((lv) => `
      <section class="card">
        <h2>${esc(lv)}</h2>
        <ul class="phon-list">
          ${list.map((x, i) => x.task.level !== lv ? '' : `
            <li><button data-i="${i}" class="${x.done ? 'done' : ''} ${x.open ? '' : 'locked'}">
              <span>${x.open ? x.task.emoji : '🔒'}</span>
              <b>${esc(x.task.title)}</b>
              <small>${x.done ? '✓ сдано' : x.draft ? '✏️ есть черновик' : x.open ? `${x.task.words[0]}–${x.task.words[1]} слов` : `лучше после темы «${esc(x.topic.title)}»`}</small>
            </button></li>`).join('')}
        </ul>
      </section>`).join('')}`;
  el.querySelector('#back').onclick = back;
  el.querySelectorAll('.phon-list button').forEach((b) => (b.onclick = () => openTask(list[+b.dataset.i].task)));
}

/**
 * Экран задания.
 * close    — выйти (черновик сохранён)
 * finished — текст сдан, нажали «Продолжить»
 */
export function renderWriting(el, task, { close, finished = close }) {
  const s = saved(task);
  const [min, max] = task.words;
  el.innerHTML = `
    <div class="lesson-top">
      <button class="icon-btn" id="close" aria-label="Закрыть">✕</button>
      <p class="read-level">📝 Письмо · ${esc(task.level)}</p>
    </div>
    <section class="card writing">
      <div class="read-head">
        <span class="read-emoji">${task.emoji}</span>
        <div><h2>${esc(task.title)}</h2>${isDone(task) ? '<p class="muted">✓ сдано — можно дописать</p>' : ''}</div>
      </div>
      <p class="w-task">${esc(task.task)}</p>
      <ol class="w-plan">${task.plan.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      <details class="w-phrases">
        <summary>Полезные фразы</summary>
        <ul>${task.phrases.map((p) => `<li><b>${esc(p.it)}</b> ${sayButtons(p.it.replace(/…/g, ''), { small: true })}<br><small>${esc(p.ru)}</small></li>`).join('')}</ul>
      </details>
    </section>

    <section class="card">
      <textarea id="essay" class="essay" rows="9" placeholder="Scrivi qui… — пиши здесь"
        autocapitalize="sentences" autocorrect="off" spellcheck="false" lang="it">${esc(s.text || '')}</textarea>
      ${ACCENTS_HTML}
      <p class="w-count" id="count"></p>
      <ul class="w-check" id="check"></ul>
    </section>

    <section class="card">
      <h2>🤖 Проверка ИИ</h2>
      <p class="muted">Скопируй запрос и вставь его в чат с Claude (приложение или claude.ai). Он найдёт ошибки и объяснит их по-русски.</p>
      <button class="btn secondary" id="copy">📋 Скопировать для проверки ИИ</button>
      ${navigator.share ? '<button class="link-btn" id="share">или «Поделиться…» — сразу в приложение Claude</button>' : ''}
      <p class="w-copied" id="copied" hidden></p>
      <textarea id="prompt" class="essay small" rows="6" readonly hidden></textarea>
      <details class="w-fixed" ${s.fixed ? 'open' : ''}>
        <summary>Вставить исправленный вариант</summary>
        <textarea id="fixed" class="essay small" rows="6" placeholder="Сюда — исправленный текст от ИИ, чтобы он сохранился рядом с твоим" lang="it">${esc(s.fixed || '')}</textarea>
      </details>
    </section>

    <button class="btn" id="done">Готово — сдать текст</button>
    <p class="muted center" id="done-hint"></p>`;

  const essay = el.querySelector('#essay');
  const fixed = el.querySelector('#fixed');
  wireAccents(el, essay);

  // Черновик сохраняется сам, через секунду после последней правки
  let timer = null;
  const store = () => {
    const w = (data().writing ||= {});
    w[task.id] = { ...w[task.id], text: essay.value, fixed: fixed.value, t: Date.now() };
    save();
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(store, 1000); };

  function update() {
    const n = countWords(essay.value);
    const count = el.querySelector('#count');
    count.textContent = `Слов: ${n} · нужно ${min}–${max}`;
    count.className = `w-count ${n >= min && n <= max ? 'ok' : n > max ? 'over' : ''}`;
    el.querySelector('#check').innerHTML = task.check.map((c) => {
      const ok = hasAny(essay.value, c.any);
      return `<li class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${esc(c.label)}</li>`;
    }).join('');
    const ready = n >= min;
    el.querySelector('#done').disabled = !ready;
    el.querySelector('#done-hint').textContent = ready ? '' : `Сдать можно от ${min} слов`;
  }
  essay.addEventListener('input', () => { update(); later(); });
  fixed.addEventListener('input', later);
  update();

  el.querySelector('#close').onclick = () => { clearTimeout(timer); store(); close(); };

  el.querySelector('#copy').onclick = async () => {
    const msg = el.querySelector('#copied');
    msg.hidden = false;
    if (!essay.value.trim()) { msg.textContent = 'Сначала напиши текст 🙂'; return; }
    const prompt = aiPrompt(task, essay.value);
    const box = el.querySelector('#prompt');
    if (await copyText(prompt, box)) {
      box.hidden = true;
      msg.textContent = '✓ Скопировано! Открой чат с Claude, вставь (долгое нажатие → «Вставить») и отправь.';
    } else {
      // Браузер не дал доступ к буферу — показываем запрос, его можно выделить и скопировать вручную
      box.hidden = false;
      box.value = prompt;
      box.select();
      msg.textContent = 'Не получилось скопировать само — выдели текст ниже и скопируй вручную.';
    }
  };

  // «Поделиться» (есть на iPhone): системное меню, где можно выбрать приложение Claude
  const share = el.querySelector('#share');
  if (share) {
    share.onclick = async () => {
      if (!essay.value.trim()) return el.querySelector('#copy').click();
      try { await navigator.share({ text: aiPrompt(task, essay.value) }); } catch { /* закрыли меню — ничего страшного */ }
    };
  }

  el.querySelector('#done').onclick = () => {
    clearTimeout(timer);
    store();
    const first = !isDone(task);
    completeLesson(task.id, 0);
    if (first) logToday('written');
    playFinish();
    window.scrollTo(0, 0);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">${task.emoji}</div>
        <h2>Текст сдан!</h2>
        <p>Слов: ${countWords(essay.value)}</p>
        <p class="muted" style="margin-top:10px">${fixed.value.trim()
          ? 'Исправленный вариант сохранён. Перечитай его вслух — так ошибки запоминаются лучше.'
          : 'Если ещё не проверил — открой задание снова и нажми «Скопировать для проверки ИИ».'}</p>
        <button class="btn" id="next">Продолжить</button>
      </section>`;
    el.querySelector('#next').onclick = finished;
  };
}
