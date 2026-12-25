import { readdirSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

/** The parts of a Supabase project the migrations rely on. */
const SUPABASE_STUB = `
  create role anon; create role authenticated;
  -- Supabase grants these by default; the migrations must undo them.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema realtime; grant usage on schema realtime to authenticated;
  create table realtime.messages (id serial, topic text, event text, payload jsonb, private boolean);
  alter table realtime.messages enable row level security;
  grant select on realtime.messages to authenticated;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as
    $$ insert into realtime.messages (topic, event, payload, private) values (topic, event, payload, private) $$;
  create schema storage; grant usage on schema storage to anon, authenticated;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner_id text, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create schema net; create table net.requests (url text, headers jsonb, body jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as $$ insert into net.requests values (url, headers, body) returning 1::bigint $$;
  create schema extensions; create extension pgcrypto schema extensions;
  create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
`

export type Row = Record<string, unknown>

export async function createDatabase() {
  const db = await PGlite.create({ extensions: { pgcrypto } })
  await db.exec(SUPABASE_STUB)
  const dir = new URL('../../supabase/migrations/', import.meta.url)
  for (const file of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(file, dir), 'utf8'))

  /** Runs a statement exactly as the API would for this user: restricted role plus their identity. */
  async function as<T = Row>(userId: string | null, sql: string, params: unknown[] = [], topic = ''): Promise<T[]> {
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('realtime.topic', $2, true)`, [userId ?? '', topic])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })
  }

  /** Calls an RPC with named arguments, the way supabase-js does. */
  async function rpc<T = unknown>(userId: string | null, name: string, args: Row = {}): Promise<T> {
    const keys = Object.keys(args)
    const rows = await as<{ result: T }>(userId, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as result`, Object.values(args))
    return rows[0]!.result
  }

  async function user(name: string): Promise<string> {
    const id = randomUUID()
    await db.query('insert into auth.users (id) values ($1)', [id])
    await rpc(id, 'save_profile', { p_display_name: name })
    return id
  }

  async function trip(owner: string): Promise<string> {
    return rpc<string>(owner, 'create_trip', { p_request_id: randomUUID(), p_name: 'Baguio', p_origin: 'Dagupan', p_destination: 'Baguio', p_distance_km: 76 })
  }

  async function join(owner: string, tripId: string, ...users: string[]) {
    const code = await rpc<string>(owner, 'create_invite', { p_trip_id: tripId })
    for (const u of users) await rpc(u, 'join_trip', { p_code: code })
    return code
  }

  async function memberId(tripId: string, userId: string): Promise<string> {
    const { rows } = await db.query<{ id: string }>('select id from public.trip_members where trip_id = $1 and user_id = $2', [tripId, userId])
    return rows[0]!.id
  }

  return { db, as, rpc, user, trip, join, memberId }
}

export type TestDatabase = Awaited<ReturnType<typeof createDatabase>>
