-- After 20261230_jp_group.sql. Preserve all existing traffic counters and RPC permissions.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
alter table tcg_private.site_traffic
  drop constraint site_traffic_source_check,
  add constraint site_traffic_source_check check (source in (
    'baha','discord','line','facebook','google','youtube','itch','jp_group',
    'game_dev','indie_games','direct','other'
  ));
commit;
