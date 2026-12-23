-- Opt-in, personal imports. Never promote legacy test data or credentials.
create table integration_setup.dashboard_sources (
 owner_id uuid not null default public.actor() references auth.users(id) on delete cascade,
 provider text not null,
 key_id uuid references integration_setup.personal_keys(id) on delete cascade,
 key_revision uuid,
 account text not null check(length(account) between 1 and 512),
 readings jsonb not null check(jsonb_typeof(readings)='array' and jsonb_array_length(readings) between 1 and 1000),
 updated_at timestamptz not null default now(),
 through date not null,
 revision uuid not null default gen_random_uuid(),
 primary key (owner_id,provider),
 check ((provider in ('ga4','search','brevo') and key_id is not null and key_revision is not null)
    or (provider in ('linkedin','youtube') and key_id is null and key_revision is null))
);
alter table integration_setup.dashboard_sources enable row level security;
alter table integration_setup.dashboard_sources force row level security;
revoke all on integration_setup.dashboard_sources from public;
create policy own_dashboard on integration_setup.dashboard_sources for all to hub
 using (owner_id=public.actor() and public.permission('demo') is not null)
 with check (owner_id=public.actor() and public.permission('demo') is not null and
   (key_id is null or exists(select from integration_setup.personal_keys k
     where k.id=key_id and k.owner_id=public.actor() and k.service=provider and k.revision=key_revision)));
grant select,insert(provider,key_id,key_revision,account,readings,through),
 update(key_id,key_revision,account,readings,through,updated_at,revision),delete
 on integration_setup.dashboard_sources to hub;

create table integration_setup.personal_preferences (
 owner_id uuid primary key default public.actor() references auth.users(id) on delete cascade,
 mode text not null check(mode='personal'),
 settings jsonb not null check(jsonb_typeof(settings)='object' and octet_length(settings::text)<=65536),
 revision uuid not null default gen_random_uuid()
);
alter table integration_setup.personal_preferences enable row level security;
alter table integration_setup.personal_preferences force row level security;
revoke all on integration_setup.personal_preferences from public;
create policy own_preferences on integration_setup.personal_preferences for all to hub
 using (owner_id=public.actor() and public.permission('demo') is not null)
 with check (owner_id=public.actor() and public.permission('demo') is not null);
grant select,insert(mode,settings),update(settings,revision) on integration_setup.personal_preferences to hub;
