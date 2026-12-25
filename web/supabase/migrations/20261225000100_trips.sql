-- TaraRelay M1: identity, trips, membership, invitations and vehicles.
--
-- Access model: signed-in members can only SELECT rows of trips they belong to
-- (row-level security). Every write goes through a security-definer function
-- that derives the caller from auth.uid(), so there is one place to audit.
-- Helpers live in "private", which the API does not expose.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- New functions must be granted explicitly. PostgreSQL grants EXECUTE to PUBLIC
-- globally, and a per-schema REVOKE does not cancel that, so both are needed.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

create type public.member_role as enum ('owner', 'organizer', 'member');
create type public.convoy_role as enum ('leader', 'member', 'sweeper');
create type public.trip_status as enum ('planning', 'active', 'ended');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  updated_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id),
  request_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 65),
  origin text not null check (char_length(btrim(origin)) between 1 and 65),
  destination text not null check (char_length(btrim(destination)) between 1 and 65),
  time_zone text not null default 'Asia/Manila',
  distance_km numeric(7, 1) not null check (distance_km > 0),
  depart_at timestamptz,
  status public.trip_status not null default 'planning',
  route jsonb,
  route_revision integer not null default 0,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (created_by, request_id)
);

create table public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Copied at join so former members keep a name in the shared ledger.
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (trip_id, user_id),
  unique (trip_id, id)
);
create unique index one_owner_per_trip on public.trip_members (trip_id) where role = 'owner' and removed_at is null;
create index trip_members_user on public.trip_members (user_id) where removed_at is null;

create table public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- Only the digest is stored. The code itself is shown once, to its creator.
  code_digest text not null unique,
  created_by uuid not null references auth.users (id),
  expires_at timestamptz not null,
  max_uses integer not null check (max_uses between 1 and 50),
  uses integer not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (uses <= max_uses)
);
create index trip_invites_trip on public.trip_invites (trip_id);

create table private.failed_joins (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index failed_joins_user on private.failed_joins (user_id, at);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  driver_id uuid not null,
  model text not null check (char_length(btrim(model)) between 1 and 60),
  icon text not null check (icon ~ '^[a-z0-9-]{1,40}\.png$'),
  convoy_role public.convoy_role not null default 'member',
  removed_at timestamptz,
  unique (trip_id, id),
  -- Composite key: a vehicle cannot name a driver from another trip.
  foreign key (trip_id, driver_id) references public.trip_members (trip_id, id) on delete cascade
);
create unique index one_vehicle_per_driver on public.vehicles (trip_id, driver_id) where removed_at is null;
create unique index one_lead_role_per_trip on public.vehicles (trip_id, convoy_role) where removed_at is null and convoy_role <> 'member';

-- Helpers ---------------------------------------------------------------

