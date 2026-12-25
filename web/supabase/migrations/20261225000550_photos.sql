-- TaraRelay M6: private trip album.
--
-- Files live in a private storage bucket as "<trip id>/<photo id>.jpg". Every
-- read is checked against current membership, and the app never creates public
-- or signed links, so access ends as soon as someone leaves or a photo is
-- removed. The album stays open after a trip ends.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', false, 5242880, array['image/jpeg']);

create table public.photos (
  id uuid primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  author_id uuid not null,
  caption text not null default '' check (char_length(caption) <= 140),
  -- Typed or picked by the author. Never read from the photo.
  place text check (char_length(btrim(place)) between 1 and 65),
  created_at timestamptz not null default now(),
  foreign key (trip_id, author_id) references public.trip_members (trip_id, id)
);
create index photos_trip on public.photos (trip_id, created_at);

alter table public.photos enable row level security;
create policy "members read photos" on public.photos for select to authenticated using (private.member_id(trip_id) is not null);
grant select on public.photos to authenticated;

/* The trip in a file name, or null when the name is not exactly "<uuid>/<uuid>.jpg". */
create function private.photo_trip(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
    then split_part(p_name, '/', 1)::uuid end
$$;

create function private.can_upload_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.member_id(private.photo_trip(p_name)) is not null
    -- Counts files, not album rows, so abandoned uploads cannot fill the bucket.
    and (select count(*) from storage.objects o
         where o.bucket_id = 'trip-photos' and o.owner_id = (select auth.uid())::text
           and o.name like private.photo_trip(p_name)::text || '/%') < 200
$$;

/* A file is visible once it is in the album. Before that, only to whoever uploaded it. */
create function private.can_see_photo(p_name text, p_owner text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.member_id(private.photo_trip(p_name)) is not null
    and (p_owner = (select auth.uid())::text
      or exists (select 1 from public.photos p where p.trip_id = private.photo_trip(p_name) and p.trip_id::text || '/' || p.id::text || '.jpg' = p_name))
$$;

create function private.can_delete_photo(p_name text, p_owner text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trip_members m
    where m.id = private.member_id(private.photo_trip(p_name)) and (p_owner = (select auth.uid())::text or m.role <> 'member'))
$$;
grant execute on function private.can_upload_photo(text), private.can_see_photo(text, text), private.can_delete_photo(text, text) to authenticated;

create policy "members upload trip photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-photos' and private.can_upload_photo(name));
create policy "members see trip photos" on storage.objects for select to authenticated
  using (bucket_id = 'trip-photos' and private.can_see_photo(name, owner_id));
create policy "authors and organizers delete trip photos" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and private.can_delete_photo(name, owner_id));

/* Called after the upload. Replaying it with the same id changes nothing. */
create function public.add_photo(p_trip_id uuid, p_id uuid, p_caption text default '', p_place text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.require_member(p_trip_id);
begin
  if not exists (select 1 from storage.objects where bucket_id = 'trip-photos' and name = p_trip_id::text || '/' || p_id::text || '.jpg' and owner_id = auth.uid()::text) then
    perform private.fail('NOT_FOUND');
  end if;
  insert into public.photos (id, trip_id, author_id, caption, place)
  values (p_id, p_trip_id, v_member, btrim(coalesce(p_caption, '')), nullif(btrim(p_place), '')) on conflict do nothing;
  if not exists (select 1 from public.photos where id = p_id and trip_id = p_trip_id and author_id = v_member) then perform private.fail('CONFLICT'); end if;
  return p_id;
end $$;

/* The client deletes the file first. Refusing while it still exists means a photo cannot vanish from the album but stay in storage. */
create function public.remove_photo(p_trip_id uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.require_member(p_trip_id);
  v_author uuid;
begin
  select author_id into v_author from public.photos where id = p_id and trip_id = p_trip_id for update;
  if v_author is null then return; end if;
  if v_author <> v_member and (select role from public.trip_members where id = v_member) = 'member' then perform private.fail('FORBIDDEN'); end if;
  if exists (select 1 from storage.objects where bucket_id = 'trip-photos' and name = p_trip_id::text || '/' || p_id::text || '.jpg') then perform private.fail('UNKNOWN'); end if;
  delete from public.photos where id = p_id;
end $$;

grant execute on function public.add_photo(uuid, uuid, text, text), public.remove_photo(uuid, uuid) to authenticated;
