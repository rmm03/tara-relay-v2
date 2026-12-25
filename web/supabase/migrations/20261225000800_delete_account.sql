/*
  Lets people delete their own account.

  Gone: the sign-in and email address, name, chat messages, photos, vehicles and
  location sessions. Trips nobody else is on are deleted completely.
  Kept for the rest of the group, without the name: expenses, shares,
  settlements, votes and acknowledgements. Removing those would silently change
  what other people owe.
*/

-- A null account means the person deleted it. Unique (trip_id, user_id) ignores nulls.
alter table public.trip_members alter column user_id drop not null,
  drop constraint trip_members_user_id_fkey, add foreign key (user_id) references auth.users (id) on delete set null;
alter table public.trips alter column created_by drop not null,
  drop constraint trips_created_by_fkey, add foreign key (created_by) references auth.users (id) on delete set null;
alter table public.trip_invites alter column created_by drop not null,
  drop constraint trip_invites_created_by_fkey, add foreign key (created_by) references auth.users (id) on delete set null;

/* People keep access to files they uploaded, even after leaving, so they can always delete them. */
create or replace function private.can_see_photo(p_name text, p_owner text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())::text
    or (private.member_id(private.photo_trip(p_name)) is not null
      and exists (select 1 from public.photos p where p.trip_id = private.photo_trip(p_name) and p.trip_id::text || '/' || p.id::text || '.jpg' = p_name))
$$;
create or replace function private.can_delete_photo(p_name text, p_owner text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())::text
    or exists (select 1 from public.trip_members m where m.id = private.member_id(private.photo_trip(p_name)) and m.role <> 'member')
$$;

/* Active trips where nobody else is left. */
create function private.solo_trips(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select mine.trip_id from public.trip_members mine
  where mine.user_id = p_user and mine.removed_at is null
    and not exists (select 1 from public.trip_members other where other.trip_id = mine.trip_id and other.id <> mine.id and other.removed_at is null)
$$;

/* Files that must go with the account: their own uploads, and the albums of trips about to be deleted. */
create function private.account_files(p_user uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'trip-photos' and o.owner_id = p_user::text
  union
  select o.name from public.photos p join storage.objects o on o.bucket_id = 'trip-photos' and o.name = p.trip_id::text || '/' || p.id::text || '.jpg'
  where p.trip_id in (select private.solo_trips(p_user))
$$;

/* Only the storage service can delete files, so the app asks for this list first. */
create function public.account_files() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(f), '[]') from private.account_files((select auth.uid())) f
$$;

/* Safe to repeat: once the account is gone, a second call finds nothing to do. */
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.require_user();
  v_mine public.trip_members;
  v_heir uuid;
  v_gone integer;
  v_solo uuid[];
begin
  -- One fixed order, so two people deleting accounts at once cannot deadlock.
  perform 1 from public.trips where id in (select trip_id from public.trip_members where user_id = v_user) order by id for update;
  -- The files go first. Otherwise a photo could stay in storage with nobody able to remove it.
  if exists (select 1 from private.account_files(v_user)) then perform private.fail('UNKNOWN'); end if;

  -- These rows name members, so they must go before the trip takes its members with it.
  v_solo := array(select private.solo_trips(v_user));
  delete from private.expense_history where expense_id in (select id from public.expenses where trip_id = any (v_solo));
  delete from public.expenses where trip_id = any (v_solo);
  delete from public.settlements where trip_id = any (v_solo);
  delete from public.packing_items where trip_id = any (v_solo);
  delete from public.polls where trip_id = any (v_solo);
  delete from public.photos where trip_id = any (v_solo);
  delete from public.trips where id = any (v_solo);

  for v_mine in select * from public.trip_members where user_id = v_user order by trip_id loop
    if v_mine.removed_at is null then
      perform private.detach_member(v_mine.trip_id, v_mine.id);
      if v_mine.role = 'owner' then
        -- Organizers first, then whoever joined earliest. A trip is never left without an owner.
        select id into v_heir from public.trip_members where trip_id = v_mine.trip_id and removed_at is null order by role = 'organizer' desc, joined_at, id limit 1;
        update public.trip_members set role = 'owner' where id = v_heir;
      end if;
    end if;
    delete from public.photos where author_id = v_mine.id;
    delete from public.messages where author_id = v_mine.id;
    delete from public.vehicles where driver_id = v_mine.id;
    update public.packing_items set assignee_id = null, revision = revision + 1 where assignee_id = v_mine.id;
    -- Numbered, so two deleted members can still be told apart in the wallet.
    select count(*) into v_gone from public.trip_members where trip_id = v_mine.trip_id and user_id is null;
    update public.trip_members set user_id = null, display_name = 'Deleted member' || case when v_gone > 0 then ' ' || (v_gone + 1) else '' end where id = v_mine.id;
  end loop;

  delete from private.failed_joins where user_id = v_user;
  delete from auth.users where id = v_user; -- also ends every session, and removes the profile
end $$;

grant execute on function public.account_files(), public.delete_account() to authenticated;
