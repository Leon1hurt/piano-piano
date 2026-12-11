// ============ Вводная фонетика ============
// Отдельный короткий курс (data/phonetics.json): 6 уроков, их можно проходить в любом порядке.
// Урок = теория с примерами 🔊 + упражнения 4 типов:
//   read   — видишь слово, выбираешь, как оно читается (транскрипция русскими буквами)
//   listen — слушаешь 🔊 и выбираешь, какое из двух похожих слов прозвучало
//   spell  — видишь транскрипцию, выбираешь правильное написание
//   stress — нажимаешь на ударный слог
// Жизней здесь нет: ошибка — упражнение просто повторится в конце.
import { lessonsDone, completeLesson } from '../storage.js';
import { logToday } from '../srs.js';
import { shuffle } from '../exercises.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { sayButtons } from '../speech.js';
import { showFeedback } from './feedback.js';
import { grammarCard } from './topic.js';
import { header } from './lesson.js';
import { esc } from './util.js';

let course = null;

export async function loadPhonetics() {
  if (!course) {
    const res = await fetch('data/phonetics.json');
    if (!res.ok) throw new Error('Не удалось загрузить фонетику');
    course = await res.json();
  }
  return course;
}

export const isDone = (lesson) => lessonsDone(lesson.id) > 0;

/** Карточка-вход на карте уроков */
export async function phoneticsBannerHTML() {
  const c = await loadPhonetics();
  const done = c.lessons.filter(isDone).length;
  const all = done === c.lessons.length;
  return `
    <button class="card phon-entry ${all ? 'done' : ''}" id="open-phonetics">
      <span class="phon-icon">🗣️</span>
      <span class="phon-text">
        <b>${esc(c.title)}</b>
        <small>${all ? 'Пройдена ✓ · можно повторить' : `${done} из ${c.lessons.length} · как читать и произносить`}</small>
      </span>
      <span class="phon-go">›</span>
    </button>`;
}

