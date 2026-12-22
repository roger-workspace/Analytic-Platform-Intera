-- Optional, provision separately. The demo migration runner skips subdirectories.
-- Only the database owner provisions source accounts and explicitly grants readers.
create schema intera_live;
revoke all on schema intera_live from public;
create role intera_sync nologin;
grant usage on schema intera_live to intera_sync, hub;
create table intera_live.readers (
  user_id uuid primary key
);
create table intera_live.sources (
  provider text primary key check (provider in ('ga4','search','brevo')),
  account text not null check(length(account) between 1 and 255),
  enabled boolean not null default false,
  unique(provider,account)
);
create table intera_live.runs (
  provider text not null,
  account text not null,
  run_day date not null,
  start_day date not null,
  end_day date not null check(end_day>=start_day),
  status text not null check (status in ('ok','partial','error')),
  attempts integer not null default 1,
  missing integer,
  error_code text,
  finished_at timestamptz not null default clock_timestamp(),
  primary key(provider,account,run_day),
  foreign key(provider,account) references intera_live.sources(provider,account)
);
create table intera_live.points (
  provider text not null,
  account text not null,
  day date not null,
  metric text not null,
  value bigint not null check(value between 0 and 9007199254740991),
  fetched_at timestamptz not null default clock_timestamp(),
  primary key(provider,account,day,metric),
  foreign key(provider,account) references intera_live.sources(provider,account),
  check((provider='ga4' and metric='sessions') or
        (provider='search' and metric in ('clicks','impressions')) or
        (provider='brevo' and metric in ('sent','delivered')))
);
alter table intera_live.readers enable row level security;
create policy own_permission on intera_live.readers for select to hub using(user_id=public.actor());
grant select on intera_live.readers to hub;
alter table intera_live.sources enable row level security;
create policy admin_sources on intera_live.sources for select to hub
  using(enabled and exists(select from intera_live.readers where user_id=public.actor()));
create policy scheduled_sources on intera_live.sources for select to intera_sync using(enabled);
grant select on intera_live.sources to hub, intera_sync;
do $$
declare t text;
begin
  foreach t in array array['runs','points'] loop
    execute format('alter table intera_live.%I enable row level security',t);
    execute format('create policy authorized_data on intera_live.%I for select to hub
       using(provider in (select provider from intera_live.sources))',t);
    execute format('create policy worker on intera_live.%I for all to intera_sync
       using(provider in (select provider from intera_live.sources))
       with check(provider in (select provider from intera_live.sources))',t);
    execute format('grant select on intera_live.%I to hub',t);
    execute format('grant select,insert,update on intera_live.%I to intera_sync',t);
  end loop;
end $$;
