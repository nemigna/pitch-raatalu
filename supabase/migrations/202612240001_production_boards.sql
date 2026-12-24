begin;
create table public.production_boards (
  screenplay_id uuid primary key references public.screenplays(id) on delete cascade,
  revision bigint not null check (revision > 0),
  cards jsonb not null check (jsonb_typeof(cards) = 'array')
);
alter table public.production_boards enable row level security;
revoke all on public.production_boards from public, anon, authenticated;
grant select,insert,update on public.production_boards to service_role;

create function public.save_production_board(script uuid, expected bigint, items jsonb)
returns bigint language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.screenplays where id=script and deleted_at is null for update;
  if not found then return -1; end if;
  if expected=0 then
    insert into public.production_boards values (script,1,items) on conflict do nothing;
  else
    update public.production_boards set cards=items, revision=revision+1
      where screenplay_id=script and revision=expected;
  end if;
  if not found then return 0; end if;
  return expected+1;
end;
$$;
revoke all on function public.save_production_board(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.save_production_board(uuid,bigint,jsonb) to service_role;
commit;
