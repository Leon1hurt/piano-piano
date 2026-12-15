// ============ Aeterna: запуск и переключение экранов ============
import { getSetting, setSetting, lessonsDone, theorySeen } from './storage.js';
import { loadCourse } from './content.js';
import { playCorrect } from './sound.js';
import { isSupported, langVoices, voicesReady, sayButtons, speak, setVoice } from './speech.js';
import { LANG, LANGS, setLang } from './lang.js';
import { esc } from './ui/util.js';
import { currentStreak, studiedToday, streakAtRisk, PLANS, planId, otherLang } from './progress.js';
import { renderProgress } from './ui/progress.js';
import { dueCards, forecast, stats, addDays, today } from './srs.js';
import { planToday, planQuick, runSession, sessionCardHTML, plural } from './session.js';
import { renderPath } from './ui/path.js';
import { renderPhonetics, renderPhonLesson } from './ui/phonetics.js';
import { renderTexts, renderText, textsList } from './ui/reading.js';
import { renderDialogues, renderDialogue, dialoguesList } from './ui/dialogues.js';
import { renderWritingList, renderWriting, writingList } from './ui/writing.js';
import { renderMicCheck } from './ui/miccheck.js';
import { renderExamIntro, runExam, renderOral } from './ui/exam.js';
import { renderPractice, phraseCount } from './ui/practice.js';
import { renderArticles, articleCount } from './ui/articles.js';
import { renderCases, caseCount } from './ui/cases.js';
import { renderPlurals, pluralCount } from './ui/plurals.js';
import { renderWordOrderMenu, renderWordOrder } from './ui/wordorder.js';
import { renderVerbs } from './ui/verbs.js';
import { renderSearch } from './ui/search.js';
import { renderPairs } from './ui/pairs.js';
import { renderBridgesMenu, renderBridges } from './ui/bridges.js';
import { renderHandsFree } from './ui/handsfree.js';
import { loaderHTML } from './facts.js';
import { groupCards } from './ui/groups.js';
import { isSilent, setSilent } from './silent.js';
import { WEEK_GOALS, weekGoalJustDone } from './timer.js'; // timer.js ещё и считает минуты занятий
import { wordsFileText, wordsFileName, importWords } from './wordfile.js';
import { newAchievements } from './achievements.js';
import { mistakeCardHTML, wireMistake } from './ui/mistake.js';
import { renderShadowingMenu, renderShadowing } from './ui/shadowing.js';
import { renderTopic } from './ui/topic.js';
import { renderLesson } from './ui/lesson.js';
import { renderReview } from './ui/review.js';
import { renderMyWords } from './ui/mywords.js';
import { myWords } from './mywords.js';
import { exportData, importData, lastExport, hasBackupBeforeImport, undoImport } from './storage.js';
import { startAutoSync, syncCode } from './sync.js';
import { renderReactions } from './ui/reactions.js';
import { renderSyncCard } from './ui/sync.js';
import { renderPushCard } from './ui/push.js';
import { startPushRefresh } from './push.js';

const screenEl = document.getElementById('screen');
const app = document.querySelector('.app');

// Открыто ли приложение с экрана «Домой» (а не просто в Safari)
const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

// ---------- Вкладки нижнего меню ----------
const tabs = {
  path: showPath,
  review: showReviewTab,
  progress: () => renderProgress(screenEl, {
    // Кнопки из «Моих слабых мест»: тренировка и возврат на «Прогресс»
    train(kind, cards) {
      const back = () => showTab('progress');
      app.classList.add('in-lesson');
      animate();
      if (kind === 'hard') renderReview(screenEl, cards, { close: back, finished: back });
      else if (kind === 'article') renderArticles(screenEl, { count: 15, close: back });
      else if (kind === 'cases') renderCases(screenEl, { count: 15, close: back });
      else if (kind === 'plural') renderPlurals(screenEl, { count: 15, close: back });
      else if (kind === 'order') renderWordOrder(screenEl, { close: back });
      else if (kind === 'verbs') renderVerbs(screenEl, { close: back });
      else renderPractice(screenEl, { mode: kind, count: 10, close: back });
      window.scrollTo(0, 0);
    },
    grammar: (topicId) => showGrammar(topicId, () => showTab('progress')),
  }),
  settings: showSettings,
};

