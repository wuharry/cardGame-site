-- After 20261216_site_traffic.sql. Keep the same counters and RPC permissions.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
alter table tcg_private.site_traffic
  drop constraint site_traffic_source_check,
  add constraint site_traffic_source_check check (source in (
    'baha','discord','line','facebook','google','youtube','itch','jp_group','direct','other'
  ));
commit;
