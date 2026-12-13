// ============ Итоговые работы по уровням ============
// По образцу вузовских итоговых работ (data/exams.json): 4 части
//   1) лексика и грамматика — 25 вопросов с выбором ответа;
//   2) чтение — новый текст + 5 вопросов;
//   3) аудирование — текст звучит по 🔊 (не больше 3 раз) + 5 вопросов;
//   4) письмо — письмо по плану; оценка по объёму и плану, а настоящую проверку делает ИИ.
// Во время работы правильные ответы не показываются — только в конце, с разбором ошибок.
// Порог — 70% за всю работу. Лучший результат сохраняется и синхронизируется (поле exams).
// Плюс «устный экзамен»: отвечаешь голосом на 5 вопросов, ответы копируются для Claude-экзаменатора.
import { LANG, getData } from '../lang.js';
import { loadCourse } from '../content.js';
import { data, save, lessonsDone } from '../storage.js';
import { today } from '../srs.js';
import { shuffle, ACCENTS_HTML, wireAccents } from '../exercises.js';
import { playFinish } from '../sound.js';
import { speak, sayButtons } from '../speech.js';
import { canRecognize, dictate, ERRORS } from '../voice.js';
import { countWords, hasAny, aiPrompt } from './writing.js';
import { esc } from './util.js';

let cache = null;

export async function loadExams() {
  if (!cache) {
    cache = await getData('exams.json');
  }
  return cache;
}

/** Сохранённые результаты уровня: { best, last: { date, score, parts }, oral, oralAnswers, t } */
export const examRecord = (level) => (data().exams ||= {})[level] || null;

/** Сколько тем уровня пройдено */
async function levelProgress(level) {
  const course = await loadCourse();
  const lv = course.levels.find((l) => l.id === level);
  const topics = lv ? lv.topics : [];
  const done = topics.filter((t) => lessonsDone(t.id) >= t.lessons.length).length;
  return { done, total: topics.length };
}

const pct = (x) => `${Math.round(x * 100)}%`;
const ruDate = (d) => (d ? d.split('-').reverse().join('.') : ''); // 2026-12-11 → 11.12.2026

/** Карточка-вход на карте уроков (после тем уровня) */
export async function examBannerHTML(level) {
  const { exams, pass } = await loadExams();
  if (!exams.some((e) => e.level === level)) return '';
  const rec = examRecord(level);
  const { done, total } = await levelProgress(level);
  const passed = rec?.best >= pass;
  const sub = rec?.last
    ? `Лучший результат: ${pct(rec.best)} ${passed ? '✓ сдана' : '· можно лучше'}${rec.oral ? ' · устный ✓' : ''}`
    : done >= total ? 'Все темы пройдены — пора!' : `Лучше после всех тем: пройдено ${done} из ${total}`;
  return `
    <button class="card exam-entry ${passed ? 'done' : ''} ${done >= total || rec ? '' : 'early'}" data-exam="${esc(level)}">
      <span class="phon-icon">🏁</span>
      <span class="phon-text"><b>Итоговая работа ${esc(level)}</b><small>${sub}</small></span>
      <span class="phon-go">›</span>
    </button>`;
}

/** Строки для вкладки «Прогресс» */
export async function examsSummaryHTML() {
  const { exams, pass } = await loadExams();
  const rows = exams.map((e) => {
    const rec = examRecord(e.level);
    return `<li><b>${esc(e.level)}</b> ${rec?.last ? `${pct(rec.best)} ${rec.best >= pass ? '✓' : ''} <small>(${ruDate(rec.last.date)})</small>` : '<small>ещё не писал</small>'} ${rec?.oral ? '· 🎙️ устный ✓' : ''}</li>`;
  }).join('');
  return `<section class="card"><h2>🏁 Итоговые работы</h2><ul class="exam-summary">${rows}</ul></section>`;
}

