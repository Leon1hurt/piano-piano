// ============ Упражнения ============
// 5 типов:
//   choice — выбрать перевод из 4 вариантов
//   gap    — вставить пропущенное (грамматика темы)
//   type   — вписать слово по-итальянски (мягкая проверка)
//   build  — собрать фразу из слов
//   pairs  — соединить пары на скорость
//   dictation — диктант: фраза звучит по 🔊, пишешь, что услышал (аудирование)
//   hear   — послушать фразу и выбрать перевод (аудирование)
//   translate — перевести фразу с русского на итальянский (письменно)
//   speak  — сказать фразу вслух (распознавание речи или запись себя, см. voice.js)
//
// Каждое упражнение рисуется в контейнер и сообщает результат через api:
//   api.done(ok, { correct, note, say }) — ответ дан (say — что можно послушать)
//   api.lose()                     — ошибка внутри упражнения (только в парах)
import { LANG, getData } from './lang.js';
import { checkAnswer, checkDictation, checkTranslation, normalize } from './check.js';
import { noteAnswer } from './weak.js';
import { silentSwap } from './silent.js';
import { esc, genderHTML } from './ui/util.js';
import { sayButtons } from './speech.js';
import { canRecognize, canRecord, listen, scoreSpeech, startRecording, ERRORS, FATAL } from './voice.js';

// ---------- Составляем список упражнений для урока ----------
export function makeExercises(words, drills = []) {
  const list = [];

  // 1) выбор из 4 — для каждого слова, направление чередуем
  shuffle([...words]).forEach((w, i) => list.push({ type: 'choice', word: w, dir: i % 2 ? 'ru-it' : 'it-ru' }));

  // 2) пары на скорость — до 5 слов
  if (words.length >= 3) list.push({ type: 'pairs', words: shuffle([...words]).slice(0, 5) });

  // 2.5) грамматика темы — 3 случайных «вставь пропущенное»
  shuffle([...drills])
    .slice(0, 3)
    .forEach((d) => list.push({ type: 'gap', drill: d }));

  // 3) собрать фразу — 2 примера подходящей длины
  shuffle(words.filter(canBuild))
    .slice(0, 2)
    .forEach((w) => list.push({ type: 'build', word: w }));

  // 3.5) диктант — 1 пример на слух, перевод с русского — 1 другой пример
  const phrases = shuffle(words.filter(canDictate));
  if (phrases[0]) list.push({ type: 'dictation', word: phrases[0] });
  if (phrases[1]) list.push({ type: 'translate', word: phrases[1] });

  // 4) вписать слово — 3 слова (не слишком длинные фразы)
  shuffle(words.filter((w) => normalize(w.it).split(' ').length <= 3))
    .slice(0, 3)
    .forEach((w) => list.push({ type: 'type', word: w }));

  return list;
}

export function canBuild(w) {
  if (!w.ex || w.ex.includes('—')) return false; // диалоги не собираем
  const n = w.ex.split(' ').length;
  return n >= 3 && n <= 8;
}

/** Подходит ли пример слова для диктанта: 2–9 слов, не диалог */
export function canDictate(w) {
  if (!w.ex || !w.exRu || w.ex.includes('—')) return false;
  const n = w.ex.split(' ').length;
  return n >= 2 && n <= 9;
}

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- Рисуем упражнение ----------
export function renderExercise(el, ex, pool, api) {
  ex = silentSwap(ex); // 🔇 без звука: диктант и говорение → перевод (silent.js)
  // Каждый ответ — ещё и в «Мои слабые места» (weak.js): там считаются ошибки по видам
  const done = (ok, info = {}) => {
    noteAnswer(ex.type, ok, info.note, ex.topic);
    api.done(ok, info);
  };
  ({ choice, type, build, pairs, gap, dictation, hear, translate, speak })[ex.type](el, ex, pool, { ...api, done });
}

