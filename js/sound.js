// ============ Звуки за правильный и неправильный ответ ============
// Звуки не из файлов, а синтезируются прямо в браузере (Web Audio) — бесплатно и без загрузки.
// Выключаются в настройках.
import { getSetting } from './storage.js';
import { isSilent } from './silent.js';

const on = () => getSetting('sounds') && !isSilent();

let ctx = null;

function tone(freq, start, duration, type = 'sine', volume = 0.15) {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume(); // iPhone «будит» звук только после нажатия
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = ctx.currentTime + start;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration);
}

export function playCorrect() {
  if (!on()) return;
  tone(660, 0, 0.12);       // ми
  tone(880, 0.1, 0.22);     // ля — «динь-дон» вверх
}

export function playWrong() {
  if (!on()) return;
  tone(196, 0, 0.25, 'triangle', 0.18); // низкий короткий звук
}

export function playFinish() {
  if (!on()) return;
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25)); // до-ми-соль-до
}