/** Экран-вступление: что входит, прошлый результат, кнопки */
export async function renderExamIntro(el, level, { back, start, oral }) {
  const { exams, pass } = await loadExams();
  const exam = exams.find((e) => e.level === level);
  const rec = examRecord(level);
  const { done, total } = await levelProgress(level);
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">🏁</div>
      <h2>${esc(exam.title)}</h2>
      <p>${esc(exam.covers)}</p>
      ${done < total ? `<p class="muted">Пройдено тем: ${done} из ${total}. Писать можно и сейчас, но лучше после всех тем.</p>` : ''}
    </section>
    <section class="card">
      <h2>Из чего состоит</h2>
      <ol class="exam-parts">
        <li><b>Лексика и грамматика</b> — ${exam.grammar.length} вопросов</li>
        <li><b>Чтение</b> — текст и ${exam.reading.questions.length} вопросов</li>
        <li><b>Аудирование</b> — до 3 прослушиваний, ${exam.listening.questions.length} вопросов</li>
        <li><b>Письмо</b> — ${exam.writing.words[0]}–${exam.writing.words[1]} слов</li>
      </ol>
      <p class="muted">Около 40 минут. Ответы проверяются в конце. Сдана — от ${pct(pass)}.</p>
      ${rec?.last ? `<p>Прошлый раз: <b>${pct(rec.last.score)}</b> (${ruDate(rec.last.date)}), лучший: <b>${pct(rec.best)}</b></p>` : ''}
      <button class="btn" id="start">${rec?.last ? 'Написать ещё раз' : 'Начать итоговую работу'}</button>
    </section>
    <section class="card">
      <h2>🎙️ Устный экзамен</h2>
      <p>Ответь голосом на ${exam.oral.length} вопросов — приложение запишет ответы текстом и подготовит запрос для Claude-экзаменатора.</p>
      ${rec?.oral ? `<p class="muted">✓ Сдан ${ruDate(rec.oral)}</p>` : ''}
      <button class="btn secondary" id="oral">Устный экзамен</button>
    </section>`;
  el.querySelector('#back').onclick = back;
  el.querySelector('#start').onclick = () => start(exam);
  el.querySelector('#oral').onclick = () => oral(exam);
}

/**
 * Итоговая работа: 4 части → результат.
 * close    — выйти посередине (ничего не сохраняется)
 * finished — посмотрел результат, нажал «Готово»
 */
export async function runExam(el, exam, { close, finished = close, oral }) {
  const { pass } = await loadExams();
  const answers = { grammar: [], reading: [], listening: [], writing: '' };
  const PARTS = ['Лексика и грамматика', 'Чтение', 'Аудирование', 'Письмо'];

  const top = (part, inner = 0) => `
    <div class="lesson-top">
      <button class="icon-btn" id="close" aria-label="Закрыть">✕</button>
      <div class="bar"><div style="width:${((part + inner) / 4) * 100}%"></div></div>
    </div>
    <p class="lesson-hint">🏁 Часть ${part + 1} из 4 · ${PARTS[part]}</p>`;
  const wireClose = () => {
    el.querySelector('#close').onclick = () => {
      if (confirm('Выйти из итоговой работы? Ответы не сохранятся.')) close();
    };
  };

  // ---------- 1. Лексика и грамматика: по одному вопросу ----------
  const gOpts = exam.grammar.map((q) => shuffle([...q.opts]));
  function grammar(i) {
    window.scrollTo(0, 0);
    if (i >= exam.grammar.length) return reading();
    const q = exam.grammar[i];
    el.innerHTML = `
      ${top(0, i / exam.grammar.length)}
      <div class="exercise">
        <p class="ex-task">Вопрос ${i + 1} из ${exam.grammar.length}</p>
        <div class="ex-prompt small">${esc(q.q)}</div>
        <div class="options">${gOpts[i].map((o, k) => `<button class="option" data-k="${k}">${esc(o)}</button>`).join('')}</div>
        ${i > 0 ? '<button class="link-btn" id="prev">← Предыдущий вопрос</button>' : ''}
      </div>`;
    wireClose();
    const picked = answers.grammar[i];
    el.querySelectorAll('.option').forEach((b) => {
      if (gOpts[i][+b.dataset.k] === picked) b.classList.add('picked');
      b.onclick = () => { answers.grammar[i] = gOpts[i][+b.dataset.k]; grammar(i + 1); };
    });
    const prev = el.querySelector('#prev');
    if (prev) prev.onclick = () => grammar(i - 1);
  }

  // Блок вопросов с выбором (для чтения и аудирования); onAll — когда на все ответил
  function questionsHTML(qs, opts, key) {
    return qs.map((q, i) => `
      <div class="q-block">
        <p class="q-title">${i + 1}. ${esc(q.q)}</p>
        <div class="options">${opts[i].map((o, k) => `<button class="option ${answers[key][i] === o ? 'picked' : ''}" data-q="${i}" data-k="${k}">${esc(o)}</button>`).join('')}</div>
      </div>`).join('');
  }
  function wireQuestions(opts, key, nextBtn) {
    const check = () => { nextBtn.disabled = opts.some((_, i) => !answers[key][i]); };
    el.querySelectorAll('.q-block .option').forEach((b) => {
      b.onclick = () => {
        const i = +b.dataset.q;
        answers[key][i] = opts[i][+b.dataset.k];
        b.parentElement.querySelectorAll('.option').forEach((x) => x.classList.toggle('picked', x === b));
        check();
      };
    });
    check();
  }

  // ---------- 2. Чтение ----------
  const rOpts = exam.reading.questions.map((q) => shuffle([...q.opts]));
  function reading() {
    window.scrollTo(0, 0);
    el.innerHTML = `
      ${top(1)}
      <section class="card exam-text">
        <h2>${esc(exam.reading.title)}</h2>
        ${exam.reading.text.split('\n').map((p) => `<p>${esc(p)}</p>`).join('')}
      </section>
      ${questionsHTML(exam.reading.questions, rOpts, 'reading')}
      <button class="btn" id="next">Дальше — аудирование</button>`;
    wireClose();
    const next = el.querySelector('#next');
    wireQuestions(rOpts, 'reading', next);
    next.onclick = listening;
  }

  // ---------- 3. Аудирование ----------
  const lOpts = exam.listening.questions.map((q) => shuffle([...q.opts]));
  let plays = 3;
  function listening() {
    window.scrollTo(0, 0);
    el.innerHTML = `
      ${top(2)}
      <section class="card hero">
        <div class="big">🎧</div>
        <h2>${esc(exam.listening.title)}</h2>
        <p>${esc(exam.listening.intro)}</p>
        <div class="exam-play">
          <button class="btn" id="play">🔊 Прослушать</button>
          <button class="btn secondary" id="slow">🐢 Медленно</button>
        </div>
        <p class="muted" id="plays"></p>
      </section>
      ${questionsHTML(exam.listening.questions, lOpts, 'listening')}
      <button class="btn" id="next">Дальше — письмо</button>`;
    wireClose();
    const left = () => {
      el.querySelector('#plays').textContent = plays ? `Осталось прослушиваний: ${plays}` : 'Прослушивания закончились';
      el.querySelector('#play').disabled = el.querySelector('#slow').disabled = !plays;
    };
    const play = (slow) => { if (!plays) return; plays--; speak(exam.listening.text, slow); left(); };
    el.querySelector('#play').onclick = () => play(false);
    el.querySelector('#slow').onclick = () => play(true);
    left();
    const next = el.querySelector('#next');
    wireQuestions(lOpts, 'listening', next);
    next.onclick = () => { window.speechSynthesis?.cancel(); writing(); };
  }

  // ---------- 4. Письмо ----------
  function writing() {
    window.scrollTo(0, 0);
    const w = exam.writing;
    el.innerHTML = `
      ${top(3)}
      <section class="card">
        <p class="w-task">${esc(w.task)}</p>
        <ol class="w-plan">${w.plan.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      </section>
      <section class="card">
        <textarea id="essay" class="essay" rows="10" placeholder="${LANG.write}" autocapitalize="sentences" autocorrect="off" spellcheck="false" lang="${LANG.code}">${esc(answers.writing)}</textarea>
        ${ACCENTS_HTML}
        <p class="w-count" id="count"></p>
      </section>
      <button class="btn" id="finish">Сдать работу</button>`;
    wireClose();
    const essay = el.querySelector('#essay');
    wireAccents(el, essay);
    const update = () => {
      answers.writing = essay.value;
      const n = countWords(essay.value);
      const c = el.querySelector('#count');
      c.textContent = `Слов: ${n} · нужно ${w.words[0]}–${w.words[1]}`;
      c.className = `w-count ${n >= w.words[0] && n <= w.words[1] ? 'ok' : n > w.words[1] ? 'over' : ''}`;
    };
    essay.addEventListener('input', update);
    update();
    el.querySelector('#finish').onclick = () => {
      if (countWords(essay.value) < w.words[0] && !confirm(`В письме меньше ${w.words[0]} слов — за него будет меньше баллов. Всё равно сдать?`)) return;
      results();
    };
  }

  // ---------- Результат ----------
  function results() {
    window.scrollTo(0, 0);
    const right = (qs, given) => qs.filter((q, i) => given[i] === q.opts[0]).length;
    const w = exam.writing;
    const n = countWords(answers.writing);
    const checksOk = w.check.filter((c) => hasAny(answers.writing, c.any));
    const wPoints = (n >= w.words[0] ? 2 : n >= w.words[0] / 2 ? 1 : 0) + checksOk.length;
    const parts = {
      grammar: right(exam.grammar, answers.grammar) / exam.grammar.length,
      reading: right(exam.reading.questions, answers.reading) / exam.reading.questions.length,
      listening: right(exam.listening.questions, answers.listening) / exam.listening.questions.length,
      writing: wPoints / (2 + w.check.length),
    };
    const score = (parts.grammar + parts.reading + parts.listening + parts.writing) / 4;
    const passed = score >= pass;

    const all = (data().exams ||= {});
    const rec = all[exam.level] || {};
    all[exam.level] = { ...rec, best: Math.max(rec.best || 0, score), last: { date: today(), score, parts }, t: Date.now() };
    save();
    playFinish();

    const mistakes = (qs, given) => qs.map((q, i) => (given[i] === q.opts[0] ? '' : `
      <li><span>${esc(q.q)}</span><br><s>${esc(given[i] || '—')}</s> → <b>${esc(q.opts[0])}</b></li>`)).join('');
    const gM = mistakes(exam.grammar, answers.grammar);
    const rM = mistakes(exam.reading.questions, answers.reading);
    const lM = mistakes(exam.listening.questions, answers.listening);
    const bar = (name, x) => `
      <div class="exam-bar"><span>${name}</span><div><i style="width:${x * 100}%"></i></div><b>${pct(x)}</b></div>`;

    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">${passed ? '🎓' : '📚'}</div>
        <h2>${passed ? `${esc(exam.title)} сдана!` : 'Пока не сдана'}</h2>
        <p class="exam-score">${pct(score)}</p>
        <p class="muted">${passed ? `${LANG.cheer.congrats[0].toUpperCase() + LANG.cheer.congrats.slice(1)}! Уровень засчитан.` : `Нужно ${pct(pass)}. Повтори темы с ошибками и попробуй снова — piano piano.`}</p>
      </section>
      <section class="card">
        ${bar('Лексика и грамматика', parts.grammar)}
        ${bar('Чтение', parts.reading)}
        ${bar('Аудирование', parts.listening)}
        ${bar('Письмо', parts.writing)}
        <p class="muted">Письмо оценено по объёму и плану (${checksOk.length} из ${w.check.length} пунктов). Ошибки в нём найдёт ИИ — кнопка ниже.</p>
      </section>
      ${gM ? `<section class="card"><h2>Ошибки: лексика и грамматика</h2><ul class="exam-mistakes">${gM}</ul></section>` : ''}
      ${rM ? `<section class="card"><h2>Ошибки: чтение</h2><ul class="exam-mistakes">${rM}</ul></section>` : ''}
      ${`<section class="card"><h2>Аудирование</h2>
        ${lM ? `<ul class="exam-mistakes">${lM}</ul>` : '<p>Всё верно!</p>'}
        <details><summary>Текст аудирования</summary><p>${esc(exam.listening.text)}</p>${sayButtons(exam.listening.text, { small: true })}</details>
      </section>`}
      <section class="card">
        <h2>🤖 Проверка письма</h2>
        <button class="btn secondary" id="copy">📋 Скопировать письмо для проверки ИИ</button>
        <p class="w-copied" id="copied" hidden></p>
        <textarea id="prompt" class="essay small" rows="6" readonly hidden></textarea>
      </section>
      <button class="btn" id="oral">🎙️ Устный экзамен</button>
      <button class="btn secondary" id="done">Готово</button>`;

    el.querySelector('#copy').onclick = () => copyPrompt(el, aiPrompt({ level: exam.level, task: w.task, plan: w.plan }, answers.writing || '(пусто)'));
    el.querySelector('#oral').onclick = () => oral(exam);
    el.querySelector('#done').onclick = finished;
  }

  grammar(0);
}

