// ============ Тренажёр падежей (только немецкий) ============
// Предложение с пропуском перед существительным → выбираешь артикль в нужном падеже:
//   Ich denke an ___ Hund.  →  den  (an + Akkusativ: der → den)
// Слово подсвечено цветом рода (как везде в приложении), так что тренируется именно падеж.
// Предложения подобраны так, чтобы подходить к любому существительному: «думаю о…», «говорим о…».
// Слова — существительные из пройденных уроков. Мужские на -e, -ent, -ist и т. п. пропускаем:
// у них свои окончания (den Kollegen), это отдельная тема.
// Жизней нет. Ошибся — предложение вернётся в конце. Оценка — по первой попытке.
import { sayButtons } from '../speech.js';
import { logToday } from '../srs.js';
import { noteAnswer } from '../weak.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { articleNouns } from './articles.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc } from './util.js';

const G = { der: 'm', die: 'f', das: 'n' };

// Формы артикля: [падеж][род]
const FORMS = {
  def: {
    nom: { m: 'der', f: 'die', n: 'das' },
    akk: { m: 'den', f: 'die', n: 'das' },
    dat: { m: 'dem', f: 'der', n: 'dem' },
  },
  indef: {
    nom: { m: 'ein', f: 'eine', n: 'ein' },
    akk: { m: 'einen', f: 'eine', n: 'ein' },
    dat: { m: 'einem', f: 'einer', n: 'einem' },
  },
};
const OPTIONS = { def: ['der', 'die', 'das', 'den', 'dem'], indef: ['ein', 'eine', 'einen', 'einem', 'einer'] };
const CASE_NAME = { nom: 'Nominativ', akk: 'Akkusativ', dat: 'Dativ' };

// Предложения: de с ___ на месте артикля, ru с … на месте слова, why — почему этот падеж
const SENTENCES = [
  { kind: 'def', cas: 'nom', de: 'Wo ist ___ {N}?', ru: 'Где …?', why: 'Кто? Что? — подлежащее стоит в Nominativ: артикль как в словаре.' },
  { kind: 'def', cas: 'nom', de: '___ {N} ist wichtig.', ru: '… — это важно.', why: 'Подлежащее (кто? что? важно) — Nominativ: артикль как в словаре.' },
  { kind: 'indef', cas: 'nom', de: 'Hier ist ___ {N}.', ru: 'Вот …', why: 'Подлежащее — Nominativ: ein, eine, ein.' },
  { kind: 'def', cas: 'akk', de: 'Ich denke an ___ {N}.', ru: 'Я думаю о …', why: 'denken an + Akkusativ.' },
  { kind: 'def', cas: 'akk', de: 'Ich suche ___ {N}.', ru: 'Я ищу …', why: 'suchen (кого? что?) — прямое дополнение, Akkusativ.' },
  { kind: 'def', cas: 'akk', de: 'Ich mag ___ {N}.', ru: 'Мне нравится …', why: 'mögen (кого? что?) — прямое дополнение, Akkusativ.' },
  { kind: 'indef', cas: 'akk', de: 'Ich brauche ___ {N}.', ru: 'Мне нужен (нужна, нужно) …', why: 'brauchen (кого? что?) — прямое дополнение, Akkusativ.' },
  { kind: 'def', cas: 'dat', de: 'Wir sprechen von ___ {N}.', ru: 'Мы говорим о …', why: 'von + Dativ — всегда.' },
  { kind: 'def', cas: 'dat', de: 'Was machst du mit ___ {N}?', ru: 'Что ты делаешь с …?', why: 'mit + Dativ — всегда.' },
  { kind: 'indef', cas: 'dat', de: 'Ich träume von ___ {N}.', ru: 'Я мечтаю о …', why: 'von + Dativ — всегда.' },
];

// Как меняется артикль в падеже — подсказка после ответа
const RULE = {
  nom: { def: 'der, die, das', indef: 'ein, eine, ein' },
  akk: { def: 'меняется только мужской род: der → den', indef: 'меняется только мужской род: ein → einen' },
  dat: { def: 'der/das → dem, die → der', indef: 'ein → einem, eine → einer' },
};

// Мужские слова со своими окончаниями (n-склонение: den Kollegen, dem Herrn) — пропускаем
const WEAK = /^(Herr|Mensch|Nachbar|Bauer|Held|Prinz|Bär|Fotograf|Architekt|Automat|Soldat|Kandidat|Diplomat|Pilot|Planet|Elefant|Kunde|Junge|Name|Gedanke|Buchstabe|Glaube|Friede|Wille)$/;
// Обычные слова с такими окончаниями: der Kaffee, der Käse, der Cent → den Kaffee, den Käse, den Cent
const NORMAL = /^(Käse|Cent|Moment|Kontinent|Advent|Akzent|Zement)$/;
const isWeak = (art, noun) => art === 'der' && !NORMAL.test(noun) && (WEAK.test(noun) || /([^e]e|ent|ant|ist|oge|graf)$/.test(noun));

