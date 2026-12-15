// ============ Озвучка 🔊 и 🐢 ============
// Используем встроенный синтез речи браузера (Web Speech API): бесплатно, без интернета,
// голос берётся из iPhone/Mac. Звучит ТОЛЬКО по нажатию на кнопку — ничего не играет само.
import { getSetting, setSetting } from './storage.js';
import { esc } from './ui/util.js';
import { LANG } from './lang.js';

const synth = window.speechSynthesis;
const RATE = { normal: 0.95, slow: 0.6 };

export function isSupported() {
  return Boolean(synth && window.SpeechSynthesisUtterance);
}

/** Голоса изучаемого языка, которые есть на устройстве (список может появиться не сразу) */
export function langVoices() {
  if (!isSupported()) return [];
  return synth.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(LANG.code));
}

/** Дождаться, пока браузер загрузит список голосов (на iPhone/Mac бывает задержка) */
export function voicesReady() {
  return new Promise((resolve) => {
    if (!isSupported() || synth.getVoices().length) return resolve();
    synth.addEventListener('voiceschanged', () => resolve(), { once: true });
    setTimeout(resolve, 1500);
  });
}

// Обычные «человеческие» голоса Apple (список — в lang.js). На русском iPhone/Mac их имена
// бывают по-русски («Элис»), поэтому там оба написания.
const GOOD = LANG.goodVoices;
// Голоса-«персонажи» (Grandma, Rocko и т.п.) звучат роботизированно — берём их в последнюю очередь
const NOVELTY = /eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i;

function pickVoice() {
  const voices = langVoices();
  const chosen = getSetting('voice');
  const id = (v) => `${v.name} ${v.voiceURI}`;
  return (
    voices.find((v) => v.name === chosen) ||
    // лучше всего — скачанная «улучшенная» версия хорошего голоса
    voices.find((v) => GOOD.test(id(v)) && /enhanced|premium|улучш/i.test(id(v))) ||
    voices.find((v) => GOOD.test(id(v))) ||
    voices.find((v) => !NOVELTY.test(id(v))) ||
    voices[0] ||
    null
  );
}

let speakId = 0;

/**
 * Произнести текст на изучаемом языке. slow = true — медленно (🐢).
 * onEnd — вызовется, когда фраза договорена (не вызовется, если её прервали другой фразой).
 */
export function speak(text, slow = false, onEnd = null) {
  if (!isSupported()) return false;
  const id = ++speakId;
  synth.cancel(); // если что-то ещё звучит — останавливаем
  const clean = String(text).replace(/[—«»…]/g, ' ').replace(/\s+/g, ' ').trim();
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = LANG.speech;
  const voice = pickVoice();
  if (voice) u.voice = voice;
  u.rate = slow ? RATE.slow : RATE.normal;
  if (onEnd) u.onend = () => { if (id === speakId) onEnd(); };
  synth.speak(u);
  return true;
}

/** Произнести по-русски (для режима «без рук»): любой русский голос устройства */
export function speakRu(text, onEnd = null) {
  if (!isSupported()) return false;
  const id = ++speakId;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(String(text).replace(/[—«»…]/g, ' ').replace(/\s+/g, ' ').trim());
  u.lang = 'ru-RU';
  const ru = synth.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ru'));
  const voice = ru.find((v) => /milena|милена|yuri|юрий/i.test(v.name)) || ru[0];
  if (voice) u.voice = voice;
  u.rate = 1;
  if (onEnd) u.onend = () => { if (id === speakId) onEnd(); };
  synth.speak(u);
  return true;
}

/** Остановить озвучку */
export function stopSpeaking() {
  speakId++;
  if (isSupported()) synth.cancel();
}

export function setVoice(name) {
  setSetting('voice', name);
}

/** HTML двух кнопок 🔊 и 🐢 для текста */
export function sayButtons(text, { small = false } = {}) {
  if (!isSupported()) return '';
  const t = esc(text);
  return `<span class="say ${small ? 'small' : ''}">` +
    `<button type="button" class="say-btn" data-say="${t}" aria-label="Послушать">🔊</button>` +
    `<button type="button" class="say-btn" data-say="${t}" data-slow="1" aria-label="Послушать медленно">🐢</button>` +
    `</span>`;
}

// Один общий обработчик для всех кнопок 🔊/🐢 на странице.
// Ловим нажатие заранее (capture), чтобы оно не «провалилось» дальше —
// например, не перевернуло карточку, на которой лежит кнопка.
document.addEventListener(
  'click',
  (e) => {
    const btn = e.target.closest('[data-say]');
    if (!btn) return;
    e.stopPropagation();
    e.preventDefault();
    speak(btn.dataset.say, btn.dataset.slow === '1');
    btn.classList.remove('pulse');
    void btn.offsetWidth;
    btn.classList.add('pulse');
  },
  true
);
