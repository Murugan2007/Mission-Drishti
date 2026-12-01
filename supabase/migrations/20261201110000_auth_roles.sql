/* Auth + roles. Roles live in profiles (set only by an admin via SQL), never in user-editable metadata. */
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  role text not null default 'viewer' check (role in ('commander','analyst','field','viewer')),
  created_at timestamptz not null default now()
);
alter table profiles enable row level security;
revoke all on profiles from anon, authenticated;
grant select on profiles to authenticated;
create policy "own profile" on profiles for select to authenticated using (id = auth.uid());

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create or replace function my_role() returns text language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() $$;

-- Reset policies on shared tables: signed-in only, append-only, role-checked.
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname='public' and tablename in ('plan_decisions','audit_events','agent_runs') loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;
revoke all on plan_decisions, audit_events, agent_runs from anon, authenticated;
grant select on plan_decisions, audit_events, agent_runs to authenticated;
grant insert on plan_decisions, audit_events to authenticated;
create policy "read plans" on plan_decisions for select to authenticated using (true);
create policy "commanders decide" on plan_decisions for insert to authenticated with check (my_role() = 'commander');
create policy "read audit" on audit_events for select to authenticated using (true);
create policy "log own actions" on audit_events for insert to authenticated with check (my_role() in ('commander','analyst','field'));
create policy "read agent runs" on agent_runs for select to authenticated using (true);
