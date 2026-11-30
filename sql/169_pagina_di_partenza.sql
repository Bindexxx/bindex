-- 169: pagina di partenza del sito (30/11/2026).
-- In Impostazioni › Home si sceglie dove entra il sito dopo l'accesso: la home (come sempre) o una
-- pagina (Collezione, Inserimento, Controllo prezzi, Binders, Sealed, Scambi, Centro operativo).
-- Usa la colonna preferenze_utente.tab_predefinita, che c'era dal sql/12 col default
-- 'visualizzazione' ma che nessuna parte del sito ha mai letto né scritto (controllato il
-- 30/11/2026: 5 righe, tutte col default). Il default diventa 'home' e le righe che hanno ancora il
-- vecchio default tornano 'home', così niente cambia finché uno non sceglie.
-- Privacy: preferenze_utente si legge e si scrive solo dal proprietario; le funzioni SECURITY
-- DEFINER che leggono la tabella non prendono questa colonna.
-- Niente DROP/REVOKE/DELETE.

begin;

alter table public.preferenze_utente alter column tab_predefinita set default 'home';
update public.preferenze_utente set tab_predefinita = 'home' where tab_predefinita = 'visualizzazione';
alter table public.preferenze_utente add constraint preferenze_utente_tab_predefinita_check
  check (tab_predefinita is null or tab_predefinita in
    ('home', 'visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed', 'richieste', 'dafare'));

comment on column public.preferenze_utente.tab_predefinita is
  'Pagina in cui entra il sito dopo l''accesso (sql/169): home o l''id di una pagina della home a widget.';

commit;
