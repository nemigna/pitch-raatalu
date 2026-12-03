begin;

create table public.screenplays (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 250),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  title_page jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  schema_version integer not null default 1 check (schema_version = 1),
  revision bigint not null default 0 check (revision between 0 and 9007199254740991),
  scene_count integer not null default 0 check (scene_count >= 0),
  page_count integer check (page_count between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index screenplays_active_modified_idx on public.screenplays(updated_at desc, id) where deleted_at is null;
alter table public.screenplays enable row level security;
revoke all on public.screenplays from public, anon, authenticated;
grant select, insert, update, delete on public.screenplays to service_role;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create function private.touch_screenplay() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function private.touch_screenplay() from public, anon, authenticated;
create trigger screenplays_updated_at before update on public.screenplays for each row execute function private.touch_screenplay();

create table private.login_attempts (
  client_key text primary key,
  attempts integer not null default 0 check (attempts >= 0),
  window_start timestamptz not null default now()
);
alter table private.login_attempts enable row level security;
revoke all on private.login_attempts from public, anon, authenticated;

-- All reservations share the same transaction lock so client and global budgets
-- cannot be overdrawn by concurrent serverless requests. Only hashed IPs are stored.
create function public.reserve_workspace_login(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_start timestamptz;
  v_attempts integer;
begin
  if p_key !~ '^[0-9a-f]{64}$' then raise exception 'Invalid client key'; end if;
  perform pg_advisory_xact_lock(716228194);
  delete from private.login_attempts where window_start <= v_now - interval '15 minutes';
  insert into private.login_attempts(client_key, window_start) values ('global', v_now) on conflict do nothing;
  select attempts into v_attempts from private.login_attempts where client_key = 'global';
  if v_attempts >= 100 then return jsonb_build_object('allowed', false, 'windowStart', ''); end if;
  insert into private.login_attempts(client_key, window_start) values (p_key, v_now) on conflict do nothing;
  select attempts, window_start into v_attempts, v_start from private.login_attempts where client_key = p_key;
  if v_attempts >= 5 then return jsonb_build_object('allowed', false, 'windowStart', ''); end if;
  update private.login_attempts set attempts = attempts + 1 where client_key in (p_key, 'global');
  return jsonb_build_object('allowed', true, 'windowStart', v_start);
end;
$$;

-- Successful checks release only their own reservation in the same window.
-- Failed attempts remain counted; successful checks still consume global budget.
create function public.release_workspace_login(p_key text, p_window_start timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_key !~ '^[0-9a-f]{64}$' then raise exception 'Invalid client key'; end if;
  perform pg_advisory_xact_lock(716228194);
  update private.login_attempts set attempts = greatest(0, attempts - 1)
    where client_key = p_key and window_start = p_window_start;
end;
$$;
revoke all on function public.reserve_workspace_login(text) from public, anon, authenticated;
revoke all on function public.release_workspace_login(text, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_workspace_login(text) to service_role;
grant execute on function public.release_workspace_login(text, timestamptz) to service_role;

commit;
