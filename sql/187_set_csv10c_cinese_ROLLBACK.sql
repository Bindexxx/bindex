-- ROLLBACK della 187 — toglie Chasing Glory Together cinese (CSV10C@CHN) e le sue righe dal catalogo.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla = 'CSV10C@CHN';
delete from public.set_soglie_notificate where sigla = 'CSV10C@CHN';
delete from public.set_nascosti where sigla = 'CSV10C@CHN';
delete from public.set_carte_ignorate where sigla = 'CSV10C@CHN';
delete from public.set_espansioni where sigla = 'CSV10C@CHN';
commit;
