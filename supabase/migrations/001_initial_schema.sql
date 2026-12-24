-- Ledgerly initial schema, deduplication join table, hard-delete semantics, and RLS.

create extension if not exists pgcrypto;

-- 1. users (mirrors auth.users; id MUST equal auth.users.id for RLS auth.uid() checks)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  google_sub text unique not null,
  email text not null,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, google_sub, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'sub', new.raw_user_meta_data->>'provider_id', new.id::text),
    coalesce(new.email, '')
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. statements (hard-deleted per F22; no deleted_at column)
create table if not exists public.statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null check (status in ('uploading', 'processing', 'needs_password', 'needs_review', 'ready', 'failed')),
  extracted_total_debit numeric(12,2),
  statement_declared_total numeric(12,2),
  totals_match_status text not null default 'unverifiable' check (totals_match_status in ('matches', 'mismatch', 'unverifiable')),
  bank_label text,
  uploaded_at timestamptz not null default now()
);

-- 3. statement_files
create table if not exists public.statement_files (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.statements(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  page_order int not null check (page_order >= 1),
  source_type text not null check (source_type in ('pdf', 'jpg', 'png')),
  password_required boolean not null default false,
  storage_path text not null
);

-- 4. payees
create table if not exists public.payees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  identifier text,
  raw_name text not null,
  alias text,
  merged_into_id uuid references public.payees(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. transactions (deduped across statements via user_id + reference_number)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  payee_id uuid references public.payees(id) on delete set null,
  txn_date date not null,
  description_raw text not null,
  amount numeric(12,2) not null check (amount > 0),
  direction text not null check (direction in ('debit', 'credit')),
  reference_number text,
  is_cash_withdrawal boolean not null default false,
  is_own_account boolean not null default false,
  is_uncertain boolean not null default false,
  uncertain_reason text,
  is_corrected boolean not null default false,
  dedup_key text generated always as (
    case
      when reference_number is not null
        then encode(digest(user_id::text || reference_number, 'sha256'), 'hex')
      else null
    end
  ) stored
);

create unique index if not exists transactions_user_ref_unique
  on public.transactions (user_id, reference_number)
  where reference_number is not null;

-- 6. statement_transactions (many-to-many so deleting one statement keeps shared transactions)
create table if not exists public.statement_transactions (
  statement_id uuid not null references public.statements(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (statement_id, transaction_id)
);

-- Remove orphan transactions once their last referencing statement is deleted
create or replace function public.cleanup_orphan_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.statement_transactions where transaction_id = old.transaction_id
  ) then
    delete from public.transactions where id = old.transaction_id;
  end if;
  return old;
end;
$$;

drop trigger if exists on_statement_transaction_deleted on public.statement_transactions;
create trigger on_statement_transaction_deleted
  after delete on public.statement_transactions
  for each row execute function public.cleanup_orphan_transaction();

-- 7. payee_merges
create table if not exists public.payee_merges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  primary_payee_id uuid not null references public.payees(id) on delete cascade,
  merged_payee_id uuid not null references public.payees(id) on delete cascade,
  merged_at timestamptz not null default now(),
  unmerged_at timestamptz
);

-- Row-Level Security (F1: a user sees only their own data)
alter table public.users enable row level security;
alter table public.statements enable row level security;
alter table public.statement_files enable row level security;
alter table public.payees enable row level security;
alter table public.transactions enable row level security;
alter table public.statement_transactions enable row level security;
alter table public.payee_merges enable row level security;

create policy "users_own_row" on public.users
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "statements_own_rows" on public.statements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "statement_files_own_rows" on public.statement_files
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "payees_own_rows" on public.payees
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "transactions_own_rows" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "statement_transactions_own_rows" on public.statement_transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "payee_merges_own_rows" on public.payee_merges
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
