-- ROLLBACK della 185 — toglie i tre MEGA Starter Set giapponesi (MEZ@JP, MEEV@JP, MEM@JP) e le loro righe.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP');
delete from public.set_soglie_notificate where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP');
delete from public.set_nascosti where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP');
delete from public.set_carte_ignorate where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP');
delete from public.set_espansioni where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP');
commit;
