-- Alias compartidos por admin. No son secretos: se guardan en texto plano.
-- RLS por usuario; cada admin ve y edita solo sus propios alias.
--
-- Ejecutar una sola vez en el SQL Editor de Supabase. Si ya corriste
-- schema.sql, podés correr solo este archivo.

create extension if not exists pgcrypto;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.aliases (
  user_id uuid not null references auth.users(id) on delete cascade,
  pkh text not null,
  label text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, pkh)
);

create index if not exists aliases_user_idx on public.aliases(user_id);

alter table public.aliases enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.aliases to authenticated;

drop policy if exists "aliases own" on public.aliases;
create policy "aliases own" on public.aliases
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop trigger if exists aliases_touch on public.aliases;
create trigger aliases_touch
  before update on public.aliases
  for each row
  execute function public.touch_updated_at();
