-- Supabase only. Install pg_cron and pg_net first. The owner provisions Vault
-- and registers the schedule separately, after verifying the deployment.
begin;
create table intera_live.tickets (
  id uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '2 minutes',
  probe boolean not null
);
alter table intera_live.tickets enable row level security;
revoke all on intera_live.tickets from public, anon, authenticated, hub;
grant select, delete on intera_live.tickets to intera_sync;
create policy claim on intera_live.tickets for select to intera_sync using (expires_at>now());
create policy consume on intera_live.tickets for delete to intera_sync using (expires_at>now());

create function intera_live.dispatch(probe_only boolean default false) returns bigint
language plpgsql security invoker set search_path=pg_catalog as $$
declare
  madrid timestamp := now() at time zone 'Europe/Madrid';
  ticket uuid;
  signing_key text;
  endpoint text;
begin
  delete from intera_live.tickets where expires_at<=now();
  if not probe_only and not exists (
    select from intera_live.sources s
    left join intera_live.runs r on r.provider=s.provider and r.account=s.account and r.run_day=madrid::date
    where s.enabled and s.api_id is not null and
      (s.requested_at is not null or
      (madrid::time >= time '09:00' and coalesce(r.attempts,0)<3 and
       (r.status is null or not r.scheduled or r.status='error')))
  ) then return null; end if;

  select decrypted_secret into strict signing_key from vault.decrypted_secrets where name='intera_dispatch_key';
  select decrypted_secret into strict endpoint from vault.decrypted_secrets where name='intera_sync_origin';
  if endpoint !~ '^https://[a-z0-9.-]+$' or signing_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid scheduler configuration';
  end if;
  insert into intera_live.tickets(probe) values(probe_only) returning id into ticket;
  return net.http_post(
    url:=endpoint||'/api/live/sync',
    headers:=jsonb_build_object('Content-Type','application/json','x-intera-ticket',
      ticket::text||'.'||encode(extensions.hmac('intera-live:'||ticket::text,signing_key,'sha256'),'hex')),
    body:='{}'::jsonb, timeout_milliseconds:=300000);
end $$;
revoke all on function intera_live.dispatch(boolean) from public, anon, authenticated, hub, intera_sync, intera_worker;
commit;
