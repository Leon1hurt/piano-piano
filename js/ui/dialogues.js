// ============ Диалоги из жизни ============
// Короткие сценки (data/dialogues/a1.json, a2.json …): кафе, улица, магазин, вокзал, врач, звонок, собеседование.
// Три шага:
//   1) Слушай и читай — реплики появляются по одной (кнопка «Дальше»), у каждой 🔊/🐢 и перевод;
//      любое слово можно нажать — как в чтении.
//   2) Сыграй роль — за «свою» роль выбираешь правильную реплику из трёх (по русской подсказке).
//   3) Вопросы на понимание.
// Диалог «открывается» после темы из поля after; открыть раньше тоже можно.
import { loadCourse } from '../content.js';
import { lessonsDone, completeLesson } from '../storage.js';
import { logToday } from '../srs.js';
import { shuffle } from '../exercises.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { sayButtons } from '../speech.js';
import { showFeedback } from './feedback.js';
import { loadTexts, wordsHTML, wireWords, askQuestions, SHEET_HTML } from './reading.js';
import { esc } from './util.js';

const FILES = ['a1', 'a2']; // data/dialogues/<имя>.json

let cache = null;

async function loadDialogues() {
  if (cache) return cache;
  const packs = await Promise.all(FILES.map(async (name) => {
    const res = await fetch(`data/dialogues/${name}.json`);
    if (!res.ok) throw new Error(`Не удалось загрузить диалоги: ${name}`);
    return res.json();
  }));
  cache = packs.flatMap((p) => p.dialogues.map((d) => ({ ...d, level: p.level })));
  return cache;
}

export const isDone = (d) => lessonsDone(d.id) > 0;

/** Список диалогов с пометками: открыт ли (тема пройдена) и пройден ли */
export async function dialoguesList() {
  const [list, course] = await Promise.all([loadDialogues(), loadCourse()]);
  return list.map((d) => {
    const topic = course.topics.find((t) => t.id === d.after);
    const open = !topic || lessonsDone(topic.id) >= topic.lessons.length;
    return { dlg: d, topic, open, done: isDone(d) };
  });
}

/** Следующий диалог для занятия дня: открытый и ещё не пройденный */
export async function nextDialogue() {
  return (await dialoguesList()).find((x) => x.open && !x.done)?.dlg || null;
}

