// ============ Piano piano: отправка напоминаний ============
// Supabase Edge Function «remind». Настройка: Verify JWT — выключено (функцию вызывают
// расписание и приложение; ничего секретного она наружу не отдаёт).
//
// Что умеет (POST, JSON):
//   { action: 'key' }              → { publicKey } — публичный ключ для подписки в приложении
//   { action: 'test', endpoint }   → прислать тестовое уведомление на эту подписку
//   { action: 'cron' }             → раз в 15 минут: напомнить тем, у кого настало время
//                                    и кто сегодня ещё не занимался
//
// Ключ отправителя (VAPID) создаётся здесь же при первом запуске и хранится в закрытой
// таблице push_config. Его никто не видит и не вводит вручную.
import * as webpush from 'jsr:@negrel/webpush@0.5.0';
import { createClient } from 'jsr:@supabase/supabase-js@2';

// Служебный ключ функция получает от Supabase сама (переменные окружения), в коде его нет
function serviceKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    return keys.default || Object.values(keys)[0];
  } catch {
    return '';
  }
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey() as string, {
  auth: { persistSession: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---------- Ключ отправителя ----------
let server: webpush.ApplicationServer | null = null;
let publicKey = '';

async function appServer() {
  if (server) return server;
  let { data: row, error } = await db.from('push_config').select('vapid, public_key').eq('id', 1).maybeSingle();
  if (error) throw new Error(`push_config: ${error.message}`);
  if (!row) {
    // Первый запуск: создаём ключи и сохраняем (если параллельно уже создали — берём сохранённые)
    const keys = await webpush.generateVapidKeys({ extractable: true });
    const saved = await db.from('push_config').upsert(
      { id: 1, vapid: await webpush.exportVapidKeys(keys), public_key: await webpush.exportApplicationServerKey(keys) },
      { onConflict: 'id', ignoreDuplicates: true },
    );
    if (saved.error) throw new Error(`push_config save: ${saved.error.message}`);
    ({ data: row } = await db.from('push_config').select('vapid, public_key').eq('id', 1).single());
  }
  const vapidKeys = await webpush.importVapidKeys(row!.vapid, { extractable: false });
  server = await webpush.ApplicationServer.new({ contactInformation: 'https://leon1hurt.github.io/piano-piano/', vapidKeys });
  publicKey = row!.public_key;
  return server;
}

type Sub = { endpoint: string; p256dh: string; auth: string; sync_id: string | null; hour: number; minute: number; tz: string; last_sent: string | null };

async function send(sub: Sub, payload: Record<string, string>) {
  const subscriber = (await appServer()).subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } });
  try {
    await subscriber.pushTextMessage(JSON.stringify(payload), { ttl: 4 * 3600, urgency: webpush.Urgency.High, topic: 'reminder' });
    return true;
  } catch (err) {
    const status = err instanceof webpush.PushMessageError ? err.response.status : 0;
    console.warn('push failed', status, String(err));
    // Подписки больше нет (выключили уведомления или удалили приложение) — убираем
    if (status === 404 || status === 410) await db.from('push_subs').delete().eq('endpoint', sub.endpoint);
    return false;
  }
}

// ---------- Местное время подписчика ----------
function localNow(tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};

type Day = { learned?: number; reviewed?: number; session?: boolean };
const studied = (d?: Day) => Boolean(d && ((d.learned || 0) > 0 || (d.reviewed || 0) > 0 || d.session));

/** SHA-256 в виде hex — так же, как в js/sync.js */
async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Прогресс по обоим языкам. Итальянский лежит под sync_id,
 * немецкий — под SHA-256('piano-piano-de:' + sync_id) (см. idOf в js/sync.js).
 * Возвращает список прогрессов (пустой, если ничего нет).
 */
async function progressOf(syncId: string | null) {
  if (!syncId) return [];
  const ids = [syncId, await sha256(`piano-piano-de:${syncId}`)];
  const { data } = await db.from('sync').select('data').in('id', ids);
  return (data || []).map((r: any) => r.data).filter(Boolean);
}

/** Текст напоминания по прогрессу (или null, если сегодня уже занимался хоть одним языком) */
function reminderFor(all: any[], today: string) {
  if (!all.length) return { title: 'Piano piano 🍅', body: 'Пора позаниматься! Piano piano — потихоньку, но каждый день.', url: './' };
  if (all.some((p) => studied((p.log || {})[today]))) return null;
  // Серия — самая длинная из языков; слова к повторению — сумма
  let streak = 0;
  for (const p of all) {
    const log: Record<string, Day> = p.log || {};
    let n = 0;
    for (let d = addDays(today, -1); studied(log[d]); d = addDays(d, -1)) n++;
    streak = Math.max(streak, n);
  }
  const due = all.reduce((sum, p) => sum + Object.values(p.srs || {}).filter((c: any) => c.due <= today).length, 0);
  const dueText = due ? `${due} ${plural(due, 'слово ждёт', 'слова ждут', 'слов ждут')} повторения.` : 'Самое время для нового урока.';
  if (streak > 0) {
    return { title: `🔥 Серия ${streak} ${plural(streak, 'день', 'дня', 'дней')} — не прерывай!`, body: `${dueText} 10 минут — и серия продолжается.`, url: './' };
  }
  return { title: 'Piano piano 🍅', body: `${dueText} Начнём новую серию?`, url: './' };
}

async function cron() {
  const { data: subs, error } = await db.from('push_subs').select('*');
  if (error) throw new Error(`push_subs: ${error.message}`);
  let sent = 0;
  for (const sub of (subs || []) as Sub[]) {
    const now = localNow(sub.tz);
    const target = sub.hour * 60 + sub.minute;
    // Пора: время наступило, сегодня ещё не напоминали, и прошло не больше 3 часов (не будим ночью)
    if (now.minutes < target || now.minutes > target + 180 || sub.last_sent === now.date) continue;
    const msg = reminderFor(await progressOf(sub.sync_id), now.date);
    if (msg && (await send(sub, msg))) sent++;
    // Отмечаем день в любом случае: напомнили или он уже позанимался
    await db.from('push_subs').update({ last_sent: now.date }).eq('endpoint', sub.endpoint);
  }
  return { checked: subs?.length || 0, sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === 'key') {
      await appServer();
      return json({ publicKey });
    }
    if (body.action === 'test') {
      const { data: sub } = await db.from('push_subs').select('*').eq('endpoint', String(body.endpoint || '')).maybeSingle();
      if (!sub) return json({ error: 'not subscribed' }, 404);
      const ok = await send(sub as Sub, { title: 'Piano piano 🎉', body: 'Работает! Так будут выглядеть напоминания. A domani!', url: './' });
      return json({ ok });
    }
    if (body.action === 'cron') return json(await cron());
    return json({ error: 'unknown action' }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: 'server error', detail: String((err as Error)?.message || err).slice(0, 200) }, 500);
  }
});
