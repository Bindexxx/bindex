-- ROLLBACK di 169: la colonna torna com'era (default 'visualizzazione', nessun vincolo).
-- Le scelte fatte si perdono. Contiene DROP: va lanciato nell'SQL Editor.

begin;

alter table public.preferenze_utente drop constraint if exists preferenze_utente_tab_predefinita_check;
alter table public.preferenze_utente alter column tab_predefinita set default 'visualizzazione';
update public.preferenze_utente set tab_predefinita = 'visualizzazione';
comment on column public.preferenze_utente.tab_predefinita is null;

commit;
