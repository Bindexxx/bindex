-- ROLLBACK di 220: toglie la tabella degli errori del sito (con quello che c'è dentro) e le sue due funzioni.
-- Il sito continua a funzionare: i suoi avvisi non vengono più salvati.

begin;
drop function if exists public.errori_sito_da_guardare();
drop function if exists public.segnala_errore(text, text, text, text, text);
drop table if exists public.errori_sito;
commit;
