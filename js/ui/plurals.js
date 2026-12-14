// ============ Тренажёр множественного числа (только немецкий) ============
// Показываем слово в единственном числе → выбираешь форму множественного из 4:
//   der Tisch → die Tische / die Tischer / die Tischen / die Tisch
// Неправильные варианты строятся по тем же правилам, по которым немцы образуют мн. ч.
// (-e, -er, -(e)n, -s, без окончания, с умлаутом), так что выглядят правдоподобно.
// После ответа — правило, если слово ему подчиняется. Формы — data/de/plurals.json.
// Жизней нет. Ошибся — слово вернётся в конце. Оценка — по первой попытке.
import { sayButtons } from '../speech.js';
import { logToday } from '../srs.js';
import { noteAnswer } from '../weak.js';
import { getData } from '../lang.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { articleNouns } from './articles.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc, genderHTML } from './util.js';

let cache = null;
async function plurals() {
  cache ??= (await getData('plurals.json')).plural;
  return cache;
}

/** Слова для тренажёра: [{ art, noun, ru, it, pl }] — только те, у которых есть мн. ч. */
export async function pluralNouns() {
  const pl = await plurals();
  return (await articleNouns()).filter((n) => pl[n.noun]).map((n) => ({ ...n, pl: pl[n.noun] }));
}

export async function pluralCount() {
  return (await pluralNouns()).length;
}

// ---------- Варианты ответа ----------
const UML = { a: 'ä', o: 'ö', u: 'ü', au: 'äu', A: 'Ä', O: 'Ö', U: 'Ü', Au: 'Äu' };

/** Умлаут в последнем ударном слоге: Haus → Häus, Vater → Väter, Bahnhof → Bahnhöf. '' — если нельзя */
export function umlaut(w) {
  const groups = [...w.matchAll(/[aeiouäöüAEIOUÄÖÜ]+/g)];
  // Безударный последний слог (-er, -el, -en, -e) пропускаем: Vater → Väter, Apfel → Äpfel
  let g = groups[groups.length - 1];
  if (groups.length > 1 && /(er|el|en|e)$/.test(w) && g[0] === 'e') g = groups[groups.length - 2];
  if (!g || !UML[g[0]]) return '';
  return w.slice(0, g.index) + UML[g[0]] + w.slice(g.index + g[0].length);
}

/** Все правдоподобные формы мн. ч. для слова (без повторов) */
function candidates(noun) {
  const u = umlaut(noun);
  const endsE = /e$/.test(noun);
  const list = [
    noun,
    `${noun}e`,
    endsE ? `${noun}n` : `${noun}en`,
    `${noun}er`,
    `${noun}s`,
    noun.endsWith('in') ? `${noun}nen` : '',
    u, u && `${u}e`, u && `${u}er`,
  ];
  return [...new Set(list.filter(Boolean))];
}

function optionsFor(item) {
  const wrong = shuffle(candidates(item.noun).filter((x) => x !== item.pl)).slice(0, 3);
  return shuffle([item.pl, ...wrong]);
}

// ---------- Подсказка: какому правилу подчиняется слово ----------
export function pluralHint(art, noun, pl) {
  const u = umlaut(noun);
  if (noun.endsWith('in') && pl === `${noun}nen`) return '💡 Правило: женщины на -in → -innen (die Lehrerin → die Lehrerinnen).';
  if (/(ung|heit|keit|schaft|ion|tät)$/.test(noun)) return '💡 Правило: -ung, -heit, -keit, -schaft, -ion, -tät → всегда -en (die Zeitung → die Zeitungen).';
  if (pl === `${noun}s`) return '💡 Правило: заимствованные слова и слова на -a, -i, -o, -u, -y → -s (das Auto → die Autos, das Handy → die Handys).';
  if (art === 'die' && (pl === `${noun}n` || pl === `${noun}en`)) return '💡 Правило: почти все слова женского рода → -(e)n (die Lampe → die Lampen, die Uhr → die Uhren).';
  if (art !== 'die' && /(er|el|en|chen|lein)$/.test(noun) && (pl === noun || pl === u)) {
    return `💡 Правило: der/das на -er, -el, -en, -chen не получают окончания${pl === u ? ', но часто получают умлаут (der Vater → die Väter)' : ' (das Zimmer → die Zimmer)'}.`;
  }
  if (art === 'der' && (pl === `${noun}e` || pl === `${u}e`)) return `💡 Чаще всего: мужской род → -e${pl === `${u}e` ? ', часто с умлаутом (der Stuhl → die Stühle)' : ' (der Tisch → die Tische)'}.`;
  if (art === 'das' && (pl === `${noun}er` || pl === `${u}er`)) return '💡 Часто: короткие слова среднего рода → -er с умлаутом (das Buch → die Bücher, das Kind → die Kinder).';
  if (art === 'das' && pl === `${noun}e`) return '💡 Часто: среднего рода → -e (das Jahr → die Jahre).';
  if (art === 'der' && (pl === `${noun}en` || pl === `${noun}n`)) return '💡 Мужской род на -e, -ent, -ist и некоторые другие → -(e)n (der Kollege → die Kollegen).';
  return '⚠️ Здесь правило не помогает — запоминай мн. ч. вместе со словом.';
}

