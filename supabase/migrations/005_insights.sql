-- Personal settings only. No analytics, credentials or report snapshots.
create table integration_setup.insight_preferences (
  owner_id uuid not null default public.actor() references auth.users(id) on delete cascade,
  mode text not null check (mode in ('demo','live')),
  settings jsonb not null check (jsonb_typeof(settings)='object' and octet_length(settings::text)<=65536),
  revision uuid not null default gen_random_uuid(),
  primary key (owner_id,mode)
);
alter table integration_setup.insight_preferences enable row level security;
alter table integration_setup.insight_preferences force row level security;
revoke all on integration_setup.insight_preferences from public;
create policy own_insights on integration_setup.insight_preferences for all to hub
  using (owner_id=public.actor() and public.permission('demo') is not null
    and (mode='demo' or public.permission('demo')='admin'))
  with check (owner_id=public.actor() and public.permission('demo') is not null
    and (mode='demo' or public.permission('demo')='admin'));
grant select,insert(mode,settings),update(settings,revision)
  on integration_setup.insight_preferences to hub;
