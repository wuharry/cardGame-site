-- Apply after the game's growth, internal installs, practice progress and tutorial versions migrations.
-- Preserve the public signatures, guest identity checks, monotonic counters and per-install lock.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Only the first confirmed completion can bypass the ten-second window. An
-- immediate retry, a replay or another step is still subject to the limit.
create or replace function public.tcg_report_guest_onboarding(p_install uuid, p_token text, p_onboarding jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_hash text; v_known text; v_old tcg_private.guest_onboarding%rowtype; v_key text;
  v_started integer; v_completed integer; v_step integer; v_steps integer; v_further boolean;
begin
  if p_install is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_onboarding is null
    or jsonb_typeof(p_onboarding)<>'object' or octet_length(p_onboarding::text)>512
    or not (p_onboarding ?& array['version','tutorial_started','tutorial_completed','tutorial_step','tutorial_step_name','tutorial_steps'])
    or (p_onboarding-array['version','tutorial_started','tutorial_completed','tutorial_step','tutorial_step_name','tutorial_steps'])<>'{}'::jsonb
    or jsonb_typeof(p_onboarding->'version') is distinct from 'string'
    or (p_onboarding->>'version') !~ '^[A-Za-z0-9._-]{1,40}$'
    or jsonb_typeof(p_onboarding->'tutorial_step_name') is distinct from 'string'
    or (p_onboarding->>'tutorial_step_name') !~ '^[A-Z][A-Z0-9_]{0,31}$' then
    raise exception 'invalid guest onboarding' using errcode='22023';
  end if;
  foreach v_key in array array['tutorial_started','tutorial_completed'] loop
    if jsonb_typeof(p_onboarding->v_key)<>'number' or (p_onboarding->>v_key) !~ '^[0-9]{1,7}$' then
      raise exception 'invalid guest onboarding' using errcode='22023';
    end if;
  end loop;
  foreach v_key in array array['tutorial_step','tutorial_steps'] loop
    if jsonb_typeof(p_onboarding->v_key)<>'number' or (p_onboarding->>v_key) !~ '^[0-9]{1,3}$' then
      raise exception 'invalid guest onboarding' using errcode='22023';
    end if;
  end loop;
  v_started:=(p_onboarding->>'tutorial_started')::integer;
  v_completed:=(p_onboarding->>'tutorial_completed')::integer;
  v_step:=(p_onboarding->>'tutorial_step')::integer;
  v_steps:=(p_onboarding->>'tutorial_steps')::integer;
  if v_started<1 or v_completed>v_started or v_steps<1 or v_step>=v_steps then
    raise exception 'inconsistent guest onboarding' using errcode='22023';
  end if;
  v_hash:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(p_install::text,0));
  select token_hash into v_known from tcg_private.guest_play_stats where install_id=p_install;
  if not found then return jsonb_build_object('accepted',false,'unregistered',true); end if;
  if v_known<>v_hash then raise exception 'guest identity conflict' using errcode='42501'; end if;
  select * into v_old from tcg_private.guest_onboarding where install_id=p_install for update;
  if not found then
    insert into tcg_private.guest_onboarding(install_id,version,tutorial_started,tutorial_completed,
      tutorial_step,tutorial_step_name,tutorial_steps)
    values(p_install,p_onboarding->>'version',v_started,v_completed,v_step,p_onboarding->>'tutorial_step_name',v_steps);
    return jsonb_build_object('accepted',true);
  end if;
  if v_old.updated_at>statement_timestamp()-interval '10 seconds'
    and not (v_old.tutorial_completed=0 and v_completed>0) then
    return jsonb_build_object('accepted',false,'throttled',true);
  end if;
  v_further:=v_step>v_old.tutorial_step;
  update tcg_private.guest_onboarding set
    version=case when v_further then p_onboarding->>'version' else v_old.version end,
    tutorial_started=greatest(v_old.tutorial_started,v_started),
    tutorial_completed=greatest(v_old.tutorial_completed,v_completed),
    tutorial_step=case when v_further then v_step else v_old.tutorial_step end,
    tutorial_step_name=case when v_further then p_onboarding->>'tutorial_step_name' else v_old.tutorial_step_name end,
    tutorial_steps=case when v_further then v_steps else v_old.tutorial_steps end,
    updated_at=statement_timestamp()
    where install_id=p_install;
  return jsonb_build_object('accepted',true);
end;
$$;

