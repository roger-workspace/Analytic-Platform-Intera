-- Apply after 003_api_integrations.sql and optional/001_live.sql.
-- Existing sources remain manually provisioned. No account is enabled here.
begin;
alter table intera_live.runs add column scheduled boolean not null default true;
alter table intera_live.sources
  add column api_id uuid unique references integration_setup.apis(id) on delete restrict,
  add column sealed bytea,
  add column requested_at timestamptz,
  add column revision uuid not null default gen_random_uuid(),
  add constraint linked_key check ((api_id is null) = (sealed is null));

-- Never let a demo credential or an arbitrary endpoint reach the live worker.
create function intera_live.validate_link() returns trigger language plpgsql
set search_path = pg_catalog, public as $$
begin
  if old.api_id is not null and new.api_id is null then
    new.enabled := false;
    new.sealed := null;
    new.requested_at := null;
  elsif new.api_id is not null and
    (not new.enabled or not exists (select from integration_setup.apis a
       where a.id=new.api_id and a.org='demo' and a.provider=new.provider and a.target=new.account
       and a.auth=case when new.provider='brevo' then 'key' else 'oauth' end)) then
    raise exception 'Unapproved configuration';
  end if;
  new.revision := gen_random_uuid();
  return new;
end $$;
create trigger validate_link before update of api_id,enabled,sealed,account,provider
  on intera_live.sources for each row execute function intera_live.validate_link();

revoke select on intera_live.sources from hub;
grant select(provider,account,enabled,api_id,requested_at,revision),
  update(enabled,api_id,sealed,requested_at) on intera_live.sources to hub;
grant update(requested_at) on intera_live.sources to intera_sync;
create policy worker_ack on intera_live.sources for update to intera_sync
  using(enabled) with check(enabled);
create function intera_live.manager() returns boolean language sql stable security invoker
  set search_path = pg_catalog, public as $$
  select public.permission('demo')='admin' and exists(
    select from intera_live.readers where user_id=public.actor())
$$;
revoke all on function intera_live.manager() from public;
grant execute on function intera_live.manager() to hub;
drop policy admin_sources on intera_live.sources;
create policy admin_sources on intera_live.sources for select to hub using(intera_live.manager());
create policy manage_links on intera_live.sources for update to hub
  using(intera_live.manager()) with check(intera_live.manager() and (not enabled or api_id is not null));
alter policy authorized_data on intera_live.points using (
  provider in (select provider from intera_live.sources where enabled));
alter policy authorized_data on intera_live.runs using (
  provider in (select provider from intera_live.sources where enabled));

create table intera_live.consents (
  state text primary key,
  user_id uuid not null,
  sid uuid not null,
  api_id uuid not null references integration_setup.apis on delete cascade,
  revision uuid not null,
  verifier text not null,
  expires_at timestamptz not null default now() + interval '5 minutes'
);
alter table intera_live.consents enable row level security;
create policy own_consent on intera_live.consents for all to hub
  using (intera_live.manager() and user_id=public.actor())
  with check (intera_live.manager() and user_id=public.actor());
grant select,insert,delete on intera_live.consents to hub;
commit;
