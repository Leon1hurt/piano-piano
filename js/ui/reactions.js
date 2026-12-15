// ============ Фразы-реакции: живые ответы в разговоре ============
// «Davvero?», «Che peccato!», «Echt?», «Schade!» — то, чем люди отвечают каждую минуту,
// но чего почти нет в учебниках. Список с озвучкой + тренировка «что ответишь?»:
// показываем ситуацию — выбираешь подходящую реакцию из четырёх.
// Фразы лежат прямо здесь: их немного, и так они работают без интернета сразу.
import { LANG } from '../lang.js';
import { logToday } from '../srs.js';
import { speak, sayButtons } from '../speech.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { shuffle } from '../exercises.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';
import { esc } from './util.js';

// [фраза, перевод, ситуация, в которой так отвечают]
const PHRASES = {
  it: [
    ['Che bello!', 'Как здорово!', 'Друг рассказывает: летом едет в отпуск на море.'],
    ['Davvero?', 'Правда?!', 'Тебе рассказывают новость, в которую трудно поверить.'],
    ['Che peccato!', 'Как жаль!', 'Подруга не сможет прийти к тебе на день рождения.'],
    ['Magari!', 'Если бы!', 'Тебя в шутку спрашивают: «Ты что, выиграл в лотерею?»'],
    ['Dai!', 'Ну давай!', 'Друг стесняется спеть в караоке — подбодри его.'],
    ['Meno male!', 'Слава богу!', 'Потерянный телефон нашёлся.'],
    ['Che schifo!', 'Какая гадость!', 'В тарелке с супом — муха.'],
    ['Boh.', 'Без понятия.', 'Тебя спрашивают, где ключи, а ты не знаешь.'],
    ['Figurati!', 'Да не за что!', 'Тебе говорят: «Grazie mille per l’aiuto!»'],
    ['Mamma mia!', 'Боже мой!', 'Счёт в ресторане оказался огромным.'],
    ['Che figata!', 'Круто! (разг.)', 'Друг показывает новый мотоцикл.'],
    ['Non ci credo!', 'Не верю!', 'Твоя команда выиграла 5:0 у чемпиона.'],
    ['In bocca al lupo!', 'Ни пуха ни пера!', 'Друг идёт на экзамен.'],
    ['Auguri!', 'Поздравляю!', 'У коллеги сегодня день рождения.'],
    ['Buon appetito!', 'Приятного аппетита!', 'Все садятся обедать.'],
    ['Salute!', 'Будь здоров!', 'Кто-то рядом чихнул.'],
    ['Cin cin!', 'Будем! (тост)', 'Все поднимают бокалы.'],
    ['Non fa niente.', 'Ничего страшного.', 'Тебе случайно наступили на ногу и извинились.'],
    ['Basta!', 'Хватит!', 'Тебя слишком долго дразнят.'],
    ['Va bene.', 'Хорошо, договорились.', 'Предлагают встретиться завтра в восемь.'],
    ['Che noia!', 'Какая скука!', 'Фильм уже час, и ничего не происходит.'],
    ['Dipende.', 'Смотря как.', 'Спрашивают: «Придёшь завтра?» — а ты ещё не знаешь.'],
    ['Certo!', 'Конечно!', '«Пойдёшь с нами в кино?» — ты очень хочешь.'],
    ['Ma dai, scherzi?', 'Да ладно, шутишь?', 'Говорят, что кофе в баре теперь стоит 10 евро.'],
  ],
  de: [
    ['Toll!', 'Здорово!', 'Друг рассказывает: летом едет в отпуск на море.'],
    ['Echt?', 'Правда?!', 'Тебе рассказывают новость, в которую трудно поверить.'],
    ['Schade!', 'Жаль!', 'Подруга не сможет прийти к тебе на день рождения.'],
    ['Schön wär’s!', 'Если бы!', 'Тебя в шутку спрашивают: «Hast du im Lotto gewonnen?»'],
    ['Komm schon!', 'Ну давай!', 'Друг стесняется спеть в караоке — подбодри его.'],
    ['Zum Glück!', 'К счастью!', 'Потерянный телефон нашёлся.'],
    ['Igitt!', 'Фу, гадость!', 'В тарелке с супом — муха.'],
    ['Keine Ahnung.', 'Без понятия.', 'Тебя спрашивают, где ключи, а ты не знаешь.'],
    ['Gern geschehen!', 'Не за что!', 'Тебе говорят: «Vielen Dank für die Hilfe!»'],
    ['Ach du meine Güte!', 'Боже мой!', 'Счёт в ресторане оказался огромным.'],
    ['Krass!', 'Ого, круто! (разг.)', 'Друг показывает новый мотоцикл.'],
    ['Das gibt’s doch nicht!', 'Не может быть!', 'Твоя команда выиграла 5:0 у чемпиона.'],
    ['Toi, toi, toi!', 'Ни пуха ни пера!', 'Друг идёт на экзамен.'],
    ['Herzlichen Glückwunsch!', 'Поздравляю!', 'У коллеги сегодня день рождения.'],
    ['Guten Appetit!', 'Приятного аппетита!', 'Все садятся обедать.'],
    ['Gesundheit!', 'Будь здоров!', 'Кто-то рядом чихнул.'],
    ['Prost!', 'Будем! (тост)', 'Все поднимают бокалы.'],
    ['Macht nichts.', 'Ничего страшного.', 'Тебе случайно наступили на ногу и извинились.'],
    ['Jetzt reicht’s!', 'Хватит!', 'Тебя слишком долго дразнят.'],
    ['Alles klar.', 'Хорошо, договорились.', 'Предлагают встретиться завтра в восемь.'],
    ['Wie langweilig!', 'Какая скука!', 'Фильм уже час, и ничего не происходит.'],
    ['Kommt drauf an.', 'Смотря как.', 'Спрашивают: «Kommst du morgen?» — а ты ещё не знаешь.'],
    ['Na klar!', 'Конечно!', '«Kommst du mit ins Kino?» — ты очень хочешь.'],
    ['Das ist nicht dein Ernst!', 'Ты же не серьёзно!', 'Говорят, что кофе в кафе теперь стоит 10 евро.'],
  ],
};