function showSettings() {
  screenEl.innerHTML = `
    <section class="card">
      <h2>🌍 Какой язык учу</h2>
      <div class="segmented" id="lang">
        ${Object.values(LANGS).map((l) => `
          <button data-lang="${l.code}" class="${l.code === LANG.code ? 'on' : ''}">${l.flag} ${l.name}<small>${l.levels.length ? `до C1 · план ${l.plans.c1.name}` : ''}</small></button>`).join('')}
      </div>
      <p class="muted" style="margin-top:10px">У каждого языка свой прогресс, своя серия дней и своё повторение.
         Код синхронизации — один на оба языка. Язык выбирается на каждом устройстве отдельно.</p>
    </section>
    <section class="card">
      <h2>⚙️ Настройки</h2>
      <label class="setting">
        <span>Звуки за ответы<small>«динь» за правильный, низкий звук за ошибку</small></span>
        <input type="checkbox" class="switch" id="sounds" ${getSetting('sounds') ? 'checked' : ''}>
      </label>
      <label class="setting">
        <span>🔇 Без звука — сегодня<small>Без наушников: аудирование и говорение заменяются переводом. Завтра выключится сам</small></span>
        <input type="checkbox" class="switch" id="silent" ${isSilent() ? 'checked' : ''}>
      </label>
      <label class="setting">
        <span>👍 Одной рукой<small>В уроках ответы крупнее и ниже, под большим пальцем. Свайп влево — «Дальше»</small></span>
        <input type="checkbox" class="switch" id="onehand" ${localStorage.getItem('aeterna-onehand') !== '0' ? 'checked' : ''}>
      </label>
    </section>
    <section class="card">
      <h2>🎯 План к C1</h2>
      <div class="segmented" id="plan">
        ${Object.entries(PLANS).map(([id, p]) => `
          <button data-plan="${id}" class="${planId() === id ? 'on' : ''}">${p.name}<small>${p.hint}</small></button>`).join('')}
      </div>
      <p class="muted" style="margin-top:10px">${LANG.flag} План для языка «${LANG.name}». От плана зависит, иду ли я по графику, на вкладке «Прогресс».</p>
    </section>
    <section class="card">
      <h2>🎨 Оформление</h2>
      <div class="segmented" id="theme">
        ${[['auto', '📱 Как на iPhone'], ['light', '☀️ Светлая'], ['dark', '🌙 Тёмная']].map(([v, t]) => `<button data-theme-opt="${v}" class="${window.aeternaTheme?.get().theme === v ? 'on' : ''}">${t}</button>`).join('')}
      </div>
      <div class="accent-row" id="accent">
        ${[['tomato', 'Томатный'], ['gold', 'Золотой'], ['sea', 'Морской'], ['violet', 'Фиалковый']].map(([v, t]) => `<button class="accent-dot ${window.aeternaTheme?.get().accent === v ? 'on' : ''}" data-accent="${v}" aria-label="${t}" title="${t}" style="background:${window.aeternaTheme?.ACCENTS[v][0]}"></button>`).join('')}
      </div>
    </section>
    <section class="card">
      <h2>⏱ Цель на неделю</h2>
      <div class="segmented" id="week-goal">
        ${WEEK_GOALS.map((m) => `<button data-goal="${m}" class="${(getSetting('weekGoal') || 120) === m ? 'on' : ''}">${m < 120 ? `${m} мин` : `${m / 60} ч`}<small>~${Math.round(m / 7)} мин в день</small></button>`).join('')}
      </div>
      <p class="muted" style="margin-top:10px">Кольцо в «Прогрессе» заполняется минутами занятий с понедельника.</p>
    </section>
    <section class="card" id="sync-card"></section>
    <section class="card" id="push-card"></section>
    <section class="card" id="voice-card"><h2>🔊 Озвучка</h2><p>Ищу голос для ${LANG.gen}…</p></section>
    <section class="card">
      <h2>💾 Резервная копия</h2>
      <p>Весь прогресс в одном файле: уроки, повторение, серия дней, мои слова, настройки.
         Сохрани его в «Файлы» или iCloud Drive — и прогресс не потеряется, даже если удалить приложение.</p>
      <p class="muted" style="margin-top:8px">${lastExport() ? `Последняя копия: ${new Date(lastExport()).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : 'Копий ещё не было.'}</p>
      <button class="btn" id="export">Сохранить копию в файл</button>
      <button class="btn secondary" id="import">Загрузить из файла</button>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
      ${hasBackupBeforeImport() ? '<button class="link-btn" id="undo-import">↩︎ Вернуть прогресс, который был до загрузки</button>' : ''}
    </section>
    <section class="card">
      <h2>📤 Слова: Anki и таблицы</h2>
      <p>Выгрузи все слова из повторения в файл — его открывают Anki (Файл → Импорт), Numbers и Excel.</p>
      <button class="btn" id="words-export">Выгрузить слова</button>
      <p style="margin-top:14px">Или загрузи свою таблицу: в каждой строке <b>слово</b>, <b>перевод</b> и, если есть, пример и его перевод — через табуляцию, «;» или «,». Слова попадут в «Мои слова» и в повторение.</p>
      <button class="btn secondary" id="words-import">Загрузить слова из файла</button>
      <input type="file" id="words-file" accept=".txt,.csv,.tsv,text/plain,text/csv" hidden>
    </section>`;
  screenEl.querySelectorAll('#lang button').forEach((b) => (b.onclick = () => setLang(b.dataset.lang)));
  screenEl.querySelector('#silent').onchange = (e) => {
    setSilent(e.target.checked);
    updateStreak();
  };
  screenEl.querySelector('#sounds').onchange = (e) => {
    setSetting('sounds', e.target.checked);
    if (e.target.checked) playCorrect(); // сразу дать послушать
  };
  screenEl.querySelector('#onehand').onchange = (e) => window.aeternaTheme.set('onehand', e.target.checked ? '1' : '0');
  screenEl.querySelectorAll('#theme button').forEach((b) => {
    b.onclick = () => {
      window.aeternaTheme.set('theme', b.dataset.themeOpt);
      screenEl.querySelectorAll('#theme button').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  screenEl.querySelectorAll('#accent button').forEach((b) => {
    b.onclick = () => {
      window.aeternaTheme.set('accent', b.dataset.accent);
      screenEl.querySelectorAll('#accent button').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  screenEl.querySelectorAll('#week-goal button').forEach((b) => {
    b.onclick = () => {
      setSetting('weekGoal', +b.dataset.goal);
      screenEl.querySelectorAll('#week-goal button').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  screenEl.querySelectorAll('#plan button').forEach((b) => {
    b.onclick = () => {
      setSetting('plan', b.dataset.plan);
      screenEl.querySelectorAll('#plan button').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  renderVoiceSettings(screenEl.querySelector('#voice-card'));
  renderSyncCard(screenEl.querySelector('#sync-card'), { toast });
  renderPushCard(screenEl.querySelector('#push-card'), { toast });
  screenEl.querySelector('#export').onclick = saveBackup;
  screenEl.querySelector('#words-export').onclick = exportWords;
  const wordsFile = screenEl.querySelector('#words-file');
  screenEl.querySelector('#words-import').onclick = () => wordsFile.click();
  wordsFile.onchange = async () => {
    const f = wordsFile.files[0];
    if (!f) return;
    const r = importWords(await f.text());
    alert(r.added
      ? `✅ Добавлено слов: ${r.added}${r.dup ? `\nУже были: ${r.dup}` : ''}${r.skipped ? `\nПропущено строк без перевода: ${r.skipped}` : ''}\n\nОни в «Повтор» → «Мои слова».`
      : `Ничего не добавлено.${r.dup ? ` Все ${r.dup} уже есть в твоих словах.` : ' Проверь, что в каждой строке есть слово и перевод.'}`);
    wordsFile.value = '';
  };
  const fileInput = screenEl.querySelector('#import-file');
  screenEl.querySelector('#import').onclick = () => fileInput.click();
  fileInput.onchange = () => loadBackup(fileInput.files[0]);
  const undo = screenEl.querySelector('#undo-import');
  if (undo) undo.onclick = () => {
    if (confirm('Вернуть прогресс, который был до загрузки файла?')) { undoImport(); location.reload(); }
  };
}

// Выгрузить слова для Anki / таблиц: на iPhone — через «Поделиться», на Mac — в «Загрузки»
async function exportWords() {
  const { text, count } = await wordsFileText();
  if (!count) return toast('Пока нет слов в повторении');
  const file = new File([text], wordsFileName(), { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] }) && isIOS) {
    try {
      await navigator.share({ files: [file], title: `Aeterna ${LANG.flag} — ${count} слов` });
    } catch (err) {
      if (err.name !== 'AbortError') downloadFile(file);
    }
  } else {
    downloadFile(file);
    toast(`📤 ${count} слов — файл в «Загрузках»`);
  }
}

// Сохранить копию: на iPhone — через «Поделиться» (там есть «Сохранить в Файлы»), на Mac — обычная загрузка файла
// ---------- Напоминание о резервной копии ----------
// Раз в неделю, если копии не было 7+ дней и есть что терять (10+ слов).
// Если включена синхронизация — не напоминаем: прогресс и так хранится в облаке.
// «Не сейчас» — спрятать на неделю (на этом устройстве).
const BACKUP_SNOOZE = 'aeterna-backup-snooze';
function backupReminderHTML() {
  if (syncCode() || stats().total < 10) return '';
  const last = lastExport();
  const daysSince = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : Infinity;
  if (daysSince < 7) return '';
  const snooze = localStorage.getItem(BACKUP_SNOOZE);
  if (snooze && snooze > today()) return '';
  return `
    <section class="card backup-reminder" id="backup-reminder">
      <h2>💾 Сохрани копию прогресса</h2>
      <p>${last ? `Последняя копия — ${daysSince} ${plural(daysSince, 'день', 'дня', 'дней')} назад.` : 'Копии ещё не было.'}
         Если удалить иконку Aeterna с экрана «Домой», iPhone сотрёт и прогресс. Копия в «Файлах» его спасёт.</p>
      <button class="btn" id="backup-now">Сохранить копию ${LANG.flag}</button>
      <button class="link-btn" id="backup-later">Не сейчас</button>
    </section>`;
}
function wireBackupReminder(root) {
  const box = root.querySelector('#backup-reminder');
  if (!box) return;
  box.querySelector('#backup-now').onclick = async () => {
    await saveBackup();
    box.remove();
  };
  box.querySelector('#backup-later').onclick = () => {
    localStorage.setItem(BACKUP_SNOOZE, addDays(today(), 7));
    box.remove();
  };
}

async function saveBackup() {
  const json = JSON.stringify(exportData(), null, 1);
  const name = `${LANG.appId}-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] }) && isIOS) {
    try {
      await navigator.share({ files: [file], title: `Aeterna ${LANG.flag} — резервная копия` });
      toast('💾 Копия готова');
    } catch (err) {
      if (err.name !== 'AbortError') downloadFile(file);
    }
  } else {
    downloadFile(file);
    toast('💾 Файл сохранён в «Загрузки»');
  }
  showSettings();
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function loadBackup(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const d = parsed.data || {};
    const words = Object.keys(d.srs || {}).length;
    const when = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('ru-RU') : 'неизвестно';
    if (!confirm(`Загрузить копию от ${when}?\nВ ней слов: ${words}.\n\nТекущий прогресс на этом устройстве будет заменён (его можно будет вернуть).`)) return;
    importData(parsed);
    location.reload();
  } catch (err) {
    alert(`Не получилось загрузить файл: ${err.message}`);
  }
}

