// Runs only on a disposable, loopback PostgreSQL instance. Never uses app secrets.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { userInfo, tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const exec = promisify(execFile);
const database = `pitch_test_${Date.now()}`;
const restoreDatabase = `${database}_restore`;
const directory = await mkdtemp(path.join(tmpdir(), 'pitch-backup-test-'));
const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: process.env.TEST_PGPORT || '55439', PGUSER: process.env.TEST_PGUSER || userInfo().username, PGPASSWORD: process.env.TEST_PGPASSWORD || '', PGSSLMODE: 'disable' };
delete env.PGSERVICE; delete env.PGSERVICEFILE;
async function sql(query, db = database) {
  const { stdout } = await exec('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', query], { env });
  return stdout.trim();
}
let checks = 0;
function check(value, expected, label) { assert.deepEqual(value, expected, label); checks++; }
try {
  await sql(`create database ${database}`, 'postgres');
  await sql(`do $$ begin
    if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
    if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
    if not exists(select from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
  end $$;`);
  await sql(await readFile(new URL('../supabase/migrations/202612030001_workspace.sql', import.meta.url), 'utf8'));
  check(await sql("select relrowsecurity from pg_class where oid='public.screenplays'::regclass"), 't', 'RLS enabled');
  for (const role of ['anon', 'authenticated']) {
    check(await sql(`select has_table_privilege('${role}','public.screenplays','SELECT,INSERT,UPDATE,DELETE')`), 'f', `${role} table denied`);
    check(await sql(`select has_function_privilege('${role}','public.reserve_workspace_login(text)','EXECUTE')`), 'f', `${role} limiter denied`);
  }
  const id = '128f98b2-7a22-44bd-9199-5752d398e569';
  await sql(`set role service_role; insert into public.screenplays(id,title,document) values ('${id}','Test','{"type":"doc","content":[]}');`);
  const updates = await Promise.all(Array.from({ length: 8 }, (_, i) => sql(`set role service_role; update public.screenplays set title='Writer ${i}',revision=revision+1 where id='${id}' and revision=0 and deleted_at is null returning revision;`)));
  check(updates.filter(Boolean), ['1'], 'exactly one concurrent save wins');
  check(await sql(`select revision from public.screenplays where id='${id}'`), '1', 'revision increment persisted');
  check(await sql(`select updated_at > created_at from public.screenplays where id='${id}'`), 't', 'database updates timestamp');
  check(await sql(`update public.screenplays set deleted_at=now(),revision=revision+1 where id='${id}' and revision=0 returning revision;`), '', 'stale delete rejected');
  await sql(`update public.screenplays set deleted_at=now(),revision=revision+1 where id='${id}' and revision=1;`);
  check(await sql(`update public.screenplays set title='Resurrection',revision=revision+1 where id='${id}' and revision=2 and deleted_at is null returning revision;`), '', 'deleted draft cannot be overwritten');
  const key = 'a'.repeat(64);
  const reservations = await Promise.all(Array.from({ length: 12 }, () => sql(`set role service_role; select public.reserve_workspace_login('${key}')`).then(JSON.parse)));
  check(reservations.filter(r => r.allowed).length, 5, 'parallel requests cannot bypass client limit');
  const window = reservations.find(r => r.allowed).windowStart;
  await sql(`set role service_role; select public.release_workspace_login('${key}','${window}'::timestamptz)`);
  check(JSON.parse(await sql(`select public.reserve_workspace_login('${key}')`)).allowed, true, 'success releases one reservation');
  await sql(`update private.login_attempts set window_start=now()-interval '16 minutes';`);
  check(JSON.parse(await sql(`select public.reserve_workspace_login('${key}')`)).allowed, true, 'expired window resets');
  await sql(`select public.release_workspace_login('${key}','${window}'::timestamptz)`);
  check(await sql(`select attempts from private.login_attempts where client_key='${key}'`), '1', 'old release cannot change new window');
  await sql(`update private.login_attempts set attempts=100 where client_key='global';`);
  check(JSON.parse(await sql(`select public.reserve_workspace_login('${'b'.repeat(64)}')`)).allowed, false, 'global budget enforced');
  const backup = path.join(directory, 'workspace.dump');
  await exec('pg_dump', ['--data-only', '--table=public.screenplays', '--format=custom', '--file', backup, '--dbname', database], { env });
  await sql(`create database ${restoreDatabase}`, 'postgres');
  await sql(await readFile(new URL('../supabase/migrations/202612030001_workspace.sql', import.meta.url), 'utf8'), restoreDatabase);
  await exec('pg_restore', ['--data-only', '--no-owner', '--no-privileges', '--exit-on-error', '--dbname', restoreDatabase, backup], { env });
  check(await sql('select row_to_json(s) from public.screenplays s', restoreDatabase), await sql('select row_to_json(s) from public.screenplays s'), 'backup restores every content field and deleted row');
  check(await sql("select has_table_privilege('anon','public.screenplays','SELECT')", restoreDatabase), 'f', 'restore retains denied anonymous access');
  console.log(`${checks} PostgreSQL migration, permissions, concurrency, limiter and backup-restore checks passed.`);
} finally {
  await sql(`drop database if exists ${restoreDatabase} with (force)`, 'postgres');
  await sql(`drop database if exists ${database} with (force)`, 'postgres');
  await rm(directory, { recursive: true, force: true });
}
