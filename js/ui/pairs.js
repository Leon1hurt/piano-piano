// ============ Минимальные пары: тренировка слуха ============
// Слова, которые отличаются одним звуком: Stadt / Staat, schon / schön, pala / palla.
// Приложение произносит одно из двух → выбираешь, какое прозвучало.
// После ответа звучат оба подряд — чтобы услышать разницу. Пары — data/pairs.json и data/de/pairs.json.
// Звук включается только по нажатию (так требует iPhone): первое слово — кнопкой 🔊,
// дальше — сразу после «Дальше».
// Жизней нет. Ошибся — пара вернётся в конце. Оценка — по первой попытке.
import { speak, isSupported } from '../speech.js';
import { logToday } from '../srs.js';
import { noteAnswer } from '../weak.js';
import { getData } from '../lang.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc } from './util.js';

let cache = null;
export async function pairGroups() {
  cache ??= (await getData('pairs.json')).groups;
  return cache;
}

/**
 * count    — сколько пар за раз
 * close    — выйти посередине
 * finished — закончили, нажали «Продолжить»
 */
export async function renderPairs(el, { count = 12, close, finished = close }) {
  if (!isSupported()) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">👂</div>
        <h2>Нужна озвучка</h2>
        <p>Этот браузер не умеет произносить слова. Открой приложение в Safari на iPhone или Mac.</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }
  const groups = await pairGroups();
  const all = groups.flatMap((g) => g.pairs.map(([a, aRu, b, bRu]) => ({ g, a: { w: a, ru: aRu }, b: { w: b, ru: bRu } })));
  const queue = shuffle(all).slice(0, count).map((p) => ({ ...p, said: Math.random() < 0.5 ? 'a' : 'b' }));
  const total = queue.length;
  const missed = [];
  let done = 0;
  let firstTry = 0;
  let started = false;

  function draw() {
    if (!queue.length) return finish();
    const item = queue[0];
    const said = item[item.said].w;
    const opts = shuffle(['a', 'b']);
    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">👂 Минимальные пары · ${esc(item.g.title)} · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">Какое слово прозвучало?</p>
        <div class="pair-play">
          <button class="say-big" id="play" aria-label="Послушать">🔊</button>
          <button class="say-big slow" id="slow" aria-label="Послушать медленно">🐢</button>
        </div>
        <div class="options">
          ${opts.map((k) => `<button class="option pair-opt" data-k="${k}"><b>${esc(item[k].w)}</b><small>${esc(item[k].ru)}</small></button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку слуха?')) close();
    };
    el.querySelector('#play').onclick = () => speak(said);
    el.querySelector('#slow').onclick = () => speak(said, true);
    el.querySelectorAll('.pair-opt').forEach((btn) => (btn.onclick = () => answer(item, btn)));
    // Первое слово — только по кнопке (iPhone не даёт звуку включиться без нажатия), дальше — сразу
    if (started) speak(said);
  }

  function answer(item, btn) {
    const ok = btn.dataset.k === item.said;
    noteAnswer('hear', ok, '');
    el.querySelectorAll('.pair-opt').forEach((b) => {
      b.disabled = true;
      if (b.dataset.k === item.said) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    queue.shift();
    const first = !item.retry; // повтор в конце — копия пары с пометкой retry
    if (ok) {
      done++;
      if (first) firstTry++;
      logToday('listened');
      playCorrect();
    } else {
      if (first) missed.push(item);
      playWrong();
      queue.push({ ...item, said: Math.random() < 0.5 ? 'a' : 'b', retry: true }); // ещё раз в конце, слово — любое из двух
    }
    el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
    const both = `${item.a.w} — ${item.b.w}`;
    showFeedback(
      el.querySelector('#feedback'),
      ok,
      { correct: `${item[item.said].w} (${item[item.said].ru})`, label: ok ? 'Прозвучало' : 'Прозвучало', note: `👂 Сравни: ${both}. ${item.g.tip}`, say: `${item.a.w}. ${item.b.w}.` },
      { onNext: () => { started = true; draw(); } }
    );
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">👂</div>
        <h2>Слух: готово!</h2>
        <p>Пар: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Послушай ещё раз:</p>
          <ul class="word-list">${missed.map((m) => `<li><b>${esc(m.a.w)} — ${esc(m.b.w)} <button class="say-btn" data-say="${esc(`${m.a.w}. ${m.b.w}.`)}">🔊</button></b><span>${esc(m.a.ru)} — ${esc(m.b.ru)}</span></li>`).join('')}</ul>` : ''}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  draw();
}
