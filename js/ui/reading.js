// ============ Чтение ============
// Короткие оригинальные тексты (data/texts/a1.json, a2.json …) на словах пройденных тем.
// Нажимаешь на слово — снизу появляется перевод, начальная форма и что это за форма;
// слово можно сразу добавить в «Мои слова» (вместе с предложением из текста как примером).
// У абзаца есть 🔊/🐢 и кнопка «Перевод». После текста — 3 вопроса на понимание.
// Текст «открывается», когда пройдена тема из поля after; открыть раньше тоже можно.
import { LANG, getData } from '../lang.js';
import { loadCourse } from '../content.js';
import { lessonsDone, completeLesson } from '../storage.js';
import { logToday } from '../srs.js';
import { addMyWord, findMine } from '../mywords.js';
import { shuffle } from '../exercises.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { sayButtons } from '../speech.js';
import { showFeedback } from './feedback.js';
import { esc, genderOf } from './util.js';

const FILES = LANG.packs; // data/texts/<имя>.json (немецкий — data/de/texts/) — новые уровни добавляются в lang.js

let cache = null;

/** Загружает общий словарь и все тексты (один раз) */
export async function loadTexts() {
  if (cache) return cache;
  const get = (name) => getData(`texts/${name}.json`);
  const [dict, ...packs] = await Promise.all([get('dictionary'), ...FILES.map(get)]);
  const texts = packs.flatMap((p) => p.texts.map((t) => ({ ...t, level: p.level })));
  cache = { dict: dict.words, texts };
  return cache;
}

// Слово — буквы, иногда с апострофом на конце: l', all', po'. То же правило — в tools/check-texts.py
const WORD = /[A-Za-zÀ-ÿ]+'?/g;
const norm = (s) => s.replace(/’/g, "'");

export const isRead = (text) => lessonsDone(text.id) > 0;

/** Список текстов с пометками: открыт ли (тема пройдена) и прочитан ли */
export async function textsList() {
  const [{ texts }, course] = await Promise.all([loadTexts(), loadCourse()]);
  return texts.map((text) => {
    const topic = course.topics.find((t) => t.id === text.after);
    const open = !topic || lessonsDone(topic.id) >= topic.lessons.length;
    return { text, topic, open, read: isRead(text) };
  });
}

/** Следующий текст для занятия дня: открытый и ещё не прочитанный */
export async function nextText() {
  return (await textsList()).find((x) => x.open && !x.read)?.text || null;
}