async function renderVoiceSettings(card) {
  await voicesReady();
  if (!card.isConnected) return; // пока ждали голоса, ушли на другую вкладку
  const voices = langVoices();
  const help = `
    <details class="voice-help">
      <summary>Как добавить голос для ${LANG.gen} получше</summary>
      <p><b>iPhone:</b> Настройки → Универсальный доступ → Устный контент → Голоса → ${LANG.name} →
         выбери голос (например, ${LANG.voiceNames}) и скачай версию «Улучшенный».</p>
      <p><b>Mac:</b> Системные настройки → Универсальный доступ → Устный контент → Системный голос →
         Управлять голосами… → ${LANG.name} → отметь голос.</p>
      <p>После скачивания перезапусти Aeterna.</p>
    </details>`;

  if (!isSupported()) {
    card.innerHTML = `<h2>🔊 Озвучка</h2><p>Этот браузер не умеет озвучивать текст. Открой Aeterna в Safari.</p>`;
    return;
  }
  if (!voices.length) {
    card.innerHTML = `
      <h2>🔊 Озвучка</h2>
      <p>На этом устройстве нет голоса для ${LANG.gen} — слова будут звучать с акцентом или не прозвучат совсем.</p>
      ${help}`;
    return;
  }
  const current = getSetting('voice');
  card.innerHTML = `
    <h2>🔊 Озвучка</h2>
    <p>Звучит только по нажатию на 🔊 или 🐢 (медленно).</p>
    <label class="field">Голос
      <select id="voice">
        <option value="">Автоматически</option>
        ${voices.map((v) => `<option value="${esc(v.name)}" ${v.name === current ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
      </select>
    </label>
    <div class="voice-test"><span>${LANG.hello}</span> ${sayButtons(LANG.hello)}</div>
    ${help}`;
  card.querySelector('#voice').onchange = (e) => {
    setVoice(e.target.value);
    speak(LANG.hello);
  };
}

let currentTab = 'path';

function showTab(name) {
  if (!tabs[name]) name = 'path';
  currentTab = name;
  app.classList.remove('in-lesson');
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  history.replaceState(null, '', `#${name}`); // при обновлении страницы останемся на той же вкладке
  animate();
  window.scrollTo(0, 0);
  updateStreak();
  // Вкладка рисуется дольше четверти секунды — показываем экран загрузки с фактом.
  // Только если вкладка ещё ничего не нарисовала (иначе сломали бы её наполовину готовый экран).
  const before = screenEl.firstChild;
  const loading = setTimeout(() => {
    if (currentTab === name && screenEl.firstChild === before && !screenEl.querySelector('.loader')) screenEl.innerHTML = loaderHTML();
  }, 250);
  const done = tabs[name](); // промис: дождаться, пока вкладка нарисуется (нужно для ссылок #quick и #repeat)
  Promise.resolve(done).finally(() => clearTimeout(loading));
  return done;
}

document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => showTab(t.dataset.tab)));

