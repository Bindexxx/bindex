-- ROLLBACK della 202 — toglie le tre policy e la colonna gestita_il (si perde quali segnalazioni erano gestite), e rimette i due
-- titoli di prima. La scheda Segnalazioni del sito va tolta prima, altrimenti "Gestita" dà errore.
begin;
drop policy if exists "admin segna gestite le segnalazioni" on public.segnalazioni_bug;
drop policy if exists "admin segna gestite le segnalazioni" on public.segnalazioni_chat;
drop policy if exists "admin legge le conversazioni segnalate" on public.conversazioni;
alter table public.segnalazioni_bug  drop column if exists gestita_il;
alter table public.segnalazioni_chat drop column if exists gestita_il;
update public.achievement_catalogo set titolo = replace(titolo, 'Bindex', 'CardSync')
 where id in ('t_maestro_cardsync', 't_leggenda_cardsync');
commit;

-- Controllo (non cambia niente): tutti 0
select (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'gestita_il'
          and table_name in ('segnalazioni_bug', 'segnalazioni_chat')) as colonne_rimaste,
       (select count(*) from pg_policies where schemaname = 'public'
          and policyname in ('admin segna gestite le segnalazioni', 'admin legge le conversazioni segnalate')) as policy_rimaste;