/** Копирует запрос; если браузер не дал — показывает его для ручного копирования */
async function copyPrompt(el, text) {
  const msg = el.querySelector('#copied');
  const box = el.querySelector('#prompt');
  msg.hidden = false;
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    msg.textContent = '✓ Скопировано! Вставь в чат с Claude и отправь.';
  } catch {
    box.hidden = false;
    box.value = text;
    box.select();
    box.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    msg.textContent = ok ? '✓ Скопировано! Вставь в чат с Claude и отправь.' : 'Выдели текст ниже и скопируй вручную.';
    if (ok) box.hidden = true;
  }
}

/** Запрос для Claude-экзаменатора */
export function oralPrompt(exam, answers) {
  return [
    `Ты — доброжелательный экзаменатор ${LANG.examiner}. Я сдаю устный экзамен уровня ${exam.level}.`,
    'Мои ответы распознаны с голоса, поэтому мелкие ошибки распознавания (знаки препинания, заглавные буквы) не считай.',
    '',
    ...exam.oral.flatMap((q, i) => [`Вопрос ${i + 1}: ${q.q}`, `Мой ответ: ${(answers[i] || '').trim() || '(нет ответа)'}`, '']),
    'Что нужно:',
    `1. Оцени каждый ответ: понятно ли, по теме ли, грамматика и словарь для уровня ${exam.level}. Исправь ошибки и объясни их по-русски коротко.`,
    '2. Покажи, как можно было ответить лучше (простыми фразами моего уровня).',
    `3. Поставь итог по шкале: «сдал» / «не сдал» для уровня ${exam.level}.`,
    `4. Потом продолжи экзамен как разговор: задай мне 3 дополнительных вопроса ${LANG.adv} — по одному, жди мой ответ после каждого.`,
  ].join('\n');
}

