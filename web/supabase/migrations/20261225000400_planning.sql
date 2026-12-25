-- TaraRelay M4: stops, packing and voting. Any member may plan.
-- Editable rows carry a revision (conflict detection) and the last request id
-- (so replaying a saved edit returns success instead of a false conflict).

create type public.packing_category as enum ('Personal', 'Vehicle', 'Food', 'Shared');

create table public.stops (
  id uuid primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 65),
  activity text not null default '' check (char_length(activity) <= 65),
  scheduled_at timestamptz not null,
  visited boolean not null default false,
  revision integer not null default 1,
  last_request_id uuid not null
);
create index stops_trip on public.stops (trip_id, scheduled_at);

create table public.packing_items (
  id uuid primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 65),
  category public.packing_category not null,
  assignee_id uuid,
  packed boolean not null default false,
  revision integer not null default 1,
  last_request_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (trip_id, assignee_id) references public.trip_members (trip_id, id)
);
create index packing_items_trip on public.packing_items (trip_id);

create table public.polls (
  id uuid primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  created_by uuid not null,
  question text not null check (char_length(btrim(question)) between 1 and 100),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (trip_id, id),
  foreign key (trip_id, created_by) references public.trip_members (trip_id, id)
);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  poll_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 65),
  position integer not null,
  unique (trip_id, poll_id, id),
  foreign key (trip_id, poll_id) references public.polls (trip_id, id) on delete cascade
);

create table public.votes (
  trip_id uuid not null,
  poll_id uuid not null,
  member_id uuid not null,
  option_id uuid not null,
  primary key (poll_id, member_id), -- one mutable vote per member
  foreign key (trip_id, poll_id, option_id) references public.poll_options (trip_id, poll_id, id) on delete cascade,
  foreign key (trip_id, member_id) references public.trip_members (trip_id, id) on delete cascade
);
create index votes_trip on public.votes (trip_id);

do $$
declare t text;
begin
  foreach t in array array['stops', 'packing_items', 'polls', 'poll_options', 'votes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (private.member_id(trip_id) is not null)', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

/* p_expected_revision 0 creates. Returns the new revision. */
create function public.save_stop(p_trip_id uuid, p_id uuid, p_name text, p_activity text, p_scheduled_at timestamptz, p_visited boolean, p_expected_revision integer, p_request_id uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_revision integer;
begin
  perform private.require_open_trip(p_trip_id);
  -- Concurrent retries of one request queue here, or the loser would see a false conflict.
  perform pg_advisory_xact_lock(hashtextextended('row:' || p_id::text, 0));
  select revision into v_revision from public.stops where id = p_id and trip_id = p_trip_id and last_request_id = p_request_id;
  if found then return v_revision; end if;
  if p_expected_revision = 0 then
    insert into public.stops (id, trip_id, name, activity, scheduled_at, visited, last_request_id)
    values (p_id, p_trip_id, btrim(p_name), btrim(p_activity), p_scheduled_at, p_visited, p_request_id)
    on conflict (id) do nothing returning revision into v_revision;
  else
    update public.stops set name = btrim(p_name), activity = btrim(p_activity), scheduled_at = p_scheduled_at, visited = p_visited, revision = revision + 1, last_request_id = p_request_id
    where id = p_id and trip_id = p_trip_id and revision = p_expected_revision returning revision into v_revision;
  end if;
  if v_revision is null then perform private.fail('CONFLICT'); end if;
  return v_revision;
end $$;

create function public.save_packing_item(p_trip_id uuid, p_id uuid, p_name text, p_category public.packing_category, p_assignee_id uuid, p_packed boolean, p_expected_revision integer, p_request_id uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_revision integer;
begin
  perform private.require_open_trip(p_trip_id);
  -- Concurrent retries of one request queue here, or the loser would see a false conflict.
  perform pg_advisory_xact_lock(hashtextextended('row:' || p_id::text, 0));
  select revision into v_revision from public.packing_items where id = p_id and trip_id = p_trip_id and last_request_id = p_request_id;
  if found then return v_revision; end if;
  if p_expected_revision = 0 then
    insert into public.packing_items (id, trip_id, name, category, assignee_id, packed, last_request_id)
    values (p_id, p_trip_id, btrim(p_name), p_category, p_assignee_id, p_packed, p_request_id)
    on conflict (id) do nothing returning revision into v_revision;
  else
    update public.packing_items set name = btrim(p_name), category = p_category, assignee_id = p_assignee_id, packed = p_packed, revision = revision + 1, last_request_id = p_request_id
    where id = p_id and trip_id = p_trip_id and revision = p_expected_revision returning revision into v_revision;
  end if;
  if v_revision is null then perform private.fail('CONFLICT'); end if;
  return v_revision;
end $$;

create function public.remove_stop(p_trip_id uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_open_trip(p_trip_id);
  delete from public.stops where id = p_id and trip_id = p_trip_id;
end $$;

create function public.remove_packing_item(p_trip_id uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_open_trip(p_trip_id);
  delete from public.packing_items where id = p_id and trip_id = p_trip_id;
end $$;

create function public.create_poll(p_trip_id uuid, p_id uuid, p_question text, p_options text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_open_trip(p_trip_id);
begin
  -- Concurrent retries of one request queue here, or the loser would see a false conflict.
  perform pg_advisory_xact_lock(hashtextextended('row:' || p_id::text, 0));
  if exists (select 1 from public.polls where id = p_id and trip_id = p_trip_id) then return p_id; end if;
  if coalesce(array_length(p_options, 1), 0) not between 2 and 8 then perform private.fail('INVALID_INPUT'); end if;
  insert into public.polls (id, trip_id, created_by, question) values (p_id, p_trip_id, v_member, btrim(p_question));
  insert into public.poll_options (trip_id, poll_id, label, position)
  select p_trip_id, p_id, btrim(label), ord from unnest(p_options) with ordinality as o (label, ord);
  return p_id;
end $$;

create function public.cast_vote(p_trip_id uuid, p_poll_id uuid, p_option_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_open_trip(p_trip_id);
begin
  -- Share lock: a vote cannot land after the poll has closed.
  perform 1 from public.polls where id = p_poll_id and trip_id = p_trip_id and closed_at is null for share;
  if not found then perform private.fail('POLL_CLOSED'); end if;
  if not exists (select 1 from public.poll_options where id = p_option_id and poll_id = p_poll_id) then perform private.fail('NOT_FOUND'); end if;
  insert into public.votes (trip_id, poll_id, member_id, option_id) values (p_trip_id, p_poll_id, v_member, p_option_id)
  on conflict (poll_id, member_id) do update set option_id = excluded.option_id;
end $$;

create function public.close_poll(p_trip_id uuid, p_poll_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_open_trip(p_trip_id);
begin
  update public.polls set closed_at = coalesce(closed_at, now()) where id = p_poll_id and trip_id = p_trip_id
    and (created_by = v_member or (select role from public.trip_members where id = v_member) <> 'member');
  if not found then perform private.fail('FORBIDDEN'); end if;
end $$;

grant execute on function
  public.save_stop(uuid, uuid, text, text, timestamptz, boolean, integer, uuid), public.remove_stop(uuid, uuid),
  public.save_packing_item(uuid, uuid, text, public.packing_category, uuid, boolean, integer, uuid), public.remove_packing_item(uuid, uuid),
  public.create_poll(uuid, uuid, text, text[]), public.cast_vote(uuid, uuid, uuid), public.close_poll(uuid, uuid)
to authenticated;