// Выбор из 4 вариантов
function choice(el, ex, pool, api) {
  const w = ex.word;
  const toRu = ex.dir === 'it-ru';
  const field = toRu ? 'ru' : 'it';
  const options = shuffle([w, ...distractors(w, pool, field, 3)]);

  el.innerHTML = `
    <p class="ex-task">${toRu ? 'Выбери перевод' : `Как это ${LANG.adv}?`}</p>
    <div class="ex-prompt">${toRu ? genderHTML(w.it, w.ru) : esc(w.ru)} ${toRu ? sayButtons(w.it) : ''}</div>
    <div class="options">
      ${options.map((o, i) => `<button class="option" data-i="${i}">${esc(o[field])}</button>`).join('')}
    </div>`;

  el.querySelectorAll('.option').forEach((btn) => {
    btn.onclick = () => {
      const picked = options[+btn.dataset.i];
      const ok = picked === w;
      el.querySelectorAll('.option').forEach((b) => {
        b.disabled = true;
        if (options[+b.dataset.i] === w) b.classList.add('right');
      });
      if (!ok) btn.classList.add('wrong');
      api.done(ok, { correct: w[field], say: w.it });
    };
  });
}

// Неправильные варианты: случайные слова с другим переводом
function distractors(w, pool, field, n) {
  const seen = new Set([normalize(w[field])]);
  const out = [];
  for (const o of shuffle([...pool])) {
    const key = normalize(o[field]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(o);
    if (out.length === n) break;
  }
  return out;
}

// Вписать слово
function type(el, ex, pool, api) {
  const w = ex.word;
  el.innerHTML = `
    <p class="ex-task">Напиши ${LANG.adv}</p>
    <div class="ex-prompt">${esc(w.ru)}</div>
    <input class="answer-input" id="answer" type="text" lang="${LANG.code}"
           autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
           placeholder="Твой ответ…">
    ${ACCENTS_HTML}
    <button class="btn" id="check">Проверить</button>`;

  const input = el.querySelector('#answer');
  input.focus();
  wireAccents(el, input);

  const submit = () => {
    if (!input.value.trim()) return input.focus();
    const res = checkAnswer(input.value, w.it);
    input.disabled = true;
    input.classList.add(res.ok ? 'right' : 'wrong');
    el.querySelector('#check').remove();
    el.querySelector('.accents').remove();
    api.done(res.ok, { correct: w.it, note: res.note, say: w.it });
  };
  el.querySelector('#check').onclick = submit;
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
}

// Собрать фразу из слов
function build(el, ex, pool, api) {
  const w = ex.word;
  const parts = w.ex.split(' ');
  // + 2 лишних слова-обманки из уже знакомых, чтобы было над чем подумать
  const inSentence = new Set(parts.map((p) => normalize(p)));
  const extra = shuffle(pool.map((o) => o.it).filter((t) => !t.includes(' ') && !inSentence.has(normalize(t)))).slice(0, 2);
  const tiles = shuffle([...parts, ...extra].map((text, id) => ({ id, text })));
  const answer = [];

  el.innerHTML = `
    <p class="ex-task">Собери фразу</p>
    <div class="ex-prompt small">${esc(w.exRu)}</div>
    <div class="build-answer" id="line"></div>
    <div class="build-bank" id="bank"></div>
    <button class="btn" id="check" disabled>Проверить</button>`;

  const line = el.querySelector('#line');
  const bank = el.querySelector('#bank');
  const check = el.querySelector('#check');

  function draw() {
    line.innerHTML = answer.map((t) => `<button class="tile" data-id="${t.id}">${esc(t.text)}</button>`).join('');
    bank.innerHTML = tiles
      .map((t) => `<button class="tile ${answer.includes(t) ? 'used' : ''}" data-id="${t.id}">${esc(t.text)}</button>`)
      .join('');
    line.querySelectorAll('.tile').forEach((b) => (b.onclick = () => { answer.splice(answer.findIndex((t) => t.id === +b.dataset.id), 1); draw(); }));
    bank.querySelectorAll('.tile:not(.used)').forEach((b) => (b.onclick = () => { answer.push(tiles.find((t) => t.id === +b.dataset.id)); draw(); }));
    check.disabled = answer.length === 0;
  }
  draw();

  check.onclick = () => {
    const ok = normalize(answer.map((t) => t.text).join(' ')) === normalize(w.ex);
    line.classList.add(ok ? 'right' : 'wrong');
    el.querySelectorAll('.tile').forEach((b) => (b.disabled = true));
    check.remove();
    api.done(ok, { correct: w.ex, say: w.ex });
  };
}

// Пары на скорость
function pairs(el, ex, pool, api) {
  const words = ex.words;
  const left = shuffle(words.map((w, i) => ({ i, text: w.it })));
  const right = shuffle(words.map((w, i) => ({ i, text: w.ru })));
  const start = Date.now();
  let picked = null; // выбранная кнопка слева
  let matched = 0;

  el.innerHTML = `
    <p class="ex-task">Соедини пары как можно быстрее</p>
    <div class="timer" id="timer">⏱ 0 с</div>
    <div class="pairs">
      <div>${left.map((p) => `<button class="pair" data-side="it" data-i="${p.i}">${esc(p.text)}</button>`).join('')}</div>
      <div>${right.map((p) => `<button class="pair" data-side="ru" data-i="${p.i}">${esc(p.text)}</button>`).join('')}</div>
    </div>`;

  const timerEl = el.querySelector('#timer');
  const timer = setInterval(() => {
    if (!el.isConnected) return clearInterval(timer);
    timerEl.textContent = `⏱ ${Math.floor((Date.now() - start) / 1000)} с`;
  }, 250);

  el.querySelectorAll('.pair').forEach((btn) => {
    btn.onclick = () => {
      if (btn.classList.contains('right')) return;
      // Первое нажатие (или нажатие в той же колонке) — просто выбираем
      if (!picked || picked.dataset.side === btn.dataset.side) {
        picked?.classList.remove('selected');
        picked = btn;
        btn.classList.add('selected');
        return;
      }
      // Второе нажатие в другой колонке — проверяем пару
      const a = picked;
      picked = null;
      a.classList.remove('selected');
      if (a.dataset.i === btn.dataset.i) {
        a.classList.add('right');
        btn.classList.add('right');
        a.disabled = btn.disabled = true;
        if (++matched === words.length) {
          clearInterval(timer);
          const sec = Math.round((Date.now() - start) / 1000);
          api.done(true, { note: `Все пары за ${sec} с${sec <= words.length * 3 ? ' — молниеносно! ⚡' : ''}` });
        }
      } else {
        [a, btn].forEach((b) => {
          b.classList.add('wrong');
          setTimeout(() => b.classList.remove('wrong'), 450);
        });
        api.lose();
      }
    };
  });
}

// Вставить пропущенное: фраза с пропуском и 4 варианта
function gap(el, ex, pool, api) {
  const d = ex.drill;
  const options = shuffle([...d.opts]);
  const [before, after] = d.q.split('___');
  const full = fillGap(d.q, d.a);

  el.innerHTML = `
    <p class="ex-task">Вставь пропущенное ${d.hint ? `<span class="pill hint">${esc(d.hint)}</span>` : ''}</p>
    <div class="ex-prompt gap-q">${esc(before)}<span class="blank" id="blank">?</span>${esc(after)}</div>
    <p class="gap-ru">${esc(d.ru)}</p>
    <div class="options">
      ${options.map((o, i) => `<button class="option" data-i="${i}">${esc(o)}</button>`).join('')}
    </div>`;

  el.querySelectorAll('.option').forEach((btn) => {
    btn.onclick = () => {
      const picked = options[+btn.dataset.i];
      const ok = picked === d.a;
      el.querySelectorAll('.option').forEach((b) => {
        b.disabled = true;
        if (options[+b.dataset.i] === d.a) b.classList.add('right');
      });
      if (!ok) btn.classList.add('wrong');
      const blank = el.querySelector('#blank');
      blank.textContent = d.a;
      blank.classList.add(ok ? 'right' : 'wrong');
      api.done(ok, { correct: full, say: full });
    };
  });
}

/** Подставляет ответ в пропуск. «l'» и «un'» пишутся слитно со следующим словом: l'orologio */
export function fillGap(q, a) {
  return a.endsWith("'") ? q.replace(/___\s*/, a) : q.replace('___', a);
}

// ---------- Кнопки особых букв (для полей ввода): à è é… или ä ö ü ß ----------
export const ACCENTS_HTML = `
    <div class="accents">
      ${LANG.accents.map((c) => `<button class="accent" type="button">${c}</button>`).join('')}
    </div>`;

// Кнопки с буквами с ударением — вставляют букву туда, где курсор
export function wireAccents(el, input) {
  el.querySelectorAll('.accent').forEach((b) => {
    b.onpointerdown = (e) => e.preventDefault(); // не убирать фокус (и клавиатуру) с поля
    b.onclick = () => {
      const { selectionStart: s, selectionEnd: e, value } = input;
      input.value = value.slice(0, s) + b.textContent + value.slice(e);
      input.setSelectionRange(s + 1, s + 1);
      input.focus();
    };
  });
}

// ---------- Аудирование ----------

// Диктант: фраза звучит только по нажатию 🔊 / 🐢, пишешь услышанное
function dictation(el, ex, pool, api) {
  const w = ex.word;
  el.innerHTML = `
    <p class="ex-task">🎧 Послушай и напиши, что услышал</p>
    <div class="ex-prompt listen-prompt">${sayButtons(w.ex)}</div>
    <p class="muted center">Слушай сколько угодно раз. Не успеваешь — нажми 🐢</p>
    <textarea class="answer-input dictation-input" id="answer" rows="2" lang="${LANG.code}"
              autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
              placeholder="Пиши ${LANG.adv}…"></textarea>
    ${ACCENTS_HTML}
    <button class="btn" id="check">Проверить</button>
    <button class="link-btn" id="give-up">Не могу разобрать — показать</button>`;

  const input = el.querySelector('#answer');
  wireAccents(el, input);

  const finish = (res) => {
    input.disabled = true;
    input.classList.add(res.ok ? 'right' : 'wrong');
    ['#check', '#give-up', '.accents'].forEach((s) => el.querySelector(s)?.remove());
    const marked = res.marks.map((m) => (m.ok ? esc(m.w) : `<mark>${esc(m.w)}</mark>`)).join(' ');
    api.done(res.ok, {
      correctHtml: marked,
      note: [res.note, `Перевод: ${w.exRu}`].filter(Boolean).join(' · '),
      say: w.ex,
    });
  };

  const submit = () => {
    if (!input.value.trim()) return input.focus();
    finish(checkDictation(input.value, w.ex));
  };
  el.querySelector('#check').onclick = submit;
  el.querySelector('#give-up').onclick = () => finish(checkDictation('', w.ex));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
}

// Понимание на слух: послушать фразу и выбрать перевод из 4
function hear(el, ex, pool, api) {
  const w = ex.word;
  const others = pool.filter((o) => o.ex && o.exRu && !o.ex.includes('—'));
  const options = shuffle([w, ...distractors(w, others, 'exRu', 3)]);
  el.innerHTML = `
    <p class="ex-task">🎧 Послушай фразу и выбери перевод</p>
    <div class="ex-prompt listen-prompt">${sayButtons(w.ex)}</div>
    <div class="options">
      ${options.map((o, i) => `<button class="option" data-i="${i}">${esc(o.exRu)}</button>`).join('')}
    </div>`;
  el.querySelectorAll('.option').forEach((btn) => {
    btn.onclick = () => {
      const ok = options[+btn.dataset.i] === w;
      el.querySelectorAll('.option').forEach((b) => {
        b.disabled = true;
        if (options[+b.dataset.i] === w) b.classList.add('right');
      });
      if (!ok) btn.classList.add('wrong');
      api.done(ok, { correct: w.exRu, note: `Звучало: ${w.ex}`, say: w.ex });
    };
  });
}

// ---------- Перевод с русского ----------
// Пишешь фразу по-итальянски. Совпало с эталоном (мягкая проверка) — верно.
// Не совпало — показываем эталон и твой ответ рядом: переводов бывает несколько,
// поэтому можно честно отметить «мой вариант тоже верный».
function translate(el, ex, pool, api) {
  const w = ex.word;
  el.innerHTML = `
    <p class="ex-task">✍️ Переведи ${LANG.to}</p>
    <div class="ex-prompt small">${esc(w.exRu)}</div>
    <textarea class="answer-input dictation-input" id="answer" rows="2" lang="${LANG.code}"
              autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
              placeholder="${LANG.adv[0].toUpperCase() + LANG.adv.slice(1)}…"></textarea>
    ${ACCENTS_HTML}
    <button class="btn" id="check">Проверить</button>
    <button class="link-btn" id="give-up">Не знаю — показать</button>
    <div id="compare"></div>`;

  const input = el.querySelector('#answer');
  wireAccents(el, input);

  const marked = (res) => res.marks.map((m) => (m.ok ? esc(m.w) : `<mark>${esc(m.w)}</mark>`)).join(' ');
  const finish = (ok, res, note = res.note) => {
    api.done(ok, { correctHtml: marked(res), label: 'Эталон', note, say: w.ex });
  };
  const lock = (cls) => {
    input.disabled = true;
    input.classList.add(cls);
    ['#check', '#give-up', '.accents'].forEach((s) => el.querySelector(s)?.remove());
  };

  const submit = () => {
    const text = input.value.trim();
    if (!text) return input.focus();
    const res = checkTranslation(text, w.ex);
    if (res.ok) {
      lock('right');
      return finish(true, res);
    }
    // Не совпало: даём сравнить и решить самому
    lock('wrong');
    const box = el.querySelector('#compare');
    box.innerHTML = `
      <div class="card compare">
        <p class="muted">Эталон:</p>
        <p class="compare-ref"><b>${marked(res)}</b> ${sayButtons(w.ex, { small: true })}</p>
        <p class="muted">Если твой перевод тоже правильный (другой порядок слов, синоним, «ты» вместо «Вы»), отметь это.</p>
        <button class="btn secondary" id="wrong">Я ошибся</button>
        <button class="link-btn" id="mine-ok">Мой вариант тоже верный ✓</button>
      </div>`;
    box.querySelector('#wrong').onclick = () => { box.innerHTML = ''; finish(false, res); };
    box.querySelector('#mine-ok').onclick = () => { box.innerHTML = ''; finish(true, res, 'Засчитано по твоей отметке — запомни и вариант из эталона.'); };
  };

  el.querySelector('#check').onclick = submit;
  el.querySelector('#give-up').onclick = () => { lock('wrong'); finish(false, checkTranslation('', w.ex)); };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
}

// ---------- Говорение: скажи фразу вслух ----------
// Режим выбирается сам: распознавание речи → (если недоступно) запись себя → (если нет микрофона) «скажи и отметь сам».
// Режим и «сейчас не могу говорить» запоминаются до закрытия приложения (sessionStorage).
const SPEAK_MODE = 'piano-speak-mode';
const SPEAK_OFF = 'piano-speak-off';

export function speakMode() {
  const saved = sessionStorage.getItem(SPEAK_MODE);
  if (saved) return saved;
  return canRecognize() ? 'recognize' : canRecord() ? 'record' : 'self';
}

function speak(el, ex, pool, api) {
  const w = ex.word;
  const say = w.ex;
  const markedHTML = (marks) => marks.map((m) => (m.ok ? esc(m.w) : `<mark>${esc(m.w)}</mark>`)).join(' ');

  if (sessionStorage.getItem(SPEAK_OFF)) {
    el.innerHTML = `
      <p class="ex-task">🗣️ Скажи вслух</p>
      <div class="ex-prompt small">${esc(say)} ${sayButtons(say)}</div>
      <p class="gap-ru">${esc(w.exRu)}</p>
      <p class="muted center">Говорение выключено до конца занятия.</p>
      <button class="btn" id="skip">Дальше</button>
      <button class="link-btn" id="on">Включить говорение</button>`;
    el.querySelector('#skip').onclick = () => api.done(true, { title: 'Пропускаем 👌', note: 'Говорение выключено до конца занятия.', say });
    el.querySelector('#on').onclick = () => { sessionStorage.removeItem(SPEAK_OFF); speak(el, ex, pool, api); };
    return;
  }

  let mode = speakMode();
  let tries = 0;

  el.innerHTML = `
    <p class="ex-task">🗣️ Скажи вслух</p>
    <div class="ex-prompt small">${esc(say)} ${sayButtons(say)}</div>
    <p class="gap-ru">${esc(w.exRu)}</p>
    <div class="speak-area">
      <button class="mic" id="mic" type="button" aria-label="Микрофон">🎤</button>
      <p class="mic-hint" id="hint"></p>
      <div id="heard"></div>
    </div>
    <button class="link-btn" id="cant">Сейчас не могу говорить</button>`;
  const mic = el.querySelector('#mic');
  const hint = el.querySelector('#hint');
  const heard = el.querySelector('#heard');

  el.querySelector('#cant').onclick = () => {
    if (rec) rec.stop(); // если шла запись — выключаем микрофон
    sessionStorage.setItem(SPEAK_OFF, '1');
    api.done(true, { title: 'Хорошо, пропускаем 👌', note: 'Говорение выключено до конца занятия. Включить можно в следующем задании.', say });
  };

  const HINTS = {
    recognize: 'Послушай 🔊, потом нажми 🎤 и скажи фразу',
    record: 'Нажми 🎤, скажи фразу, нажми ещё раз — и сравни с образцом 🔊',
    self: 'Скажи фразу вслух и сравни с образцом 🔊',
  };
  function setMode(m, why = '') {
    mode = m;
    sessionStorage.setItem(SPEAK_MODE, m);
    hint.textContent = (why ? `${why} ` : '') + HINTS[m];
    mic.hidden = m === 'self';
    if (m === 'self') {
      heard.innerHTML = '<button class="btn" id="said">Сказал(а) ✓</button>';
      heard.querySelector('#said').onclick = () => api.done(true, { note: 'Отмечено тобой.', say });
    }
  }
  setMode(mode);

  // --- Распознавание речи ---
  async function recognize() {
    mic.classList.add('on');
    mic.disabled = true;
    hint.textContent = 'Слушаю… говори 🎙️';
    try {
      const alts = await listen();
      const res = scoreSpeech(alts, say);
      tries++;
      if (res.ok) {
        api.done(true, { correctHtml: markedHTML(res.marks), label: 'Фраза', note: `Я услышал: «${res.heard}»`, say });
        return;
      }
      if (tries >= 3) {
        api.done(false, { correctHtml: markedHTML(res.marks), label: 'Фраза', note: `Я услышал: «${res.heard}». Послушай 🐢 и повтори медленно — фраза вернётся в конце.`, say });
        return;
      }
      heard.innerHTML = `
        <p class="heard-line">Я услышал: «${esc(res.heard)}»</p>
        <p class="heard-marks">${markedHTML(res.marks)}</p>`;
      hint.textContent = `Почти! Выделенные слова не расслышал. Попробуй ещё раз (${tries} из 3)`;
    } catch (err) {
      if (FATAL.has(err.code) && canRecord()) return setMode('record', `${ERRORS[err.code] || ''} Перехожу на запись себя.`);
      if (FATAL.has(err.code) || err.code === 'not-allowed') return setMode('self', ERRORS[err.code] || '');
      hint.textContent = ERRORS[err.code] || 'Не получилось распознать — попробуй ещё раз.';
    } finally {
      mic.classList.remove('on');
      mic.disabled = false;
    }
  }

  // --- Запись себя ---
  let rec = null;
  let autoStop = null;
  async function record() {
    if (!rec) {
      try {
        rec = await startRecording();
      } catch {
        return setMode('self', 'Нет доступа к микрофону.');
      }
      mic.classList.add('on');
      hint.textContent = 'Идёт запись… нажми 🎤 ещё раз, чтобы остановить';
      heard.innerHTML = '';
      autoStop = setTimeout(record, 10000); // не дольше 10 секунд
      return;
    }
    clearTimeout(autoStop);
    const url = await rec.stop();
    rec = null;
    mic.classList.remove('on');
    hint.textContent = 'Послушай себя и образец. Похоже?';
    heard.innerHTML = `
      <div class="compare-rec">
        <button class="btn small secondary" id="mine">▶ Моя запись</button>
        ${sayButtons(say)}
      </div>
      <button class="btn" id="like">Похоже ✓</button>
      <button class="link-btn" id="again">Записать ещё раз</button>`;
    const audio = new Audio(url);
    heard.querySelector('#mine').onclick = () => { window.speechSynthesis?.cancel(); audio.currentTime = 0; audio.play(); };
    heard.querySelector('#like').onclick = () => api.done(true, { note: 'Отмечено тобой. Чем чаще сравниваешь себя с образцом, тем лучше произношение.', say });
    heard.querySelector('#again').onclick = () => { heard.innerHTML = ''; hint.textContent = HINTS.record; };
  }

  mic.onclick = () => (mode === 'recognize' ? recognize() : record());
}
