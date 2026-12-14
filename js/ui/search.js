// ============ Поиск по словам ============
// Ищет по всем темам курса и моим словам — в обе стороны: «Haus» или «дом».
// Регистр, ударения и умлауты не важны: «schon» найдёт и schön, «е» найдёт и «ё».
// Невыученное слово можно сразу добавить в повторение, тему — открыть.
import { loadCourse, topicStatus } from '../content.js';
import { myWords, MY } from '../mywords.js';
import { data } from '../storage.js';
import { addNewWords, logToday } from '../srs.js';
import { stripAccents } from '../check.js';
import { sayButtons } from '../speech.js';
import { LANG } from '../lang.js';
import { esc, genderHTML } from './util.js';

const LIMIT = 40;

/** Ключ для сравнения: без регистра, ударений, умлаутов, ё → е, без артикля в начале */
function key(text) {
  return stripAccents(String(text).toLowerCase())
    .replace(/ё/g, 'е')
    .replace(/[.,!?¿¡…;:«»"()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const ARTICLE = /^(der|die|das|il|lo|la|l'|i|gli|le|un|uno|una|un') ?/;

/** Все слова: [{ w, topic|null, mine }] — один раз на открытие экрана */
async function allWords() {
  const course = await loadCourse();
  const out = [];
  for (const t of course.topics) for (const w of t.words) out.push({ w, topic: t });
  for (const w of myWords()) out.push({ w, topic: null });
  return out.map((x) => ({ ...x, kit: key(x.w.it), bare: key(x.w.it).replace(ARTICLE, ''), kru: key(x.w.ru), kex: key(`${x.w.ex || ''} ${x.w.exRu || ''}`) }));
}

/** Поиск: сначала точное совпадение слова, потом начало, потом где-то внутри, потом в примерах */
export function find(words, query) {
  const q = key(query);
  if (q.length < 2) return [];
  const score = (x) => {
    if (x.bare === q || x.kit === q || x.kru === q || x.kru.split(/[,;] ?/).includes(q)) return 0;
    if (x.bare.startsWith(q) || x.kit.startsWith(q) || x.kru.startsWith(q)) return 1;
    if (x.kit.includes(q) || x.kru.includes(q)) return 2;
    if (x.kex.includes(q)) return 3;
    return -1;
  };
  return words
    .map((x) => ({ ...x, s: score(x) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.kit.length - b.kit.length)
    .slice(0, LIMIT);
}

/**
 * back      — вернуться
 * openTopic — открыть тему (id)
 */
export async function renderSearch(el, { back, openTopic }) {
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card">
      <h2>🔍 Поиск по словам</h2>
      <input class="search-input" id="q" type="search" placeholder="Например: дом или ${LANG.code === 'de' ? 'Haus' : 'casa'}" autocomplete="off" autocapitalize="off" spellcheck="false">
      <p class="muted" id="count">Ищу во всех темах курса и в моих словах.</p>
    </section>
    <div id="results"></div>`;
  el.querySelector('#back').onclick = back;
  const input = el.querySelector('#q');
  const results = el.querySelector('#results');
  const count = el.querySelector('#count');
  const words = await allWords();
  input.focus();

  function status(x) {
    const id = x.topic ? x.topic.id : MY;
    const card = data().srs[`${id}|${x.w.it}`];
    if (card) return { cls: 'in', text: '🔁 в повторении' };
    if (!x.topic) return { cls: 'in', text: '✍️ моё слово' };
    return topicStatus(x.topic) === 'locked' ? { cls: 'locked', text: '🔒 тема впереди' } : { cls: 'new', text: '✨ ещё не выучено' };
  }

  function draw() {
    const found = find(words, input.value);
    if (key(input.value).length < 2) {
      results.innerHTML = '';
      count.textContent = `Ищу во всех темах курса и в моих словах: ${words.length}.`;
      return;
    }
    count.textContent = found.length ? `Найдено: ${found.length}${found.length === LIMIT ? '+' : ''}` : 'Ничего не нашлось. Попробуй короче или по-другому.';
    results.innerHTML = found.map((x, i) => {
      const st = status(x);
      return `
        <section class="card search-hit">
          <div class="row-between">
            <b class="hit-word">${genderHTML(x.w.it, x.w.ru)}</b>
            ${sayButtons(x.w.it, { small: true })}
          </div>
          <p class="hit-ru">${esc(x.w.ru)}</p>
          ${x.w.ex ? `<p class="hit-ex">${esc(x.w.ex)}<br><small>${esc(x.w.exRu || '')}</small></p>` : ''}
          <div class="hit-foot">
            <span class="hit-status ${st.cls}">${st.text}</span>
            ${x.topic ? `<button class="link-btn" data-topic="${esc(x.topic.id)}">${x.topic.emoji} ${esc(x.topic.title)} · ${x.topic.level}</button>` : ''}
          </div>
          ${st.cls === 'new' || st.cls === 'locked' ? `<button class="btn small" data-add="${i}">+ В повторение</button>` : ''}
        </section>`;
    }).join('');
    results.querySelectorAll('[data-topic]').forEach((b) => (b.onclick = () => openTopic(b.dataset.topic)));
    results.querySelectorAll('[data-add]').forEach((b) => {
      b.onclick = () => {
        const x = found[+b.dataset.add];
        if (addNewWords(x.topic.id, [x.w])) logToday('learned');
        draw();
      };
    });
  }

  let timer = 0;
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(draw, 150);
  };
}
