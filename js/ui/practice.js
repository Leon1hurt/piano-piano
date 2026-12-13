// ============ Тренировки на фразах: аудирование, перевод и говорение ============
// Фразы берутся из уже пройденных уроков (примеры к словам) и из моих слов.
// Аудирование (mode 'listening'):
//   dictation — услышал фразу → написал её (основное, ~2/3 заданий);
//   hear      — услышал фразу → выбрал перевод (легче, ~1/3).
// Перевод (mode 'translation'):
//   translate — русская фраза → пишешь по-итальянски (~2/3);
//   build     — русская фраза → собираешь из слов (легче, ~1/3).
// Говорение (mode 'speaking'):
//   speak     — фраза → говоришь вслух (распознавание или запись себя).
// Всё звучит только по нажатию 🔊 / 🐢. Жизней нет. Ошибся — задание вернётся в конце.
import { LANG } from '../lang.js';
import { loadCourse } from '../content.js';
import { lessonsDone } from '../storage.js';
import { myWords } from '../mywords.js';
import { renderExercise, shuffle, canDictate, canBuild } from '../exercises.js';
import { logToday } from '../srs.js';
import { playCorrect, playWrong, playFinish } from '../sound.js';
import { showFeedback } from './feedback.js';
import { header } from './lesson.js';

/** Все слова, которые уже встречались в пройденных уроках (+ мои слова) */
export async function learnedWords() {
  const course = await loadCourse();
  const fromLessons = course.topics.flatMap((t) => t.lessons.slice(0, lessonsDone(t.id)).flat());
  return [...fromLessons, ...myWords()];
}

/** Фразы, пригодные для тренировок */
export async function phraseMaterial() {
  return (await learnedWords()).filter(canDictate);
}

/** Сколько фраз есть для тренировок (для карточек на экране) */
export async function phraseCount() {
  return (await phraseMaterial()).length;
}

const MODES = {
  listening: {
    icon: '🎧', title: 'Аудирование', log: 'listened',
    type: (i) => (i % 3 === 2 ? 'hear' : 'dictation'),
    done: 'Ухо привыкает постепенно — piano piano.',
  },
  translation: {
    icon: '✍️', title: 'Перевод', log: 'translated',
    type: (i, w) => (i % 3 === 2 && canBuild(w) ? 'build' : 'translate'),
    done: `Перевод — лучший способ заговорить. ${LANG.cheer.bravo}!`,
  },
  speaking: {
    icon: '🗣️', title: 'Говорение', log: 'spoken',
    type: () => 'speak',
    done: `Чем больше говоришь вслух, тем легче потом в разговоре. ${LANG.cheer.bravo}!`,
  },
};

/**
 * mode     — 'listening' или 'translation'
 * count    — сколько фраз
 * close    — выйти посередине
 * finished — тренировка окончена, нажали «Продолжить»
 */
export async function renderPractice(el, { mode = 'listening', count = 10, close, finished = close }) {
  const M = MODES[mode];
  const material = await phraseMaterial();
  const pool = await learnedWords();
  // Свежие фразы (из последних пройденных уроков) попадаются чаще: берём из второй половины списка с запасом
  const recent = material.slice(-Math.max(count * 3, 30));
  const picked = shuffle([...recent]).slice(0, count);
  const queue = picked.map((word, i) => ({ type: M.type(i, word), word }));
  const total = queue.length;
  let done = 0;
  let firstTry = 0;
  const tried = new Set();

  function draw() {
    if (!queue.length) return finish();
    el.innerHTML = `
      ${header(done / total, null)}
      <p class="lesson-hint">${M.icon} ${M.title} · осталось ${queue.length}</p>
      <div class="exercise" id="ex"></div>
      <div class="feedback" id="feedback" hidden></div>`;
    el.querySelector('#close').onclick = () => {
      if (confirm(`Закончить: ${M.title.toLowerCase()}?`)) close();
    };
    const ex = queue[0];
    renderExercise(el.querySelector('#ex'), ex, pool, {
      lose: () => {},
      done: (ok, info) => {
        queue.shift();
        const first = !tried.has(ex);
        tried.add(ex);
        if (ok) {
          done++;
          if (first) firstTry++;
          logToday(M.log);
          playCorrect();
        } else {
          playWrong();
          queue.push(ex); // ещё раз в конце
        }
        el.querySelector('.bar > div').style.width = `${(done / total) * 100}%`;
        showFeedback(el.querySelector('#feedback'), ok, info, { onNext: draw });
      },
    });
  }

  function finish() {
    playFinish();
    const pct = Math.round((firstTry / total) * 100);
    el.innerHTML = `
      <section class="card hero finish">
        <div class="big">${M.icon}</div>
        <h2>${M.title}: готово!</h2>
        <p>Фраз: ${total}<br>С первого раза: ${firstTry} (${pct}%)</p>
        <p class="muted" style="margin-top:10px">${M.done}</p>
        <button class="btn" id="done">Продолжить</button>
      </section>`;
    el.querySelector('#done').onclick = finished;
  }

  if (!total) {
    el.innerHTML = `
      <section class="card hero">
        <div class="big">${M.icon}</div>
        <h2>Пока мало фраз</h2>
        <p>Пройди пару уроков — фразы из них появятся в тренировке.</p>
        <button class="btn" id="done">Назад</button>
      </section>`;
    el.querySelector('#done').onclick = close;
    return;
  }
  draw();
}
