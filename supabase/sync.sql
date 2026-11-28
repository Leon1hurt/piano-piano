-- ============ Piano piano: база для синхронизации ============
-- Вставить целиком в Supabase → SQL Editor → Run. Запускать можно повторно — ничего не сломается.
--
-- Что здесь происходит:
-- 1. Таблица sync: одна строка = прогресс одного кода.
--    id   — «отпечаток» секретного кода (SHA-256). Сам код в базе не хранится.
--    data — весь прогресс (уроки, повторение, мои слова…).
--    rev  — номер версии: защищает от того, чтобы iPhone и Mac затёрли друг друга.
-- 2. Прямой доступ к таблице закрыт для всех (RLS без правил).
-- 3. Работать с ней можно только через две функции — и только зная отпечаток кода:
--    sync_pull — получить прогресс, sync_push — сохранить.

create table if not exists public.sync (
  id         text primary key,
  data       jsonb not null,
  rev        bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.sync enable row level security;
revoke all on table public.sync from anon, authenticated;

-- Получить прогресс по отпечатку кода. Пустой ответ — такого кода нет.
create or replace function public.sync_pull(p_id text)
returns table (data jsonb, rev bigint)
language sql
security definer
set search_path = ''
as $$
  select s.data, s.rev from public.sync s where s.id = p_id;
$$;

-- Сохранить прогресс.
-- p_rev = 0 — создать новую запись; иначе — номер версии, которую приложение видело последней.
-- Возвращает новый номер версии или null, если запись успел изменить кто-то другой
-- (тогда приложение заново скачает, склеит и попробует ещё раз).
create or replace function public.sync_push(p_id text, p_data jsonb, p_rev bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_rev bigint;
begin
  if p_id !~ '^[0-9a-f]{64}$' then
    raise exception 'bad id';
  end if;
  if pg_column_size(p_data) > 1000000 then -- не больше ~1 МБ на код
    raise exception 'too big';
  end if;

  if p_rev = 0 then
    insert into public.sync (id, data) values (p_id, p_data)
    on conflict (id) do nothing
    returning rev into new_rev;
  else
    update public.sync
       set data = p_data, rev = rev + 1, updated_at = now()
     where id = p_id and rev = p_rev
    returning rev into new_rev;
  end if;
  return new_rev;
end;
$$;

-- Вызывать функции может приложение (публичный ключ), больше ничего
revoke all on function public.sync_pull(text) from public;
revoke all on function public.sync_push(text, jsonb, bigint) from public;
grant execute on function public.sync_pull(text) to anon;
grant execute on function public.sync_push(text, jsonb, bigint) to anon;
