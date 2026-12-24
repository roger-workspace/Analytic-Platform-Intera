-- Private OAuth connections. Property IDs and labels are provisioned outside Git.
create table integration_setup.ga4_catalog (
 property text primary key check(property ~ '^[0-9]{1,24}$'),
 domain text unique not null check(domain ~ '^[a-z0-9][a-z0-9.-]{0,62}$'),
 priority integer not null
);
create table integration_setup.ga4_consent (
 owner_id uuid primary key default public.actor() references auth.users on delete cascade,
 sid uuid not null,
 state text unique not null,
 verifier text not null,
 properties text[] not null check(cardinality(properties) between 1 and 10),
 expires_at timestamptz not null default now()+interval '10 minutes'
);
create table integration_setup.ga4_connections (
 org text not null default 'demo' check(org='demo'),
 owner_id uuid not null default public.actor(),
 property text not null references integration_setup.ga4_catalog,
 primary key(owner_id,property),
 foreign key(org,owner_id) references public.memberships(org,user_id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 sealed bytea check(octet_length(sealed) between 29 and 8220),
 readings jsonb not null check(jsonb_typeof(readings)='array' and jsonb_array_length(readings) between 1 and 365),
 through date not null,
 updated_at timestamptz not null default now(),
 next_at timestamptz,
 issue text,
 attempts integer not null default 0,
 check(sealed is not null or next_at is null)
);
create index ga4_due on integration_setup.ga4_connections(next_at) where next_at is not null;
alter table integration_setup.ga4_catalog enable row level security;
alter table integration_setup.ga4_consent enable row level security;
alter table integration_setup.ga4_connections enable row level security;
alter table integration_setup.ga4_catalog force row level security;
alter table integration_setup.ga4_consent force row level security;
alter table integration_setup.ga4_connections force row level security;
revoke all on integration_setup.ga4_catalog, integration_setup.ga4_consent, integration_setup.ga4_connections from public;
create policy ga4_catalog_read on integration_setup.ga4_catalog for select to hub
 using(public.permission('demo') is not null);
create policy ga4_pending on integration_setup.ga4_consent for all to hub
 using(owner_id=public.actor() and public.permission('demo') is not null)
 with check(owner_id=public.actor() and public.permission('demo') is not null);
create policy ga4_personal on integration_setup.ga4_connections for all to hub
 using(owner_id=public.actor() and public.permission('demo') is not null)
 with check(owner_id=public.actor() and public.permission('demo') is not null);
grant select on integration_setup.ga4_catalog to hub;
grant select,insert(sid,state,verifier,properties),delete on integration_setup.ga4_consent to hub;
grant select(owner_id,property,revision,readings,through,updated_at,issue,next_at),
 insert(property,sealed,readings,through,next_at),
 update(sealed,readings,through,updated_at,issue,attempts,next_at,revision)
 on integration_setup.ga4_connections to hub;
