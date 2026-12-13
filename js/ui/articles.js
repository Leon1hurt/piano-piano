// ============ Тренажёр артиклей der / die / das (только немецкий) ============
// Слово появляется без артикля → выбираешь der, die или das.
// Слова — существительные из пройденных уроков и моих слов (кроме тех, что только во мн. ч.).
// После ответа — подсказка, по которой род можно было угадать:
//   правило   — окончание, которое почти всегда даёт этот род (-ung → die, -chen → das);
//   обычно    — частая тенденция (-e → чаще die), и тогда же видно исключения (der Käse);
//   сложное слово — род по последней части (das Schlafzimmer ← das Zimmer).
// Жизней нет. Ошибся — слово вернётся в конце. Оценка — по первой попытке.
import { sayButtons } from '../speech.js';
import { logToday } from '../srs.js';
import { noteAnswer } from '../weak.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { learnedWords } from './practice.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc, genderHTML } from './util.js';

const ARTS = ['der', 'die', 'das'];
const NOUN = /^(der|die|das) ([A-ZÄÖÜ][\wäöüßÄÖÜ-]*)$/;

// Надёжные окончания: исключений почти нет
const RULES = [
  ['ung', 'die', 'die Wohnung, die Zeitung'],
  ['heit', 'die', 'die Gesundheit'],
  ['keit', 'die', 'die Sehenswürdigkeit'],
  ['schaft', 'die', 'die Freundschaft'],
  ['ion', 'die', 'die Information'],
  ['tät', 'die', 'die Universität'],
  ['ik', 'die', 'die Musik'],
  ['ie', 'die', 'die Familie'],
  ['chen', 'das', 'das Brötchen, das Mädchen'],
  ['lein', 'das', 'das Fräulein'],
  ['um', 'das', 'das Museum, das Zentrum'],
  ['ment', 'das', 'das Instrument'],
  ['ling', 'der', 'der Frühling'],
  ['ismus', 'der', 'der Tourismus'],
  ['eur', 'der', 'der Ingenieur'],
  ['ist', 'der', 'der Tourist, der Polizist'],
];
// Дни недели, месяцы, времена года, погода — der
const MASC = /^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Frühling|Sommer|Herbst|Winter|Regen|Schnee|Wind|Nebel)$/;
// Тенденции: чаще так, но бывают исключения
const OFTEN = [
  ['e', 'die', 'слова на -e чаще всего die (die Tasche, die Lampe)'],
  ['o', 'das', 'слова на -o чаще всего das (das Auto, das Kino)'],
];

/** Подсказка к слову: почему такой род (или что это исключение). '' — если правила нет */
export function articleHint(art, noun, nouns = []) {
  if (MASC.test(noun)) return '💡 Правило: дни недели, месяцы, времена года и погода — der.';
  // «-chen» есть и в der Kuchen — поэтому правило только если оно совпало с правильным артиклем
  const rule = RULES.find(([end]) => noun.endsWith(end) && noun.length > end.length + 1);
  if (rule && rule[1] === art) return `💡 Правило: -${rule[0]} → всегда ${rule[1]} (${rule[2]}).`;
  if (art === 'die' && isWoman(noun, nouns)) return '💡 Правило: -in у женщин — всегда die (der Lehrer → die Lehrerin).';
  // Сложное слово: род по последней части (Schlaf|zimmer ← das Zimmer)
  const tail = nouns
    .filter((n) => n.noun.length >= 3 && noun.length - n.noun.length >= 3 && noun.endsWith(n.noun.toLowerCase()) && n.art === art)
    .sort((a, b) => b.noun.length - a.noun.length)[0];
  if (tail) {
    const head = noun.slice(0, noun.length - tail.noun.length);
    return `💡 Сложное слово — род по последней части: ${head}|${tail.noun.toLowerCase()} ← ${tail.art} ${tail.noun}.`;
  }
  if (noun.startsWith('Ge') && art === 'das') return '💡 Слова на Ge- часто das (das Geschenk, das Gemüse).';
  // -ee (Kaffee, Tee) — ударное, к правилу про -e не относится
  const often = OFTEN.find(([end]) => noun.endsWith(end) && !noun.endsWith('ee'));
  if (!often) return '';
  const text = often[2][0].toUpperCase() + often[2].slice(1);
  return often[1] === art ? `💡 ${text}.` : `⚠️ Исключение: ${often[2]}, а это ${art} ${noun}.`;
}