/** Существительные для тренажёра: как в тренажёре артиклей, без n-склонения */
export async function caseNouns() {
  return (await articleNouns()).filter((n) => !isWeak(n.art, n.noun));
}

export async function caseCount() {
  return (await caseNouns()).length;
}

/** Одно задание: слово + предложение */
function makeItem(noun, s) {
  const g = G[noun.art];
  const answer = FORMS[s.kind][s.cas][g];
  const [before, after] = s.de.replace('{N}', noun.noun).split('___');
  return { noun, s, g, answer, before, after, full: `${before}${answer}${after}`.replace(/^(\w)/, (c) => c.toUpperCase()) };
}

/**
 * count    — сколько предложений за раз
 * close    — выйти посередине
 * finished — закончили, нажали «Продолжить»
 */
export async function renderCases(el, { count = 15, close, finished = close }) {
  const nouns = shuffle(await caseNouns()).slice(0, count);
  // Падежи по кругу, чтобы встретились все три
  const bycase = { nom: [], akk: [], dat: [] };
  for (const s of SENTENCES) bycase[s.cas].push(s);
  const order = ['akk', 'dat', 'nom'];
  const queue = nouns.map((n, i) => {
    const list = bycase[order[i % 3]];
    return makeItem(n, list[Math.floor(Math.random() * list.length)]);
  });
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
      <p class="lesson-hint">🧩 Падежи · осталось ${queue.length}</p>
      <div class="exercise">
        <p class="ex-task">Вставь артикль</p>
        <div class="ex-prompt gap-q">${esc(item.before)}<span class="blank" id="blank">?</span>${esc(item.after).replace(esc(item.noun.noun), `<span class="g-${item.g}">${esc(item.noun.noun)}</span>`)}</div>
        <p class="gap-ru">${esc(item.s.ru)} <small class="muted">(${esc(item.noun.ru)})</small></p>
        <div class="options case-options">
          ${OPTIONS[item.s.kind].map((o) => `<button class="option" data-a="${o}">${o}</button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку падежей?')) close();
    };
    el.querySelectorAll('.option').forEach((btn) => {
      btn.onclick = () => answer(item, btn);
    });
  }

  function answer(item, btn) {
    const ok = btn.dataset.a === item.answer;
    noteAnswer('case', ok, '');
    el.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.a === item.answer) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    const blank = el.querySelector('#blank');
    blank.textContent = item.answer;
    blank.classList.add(ok ? 'right' : 'wrong');
    queue.shift();
    const first = !tried.has(item);
    tried.add(item);
    if (ok) {
      done++;
      if (first) firstTry++;
      logToday('cases');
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
      {
        correct: item.full,
        label: ok ? 'Фраза' : 'Правильно',
        note: `💡 ${CASE_NAME[item.s.cas]}. ${item.s.why} ${capitalize(RULE[item.s.cas][item.s.kind])}. (${item.noun.it})`,
        say: item.full,
      },
      { onNext: draw }
    );
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">🧩</div>
        <h2>Падежи: готово!</h2>
        <p>Предложений: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        ${missed.length ? `<p class="muted" style="margin-top:10px">Повтори эти:</p>
          <ul class="word-list">${missed.map((m) => `<li><b>${esc(m.full)} ${sayButtons(m.full, { small: true })}</b><span>${CASE_NAME[m.s.cas]}</span></li>`).join('')}</ul>` : ''}
        ${caseTable()}
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  if (!total) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">🧩</div>
        <h2>Пока мало слов</h2>
        <p>Пройди пару уроков — существительные из них появятся в тренажёре.</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }
  draw();
}

const capitalize = (t) => t[0].toUpperCase() + t.slice(1);

/** Шпаргалка: таблица артиклей по падежам */
function caseTable() {
  const row = (cas) => `<tr><th>${CASE_NAME[cas]}</th>${['m', 'f', 'n'].map((g) => `<td class="g-${g}">${FORMS.def[cas][g]} · ${FORMS.indef[cas][g]}</td>`).join('')}</tr>`;
  return `
    <details class="art-sheet" open>
      <summary>📋 Шпаргалка: артикли по падежам</summary>
      <div class="table-wrap"><table class="case-table">
        <thead><tr><th></th><th class="g-m">муж.</th><th class="g-f">жен.</th><th class="g-n">ср.</th></tr></thead>
        <tbody>${row('nom')}${row('akk')}${row('dat')}</tbody>
      </table></div>
      <ul>
        <li><b>Akkusativ</b> — кого? что? (прямое дополнение) и после an (думать о), für, ohne, durch.</li>
        <li><b>Dativ</b> — кому? и всегда после mit, von, bei, nach, zu, aus, seit.</li>
      </ul>
    </details>`;
}
