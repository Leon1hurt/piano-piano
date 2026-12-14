// ============ Мосты итальянский ↔ немецкий ============
// Для тех, кто учит оба языка: «ложные друзья» (caldo — горячий, kalt — холодный),
// слова с разным родом (il sole, но die Sonne), похожие слова и правила перехода
// (-zione → -tion), сравнение грамматики. Данные общие — data/bridges.json.
// Тренировка спрашивает про слова того языка, который сейчас выбран.
import { LANG } from '../lang.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc } from './util.js';

const FLAG = { it: '🇮🇹', de: '🇩🇪' };
const NAME = { it: 'по-итальянски', de: 'по-немецки' };

let cache = null;
async function bridges() {
  cache ??= await (await fetch('data/bridges.json')).json();
  return cache;
}

const me = () => LANG.code;
const other = () => (LANG.code === 'de' ? 'it' : 'de');
// В парах [it, de, ru] и ложных друзьях [it, itRu, de, deRu, tip]
const pick = (pair, lang) => pair[lang === 'it' ? 0 : 1];
const falseWord = (f, lang) => (lang === 'it' ? { w: f[0], ru: f[1] } : { w: f[2], ru: f[3] });

/** Экран-справочник: разделы и кнопка тренировки */
export async function renderBridgesMenu(el, { back, start }) {
  const b = await bridges();
  const [a, z] = ['it', 'de'];
  const row = (x, y, ru) => `<li><b>${FLAG[a]} ${esc(x)} · ${FLAG[z]} ${esc(y)}</b><span>${esc(ru)}</span></li>`;
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card">
      <h2>🌉 Мосты ${FLAG.it} ↔ ${FLAG.de}</h2>
      <p>Итальянский и немецкий часто помогают друг другу, но иногда подставляют.
         Здесь — слова-ловушки, разный род, похожие слова и правила, по которым одно слово превращается в другое.</p>
      <button class="btn" id="start">Тренировка · 12 вопросов</button>
      <p class="muted center">Вопросы — про слова ${LANG.gen} языка ${FLAG[me()]}</p>
    </section>
    <details class="card bridge-sec" open>
      <summary><h2>⚠️ Ложные друзья</h2></summary>
      <p class="muted">Похожи на вид, а значат разное.</p>
      <ul class="word-list bridge-list">
        ${b.false.map((f) => `<li><div><b>${FLAG.it} ${esc(f[0])}</b> — ${esc(f[1])}<br><b>${FLAG.de} ${esc(f[2])}</b> — ${esc(f[3])}<small>${esc(f[4])}</small></div></li>`).join('')}
      </ul>
    </details>
    <details class="card bridge-sec">
      <summary><h2>⚥ Разный род</h2></summary>
      <p class="muted">Одно и то же слово — а род разный. Учи сразу с артиклем.</p>
      <ul class="word-list">${b.gender.map((g) => row(...g)).join('')}</ul>
    </details>
    <details class="card bridge-sec">
      <summary><h2>🤝 Похожие слова</h2></summary>
      <p class="muted">Знаешь одно — легко запомнишь другое.</p>
      <ul class="word-list">${b.similar.map((s) => row(...s)).join('')}</ul>
    </details>
    <details class="card bridge-sec">
      <summary><h2>🔁 Правила перехода</h2></summary>
      <p class="muted">Окончания, которые меняются по правилу.</p>
      ${b.patterns.map((p) => `
        <div class="bridge-rule">
          <p><b>${FLAG.it} ${esc(p.it)} → ${FLAG.de} ${esc(p.de)}</b></p>
          <p>${p.ex.map(esc).join('<br>')}</p>
          <p class="muted">${esc(p.tip)}</p>
        </div>`).join('')}
    </details>
    <details class="card bridge-sec">
      <summary><h2>📘 Грамматика: похоже и по-разному</h2></summary>
      ${b.grammar.map((g) => `
        <div class="bridge-rule">
          <p><b>${esc(g.title)}</b></p>
          <p>${FLAG.it} <i>${esc(g.it)}</i><br>${FLAG.de} <i>${esc(g.de)}</i></p>
          <p class="muted">${esc(g.tip)}</p>
        </div>`).join('')}
    </details>`;
  el.querySelector('#back').onclick = back;
  el.querySelector('#start').onclick = start;
}

/** Вопросы трёх видов: ложный друг, род, похожее слово */
function makeQuestions(b, count) {
  const m = me();
  const o = other();
  const qs = [];
  for (const f of b.false) {
    const mine = falseWord(f, m);
    const theirs = falseWord(f, o);
    const others = shuffle(b.false.filter((x) => x !== f)).slice(0, 2).map((x) => falseWord(x, m).ru);
    qs.push({
      kind: 'Ложные друзья',
      task: `Что значит ${NAME[m]}?`,
      prompt: `${FLAG[m]} ${mine.w}`,
      say: mine.w,
      options: shuffle([mine.ru, theirs.ru, ...others]),
      right: mine.ru,
      note: `${FLAG[m]} ${mine.w} — ${mine.ru}, а ${FLAG[o]} ${theirs.w} — ${theirs.ru}. ${f[4]}`,
    });
  }
  for (const g of b.gender) {
    const mine = pick(g, m);
    const [art, ...rest] = mine.split(' ');
    qs.push({
      kind: 'Разный род',
      task: `Какой артикль ${NAME[m]}?`,
      prompt: `${FLAG[o]} ${pick(g, o)} → ${FLAG[m]} ___ ${rest.join(' ')}`,
      sub: g[2],
      say: mine,
      options: m === 'de' ? ['der', 'die', 'das'] : ['il', 'la'],
      right: art,
      note: `${FLAG.it} ${g[0]}, но ${FLAG.de} ${g[1]} — род не совпадает.`,
    });
  }
  for (const s of b.similar) {
    const mine = pick(s, m);
    const others = shuffle(b.similar.filter((x) => x !== s)).slice(0, 3).map((x) => pick(x, m));
    qs.push({
      kind: 'Похожие слова',
      task: `А как ${NAME[m]}?`,
      prompt: `${FLAG[o]} ${pick(s, o)}`,
      sub: s[2],
      say: mine,
      options: shuffle([mine, ...others]),
      right: mine,
      note: `${FLAG.it} ${s[0]} — ${FLAG.de} ${s[1]}.`,
    });
  }
  return shuffle(qs).slice(0, count);
}

export async function renderBridges(el, { count = 12, close, finished = close }) {
  const queue = makeQuestions(await bridges(), count);
  const total = queue.length;
  const missed = [];
  let done = 0;
  let firstTry = 0;

  function draw() {
    if (!queue.length) return finish();
    const q = queue[0];
    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">🌉 Мосты · ${esc(q.kind)} · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">${esc(q.task)}</p>
        <div class="ex-prompt">${esc(q.prompt)}</div>
        ${q.sub ? `<p class="center muted">${esc(q.sub)}</p>` : ''}
        <div class="options ${q.options.length === 2 ? 'two' : ''}">
          ${q.options.map((x, i) => `<button class="option" data-i="${i}">${esc(x)}</button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку?')) close();
    };
    el.querySelectorAll('.option').forEach((btn) => (btn.onclick = () => answer(q, btn)));
  }

  function answer(q, btn) {
    const ok = q.options[+btn.dataset.i] === q.right;
    el.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (q.options[+b.dataset.i] === q.right) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    queue.shift();
    const first = !q.retry; // повтор в конце — копия вопроса с пометкой retry
    if (ok) {
      done++;
      if (first) firstTry++;
      playCorrect();
    } else {
      if (first) missed.push(q);
      playWrong();
      queue.push({ ...q, options: shuffle([...q.options]), retry: true }); // ещё раз в конце
    }
    el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
    showFeedback(el.querySelector('#feedback'), ok, { correct: q.right, note: q.note, say: q.say }, { onNext: draw });
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🌉</div>
        <h2>Мосты: готово!</h2>
        <p>Вопросов: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Запомни:</p>
          <ul class="word-list bridge-list">${missed.map((m) => `<li><div>${esc(m.note)}</div></li>`).join('')}</ul>` : ''}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  draw();
}
