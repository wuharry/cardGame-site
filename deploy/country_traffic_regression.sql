-- Disposable local fixture only. Use a fresh database with synthetic Supabase auth.
begin;
set local plpgsql.check_asserts=on;
do $$
declare
  d date:=(statement_timestamp() at time zone 'Asia/Taipei')::date;
  who uuid:=gen_random_uuid();
  device uuid:=gen_random_uuid();
  client text:=encode(sha256(convert_to('deckmarch-country-v1:'||device::text,'UTF8')),'hex');
  fixture text:=repeat('a',48);
  view_data jsonb;
  counts jsonb;
begin
  assert not exists(select from tcg_private.country_ingest);
  assert not has_table_privilege('anon','tcg_private.country_activity','select');
  assert not has_table_privilege('authenticated','tcg_private.country_ingest','select');
  assert not has_function_privilege('anon','public.tcg_admin_site_traffic()','execute');
  assert not has_function_privilege('authenticated','tcg_private.country_summary(date,date)','execute');
  insert into tcg_private.country_ingest(key_hash) values(sha256(convert_to(fixture,'UTF8')));
  begin
    perform public.tcg_report_country_event(null,'launch',client,'US');
    raise exception 'direct country submissions must fail';
  exception when insufficient_privilege then null; end;
  perform set_config('request.headers',jsonb_build_object('x-deckmarch-traffic',fixture)::text,true);
  begin
    perform public.tcg_report_country_event(null,'match',client,'127.0.0.1');
    raise exception 'invalid region accepted';
  exception when invalid_parameter_value then null; end;
  insert into tcg_private.country_activity values(d-7,false,sha256('old'::bytea),'DE',0);
  perform public.tcg_report_site_event('direct','visit');
  perform public.tcg_report_country_event('direct','visit',repeat('d',64),'TW');
  perform public.tcg_report_country_event('direct','view',repeat('d',64),'US');
  perform public.tcg_report_country_event('direct','windows',null,'TW');
  perform public.tcg_report_country_event('direct','android',null,'TW');
  perform public.tcg_report_country_event('direct','mirror',null,'TW');
  perform public.tcg_report_country_event('direct','macos',null,'JP');
  perform public.tcg_report_country_event(null,'launch',client,'ZZ');
  perform public.tcg_report_country_event(null,'ready',client,'TW');
  perform public.tcg_report_country_event(null,'match',client,'TW');
  perform public.tcg_report_country_event(null,'match',client,'US');
  assert not exists(select from tcg_private.country_activity where day<d-6);
  assert (select hits from tcg_private.site_traffic where source='direct' and day=d and event='visit')=2;
  assert (tcg_private.country_summary(d,d)->0)='{"country":"TW","visitors":1,"clicks":2,"launches":1,"ready":1,"tutorials":0,"matches":1}'::jsonb;
  assert (tcg_private.country_summary(d,d)->1->>'clicks')='1';
  perform public.tcg_report_country_event(null,'tutorial',client,'TW');
  perform public.tcg_report_country_event(null,'match',repeat('b',64),'ZZ');
  insert into tcg_private.country_activity select d-1,game,subject,country,stages from tcg_private.country_activity where country='TW';
  update tcg_private.country_ingest set first_day=d-1;
  update tcg_private.site_traffic set minute_hits=600 where day=d and source='direct' and event='android';
  perform public.tcg_report_country_event('direct','android',null,'TW');
  insert into auth.users(id,email,email_confirmed_at,is_anonymous,created_at) values(who,'countries@example.invalid',now(),false,now());
  insert into auth.sessions(id,user_id) values(who,who);
  insert into tcg_private.admin_members(account_id,access_level) values(who,'operator');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',who,'role','authenticated','aal','aal1','session_id',who)::text,true);
  begin
    perform public.tcg_admin_site_traffic();
    raise exception 'password-only admin accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then assert sqlerrm='administrator mfa required'; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',who,'role','authenticated','aal','aal2','session_id',who)::text,true);
  view_data:=public.tcg_admin_site_traffic();
  assert view_data->>'schema_version'='1' and jsonb_array_length(view_data->'events')=6;
  counts:=view_data->'countries';
  assert counts->'week'->0='{"country":"TW","visitors":1,"clicks":2,"launches":1,"ready":1,"tutorials":1,"matches":1}'::jsonb;
  assert counts->'yesterday'->0->>'clicks'='0';
  assert counts->'today' @> '[{"country":"ZZ","matches":1}]';
  assert view_data::text not like '%subject%' and position(client in view_data::text)=0;
  insert into tcg_private.internal_installs(install_id,marked_by) values(device,who);
  perform public.tcg_report_country_event(null,'match',client,'TW');
  assert (public.tcg_admin_site_traffic()#>>'{countries,week,0,matches}')='0';
end $$;
rollback;
