// ============ Говорение: распознавание речи и запись себя ============
// 1) Распознавание (Web Speech API, SpeechRecognition): бесплатно, встроено в браузер.
//    На iPhone/Mac в Safari его делает Apple (как диктовка Siri), в Chrome — Google.
//    В приложении «на экране Домой» на iPhone может не работать (ограничение Apple) —
//    тогда остаётся запасной вариант.
// 2) Запасной вариант — запись себя (MediaRecorder): записал фразу, прослушал,
//    сравнил с образцом 🔊 и сам решил, похоже ли.
// Микрофон включается ТОЛЬКО по нажатию кнопки 🎤, браузер один раз спросит разрешение.
import { stripAccents } from './check.js';
import { LANG } from './lang.js';

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export const canRecognize = () => Boolean(Recognition);
export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

/** Понятные сообщения для ошибок распознавания */
export const ERRORS = {
  'not-allowed': 'Нет доступа к микрофону. Разреши микрофон для этого сайта (на iPhone: Настройки → Safari → Микрофон).',
  'service-not-allowed': 'Распознавание речи здесь недоступно.',
  'no-speech': 'Ничего не услышал — попробуй сказать громче и ближе к телефону.',
  'audio-capture': 'Не нашёл микрофон.',
  network: 'Нет связи с сервисом распознавания (нужен интернет).',
  aborted: 'Остановлено.',
  'language-not-supported': `${LANG.name} язык распознавания недоступен на этом устройстве.`,
};

/** Ошибки, после которых распознавание пробовать бессмысленно — переходим на запись себя */
export const FATAL = new Set(['service-not-allowed', 'network', 'language-not-supported', 'audio-capture']);

let active = null;

/**
 * Слушает одну фразу на изучаемом языке.
 * Возвращает Promise со списком вариантов того, что услышано: ['buongiorno a tutti', ...]
 * или ошибкой с полем code (см. ERRORS).
 */
export function listen({ lang = LANG.speech, maxMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!Recognition) return reject(Object.assign(new Error('unsupported'), { code: 'service-not-allowed' }));
    window.speechSynthesis?.cancel(); // чтобы 🔊 не попал в микрофон
    stop();
    const r = new Recognition();
    active = r;
    r.lang = lang;
    r.interimResults = false;
    r.continuous = false;
    r.maxAlternatives = 5;
    let done = false;
    const finish = (fn, arg) => { if (!done) { done = true; clearTimeout(timer); active = null; fn(arg); } };
    const timer = setTimeout(() => { try { r.stop(); } catch { /* уже остановлено */ } }, maxMs);
    r.onresult = (e) => {
      const alts = [];
      for (const res of e.results) for (const alt of res) alts.push(alt.transcript.trim());
      finish(resolve, alts.filter(Boolean));
    };
    r.onerror = (e) => finish(reject, Object.assign(new Error(e.error), { code: e.error }));
    r.onend = () => finish(reject, Object.assign(new Error('no-speech'), { code: 'no-speech' }));
    try { r.start(); } catch (err) { finish(reject, Object.assign(err, { code: 'service-not-allowed' })); }
  });
}

/**
 * Диктовка длинного ответа (устный экзамен): слушает, пока не нажмёшь «стоп» или не пройдёт maxMs.
 * Возвращает { done: Promise<текст>, stop() }. Ошибки — как в listen().
 */
export function dictate({ lang = LANG.speech, maxMs = 60000 } = {}) {
  let r = null;
  const done = new Promise((resolve, reject) => {
    if (!Recognition) return reject(Object.assign(new Error('unsupported'), { code: 'service-not-allowed' }));
    window.speechSynthesis?.cancel();
    stop();
    r = new Recognition();
    active = r;
    r.lang = lang;
    r.interimResults = false;
    r.continuous = true;
    const parts = [];
    const timer = setTimeout(() => { try { r.stop(); } catch { /* уже */ } }, maxMs);
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) parts.push(e.results[i][0].transcript.trim());
      }
    };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') { clearTimeout(timer); active = null; reject(Object.assign(new Error(e.error), { code: e.error })); } };
    r.onend = () => { clearTimeout(timer); active = null; resolve(parts.join(' ')); };
    try { r.start(); } catch (err) { clearTimeout(timer); reject(Object.assign(err, { code: 'service-not-allowed' })); }
  });
  return { done, stop: () => { try { r?.stop(); } catch { /* уже */ } } };
}

/** Остановить распознавание (если идёт) */
export function stop() {
  if (active) { try { active.stop(); } catch { /* ничего */ } active = null; }
}

// Числа: распознавание часто пишет «2» вместо «due»
const NUM = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci',
  'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove', 'venti'];
// Апостроф убираем совсем: «dov'è» и услышанное «dove» — одно и то же, «l'acqua» = «lacqua»
const words = (s) => stripAccents(String(s).toLowerCase().replace(/[’']/g, '').replace(/\d+/g, (d) => NUM[+d] || d))
  .replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(Boolean);

/** Похожи ли слова (одна буква разницы прощается: распознавание иногда путает окончания) */
function near(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}

/**
 * Насколько сказанное похоже на фразу.
 * heard — варианты распознавания, expected — фраза-образец.
 * Возвращает { ok, score (0..1), heard (лучший вариант), marks: [{ w, ok }] } — marks по словам образца.
 */
export function scoreSpeech(heard, expected) {
  const shown = String(expected).replace(/\s+/g, ' ').trim().split(' ');
  // Слова образца по отдельности + из какого «показанного» слова каждое (dov'è → dov, e)
  const exp = [];
  const from = [];
  shown.forEach((w, k) => words(w).forEach((part) => { exp.push(part); from.push(k); }));
  let best = null;
  for (const h of heard) {
    const got = words(h);
    // Наибольшая общая подпоследовательность слов: порядок важен, лишние слова не страшны
    const n = exp.length, m = got.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = near(exp[i], got[j]) ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const hit = new Array(n).fill(false);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (near(exp[i], got[j]) && dp[i][j] === 1 + dp[i + 1][j + 1]) { hit[i] = true; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    const score = n ? hit.filter(Boolean).length / n : 0;
    if (!best || score > best.score) {
      const okWord = shown.map((_, k) => from.every((f, x) => f !== k || hit[x]));
      best = { score, heard: h, marks: shown.map((w, k) => ({ w, ok: okWord[k] })) };
    }
  }
  if (!best) return { ok: false, score: 0, heard: '', marks: shown.map((w) => ({ w, ok: false })) };
  return { ...best, ok: best.score >= 0.75 };
}

/**
 * Запись себя. start() включает микрофон и начинает запись;
 * stop() останавливает и возвращает ссылку на звук (для <audio>).
 */
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start();
  return {
    stop: () => new Promise((resolve) => {
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop()); // выключаем микрофон
        resolve(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/mp4' })));
      };
      rec.stop();
    }),
  };
}
