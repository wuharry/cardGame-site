-- Website only. Requires the existing game DB with 20261121_analytics_security.sql.
-- No visitor IDs or URLs. Only the service clock sets the reporting day and counts.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $$ begin
  if to_regprocedure('tcg_private.require_admin(boolean)') is null
    or to_regclass('tcg_private.guest_play_stats') is null
    or not exists (select 1 from information_schema.columns where table_schema='tcg_private'
      and table_name='play_sessions' and column_name='received_at') then
    raise exception 'site traffic requires the existing admin and analytics migrations';
  end if;
end $$;

create table if not exists tcg_private.site_traffic (
  day date not null,
  source text not null check(source in ('baha','discord','line','facebook','google','youtube','itch','direct','other')),
  event text not null check(event in ('visit','view','windows','macos','linux','android','mirror')),
  hits integer not null default 1,
  minute_hits integer not null default 1,
  last_at timestamptz not null,
  primary key(day, source, event)
);
alter table tcg_private.site_traffic enable row level security;
revoke all on tcg_private.site_traffic from public, anon, authenticated, service_role;

-- Anonymous, informational only. Fixed dimensions bound storage to 63 rows/day.
-- Limit bursts per counter, without storing IPs or tracking individual visitors.
create or replace function public.tcg_report_site_event(p_source text, p_event text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := statement_timestamp();
begin
  if p_source is null or p_event is null or octet_length(p_source)>16 or octet_length(p_event)>16 then
    raise exception 'invalid site event' using errcode='22023';
  end if;
  insert into tcg_private.site_traffic as s(day,source,event,last_at)
    values ((t at time zone 'Asia/Taipei')::date,p_source,p_event,t)
    on conflict (day,source,event) do update set
      hits=s.hits+1,
      minute_hits=case when date_trunc('minute',s.last_at)<date_trunc('minute',t)
                       then 1 else s.minute_hits+1 end,
      last_at=greatest(s.last_at,t)
    where s.minute_hits<600 or date_trunc('minute',s.last_at)<date_trunc('minute',t);
end $$;
revoke all on function public.tcg_report_site_event(text,text) from public,anon,authenticated,service_role;
grant execute on function public.tcg_report_site_event(text,text) to anon;

create or replace function public.tcg_admin_site_traffic()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (statement_timestamp() at time zone 'Asia/Taipei')::date;
begin
  perform tcg_private.require_admin();
  return jsonb_build_object(
    'schema_version',1, 'today',today, 'generated_at',statement_timestamp(),
    'first_day',(select min(day) from tcg_private.site_traffic),
    'site_at',(select max(last_at) from tcg_private.site_traffic),
    'guest_at',(select max(last_seen) from tcg_private.guest_play_stats),
    'session_at',(select max(received_at) from tcg_private.play_sessions),
    'events',(select coalesce(jsonb_agg(jsonb_build_object(
      'day',day,'source',source,'event',event,'hits',hits) order by day,source,event),'[]'::jsonb)
      from tcg_private.site_traffic where day between today-6 and today)
  );
end $$;
revoke all on function public.tcg_admin_site_traffic() from public,anon,authenticated,service_role;
grant execute on function public.tcg_admin_site_traffic() to authenticated;
notify pgrst, 'reload schema';
commit;
