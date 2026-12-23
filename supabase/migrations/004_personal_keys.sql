-- Additive. Existing configurations remain demo records, never personal credentials.
create table integration_setup.personal_keys (
  id uuid primary key,
  owner_id uuid not null default public.actor() references auth.users(id) on delete cascade,
  service text not null check (service ~ '^[a-z][a-z0-9_-]{0,40}$'),
  sealed bytea not null check (octet_length(sealed) between 29 and 4124),
  revision uuid not null default gen_random_uuid(),
  checked_at timestamptz not null default now(),
  issue text,
  unique (owner_id, service)
);
alter table integration_setup.personal_keys enable row level security;
alter table integration_setup.personal_keys force row level security;
revoke all on integration_setup.personal_keys from public;
create policy personal_only on integration_setup.personal_keys for all to hub
  using (owner_id=public.actor() and public.permission('demo') is not null)
  with check (owner_id=public.actor() and public.permission('demo') is not null);
grant select,insert(id,service,sealed),update(sealed,checked_at,issue,revision),delete
  on integration_setup.personal_keys to hub;

-- Scope existing admin-only configuration and live controls to their creator
-- without granting access to the audit trail or modifying any existing table.
create function integration_setup.owns_api(api uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (select from public.audit where org='demo' and event='api:create'
   and object_id=api and user_id=public.actor())
$$;
revoke all on function integration_setup.owns_api(uuid) from public;
grant execute on function integration_setup.owns_api(uuid) to hub;
