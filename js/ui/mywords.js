// ============ Экран «Мои слова» ============
import { LANG, getData } from '../lang.js';
import { myWords, addMyWord, updateMyWord, removeMyWord } from '../mywords.js';
import { sayButtons } from '../speech.js';
import { esc, genderHTML } from './util.js';

const ACCENTS = LANG.accents.filter((c) => c !== "'");

export function renderMyWords(el, { back }) {
  let editing = null; // слово на изучаемом языке, которое сейчас редактируем
  let filter = '';

  function draw(message = '') {
    const list = myWords();
    const w = editing ? list.find((x) => x.it === editing) : null;
    const shown = filter
      ? list.filter((x) => `${x.it} ${x.ru}`.toLowerCase().includes(filter.toLowerCase()))
      : list;

    el.innerHTML = `
      <button class="back" id="back">← Назад</button>

      <section class="card">
        <h2>${w ? '✏️ Исправить слово' : '✍️ Новое слово'}</h2>
        <form id="form" class="word-form" autocomplete="off">
          <label class="field">${LANG.adv[0].toUpperCase() + LANG.adv.slice(1)}
            <input name="it" lang="${LANG.code}" autocapitalize="off" autocorrect="off" spellcheck="false"
                   placeholder="например: ${LANG.exampleWord}" value="${esc(w?.it)}" required>
          </label>
          <div class="accents">${ACCENTS.map((c) => `<button type="button" class="accent">${c}</button>`).join('')}</div>
          <label class="field">Перевод
            <input name="ru" placeholder="${LANG.exampleRu}" value="${esc(w?.ru)}" required>
          </label>
          <details class="more" ${w?.ex ? 'open' : ''}>
            <summary>+ Пример (необязательно)</summary>
            <label class="field">Пример ${LANG.adv}
              <input name="ex" lang="${LANG.code}" autocapitalize="sentences" placeholder="${LANG.exampleSentence}" value="${esc(w?.ex)}">
            </label>
            <label class="field">Перевод примера
              <input name="exRu" placeholder="Пойдём на пляж!" value="${esc(w?.exRu)}">
            </label>
          </details>
          ${message ? `<p class="form-msg">${esc(message)}</p>` : ''}
          <button class="btn" type="submit">${w ? 'Сохранить' : 'Добавить'}</button>
          ${w ? '<button class="btn secondary" type="button" id="cancel">Отмена</button>' : ''}
        </form>
        ${w ? '' : '<p class="muted" style="margin-top:12px">Слово сразу попадёт в повторение: первый раз — завтра.</p>'}
      </section>

      <section class="card">
        <div class="row-between"><h2>Мои слова <small class="muted">${list.length}</small></h2></div>
        ${list.length > 8 ? `<input class="search" id="search" type="search" placeholder="Поиск…" value="${esc(filter)}">` : ''}
        ${
          shown.length
            ? `<ul class="my-list">${shown.map((x) => `
                <li>
                  <div class="my-main">
                    <b>${genderHTML(x.it, x.ru)}</b> ${sayButtons(x.it, { small: true })}
                    <span>${esc(x.ru)}</span>
                    ${x.ex ? `<i>${esc(x.ex)}${x.exRu ? ` — ${esc(x.exRu)}` : ''}</i>` : ''}
                  </div>
                  <div class="my-actions">
                    <button class="icon-btn" data-edit="${esc(x.it)}" aria-label="Исправить">✏️</button>
                    <button class="icon-btn" data-del="${esc(x.it)}" aria-label="Удалить">🗑</button>
                  </div>
                </li>`).join('')}</ul>`
            : `<p>${list.length ? 'Ничего не найдено.' : 'Пока пусто. Добавь слово, которое встретил в песне, фильме или в поездке!'}</p>`
        }
      </section>`;

    el.querySelector('#back').onclick = back;
    const form = el.querySelector('#form');
    const itInput = form.elements.it;

    // Кнопки особых букв — в поле, где курсор (по умолчанию — само слово)
    let lastIt = itInput;
    [itInput, form.elements.ex].forEach((inp) => inp.addEventListener('focus', () => (lastIt = inp)));
    el.querySelectorAll('.accent').forEach((b) => {
      b.onpointerdown = (e) => e.preventDefault();
      b.onclick = () => {
        const inp = lastIt;
        const { selectionStart: s, selectionEnd: e, value } = inp;
        inp.value = value.slice(0, s ?? value.length) + b.textContent + value.slice(e ?? value.length);
        inp.focus();
        inp.setSelectionRange((s ?? value.length) + 1, (s ?? value.length) + 1);
      };
    });

    form.onsubmit = (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      try {
        if (editing) {
          updateMyWord(editing, values);
          editing = null;
          draw('Сохранено ✓');
        } else {
          const added = addMyWord(values);
          draw(`Добавлено: ${added.it} ✓`);
          el.querySelector('#form').elements.it.focus();
        }
      } catch (err) {
        // ошибку показываем, но введённое не стираем
        const p = form.querySelector('.form-msg') || form.insertBefore(document.createElement('p'), form.querySelector('.btn'));
        p.className = 'form-msg error';
        p.textContent = err.message;
      }
    };
    el.querySelector('#cancel')?.addEventListener('click', () => { editing = null; draw(); });

    el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => {
      editing = b.dataset.edit;
      draw();
      window.scrollTo(0, 0);
    }));
    el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
      if (confirm(`Удалить «${b.dataset.del}»? Прогресс повторения этого слова тоже удалится.`)) {
        removeMyWord(b.dataset.del);
        if (editing === b.dataset.del) editing = null;
        draw();
      }
    }));
    const search = el.querySelector('#search');
    if (search) {
      search.oninput = () => {
        filter = search.value;
        const pos = search.selectionStart;
        draw();
        const s2 = el.querySelector('#search');
        s2.focus();
        s2.setSelectionRange(pos, pos);
      };
    }
  }

  draw();
}
