-- Configuration only. No link to enabled sources, imports or live workers.
create schema integration_setup;
revoke all on schema integration_setup from public;
grant usage on schema integration_setup to hub;

create table integration_setup.apis (
  org text not null references public.organizations,
  id uuid primary key,
  provider text not null check (provider in ('brevo','ga4','search','custom')),
  name text not null check (length(name) between 2 and 70),
  target text not null check (length(target) between 1 and 512),
  auth text not null check (auth in ('key','bearer','oauth')),
  header text,
  credential bytea,
  created_at timestamptz not null default now(),
  check ((auth = 'key') = (header is not null)),
  check ((auth = 'oauth') = (credential is null))
);
create unique index api_name on integration_setup.apis(org,provider,lower(name));
alter table integration_setup.apis enable row level security;
create policy manage_api on integration_setup.apis for all to hub
  using (public.permission(org)='admin') with check (public.permission(org)='admin');
-- Even the web role cannot read back encrypted credentials.
grant select(org,id,provider,name,target,auth,header,created_at),
  insert(org,id,provider,name,target,auth,header,credential),
  update(credential),delete on integration_setup.apis to hub;
