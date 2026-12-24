-- Run after 007 and optional/003 in one transaction. Reuse the signed dispatch and existing cron job.
grant usage on schema integration_setup to intera_sync;
grant select, update(readings,through,revision,updated_at,next_at,issue,attempts)
 on integration_setup.ga4_connections to intera_sync;
create policy ga4_background on integration_setup.ga4_connections for all to intera_sync
 using(sealed is not null) with check(sealed is not null);

create or replace function intera_live.dispatch(probe_only boolean default false) returns bigint
language plpgsql security invoker set search_path=pg_catalog as $$
declare
  madrid timestamp := now() at time zone 'Europe/Madrid';
  ticket uuid;
  signing_key text;
  endpoint text;
begin
  delete from intera_live.tickets where expires_at<=now();
  if not probe_only and not exists (
    select from integration_setup.ga4_connections where next_at <= now() and sealed is not null
  ) and not exists (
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
