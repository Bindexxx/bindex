-- 168: disposizione della home a widget per profilo e tipo di dispositivo (30/11/2026).
-- Prima stava solo nel browser (localStorage): ogni PC e ogni telefono aveva la sua. Ora il profilo
-- ne ha due sul server, una per i PC e una per i telefoni: uguale su tutti i PC in cui entra quel
-- profilo, uguale su tutti i suoi telefoni. Chi entra sul PC di un altro trova la propria.
-- Telefono = schermo col lato corto sotto i 600 px (ui/paginainiziale.ui.js); il resto conta come PC.
-- La prima volta il primo PC (e il primo telefono) che entra manda la disposizione che ha; gli altri
-- la ricevono. Il localStorage resta come copia per partire subito.
-- Privacy: preferenze_utente si legge e si scrive solo dal proprietario (policy "utenti gestiscono le
-- proprie preferenze"); le funzioni SECURITY DEFINER che leggono la tabella prendono solo nickname e
-- nascondi_scambio_da_match (controllato il 30/11/2026): le nuove colonne non escono.
-- Solo aggiunte: niente DROP/REVOKE/DELETE.

begin;

alter table public.preferenze_utente add column if not exists layout_home_pc jsonb;
alter table public.preferenze_utente add column if not exists layout_home_telefono jsonb;

-- un elenco di widget, non altro, e non enorme (oggi ~3 KB con tutti i 29 widget)
alter table public.preferenze_utente add constraint preferenze_utente_layout_home_pc_check
  check (layout_home_pc is null or (jsonb_typeof(layout_home_pc) = 'array' and pg_column_size(layout_home_pc) < 100000));
alter table public.preferenze_utente add constraint preferenze_utente_layout_home_telefono_check
  check (layout_home_telefono is null or (jsonb_typeof(layout_home_telefono) = 'array' and pg_column_size(layout_home_telefono) < 100000));

comment on column public.preferenze_utente.layout_home_pc is
  'Disposizione della home a widget sui PC (sql/168): elenco come in localStorage cardsyncWidgetLayout_<utente>.';
comment on column public.preferenze_utente.layout_home_telefono is
  'Disposizione della home a widget sui telefoni, lato corto dello schermo < 600 px (sql/168).';

commit;
