-- Manual uploads are isolated from the simulated connectors and reports.
create table manual_integrations (
  id uuid primary key default gen_random_uuid(),
  org text not null references organizations,
  provider text not null check (length(provider) between 2 and 40),
  name text not null check (length(name) between 2 and 70),
  readings jsonb not null default '[]' check (
    jsonb_typeof(readings) = 'array' and jsonb_array_length(readings) <= 500
  ),
  updated_at timestamptz not null default now()
);
create unique index manual_integration_name on manual_integrations(org,provider,lower(name));
alter table manual_integrations enable row level security;
create policy manage_manual on manual_integrations for all to hub
  using (permission(org)='admin') with check (permission(org)='admin');
grant select,insert(org,provider,name,readings),update(readings,updated_at),delete on manual_integrations to hub;
