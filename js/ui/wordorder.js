// ============ Тренажёр порядка слов (только немецкий) ============
// Русская фраза + немецкие кусочки вперемешку → собери их в правильном порядке.
// 9 правил: глагол на 2-м месте, инверсия, вопросы, рамка с модальным глаголом, Perfekt,
// отделяемые приставки, weil/dass/wenn, TeKaMoLo. Фразы — data/de/wordorder.json
// (поле de при загрузке становится it — так устроен getData для немецкого).
// Если первые части уже стоят на месте (start), это подсказка: тренируем именно то, что после них.
// Жизней нет. Ошибся — фраза вернётся в конце. Оценка — по первой попытке.
import { sayButtons } from '../speech.js';
import { logToday } from '../srs.js';
import { noteAnswer } from '../weak.js';
import { getData } from '../lang.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc } from './util.js';

let cache = null;
export async function wordOrderRules() {
  cache ??= (await getData('wordorder.json')).rules;
  return cache;
}

const split = (s) => s.split(' | ');
const norm = (s) => split(s).join(' ').toLowerCase();

/** Готовая фраза: с большой буквы и с точкой или вопросом */
export function sentence(s, text = s.it) {
  const t = split(text).join(' ');
  return t[0].toUpperCase() + t.slice(1) + (s.q ? '?' : '.');
}

/** Экран со списком правил */
export async function renderWordOrderMenu(el, { back, start }) {
  const rules = await wordOrderRules();
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">🔀</div>
      <h2>Порядок слов</h2>
      <p>Собери немецкую фразу из кусочков. В немецком порядок строже, чем в русском, — и у него всего несколько правил.</p>
      <button class="btn" id="mix">Все правила вперемешку · 10 фраз</button>
    </section>
    ${rules.map((r) => `
      <section class="card wo-rule">
        <div class="row-between"><h2>${r.icon} ${esc(r.title)}</h2><span class="pill">${r.level}</span></div>
        <p>${esc(r.text)}</p>
        <p class="wo-example">${esc(r.example)}</p>
        <button class="btn small" data-rule="${r.id}">6 фраз</button>
      </section>`).join('')}`;
  el.querySelector('#back').onclick = back;
  el.querySelector('#mix').onclick = () => start(null);
  el.querySelectorAll('[data-rule]').forEach((b) => (b.onclick = () => start(b.dataset.rule)));
}

/**
 * ruleId   — одно правило (6 фраз) или null — все вперемешку (10 фраз)
 * close    — выйти посередине
 * finished — закончили, нажали «Продолжить»
 */
export async function renderWordOrder(el, { ruleId = null, close, finished = close }) {
  const rules = await wordOrderRules();
  const all = rules.flatMap((r) => r.sentences.map((s) => ({ s, rule: r })));
  const queue = ruleId ? shuffle(all.filter((x) => x.rule.id === ruleId)) : shuffle(all).slice(0, 10);
  const total = queue.length;
  const tried = new Set();
  const missed = [];
  let done = 0;
  let firstTry = 0;

  function draw() {
    if (!queue.length) return finish();
    const item = queue[0];
    const parts = split(item.s.it);
    const fixed = parts.slice(0, item.s.start || 0);
    let tiles;
    do tiles = shuffle(parts.slice(fixed.length).map((text, id) => ({ id, text })));
    while (tiles.length > 1 && tiles.every((t, i) => t.id === i)); // не показываем сразу правильный порядок
    const answer = [];

    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">🔀 Порядок слов · ${item.rule.icon} ${esc(item.rule.title)} · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">Собери фразу</p>
        <div class="ex-prompt small">${esc(item.s.ru)}</div>
        <div class="build-answer" id="line"></div>
        <div class="build-bank" id="bank"></div>
        <button class="btn" id="check" disabled>Проверить</button>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку порядка слов?')) close();
    };
    const line = el.querySelector('#line');
    const bank = el.querySelector('#bank');
    const check = el.querySelector('#check');

    function drawTiles() {
      line.innerHTML = fixed.map((t) => `<span class="tile fixed">${esc(t)}</span>`).join('')
        + answer.map((t) => `<button class="tile" data-id="${t.id}">${esc(t.text)}</button>`).join('');
      bank.innerHTML = tiles.map((t) => `<button class="tile ${answer.includes(t) ? 'used' : ''}" data-id="${t.id}">${esc(t.text)}</button>`).join('');
      line.querySelectorAll('button.tile').forEach((b) => (b.onclick = () => { answer.splice(answer.findIndex((t) => t.id === +b.dataset.id), 1); drawTiles(); }));
      bank.querySelectorAll('.tile:not(.used)').forEach((b) => (b.onclick = () => { answer.push(tiles.find((t) => t.id === +b.dataset.id)); drawTiles(); }));
      check.disabled = answer.length !== tiles.length;
    }
    drawTiles();

    check.onclick = () => {
      const mine = [...fixed, ...answer.map((t) => t.text)].join(' | ');
      const ok = [item.s.it, ...(item.s.alt || [])].some((v) => norm(v) === norm(mine));
      line.classList.add(ok ? 'right' : 'wrong');
      el.querySelectorAll('.tile').forEach((b) => (b.disabled = true));
      check.remove();
      answer_(item, ok, mine);
    };
  }

  function answer_(item, ok, mine) {
    noteAnswer('order', ok, '');
    queue.shift();
    const first = !tried.has(item);
    tried.add(item);
    if (ok) {
      done++;
      if (first) firstTry++;
      logToday('wordorder');
      playCorrect();
    } else {
      if (first) missed.push(item);
      playWrong();
      queue.push(item); // ещё раз в конце
    }
    el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
    // Если ответ верный, но другой порядок, — покажем и «основной» вариант
    const main = sentence(item.s);
    const other = ok && norm(mine) !== norm(item.s.it) ? ` Так тоже верно: ${main}` : '';
    showFeedback(
      el.querySelector('#feedback'),
      ok,
      { correct: ok ? sentence(item.s, mine) : main, label: ok ? 'Фраза' : 'Правильно', note: `💡 ${item.rule.text}${other}`, say: ok ? sentence(item.s, mine) : main },
      { onNext: draw }
    );
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🔀</div>
        <h2>Порядок слов: готово!</h2>
        <p>Фраз: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Повтори эти:</p>
          <ul class="word-list">${missed.map((m) => `<li><b>${esc(sentence(m.s))} ${sayButtons(sentence(m.s), { small: true })}</b><span>${m.rule.icon} ${esc(m.rule.title)}</span></li>`).join('')}</ul>` : ''}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  draw();
}