create or replace function public.tcg_report_tutorial_version(p_install uuid, p_token text, p_onboarding jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_known text; v_key text; v_version text; v_started integer; v_completed integer; v_step integer; v_steps integer;
  v_updated timestamptz; v_previous_completed integer;
begin
  if p_install is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_onboarding is null
    or jsonb_typeof(p_onboarding) <> 'object' or octet_length(p_onboarding::text) > 512
    or not (p_onboarding ?& array['version','tutorial_started','tutorial_completed','tutorial_step','tutorial_step_name','tutorial_steps'])
    or (p_onboarding - array['version','tutorial_started','tutorial_completed','tutorial_step','tutorial_step_name','tutorial_steps']) <> '{}'::jsonb
    or jsonb_typeof(p_onboarding->'version') is distinct from 'string'
    or (p_onboarding->>'version') !~ '^[A-Za-z0-9._-]{1,40}$'
    or jsonb_typeof(p_onboarding->'tutorial_step_name') is distinct from 'string'
    or (p_onboarding->>'tutorial_step_name') !~ '^[A-Z][A-Z0-9_]{0,31}$' then
    raise exception 'invalid tutorial version' using errcode = '22023';
  end if;
  foreach v_key in array array['tutorial_started','tutorial_completed','tutorial_step','tutorial_steps'] loop
    if jsonb_typeof(p_onboarding->v_key) <> 'number' or (p_onboarding->>v_key) !~ '^[0-9]{1,7}$' then
      raise exception 'invalid tutorial version' using errcode = '22023';
    end if;
  end loop;
  v_version := p_onboarding->>'version';
  v_started := (p_onboarding->>'tutorial_started')::integer;
  v_completed := (p_onboarding->>'tutorial_completed')::integer;
  v_step := (p_onboarding->>'tutorial_step')::integer;
  v_steps := (p_onboarding->>'tutorial_steps')::integer;
  if v_started < 1 or v_completed > v_started or v_steps not between 1 and 999 or v_step >= v_steps then
    raise exception 'inconsistent tutorial version' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_install::text, 0));
  select token_hash into v_known from tcg_private.guest_play_stats where install_id = p_install;
  if not found then return jsonb_build_object('accepted', false, 'unregistered', true); end if;
  if v_known <> encode(sha256(convert_to(p_token, 'UTF8')), 'hex') then
    raise exception 'guest identity conflict' using errcode = '42501';
  end if;
  select updated_at, completed into v_updated, v_previous_completed from tcg_private.tutorial_versions
    where install_id = p_install and version = v_version;
  if not found then
    -- The version text comes from the client; bound how many rows one installation can create.
    if (select count(*) from tcg_private.tutorial_versions where install_id = p_install) >= 40 then
      return jsonb_build_object('accepted', false, 'limit', true);
    end if;
  elsif v_updated > statement_timestamp() - interval '10 seconds'
    and not (v_previous_completed = 0 and v_completed > 0) then
    return jsonb_build_object('accepted', false, 'throttled', true);
  end if;
  insert into tcg_private.tutorial_versions as t(install_id, version, started, completed, step, step_name, steps)
    values (p_install, v_version, v_started, v_completed, v_step, p_onboarding->>'tutorial_step_name', v_steps)
    on conflict (install_id, version) do update set
      started = greatest(t.started, excluded.started), completed = greatest(t.completed, excluded.completed),
      step = case when excluded.step > t.step then excluded.step else t.step end,
      step_name = case when excluded.step > t.step then excluded.step_name else t.step_name end,
      steps = case when excluded.step > t.step then excluded.steps else t.steps end,
      updated_at = statement_timestamp();
  return jsonb_build_object('accepted', true);
end;
$$;

-- A player can close the game before the next step retry. The independent
-- boot report has two explicit completion bits: TUTORIAL_DONE (32) and
-- EARLY_DONE (8192). Either proves a completion. A menu visit, a practice
-- win or reaching HERO alone proves nothing. Keep all original payloads.
create or replace view tcg_private.tutorial_by_build with (security_invoker = true) as
  select install_id, version, t.step, t.step_name, t.steps,
    coalesce(t.completed > 0, false) or coalesce(b.done, false) as done
  from tcg_private.tutorial_versions t
  full join (
    -- Include starts (TUTORIAL or EARLY_LESSON) even if no step arrived.
    select install_id, version, (reached & (32 | 8192)) <> 0 as done
    from tcg_private.boot_progress where (reached & (16 | 4096)) <> 0
  ) b using (install_id, version)
  where not exists (select 1 from tcg_private.internal_installs i
    where i.install_id = coalesce(t.install_id, b.install_id));