/** Экран со списком текстов */
export async function renderTexts(el, { back, openText }) {
  const list = await textsList();
  const levels = [...new Set(list.map((x) => x.text.level))];
  const readN = list.filter((x) => x.read).length;
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">📖</div>
      <h2>Чтение</h2>
      <p>Короткие тексты на словах, которые ты уже прошёл. Нажми на любое слово — увидишь перевод.</p>
      <p class="muted">Прочитано: ${readN} из ${list.length}</p>
    </section>
    ${levels.map((lv) => `
      <section class="card">
        <h2>${esc(lv)}</h2>
        <ul class="phon-list">
          ${list.map((x, i) => x.text.level !== lv ? '' : `
            <li><button data-i="${i}" class="${x.read ? 'done' : ''} ${x.open ? '' : 'locked'}">
              <span>${x.open ? x.text.emoji : '🔒'}</span>
              <b>${esc(x.text.title)}</b>
              <small>${x.read ? '✓ прочитан' : x.open ? esc(x.text.titleIt) : `лучше после темы «${esc(x.topic.title)}»`}</small>
            </button></li>`).join('')}
        </ul>
      </section>`).join('')}`;
  el.querySelector('#back').onclick = back;
  el.querySelectorAll('.phon-list button').forEach((b) => (b.onclick = () => openText(list[+b.dataset.i].text)));
}

/** Предложение → HTML, где каждое слово можно нажать */
export function wordsHTML(sentence, known) {
  let html = '';
  let last = 0;
  const s = norm(sentence);
  for (const m of s.matchAll(WORD)) {
    html += esc(s.slice(last, m.index));
    const key = m[0].toLowerCase();
    const entry = known(key);
    // немецкое существительное (с большой буквы) — цветом рода начальной формы: Gäste → der Gast → синий
    const g = entry && m[0] !== key ? genderOf(entry.l, entry.ru) : '';
    html += entry ? `<span class="w${g ? ` ${g}` : ''}" data-w="${esc(key)}">${esc(m[0])}</span>` : esc(m[0]);
    last = m.index + m[0].length;
  }
  return html + esc(s.slice(last));
}

/**
 * Экран текста: чтение → вопросы → итог.
 * close    — выйти посередине
 * finished — текст прочитан и вопросы пройдены, нажали «Продолжить»
 */
export async function renderText(el, text, { close, finished = close }) {
  const { dict } = await loadTexts();
  const lookup = (w) => text.gloss[w] || dict[w];

  // ---------- Чтение ----------
  el.innerHTML = `
    <div class="lesson-top">
      <button class="icon-btn" id="close" aria-label="Закрыть текст">✕</button>
      <p class="read-level">📖 Чтение · ${esc(text.level)}</p>
    </div>
    <section class="card reading">
      <div class="read-head">
        <span class="read-emoji">${text.emoji}</span>
        <div><h2>${esc(text.titleIt)}</h2><p class="muted">${esc(text.title)}</p></div>
      </div>
      <p class="read-tip">👆 Нажми на слово — появится перевод</p>
      ${text.paragraphs.map((para, pi) => `
        <div class="para">
          <p class="para-it">${para.map((s, si) => `<span class="sent" data-p="${pi}" data-s="${si}">${wordsHTML(s.it, lookup)}</span>`).join(' ')}</p>
          <div class="para-tools">
            ${sayButtons(para.map((s) => s.it).join(' '), { small: true })}
            <button class="link-btn" data-ru="${pi}">Перевод</button>
          </div>
          <p class="para-ru" id="ru-${pi}" hidden>${esc(para.map((s) => s.ru).join(' '))}</p>
        </div>`).join('')}
    </section>
    <button class="btn" id="to-questions">Ответить на вопросы</button>
    ${SHEET_HTML}`;

  el.querySelector('#close').onclick = () => close();
  el.querySelectorAll('[data-ru]').forEach((b) => {
    b.onclick = () => {
      const ru = el.querySelector(`#ru-${b.dataset.ru}`);
      ru.hidden = !ru.hidden;
      b.textContent = ru.hidden ? 'Перевод' : 'Скрыть перевод';
    };
  });

  const looked = wireWords(el, el.querySelector('.reading'), lookup, (sent) => text.paragraphs[+sent.dataset.p][+sent.dataset.s]);

  el.querySelector('#to-questions').onclick = () => questions();

  // ---------- Вопросы ----------
  const questions = () => askQuestions(el, {
    label: `📖 ${text.titleIt}`,
    questions: text.questions,
    rereadHTML: text.paragraphs.map((p) => `<p>${esc(p.map((s) => s.it).join(' '))}</p>`).join(''),
    close,
    done: finish,
  });

  // ---------- Итог ----------
  function finish(right) {
    const first = !isRead(text);
    completeLesson(text.id, 0);
    if (first) logToday('read');
    playFinish();
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">${text.emoji}</div>
        <h2>Текст прочитан!</h2>
        <p>Вопросы: ${right} из ${text.questions.length}<br>Слов посмотрел: ${looked.size}</p>
        <p class="muted" style="margin-top:10px">${right === text.questions.length ? `Всё понял — ${LANG.cheer.congrats}! 🎉` : 'Перечитай текст завтра — станет понятнее.'}</p>
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }
}

// ---------- Общее для текстов и диалогов ----------

/** Место под карточкой слова + сама карточка (вставлять в конец экрана) */
export const SHEET_HTML = '<div id="sheet-space"></div><div class="word-sheet" id="sheet" hidden></div>';

/**
 * Делает слова (.w) внутри area нажимаемыми: показывает карточку слова внизу.
 * sentenceOf(.sent) — предложение {it, ru}, из которого слово (пример для «Моих слов»).
 * Возвращает набор слов, которые человек посмотрел.
 */
