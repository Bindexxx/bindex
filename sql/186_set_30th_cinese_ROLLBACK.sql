-- ROLLBACK della 186 — toglie 30° Anniversario cinese (30THC@CHN) e le sue Promo (30TH-P@CHN).
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla in ('30THC@CHN', '30TH-P@CHN');
delete from public.set_soglie_notificate where sigla in ('30THC@CHN', '30TH-P@CHN');
delete from public.set_nascosti where sigla in ('30THC@CHN', '30TH-P@CHN');
delete from public.set_carte_ignorate where sigla in ('30THC@CHN', '30TH-P@CHN');
delete from public.set_espansioni where sigla in ('30THC@CHN', '30TH-P@CHN');
commit;