-- The lifetime snapshot's version labels its furthest step, not necessarily
-- the build in which a lesson was completed. Do not feed it back into the
-- per-build results. A milestone proves at least one completion, not how
-- often the player replayed it. Leave missing step details null.
create or replace view tcg_private.onboarding_summary with (security_invoker = true) as
  select install_id, o.version, o.tutorial_step, o.tutorial_step_name, o.tutorial_steps, o.updated_at,
    coalesce(o.tutorial_started, 1) as tutorial_started,
    greatest(o.tutorial_completed, coalesce(d.done, false)::integer) as tutorial_completed,
    coalesce(o.tutorial_completed, 0) = 0 and coalesce(d.done, false) as completion_recovered
  from tcg_private.guest_onboarding o
  full join (select install_id, bool_or(done) as done from tcg_private.tutorial_by_build group by install_id) d using (install_id);

revoke all on tcg_private.tutorial_by_build, tcg_private.onboarding_summary
  from public, anon, authenticated, service_role;

create or replace function public.tcg_admin_tutorial_versions()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform tcg_private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('version', version, 'step', step, 'name', step_name, 'steps', steps,
      'installs', installs, 'completed', completed) order by version desc, step), '[]'::jsonb) from (
    select t.version, t.step, t.step_name, t.steps, count(*) installs, count(*) filter (where t.done) completed
    from tcg_private.tutorial_by_build t
    group by t.version, t.step, t.step_name, t.steps) rows);
end;
$$;

