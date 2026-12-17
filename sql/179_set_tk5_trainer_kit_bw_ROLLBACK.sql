-- ROLLBACK della 179 — toglie il BW Trainer Kit (TK5) e le sue righe dal catalogo.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla = 'TK5';
delete from public.set_soglie_notificate where sigla = 'TK5';
delete from public.set_nascosti where sigla = 'TK5';
delete from public.set_carte_ignorate where sigla = 'TK5';
delete from public.set_espansioni where sigla = 'TK5';
commit;
