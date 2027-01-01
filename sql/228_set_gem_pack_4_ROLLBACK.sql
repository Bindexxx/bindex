-- ROLLBACK della 228 — toglie il set cinese Gem Pack Vol. 4 (CBB4C@CHN) e le sue righe dal catalogo.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla = 'CBB4C@CHN';
delete from public.set_soglie_notificate where sigla = 'CBB4C@CHN';
delete from public.set_nascosti where sigla = 'CBB4C@CHN';
delete from public.set_carte_ignorate where sigla = 'CBB4C@CHN';
delete from public.set_espansioni where sigla = 'CBB4C@CHN';
commit;