// ---------- Экраны ----------
async function showPath() {
  if (!screenEl.innerHTML.trim()) screenEl.innerHTML = loaderHTML();
  const plan = await planToday();
  screenEl.innerHTML = `
    ${!isInstalled && isIOS ? installHint() : ''}
    ${sessionCardHTML(plan)}
    ${backupReminderHTML()}
    ${mistakeCardHTML()}
    <div id="map"></div>`;
  wireBackupReminder(screenEl);
  wireMistake(screenEl, {
    train: (cards) => {
      app.classList.add('in-lesson');
      animate();
      renderReview(screenEl, cards, { close: () => showTab('path'), finished: () => showTab('path') });
      window.scrollTo(0, 0);
    },
  });

  const on = (id, fn) => { const b = screenEl.querySelector(id); if (b) b.onclick = fn; };
  on('#start-session', () => {
    app.classList.add('in-lesson');
    runSession(screenEl, plan, { exit: () => showTab('path'), onStep: animate });
  });
  on('#extra-lesson', () => showLesson(plan.lessons[0].topic.id, plan.lessons[0].index, () => showTab('path')));
  on('#extra-review', () => startReview(dueCards(80)));
  on('#quick-session', startQuick);
  on('#silent-toggle', () => { setSilent(!isSilent()); updateStreak(); showPath(); });

  await renderPath(screenEl.querySelector('#map'), { openTopic: showTopic, openPhonetics: showPhonetics, openExam: showExam });
}