/** Женщина на -in: есть пара в мужском роде (Lehrer → Lehrerin, Arzt → Ärztin) */
function isWoman(noun, nouns) {
  if (!noun.endsWith('in')) return false;
  const base = noun.slice(0, -2);
  const plain = base.replace(/[äöü]/, (c) => ({ ä: 'a', ö: 'o', ü: 'u' })[c]);
  return nouns.some((n) => n.art === 'der' && (n.noun === base || n.noun === plain));
}

/** Существительные для тренажёра: [{ art, noun, ru, it }] без повторов */
export async function articleNouns() {
  const seen = new Set();
  const out = [];
  for (const w of await learnedWords()) {
    if (/мн\. ?ч/.test(w.ru)) continue; // die Eltern — артикль мн. ч., а не род
    for (const part of String(w.it).split(' / ')) {
      const m = NOUN.exec(part.trim());
      if (!m || seen.has(m[2])) continue;
      seen.add(m[2]);
      out.push({ art: m[1], noun: m[2], ru: w.ru, it: part.trim() });
    }
  }
  return out;
}

/** Сколько слов есть для тренажёра (для карточки во вкладке «Повтор») */
export async function articleCount() {
  return (await articleNouns()).length;
}

/**
 * count    — сколько слов за раз
 * close    — выйти посередине
 * finished — закончили, нажали «Продолжить»
 */
export async function renderArticles(el, { count = 15, close, finished = close }) {
  const nouns = await articleNouns();
  const queue = shuffle([...nouns]).slice(0, count);
  const total = queue.length;
  const tried = new Set();
  const missed = [];
  let done = 0;
  let firstTry = 0;

  function draw() {
    if (!queue.length) return finish();
    const item = queue[0];
    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">🎨 Артикли · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">der, die или das?</p>
        <div class="ex-prompt art-noun">${esc(item.noun)}</div>
        <p class="art-ru">${esc(item.ru)}</p>
        <div class="art-buttons">
          ${ARTS.map((a, i) => `<button class="option art-btn art-${a}" data-a="${a}">${a}</button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку артиклей?')) close();
    };
    el.querySelectorAll('.art-btn').forEach((btn) => {
      btn.onclick = () => answer(item, btn);
    });
  }

  function answer(item, btn) {
    const ok = btn.dataset.a === item.art;
    noteAnswer('article', ok, '');
    el.querySelectorAll('.art-btn').forEach((b) => {
      b.disabled = true;
      if (b.dataset.a === item.art) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    queue.shift();
    const first = !tried.has(item);
    tried.add(item);
    if (ok) {
      done++;
      if (first) firstTry++;
      logToday('articles');
      playCorrect();
    } else {
      if (first) missed.push(item);
      playWrong();
      queue.push(item); // ещё раз в конце
    }
    el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
    showFeedback(
      el.querySelector('#feedback'),
      ok,
      { correctHtml: genderHTML(item.it, item.ru), label: ok ? 'Слово' : 'Правильно', note: articleHint(item.art, item.noun, nouns), say: item.it },
      { onNext: draw }
    );
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🎨</div>
        <h2>Артикли: готово!</h2>
        <p>Слов: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Повтори эти:</p>
          <ul class="word-list">${missed.map((m) => `<li><b>${genderHTML(m.it, m.ru)} ${sayButtons(m.it, { small: true })}</b><span>${esc(m.ru)}</span></li>`).join('')}</ul>` : ''}
        ${cheatSheet()}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  if (!total) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">🎨</div>
        <h2>Пока мало слов</h2>
        <p>Пройди пару уроков — существительные из них появятся в тренажёре.</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }
  draw();
}

/** Шпаргалка: как угадать род по слову */
function cheatSheet() {
  return `
    <details class="art-sheet">
      <summary>📋 Шпаргалка: как угадать род</summary>
      <ul>
        <li><b class="g-f">die</b>: -ung, -heit, -keit, -schaft, -ion, -tät, -ik, -ie; женщины на -in. Почти все на -e.</li>
        <li><b class="g-n">das</b>: -chen, -lein (уменьшительные), -um, -ment. Часто Ge-, на -o.</li>
        <li><b class="g-m">der</b>: дни, месяцы, времена года, погода; -ling, -ismus, -ist, -eur; мужчины.</li>
        <li>Сложное слово — род по <b>последней</b> части: das Schlafzimmer ← das Zimmer.</li>
        <li>Остальное — запоминай вместе с артиклем и цветом.</li>
      </ul>
    </details>`;
}