export function wireWords(el, area, lookup, sentenceOf) {
  const looked = new Set();
  const sheet = el.querySelector('#sheet');
  const space = el.querySelector('#sheet-space');
  const hide = () => {
    sheet.hidden = true;
    space.style.height = '0';
    el.querySelectorAll('.w.active').forEach((x) => x.classList.remove('active'));
  };
  area.addEventListener('click', (e) => {
    const span = e.target.closest('.w');
    if (!span) {
      if (!e.target.closest('.word-sheet, button')) hide(); // нажатие мимо слова закрывает подсказку
      return;
    }
    el.querySelectorAll('.w.active').forEach((x) => x.classList.remove('active'));
    span.classList.add('active', 'seen');
    looked.add(span.dataset.w);
    showWord(sheet, span.textContent, lookup(span.dataset.w), sentenceOf(span.closest('.sent')));
    space.style.height = `${sheet.offsetHeight}px`; // чтобы карточка не закрывала конец текста
  });
  sheet.addEventListener('click', (e) => { if (e.target.closest('#sheet-close')) hide(); });
  return looked;
}

/**
 * Вопросы на понимание: по одному, 3 варианта (в данных первый — правильный).
 * done(right) — вызывается после последнего вопроса.
 */
export function askQuestions(el, { label, questions, rereadHTML, close, done }) {
  function ask(i, right) {
    window.scrollTo(0, 0);
    if (i >= questions.length) return done(right);
    const q = questions[i];
    const opts = shuffle([...q.opts]);
    el.innerHTML = `
      <div class="lesson-top">
        <button class="icon-btn" id="close" aria-label="Закрыть">✕</button>
        <div class="bar"><div style="width:${(i / questions.length) * 100}%"></div></div>
      </div>
      <p class="lesson-hint">${esc(label)} · вопрос ${i + 1} из ${questions.length}</p>
      <div class="exercise">
        <p class="ex-task">Ответь по тексту</p>
        <div class="ex-prompt">${esc(q.q)}</div>
        <div class="options">
          ${opts.map((o, k) => `<button class="option" data-k="${k}">${esc(o)}</button>`).join('')}
        </div>
        <button class="link-btn center-btn" id="reread">Перечитать</button>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => close();
    el.querySelector('#reread').onclick = () => {
      // Показываем текст ещё раз под вопросом — без перевода
      const box = document.createElement('section');
      box.className = 'card reread';
      box.innerHTML = rereadHTML;
      el.querySelector('#reread').replaceWith(box);
    };
    el.querySelectorAll('.option').forEach((btn) => {
      btn.onclick = () => {
        const ok = opts[+btn.dataset.k] === q.opts[0];
        el.querySelectorAll('.option').forEach((b) => {
          b.disabled = true;
          if (opts[+b.dataset.k] === q.opts[0]) b.classList.add('right');
        });
        if (!ok) btn.classList.add('wrong');
        ok ? playCorrect() : playWrong();
        showFeedback(el.querySelector('#feedback'), ok, { correct: ok ? '' : q.opts[0] }, {
          onNext: () => ask(i + 1, right + (ok ? 1 : 0)),
        });
      };
    });
  }
  ask(0, 0);
}

/** Карточка слова внизу экрана */
function showWord(sheet, surface, entry, sentence) {
  // Что добавлять в «Мои слова»: начальную форму, если она одна и это не «di + il»
  // В немецком существительные с большой буквы — их не опускаем в строчные
  const lemma = entry.l && !/[+/]/.test(entry.l) ? entry.l : LANG.code === 'de' ? surface : surface.toLowerCase();
  const mine = findMine(lemma);
  sheet.innerHTML = `
    <button class="icon-btn" id="sheet-close" aria-label="Закрыть">✕</button>
    <div class="sheet-word"><b>${esc(surface)}</b>${sayButtons(surface, { small: true })}</div>
    ${entry.l ? `<p class="sheet-lemma">${esc(entry.l)}</p>` : ''}
    <p class="sheet-ru">${esc(entry.ru)}</p>
    ${entry.f ? `<p class="sheet-form">${esc(entry.f)}</p>` : ''}
    ${mine
      ? '<p class="sheet-added">✓ Уже в твоих словах</p>'
      : `<button class="btn small secondary" id="add-word">+ В мои слова: ${esc(lemma)}</button>`}`;
  sheet.hidden = false;
  const add = sheet.querySelector('#add-word');
  if (add) {
    add.onclick = () => {
      try {
        addMyWord({ it: lemma, ru: entry.ru, ex: sentence.it, exRu: sentence.ru });
        add.outerHTML = '<p class="sheet-added">✓ Добавлено — слово попадёт в повторение</p>';
      } catch (err) {
        add.outerHTML = `<p class="sheet-added">${esc(err.message)}</p>`;
      }
    };
  }
}
