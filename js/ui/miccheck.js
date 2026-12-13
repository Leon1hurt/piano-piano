// ============ Проверка микрофона и распознавания речи ============
// Показывает, что умеет это устройство: распознавание речи (Safari/Apple или Chrome/Google)
// и запись голоса. Даёт попробовать оба и запоминает, каким способом заниматься.
import { LANG, getData } from '../lang.js';
import { canRecognize, canRecord, listen, scoreSpeech, startRecording, ERRORS } from '../voice.js';
import { speakMode } from '../exercises.js';
import { esc } from './util.js';

const PHRASE = 'Buongiorno, come stai?';
const MODE_NAMES = {
  recognize: '🎤 распознавание речи — приложение само проверит, что ты сказал',
  record: '🎙️ запись себя — записываешь фразу и сравниваешь с образцом',
  self: '🗣️ без микрофона — говоришь вслух и отмечаешь сам',
};

export function renderMicCheck(el, { back }) {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  el.innerHTML = `
    <button class="back" id="back">← Назад</button>
    <section class="card hero">
      <div class="big">🎤</div>
      <h2>Проверка микрофона</h2>
      <p>Узнаем, умеет ли это устройство распознавать речь ${LANG.adv}. Микрофон включается только по кнопке.</p>
    </section>
    <section class="card">
      <ul class="mic-facts">
        <li>${canRecognize() ? '✅' : '❌'} Распознавание речи${canRecognize() ? '' : ' — в этом браузере нет'}</li>
        <li>${canRecord() ? '✅' : '❌'} Запись голоса</li>
        <li>📱 ${standalone ? 'Открыто как приложение (с экрана «Домой»)' : 'Открыто в браузере'}</li>
      </ul>
      ${isIOS && standalone ? '<p class="muted">На iPhone в приложении с экрана «Домой» Apple может не давать распознавание речи. Если тест ниже не пройдёт — открой сайт в Safari и попробуй там.</p>' : ''}
    </section>
    <section class="card">
      <h2>1. Распознавание</h2>
      <p>Нажми и скажи: <b>${esc(PHRASE)}</b></p>
      <button class="btn" id="t-rec" ${canRecognize() ? '' : 'disabled'}>🎤 Сказать</button>
      <p class="mic-result" id="r-rec"></p>
    </section>
    <section class="card">
      <h2>2. Запись себя</h2>
      <p>Запишу 3 секунды и сразу проиграю.</p>
      <button class="btn secondary" id="t-mic" ${canRecord() ? '' : 'disabled'}>🎙️ Записать</button>
      <p class="mic-result" id="r-mic"></p>
    </section>
    <section class="card">
      <h2>Как будем заниматься</h2>
      <p id="mode">${MODE_NAMES[speakMode()]}</p>
      <button class="link-btn" id="reset">Сбросить и выбрать заново</button>
    </section>`;
  el.querySelector('#back').onclick = back;
  const showMode = () => { el.querySelector('#mode').textContent = MODE_NAMES[speakMode()]; };

  el.querySelector('#t-rec').onclick = async (e) => {
    const out = el.querySelector('#r-rec');
    e.target.disabled = true;
    out.textContent = 'Слушаю… говори 🎙️';
    try {
      const alts = await listen();
      const res = scoreSpeech(alts, PHRASE);
      out.innerHTML = `Услышал: «${esc(res.heard)}»<br>${res.ok ? '✅ Работает! Говорение будет с проверкой.' : '🟡 Распознавание работает, но фразу понял не полностью — попробуй ещё раз, чётче.'}`;
      sessionStorage.setItem('piano-speak-mode', 'recognize');
    } catch (err) {
      out.textContent = `❌ ${ERRORS[err.code] || `Ошибка: ${err.code}`}`;
      if (['service-not-allowed', 'network', 'language-not-supported'].includes(err.code) && canRecord()) {
        sessionStorage.setItem('piano-speak-mode', 'record');
        out.textContent += ' Будем заниматься через запись себя.';
      }
    } finally {
      e.target.disabled = false;
      showMode();
    }
  };

  el.querySelector('#t-mic').onclick = async (e) => {
    const out = el.querySelector('#r-mic');
    e.target.disabled = true;
    try {
      const rec = await startRecording();
      out.textContent = 'Идёт запись… скажи что-нибудь';
      await new Promise((r) => setTimeout(r, 3000));
      const url = await rec.stop();
      out.textContent = '▶ Проигрываю…';
      const audio = new Audio(url);
      audio.onended = () => { out.textContent = '✅ Запись работает. Если себя не слышно — проверь громкость.'; };
      audio.play().catch(() => { out.textContent = '✅ Запись есть, но проиграть сразу не дали — нажми ещё раз.'; });
    } catch {
      out.textContent = `❌ ${ERRORS['not-allowed']}`;
    } finally {
      e.target.disabled = false;
    }
  };

  el.querySelector('#reset').onclick = () => {
    sessionStorage.removeItem('piano-speak-mode');
    sessionStorage.removeItem('piano-speak-off');
    showMode();
  };
}