// Вкладка «Повтор»: сколько слов ждут, прогноз на неделю, кнопка «Повторить»
async function showReviewTab() {
  const course = await loadCourse();
  const due = dueCards(80);
  const st = stats();
  // Самая ранняя по курсу тема, после которой открывается что-то из списка (тексты, диалоги, письмо)
  const firstTopic = (list) => esc(list.map((x) => x.topic).filter(Boolean)
    .sort((a, b) => course.topics.indexOf(a) - course.topics.indexOf(b))[0]?.title || '');
  const fc = forecast(7);
  const max = Math.max(1, ...fc);
  const dayName = (i) => (i === 0 ? 'сег' : i === 1 ? 'завт' : new Date(`${addDays(today(), i)}T12:00`).toLocaleDateString('ru-RU', { weekday: 'short' }));

  screenEl.innerHTML = `
    <section class="card hero">
      <div class="big">🔁</div>
      <h2>${due.length ? `Пора повторить ${due.length} ${plural(due.length, 'слово', 'слова', 'слов')}` : 'Сегодня повторять нечего 🎉'}</h2>
      <p>${due.length ? 'Повторение по интервалам: слово возвращается, когда ты начинаешь его забывать.' : st.total ? 'Все слова повторены вовремя. Загляни завтра!' : 'Пройди первый урок — и слова появятся здесь.'}</p>
      ${due.length ? '<button class="btn" id="review-now">Повторить сейчас</button>' : ''}
    </section>

    <button class="card search-entry" id="search">🔍 <span>Найти слово…</span></button>

    <section class="card" data-group="words">
      <h2>Мои слова</h2>
      <div class="stat-row">
        <div><b>${st.total}</b><small>всего</small></div>
        <div><b>${st.learning}</b><small>учу</small></div>
        <div><b>${st.solid}</b><small>знаю твёрдо</small></div>
      </div>
      <p class="muted" style="margin-top:8px">«Знаю твёрдо» — следующий повтор не раньше чем через 3 недели.</p>
    </section>

    <section class="card" data-group="words">
      <h2>Прогноз на неделю</h2>
      <div class="forecast">
        ${fc.map((n, i) => `
          <div class="fc-col">
            <span class="fc-n">${n || ''}</span>
            <div class="fc-bar" style="height:${(n / max) * 80}px"></div>
            <small>${dayName(i)}</small>
          </div>`).join('')}
      </div>
    </section>`;

  // Тренировки на фразах: аудирование и перевод
  const phrases = await phraseCount();
  const ready = phrases >= 3;
  screenEl.insertAdjacentHTML('beforeend', `
    <section class="card my-entry" data-group="ear">
      <div><h2>🎧 Аудирование</h2><p>${ready ? 'Диктант и понимание на слух' : 'Появится после первых уроков'}</p></div>
      ${ready ? '<button class="btn small" data-practice="listening">10 фраз</button>' : ''}
    </section>
    <section class="card my-entry" data-group="read">
      <div><h2>✍️ Перевод</h2><p>${ready ? `С русского ${LANG.to}` : 'Появится после первых уроков'}</p></div>
      ${ready ? '<button class="btn small" data-practice="translation">10 фраз</button>' : ''}
    </section>
    <section class="card my-entry" data-group="ear">
      <div><h2>🗣️ Говорение</h2><p>${ready ? 'Скажи фразу вслух' : 'Появится после первых уроков'}<br><button class="link-btn inline" id="mic-check">Проверить микрофон</button></p></div>
      ${ready ? '<button class="btn small" data-practice="speaking">10 фраз</button>' : ''}
    </section>
    ${ready ? `<p class="muted center" data-group="ear">Фразы — из пройденных уроков: сейчас их ${phrases}</p>` : ''}
    <section class="card my-entry" data-group="ear">
      <div><h2>👂 Минимальные пары</h2><p>${LANG.code === 'de' ? 'Stadt или Staat? schon или schön?' : 'pala или palla? caro или carro?'} Тренировка слуха</p></div>
      <button class="btn small" id="pairs">12 пар</button>
    </section>
    <section class="card my-entry" data-group="ear">
      <div><h2>💬 Фразы-реакции</h2><p>${LANG.code === 'de' ? 'Echt? Schade! Na klar!' : 'Davvero? Che peccato! Magari!'} Живые ответы для разговора</p></div>
      <button class="btn small" id="reactions">Открыть</button>
    </section>
    <section class="card my-entry" data-group="ear">
      <div><h2>🎙️ Shadowing</h2><p>Повторяй вслух сразу за диктором — для произношения и беглости</p></div>
      <button class="btn small" id="shadowing">Открыть</button>
    </section>
    <section class="card my-entry" data-group="words">
      <div><h2>🎧 Без рук</h2><p>Слово по-русски → пауза → ответ и пример. Для прогулки: смотреть в телефон не нужно</p></div>
      <button class="btn small" id="handsfree">Слушать</button>
    </section>
    <section class="card my-entry" data-group="grammar">
      <div><h2>🌉 Мосты 🇮🇹 ↔ 🇩🇪</h2><p>Ложные друзья (caldo — горячий, kalt — холодный), разный род, похожие слова</p></div>
      <button class="btn small" id="bridges">Открыть</button>
    </section>`);
  screenEl.querySelector('#shadowing').onclick = showShadowing;
  screenEl.querySelector('#bridges').onclick = showBridges;
  screenEl.querySelector('#handsfree').onclick = () => {
    app.classList.add('in-lesson');
    animate();
    renderHandsFree(screenEl, { close: () => showTab('review') });
    window.scrollTo(0, 0);
  };
  screenEl.querySelector('#reactions').onclick = () => {
    app.classList.add('in-lesson');
    animate();
    renderReactions(screenEl, { close: () => showTab('review') });
    window.scrollTo(0, 0);
  };
  screenEl.querySelector('#pairs').onclick = () => {
    app.classList.add('in-lesson');
    animate();
    renderPairs(screenEl, { close: () => showTab('review') });
    window.scrollTo(0, 0);
  };

  // Тренажёр артиклей der / die / das — только для немецкого
  if (LANG.code === 'de') {
    const nouns = await articleCount();
    const enough = nouns >= 5;
    screenEl.insertAdjacentHTML('beforeend', `
      <section class="card my-entry" data-group="grammar">
        <div><h2>🎨 Артикли</h2><p>${enough ? `<span class="g-m">der</span>, <span class="g-f">die</span> или <span class="g-n">das</span>? · слов: ${nouns}` : 'Появится после первых уроков с существительными'}</p></div>
        ${enough ? '<button class="btn small" id="articles">15 слов</button>' : ''}
      </section>`);
    const artBtn = screenEl.querySelector('#articles');
    if (artBtn) artBtn.onclick = () => {
      app.classList.add('in-lesson');
      animate();
      renderArticles(screenEl, { count: 15, close: () => showTab('review') });
      window.scrollTo(0, 0);
    };

    // Тренажёр падежей: der → den / dem
    const caseNouns = await caseCount();
    const caseReady = caseNouns >= 5;
    screenEl.insertAdjacentHTML('beforeend', `
      <section class="card my-entry" data-group="grammar">
        <div><h2>🧩 Падежи</h2><p>${caseReady ? 'Ich sehe <b>den</b> Hund · mit <b>dem</b> Auto — артикль в нужном падеже' : 'Появится после первых уроков с существительными'}</p></div>
        ${caseReady ? '<button class="btn small" id="cases">15 фраз</button>' : ''}
      </section>`);
    const caseBtn = screenEl.querySelector('#cases');
    if (caseBtn) caseBtn.onclick = () => {
      app.classList.add('in-lesson');
      animate();
      renderCases(screenEl, { count: 15, close: () => showTab('review') });
      window.scrollTo(0, 0);
    };

    // Тренажёр множественного числа: der Tisch → die Tische
    const plNouns = await pluralCount();
    const plReady = plNouns >= 5;
    screenEl.insertAdjacentHTML('beforeend', `
      <section class="card my-entry" data-group="grammar">
        <div><h2>📚 Множественное число</h2><p>${plReady ? `der Tisch → die Tische · слов: ${plNouns}` : 'Появится после первых уроков с существительными'}</p></div>
        ${plReady ? '<button class="btn small" id="plurals">15 слов</button>' : ''}
      </section>`);
    const plBtn = screenEl.querySelector('#plurals');
    if (plBtn) plBtn.onclick = () => {
      app.classList.add('in-lesson');
      animate();
      renderPlurals(screenEl, { count: 15, close: () => showTab('review') });
      window.scrollTo(0, 0);
    };

    // Тренажёр порядка слов: собрать фразу из кусочков по 9 правилам
    screenEl.insertAdjacentHTML('beforeend', `
      <section class="card my-entry" data-group="grammar">
        <div><h2>🔀 Порядок слов</h2><p>Глагол на 2-м месте, рамка, weil … в конце — 9 правил</p></div>
        <button class="btn small" id="wordorder">Открыть</button>
      </section>`);
    screenEl.querySelector('#wordorder').onclick = showWordOrder;

    // Три формы сильных глаголов: fahren – fuhr – ist gefahren
    screenEl.insertAdjacentHTML('beforeend', `
      <section class="card my-entry" data-group="grammar">
        <div><h2>🔤 Сильные глаголы</h2><p>fahren – fuhr – ist gefahren · 74 глагола<br><button class="link-btn inline" data-verbs="B1">Вместе с B1</button></p></div>
        <button class="btn small" data-verbs="A2">15 глаголов</button>
      </section>`);
    screenEl.querySelectorAll('[data-verbs]').forEach((b) => {
      b.onclick = () => {
        app.classList.add('in-lesson');
        animate();
        renderVerbs(screenEl, { upTo: b.dataset.verbs, close: () => showTab('review') });
        window.scrollTo(0, 0);
      };
    });
  }

  // Чтение
  const texts = await textsList();
  const open = texts.filter((x) => x.open).length;
  const read = texts.filter((x) => x.read).length;
  screenEl.insertAdjacentHTML('beforeend', `
    <section class="card my-entry" data-group="read">
      <div><h2>📖 Чтение</h2><p>${open ? `Тексты с переводом слов · прочитано ${read} из ${texts.length}` : `Первый текст — после темы «${firstTopic(texts)}»`}</p></div>
      <button class="btn small" id="open-texts">${open ? 'Читать' : 'Открыть'}</button>
    </section>`);
  screenEl.querySelector('#open-texts').onclick = showTexts;

  // Диалоги
  const dlgs = await dialoguesList();
  const dOpen = dlgs.filter((x) => x.open).length;
  const dDone = dlgs.filter((x) => x.done).length;
  screenEl.insertAdjacentHTML('beforeend', `
    <section class="card my-entry" data-group="ear">
      <div><h2>💬 Диалоги</h2><p>${dOpen ? `Сценки из жизни · пройдено ${dDone} из ${dlgs.length}` : `Первый диалог — после темы «${firstTopic(dlgs)}»`}</p></div>
      <button class="btn small" id="open-dialogues">${dOpen ? 'Слушать' : 'Открыть'}</button>
    </section>`);
  screenEl.querySelector('#open-dialogues').onclick = showDialogues;

  // Письмо
  const tasks = await writingList();
  const wOpen = tasks.filter((x) => x.open).length;
  const wDone = tasks.filter((x) => x.done).length;
  screenEl.insertAdjacentHTML('beforeend', `
    <section class="card my-entry" data-group="read">
      <div><h2>📝 Письмо</h2><p>${wOpen ? `Тексты по плану + проверка ИИ · сдано ${wDone} из ${tasks.length}` : `Первое задание — после темы «${firstTopic(tasks)}»`}</p></div>
      <button class="btn small" id="open-writing">${wOpen ? 'Писать' : 'Открыть'}</button>
    </section>`);
  screenEl.querySelector('#open-writing').onclick = showWritingList;
  screenEl.querySelectorAll('[data-practice]').forEach((b) => {
    b.onclick = () => {
      app.classList.add('in-lesson');
      animate();
      renderPractice(screenEl, { mode: b.dataset.practice, count: 10, close: () => showTab('review') });
      window.scrollTo(0, 0);
    };
  });

  screenEl.querySelector('#mic-check').onclick = () => {
    animate();
    renderMicCheck(screenEl, { back: () => showTab('review') });
    window.scrollTo(0, 0);
  };

  // Мои слова
  const mine = myWords().length;
  screenEl.insertAdjacentHTML('beforeend', `
    <section class="card my-entry" data-group="words">
      <div><h2>✍️ Мои слова</h2><p>${mine ? `${mine} ${plural(mine, 'слово', 'слова', 'слов')} — тоже в повторении` : 'Добавляй свои слова и фразы — они попадут в повторение'}</p></div>
      <button class="btn small" id="my-words">${mine ? 'Открыть' : '+ Добавить'}</button>
    </section>`);
  screenEl.querySelector('#my-words').onclick = () => {
    animate();
    renderMyWords(screenEl, { back: () => showTab('review') });
    window.scrollTo(0, 0);
  };

  // Справочник: грамматика тем, которые уже начаты
  const started = course.topics.filter((t) => t.grammar && (lessonsDone(t.id) > 0 || theorySeen(t.id)));
  screenEl.insertAdjacentHTML('beforeend', `
    <section class="card" data-group="grammar">
      <h2>📘 Справочник грамматики</h2>
      ${started.length
        ? `<ul class="grammar-index">${started.map((t) => `
            <li><button data-topic="${esc(t.id)}"><span>${t.emoji}</span>
              <b>${esc(t.grammar.title)}</b><small>${t.level} · ${esc(t.title)}</small></button></li>`).join('')}</ul>`
        : '<p>Здесь появится теория тем, которые ты начал проходить.</p>'}
    </section>`);
  screenEl.querySelectorAll('.grammar-index button').forEach((b) => {
    b.onclick = () => showGrammar(b.dataset.topic, () => showTab('review'));
  });

  const btn = screenEl.querySelector('#review-now');
  if (btn) btn.onclick = () => startReview(due);
  screenEl.querySelector('#search').onclick = showSearch;
  groupCards(screenEl); // разложить карточки по сворачиваемым разделам
}