/** Экран со списком диалогов */
export async function renderDialogues(el, { back, openDialogue }) {
  const list = await dialoguesList();
  const levels = [...new Set(list.map((x) => x.dlg.level))];
  const doneN = list.filter((x) => x.done).length;
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">💬</div>
      <h2>Диалоги</h2>
      <p>Сценки из жизни: послушай разговор, а потом сыграй одну из ролей.</p>
      <p class="muted">Пройдено: ${doneN} из ${list.length}</p>
    </section>
    ${levels.map((lv) => `
      <section class="card">
        <h2>${esc(lv)}</h2>
        <ul class="phon-list">
          ${list.map((x, i) => x.dlg.level !== lv ? '' : `
            <li><button data-i="${i}" class="${x.done ? 'done' : ''} ${x.open ? '' : 'locked'}">
              <span>${x.open ? x.dlg.emoji : '🔒'}</span>
              <b>${esc(x.dlg.title)}</b>
              <small>${x.done ? '✓ пройден' : x.open ? esc(x.dlg.titleIt) : `лучше после темы «${esc(x.topic.title)}»`}</small>
            </button></li>`).join('')}
        </ul>
      </section>`).join('')}`;
  el.querySelector('#back').onclick = back;
  el.querySelectorAll('.phon-list button').forEach((b) => (b.onclick = () => openDialogue(list[+b.dataset.i].dlg)));
}

/** Реплика-«пузырь». words — делать ли слова нажимаемыми */
function bubbleHTML(d, line, i, { lookup, ru = true } = {}) {
  const sp = d.speakers[line.who];
  const mine = line.who === d.me;
  return `
    <div class="bubble ${mine ? 'mine' : ''}">
      <span class="bubble-who">${sp.emoji} ${esc(sp.name)}</span>
      <p class="bubble-it sent" data-i="${i}">${lookup ? wordsHTML(line.it, lookup) : esc(line.it)}</p>
      <div class="bubble-tools">
        ${sayButtons(line.it, { small: true })}
        ${ru ? `<button class="link-btn" data-ru="${i}">перевод</button>` : ''}
      </div>
      ${ru ? `<p class="bubble-ru" id="bru-${i}" hidden>${esc(line.ru)}</p>` : ''}
    </div>`;
}

/**
 * Экран диалога: слушай и читай → сыграй роль → вопросы → итог.
 * close    — выйти посередине
 * finished — всё пройдено, нажали «Продолжить»
 */
export async function renderDialogue(el, d, { close, finished = close }) {
  const { dict } = await loadTexts();
  const lookup = (w) => d.gloss[w] || dict[w];
  const me = d.speakers[d.me];
  const partner = Object.entries(d.speakers).find(([k]) => k !== d.me)[1];

  // ---------- 1. Слушай и читай ----------
  let shown = 1;
  el.innerHTML = `
    <div class="lesson-top">
      <button class="icon-btn" id="close" aria-label="Закрыть диалог">✕</button>
      <p class="read-level">💬 Диалог · ${esc(d.level)}</p>
    </div>
    <section class="card dialogue">
      <div class="read-head">
        <span class="read-emoji">${d.emoji}</span>
        <div><h2>${esc(d.titleIt)}</h2><p class="muted">${esc(d.title)}</p></div>
      </div>
      <p class="dlg-situation">${esc(d.situation)}</p>
      <p class="read-tip">👆 Нажми на слово — появится перевод</p>
      <div class="chat" id="chat"></div>
      <div class="dlg-next">
        <button class="btn" id="next">Дальше ▶</button>
        <button class="link-btn" id="all">Показать весь диалог</button>
      </div>
      <div class="dlg-next" id="after" hidden>
        <button class="btn" id="to-role">🎭 Сыграть роль: ${me.emoji} ${esc(me.name)}</button>
      </div>
    </section>
    ${SHEET_HTML}`;
  el.querySelector('#close').onclick = () => close();
  const chat = el.querySelector('#chat');
  wireWords(el, el.querySelector('.dialogue'), lookup, (sent) => d.lines[+sent.dataset.i]);
  chat.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ru]');
    if (!b) return;
    const ru = chat.querySelector(`#bru-${b.dataset.ru}`);
    ru.hidden = !ru.hidden;
    b.textContent = ru.hidden ? 'перевод' : 'скрыть';
  });

  // Дописываем только новые реплики — старые (и открытые переводы) остаются как есть
  function drawChat() {
    for (let i = chat.children.length; i < shown; i++) {
      chat.insertAdjacentHTML('beforeend', bubbleHTML(d, d.lines[i], i, { lookup }));
    }
    const done = shown >= d.lines.length;
    el.querySelectorAll('.dlg-next')[0].hidden = done;
    el.querySelector('#after').hidden = !done;
  }
  drawChat();
  el.querySelector('#next').onclick = () => {
    shown++;
    drawChat();
    chat.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  el.querySelector('#all').onclick = () => { shown = d.lines.length; drawChat(); };
  el.querySelector('#to-role').onclick = () => role();

  // ---------- 2. Сыграй роль ----------
  function role() {
    const myLines = d.lines.filter((l) => l.who === d.me);
    let pos = 0;       // какая реплика диалога сейчас
    let right = 0;     // сколько своих реплик выбрал верно

    el.innerHTML = `
      <div class="lesson-top">
        <button class="icon-btn" id="close" aria-label="Закрыть диалог">✕</button>
        <div class="bar"><div style="width:0%"></div></div>
      </div>
      <p class="lesson-hint">🎭 Ты — ${me.emoji} ${esc(me.name)}, собеседник — ${partner.emoji} ${esc(partner.name)}</p>
      <div class="chat" id="chat"></div>
      <div class="exercise" id="ex"></div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => close();
    const rchat = el.querySelector('#chat');
    const ex = el.querySelector('#ex');
    const bar = el.querySelector('.bar > div');

    function step() {
      // Реплики собеседника показываем сразу, до следующей своей
      while (pos < d.lines.length && d.lines[pos].who !== d.me) {
        rchat.insertAdjacentHTML('beforeend', bubbleHTML(d, d.lines[pos], pos, { ru: false }));
        pos++;
      }
      bar.style.width = `${(pos / d.lines.length) * 100}%`;
      if (pos >= d.lines.length) {
        ex.innerHTML = '<button class="btn" id="to-q">К вопросам</button>';
        ex.querySelector('#to-q').onclick = questions;
        ex.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
      const line = d.lines[pos];
      // Неправильные варианты — другие мои реплики из этого же диалога
      const others = shuffle(myLines.filter((l) => l !== line)).slice(0, 2);
      const opts = shuffle([line, ...others]);
      ex.innerHTML = `
        <p class="ex-task">Что ответишь? <span class="muted">(${esc(line.ru)})</span></p>
        <div class="options">
          ${opts.map((o, k) => `<button class="option" data-k="${k}">${esc(o.it)}</button>`).join('')}
        </div>`;
      ex.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      ex.querySelectorAll('.option').forEach((btn) => {
        btn.onclick = () => {
          const ok = opts[+btn.dataset.k] === line;
          ex.querySelectorAll('.option').forEach((b) => {
            b.disabled = true;
            if (opts[+b.dataset.k] === line) b.classList.add('right');
          });
          if (!ok) btn.classList.add('wrong');
          if (ok) right++;
          ok ? playCorrect() : playWrong();
          showFeedback(el.querySelector('#feedback'), ok, { correct: ok ? '' : line.it, say: line.it }, {
            onNext: () => {
              rchat.insertAdjacentHTML('beforeend', bubbleHTML(d, line, pos, { ru: false }));
              pos++;
              step();
            },
          });
        };
      });
    }

    // ---------- 3. Вопросы ----------
    const questions = () => askQuestions(el, {
      label: `💬 ${d.titleIt}`,
      questions: d.questions,
      rereadHTML: d.lines.map((l) => `<p><b>${esc(d.speakers[l.who].name)}:</b> ${esc(l.it)}</p>`).join(''),
      close,
      done: (qRight) => finish(right, myLines.length, qRight),
    });

    step();
  }

  // ---------- Итог ----------
  function finish(roleRight, roleTotal, qRight) {
    const first = !isDone(d);
    completeLesson(d.id, 0);
    if (first) logToday('dialogs');
    playFinish();
    const all = roleRight === roleTotal && qRight === d.questions.length;
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">${d.emoji}</div>
        <h2>Диалог пройден!</h2>
        <p>Роль: ${roleRight} из ${roleTotal} реплик<br>Вопросы: ${qRight} из ${d.questions.length}</p>
        <p class="muted" style="margin-top:10px">${all ? 'Готов к настоящему разговору — bravissimo! 🎉' : 'Послушай диалог ещё раз завтра — запомнится лучше.'}</p>
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }
}