/** Список уроков фонетики */
export async function renderPhonetics(el, { back, openLesson }) {
  const c = await loadPhonetics();
  const next = c.lessons.findIndex((l) => !isDone(l));
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">🗣️</div>
      <h2>${esc(c.title)}</h2>
      <p>${esc(c.about)}</p>
      ${next >= 0 ? `<button class="btn" id="start">Урок ${next + 1}: ${esc(c.lessons[next].title)}</button>` : ''}
    </section>
    <section class="card">
      <ul class="phon-list">
        ${c.lessons.map((l, i) => `
          <li><button data-i="${i}" class="${isDone(l) ? 'done' : ''}">
            <span>${l.emoji}</span><b>${i + 1}. ${esc(l.title)}</b><small>${isDone(l) ? '✓ пройден' : `${l.exercises.length} упражнений`}</small>
          </button></li>`).join('')}
      </ul>
    </section>`;
  el.querySelector('#back').onclick = back;
  const start = el.querySelector('#start');
  if (start) start.onclick = () => openLesson(next);
  el.querySelectorAll('.phon-list button').forEach((b) => (b.onclick = () => openLesson(+b.dataset.i)));
}

/** Урок фонетики: теория → упражнения → итог */
export async function renderPhonLesson(el, index, { close }) {
  const c = await loadPhonetics();
  const lesson = c.lessons[index];
  const t = lesson.theory;

  // ---------- Теория ----------
  el.innerHTML = `
    ${header(0, null)}
    <p class="lesson-hint">${lesson.emoji} Фонетика · урок ${index + 1} из ${c.lessons.length}</p>
    ${grammarCard(t, { open: true })}
    <section class="card">
      <h2>Послушай и повтори вслух</h2>
      <ul class="word-list">
        ${t.examples.map((e) => `<li><b>${esc(e.it)} ${sayButtons(e.it, { small: true })}</b><span>${esc(e.ru)}</span></li>`).join('')}
      </ul>
    </section>
    <button class="btn" id="go">К упражнениям 💪</button>`;
  el.querySelector('#close').onclick = close;
  el.querySelector('#go').onclick = () => {
    window.scrollTo(0, 0);
    start();
  };

  // ---------- Упражнения ----------
  let queue, done, mistakes;

  function start() {
    queue = shuffle(lesson.exercises.map((ex) => ({ ...ex })));
    done = 0;
    mistakes = 0;
    draw();
  }

  const progress = () => 0.15 + 0.85 * (done / (done + queue.length));

  function draw() {
    if (!queue.length) return finish();
    el.innerHTML = `
      ${header(progress(), null)}
      <div class="exercise" id="ex"></div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Выйти из урока фонетики?')) close();
    };
    EXERCISES[queue[0].type](el.querySelector('#ex'), queue[0], answered);
  }

  function answered(ok, info) {
    const ex = queue.shift();
    if (ok) {
      done++;
      playCorrect();
    } else {
      mistakes++;
      playWrong();
      queue.push(ex); // повторим в конце
    }
    el.querySelector('.bar > div').style.width = `${progress() * 100}%`;
    showFeedback(el.querySelector('#feedback'), ok, info, { onNext: draw });
  }

  function finish() {
    completeLesson(lesson.id, 0);
    logToday('learned', 0); // день засчитывается в серию
    playFinish();
    const nextIdx = c.lessons.findIndex((l) => !isDone(l));
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎉</div>
        <h2>Bravo!</h2>
        <p>«${esc(lesson.title)}» — пройдено.<br>
           ${mistakes === 0 ? 'Без единой ошибки — perfetto! ⭐' : 'Ошибки — это нормально: ухо привыкает постепенно.'}</p>
        ${nextIdx >= 0 ? `<button class="btn" id="next">Следующий: ${esc(c.lessons[nextIdx].title)}</button>` : '<p>Вся вводная фонетика пройдена! 🗣️</p>'}
        <button class="btn secondary" id="done">Готово</button>
      </section>
      <div class="confetti" aria-hidden="true">${'<i></i>'.repeat(24)}</div>`;
    el.querySelector('#done').onclick = close;
    const next = el.querySelector('#next');
    if (next) next.onclick = () => { window.scrollTo(0, 0); renderPhonLesson(el, nextIdx, { close }); };
  }
}

// ---------- Типы упражнений ----------
// Во всех списках opts в данных первый вариант — правильный; на экране варианты перемешиваются.

function options(el, list, correct, onPick) {
  el.querySelector('.options').innerHTML = list
    .map((o, i) => `<button class="option" data-i="${i}">${o.html}</button>`)
    .join('');
  el.querySelectorAll('.option').forEach((btn) => {
    btn.onclick = () => {
      const picked = list[+btn.dataset.i];
      el.querySelectorAll('.option').forEach((b) => {
        b.disabled = true;
        if (list[+b.dataset.i] === correct) b.classList.add('right');
      });
      if (picked !== correct) btn.classList.add('wrong');
      onPick(picked === correct);
    };
  });
}

const EXERCISES = {
  // Как читается?
  read(el, ex, done) {
    el.innerHTML = `
      <p class="ex-task">Как это читается?</p>
      <div class="ex-prompt">${esc(ex.it)} ${sayButtons(ex.it)}</div>
      <p class="muted center">${esc(ex.ru)}</p>
      <div class="options"></div>`;
    const list = shuffle(ex.opts.map((o) => ({ html: esc(o) })));
    const correct = list.find((o) => o.html === esc(ex.opts[0]));
    options(el, list, correct, (ok) => done(ok, { correct: `${ex.it} ${ex.opts[0]}`, say: ex.it }));
  },

  // Послушай и выбери. Какое слово звучит — выбирается случайно каждый раз.
  listen(el, ex, done) {
    const k = Math.floor(Math.random() * ex.opts.length);
    const target = ex.opts[k];
    el.innerHTML = `
      <p class="ex-task">Послушай 🔊 и выбери, какое слово звучит</p>
      <div class="ex-prompt listen-prompt">${sayButtons(target)}</div>
      <p class="muted center">Можно слушать сколько угодно раз. 🐢 — медленно</p>
      <div class="options"></div>`;
    const list = shuffle(ex.opts.map((o, i) => ({ html: `${esc(o)} <small>${esc(ex.ru[i])}</small>`, it: o })));
    const correct = list.find((o) => o.it === target);
    options(el, list, correct, (ok) => done(ok, { correct: `${target} — ${ex.ru[k]}`, say: target }));
  },

  // Как пишется?
  spell(el, ex, done) {
    el.innerHTML = `
      <p class="ex-task">Как это пишется?</p>
      <div class="ex-prompt">${esc(ex.tr)}</div>
      <p class="muted center">${esc(ex.ru)}</p>
      <div class="options"></div>`;
    const list = shuffle(ex.opts.map((o) => ({ html: esc(o), it: o })));
    const correct = list.find((o) => o.it === ex.opts[0]);
    options(el, list, correct, (ok) => done(ok, { correct: ex.opts[0], say: ex.opts[0] }));
  },

  // Где ударение?
  stress(el, ex, done) {
    el.innerHTML = `
      <p class="ex-task">Нажми на ударный слог</p>
      <div class="ex-prompt">${esc(ex.it)} ${sayButtons(ex.it)}</div>
      <p class="muted center">${esc(ex.ru)}</p>
      <div class="syllables">
        ${ex.syl.map((s, i) => `<button class="syl" data-i="${i}">${esc(s)}</button>`).join('')}
      </div>`;
    const marked = ex.syl.map((s, i) => (i === ex.a ? s.toUpperCase() : s)).join('-');
    el.querySelectorAll('.syl').forEach((btn) => {
      btn.onclick = () => {
        const ok = +btn.dataset.i === ex.a;
        el.querySelectorAll('.syl').forEach((b) => {
          b.disabled = true;
          if (+b.dataset.i === ex.a) b.classList.add('right');
        });
        if (!ok) btn.classList.add('wrong');
        done(ok, { correct: marked, note: ok ? `Ударение: ${marked}` : '', say: ex.it });
      };
    });
  },
};