create or replace function public.tcg_admin_guest_search(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_code text; v_rows jsonb;
begin
  perform tcg_private.require_admin();
  if p_code is null or p_code !~ '^[0-9A-Fa-f]{8}$' then raise exception 'invalid guest code' using errcode='22023'; end if;
  v_code:=lower(p_code);
  select coalesce(jsonb_agg(to_jsonb(rows) order by rows.last_seen desc,rows.install_id),'[]'::jsonb) into v_rows from (
    select g.install_id,g.first_seen,g.last_seen,g.last_seen>statement_timestamp()-interval '90 seconds' online,g.stats,
      case when o.install_id is null then null else jsonb_build_object('version',o.version,
        'tutorial_started',o.tutorial_started,'tutorial_completed',o.tutorial_completed,'tutorial_step',o.tutorial_step,
        'completion_recovered',o.completion_recovered,
        'tutorial_step_name',o.tutorial_step_name,'tutorial_steps',o.tutorial_steps,'updated_at',o.updated_at) end onboarding
    from tcg_private.guest_play_stats g left join tcg_private.onboarding_summary o on o.install_id=g.install_id
    where left(g.install_id::text,8)=v_code order by g.last_seen desc,g.install_id limit 25) rows;
  return jsonb_build_object('code',v_code,'players',v_rows);
end;
$$;

create or replace function public.tcg_admin_growth(p_days integer default 28)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_today date:=(statement_timestamp() at time zone 'Asia/Taipei')::date; v_from date;
  v_funnel jsonb; v_steps jsonb; v_retention jsonb; v_platforms jsonb; v_versions jsonb; v_turns jsonb; v_economy jsonb;
begin
  perform tcg_private.require_admin();
  if p_days is null or p_days not between 1 and 365 then raise exception 'invalid range' using errcode='22023'; end if;
  v_from:=v_today-p_days+1;
  with cohort as (
    select g.install_id,o.tutorial_started,o.tutorial_completed,
      (select coalesce(sum((x.value->>'started')::bigint),0) from jsonb_each(g.stats->'modes') x) started,
      (select coalesce(sum((x.value->>'wins')::bigint+(x.value->>'losses')::bigint+(x.value->>'draws')::bigint),0)
        from jsonb_each(g.stats->'modes') x) finished
    from tcg_private.guest_play_stats g left join tcg_private.onboarding_summary o on o.install_id=g.install_id
    where (g.first_seen at time zone 'Asia/Taipei')::date>=v_from)
  select jsonb_build_object('installs',count(*),'onboarding_reported',count(tutorial_started),
    'tutorial_started',count(*) filter(where tutorial_started>0),
    'tutorial_completed',count(*) filter(where tutorial_completed>0),
    'first_match_started',count(*) filter(where started>=1),
    'first_match_finished',count(*) filter(where finished>=1),
    'second_match_started',count(*) filter(where started>=2)) into v_funnel from cohort;
  select coalesce(jsonb_agg(jsonb_build_object('version',version,'step',tutorial_step,'name',tutorial_step_name,
      'steps',tutorial_steps,'installs',installs,'completed',completed) order by version desc,tutorial_step),'[]'::jsonb)
    into v_steps from (
      select o.version,o.tutorial_step,o.tutorial_step_name,o.tutorial_steps,count(*) installs,
        count(*) filter(where o.tutorial_completed>0) completed
      from tcg_private.onboarding_summary o join tcg_private.guest_play_stats g on g.install_id=o.install_id
      where (g.first_seen at time zone 'Asia/Taipei')::date>=v_from and o.tutorial_step is not null
      group by o.version,o.tutorial_step,o.tutorial_step_name,o.tutorial_steps) s;
  select coalesce(jsonb_agg(jsonb_build_object('day',day,'installs',installs,
      'd1',case when day+1<v_today then d1 end,'d7',case when day+7<v_today then d7 end,
      'within7',case when day+7<v_today then within7 end) order by day),'[]'::jsonb) into v_retention from (
      select c.day,count(*) installs,
        count(*) filter(where exists(select 1 from tcg_private.guest_activity_days a
          where a.install_id=c.install_id and a.day=c.day+1)) d1,
        count(*) filter(where exists(select 1 from tcg_private.guest_activity_days a
          where a.install_id=c.install_id and a.day=c.day+7)) d7,
        count(*) filter(where exists(select 1 from tcg_private.guest_activity_days a
          where a.install_id=c.install_id and a.day between c.day+1 and c.day+7)) within7
      from (select install_id,(first_seen at time zone 'Asia/Taipei')::date as day from tcg_private.guest_play_stats) c
      where c.day>=v_from group by c.day) r;
  select coalesce(jsonb_agg(jsonb_build_object('platform',platform,'installs',installs) order by installs desc,platform),'[]'::jsonb)
    into v_platforms from (
      select stats->>'platform' platform,count(*) installs from tcg_private.guest_play_stats
      where (last_seen at time zone 'Asia/Taipei')::date>=v_from group by 1) p;
  select coalesce(jsonb_agg(jsonb_build_object('version',version,'installs',installs) order by installs desc,version desc),'[]'::jsonb)
    into v_versions from (
      select stats->>'version' version,count(*) installs from tcg_private.guest_play_stats
      where (last_seen at time zone 'Asia/Taipei')::date>=v_from group by 1 order by 2 desc,1 desc limit 12) v;
  -- turn_count counts each side's turn separately and is null on rows recorded before progression.
  select coalesce(jsonb_agg(jsonb_build_object('mode',mode,'samples',samples,'median',median,'p90',p90,'max',maximum)
      order by mode),'[]'::jsonb) into v_turns from (
      select coalesce(mode,'unknown') mode,count(*) samples,
        percentile_cont(0.5) within group(order by turn_count) median,
        percentile_cont(0.9) within group(order by turn_count) p90,max(turn_count) maximum
      from tcg_private.match_results
      where turn_count is not null and (completed_at at time zone 'Asia/Taipei')::date>=v_from group by 1) t;
  select coalesce(jsonb_agg(jsonb_build_object('action',action,'receipts',receipts,'gold_in',gold_in,'gold_out',gold_out)
      order by gold_in+gold_out desc,action),'[]'::jsonb) into v_economy from (
      select r.action,count(*) receipts,coalesce(sum(greatest(r.gold_after-r.gold_before,0)),0) gold_in,
        coalesce(sum(greatest(r.gold_before-r.gold_after,0)),0) gold_out
      from tcg_private.progression_receipts r
      where r.terminal_error='' and (r.created_at at time zone 'Asia/Taipei')::date>=v_from
        and not exists(select 1 from tcg_private.admin_members a where a.account_id=r.account_id and a.enabled)
      group by r.action) e;
  return jsonb_build_object('schema_version',1,'generated_at',statement_timestamp(),'days',p_days,'today',v_today,
    'funnel',v_funnel,'tutorial_steps',v_steps,'retention',v_retention,'platforms',v_platforms,
    'versions',v_versions,'turns',v_turns,'economy',v_economy);
end;
$$;

revoke all on function public.tcg_admin_tutorial_versions(), public.tcg_admin_guest_search(text), public.tcg_admin_growth(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.tcg_admin_tutorial_versions(), public.tcg_admin_guest_search(text), public.tcg_admin_growth(integer)
  to authenticated;

revoke all on function public.tcg_report_guest_onboarding(uuid,text,jsonb), public.tcg_report_tutorial_version(uuid,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.tcg_report_guest_onboarding(uuid,text,jsonb), public.tcg_report_tutorial_version(uuid,text,jsonb)
  to anon, authenticated;

notify pgrst, 'reload schema';
commit;
