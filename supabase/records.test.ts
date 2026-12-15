import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'

// Minimal stand-ins for what Supabase provides: the API roles, auth.users, auth.uid() and auth.jwt()
// (as Supabase defines it), and Storage's buckets, objects (with row level security on, as in Supabase)
// and storage.foldername().
const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable
    as $$ select coalesce(nullif(current_setting('request.jwt.claim', true), ''), nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text not null, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable
    as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, public, storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
`

const USER_A = '00000000-0000-0000-0000-00000000000a'
const USER_B = '00000000-0000-0000-0000-00000000000b'
const CLAUDE = 'claude-client'
const migrationsDir = fileURLToPath(new URL('./migrations/', import.meta.url))

let pg: PGlite

async function applyMigrations() {
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(migrationsDir + file, 'utf8'))
  }
}

/** Runs `sql` as `user`: signed in to the app, or through another app (OAuth) with its `client`. */
async function asUser<T>(user: string, sql: string, params: unknown[] = [], client?: string): Promise<T[]> {
  const claims = { sub: user, role: 'authenticated', ...(client && { client_id: client }) }
  await pg.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [
    user,
    JSON.stringify(claims),
  ])
  await pg.exec('set role authenticated')
  try {
    return (await pg.query<T>(sql, params)).rows
  } finally {
    await pg.exec('reset role')
  }
}

const push = (user: string, items: object[], client?: string) =>
  asUser(user, 'select public.push_note_records($1::jsonb)', [JSON.stringify(items)], client)

interface Row {
  collection: string
  id: string
  data: { text: string }
  updated_at: number | string
  deleted: boolean
  rev: number | string
}

const records = (user: string, client?: string) =>
  asUser<Row>(user, 'select collection, id, data, updated_at, deleted, rev from public.note_records order by rev', [], client)

const note = (text: string, updatedAt: number, deleted = false, id = 'n1') => ({
  collection: 'notes',
  id,
  data: { text },
  updated_at: updatedAt,
  deleted,
})

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(SUPABASE_STUBS)
  await pg.exec(`insert into auth.users values ('${USER_A}'), ('${USER_B}')`)
  await applyMigrations()
})

describe('note_records migration', () => {
  it('stores pushed records for the logged-in user', async () => {
    await push(USER_A, [note('ideias de viagem', 1000)])
    expect(await records(USER_A)).toEqual([expect.objectContaining({ id: 'n1', data: { text: 'ideias de viagem' } })])
  })

  it('ignores a push older than the stored version', async () => {
    const [before] = await records(USER_A)
    await push(USER_A, [note('velho', 500)])
    const [after] = await records(USER_A)
    expect(after.data.text).toBe('ideias de viagem')
    expect(Number(after.rev)).toBe(Number(before.rev))
  })

  it('applies a newer push and gives it a higher rev', async () => {
    const [before] = await records(USER_A)
    await push(USER_A, [note('viagem', 2000, true)])
    const [after] = await records(USER_A)
    expect(after).toMatchObject({ data: { text: 'viagem' }, deleted: true })
    expect(Number(after.rev)).toBeGreaterThan(Number(before.rev))
  })

  it('keeps each user’s records private', async () => {
    await push(USER_B, [note('do outro', 1000)])
    expect(await records(USER_B)).toEqual([expect.objectContaining({ data: { text: 'do outro' } })])
    expect((await records(USER_A))[0].data.text).toBe('viagem')
  })

  it('rejects pushes without a logged-in user', async () => {
    await pg.exec('set role anon')
    try {
      await expect(pg.query('select public.push_note_records($1::jsonb)', ['[]'])).rejects.toThrow()
    } finally {
      await pg.exec('reset role')
    }
  })

  it('can run again', async () => {
    await applyMigrations()
    expect(await records(USER_A)).toHaveLength(1)
  })
})

describe('another app (a Claude connector of NoneFit, NoneCash or NoneTask)', () => {
  it('reads the user’s own records, and only theirs', async () => {
    const rows = await records(USER_A, CLAUDE)
    expect(rows.map((r) => r.id)).toEqual(['n1'])
  })

  it('adds, changes and deletes nothing', async () => {
    await expect(
      asUser(USER_A, `insert into public.note_records (collection, id, data, updated_at) values ('notes', 'c1', '{}', 1)`, [], CLAUDE),
    ).rejects.toThrow()
    await expect(push(USER_A, [note('mudado', 9999)], CLAUDE)).rejects.toThrow()
    await asUser(USER_A, `update public.note_records set deleted = false where id = 'n1'`, [], CLAUDE)
    await asUser(USER_A, `delete from public.note_records where id = 'n1'`, [], CLAUDE)
    expect((await records(USER_A)).find((r) => r.id === 'n1')).toMatchObject({ deleted: true, data: { text: 'viagem' } })
  })
})

describe('note-media bucket', () => {
  const files = (user: string, client?: string) =>
    asUser<{ name: string }>(user, `select name from storage.objects where bucket_id = 'note-media' order by name`, [], client)
  const upload = (user: string, name: string, client?: string) =>
    asUser(user, `insert into storage.objects (bucket_id, name) values ('note-media', $1)`, [name], client)

  it('is private, for pictures and recordings', async () => {
    const [bucket] = (await pg.query<{ public: boolean; allowed_mime_types: string[] }>(`select public, allowed_mime_types from storage.buckets where id = 'note-media'`)).rows
    expect(bucket.public).toBe(false)
    expect(bucket.allowed_mime_types).toEqual(expect.arrayContaining(['image/webp', 'image/jpeg', 'audio/mp4', 'audio/webm', 'audio/wav']))
    expect(bucket.allowed_mime_types.every((type) => /^(image|audio)\//.test(type))).toBe(true)
  })

  it('takes the recordings migration again without changing it', async () => {
    const before = (await pg.query(`select file_size_limit, allowed_mime_types from storage.buckets where id = 'note-media'`)).rows
    await pg.exec(readFileSync(migrationsDir + '20261216000000_note_media_audio.sql', 'utf8'))
    expect((await pg.query(`select file_size_limit, allowed_mime_types from storage.buckets where id = 'note-media'`)).rows).toEqual(before)
  })

  it('lets a user add files only in their own folder', async () => {
    await upload(USER_A, `${USER_A}/m1.webp`)
    await expect(upload(USER_A, `${USER_B}/m2.webp`)).rejects.toThrow()
    await expect(upload(USER_A, 'm3.webp')).rejects.toThrow()
    expect(await files(USER_A)).toEqual([{ name: `${USER_A}/m1.webp` }])
  })

  it('keeps each user’s files private', async () => {
    await upload(USER_B, `${USER_B}/m9.webp`)
    expect(await files(USER_B)).toEqual([{ name: `${USER_B}/m9.webp` }])
    expect(await files(USER_A)).toEqual([{ name: `${USER_A}/m1.webp` }])
  })

  it('lets another app read the files but not add or delete them', async () => {
    expect(await files(USER_A, CLAUDE)).toEqual([{ name: `${USER_A}/m1.webp` }])
    await expect(upload(USER_A, `${USER_A}/c1.webp`, CLAUDE)).rejects.toThrow()
    await asUser(USER_A, `delete from storage.objects where bucket_id = 'note-media'`, [], CLAUDE)
    expect(await files(USER_A)).toHaveLength(1)
  })

  it('lets the user delete their own files', async () => {
    await asUser(USER_A, `delete from storage.objects where name = $1`, [`${USER_A}/m1.webp`])
    expect(await files(USER_A)).toEqual([])
    expect(await files(USER_B)).toHaveLength(1)
  })
})
