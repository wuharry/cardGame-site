-- Run after the game's play telemetry and admin migrations. Keep v1 for open tabs.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- The game sends lifetime counters, including starts without a final session.
-- Attribute only new starts to the Taipei day and version that reported them.
create table if not exists tcg_private.guest_match_days (
  install_id uuid not null references tcg_private.guest_play_stats(install_id) on delete cascade,
  day date not null,
  version text not null,
  mode text not null check (mode in ('pve','lan','hotseat')),
  starts bigint not null check (starts >= 0),
  -- Lifetime snapshots may include older starts that cannot be assigned a date.
  high_water bigint not null check (high_water >= 0),
  legacy_until timestamptz,
  primary key (install_id, day, version, mode)
);
alter table tcg_private.guest_match_days enable row level security;
revoke all on tcg_private.guest_match_days from public, anon, authenticated, service_role;

create or replace function tcg_private.track_guest_match_days()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  today date := (new.last_seen at time zone 'Asia/Taipei')::date;
begin
  if tg_op = 'UPDATE' and today = (old.last_seen at time zone 'Asia/Taipei')::date
     and new.stats->>'version' = old.stats->>'version' and new.stats->'modes' = old.stats->'modes' then
    return new;
  end if;
  insert into tcg_private.guest_match_days as d (install_id, day, version, mode, starts, high_water)
    select new.install_id, today, new.stats->>'version', m,
      greatest(0, (c->>'started')::bigint - prior.peak),
      greatest(prior.peak, (c->>'started')::bigint)
    from jsonb_each(new.stats->'modes') as modes(m,c)
    cross join lateral (
      select greatest(coalesce(max(h.high_water), 0), (old.stats->'modes'->m->>'started')::bigint) as peak
      from tcg_private.guest_match_days h where h.install_id = new.install_id and h.mode = m
    ) prior
    where m in ('pve','lan','hotseat')
    on conflict (install_id, day, version, mode) do update
      set starts = d.starts + excluded.starts, high_water = excluded.high_water
      where excluded.high_water > d.high_water;
  return new;
end $$;
revoke all on function tcg_private.track_guest_match_days() from public, anon, authenticated, service_role;

-- Install and seed atomically. Only one-day snapshots have a known report day.
-- Never assign a returning player's whole history to the most recent version.
drop trigger if exists track_guest_match_days on tcg_private.guest_play_stats;
create trigger track_guest_match_days after insert or update of stats on tcg_private.guest_play_stats
  for each row execute function tcg_private.track_guest_match_days();
-- For a mixed history keep a cutoff instead of assigning its lifetime counter
-- to the last day. Even late sessions before that cutoff belong to the old history.
insert into tcg_private.guest_match_days (install_id, day, version, mode, starts, high_water, legacy_until)
  select g.install_id, (g.last_seen at time zone 'Asia/Taipei')::date, g.stats->>'version', m,
    case when known_day then (c->>'started')::bigint else 0 end, (c->>'started')::bigint,
    case when not known_day then g.last_seen end
  from (
    select s.*, (first_seen at time zone 'Asia/Taipei')::date = (last_seen at time zone 'Asia/Taipei')::date
      and not exists (select 1 from tcg_private.play_sessions p
        where p.install_id = s.install_id and p.version <> s.stats->>'version') as known_day
    from tcg_private.guest_play_stats s
    where not exists (select 1 from tcg_private.guest_match_days d where d.install_id = s.install_id)
  ) g cross join lateral jsonb_each(g.stats->'modes') as modes(m,c)
  where m in ('pve','lan','hotseat') on conflict do nothing;