/**
 * count    — сколько слов за раз
 * close    — выйти посередине
 * finished — закончили, нажали «Продолжить»
 */
export async function renderPlurals(el, { count = 15, close, finished = close }) {
  const nouns = await pluralNouns();
  const queue = shuffle([...nouns]).slice(0, count);
  const total = queue.length;
  const tried = new Set();
  const missed = [];
  let done = 0;
  let firstTry = 0;

  function draw() {
    if (!queue.length) return finish();
    const item = queue[0];
    const opts = optionsFor(item);
    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">📚 Множественное число · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">Как будет во множественном числе?</p>
        <div class="ex-prompt art-noun">${genderHTML(item.it, item.ru)}</div>
        <p class="art-ru">${esc(item.ru)}</p>
        <div class="options">
          ${opts.map((o) => `<button class="option" data-a="${esc(o)}">die ${esc(o)}</button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку множественного числа?')) close();
    };
    el.querySelectorAll('.option').forEach((btn) => {
      btn.onclick = () => answer(item, btn);
    });
  }

  function answer(item, btn) {
    const ok = btn.dataset.a === item.pl;
    noteAnswer('plural', ok, '');
    el.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.a === item.pl) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    queue.shift();
    const first = !tried.has(item);
    tried.add(item);
    if (ok) {
      done++;
      if (first) firstTry++;
      logToday('plurals');
      playCorrect();
    } else {
      if (first) missed.push(item);
      playWrong();
      queue.push(item); // ещё раз в конце
    }
    el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
    const full = `die ${item.pl}`;
    showFeedback(
      el.querySelector('#feedback'),
      ok,
      { correct: `${item.it} → ${full}`, label: ok ? 'Слово' : 'Правильно', note: pluralHint(item.art, item.noun, item.pl), say: full },
      { onNext: draw }
    );
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">📚</div>
        <h2>Множественное число: готово!</h2>
        <p>Слов: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Повтори эти:</p>
          <ul class="word-list">${missed.map((m) => `<li><b>${genderHTML(m.it, m.ru)} → die ${esc(m.pl)} ${sayButtons(`die ${m.pl}`, { small: true })}</b><span>${esc(m.ru)}</span></li>`).join('')}</ul>` : ''}
        ${cheatSheet()}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  if (!total) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">📚</div>
        <h2>Пока мало слов</h2>
        <p>Пройди пару уроков — существительные из них появятся в тренажёре.</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }
  draw();
}

/** Шпаргалка: как образуется мн. ч. */
function cheatSheet() {
  return `
    <details class="art-sheet" open>
      <summary>📋 Шпаргалка: множественное число</summary>
      <ul>
        <li>Артикль во мн. ч. всегда <b class="g-pl">die</b>.</li>
        <li><b class="g-f">die</b> → почти всегда <b>-(e)n</b>: Lampe → Lampen, Zeitung → Zeitungen; -in → -innen.</li>
        <li><b class="g-m">der</b> → чаще <b>-e</b>, часто с умлаутом: Tisch → Tische, Stuhl → Stühle.</li>
        <li><b class="g-n">das</b> короткие → <b>-er</b> с умлаутом: Buch → Bücher, Haus → Häuser; другие → -e: Jahr → Jahre.</li>
        <li>der/das на <b>-er, -el, -en, -chen</b> → без окончания: Zimmer → Zimmer, Vater → Väter.</li>
        <li>Заимствованные и на -a, -i, -o, -u, -y → <b>-s</b>: Auto → Autos, Handy → Handys.</li>
      </ul>
    </details>`;
}
