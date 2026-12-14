// ============ Три формы сильных глаголов (только немецкий) ============
// Показываем инфинитив → выбираешь Präteritum и Perfekt из 4 вариантов:
//   fahren → fuhr · ist gefahren   (а не fahrte · hat gefahrt)
// Неверные варианты — типичные ошибки: как у слабых глаголов (-te / -t), не тот вспомогательный
// (hat вместо ist), смесь сильной и слабой формы.
// После ответа — группа чередования гласных (ei → ie → ie) и почему ist или hat.
// Глаголы — data/de/verbs.json. В конце — таблица всех глаголов.
// Жизней нет. Ошибся — глагол вернётся в конце. Оценка — по первой попытке.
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
export async function verbData() {
  cache ??= await getData('verbs.json');
  return cache;
}

const show = (p, aux, part) => `${p} · ${aux} ${part}`;

/** Как было бы, если бы глагол был слабым: fahren → fahrte · gefahrt */
export function weakForms(v) {
  const sep = v.prat.includes(' ') ? v.prat.split(' ')[1] : '';
  const base = v.inf.slice(sep.length);
  const stem = base.replace(/e?n$/, '');
  const e = /[td]$/.test(stem) ? 'e' : ''; // bieten → bietete, gebietet (как arbeiten → arbeitete)
  // Без ge-: неотделяемые приставки (vergessen → vergessen, gewinnen → gewonnen)
  const insep = !sep && (!v.part.startsWith('ge') || /^ge(winn|fall|hör|nieß|schehen|ling)/.test(v.inf));
  return {
    prat: `${stem}${e}te${sep ? ` ${sep}` : ''}`,
    part: `${sep}${insep ? '' : 'ge'}${stem}${e}t`,
  };
}

/** 4 варианта ответа: правильный + 3 типичные ошибки */
export function optionsFor(v) {
  const w = weakForms(v);
  const other = v.aux === 'ist' ? 'hat' : 'ist';
  const right = show(v.prat, v.aux, v.part);
  const wrong = [
    show(v.prat, other, v.part),
    show(w.prat, v.aux, w.part),
    show(v.prat, v.aux, w.part),
    show(w.prat, v.aux, v.part),
    show(w.prat, other, w.part),
  ].filter((x) => x !== right);
  return shuffle([right, ...shuffle([...new Set(wrong)]).slice(0, 3)]);
}

function auxHint(v) {
  return v.aux === 'ist'
    ? 'ist — потому что это движение или перемена состояния (ехать, расти, становиться); ещё sein и bleiben.'
    : 'hat — как у большинства глаголов.';
}

/**
 * count    — сколько глаголов за раз
 * upTo     — до какого уровня брать глаголы: 'A1', 'A2' или 'B1'
 * close    — выйти посередине
 * finished — закончили, нажали «Продолжить»
 */
export async function renderVerbs(el, { count = 15, upTo = 'A2', close, finished = close }) {
  const { verbs, groups } = await verbData();
  const levels = ['A1', 'A2', 'B1'].slice(0, ['A1', 'A2', 'B1'].indexOf(upTo) + 1);
  const queue = shuffle(verbs.filter((v) => levels.includes(v.level))).slice(0, count);
  const total = queue.length;
  const tried = new Set();
  const missed = [];
  let done = 0;
  let firstTry = 0;

  function draw() {
    if (!queue.length) return finish();
    const v = queue[0];
    const opts = optionsFor(v);
    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">🔤 Сильные глаголы · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">Прошедшее время: Präteritum · Perfekt (er/sie)</p>
        <div class="ex-prompt art-noun">${esc(v.inf)}</div>
        <p class="art-ru">${esc(v.ru)}</p>
        <div class="options">
          ${opts.map((o) => `<button class="option" data-a="${esc(o)}">${esc(o)}</button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку глаголов?')) close();
    };
    el.querySelectorAll('.option').forEach((btn) => {
      btn.onclick = () => answer(v, btn);
    });
  }

  function answer(v, btn) {
    const right = show(v.prat, v.aux, v.part);
    const ok = btn.dataset.a === right;
    noteAnswer('verbs', ok, '');
    el.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.a === right) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    queue.shift();
    const first = !tried.has(v);
    tried.add(v);
    if (ok) {
      done++;
      if (first) firstTry++;
      logToday('verbs');
      playCorrect();
    } else {
      if (first) missed.push(v);
      playWrong();
      queue.push(v); // ещё раз в конце
    }
    el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
    const three = `${v.inf} – ${v.prat} – ${v.aux} ${v.part}`;
    showFeedback(
      el.querySelector('#feedback'),
      ok,
      { correct: three, label: ok ? 'Три формы' : 'Правильно', note: `💡 ${groups[v.g]}. ${auxHint(v)}`, say: three.replaceAll(' – ', ', ') },
      { onNext: draw }
    );
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🔤</div>
        <h2>Глаголы: готово!</h2>
        <p>Глаголов: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Повтори эти:</p>
          <ul class="word-list">${missed.map((m) => `<li><b>${esc(m.inf)} – ${esc(m.prat)} – ${m.aux} ${esc(m.part)} ${sayButtons(`${m.inf}, ${m.prat}, ${m.aux} ${m.part}`, { small: true })}</b><span>${esc(m.ru)}</span></li>`).join('')}</ul>` : ''}
        ${verbTable(verbs)}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  draw();
}

/** Таблица всех глаголов по уровням */
export function verbTable(verbs) {
  return `
    <details class="art-sheet">
      <summary>📋 Таблица: все ${verbs.length} глаголов</summary>
      <p class="muted">ist — движение и перемена состояния; остальные — hat.</p>
      <div class="table-wrap"><table class="case-table verb-table">
        <thead><tr><th>инфинитив</th><th>Präteritum</th><th>Perfekt</th></tr></thead>
        <tbody>${verbs.map((v) => `<tr><td>${esc(v.inf)}<small>${esc(v.ru)} · ${v.level}</small></td><td>${esc(v.prat)}</td><td>${v.aux} ${esc(v.part)}</td></tr>`).join('')}</tbody>
      </table></div>
    </details>`;
}
