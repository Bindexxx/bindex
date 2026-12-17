-- 180 — Toglie le espansioni vuote TK5E e TK5Z (BW Trainer Kit diviso per mazzo, 0 carte), doppioni della
-- TK5 completa messa con la 179 (deciso con Claudio il 17/12: si tiene la TK5).
-- Verificato sul DB il 17/12: 0 righe in set_carte, catalogo_aggiornamenti, catalogo_foto_fonti,
-- catalogo_foto_giri, set_carte_ignorate, set_nascosti; 6 righe in set_soglie_notificate (avvisi di
-- completamento del set): vengono salvate qui sotto e il ROLLBACK le rimette.
-- Rollback: 180_togli_tk5e_tk5z_vuoti_ROLLBACK.sql.

begin;

do $$
begin
    if exists (select 1 from public.set_carte where sigla in ('TK5E', 'TK5Z')) then
        raise exception 'TK5E o TK5Z hanno delle carte: non le tolgo';
    end if;
    if not exists (select 1 from public.set_carte where sigla = 'TK5') then
        raise exception 'Manca la TK5 (sql/179): non tolgo le altre';
    end if;
end $$;

create table if not exists public.pulizia_180_set as
select * from public.set_espansioni where sigla in ('TK5E', 'TK5Z');
create table if not exists public.pulizia_180_soglie as
select * from public.set_soglie_notificate where sigla in ('TK5E', 'TK5Z');
alter table public.pulizia_180_set enable row level security;      -- solo SQL Editor
alter table public.pulizia_180_soglie enable row level security;
revoke all on public.pulizia_180_set, public.pulizia_180_soglie from anon, authenticated;

delete from public.set_soglie_notificate where sigla in ('TK5E', 'TK5Z');
delete from public.set_espansioni where sigla in ('TK5E', 'TK5Z');

commit;

-- Controllo (non cambia niente): deve dire 0 espansioni TK5E/TK5Z e 60 carte in TK5
select (select count(*) from public.set_espansioni where sigla in ('TK5E', 'TK5Z')) as tk5e_tk5z,
       (select count(*) from public.set_carte where sigla = 'TK5') as carte_tk5;