/* Raises a stable code the client maps to { code, message, retryable, requestId }. */
create function private.fail(code text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = code;
end $$;

/* The caller's active member id for a trip, or null. */
create function private.member_id(p_trip uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.trip_members
  where trip_id = p_trip and user_id = (select auth.uid()) and removed_at is null
$$;

create function private.require_member(p_trip uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_member uuid := private.member_id(p_trip);
begin
  -- Same answer for "no such trip" and "not yours", so ids cannot be probed.
  if v_member is null then perform private.fail('NOT_FOUND'); end if;
  return v_member;
end $$;

/*
 * Queues changes to a trip's roles, membership or lifecycle, one at a time.
 * Must run before require_open_trip: two callers that both hold its shared
 * lock and then update the trip would deadlock.
 */
create function private.lock_trip(p_trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_member(p_trip);
  perform 1 from public.trips where id = p_trip for no key update;
end $$;

create function private.require_open_trip(p_trip uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_member(p_trip);
begin
  -- Share lock: endTrip waits for writes in flight, later writes see "ended".
  if (select status from public.trips where id = p_trip for share) = 'ended' then perform private.fail('TRIP_ENDED'); end if;
  return v_member;
end $$;

create function private.require_organizer(p_trip uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_open_trip(p_trip);
begin
  if (select role from public.trip_members where id = v_member) = 'member' then perform private.fail('FORBIDDEN'); end if;
  return v_member;
end $$;

create function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('UNAUTHENTICATED'); end if;
  return auth.uid();
end $$;

/* Called by leave, remove and end. Extended in the tracking migration. */
create function private.stop_tracking(p_trip uuid, p_member uuid default null) returns void
language plpgsql set search_path = '' as $$ begin end $$;

create function private.detach_member(p_trip uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.stop_tracking(p_trip, p_member);
  update public.vehicles set removed_at = now(), convoy_role = 'member' where trip_id = p_trip and driver_id = p_member and removed_at is null;
  update public.trip_members set removed_at = now(), role = 'member' where id = p_member;
end $$;

-- Row-level security ----------------------------------------------------

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_invites enable row level security;
alter table public.vehicles enable row level security;

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "members read trip" on public.trips for select to authenticated using (private.member_id(id) is not null);
create policy "members read roster" on public.trip_members for select to authenticated using (private.member_id(trip_id) is not null);
create policy "members read vehicles" on public.vehicles for select to authenticated using (private.member_id(trip_id) is not null);
-- trip_invites has no policy: digests are never readable through the API.

grant select on public.profiles, public.trips, public.trip_members, public.vehicles to authenticated;

-- Operations ------------------------------------------------------------

create function public.save_profile(p_display_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (private.require_user(), btrim(p_display_name))
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();
end $$;

create function private.require_profile_name() returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_name text;
begin
  select display_name into v_name from public.profiles where id = private.require_user();
  if v_name is null then perform private.fail('PROFILE_REQUIRED'); end if;
  return v_name;
end $$;

create function public.create_trip(
  p_request_id uuid, p_name text, p_origin text, p_destination text, p_distance_km numeric,
  p_time_zone text default 'Asia/Manila', p_depart_at timestamptz default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := private.require_profile_name();
  v_trip uuid;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then perform private.fail('INVALID_INPUT'); end if;
  insert into public.trips (created_by, request_id, name, origin, destination, distance_km, time_zone, depart_at)
  values (auth.uid(), p_request_id, btrim(p_name), btrim(p_origin), btrim(p_destination), p_distance_km, p_time_zone, p_depart_at)
  on conflict (created_by, request_id) do nothing
  returning id into v_trip;
  if v_trip is null then -- replay
    return (select id from public.trips where created_by = auth.uid() and request_id = p_request_id);
  end if;
  insert into public.trip_members (trip_id, user_id, display_name, role) values (v_trip, auth.uid(), v_name, 'owner');
  return v_trip;
end $$;

/* Replaces any earlier invite, so only one link per trip is ever valid. */
create function public.create_invite(p_trip_id uuid, p_hours integer default 72, p_max_uses integer default 20) returns text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 symbols, no 0/O/1/I
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_code text := '';
  i integer;
begin
  perform private.require_organizer(p_trip_id);
  if p_hours not between 1 and 336 then perform private.fail('INVALID_INPUT'); end if;
  -- 50 random bits. Bytes 6 and 8 carry fixed UUID version bits, so skip them.
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12] loop
    v_code := v_code || substr(alphabet, (get_byte(v_bytes, i) & 31) + 1, 1);
  end loop;
  update public.trip_invites set revoked_at = now() where trip_id = p_trip_id and revoked_at is null;
  insert into public.trip_invites (trip_id, code_digest, created_by, expires_at, max_uses)
  values (p_trip_id, encode(sha256(v_code::bytea), 'hex'), auth.uid(), now() + make_interval(hours => p_hours), p_max_uses);
  return v_code;
end $$;

create function public.revoke_invites(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_organizer(p_trip_id);
  update public.trip_invites set revoked_at = now() where trip_id = p_trip_id and revoked_at is null;
end $$;

/*
 * Returns { tripId } or { error }. Failures are returned, not raised: raising
 * would roll back the attempt row that the rate limit depends on.
 */
create function public.join_trip(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := private.require_profile_name();
  v_user uuid := auth.uid();
  v_invite public.trip_invites;
  v_member public.trip_members;
begin
  -- Serialise one user's attempts so parallel guesses cannot slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended('join:' || v_user::text, 0));
  delete from private.failed_joins where at < now() - interval '1 day';
  if (select count(*) from private.failed_joins where user_id = v_user and at > now() - interval '10 minutes') >= 8 then
    return jsonb_build_object('error', 'RATE_LIMITED');
  end if;

  select i.* into v_invite from public.trip_invites i
  join public.trips t on t.id = i.trip_id and t.status <> 'ended'
  where i.code_digest = encode(sha256(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'))::bytea), 'hex')
    and i.revoked_at is null and i.expires_at > now()
  for update of i;

  if v_invite.id is not null then
    select * into v_member from public.trip_members where trip_id = v_invite.trip_id and user_id = v_user;
    if v_member.id is not null and v_member.removed_at is null then
      return jsonb_build_object('tripId', v_invite.trip_id); -- already in: do not spend a use
    end if;
  end if;

  if v_invite.id is null or v_invite.uses >= v_invite.max_uses then
    insert into private.failed_joins (user_id) values (v_user);
    return jsonb_build_object('error', 'INVALID_INVITE');
  end if;

  insert into public.trip_members (trip_id, user_id, display_name) values (v_invite.trip_id, v_user, v_name)
  on conflict (trip_id, user_id) do update set removed_at = null, role = 'member', joined_at = now(), display_name = excluded.display_name;
  update public.trip_invites set uses = uses + 1 where id = v_invite.id;
  return jsonb_build_object('tripId', v_invite.trip_id);
end $$;

create function public.leave_trip(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  perform private.lock_trip(p_trip_id);
  v_member := private.require_member(p_trip_id);
  if (select role from public.trip_members where id = v_member) = 'owner' then perform private.fail('OWNER_MUST_TRANSFER'); end if;
  perform private.detach_member(p_trip_id, v_member);
end $$;

/* Also revokes the invite, or a removed member could rejoin with the old link. */
create function public.remove_member(p_trip_id uuid, p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_role public.member_role;
begin
  perform private.lock_trip(p_trip_id);
  v_me := private.require_organizer(p_trip_id);
  select role into v_role from public.trip_members where id = p_member_id and trip_id = p_trip_id and removed_at is null;
  if v_role is null then perform private.fail('NOT_FOUND'); end if;
  if v_role = 'owner' or p_member_id = v_me then perform private.fail('FORBIDDEN'); end if;
  if v_role = 'organizer' and (select role from public.trip_members where id = v_me) <> 'owner' then perform private.fail('FORBIDDEN'); end if;
  perform private.detach_member(p_trip_id, p_member_id);
  update public.trip_invites set revoked_at = now() where trip_id = p_trip_id and revoked_at is null;
end $$;

/* Owner only. Promoting someone to owner hands the trip over. */
create function public.set_member_role(p_trip_id uuid, p_member_id uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.lock_trip(p_trip_id);
  v_me := private.require_organizer(p_trip_id);
  if (select role from public.trip_members where id = v_me) <> 'owner' or p_member_id = v_me then perform private.fail('FORBIDDEN'); end if;
  if not exists (select 1 from public.trip_members where id = p_member_id and trip_id = p_trip_id and removed_at is null) then perform private.fail('NOT_FOUND'); end if;
  if p_role = 'owner' then update public.trip_members set role = 'organizer' where id = v_me; end if;
  update public.trip_members set role = p_role where id = p_member_id;
end $$;

/* Adds or updates the caller's own vehicle. */
create function public.save_vehicle(p_trip_id uuid, p_model text, p_icon text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.require_open_trip(p_trip_id);
  v_id uuid;
begin
  insert into public.vehicles (trip_id, driver_id, model, icon) values (p_trip_id, v_member, btrim(p_model), p_icon)
  on conflict (trip_id, driver_id) where removed_at is null do update set model = excluded.model, icon = excluded.icon
  returning id into v_id;
  return v_id;
end $$;

/* Leader and sweeper are unique, so assigning one takes it from whoever had it. */
create function public.set_convoy_role(p_trip_id uuid, p_vehicle_id uuid, p_role public.convoy_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_trip(p_trip_id);
  perform private.require_organizer(p_trip_id);
  if not exists (select 1 from public.vehicles where id = p_vehicle_id and trip_id = p_trip_id and removed_at is null) then perform private.fail('NOT_FOUND'); end if;
  if p_role <> 'member' then
    update public.vehicles set convoy_role = 'member' where trip_id = p_trip_id and convoy_role = p_role and removed_at is null and id <> p_vehicle_id;
  end if;
  update public.vehicles set convoy_role = p_role where id = p_vehicle_id;
end $$;

/* The organizer's client computes a route once; everyone shares that revision. */
create function public.set_route(p_trip_id uuid, p_route jsonb, p_expected_revision integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_revision integer;
begin
  perform private.lock_trip(p_trip_id);
  perform private.require_organizer(p_trip_id);
  if jsonb_typeof(p_route -> 'path') is distinct from 'array' or jsonb_array_length(p_route -> 'path') not between 2 and 20000
     or jsonb_typeof(p_route -> 'distanceM') is distinct from 'number' or jsonb_typeof(p_route -> 'durationS') is distinct from 'number'
  then perform private.fail('INVALID_INPUT'); end if;
  update public.trips set route = p_route, route_revision = route_revision + 1
  where id = p_trip_id and route_revision = p_expected_revision returning route_revision into v_revision;
  if v_revision is null then perform private.fail('CONFLICT'); end if;
  return v_revision;
end $$;

create function public.end_trip(p_trip_id uuid, p_expected_revision integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_member(p_trip_id);
begin
  if (select role from public.trip_members where id = v_member) <> 'owner' then perform private.fail('FORBIDDEN'); end if;
  if (select status from public.trips where id = p_trip_id for update) = 'ended' then return; end if; -- replay
  update public.trips set status = 'ended', ended_at = now(), revision = revision + 1 where id = p_trip_id and revision = p_expected_revision;
  if not found then perform private.fail('CONFLICT'); end if;
  update public.trip_invites set revoked_at = now() where trip_id = p_trip_id and revoked_at is null;
  perform private.stop_tracking(p_trip_id);
end $$;

grant execute on function private.member_id(uuid) to authenticated;
grant execute on function
  public.save_profile(text), public.create_trip(uuid, text, text, text, numeric, text, timestamptz),
  public.create_invite(uuid, integer, integer), public.revoke_invites(uuid), public.join_trip(text), public.leave_trip(uuid),
  public.remove_member(uuid, uuid), public.set_member_role(uuid, uuid, public.member_role), public.save_vehicle(uuid, text, text),
  public.set_convoy_role(uuid, uuid, public.convoy_role), public.set_route(uuid, jsonb, integer), public.end_trip(uuid, integer)
to authenticated;