/** Экран темы сразу с открытой теорией */
function showGrammar(topicId, back) {
  showTopic(topicId, back);
  const g = screenEl.querySelector('details.grammar');
  if (g) { g.open = true; g.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }
}

/** Shadowing: список материалов → плеер */
function showBridges() {
  app.classList.remove('in-lesson');
  animate();
  renderBridgesMenu(screenEl, {
    back: () => showTab('review'),
    start: () => {
      app.classList.add('in-lesson');
      animate();
      renderBridges(screenEl, { close: showBridges });
      window.scrollTo(0, 0);
    },
  });
  window.scrollTo(0, 0);
}

function showShadowing() {
  app.classList.remove('in-lesson');
  animate();
  renderShadowingMenu(screenEl, {
    back: () => showTab('review'),
    start: (set) => {
      app.classList.add('in-lesson');
      animate();
      renderShadowing(screenEl, set, { close: showShadowing });
      window.scrollTo(0, 0);
    },
  });
  window.scrollTo(0, 0);
}

/** Поиск по словам */
function showSearch() {
  animate();
  renderSearch(screenEl, { back: () => showTab('review'), openTopic: (id) => showTopic(id, showSearch) });
  window.scrollTo(0, 0);
}

/** «⚡ 5 минут»: короткое занятие, когда нет времени */
async function startQuick() {
  const plan = await planQuick();
  app.classList.add('in-lesson');
  runSession(screenEl, plan, { exit: () => showTab('path'), onStep: animate });
}

