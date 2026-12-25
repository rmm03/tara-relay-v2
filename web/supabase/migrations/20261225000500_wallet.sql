-- TaraRelay M5: shared expense ledger in integer centavos.
-- Wallet writes stay open after a trip ends, because people settle up later.

create type public.expense_category as enum ('Fuel', 'Tolls', 'Food', 'Stay', 'Other');

create table public.expenses (
  id uuid primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  created_by uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 65),
  category public.expense_category not null,
  payer_id uuid not null,
  amount bigint not null check (amount between 1 and 99999999999),
  currency text not null default 'PHP' check (currency = 'PHP'),
  revision integer not null default 1,
  last_request_id uuid not null,
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (trip_id, id),
  foreign key (trip_id, created_by) references public.trip_members (trip_id, id),
  foreign key (trip_id, payer_id) references public.trip_members (trip_id, id)
);
create index expenses_trip on public.expenses (trip_id) where voided_at is null;

create table public.expense_shares (
  trip_id uuid not null,
  expense_id uuid not null,
  member_id uuid not null,
  amount bigint not null check (amount >= 0),
  primary key (expense_id, member_id),
  foreign key (trip_id, expense_id) references public.expenses (trip_id, id) on delete cascade,
  foreign key (trip_id, member_id) references public.trip_members (trip_id, id)
);

create table public.settlements (
  id uuid primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  from_id uuid not null,
  to_id uuid not null check (to_id <> from_id),
  amount bigint not null check (amount between 1 and 99999999999),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  foreign key (trip_id, from_id) references public.trip_members (trip_id, id),
  foreign key (trip_id, to_id) references public.trip_members (trip_id, id)
);
create index settlements_trip on public.settlements (trip_id);

/* Every earlier version of an expense, for disputes. Not exposed by the API. */
create table private.expense_history (
  expense_id uuid not null,
  revision integer not null,
  replaced_by uuid,
  replaced_at timestamptz not null default now(),
  expense jsonb not null,
  shares jsonb not null,
  primary key (expense_id, revision)
);

alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
create policy "members read expenses" on public.expenses for select to authenticated using (private.member_id(trip_id) is not null);
create policy "members read shares" on public.expense_shares for select to authenticated using (private.member_id(trip_id) is not null);
create policy "members read settlements" on public.settlements for select to authenticated using (private.member_id(trip_id) is not null);
grant select on public.expenses, public.expense_shares, public.settlements to authenticated;

/* Locks the expense, checks the caller may change it, and archives the current version. */
create function private.archive_expense(p_trip uuid, p_id uuid, p_member uuid, p_expected_revision integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_expense public.expenses;
begin
  select * into v_expense from public.expenses where id = p_id and trip_id = p_trip and voided_at is null for update;
  if v_expense.id is null or v_expense.revision <> p_expected_revision then perform private.fail('CONFLICT'); end if;
  if v_expense.created_by <> p_member and (select role from public.trip_members where id = p_member) = 'member' then perform private.fail('FORBIDDEN'); end if;
  insert into private.expense_history (expense_id, revision, replaced_by, expense, shares)
  values (p_id, v_expense.revision, p_member, to_jsonb(v_expense),
    (select jsonb_object_agg(member_id, amount) from public.expense_shares where expense_id = p_id));
end $$;

/* p_shares is { memberId: centavos }. Expense and shares commit together. */
create function public.save_expense(p_trip_id uuid, p_id uuid, p_name text, p_category public.expense_category, p_payer_id uuid, p_amount bigint, p_shares jsonb, p_expected_revision integer, p_request_id uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.require_member(p_trip_id);
  v_revision integer;
begin
  -- Concurrent retries of one request must queue here, or both would pass the replay check.
  perform pg_advisory_xact_lock(hashtextextended('expense:' || p_id::text, 0));
  select revision into v_revision from public.expenses where id = p_id and trip_id = p_trip_id and last_request_id = p_request_id;
  if found then return v_revision; end if;

  if jsonb_typeof(p_shares) is distinct from 'object'
     or exists (select 1 from jsonb_each_text(p_shares) where value !~ '^\d{1,11}$')
     or (select sum(value::bigint) from jsonb_each_text(p_shares)) is distinct from p_amount
  then perform private.fail('SHARES_MISMATCH'); end if;

  -- People who left keep their existing shares but cannot be added to new costs.
  if exists (
    select 1 from (select key::uuid as id from jsonb_each_text(p_shares) union select p_payer_id) as named
    left join public.trip_members m on m.id = named.id and m.trip_id = p_trip_id
    where m.id is null or (m.removed_at is not null
      and not exists (select 1 from public.expense_shares s where s.expense_id = p_id and s.member_id = named.id)
      and not exists (select 1 from public.expenses e where e.id = p_id and e.payer_id = named.id))
  ) then perform private.fail('INVALID_PARTICIPANT'); end if;

  if p_expected_revision = 0 then
    insert into public.expenses (id, trip_id, created_by, name, category, payer_id, amount, last_request_id)
    values (p_id, p_trip_id, v_member, btrim(p_name), p_category, p_payer_id, p_amount, p_request_id)
    on conflict (id) do nothing returning revision into v_revision;
    if v_revision is null then perform private.fail('CONFLICT'); end if;
  else
    perform private.archive_expense(p_trip_id, p_id, v_member, p_expected_revision);
    update public.expenses set name = btrim(p_name), category = p_category, payer_id = p_payer_id, amount = p_amount, revision = revision + 1, last_request_id = p_request_id
    where id = p_id returning revision into v_revision;
    delete from public.expense_shares where expense_id = p_id;
  end if;
  insert into public.expense_shares (trip_id, expense_id, member_id, amount)
  select p_trip_id, p_id, key::uuid, value::bigint from jsonb_each_text(p_shares);
  return v_revision;
end $$;

create function public.void_expense(p_trip_id uuid, p_id uuid, p_expected_revision integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_member(p_trip_id);
begin
  if exists (select 1 from public.expenses where id = p_id and trip_id = p_trip_id and voided_at is not null) then return; end if;
  perform private.archive_expense(p_trip_id, p_id, v_member, p_expected_revision);
  update public.expenses set voided_at = now(), revision = revision + 1 where id = p_id;
end $$;

/* The payer records a transfer made outside the app. It counts once the recipient confirms. */
create function public.record_settlement(p_trip_id uuid, p_id uuid, p_to_id uuid, p_amount bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_member(p_trip_id);
begin
  insert into public.settlements (id, trip_id, from_id, to_id, amount) values (p_id, p_trip_id, v_member, p_to_id, p_amount) on conflict (id) do nothing;
  if not exists (select 1 from public.settlements where id = p_id and trip_id = p_trip_id and from_id = v_member and to_id = p_to_id and amount = p_amount) then
    perform private.fail('CONFLICT');
  end if;
  return p_id;
end $$;

create function public.confirm_settlement(p_trip_id uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_member(p_trip_id);
begin
  update public.settlements set confirmed_at = coalesce(confirmed_at, now()) where id = p_id and trip_id = p_trip_id and to_id = v_member;
  if not found then perform private.fail('FORBIDDEN'); end if;
end $$;

grant execute on function
  public.save_expense(uuid, uuid, text, public.expense_category, uuid, bigint, jsonb, integer, uuid), public.void_expense(uuid, uuid, integer),
  public.record_settlement(uuid, uuid, uuid, bigint), public.confirm_settlement(uuid, uuid)
to authenticated;
