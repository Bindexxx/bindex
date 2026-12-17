-- ROLLBACK della 180 — rimette le espansioni TK5E e TK5Z (vuote) e i loro 6 avvisi di completamento.
begin;
insert into public.set_espansioni select * from public.pulizia_180_set on conflict (sigla) do nothing;
insert into public.set_soglie_notificate select * from public.pulizia_180_soglie;
drop table if exists public.pulizia_180_set;
drop table if exists public.pulizia_180_soglie;
commit;
