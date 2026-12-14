// ============ Режим «🔇 Без звука» ============
// Для метро без наушников и тихих мест: задания на слух и говорение (диктант, «услышь и выбери»,
// «скажи вслух») заменяются переводом с русского, звуки за ответы молчат.
// Включается только на сегодня — завтра выключится сам, чтобы не забыть про аудирование.
// Хранится на этом устройстве (не синхронизируется): тишина нужна здесь и сейчас.
import { today } from './srs.js';

const KEY = 'aeterna-silent';

export function isSilent() {
  return localStorage.getItem(KEY) === today();
}

export function setSilent(on) {
  if (on) localStorage.setItem(KEY, today());
  else localStorage.removeItem(KEY);
}

/** Задания, для которых нужен звук или голос, — без звука становятся переводом */
const NEEDS_SOUND = new Set(['dictation', 'hear', 'speak']);

export function silentSwap(ex) {
  return isSilent() && NEEDS_SOUND.has(ex.type) && ex.word?.ex && ex.word?.exRu ? { ...ex, type: 'translate' } : ex;
}
