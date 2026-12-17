-- ROLLBACK della 184 — toglie Legendary Collection (LC) e le sue righe dal catalogo.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla = 'LC';
delete from public.set_soglie_notificate where sigla = 'LC';
delete from public.set_nascosti where sigla = 'LC';
delete from public.set_carte_ignorate where sigla = 'LC';
delete from public.set_espansioni where sigla = 'LC';
commit;