/** Порядок слов: список правил → тренировка по одному правилу или вперемешку */
function showWordOrder() {
  app.classList.remove('in-lesson');
  animate();
  renderWordOrderMenu(screenEl, {
    back: () => showTab('review'),
    start: (ruleId) => {
      app.classList.add('in-lesson');
      animate();
      renderWordOrder(screenEl, { ruleId, close: showWordOrder });
      window.scrollTo(0, 0);
    },
  });
  window.scrollTo(0, 0);
}

function startReview(cards) {
  app.classList.add('in-lesson');
  animate();
  renderReview(screenEl, cards, { close: () => showTab('review'), finished: () => showTab('review') });
  window.scrollTo(0, 0);
}

function showTopic(topicId, back = () => showTab('path')) {
  app.classList.remove('in-lesson');
  animate();
  renderTopic(screenEl, topicId, {
    back,
    startLesson: showLesson,
  });
  window.scrollTo(0, 0);
}

function showLesson(topicId, lessonIndex, after = () => showTopic(topicId)) {
  app.classList.add('in-lesson'); // во время урока прячем меню
  animate();
  renderLesson(screenEl, topicId, lessonIndex, { close: after });
  window.scrollTo(0, 0);
}

// Чтение: список текстов и текст
function showTexts() {
  app.classList.remove('in-lesson');
  animate();
  renderTexts(screenEl, { back: () => showTab('review'), openText: showText });
  window.scrollTo(0, 0);
}

function showText(text) {
  app.classList.add('in-lesson');
  animate();
  renderText(screenEl, text, { close: showTexts });
  window.scrollTo(0, 0);
}

// Диалоги: список и диалог
function showDialogues() {
  app.classList.remove('in-lesson');
  animate();
  renderDialogues(screenEl, { back: () => showTab('review'), openDialogue: showDialogue });
  window.scrollTo(0, 0);
}

function showDialogue(d) {
  app.classList.add('in-lesson');
  animate();
  renderDialogue(screenEl, d, { close: showDialogues });
  window.scrollTo(0, 0);
}

// Письмо: список заданий и задание
function showWritingList() {
  app.classList.remove('in-lesson');
  animate();
  renderWritingList(screenEl, { back: () => showTab('review'), openTask: showWriting });
  window.scrollTo(0, 0);
}

function showWriting(task) {
  app.classList.add('in-lesson');
  animate();
  renderWriting(screenEl, task, { close: showWritingList });
  window.scrollTo(0, 0);
}

// Итоговая работа уровня и устный экзамен
function showExam(level) {
  app.classList.remove('in-lesson');
  animate();
  renderExamIntro(screenEl, level, {
    back: () => showTab('path'),
    start: (exam) => {
      app.classList.add('in-lesson');
      animate();
      runExam(screenEl, exam, { close: () => showExam(level), oral: showOral });
      window.scrollTo(0, 0);
    },
    oral: showOral,
  });
  window.scrollTo(0, 0);
}

function showOral(exam) {
  app.classList.add('in-lesson');
  animate();
  renderOral(screenEl, exam, { close: () => showExam(exam.level) });
  window.scrollTo(0, 0);
}

// Вводная фонетика: список уроков и урок
function showPhonetics() {
  app.classList.remove('in-lesson');
  animate();
  renderPhonetics(screenEl, { back: () => showTab('path'), openLesson: showPhonLesson });
  window.scrollTo(0, 0);
}

function showPhonLesson(index) {
  app.classList.add('in-lesson');
  animate();
  renderPhonLesson(screenEl, index, { close: showPhonetics });
  window.scrollTo(0, 0);
}

function installHint() {
  return `
    <section class="card install">
      <h2>📲 Установи на iPhone</h2>
      <p>Так Aeterna будет открываться как обычное приложение и сможет присылать напоминания.</p>
      <ol>
        <li>Нажми кнопку «Поделиться» <b>⬆︎</b> внизу Safari.</li>
        <li>Выбери «На экран „Домой“».</li>
        <li>Нажми «Добавить».</li>
      </ol>
    </section>`;
}

// Перезапуск анимации появления экрана
// ---------- Одной рукой: свайп влево в уроке нажимает «Дальше» ----------
// Работает, только когда видна кнопка следующего шага: «Дальше» на панели ответа,
// «Показать перевод / Дальше» на карточке нового слова или «Продолжить» в конце.
let swipe = null;
document.addEventListener('touchstart', (e) => {
  swipe = null;
  if (!document.documentElement.classList.contains('onehand') || !app.classList.contains('in-lesson') || e.touches.length !== 1) return;
  if (e.target.closest('input, textarea, [contenteditable], .no-swipe')) return;
  swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (!swipe) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - swipe.x;
  const dy = t.clientY - swipe.y;
  const fast = Date.now() - swipe.t < 600;
  swipe = null;
  if (!fast || dx > -70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
  const next = [...document.querySelectorAll('#feedback:not([hidden]) #go, #screen #next, #screen #done')]
    .find((b) => b.offsetParent && !b.disabled);
  if (!next) return;
  next.classList.add('swiped');
  next.click();
}, { passive: true });

/** Конфетти поверх всего экрана на пару секунд — за достижения и цель недели */
function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('body > .confetti')) return;
  const c = document.createElement('div');
  c.className = 'confetti';
  c.setAttribute('aria-hidden', 'true');
  c.innerHTML = '<i></i>'.repeat(24);
  document.body.append(c);
  setTimeout(() => c.remove(), 3500);
}

