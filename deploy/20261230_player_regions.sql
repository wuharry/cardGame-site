-- Optional game telemetry. Apply after 20261214_internal_installs.sql.
-- No changes to tcg_report_guest_play or its strict legacy payload.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $$ begin
  if to_regprocedure('tcg_private.require_admin(boolean)') is null
     or to_regclass('tcg_private.internal_installs') is null then
    raise exception 'Apply the game admin and internal installation migrations first';
  end if;
end $$;

create table if not exists tcg_private.player_regions (
  install_id uuid primary key references tcg_private.guest_play_stats(install_id) on delete cascade,
  region text not null check (region ~ '^[A-Z]{2}$')
);
alter table tcg_private.player_regions enable row level security;
revoke all on tcg_private.player_regions from public, anon, authenticated, service_role;

-- A client with optional analytics enabled can report its system region after registration.
-- Keep only the last known region. Never store a history of changes.
create or replace function public.tcg_report_player_region(
  p_install uuid, p_token text, p_version text, p_region text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  -- ISO 3166-1 alpha-2. Do not accept language tags, coordinates or free text.
  codes constant text[] := string_to_array(
    'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' ||
    'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' ||
    'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT ' ||
    'JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' ||
    'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' ||
    'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' ||
    'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW', ' ');
begin
  if p_install is null or p_token is null or p_token !~ '^[0-9a-f]{64}$'
     or p_version is null or p_version !~ '^[A-Za-z0-9._-]{1,40}$'
     or p_region is null or octet_length(p_region) <> 2 or not (p_region = any(codes)) then
    raise exception 'invalid region report' using errcode = '22023';
  end if;

  perform 1 from tcg_private.guest_play_stats g
    where g.install_id = p_install
      and g.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and g.stats->>'version' = p_version
      and not exists (select 1 from tcg_private.internal_installs i where i.install_id = g.install_id)
    for update;
  if not found then return jsonb_build_object('accepted', false); end if;

  insert into tcg_private.player_regions as r(install_id, region) values (p_install, p_region)
    on conflict (install_id) do update set region = excluded.region
    where r.region <> excluded.region;
  return jsonb_build_object('accepted', true);
end $$;
revoke all on function public.tcg_report_player_region(uuid,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.tcg_report_player_region(uuid,text,text,text) to anon;

create or replace function public.tcg_admin_player_regions()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform tcg_private.require_admin();
  return (
    with counts as (
      select r.region, count(*) as installs
      from tcg_private.guest_play_stats g
      left join tcg_private.player_regions r using (install_id)
      where not exists (select 1 from tcg_private.internal_installs i where i.install_id = g.install_id)
      group by r.region
    )
    select jsonb_build_object('schema_version', 1, 'total_installs', coalesce(sum(installs), 0),
      'regions', coalesce(jsonb_agg(counts order by installs desc, region)
        filter (where region is not null), '[]'::jsonb))
    from counts
  );
end $$;
revoke all on function public.tcg_admin_player_regions() from public, anon, authenticated, service_role;
grant execute on function public.tcg_admin_player_regions() to authenticated;
notify pgrst, 'reload schema';
commit;