/** Устный экзамен: вопросы, ответы голосом (или текстом), запрос для Claude, отметка «сдан» */
export function renderOral(el, exam, { close }) {
  const all = (data().exams ||= {});
  const rec = all[exam.level] || {};
  const answers = [...(rec.oralAnswers || [])];
  const mic = canRecognize();
  el.innerHTML = `
    <div class="lesson-top">
      <button class="icon-btn" id="close" aria-label="Закрыть">✕</button>
      <p class="read-level">🎙️ Устный экзамен · ${esc(exam.level)}</p>
    </div>
    <section class="card">
      <p>Послушай вопрос 🔊, нажми 🎤 и ответь вслух 2–4 предложениями. Нажми 🎤 ещё раз, когда закончишь. Ответ можно поправить руками.</p>
      ${mic ? '' : '<p class="muted">Распознавание речи здесь недоступно — напиши ответы текстом (или открой сайт в Safari).</p>'}
    </section>
    ${exam.oral.map((q, i) => `
      <section class="card oral-q">
        <p class="oral-it"><b>${i + 1}. ${esc(q.q)}</b> ${sayButtons(q.q, { small: true })}</p>
        <p class="muted">${esc(q.ru)}</p>
        <textarea class="essay small" data-i="${i}" rows="3" lang="${LANG.code}" placeholder="${LANG.answer}">${esc(answers[i] || '')}</textarea>
        ${mic ? `<button class="btn small secondary oral-mic" data-i="${i}">🎤 Ответить голосом</button>` : ''}
        <p class="mic-hint" id="oh-${i}"></p>
      </section>`).join('')}
    <section class="card">
      <h2>🤖 Экзаменатор</h2>
      <p class="muted">Скопируй запрос и вставь в чат с Claude. Он оценит ответы и продолжит экзамен разговором.</p>
      <button class="btn secondary" id="copy">📋 Скопировать для проверки ИИ</button>
      <p class="w-copied" id="copied" hidden></p>
      <textarea id="prompt" class="essay small" rows="6" readonly hidden></textarea>
      ${rec.oral ? `<p class="sheet-added">✓ Устный экзамен сдан ${ruDate(rec.oral)}</p>` : '<button class="btn" id="passed">✓ Claude сказал «сдал» — отметить</button>'}
    </section>`;

  const store = () => {
    all[exam.level] = { ...(all[exam.level] || {}), oralAnswers: answers, t: Date.now() };
    save();
  };
  el.querySelectorAll('textarea[data-i]').forEach((ta) => {
    ta.addEventListener('input', () => { answers[+ta.dataset.i] = ta.value; });
    ta.addEventListener('change', store);
  });
  el.querySelector('#close').onclick = () => { store(); close(); };

  let current = null; // { i, stop }
  el.querySelectorAll('.oral-mic').forEach((b) => {
    b.onclick = async () => {
      const i = +b.dataset.i;
      const hint = el.querySelector(`#oh-${i}`);
      if (current?.i === i) { current.stop(); return; }
      if (current) current.stop();
      const d = dictate();
      current = { i, stop: d.stop };
      b.textContent = '⏹ Закончить ответ';
      b.classList.add('on');
      hint.textContent = 'Слушаю… говори 🎙️';
      try {
        const text = await d.done;
        const ta = el.querySelector(`textarea[data-i="${i}"]`);
        if (text) {
          ta.value = [ta.value.trim(), text].filter(Boolean).join(' ');
          answers[i] = ta.value;
          store();
          hint.textContent = '✓ Записал. Можно поправить руками или дополнить голосом.';
        } else hint.textContent = 'Ничего не услышал — попробуй ещё раз.';
      } catch (err) {
        hint.textContent = ERRORS[err.code] || 'Не получилось распознать — напиши ответ текстом.';
      } finally {
        if (current?.i === i) current = null;
        b.textContent = '🎤 Ответить голосом';
        b.classList.remove('on');
      }
    };
  });

  el.querySelector('#copy').onclick = () => {
    if (!answers.some((a) => a && a.trim())) {
      const msg = el.querySelector('#copied');
      msg.hidden = false;
      msg.textContent = 'Сначала ответь хотя бы на один вопрос 🙂';
      return;
    }
    store();
    copyPrompt(el, oralPrompt(exam, answers));
  };
  const passed = el.querySelector('#passed');
  if (passed) {
    passed.onclick = () => {
      all[exam.level] = { ...(all[exam.level] || {}), oralAnswers: answers, oral: today(), t: Date.now() };
      save();
      passed.outerHTML = `<p class="sheet-added">✓ Устный экзамен ${esc(exam.level)} сдан — bravissimo! 🎉</p>`;
    };
  }
}
