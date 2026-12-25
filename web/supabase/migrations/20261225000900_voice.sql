/*
  Convoy radio. Audio goes through a LiveKit server; this only decides who may
  join. Setup: store livekit_api_key and livekit_api_secret in Supabase Vault.
  Nothing is recorded.
*/

/*
 * The room name changes whenever anyone leaves, is removed or deletes their
 * account. LiveKit keeps a connected person until they hang up, so the others
 * move on instead, and whoever left is alone in the old room.
 */
create function private.voice_room(p_trip uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p_trip::text || ':' || coalesce(private.ms(max(removed_at)), 0) from public.trip_members where trip_id = p_trip
$$;

/* A LiveKit access token for this trip's current room, valid for 5 minutes to connect. */
create function public.voice_token(p_trip_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.require_open_trip(p_trip_id);
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'livekit_api_key');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'livekit_api_secret');
  v_now bigint := floor(extract(epoch from now()));
  v_body text;
begin
  if v_key is null or v_secret is null then perform private.fail('VOICE_UNAVAILABLE'); end if;
  v_body := private.base64url(convert_to('{"alg":"HS256","typ":"JWT"}', 'utf8')) || '.' || private.base64url(convert_to(jsonb_build_object(
    'iss', v_key, 'sub', v_member, 'nbf', v_now - 10, 'exp', v_now + 300,
    'video', jsonb_build_object('room', private.voice_room(p_trip_id), 'roomJoin', true, 'canSubscribe', true, 'canPublish', true,
      'canPublishSources', jsonb_build_array('microphone'), 'canPublishData', false)
  )::text, 'utf8'));
  return v_body || '.' || private.base64url(extensions.hmac(convert_to(v_body, 'utf8'), convert_to(v_secret, 'utf8'), 'sha256'));
end $$;

create function private.base64url(p bytea) returns text
language sql immutable set search_path = '' as $$ select translate(encode(p, 'base64'), E'+/=\n', '-_') $$;

grant execute on function public.voice_token(uuid) to authenticated;
