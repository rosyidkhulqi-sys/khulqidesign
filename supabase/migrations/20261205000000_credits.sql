-- Khulqidesign credits: a wallet per user, kept as a ledger that is only ever
-- added to. Prices live in supabase/functions/_shared/credits.ts.
--
-- credit_lots: each grant (a pack bought, a gift, a refund) with what is left
--   of it and when it expires; spending takes from the lot that expires first.
-- credit_ledger: every grant and spend, never edited or deleted; ref is unique,
--   so a Dodo webhook sent twice or a retried request can't count twice.
-- Only the service role (the edge functions) may change credits; a user may
-- only read their own rows.

create table public.credit_lots (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null check (amount > 0),
  remaining integer not null check (remaining >= 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (remaining <= amount)
);
create index credit_lots_user_open on public.credit_lots (user_id, expires_at) where remaining > 0;

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('pack', 'gift', 'refund', 'ai', 'download', 'expired', 'admin')),
  ref text not null unique,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index credit_ledger_user on public.credit_ledger (user_id, created_at desc);

alter table public.credit_lots enable row level security;
alter table public.credit_ledger enable row level security;
create policy "own lots" on public.credit_lots for select using (auth.uid() = user_id);
create policy "own ledger" on public.credit_ledger for select using (auth.uid() = user_id);

-- what a user can spend now
create or replace function public.credit_balance(p_user uuid)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(remaining), 0)::integer from credit_lots
  where user_id = p_user and remaining > 0 and expires_at > now();
$$;

-- add credits; the same ref twice does nothing and returns false
create or replace function public.credit_grant(p_user uuid, p_amount integer, p_reason text, p_ref text, p_days integer default 365, p_detail jsonb default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  insert into credit_ledger (user_id, delta, reason, ref, detail) values (p_user, p_amount, p_reason, p_ref, p_detail)
    on conflict (ref) do nothing;
  if not found then return false; end if;
  insert into credit_lots (user_id, amount, remaining, expires_at) values (p_user, p_amount, p_amount, now() + make_interval(days => p_days));
  return true;
end $$;

-- take credits, oldest-expiring first; all or nothing. Returns the balance
-- left, or raises 'insufficient_credits'. The same ref twice does nothing.
create or replace function public.credit_spend(p_user uuid, p_amount integer, p_reason text, p_ref text, p_detail jsonb default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  need integer := p_amount;
  lot record;
  take integer;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if exists (select 1 from credit_ledger where ref = p_ref) then return credit_balance(p_user); end if;
  -- lock this user's open lots so two requests can't spend the same credits
  if (select coalesce(sum(remaining), 0) from (
        select remaining from credit_lots where user_id = p_user and remaining > 0 and expires_at > now() for update
      ) l) < p_amount then
    raise exception 'insufficient_credits';
  end if;
  for lot in select id, remaining from credit_lots
      where user_id = p_user and remaining > 0 and expires_at > now() order by expires_at, id loop
    exit when need = 0;
    take := least(lot.remaining, need);
    update credit_lots set remaining = remaining - take where id = lot.id;
    need := need - take;
  end loop;
  insert into credit_ledger (user_id, delta, reason, ref, detail) values (p_user, -p_amount, p_reason, p_ref, p_detail);
  return credit_balance(p_user);
end $$;

-- give back a spend that failed (the AI returned no picture): once per ref
create or replace function public.credit_refund(p_ref text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  select user_id, -delta as amount into s from credit_ledger where ref = p_ref and delta < 0;
  if not found then return false; end if;
  return credit_grant(s.user_id, s.amount, 'refund', 'refund:' || p_ref, 365, jsonb_build_object('for', p_ref));
end $$;

-- only the edge functions (service role) may move credits
revoke all on function public.credit_grant(uuid, integer, text, text, integer, jsonb) from public, anon, authenticated;
revoke all on function public.credit_spend(uuid, integer, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.credit_refund(text) from public, anon, authenticated;
revoke all on function public.credit_balance(uuid) from public, anon, authenticated;
grant execute on function public.credit_grant(uuid, integer, text, text, integer, jsonb) to service_role;
grant execute on function public.credit_spend(uuid, integer, text, text, jsonb) to service_role;
grant execute on function public.credit_refund(text) to service_role;
grant execute on function public.credit_balance(uuid) to service_role;
