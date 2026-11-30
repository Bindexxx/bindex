-- ROLLBACK di 168: toglie le disposizioni della home dal server (ogni browser tiene la sua copia
-- locale, come prima). Contiene DROP: va lanciato nell'SQL Editor.

begin;

alter table public.preferenze_utente drop constraint if exists preferenze_utente_layout_home_pc_check;
alter table public.preferenze_utente drop constraint if exists preferenze_utente_layout_home_telefono_check;
alter table public.preferenze_utente drop column if exists layout_home_pc;
alter table public.preferenze_utente drop column if exists layout_home_telefono;

commit;
