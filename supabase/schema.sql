-- Caudal · vault cifrado de cuentas de prueba
-- Pegar en el SQL Editor de Supabase (una sola vez por proyecto).
--
-- El servidor guarda solo ciphertext: la app cifra cada frase semilla en el
-- navegador con Argon2id + AES-256-GCM. La passphrase nunca llega a Supabase.

create extension if not exists pgcrypto;

-- Salt + verifier por usuario (permite validar la passphrase sin cuentas).
create table if not exists public.vaults (
  user_id uuid primary key references auth.users(id) on delete cascade,
  salt text not null,
  verifier text not null,
  verifier_iv text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.vault_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  ciphertext text not null,
  iv text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vault_accounts_user_idx on public.vault_accounts(user_id);

alter table public.vaults enable row level security;
alter table public.vault_accounts enable row level security;

-- El rol authenticated necesita privilegios de tabla además de las policies.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.vaults to authenticated;
grant select, insert, update, delete on public.vault_accounts to authenticated;

drop policy if exists "vaults own" on public.vaults;
create policy "vaults own" on public.vaults
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "accounts own" on public.vault_accounts;
create policy "accounts own" on public.vault_accounts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists vault_accounts_touch on public.vault_accounts;
create trigger vault_accounts_touch
  before update on public.vault_accounts
  for each row
  execute function public.touch_updated_at();

-- Alias compartidos por admin (no secretos). RLS por usuario.
create table if not exists public.aliases (
  user_id uuid not null references auth.users(id) on delete cascade,
  pkh text not null,
  label text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, pkh)
);

create index if not exists aliases_user_idx on public.aliases(user_id);

alter table public.aliases enable row level security;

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
