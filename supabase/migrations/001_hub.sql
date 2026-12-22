create type hub_role as enum ('reader','director','marketing','admin');
create table organizations(id text primary key, name text not null);
create table memberships(
 org text references organizations, user_id uuid references auth.users on delete cascade,
 role hub_role not null, primary key(org,user_id)
);
create table connections(
 org text references organizations, source text, account text, zone text not null, enabled boolean not null default true,
 primary key(org,source,account)
);
create table sync_runs(
 org text, source text, account text, start_date date, end_date date, version int,
 state text not null, updated_at timestamptz not null default now(), error_code text,
 primary key(org,source,account,start_date,end_date,version),
 foreign key(org,source,account) references connections
);
create table metrics(
 org text, source text, account text, day date, metric text, dimension text default '',
 unit text not null, value integer check(value >= 0), provisional boolean not null, updated_at timestamptz not null,
 primary key(org,source,account,day,metric,dimension),
 foreign key(org,source,account) references connections
);
create table schedules(
 org text references organizations, id uuid default gen_random_uuid(), frequency text not null, zone text not null default 'Europe/Madrid',
 enabled boolean not null default false, primary key(org,id)
);
create table reports(
 org text references organizations, id uuid default gen_random_uuid(), period text not null, version int not null default 1,
 published boolean not null default false, snapshot jsonb not null, created_at timestamptz default now(),
 primary key(org,id),unique(org,period,version)
);
create table audit(
 org text references organizations,id uuid default gen_random_uuid(),user_id uuid references auth.users, event text not null,
 object_id uuid, created_at timestamptz default now(), primary key(org,id)
);

create function actor() returns uuid language sql stable as $$
 select nullif(current_setting('hub.user_id',true),'')::uuid
$$;
create function active_session(sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.sessions where user_id=public.actor() and id=sid and (not_after is null or not_after>now()))
$$;
revoke all on function active_session(uuid) from public;
grant execute on function active_session(uuid) to hub;
alter table memberships enable row level security;
create policy self on memberships for select to hub using(user_id=actor());
create function permission(tenant text) returns hub_role language sql stable as $$
 select role from memberships where org=tenant and user_id=actor()
$$;
alter table organizations enable row level security;
create policy member on organizations for select to hub using(permission(id) is not null);
alter table connections enable row level security;
alter table metrics enable row level security;
alter table reports enable row level security;
alter table schedules enable row level security;
alter table sync_runs enable row level security;
alter table audit enable row level security;
create policy read_connections on connections for select to hub using(permission(org) is not null);
create policy manage on connections for update to hub using(permission(org)='admin');
create policy read_metrics on metrics for select to hub using(permission(org) is not null);
create policy read_reports on reports for select to hub using(permission(org) is not null and (published or permission(org)>='director'));
create policy generate on reports for insert to hub with check(permission(org)>='director');
create policy regenerate on reports for update to hub using(permission(org)>='director');
create policy log on audit for insert to hub with check(user_id=actor() and permission(org) is not null);
grant select on organizations,memberships,metrics,reports,connections to hub;
grant update(enabled) on connections to hub;
grant insert,update(snapshot,created_at) on reports to hub;
grant insert on audit to hub;
