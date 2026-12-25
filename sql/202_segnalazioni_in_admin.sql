-- ============================================================================
-- 202 (25/12/2026) — LE SEGNALAZIONI SI GESTISCONO IN ADMIN, E "CARDSYNC" SPARISCE DA DUE TITOLI
--
-- La scheda Segnalazioni dell'admin legge i Caterpie (segnalazioni_bug) e le conversazioni segnalate (segnalazioni_chat): la
-- lettura c'era già (sql/61 e chat), mancavano il segno "gestita" e con chi era la conversazione.
--   1. gestita_il nelle due tabelle: vuota = da gestire. La scrive solo l'admin, col secondo fattore.
--   2. conversazioni: l'admin legge le due persone di una conversazione SOLO se è stata segnalata, la stessa regola dei messaggi.
--   3. achievement_catalogo: "Maestro CardSync" e "Leggenda CardSync" diventano "Maestro Bindex" e "Leggenda Bindex". Gli id non
--      cambiano, chi li ha sbloccati li tiene.
--
-- Verificato sul DB il 25/12: colonne, policy e trigger delle quattro tabelle (nessun UPDATE per nessuno sulle segnalazioni,
-- conversazioni leggibili solo dalle due persone). Oggi le segnalazioni sono 0 e 0.
-- Va lanciata prima di pubblicare il sito che ha la scheda. Ritorno indietro: 202_segnalazioni_in_admin_ROLLBACK.sql.
-- ============================================================================

begin;

do $$
begin
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'segnalazioni_bug' and column_name = 'gestita_il') then
        raise exception '202: è già stato lanciato: non cambia niente';
    end if;
end $$;

alter table public.segnalazioni_bug  add column gestita_il timestamptz;
alter table public.segnalazioni_chat add column gestita_il timestamptz;
comment on column public.segnalazioni_bug.gestita_il  is 'Quando l''admin l''ha segnata gestita (sql/202). Vuota = da gestire.';
comment on column public.segnalazioni_chat.gestita_il is 'Quando l''admin l''ha segnata gestita (sql/202). Vuota = da gestire.';

create policy "admin segna gestite le segnalazioni" on public.segnalazioni_bug
    for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin segna gestite le segnalazioni" on public.segnalazioni_chat
    for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "admin legge le conversazioni segnalate" on public.conversazioni
    for select to authenticated
    using ((select public.is_admin()) and exists (select 1 from public.segnalazioni_chat s where s.conversazione_id = conversazioni.id));

update public.achievement_catalogo set titolo = replace(titolo, 'CardSync', 'Bindex')
 where id in ('t_maestro_cardsync', 't_leggenda_cardsync') and titolo like '%CardSync%';

commit;

-- Controllo (non cambia niente). Atteso: 2 · 3 · 2 · 0
select 1 as n, 'tabelle con gestita_il' as voce, count(*) as valore from information_schema.columns
 where table_schema = 'public' and column_name = 'gestita_il' and table_name in ('segnalazioni_bug', 'segnalazioni_chat')
union all select 2, 'policy nuove per l''admin', count(*) from pg_policies
 where schemaname = 'public' and policyname in ('admin segna gestite le segnalazioni', 'admin legge le conversazioni segnalate')
union all select 3, 'titoli con Bindex', count(*) from public.achievement_catalogo where titolo in ('Maestro Bindex', 'Leggenda Bindex')
union all select 4, 'titoli col vecchio nome', count(*) from public.achievement_catalogo where titolo ilike '%cardsync%'
order by n;
