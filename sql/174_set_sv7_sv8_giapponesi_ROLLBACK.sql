-- ROLLBACK della 174 — toglie SV7@JP e SV8@JP e le loro righe dal catalogo.
-- Le carte del gruppo non vengono toccate (vivono in "carte").

begin;
delete from public.set_carte where sigla in ('SV7@JP', 'SV8@JP');
delete from public.set_soglie_notificate where sigla in ('SV7@JP', 'SV8@JP');
delete from public.set_nascosti where sigla in ('SV7@JP', 'SV8@JP');
delete from public.set_carte_ignorate where sigla in ('SV7@JP', 'SV8@JP');
delete from public.set_espansioni where sigla in ('SV7@JP', 'SV8@JP');
commit;