const list = () => PHRASES[LANG.code] || PHRASES.it;

/** Экран: список фраз с озвучкой и кнопка тренировки */
export function renderReactions(el, { close }) {
  el.innerHTML = `
    <div class="lesson-top"><button class="icon-btn" id="close" aria-label="Закрыть">✕</button></div>
    <section class="card hero">
      <div class="big">💬</div>
      <h2>Фразы-реакции</h2>
      <p>Короткие живые ответы: ими реагируют в разговоре постоянно — а в учебниках их почти нет.</p>
      <button class="btn" id="train">Что ответишь? · 12 ситуаций</button>
    </section>
    <section class="card">
      <ul class="word-list reactions-list">
        ${list().map(([p, ru, when]) => `
          <li><b lang="${LANG.code}">${esc(p)} ${sayButtons(p, { small: true })}</b>
            <span>${esc(ru)}</span><small class="muted">${esc(when)}</small></li>`).join('')}
      </ul>
    </section>`;
  el.querySelector('#close').onclick = close;
  el.querySelector('#train').onclick = () => drill(el, { close, back: () => renderReactions(el, { close }) });
}

function drill(el, { close, back }) {
  const all = list();
  const queue = shuffle(all).slice(0, 12);
  const total = queue.length;
  let i = 0;
  let right = 0;

  function draw() {
    if (i >= total) return finish();
    const [phrase, , when] = queue[i];
    const wrong = shuffle(all.filter((x) => x[0] !== phrase)).slice(0, 3);
    const opts = shuffle([queue[i], ...wrong]);
    el.innerHTML = `
      ${header(i / total, null)}
      <p class="lesson-hint">💬 Фразы-реакции · ${i + 1} из ${total}</p>
      <div class="exercise">
        <p class="ex-task">Что ответишь?</p>
        <p class="reaction-when">${esc(when)}</p>
        <div class="options">
          ${opts.map(([p, ru]) => `<button class="option" data-p="${esc(p)}"><b lang="${LANG.code}">${esc(p)}</b><small>${esc(ru)}</small></button>`).join('')}
        </div>
      </div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm('Закончить тренировку?')) close();
    };
    el.querySelectorAll('.option').forEach((b) => (b.onclick = () => answer(b, phrase)));
  }

  function answer(btn, phrase) {
    const ok = btn.dataset.p === phrase;
    el.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.p === phrase) b.classList.add('right');
    });
    if (!ok) btn.classList.add('wrong');
    if (ok) {
      right++;
      logToday('translated');
      playCorrect();
    } else playWrong();
    speak(phrase);
    i++;
    el.querySelector('.bar > div').style.width = `${(i / total) * 100}%`;
    const [, ru] = queue[i - 1];
    showFeedback(
      el.querySelector('#feedback'),
      ok,
      { correctHtml: `${esc(phrase)} — ${esc(ru)}`, label: 'Здесь подходит', say: phrase, title: ok ? undefined : 'Не совсем 😕' },
      { onNext: draw }
    );
  }

  function finish() {
    playFinish();
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">💬</div>
        <h2>Готово: ${right} из ${total}</h2>
        <p>${right >= 10 ? `${LANG.cheer.bravo}! Теперь говори так в разговоре — звучит очень живо.` : 'Пролистай список фраз ещё раз и попробуй снова.'}</p>
        <button class="btn" id="again">К списку фраз</button>
        <button class="link-btn" id="done">Готово</button>
      </section>`;
    el.querySelector('#again').onclick = back;
    el.querySelector('#done').onclick = close;
  }

  draw();
}
