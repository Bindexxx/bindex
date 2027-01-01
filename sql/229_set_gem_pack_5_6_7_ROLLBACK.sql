-- ROLLBACK della 229 — toglie i set cinesi Gem Pack Vol. 5, 6 e 7 (CBB5C, CBB6C, CBB7C) e le loro righe dal catalogo.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla in ('CBB5C@CHN', 'CBB6C@CHN', 'CBB7C@CHN');
delete from public.set_soglie_notificate where sigla in ('CBB5C@CHN', 'CBB6C@CHN', 'CBB7C@CHN');
delete from public.set_nascosti where sigla in ('CBB5C@CHN', 'CBB6C@CHN', 'CBB7C@CHN');
delete from public.set_carte_ignorate where sigla in ('CBB5C@CHN', 'CBB6C@CHN', 'CBB7C@CHN');
delete from public.set_espansioni where sigla in ('CBB5C@CHN', 'CBB6C@CHN', 'CBB7C@CHN');
commit;
