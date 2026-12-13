// ============ Синхронизация между iPhone и Mac по секретному коду ============
// Как работает:
// 1. Скачиваем прогресс этого кода из облака (Supabase).
// 2. Склеиваем со своим (merge.js) — ничего не теряется.
// 3. Сохраняем у себя и, если что-то изменилось, отправляем обратно.
// Запускается при открытии приложения, через пару секунд после любого изменения
// и при возвращении в приложение. Без интернета просто ждёт следующего раза.
import { data, applySynced } from './storage.js';
import { merge, syncable, same } from './merge.js';
import { SUPABASE_URL, SUPABASE_KEY } from './sync-config.js';
import { LANG, LANGS } from './lang.js';

const META_KEY = 'piano-piano-sync'; // { code, rev, lastSync } — только на этом устройстве
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // без похожих 0/O, 1/I/L
const CODE_LEN = 16;

export const isConfigured = () => Boolean(SUPABASE_KEY);

// ---------- Код ----------
function meta() {
  try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch { return {}; }
}
function setMeta(m) {
  localStorage.setItem(META_KEY, JSON.stringify(m));
}

export function syncCode() {
  return meta().code || null;
}

export function lastSync() {
  return meta().lastSync || null;
}

/** Новый случайный код вида K7PM-4XQ2-9RTD-HB3W (~79 бит — подобрать невозможно) */
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return chars.match(/.{4}/g).join('-');
}

/** Приводим введённый код к виду XXXX-XXXX-XXXX-XXXX (регистр, пробелы и дефисы не важны) */
export function normalizeCode(input) {
  const raw = input.toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (raw.length !== CODE_LEN || [...raw].some((c) => !ALPHABET.includes(c))) return null;
  return raw.match(/.{4}/g).join('-');
}

/**
 * Отпечаток кода для напоминаний — всегда «основной» (итальянский).
 * Отпечаток немецкого функция напоминаний вычисляет из него сама (см. idOf).
 */
export async function syncId() {
  return syncCode() ? baseId(syncCode()) : null;
}

const sha256 = async (text) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** Основной отпечаток кода: под ним в базе лежит итальянский прогресс */
const baseId = (code) => sha256(`piano-piano:${code}`);

/**
 * В базу уходит не сам код, а его «отпечаток» SHA-256. Код один на оба языка,
 * а строки в базе разные: немецкий = SHA-256('piano-piano-de:' + основной отпечаток).
 */
async function idOf(code, lang = LANG) {
  const base = await baseId(code);
  return lang.code === 'it' ? base : sha256(`${lang.syncSalt}:${base}`);
}

// ---------- Запросы к базе ----------
async function rpc(fn, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new SyncError(navigator.onLine === false ? 'Нет интернета' : 'Сервер не отвечает');
  }
  if (!res.ok) {
    console.warn('Синхронизация:', res.status, await res.text().catch(() => ''));
    throw new SyncError(res.status >= 500 ? 'Сервер не отвечает' : 'Ошибка синхронизации');
  }
  return res.json();
}

class SyncError extends Error {}

async function pull(id) {
  const rows = await rpc('sync_pull', { p_id: id });
  return rows[0] || null; // { data, rev } или null
}

async function push(id, payload, rev) {
  return rpc('sync_push', { p_id: id, p_data: payload, p_rev: rev }); // новый rev или null при конфликте
}

// ---------- Основной цикл ----------
let running = null;
let again = false;

/** Синхронизировать сейчас. Возвращает { changed } — пришло ли что-то новое с другого устройства. */
export function syncNow() {
  if (!isConfigured() || !syncCode()) return Promise.resolve({ changed: false });
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      let changed = false;
      do {
        again = false;
        changed = (await syncOnce()) || changed;
      } while (again);
      setStatus({ ok: true });
      if (changed) window.dispatchEvent(new CustomEvent('synced-changes'));
      return { changed };
    } catch (err) {
      setStatus({ ok: false, error: err instanceof SyncError ? err.message : 'Ошибка синхронизации' });
      if (!(err instanceof SyncError)) console.warn(err);
      throw err;
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce() {
  const m = meta();
  const id = await idOf(m.code);
  for (let attempt = 0; attempt < 3; attempt++) {
    const remote = await pull(id);
    const local = syncable(data());
    const merged = remote ? merge(local, remote.data) : local;
    const changedHere = !same(merged, local);
    if (changedHere) applySynced(merged);
    if (remote && same(merged, remote.data)) {
      setMeta({ ...m, rev: remote.rev, lastSync: Date.now() });
      return changedHere;
    }
    const rev = await push(id, merged, remote ? remote.rev : 0);
    if (rev !== null) {
      setMeta({ ...m, rev, lastSync: Date.now() });
      return changedHere;
    }
    // Пока склеивали, другое устройство успело сохранить — повторяем
  }
  throw new SyncError('Не получилось — попробую позже');
}

// ---------- Подключение и отключение ----------

/** Создать новый код и выгрузить в облако прогресс этого устройства */
export async function createCode() {
  const code = newCode();
  setMeta({ code });
  try {
    await syncNow();
  } catch (err) {
    setMeta({});
    throw err;
  }
  window.dispatchEvent(new CustomEvent('sync-code-changed'));
  return code;
}

/** Подключить устройство к существующему коду (прогресс склеится) */
export async function joinCode(input) {
  const code = normalizeCode(input);
  if (!code) throw new SyncError('Код выглядит неправильно: нужно 16 букв и цифр');
  // Код могли создать, когда был открыт другой язык, — ищем его прогресс по всем языкам
  let found = false;
  for (const lang of Object.values(LANGS)) {
    if (await pull(await idOf(code, lang))) { found = true; break; }
  }
  if (!found) throw new SyncError('Такого кода нет. Проверь, нет ли опечатки');
  setMeta({ code });
  await syncNow();
  window.dispatchEvent(new CustomEvent('sync-code-changed'));
  return code;
}

/** Отключить синхронизацию на этом устройстве (прогресс здесь и в облаке остаётся) */
export function disconnect() {
  localStorage.removeItem(META_KEY);
  setStatus(null);
  window.dispatchEvent(new CustomEvent('sync-code-changed'));
}

// ---------- Состояние для экрана настроек ----------
let status = null; // { ok, error? }
export const syncStatus = () => status;
function setStatus(s) {
  status = s;
  window.dispatchEvent(new CustomEvent('sync-status'));
}

// ---------- Автоматический запуск ----------
let timer = null;
export function startAutoSync() {
  if (!isConfigured()) return;
  const soon = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(() => syncNow().catch(() => {}), ms);
  };
  // Любое изменение прогресса → через 3 секунды отправляем (несколько изменений подряд — одной отправкой)
  window.addEventListener('progress-saved', () => soon(3000));
  // Вернулся в приложение — забираем новое с другого устройства; уходишь — отправляем сразу
  document.addEventListener('visibilitychange', () => soon(document.hidden ? 0 : 500));
  window.addEventListener('online', () => soon(500));
  soon(300);
}
