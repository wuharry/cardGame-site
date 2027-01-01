-- Apply after 20261214_internal_installs.sql and 20261216_site_traffic.sql.
-- No data backfill. The old site RPC stays usable by cached website releases.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table if not exists tcg_private.country_ingest (
  singleton boolean primary key default true check(singleton),
  key_hash bytea not null check(octet_length(key_hash)=32),
  first_day date,
  last_cleanup date,
  game_minute timestamptz,
  game_hits integer not null default 0
);
create table if not exists tcg_private.country_activity (
  day date not null,
  game boolean not null,
  subject bytea not null check(octet_length(subject)=32),
  country text not null check(country ~ '^[A-Z]{2}$'),
  stages smallint not null check((game and stages between 1 and 15) or (not game and stages=0)),
  primary key(day, game, subject)
);
create table if not exists tcg_private.country_downloads (
  day date not null,
  country text not null check(country ~ '^[A-Z]{2}$'),
  clicks integer not null check(clicks>0),
  primary key(day,country)
);
alter table tcg_private.country_ingest enable row level security;
alter table tcg_private.country_activity enable row level security;
alter table tcg_private.country_downloads enable row level security;
revoke all on tcg_private.country_ingest, tcg_private.country_activity, tcg_private.country_downloads
  from public, anon, authenticated, service_role;

-- Share the existing burst limit across new and legacy clients. Only count an
-- attributed visit or click if its ordinary site counter accepted the event.
create or replace function tcg_private.count_site_event(p_source text, p_event text)
returns boolean language plpgsql set search_path = '' as $$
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
  return found;
end $$;
revoke all on function tcg_private.count_site_event(text,text) from public,anon,authenticated,service_role;

create or replace function public.tcg_report_site_event(p_source text,p_event text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform tcg_private.count_site_event(p_source,p_event);
end $$;

create or replace function public.tcg_report_country_event(
  p_source text, p_event text, p_key text, p_country text
) returns void language plpgsql security definer set search_path='' as $$
declare
  t timestamptz := statement_timestamp();
  d date := (t at time zone 'Asia/Taipei')::date;
  secret text := nullif(current_setting('request.headers',true),'')::jsonb->>'x-deckmarch-traffic';
  stage smallint := case p_event when 'launch' then 1 when 'ready' then 2
                        when 'tutorial' then 4 when 'match' then 8 else 0 end;
  salt bytea;
begin
  select key_hash into salt from tcg_private.country_ingest where singleton;
  if salt is null or secret is null or octet_length(secret) not between 32 and 256
     or sha256(convert_to(secret,'UTF8')) <> salt then
    raise exception 'traffic gateway required' using errcode='42501';
  end if;
  if p_country is null or p_country !~ '^[A-Z]{2}$' or p_event is null
     or (stage>0 and p_source is not null)
     or (stage=0 and (p_source is null or p_event not in ('visit','view','mirror','windows','macos','android','linux')))
     or (case when stage>0 or p_event in ('visit','view')
              then p_key is null or p_key !~ '^[0-9a-f]{64}$' else p_key is not null end) then
    raise exception 'invalid country event' using errcode='22023';
  end if;

  if stage=0 then
    if not tcg_private.count_site_event(p_source,p_event) then return; end if;
  else
    update tcg_private.country_ingest set
      game_hits=case when game_minute is null or game_minute<date_trunc('minute',t) then 1 else game_hits+1 end,
      game_minute=greatest(game_minute,date_trunc('minute',t))
      where singleton and (game_hits<1800 or game_minute<date_trunc('minute',t));
    if not found then return; end if;
    if exists(select 1 from tcg_private.internal_installs i
        where encode(sha256(convert_to('deckmarch-country-v1:'||i.install_id::text,'UTF8')),'hex')=p_key)
      then return; end if;
  end if;

  update tcg_private.country_ingest set first_day=coalesce(first_day,d),last_cleanup=d
    where singleton and (last_cleanup is null or last_cleanup<d);
  if found then
    delete from tcg_private.country_activity where day<d-6;
    delete from tcg_private.country_downloads where day<d-6;
  end if;
  if p_key is not null then
    insert into tcg_private.country_activity as a(day,game,subject,country,stages)
    values(d,stage>0,sha256(salt || decode(p_key,'hex')),p_country,stage)
    on conflict(day,game,subject) do update
      set stages=a.stages | excluded.stages,
          country=case when a.country='ZZ' then excluded.country else a.country end
      where (a.stages | excluded.stages)<>a.stages or (a.country='ZZ' and excluded.country<>'ZZ');
  elsif p_event <> 'mirror' then
    insert into tcg_private.country_downloads as c(day,country,clicks) values(d,p_country,1)
      on conflict(day,country) do update set clicks=c.clicks+1;
  end if;
end $$;
revoke all on function public.tcg_report_country_event(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.tcg_report_country_event(text,text,text,text) to anon;

-- Deduplicate each whole period, not the sum of daily uniques. Attribute a
-- device to its first known country in the selected period. Clicks stay additive.
create or replace function tcg_private.country_summary(lo date, hi date)
returns jsonb language sql stable set search_path='' as $$
  with excluded_devices as (
    select sha256(c.key_hash || sha256(convert_to('deckmarch-country-v1:'||i.install_id::text,'UTF8'))) as subject
    from tcg_private.internal_installs i cross join tcg_private.country_ingest c
  ), people as (
    select game,subject,bit_or(stages) as stages,
      (array_agg(country order by country='ZZ',day))[1] as country
    from tcg_private.country_activity a
    where day between lo and hi and (not game or subject not in (select subject from excluded_devices))
    group by game,subject
  ), counts as (
    select country,count(*) filter(where not game) as visitors,
      count(*) filter(where stages&1<>0) as launches, count(*) filter(where stages&2<>0) as ready,
      count(*) filter(where stages&4<>0) as tutorials, count(*) filter(where stages&8<>0) as matches
    from people group by country
  ), downloads as (
    select country,sum(clicks) as clicks from tcg_private.country_downloads
    where day between lo and hi group by country
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'country',country,'visitors',coalesce(visitors,0),'clicks',coalesce(clicks,0),
    'launches',coalesce(launches,0),'ready',coalesce(ready,0),
    'tutorials',coalesce(tutorials,0),'matches',coalesce(matches,0))
    order by visitors desc nulls last, matches desc nulls last,country),'[]'::jsonb)
  from counts full join downloads using(country);
$$;
revoke all on function tcg_private.country_summary(date,date) from public,anon,authenticated,service_role;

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
    'countries',jsonb_build_object(
      'since',(select first_day from tcg_private.country_ingest where singleton),
      'today',tcg_private.country_summary(today,today),
      'yesterday',tcg_private.country_summary(today-1,today-1),
      'week',tcg_private.country_summary(today-6,today)),
    'events',(select coalesce(jsonb_agg(jsonb_build_object(
      'day',day,'source',source,'event',event,'hits',hits) order by day,source,event),'[]'::jsonb)
      from tcg_private.site_traffic where day between today-6 and today)
  );
end $$;
revoke all on function public.tcg_admin_site_traffic() from public,anon,authenticated,service_role;
grant execute on function public.tcg_admin_site_traffic() to authenticated;
notify pgrst, 'reload schema';
commit;