function animate() {
  screenEl.style.animation = 'none';
  void screenEl.offsetWidth;
  screenEl.style.animation = '';
}

// ---------- Серия дней в шапке ----------
const streakBox = document.querySelector('.streak');

function updateStreak() {
  document.getElementById('silent-badge').hidden = !isSilent();
  const n = currentStreak();
  document.getElementById('streak-count').textContent = n;
  // Сегодня ещё не занимался — огонёк бледный, чтобы напомнить
  streakBox.classList.toggle('cold', !studiedToday());
  // Вчера пропустил — серия держится на заморозке: показываем снежинку
  streakBox.classList.toggle('frozen', streakAtRisk());
  document.getElementById('streak-icon').textContent = streakAtRisk() ? '❄️' : '🔥';
  streakBox.title = studiedToday()
    ? `Серия: ${n} дн. подряд`
    : streakAtRisk()
      ? '❄️ Серия заморожена: вчера пропустил. Позанимайся сегодня, иначе сгорит'
      : 'Позанимайся сегодня, чтобы не прервать серию';
}

// Первое занятие за день: огонёк «вспыхивает» и всплывает поздравление
window.addEventListener('streak-extended', () => {
  updateStreak();
  if (otherLang().today) return; // серия общая: сегодня её уже продлил второй язык
  streakBox.classList.remove('flash');
  void streakBox.offsetWidth;
  streakBox.classList.add('flash');
  const n = currentStreak();
  toast(n === 1 ? '🔥 Серия началась! Возвращайся завтра' : `🔥 ${n} ${plural(n, 'день', 'дня', 'дней')} подряд — ${LANG.bravo}!`);
});

function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

// ---------- Язык в шапке: флажок, по нажатию — переключение ----------
const langBtn = document.getElementById('lang-switch');
langBtn.textContent = LANG.flag;
langBtn.title = `Учу: ${LANG.name.toLowerCase()}. Нажми, чтобы переключить`;
document.documentElement.dataset.lang = LANG.code;
langBtn.onclick = () => {
  const other = Object.values(LANGS).find((l) => l.code !== LANG.code);
  if (app.classList.contains('in-lesson')) return; // не посреди урока
  if (confirm(`Переключиться на язык «${other.name}» ${other.flag}?\nПрогресс каждого языка сохраняется отдельно.`)) setLang(other.code);
};

// Значок 🔇 в шапке: режим без звука включён — нажатие выключает
document.getElementById('silent-badge').onclick = () => {
  if (!confirm('Включить звук обратно? Аудирование и говорение снова будут в заданиях.')) return;
  setSilent(false);
  updateStreak();
  if (!app.classList.contains('in-lesson')) showTab(currentTab);
};

// Новое достижение — поздравляем (проверяем после сохранения прогресса, не чаще раза в секунду)
let badgeTimer = null;
window.addEventListener('progress-saved', () => {
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => {
    const goal = weekGoalJustDone();
    if (goal) toast(`🎯 Цель недели выполнена! ${LANG.cheer.bravo}!`);
    const fresh = newAchievements();
    if (fresh.length === 1) toast(`🏅 Достижение: ${fresh[0].icon} ${fresh[0].name}!`);
    else if (fresh.length) toast(`🏅 Новые достижения: ${fresh.map((b) => b.icon).join(' ')} — смотри в «Прогрессе»`);
    if (goal || fresh.length) celebrate();
  }, 1000);
});
newAchievements(); // при первом запуске — запомнить уже полученные без поздравлений

// ---------- Старт ----------
history.scrollRestoration = 'manual'; // при открытии всегда начинаем сверху
updateStreak();
// Ссылки-ярлыки (например, для «Команд» на iPhone):
//   #quick  — сразу «⚡ 5 минут»,  #repeat — сразу повторение слов, которые пора повторить
const start = location.hash.slice(1);
if (start === 'quick') {
  showTab('path').then(startQuick);
} else if (start === 'repeat') {
  showTab('review').then(() => {
    const due = dueCards(80);
    if (due.length) startReview(due);
  });
} else showTab(start);
// Если приложение открыто долго (например, с вечера до утра) — обновляем при возвращении
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateStreak(); });

// Синхронизация: пришло новое с другого устройства — обновляем экран (но не посреди урока и не в настройках)
startAutoSync();
startPushRefresh();
window.addEventListener('synced-changes', () => {
  updateStreak();
  if (!app.classList.contains('in-lesson') && currentTab !== 'settings') {
    const y = window.scrollY;
    showTab(currentTab);
    window.scrollTo(0, y);
  }
});

// Service worker: кэш для работы без интернета. ?lang — чтобы он скачал заранее данные только этого языка
// Регистрируем после загрузки страницы; если она уже загрузилась (приложение стартует не мгновенно) — сразу.
if ('serviceWorker' in navigator) {
  const registerSW = () => navigator.serviceWorker.register(`sw.js?lang=${LANG.code}`).catch((err) => console.warn('SW не зарегистрирован:', err));
  if (document.readyState === 'complete') registerSW();
  else window.addEventListener('load', registerSW);

  // Новая версия приложения скачалась и включилась — перезагружаемся, чтобы сразу показать её.
  // Посреди урока не мешаем: обновление покажется при следующем открытии.
  // При самой первой установке (раньше service worker не было) ничего не делаем.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    if (app.classList.contains('in-lesson')) return toast('✨ Aeterna обновилась — новое будет при следующем открытии');
    reloading = true;
    location.reload();
  });
}
