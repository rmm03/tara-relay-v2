-- TaraRelay M8: lets the Android app's location service send positions without holding the member's sign-in.
-- A token can only publish for the one session it was made for, and dies with that session.

create table private.publish_tokens (
  session_id uuid primary key references public.sharing_sessions (id) on delete cascade,
  digest bytea not null unique
);
alter table private.publish_tokens enable row level security;
revoke all on private.publish_tokens from public, anon, authenticated;

/* The rules every position passes, whoever sends it. The caller has locked the session row. */
create function private.store_position(
  p_session public.sharing_sessions, p_seq bigint, p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_speed_mps real, p_heading_deg real, p_captured_at timestamptz
) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if p_session.id is null then perform private.fail('NOT_FOUND'); end if;
  if p_session.ended_at is not null or p_session.expires_at <= now() then perform private.fail('SHARING_ENDED'); end if;
  if p_captured_at is null or p_captured_at > now() + interval '10 seconds' or p_captured_at < now() - interval '2 minutes' then perform private.fail('IMPLAUSIBLE_TIME'); end if;

  insert into public.vehicle_positions as cur (vehicle_id, trip_id, session_id, seq, lat, lng, accuracy_m, speed_mps, heading_deg, captured_at)
  values (p_session.vehicle_id, p_session.trip_id, p_session.id, p_seq, p_lat, p_lng, p_accuracy_m, p_speed_mps, p_heading_deg, p_captured_at)
  on conflict (vehicle_id) do update set
    session_id = excluded.session_id, seq = excluded.seq, lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m,
    speed_mps = excluded.speed_mps, heading_deg = excluded.heading_deg, captured_at = excluded.captured_at, received_at = now()
  where cur.session_id <> excluded.session_id or cur.seq < excluded.seq;
  return (select seq from public.vehicle_positions where vehicle_id = p_session.vehicle_id);
end $$;
revoke execute on function private.store_position(public.sharing_sessions, bigint, double precision, double precision, real, real, real, timestamptz) from public, anon, authenticated;

create or replace function public.publish_position(
  p_session_id uuid, p_seq bigint, p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_speed_mps real, p_heading_deg real, p_captured_at timestamptz
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_session public.sharing_sessions;
begin
  select * into v_session from public.sharing_sessions where id = p_session_id and user_id = auth.uid() for update;
  return private.store_position(v_session, p_seq, p_lat, p_lng, p_accuracy_m, p_speed_mps, p_heading_deg, p_captured_at);
end $$;

/* Returned once. Only its digest is kept, and a second call replaces the first token. */
create function public.create_publish_token(p_session_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.sharing_sessions;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select * into v_session from public.sharing_sessions where id = p_session_id and user_id = auth.uid() for update;
  if v_session.id is null then perform private.fail('NOT_FOUND'); end if;
  if v_session.ended_at is not null or v_session.expires_at <= now() then perform private.fail('SHARING_ENDED'); end if;
  insert into private.publish_tokens (session_id, digest) values (v_session.id, sha256(convert_to(v_token, 'UTF8')))
  on conflict (session_id) do update set digest = excluded.digest;
  return v_token;
end $$;

/* Called with no sign-in: the token is the permission. Takes the reading's age, so a wrong phone clock does no harm. */
create function public.publish_with_token(
  p_token text, p_seq bigint, p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_speed_mps real, p_heading_deg real, p_age_ms integer
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_session public.sharing_sessions;
begin
  select s.* into v_session from public.sharing_sessions s
  join private.publish_tokens k on k.session_id = s.id
  where k.digest = sha256(convert_to(p_token, 'UTF8')) for update of s;
  return private.store_position(v_session, p_seq, p_lat, p_lng, p_accuracy_m, p_speed_mps, p_heading_deg, now() - make_interval(secs => p_age_ms / 1000.0));
end $$;

grant execute on function public.create_publish_token(uuid) to authenticated;
grant execute on function public.publish_with_token(text, bigint, double precision, double precision, real, real, real, integer) to anon;