create or replace function public.tcg_admin_match_analytics_v2(
  p_period text, p_mode text, p_version text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (statement_timestamp() at time zone 'Asia/Taipei')::date;
  first_day date;
  until_day date;
begin
  perform tcg_private.require_admin();
  if p_period is null or p_period not in ('all','today','yesterday','week')
    or p_mode is null or p_mode not in ('','casual','ranked','ante','pve','lan','hotseat')
    or p_reason is null or p_reason not in ('','defeat','disconnect','concede','completed','abandoned')
    or p_version is null or (p_version<>'' and p_version !~ '^[A-Za-z0-9._-]{1,40}$')
    then raise exception 'invalid match filters' using errcode='22023';
  end if;
  first_day := case p_period when 'all' then '-infinity'::date when 'week' then today-6
    when 'yesterday' then today-1 else today end;
  until_day := case p_period when 'yesterday' then today else today+1 end;

  return (
    with records as (
      select match_id, 'server' as source, mode, version, reason, duration_seconds, completed_at,
        player_account, enemy_account, null::uuid as install_id, turn_count
      from tcg_private.match_results where mode is not null
      union all
      select session_id, 'self_reported', mode, version, reason, duration_seconds, completed_at,
        account_id, null, install_id, null
      from tcg_private.play_sessions
    ), versions as (
      -- The selector must not narrow itself, even on a day with zero matches.
      select version from records where version is not null
      union select version from tcg_private.guest_match_days
      union select stats->>'version' from tcg_private.guest_play_stats
    ), selected as (
      select *, (completed_at at time zone 'Asia/Taipei')::date as day from records
      where (p_mode='' or mode=p_mode) and (p_version='' or version=p_version)
        and (p_reason='' or reason=p_reason)
        and completed_at < (until_day::timestamp at time zone 'Asia/Taipei')
    ), period_rows as (
      select * from selected where day >= first_day
    ), timed as (
      select * from period_rows where duration_seconds is not null
    ), guest_events as (
      -- Match against the full history before narrowing to a date or version.
      select install_id, version, mode, day, starts, 0 as ended, 0 as legacy
      from tcg_private.guest_match_days
      where p_reason='' and (p_mode='' or mode=p_mode) and (legacy_until is null or starts>0)
      union all
      select r.install_id, r.version, r.mode, (r.completed_at at time zone 'Asia/Taipei')::date,
        0, (b.legacy_until is null)::int, (b.legacy_until is not null)::int
      from records r left join tcg_private.guest_match_days b on b.install_id=r.install_id
        and b.mode=r.mode and r.completed_at<=b.legacy_until
      where p_reason='' and r.install_id is not null and (p_mode='' or r.mode=p_mode)
    ), guest_days as (
      select install_id, version, mode, day, sum(starts) as opened, sum(ended) as ended, sum(legacy) as legacy
      from guest_events group by install_id, version, mode, day
    ), unmatched as (
      -- Pair starts and endings on the same version first. The remaining
      -- endings have a reliable version even if the upload followed an upgrade.
      select *,
        least(ended, greatest(0, sum(ended) over timeline - sum(opened) over build)) as extra_ends,
        least(opened, greatest(0, sum(opened) over timeline - sum(ended) over build)) as extra_opens
      from guest_days
      window build as (partition by install_id, mode, version), timeline as (build order by day)
    ), balances as (
      -- An offline ending can explain an unpaired counter on the same or a
      -- later day, never an earlier one. Resolve ties with the ending first.
      select *, sum(extra_ends-extra_opens) over
        (partition by install_id, mode order by day, extra_ends desc, version) as balance
      from unmatched
    ), guest_starts as (
      -- Only a new running low creates additional unpaired starts. Work on
      -- daily totals, never expand a client-supplied counter into individual rows.
      select version, day, opened-extra_opens + legacy + extra_ends +
        greatest(0, least(0, min(balance) over (partition by install_id, mode
          order by day, extra_ends desc, version rows between unbounded preceding and 1 preceding)) - balance) as started
      from balances
    ), activity as (
      select version, started, 0 as completed from guest_starts
      where day >= first_day and day < until_day and (p_version='' or version=p_version)
      union all
      -- Signed-in and server matches only have end records. A reason filter also
      -- excludes any guest start without a known ending.
      select version, (install_id is null or p_reason<>'')::int,
        (reason in ('completed','defeat'))::int from period_rows
    ), totals as (
      select version, sum(started) as started, sum(completed) as completed
      from activity group by version
    ), groups as (
      select source, mode, version, reason, count(*) as samples, round(avg(duration_seconds),2) as avg_seconds,
        percentile_cont(0.5) within group(order by duration_seconds) as median_seconds,
        percentile_cont(0.9) within group(order by duration_seconds) as p90_seconds, sum(duration_seconds) as total_seconds
      from timed group by source, mode, version, reason
    ), recent as (
      select match_id, source, mode, version, reason, duration_seconds, completed_at from timed
      order by completed_at desc, match_id limit 100
    ), accounts as (
      select account_id, sum(duration_seconds) as total_seconds, count(*) as matches,
        coalesce(sum(duration_seconds) filter(where source='server'),0) as server_seconds,
        coalesce(sum(duration_seconds) filter(where source='self_reported'),0) as self_reported_seconds
      from timed cross join lateral (values (player_account),(enemy_account)) as players(account_id)
      where account_id is not null and not exists
        (select 1 from tcg_private.admin_members a where a.account_id=players.account_id)
      group by account_id order by total_seconds desc, account_id limit 100
    ), turns as (
      select mode, count(*) as samples, percentile_cont(0.5) within group(order by turn_count) as median,
        percentile_cont(0.9) within group(order by turn_count) as p90, max(turn_count) as max
      from period_rows where source='server' and turn_count is not null group by mode
    )
    select jsonb_build_object('schema_version',2,'generated_at',statement_timestamp(),
      'versions',coalesce((select jsonb_agg(version order by version desc) from versions),'[]'),
      'activity',coalesce((select jsonb_agg(t order by version desc nulls last) from totals t),'[]'),
      'groups',coalesce((select jsonb_agg(g order by source,mode,version desc,reason) from groups g),'[]'),
      'matches',coalesce((select jsonb_agg(r order by completed_at desc,match_id) from recent r),'[]'),
      'accounts',coalesce((select jsonb_agg(a order by total_seconds desc,account_id) from accounts a),'[]'),
      'turns',coalesce((select jsonb_agg(t order by mode) from turns t),'[]'))
  );
end $$;
revoke all on function public.tcg_admin_match_analytics_v2(text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.tcg_admin_match_analytics_v2(text,text,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
