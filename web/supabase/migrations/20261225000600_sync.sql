-- TaraRelay: one-request trip snapshot and realtime change hints.

create function private.ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;
grant execute on function private.ms(timestamptz) to authenticated;

/*
 * Everything a client needs for one trip, in one round trip.
 * SECURITY INVOKER on purpose: row-level security filters every subquery.
 * serverNow lets phones with a wrong clock judge data age correctly.
 */
create function public.get_trip_snapshot(p_trip_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'serverNow', private.ms(now()),
    'myMemberId', private.member_id(t.id),
    'trip', jsonb_build_object('id', t.id, 'name', t.name, 'origin', t.origin, 'destination', t.destination, 'timeZone', t.time_zone,
      'departAt', private.ms(t.depart_at), 'status', t.status, 'revision', t.revision, 'distanceKm', t.distance_km),
    'route', case when t.route is not null then t.route || jsonb_build_object('revision', t.route_revision) end,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name, 'role', m.role, 'active', m.removed_at is null) order by m.joined_at, m.id), '[]')
      from public.trip_members m where m.trip_id = t.id),
    'vehicles', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'driverId', v.driver_id, 'model', v.model, 'icon', v.icon, 'convoyRole', v.convoy_role) order by v.convoy_role, v.id), '[]')
      from public.vehicles v where v.trip_id = t.id and v.removed_at is null),
    'positions', (select coalesce(jsonb_agg(jsonb_build_object('sessionId', p.session_id, 'vehicleId', p.vehicle_id, 'seq', p.seq, 'capturedAt', private.ms(p.captured_at), 'receivedAt', private.ms(p.received_at),
        'location', jsonb_build_object('lat', p.lat, 'lng', p.lng), 'accuracyM', p.accuracy_m, 'speedMps', p.speed_mps, 'headingDeg', p.heading_deg, 'progressM', null)), '[]')
      from public.vehicle_positions p where p.trip_id = t.id),
    'sharing', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'vehicleId', s.vehicle_id, 'expiresAt', private.ms(s.expires_at))), '[]')
      from public.sharing_sessions s where s.trip_id = t.id),
    'stops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'activity', s.activity, 'scheduledAt', private.ms(s.scheduled_at), 'visited', s.visited, 'revision', s.revision) order by s.scheduled_at, s.id), '[]')
      from public.stops s where s.trip_id = t.id),
    'packing', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category, 'assigneeId', i.assignee_id, 'packed', i.packed, 'revision', i.revision) order by i.created_at, i.id), '[]')
      from public.packing_items i where i.trip_id = t.id),
    'polls', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'question', p.question, 'closed', p.closed_at is not null,
        'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label) order by o.position) from public.poll_options o where o.poll_id = p.id),
        'votes', (select coalesce(jsonb_object_agg(v.member_id, v.option_id), '{}') from public.votes v where v.poll_id = p.id)) order by p.created_at desc), '[]')
      from public.polls p where p.trip_id = t.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'authorId', m.author_id, 'text', m.body, 'alert', m.alert, 'sentAt', private.ms(m.sent_at),
        'acknowledgedBy', (select coalesce(jsonb_agg(a.member_id order by a.acknowledged_at), '[]') from public.acknowledgements a where a.message_id = m.id)) order by m.sent_at, m.id), '[]')
      from (select * from public.messages where trip_id = t.id order by sent_at desc limit 100) m),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'category', e.category, 'payerId', e.payer_id, 'amount', e.amount, 'revision', e.revision,
        'shares', (select jsonb_object_agg(s.member_id, s.amount) from public.expense_shares s where s.expense_id = e.id)) order by e.created_at, e.id), '[]')
      from public.expenses e where e.trip_id = t.id and e.voided_at is null),
    'settlements', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'fromId', s.from_id, 'toId', s.to_id, 'amount', s.amount, 'confirmed', s.confirmed_at is not null) order by s.created_at, s.id), '[]')
      from public.settlements s where s.trip_id = t.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'authorId', p.author_id, 'caption', p.caption, 'place', p.place, 'addedAt', private.ms(p.created_at)) order by p.created_at desc, p.id), '[]')
      from public.photos p where p.trip_id = t.id)
  )
  from public.trips t where t.id = p_trip_id
$$;
grant execute on function public.get_trip_snapshot(uuid) to authenticated;

/*
 * Realtime sends "something changed", never the data. Supabase checks channel
 * access when a client subscribes, so a removed member could keep an open
 * channel for a while. With hints only, they learn nothing: the refetch that
 * follows is filtered by row-level security.
 */
create function private.hint_trip_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_trip text := coalesce(v_row ->> 'trip_id', v_row ->> 'id');
begin
  perform realtime.send(jsonb_build_object('table', tg_table_name), 'changed', 'trip:' || v_trip, true);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['trips', 'trip_members', 'vehicles', 'sharing_sessions', 'vehicle_positions', 'messages', 'acknowledgements',
                           'stops', 'packing_items', 'polls', 'votes', 'expenses', 'settlements', 'photos'] loop
    execute format('create trigger hint_trip_changed after insert or update or delete on public.%I for each row execute function private.hint_trip_changed()', t);
  end loop;
end $$;

create policy "members receive trip hints" on realtime.messages for select to authenticated
using (
  private.member_id(case when (select realtime.topic()) ~ '^trip:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then substr((select realtime.topic()), 6)::uuid end) is not null
);
