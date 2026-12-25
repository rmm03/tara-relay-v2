/*
  Notifications for trip alerts while the app is closed.

  A new alert makes the database call the app's own /api/push address, which
  sends it on to each phone's push service. Setup: store push_url and
  push_secret in Supabase Vault. Without them, alerts work as before.
  Notifications carry the sender, the alert and the trip name. Never a location.
*/
create table public.push_devices (
  endpoint text primary key
    -- The server posts to these addresses, so only real push services are allowed.
    check (endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/' and char_length(endpoint) <= 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}={0,2}$'),
  seen_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices (user_id);
-- No policy and no grants: nobody can read these through the API.
alter table public.push_devices enable row level security;

/* Called on every visit, so devices that stop appearing can be dropped. A shared browser belongs to whoever saved it last. */
create function public.save_push_device(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  insert into public.push_devices (endpoint, user_id, p256dh, auth) values (p_endpoint, v_user, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = now();
  delete from public.push_devices where user_id = v_user and endpoint not in
    (select endpoint from public.push_devices where user_id = v_user order by seen_at desc, endpoint = p_endpoint desc limit 10);
end $$;

create function public.remove_push_device(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_devices where endpoint = p_endpoint and user_id = private.require_user();
end $$;

grant execute on function public.save_push_device(text, text, text), public.remove_push_device(text) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.schedule('purge-push-devices', '41 3 * * *', $job$delete from public.push_devices where seen_at < now() - interval '60 days'$job$);
  end if;
end $$;

create function private.push_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'push_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret');
  v_devices jsonb;
begin
  if v_url is null or v_secret is null then return null; end if;
  select jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'keys', jsonb_build_object('p256dh', d.p256dh, 'auth', d.auth))) into v_devices
  from public.trip_members m join public.push_devices d on d.user_id = m.user_id
  where m.trip_id = new.trip_id and m.removed_at is null and m.id <> new.author_id;
  if v_devices is null then return null; end if;
  -- Queued, and sent only if the alert itself is saved.
  perform net.http_post(url := v_url, headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || v_secret),
    body := jsonb_build_object('id', new.id, 'alert', new.alert, 'text', new.body, 'devices', v_devices,
      'author', (select display_name from public.trip_members where id = new.author_id), 'trip', (select name from public.trips where id = new.trip_id)));
  return null;
exception when others then
  -- A notification problem must never stop an alert.
  raise warning 'push_alert failed: %', sqlstate;
  return null;
end $$;
create trigger push_alert after insert on public.messages for each row when (new.alert is not null) execute function private.push_alert();
