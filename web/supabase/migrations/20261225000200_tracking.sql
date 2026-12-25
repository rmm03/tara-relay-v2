-- TaraRelay M2: consented location sharing. Latest fix only, never a history.

create table public.sharing_sessions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  vehicle_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  unique (trip_id, vehicle_id, id),
  foreign key (trip_id, vehicle_id) references public.vehicles (trip_id, id) on delete cascade
);
create unique index one_active_session_per_vehicle on public.sharing_sessions (vehicle_id) where ended_at is null;
create index sharing_sessions_trip on public.sharing_sessions (trip_id) where ended_at is null;

create table public.vehicle_positions (
  vehicle_id uuid primary key,
  trip_id uuid not null,
  session_id uuid not null,
  seq bigint not null check (seq > 0),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_m real not null check (accuracy_m >= 0 and accuracy_m < 'Infinity'),
  speed_mps real check (speed_mps >= 0 and speed_mps < 200),
  heading_deg real check (heading_deg >= 0 and heading_deg <= 360),
  captured_at timestamptz not null,
  received_at timestamptz not null default now(),
  foreign key (trip_id, vehicle_id, session_id) references public.sharing_sessions (trip_id, vehicle_id, id) on delete cascade
);
create index vehicle_positions_trip on public.vehicle_positions (trip_id);

create function private.session_is_live(p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sharing_sessions where id = p_session and ended_at is null and expires_at > now())
$$;
grant execute on function private.session_is_live(uuid) to authenticated;

alter table public.sharing_sessions enable row level security;
alter table public.vehicle_positions enable row level security;
create policy "members read active sessions" on public.sharing_sessions for select to authenticated
  using (private.member_id(trip_id) is not null and ended_at is null and expires_at > now());
-- Expiry is part of the policy, so it holds even if the phone is off and no job has run.
create policy "members read live positions" on public.vehicle_positions for select to authenticated
  using (private.member_id(trip_id) is not null and private.session_is_live(session_id));
grant select on public.sharing_sessions, public.vehicle_positions to authenticated;

create or replace function private.stop_tracking(p_trip uuid, p_member uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.sharing_sessions s set ended_at = now()
  from public.vehicles v
  where v.id = s.vehicle_id and s.trip_id = p_trip and s.ended_at is null and (p_member is null or v.driver_id = p_member);
  delete from public.vehicle_positions p using public.vehicles v
  where v.id = p.vehicle_id and p.trip_id = p_trip and (p_member is null or v.driver_id = p_member);
end $$;

/* Called only after the member agrees on screen. Always opens a new session. */
create function public.start_sharing(p_trip_id uuid, p_hours integer default 12) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_vehicle uuid;
  v_session public.sharing_sessions;
begin
  perform private.lock_trip(p_trip_id);
  v_member := private.require_open_trip(p_trip_id);
  if p_hours not between 1 and 24 then perform private.fail('INVALID_INPUT'); end if;
  select id into v_vehicle from public.vehicles where trip_id = p_trip_id and driver_id = v_member and removed_at is null for update;
  if v_vehicle is null then perform private.fail('VEHICLE_REQUIRED'); end if;
  perform private.stop_tracking(p_trip_id, v_member);
  insert into public.sharing_sessions (trip_id, vehicle_id, user_id, expires_at)
  values (p_trip_id, v_vehicle, auth.uid(), now() + make_interval(hours => p_hours)) returning * into v_session;
  update public.trips set status = 'active' where id = p_trip_id and status = 'planning';
  return jsonb_build_object('id', v_session.id, 'vehicleId', v_vehicle, 'expiresAt', v_session.expires_at);
end $$;

/* Returns the accepted sequence. Duplicates and late samples are ignored, not errors. */
create function public.publish_position(
  p_session_id uuid, p_seq bigint, p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_speed_mps real, p_heading_deg real, p_captured_at timestamptz
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_session public.sharing_sessions;
begin
  select * into v_session from public.sharing_sessions where id = p_session_id and user_id = auth.uid() for update;
  if v_session.id is null then perform private.fail('NOT_FOUND'); end if;
  if v_session.ended_at is not null or v_session.expires_at <= now() then perform private.fail('SHARING_ENDED'); end if;
  if p_captured_at > now() + interval '10 seconds' or p_captured_at < now() - interval '2 minutes' then perform private.fail('IMPLAUSIBLE_TIME'); end if;

  insert into public.vehicle_positions as cur (vehicle_id, trip_id, session_id, seq, lat, lng, accuracy_m, speed_mps, heading_deg, captured_at)
  values (v_session.vehicle_id, v_session.trip_id, v_session.id, p_seq, p_lat, p_lng, p_accuracy_m, p_speed_mps, p_heading_deg, p_captured_at)
  on conflict (vehicle_id) do update set
    session_id = excluded.session_id, seq = excluded.seq, lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m,
    speed_mps = excluded.speed_mps, heading_deg = excluded.heading_deg, captured_at = excluded.captured_at, received_at = now()
  where cur.session_id <> excluded.session_id or cur.seq < excluded.seq;
  return (select seq from public.vehicle_positions where vehicle_id = v_session.vehicle_id);
end $$;

create function public.stop_sharing(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.stop_tracking(p_trip_id, private.require_member(p_trip_id));
end $$;

/* Housekeeping. Expired rows are already unreadable; this removes them from disk. */
create function private.purge_expired_tracking() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.vehicle_positions p using public.sharing_sessions s
  where s.id = p.session_id and (s.ended_at is not null or s.expires_at <= now());
  update public.sharing_sessions set ended_at = expires_at where ended_at is null and expires_at <= now();
end $$;

grant execute on function
  public.start_sharing(uuid, integer), public.stop_sharing(uuid),
  public.publish_position(uuid, bigint, double precision, double precision, real, real, real, timestamptz)
to authenticated;
