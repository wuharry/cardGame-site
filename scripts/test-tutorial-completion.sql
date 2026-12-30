-- Run after deploy/20261230_tutorial_completion.sql in an isolated, empty QA database only.
begin;
do $$
declare
  g uuid := '10000001-0000-4000-8000-000000000001';
  fast_exit uuid := '10000002-0000-4000-8000-000000000002';
  unfinished uuid := '10000003-0000-4000-8000-000000000003';
  boot_only uuid := '10000004-0000-4000-8000-000000000004';
  started_only uuid := '10000006-0000-4000-8000-000000000006';
  admin uuid := '10000005-0000-4000-8000-000000000005';
  token text := repeat('e', 64);
  hero jsonb := '{"version":"R46","tutorial_started":1,"tutorial_completed":0,"tutorial_step":16,"tutorial_step_name":"HERO","tutorial_steps":19}';
  done jsonb := hero || '{"tutorial_step":17,"tutorial_step_name":"COMPLETE","tutorial_completed":1}';
  rpc text;
  r jsonb;
  versions jsonb;
begin
  if current_database() !~ '^qa_progression_[a-f0-9]{12}$' and version() not like '%Emscripten%' then
    raise exception 'isolated QA database required';
  end if;
  if has_table_privilege('anon','tcg_private.tutorial_by_build','select')
    or has_table_privilege('authenticated','tcg_private.onboarding_summary','select')
    or has_function_privilege('anon','public.tcg_admin_tutorial_versions()','execute') then
    raise exception 'private tutorial data is exposed';
  end if;
  insert into tcg_private.guest_play_stats(install_id,token_hash,sequence,stats)
    values(g,encode(sha256(convert_to(token,'UTF8')),'hex'),1,'{"version":"R46","modes":{}}');

  foreach rpc in array array['tcg_report_guest_onboarding','tcg_report_tutorial_version'] loop
    execute format('select public.%I($1,$2,$3)',rpc) into r using g,token,hero;
    if r->>'accepted' is distinct from 'true' then raise exception '% rejected HERO',rpc; end if;
    begin
      execute format('select public.%I($1,$2,$3)',rpc) using g,repeat('f',64),done;
      raise exception '% accepted foreign completion',rpc;
    exception when insufficient_privilege then null; end;
    begin
      execute format('select public.%I($1,$2,$3)',rpc) using g,token,done || '{"tutorial_completed":2}';
      raise exception '% accepted inconsistent completion',rpc;
    exception when invalid_parameter_value then null; end;
    execute format('select public.%I($1,$2,$3)',rpc) into r using g,token,hero;
    if r->>'throttled' is distinct from 'true' then raise exception '% unthrottled ordinary update',rpc; end if;
    execute format('select public.%I($1,$2,$3)',rpc) into r using g,token,done;
    if r->>'accepted' is distinct from 'true' then raise exception '% lost immediate completion',rpc; end if;
    execute format('select public.%I($1,$2,$3)',rpc) into r using g,token,done;
    if r->>'throttled' is distinct from 'true' then raise exception '% unthrottled duplicate',rpc; end if;
  end loop;
  -- The Windows R46 report stopped at HERO. Both boot bits describe the same lesson.
  insert into tcg_private.guest_play_stats(install_id,token_hash,sequence,stats)
    select id,encode(sha256(convert_to(token,'UTF8')),'hex'),1,'{"version":"R46","modes":{}}'
    from unnest(array[fast_exit,unfinished,boot_only,started_only]) ids(id);
  perform public.tcg_report_guest_onboarding(fast_exit,token,hero);
  perform public.tcg_report_tutorial_version(fast_exit,token,hero);
  perform public.tcg_report_boot_progress(fast_exit,token,'R46',29245);
  perform public.tcg_report_boot_progress(fast_exit,token,'R46',29245);
  -- No completion in this build, even if the same installation completed another one.
  perform public.tcg_report_tutorial_version(fast_exit,token,hero || '{"version":"R47"}');
  perform public.tcg_report_guest_onboarding(unfinished,token,hero);
  perform public.tcg_report_tutorial_version(unfinished,token,hero);
  perform public.tcg_report_boot_progress(unfinished,token,'R46',20481);
  -- Offline lesson completed before entering the menu, with no step payload at all.
  perform public.tcg_report_boot_progress(boot_only,token,'R46',28673);

  perform public.tcg_report_boot_progress(started_only,token,'R46',20481);

  insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous)
    values(admin,'tutorial@example.invalid',now(),now(),false);
  insert into tcg_private.admin_members(account_id,access_level) values(admin,'operator');
  insert into auth.sessions(id,user_id) values(admin,admin);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin,'role','authenticated',
    'aal','aal2','session_id',admin)::text,true);
  versions := public.tcg_admin_tutorial_versions();
  if not versions @> '[{"version":"R46","name":"HERO","installs":2,"completed":1},
                       {"version":"R46","name":"COMPLETE","installs":1,"completed":1},
                       {"version":"R47","name":"HERO","installs":1,"completed":0},
                       {"version":"R46","step":null,"installs":2,"completed":1}]' then
    raise exception 'wrong per-build totals: %',versions;
  end if;
  r := public.tcg_admin_growth(28);
  if not (r->'funnel') @> '{"installs":5,"onboarding_reported":5,"tutorial_started":5,"tutorial_completed":3}'
    or not (r->'tutorial_steps') @> '[{"version":"R46","name":"HERO","installs":2,"completed":1}]'
    then raise exception 'wrong growth totals: %',r; end if;
  r := public.tcg_admin_guest_search('10000002') #> '{players,0,onboarding}';
  if (r @> '{"tutorial_completed":1,"tutorial_step_name":"HERO"}') is not true then
    raise exception 'lost completion or changed last reported step: %',r; end if;
  r := public.tcg_admin_guest_search('10000004') #> '{players,0,onboarding}';
  if (r @> '{"tutorial_completed":1,"tutorial_step":null}') is not true then
    raise exception 'missing completion or fabricated step: %',r; end if;
  -- A late detailed report replaces the fallback without increasing the device count.
  perform public.tcg_report_guest_onboarding(fast_exit,token,done);
  perform public.tcg_report_tutorial_version(fast_exit,token,done);
  r := public.tcg_admin_guest_search('10000002') #> '{players,0,onboarding}';
  if (r @> '{"tutorial_completed":1,"tutorial_step_name":"COMPLETE","completion_recovered":false}') is not true
    or (public.tcg_admin_growth(28) #>> '{funnel,tutorial_completed}') is distinct from '3' then
    raise exception 'late completion did not reconcile: %',r; end if;
  perform public.tcg_report_boot_progress(unfinished,token,'R46',61);
  if (public.tcg_admin_growth(28) #>> '{funnel,tutorial_completed}') is distinct from '4' then
    raise exception 'ordinary tutorial without offline completion was not counted'; end if;
end $$;
rollback;
