-- ============ Piano piano: напоминания (push-уведомления) ============
-- Вставить целиком в Supabase → SQL Editor → Run. Запускать можно повторно.
--
-- 1. push_subs   — подписки: «адрес» iPhone для уведомлений (его выдаёт Apple), время и часовой пояс.
-- 2. push_config — ключ отправителя (VAPID). Его создаёт сама функция remind при первом запуске;
--                  наружу он не выдаётся (таблица закрыта для всех, кроме самой базы).
-- 3. push_subscribe / push_unsubscribe — включить/выключить напоминание из приложения.
-- 4. Расписание: каждые 15 минут база вызывает функцию remind, она решает, кому пора напомнить.

create table if not exists public.push_subs (
  endpoint   text primary key,          -- адрес для уведомлений (выдаёт Apple/браузер)
  p256dh     text not null,             -- ключи шифрования уведомления (тоже выдаёт браузер)
  auth       text not null,
  sync_id    text,                      -- отпечаток кода синхронизации: чтобы знать, занимался ли сегодня
  hour       int  not null check (hour between 0 and 23),
  minute     int  not null default 0 check (minute between 0 and 59),
  tz         text not null default 'Europe/Moscow',
  last_sent  date,                      -- день (по местному времени), за который уже напомнили
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on table public.push_subs from anon, authenticated;

create table if not exists public.push_config (
  id     int primary key default 1 check (id = 1),
  vapid  jsonb not null,                -- ключи отправителя (приватная часть никуда не выдаётся)
  public_key text not null              -- публичная часть — её получает приложение
);
alter table public.push_config enable row level security;
revoke all on table public.push_config from anon, authenticated;

-- Доступ к таблицам только у служебной роли (её использует функция remind; наружу она не выдаётся)
grant select, insert, update, delete on table public.push_subs, public.push_config to service_role;
grant select on table public.sync to service_role;

-- Включить напоминание или поменять время (повторный вызов просто обновляет)
create or replace function public.push_subscribe(
  p_endpoint text, p_p256dh text, p_auth text, p_hour int, p_minute int, p_tz text, p_sync_id text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'bad endpoint'; end if;
  if length(p_p256dh) > 200 or length(p_auth) > 100 or length(coalesce(p_tz, '')) > 64 then raise exception 'bad keys'; end if;
  if p_sync_id is not null and p_sync_id !~ '^[0-9a-f]{64}$' then raise exception 'bad sync id'; end if;
  insert into public.push_subs (endpoint, p256dh, auth, hour, minute, tz, sync_id)
  values (p_endpoint, p_p256dh, p_auth, p_hour, p_minute, coalesce(p_tz, 'Europe/Moscow'), p_sync_id)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, hour = excluded.hour, minute = excluded.minute,
        tz = excluded.tz, sync_id = excluded.sync_id,
        -- поменял время — сегодняшнее напоминание снова возможно
        last_sent = case when public.push_subs.hour = excluded.hour and public.push_subs.minute = excluded.minute
                         then public.push_subs.last_sent end;
end $$;

-- Выключить напоминание
create or replace function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;

revoke all on function public.push_subscribe(text, text, text, int, int, text, text) from public;
revoke all on function public.push_unsubscribe(text) from public;
grant execute on function public.push_subscribe(text, text, text, int, int, text, text) to anon;
grant execute on function public.push_unsubscribe(text) to anon;

-- Расписание: каждые 15 минут вызывать функцию remind
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('piano-remind') where exists (select 1 from cron.job where jobname = 'piano-remind');
select cron.schedule(
  'piano-remind',
  '*/15 * * * *',
  $$ select net.http_post(
       url := 'https://gxkklkzpwfjywpbftfnu.supabase.co/functions/v1/remind',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"action": "cron"}'::jsonb
     ) $$
);
