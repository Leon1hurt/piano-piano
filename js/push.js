// ============ Напоминания (push-уведомления) ============
// Как работает:
// 1. Приложение просит у iPhone разрешение и получает «адрес» для уведомлений (подписку).
// 2. Отправляет его в базу вместе со временем напоминания и часовым поясом.
// 3. Каждые 15 минут функция remind в Supabase проверяет, пора ли напомнить,
//    и, если сегодня ещё не занимался, отправляет уведомление через Apple.
import { SUPABASE_URL, SUPABASE_KEY } from './sync-config.js';
import { syncId } from './sync.js';

const KEY = 'piano-piano-push'; // { endpoint, hour, minute } — только на этом устройстве
const FN_URL = `${SUPABASE_URL}/functions/v1/remind`;

export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Что можно на этом устройстве: 'ok' | 'install' (нужно открыть с экрана «Домой») | 'unsupported' */
export function pushSupport() {
  const api = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && !isInstalled()) return 'install';
  return api ? 'ok' : 'unsupported';
}

export function pushState() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
const setState = (s) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));

export const permission = () => ('Notification' in window ? Notification.permission : 'denied');

// ---------- Запросы ----------
async function callFn(body) {
  let res;
  try {
    res = await fetch(FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Нет связи с сервером');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error === 'not subscribed' ? 'Напоминание не найдено на сервере — включи заново' : 'Ошибка сервера');
  return data;
}

async function rpc(fn, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Нет связи с сервером');
  }
  if (!res.ok) throw new Error('Ошибка сервера');
}

function base64UrlToBytes(s) {
  const b64 = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function register(sub, hour, minute) {
  const { endpoint, keys } = sub.toJSON();
  await rpc('push_subscribe', {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_hour: hour,
    p_minute: minute,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow',
    p_sync_id: await syncId(),
  });
  setState({ endpoint, hour, minute });
}

// ---------- Включить / поменять время / выключить ----------

/** Вызывать прямо из нажатия на кнопку: iPhone спрашивает разрешение только в ответ на нажатие */
export async function enablePush(hour = 19, minute = 0) {
  const perm = await Notification.requestPermission(); // первым делом — пока «нажатие» ещё действует
  if (perm !== 'granted') {
    throw new Error(perm === 'denied'
      ? 'Уведомления запрещены. Разреши их: Настройки iPhone → Уведомления → Piano piano'
      : 'Нужно нажать «Разрешить»');
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await callFn({ action: 'key' });
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) });
  }
  await register(sub, hour, minute);
}

export async function setPushTime(hour, minute) {
  const sub = await currentSubscription();
  if (!sub) throw new Error('Напоминание выключено — включи заново');
  await register(sub, hour, minute);
}

export async function disablePush() {
  const sub = await currentSubscription();
  const endpoint = sub?.endpoint || pushState()?.endpoint;
  if (endpoint) await rpc('push_unsubscribe', { p_endpoint: endpoint }).catch(() => {});
  await sub?.unsubscribe().catch(() => {});
  setState(null);
}

export async function testPush() {
  const sub = await currentSubscription();
  if (!sub) throw new Error('Напоминание выключено — включи заново');
  const { ok } = await callFn({ action: 'test', endpoint: sub.endpoint });
  if (!ok) throw new Error('Apple не приняла уведомление. Выключи и включи напоминание заново');
}

async function currentSubscription() {
  if (pushSupport() !== 'ok') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) || null;
}

/**
 * При открытии приложения: обновляем подписку на сервере (адрес от Apple иногда меняется,
 * а после подключения кода синхронизации сервер должен узнать новый отпечаток).
 */
export async function refreshPush() {
  const state = pushState();
  if (!state || pushSupport() !== 'ok' || permission() !== 'granted') return;
  const sub = await currentSubscription();
  if (!sub) { setState(null); return; } // подписку убрали в настройках iPhone
  await register(sub, state.hour, state.minute).catch(() => {});
}

export function startPushRefresh() {
  setTimeout(() => refreshPush(), 2000);
  window.addEventListener('sync-code-changed', () => refreshPush());
}
