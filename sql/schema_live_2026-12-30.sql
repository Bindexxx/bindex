-- ============================================================================
-- BINDEX: FOTOGRAFIA DELLO SCHEMA DEL DATABASE LIVE (2026-12-30)
-- Scritta da tools/schema_da_export.py col risultato di sql/esporta_schema_live.sql.
-- È il riferimento per sapere com'è fatto il DB: i file numerati di questa cartella sono lo STORICO.
-- Contenuto: 86 tabella, 173 funzione, 2 vista, 275 vincolo, 52 indice, 86 rls, 115 policy, 26 trigger, 11 bucket, 27 policy storage, 173 permessi funzione
-- Dopo la fotografia: sql/204 ha tolto la tabella cancellati_193, sql/205 toglie le note da quello che vedono gli altri,
-- sql/206 controlla per intero il percorso delle foto reali, sql/207 copia ban e disattivazione in auth.users,
-- sql/208 blocca la riga mentre si gestisce una richiesta di scambio, sql/209 toglie dal Cestino quello che passa con
-- uno scambio, sql/210 riscrive admin_hard_delete_user e lascia eliminare all'admin i file degli utenti, sql/211 fa
-- controllare missioni e traguardi al database (missioni_valuta), sql/212 lascia scrivere nella coda solo da coda_carte,
-- sql/213 fa passare dall'approvazione i nomi di binder e scaffali che vedono gli altri e controlla i nickname,
-- sql/214 lascia un solo binder per tipo a persona (e un solo scaffale «Scambio»), sql/215 mette i limiti
-- su quantità, prezzi, testi, richieste e file caricati, sql/216 allunga il codice delle richieste degli ospiti,
-- sql/217 accetta solo numeri nell'esito di un controllo prezzi, sql/224 divide nel database le copie offerte in Scambio
-- (dividi_copie, scambio_offri_carta), sql/225 tiene separate reverse, prima edizione e normali che arrivano dalla coda,
-- sql/218 toglie le missioni impossibili e segna visite ai binder pubblici, binder pubblicati e location assegnate,
-- sql/219 toglie 6 funzioni che nessuno chiama (completa_lavoro, leggi_sealed_condiviso…), sql/220 aggiunge gli errori
-- che il sito manda da solo (errori_sito), sql/222 dice se il PC di Bill è acceso, sql/223 fa andare a turno la coda e i
-- controlli prezzi (turni_lavoro, prossimo_lavoro), sql/226 non dà carte della coda ai PC con l'estensione vecchia
-- (versione_estensione) e somma le copie solo se la pagina di Cardmarket è la stessa.
-- NON contiene dati e NON va eseguita sul DB (è documentazione, tutto esiste già). Per ricreare lo schema
-- in un progetto vuoto va rivista a mano: mancano ruoli, estensioni, sequenze e il trigger su auth.users
-- (sql/14_schema_trigger.sql), le colonne calcolate sono scritte come default e i vincoli non sono in ordine.
-- Per ripartire da zero serve la copia di tools/copia-database.
-- ============================================================================


-- ============================================================================
-- TABELLE
-- ============================================================================

create table public.achievement_catalogo (
  id text not null,
  titolo text not null,
  rarita text not null,
  nome_file text,
  attiva boolean not null default true
);

create table public.achievement_sbloccati (
  owner_id uuid not null,
  achievement_id text not null,
  sbloccato_il timestamp with time zone not null default now()
);

create table public.activity_log (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  source text not null,
  action text not null,
  details jsonb,
  created_at timestamp with time zone default now()
);

create table public.admin_audit_log (
  id uuid not null default gen_random_uuid(),
  admin_id uuid,
  action text not null,
  target_user_id uuid,
  details jsonb,
  created_at timestamp with time zone default now()
);

create table public.binder_carte (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  carta_id uuid not null,
  ordine integer,
  aggiunta_il timestamp with time zone default now(),
  binder_id uuid not null,
  quantita_offerta integer not null default 0
);

create table public.binders (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  tipo text not null,
  location_valore text,
  nome text,
  condivisibile boolean not null default false,
  stato_pubblicazione text not null default 'privato'::text,
  created_at timestamp with time zone not null default now(),
  nome_proposto text,
  nome_stato text not null default 'approved'::text,
  nome_admin_note text,
  layout text not null default '3x3'::text,
  nome_in_attesa text default 
CASE
    WHEN ((nome_stato = 'pending'::text) AND (nome_proposto IS NOT NULL) AND (btrim(nome_proposto) <> ''::text) AND (nome_proposto IS DISTINCT FROM nome)) THEN nome_proposto
    ELSE NULL::text
END,
  colore text,
  escludi_valore_collezione boolean not null default false
);

create table public.blocchi_chat (
  blocca_id uuid not null,
  bloccato_id uuid not null,
  creato_il timestamp with time zone not null default now()
);

create table public.blocchi_ospiti (
  proprietario_id uuid not null,
  dispositivo text not null,
  creato_il timestamp with time zone not null default now()
);

create table public.bustina_carte_possedute (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  carta_id text not null,
  quantita integer not null default 1,
  ottenuto_il timestamp with time zone not null default now()
);

create table public.bustina_catalogo (
  carta_id text not null,
  rarita text not null,
  nome_file text not null,
  nome text not null,
  attiva boolean not null default true
);

create table public.bustina_polvere_doppione (
  rarita text not null,
  polvere integer not null
);

create table public.bustina_probabilita (
  slot smallint not null,
  rarita text not null,
  peso integer not null
);

create table public.cancellati_193 (
  id bigint not null default nextval('cancellati_193_id_seq'::regclass),
  tabella text not null,
  riga jsonb not null,
  salvato_il timestamp with time zone not null default now()
);

create table public.carte (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  tipo text default 'carta'::text,
  nome text,
  codice text,
  location text,
  qty integer default 1,
  lingua text default 'IT'::text,
  condizione text default 'NM'::text,
  reverse_holo boolean default false,
  first_ed boolean default false,
  url text,
  prezzo numeric,
  prezzo_obiettivo numeric,
  note text,
  stato text not null default 'collezione'::text,
  claimed_by uuid,
  claimed_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  ultimo_controllo timestamp with time zone,
  prezzo_precedente numeric,
  immagine text,
  dispositivo text,
  sigillata_originale boolean not null default false,
  variante text,
  esito_controllo text,
  esito_controllo_il timestamp with time zone,
  prezzo_minimo_cm numeric,
  prezzo_da_sigillata boolean,
  location_secondaria text
);

create table public.catalogo_aggiornamenti (
  sigla text not null,
  cursore integer not null default 0,
  controllato_il timestamp with time zone,
  fino_al date,
  esito text,
  aggiornato_il timestamp with time zone not null default now()
);

create table public.catalogo_copia_giri (
  id bigint not null default nextval('catalogo_copia_giri_id_seq'::regclass),
  richiesta bigint,
  creato_il timestamp with time zone not null default now(),
  caricato_il timestamp with time zone,
  generato_dal_catalogo text,
  esito jsonb,
  applicato_il timestamp with time zone,
  esito_copia jsonb
);

create table public.catalogo_copia_prova_carte (
  sigla text not null,
  numero integer not null,
  variante text not null,
  nome text,
  rarita text,
  codice text,
  cardmarket_id bigint,
  cardmarket_url text,
  immagine text,
  tag text[],
  aggiornato_il timestamp with time zone,
  eliminata boolean not null default false
);

create table public.catalogo_copia_prova_set (
  sigla text not null,
  tcgdex_id text,
  nome text,
  carte_base integer,
  carte_totali integer,
  data_uscita date,
  lingua text,
  aggiornato_il timestamp with time zone
);

create table public.catalogo_copia_registro (
  id bigint not null default nextval('catalogo_copia_registro_id_seq'::regclass),
  giro bigint not null,
  sigla text not null,
  numero integer not null,
  variante text not null,
  azione text not null,
  prima jsonb,
  creato_il timestamp with time zone not null default now()
);

create table public.catalogo_foto_fonti (
  sigla text not null,
  lingua_tcgdex text not null,
  set_tcgdex text not null
);

create table public.catalogo_foto_giri (
  id bigint not null default nextval('catalogo_foto_giri_id_seq'::regclass),
  sigla text not null,
  richiesta bigint not null,
  inviata_il timestamp with time zone not null default now(),
  letta_il timestamp with time zone,
  esito text,
  con_foto integer,
  foto_nuove integer
);

create table public.catalogo_giri (
  id bigint not null default nextval('catalogo_giri_id_seq'::regclass),
  il timestamp with time zone not null default now(),
  tipo text not null,
  esito jsonb
);

create table public.catalogo_rarita_traduzioni (
  epoca text not null,
  codice text not null,
  rarita text
);

create table public.catalogo_ricompense (
  voce_id text not null,
  categoria text not null,
  tipo_ricompensa text not null,
  quantita integer,
  riferimento text
);

create table public.catalogo_tcgdex (
  tcgdex_id text not null,
  stato text not null,
  nome_en text,
  nome_it text,
  sigla_proposta text,
  serie text,
  data_uscita date,
  carte_base integer,
  carte_totali integer,
  visto_il timestamp with time zone not null default now(),
  deciso_da uuid,
  deciso_il timestamp with time zone,
  nota text
);

create table public.cestino (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  tabella text not null,
  oggetto_id uuid not null,
  riga jsonb not null,
  collegamenti jsonb not null default '[]'::jsonb,
  eliminato_il timestamp with time zone not null default now()
);

create table public.chat_restrizioni_utente (
  owner_id uuid not null,
  minorenne boolean not null default false,
  impostato_da uuid,
  impostato_il timestamp with time zone not null default now()
);

create table public.coda_lavoro (
  id bigint not null,
  tipo text not null,
  stato text not null default 'pending'::text,
  creato_da uuid not null,
  creato_il timestamp with time zone not null default now(),
  claimed_by uuid,
  claimed_at timestamp with time zone,
  dispositivo text,
  payload jsonb not null default '{}'::jsonb,
  esito jsonb,
  errore_msg text,
  completato_il timestamp with time zone,
  tentativi_falliti integer not null default 0
);

create table public.configurazione_app (
  chiave text not null,
  valore text not null,
  aggiornato_il timestamp with time zone not null default now()
);

create table public.contenitori (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  nome text not null,
  creato_il timestamp with time zone not null default now()
);

create table public.conversazioni (
  id uuid not null default gen_random_uuid(),
  owner_a uuid not null,
  owner_b uuid not null,
  creato_il timestamp with time zone not null default now()
);

create table public.correzioni_manuali_carte (
  id uuid not null default gen_random_uuid(),
  coda_carte_id_originale bigint,
  owner_id uuid not null,
  nome text,
  lingua text,
  condizione text,
  qty integer,
  reverse boolean default false,
  first_ed boolean default false,
  nota text,
  location text,
  tipo text,
  destinazione text default 'collezione'::text,
  prezzo_obiettivo numeric,
  url_diretto text,
  opzioni_disambiguazione jsonb,
  errore_msg text,
  tentativi_falliti integer default 0,
  creato_il timestamp with time zone not null default now(),
  integrita_packaging text,
  sigillata_originale boolean default false,
  location_secondaria text
);

create table public.dispositivi_estensione (
  owner_id uuid not null,
  dispositivo text not null,
  versione text not null,
  visto_il timestamp with time zone not null default now()
);

create table public.foto_carte (
  id uuid not null default gen_random_uuid(),
  carta_id uuid not null,
  tabella text not null default 'carte'::text,
  owner_id uuid not null,
  storage_path text not null,
  nota text,
  creato_il timestamp with time zone default now(),
  tipo text not null default 'difetto'::text,
  etichetta text
);

create table public.foto_carte_da_pulire (
  storage_path text not null,
  owner_id uuid not null,
  creato_il timestamp with time zone not null default now()
);

create table public.inventario_ricompense (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  tipo text not null,
  riferimento_id text not null,
  quantita integer not null default 1,
  ottenuto_il timestamp with time zone not null default now()
);

create table public.location (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  nome text not null,
  tipo text not null default 'carta'::text,
  scambio_automatico boolean not null default false
);

create table public.messaggi (
  id uuid not null default gen_random_uuid(),
  conversazione_id uuid not null,
  mittente_id uuid not null,
  testo text not null,
  creato_il timestamp with time zone not null default now(),
  letto_il timestamp with time zone,
  richiesta_id uuid,
  richiesta_etichetta text
);

create table public.missioni_completate (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  missione_id text not null,
  finestra text not null,
  periodo text not null,
  origine text not null default 'normale'::text,
  completato_il timestamp with time zone not null default now()
);

create table public.movimenti_collezione (
  id bigint not null default nextval('movimenti_collezione_id_seq'::regclass),
  owner_id uuid not null,
  avvenuto_il timestamp with time zone not null default now(),
  tipo_evento text not null,
  oggetto_tipo text not null,
  oggetto_id uuid,
  nome_snapshot text not null,
  quantita_delta integer,
  prezzo_unitario numeric(10,2),
  valore_delta numeric(10,2),
  fonte text not null default 'sito'::text,
  note text
);

create table public.ordini (
  id uuid not null default gen_random_uuid(),
  tipo text not null,
  parametri jsonb default '{}'::jsonb,
  stato text not null default 'pending'::text,
  creato_da uuid,
  creato_il timestamp with time zone default now(),
  preso_in_carico_da uuid,
  preso_in_carico_il timestamp with time zone,
  completato_il timestamp with time zone,
  risultato jsonb,
  errore_msg text,
  attivo_il timestamp with time zone,
  iniziato_il timestamp with time zone
);

create table public.ordini_parametri_privati (
  ordine_id uuid not null,
  owner_id uuid not null,
  locations text[] not null default '{}'::text[],
  creato_il timestamp with time zone not null default now()
);

create table public.pending_requests (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  type text not null,
  payload jsonb,
  status text not null default 'pending'::text,
  admin_note text,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  reviewed_at timestamp with time zone,
  reviewed_by uuid
);

create table public.preferenze_utente (
  owner_id uuid not null,
  email_notifiche text,
  notifica_changelog boolean default false,
  notifica_prezzi boolean default false,
  soglia_prezzi numeric default 5,
  notifica_wishlist boolean default false,
  tab_predefinita text default 'home'::text,
  aggiornato_il timestamp with time zone default now(),
  nascondi_scambio_da_match boolean default false,
  nascondi_wishlist_da_match boolean default false,
  binder_modalita_visualizzazione text default 'immagini'::text,
  match_nascosti text,
  dafare_risolti text,
  achievement_vetrina text,
  nickname text,
  layout_home_pc jsonb,
  layout_home_telefono jsonb
);

create table public.prodotti_sealed (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  nome text,
  codice text,
  set_espansione text,
  qty integer default 1,
  lingua text default 'IT'::text,
  integrita_packaging text default 'sigillato_integro'::text,
  prezzo numeric,
  prezzo_cardmarket numeric,
  prezzo_acquisto numeric,
  prezzo_precedente numeric,
  data_acquisizione date,
  stato text not null default 'collezione'::text,
  note text,
  immagine text,
  claimed_by uuid,
  claimed_at timestamp with time zone,
  ultimo_controllo timestamp with time zone,
  dispositivo text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  url text,
  prezzo_minimo_cm numeric,
  prezzo_da_integrita boolean
);

create table public.profiles (
  id uuid not null,
  username text,
  role text not null default 'user'::text,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  banned_until timestamp with time zone,
  ban_reason text,
  nome_reale text,
  cognome_reale text,
  telefono text,
  email_contatto text,
  bustine_aperte integer not null default 0,
  mesi_completati integer not null default 0,
  bustina_giornaliera_ultimo_giorno date,
  colore_principale text,
  colore_secondario text
);

create table public.pulizia_180_set (
  sigla text,
  tcgdex_id text,
  nome text,
  carte_base integer,
  carte_totali integer,
  data_uscita date,
  aggiornato_il timestamp with time zone,
  lingua text
);

create table public.pulizia_180_soglie (
  owner_id uuid,
  sigla text,
  soglia smallint,
  raggiunta_il timestamp with time zone,
  vista_il timestamp with time zone
);

create table public.pulizia_181 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  azione text not null,
  id_prima bigint,
  dubbio_prima bigint,
  url_prima text
);

create table public.pulizia_183 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  id_prima bigint,
  dubbio_prima bigint,
  url_prima text
);

create table public.pulizia_189 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  id_prima bigint,
  dubbio_prima bigint,
  url_prima text
);

create table public.pulizia_190 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  azione text not null,
  id_prima bigint,
  dubbio_prima bigint,
  url_prima text
);

create table public.pulizia_199 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  id_prima bigint,
  dubbio_prima bigint,
  pagina_prima text,
  foto_prima text
);

create table public.pulizia_carte_175 (
  carta uuid not null,
  url_prima text not null,
  url_dopo text not null,
  cambiato_il timestamp with time zone not null default now()
);

create table public.pulizia_pagine_177 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  pagina text not null,
  messa_il timestamp with time zone not null default now()
);

create table public.pulizia_pagine_178 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  pagina text not null,
  messa_il timestamp with time zone not null default now()
);

create table public.pulizia_pagine_182 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  pagina text not null,
  messa_il timestamp with time zone not null default now()
);

create table public.pulizia_pagine_188 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  pagina text not null,
  messa_il timestamp with time zone not null default now()
);

create table public.rarita_prima_192 (
  sigla text,
  numero integer,
  variante text,
  rarita text
);

create table public.richieste_scambio (
  id uuid not null default gen_random_uuid(),
  richiedente_id uuid,
  proprietario_id uuid not null,
  stato text not null default 'aperta'::text,
  creato_il timestamp with time zone not null default now(),
  codice_rq text,
  ospite_nome text,
  ospite_contatto_tipo text,
  ospite_contatto text,
  ospite_messaggio text,
  ospite_dispositivo text,
  tipo text not null default 'richiesta'::text,
  stato_proposta text,
  euro_da_richiedente numeric(10,2) not null default 0,
  euro_da_proprietario numeric(10,2) not null default 0,
  fatto_richiedente_il timestamp with time zone,
  fatto_proprietario_il timestamp with time zone,
  sostituisce_id uuid,
  motivo_chiusura text,
  chiusa_da uuid,
  scade_il timestamp with time zone,
  aggiornato_il timestamp with time zone
);

create table public.richieste_scambio_righe (
  id uuid not null default gen_random_uuid(),
  richiesta_id uuid not null,
  richiedente_id uuid,
  proprietario_id uuid not null,
  carta_id uuid,
  prodotto_sealed_id uuid,
  quantita_richiesta integer not null default 1,
  stato_riga text not null default 'in_attesa'::text,
  prezzo_congelato numeric,
  snapshot jsonb,
  location_scelta text,
  motivo_chiusura text,
  creato_il timestamp with time zone not null default now(),
  aggiornato_il timestamp with time zone not null default now()
);

create table public.scaffale_prodotti (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  prodotto_id uuid not null,
  scaffale_id uuid not null,
  ordine integer,
  aggiunta_il timestamp with time zone default now(),
  quantita_offerta integer not null default 0
);

create table public.scaffali (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  tipo text not null default 'libero'::text,
  nome text,
  condivisibile boolean not null default false,
  stato_pubblicazione text not null default 'privato'::text,
  layout text not null default '3x3'::text,
  nome_proposto text,
  nome_stato text not null default 'approved'::text,
  nome_admin_note text,
  created_at timestamp with time zone not null default now()
);

create table public.sealed_catalogo (
  url text not null,
  id_prodotto integer,
  id_categoria integer not null,
  categoria text not null,
  id_espansione integer,
  nome text not null,
  slug text not null,
  foto_cm text,
  foto text,
  foto_tentata_il timestamp with time zone,
  creato_il timestamp with time zone not null default now(),
  visto_il timestamp with time zone not null default now()
);

create table public.sealed_catalogo_giri (
  id_categoria integer not null,
  categoria text not null,
  id_espansione integer not null default 0,
  letto_il timestamp with time zone,
  preso_il timestamp with time zone,
  prodotti integer,
  esito text,
  tentativi integer not null default 0
);

create table public.sealed_espansioni_cm (
  id_espansione integer not null,
  nome text not null,
  visto_il timestamp with time zone not null default now()
);

create table public.segnalazioni_bug (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  descrizione text not null,
  log_diagnostico text,
  pagina text,
  browser text,
  schermo text,
  creato_il timestamp with time zone not null default now(),
  gestita_il timestamp with time zone
);

create table public.segnalazioni_chat (
  id uuid not null default gen_random_uuid(),
  conversazione_id uuid not null,
  segnalato_da uuid not null,
  motivo text,
  creato_il timestamp with time zone not null default now(),
  gestita_il timestamp with time zone
);

create table public.set_carte (
  sigla text not null,
  numero integer not null,
  variante text not null default 'normale'::text,
  nome text,
  rarita text,
  immagine text,
  aggiornato_il timestamp with time zone not null default now(),
  cardmarket_id bigint,
  cardmarket_url text,
  codice text,
  cardmarket_id_dubbio bigint
);

create table public.set_carte_ignorate (
  owner_id uuid not null default auth.uid(),
  sigla text not null,
  numero integer not null,
  variante text not null default 'normale'::text,
  creato_il timestamp with time zone not null default now()
);

create table public.set_carte_prima_176 (
  sigla text not null,
  numero integer not null,
  variante text not null,
  cardmarket_url text,
  immagine text
);

create table public.set_espansioni (
  sigla text not null,
  tcgdex_id text,
  nome text not null,
  carte_base integer,
  carte_totali integer not null,
  data_uscita date,
  aggiornato_il timestamp with time zone not null default now(),
  lingua text not null default 'INT'::text
);

create table public.set_nascosti (
  owner_id uuid not null default auth.uid(),
  sigla text not null,
  creato_il timestamp with time zone not null default now()
);

create table public.set_soglie_notificate (
  owner_id uuid not null default auth.uid(),
  sigla text not null,
  soglia smallint not null,
  raggiunta_il timestamp with time zone not null default now(),
  vista_il timestamp with time zone
);

create table public.shop_acquisti (
  id uuid not null default gen_random_uuid(),
  articolo_id uuid not null,
  compratore_id uuid not null,
  destinatario_id uuid,
  prezzo integer not null,
  rimborsato_il timestamp with time zone,
  creato_il timestamp with time zone not null default now()
);

create table public.shop_articoli (
  id uuid not null default gen_random_uuid(),
  chiave text not null,
  nome text not null,
  categoria text not null,
  descrizione text not null default ''::text,
  prezzo integer not null,
  limite_utente integer,
  regalabile boolean not null default false,
  stato text not null default 'bozza'::text,
  in_vendita_dal timestamp with time zone,
  fino_al timestamp with time zone,
  immagine_path text,
  stile jsonb not null default '{}'::jsonb,
  ordine integer not null default 0,
  creato_il timestamp with time zone not null default now(),
  aggiornato_il timestamp with time zone not null default now()
);

create table public.shop_possessi (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  articolo_id uuid not null,
  acquisto_id uuid,
  attivo boolean not null default true,
  ottenuto_il timestamp with time zone not null default now()
);

create table public.storico_prezzi (
  id uuid not null default gen_random_uuid(),
  carta_id uuid not null,
  owner_id uuid not null,
  tabella text not null default 'carte'::text,
  prezzo numeric not null,
  registrato_il timestamp with time zone default now()
);

create table public.storico_valore_collezione (
  id bigint not null default nextval('storico_valore_collezione_id_seq'::regclass),
  owner_id uuid not null,
  giorno date not null,
  valore_totale numeric(12,2) not null default 0,
  pezzi_totali integer not null default 0,
  carte_aggiunte integer not null default 0,
  valore_aggiunte numeric(12,2) not null default 0,
  registrato_il timestamp with time zone not null default now()
);

create table public.traguardi_riscossi (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  traguardo_id text not null,
  riscosso_il timestamp with time zone not null default now()
);

create table public.ultima_visita (
  owner_id uuid not null default auth.uid(),
  ultima_apertura timestamp with time zone not null default now(),
  baseline timestamp with time zone,
  aggiornata_il timestamp with time zone not null default now()
);

create table public.user_media (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  slot text not null,
  storage_path text not null,
  status text not null default 'pending'::text,
  admin_note text,
  created_at timestamp with time zone default now(),
  reviewed_at timestamp with time zone,
  reviewed_by uuid,
  metadata jsonb,
  source text not null default 'upload'::text,
  binder_id uuid,
  scaffale_id uuid
);

create table public.wishlist (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  nome text,
  codice text,
  qty integer default 1,
  lingua text default 'IT'::text,
  condizione text default 'NM'::text,
  url text,
  prezzo numeric,
  prezzo_precedente numeric,
  prezzo_obiettivo numeric,
  note text,
  created_at timestamp with time zone default now(),
  ultimo_controllo timestamp with time zone,
  location text default 'WISHLIST'::text,
  tipo text,
  immagine text,
  claimed_by uuid,
  claimed_at timestamp with time zone,
  dispositivo text
);

create table public.wishlist_sealed (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  nome text,
  codice text,
  set_espansione text,
  qty integer default 1,
  lingua text default 'IT'::text,
  integrita_minima text default 'sigillato_integro'::text,
  prezzo_obiettivo numeric,
  note text,
  immagine text,
  created_at timestamp with time zone default now()
);

create table public.work_in_progress (
  id uuid not null default gen_random_uuid(),
  target_tipo text not null,
  target_id text not null,
  messaggio text not null,
  attivo boolean not null default true,
  attivato_da uuid,
  attivato_il timestamp with time zone not null default now()
);

create table public.worker_presenza (
  user_id uuid not null,
  nome_worker text,
  ultimo_ping timestamp with time zone default now()
);


-- ============================================================================
-- FUNZIONI
-- ============================================================================

CREATE OR REPLACE FUNCTION public._binder_scambio_di(p_owner uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_id uuid;
begin
    select id into v_id from public.binders where owner_id = p_owner and tipo = 'scambio' order by created_at limit 1;
    if v_id is null then
        insert into public.binders (owner_id, tipo, nome) values (p_owner, 'scambio', 'Scambio') returning id into v_id;
    end if;
    return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._binders_blocca_rinomina_diretta()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if new.nome is distinct from old.nome
       and coalesce(current_setting('cardsync.admin_context', true), '') <> 'true' then
        raise exception 'Il nome del binder può cambiare solo tramite approvazione admin (proponi un nuovo nome dal pannello Design)';
    end if;
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._binders_forza_condivisione()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if new.tipo = 'scambio'
       or (new.tipo = 'location' and new.location_valore = 'SCAMBIO') then
        -- Scambio: sempre pubblico, qualunque valore arrivi dal client. Il ramo location='SCAMBIO' resta per compatibilità.
        new.condivisibile := true;
        new.stato_pubblicazione := 'pubblico';
    end if;
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._cardsync_registra_storico_prezzo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.prezzo is not null and (TG_OP = 'INSERT' or new.prezzo is distinct from old.prezzo) then
    insert into storico_prezzi (carta_id, owner_id, tabella, prezzo)
    values (new.id, new.owner_id, TG_TABLE_NAME, new.prezzo);
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._cardsync_traccia_prezzo_precedente()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.prezzo is distinct from old.prezzo then
    new.prezzo_precedente := old.prezzo;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._carta_in_binder_pubblico(p_carta_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select exists (
        select 1
        from carte c
        join binders b on b.owner_id = c.owner_id and b.stato_pubblicazione = 'pubblico'
        where c.id = p_carta_id and c.stato = 'collezione'
          and (
              (b.tipo = 'location' and c.location = b.location_valore)
           or (b.tipo in ('extra', 'scambio') and exists (
                  select 1 from binder_carte bc
                  where bc.binder_id = b.id and bc.carta_id = c.id and bc.owner_id = c.owner_id
                    and (b.tipo <> 'scambio' or bc.quantita_offerta > 0)))
          )
    );
$function$
;

CREATE OR REPLACE FUNCTION public._carte_insegna_al_catalogo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    -- il controllo prezzi aggiorna la carta di continuo: qui interessa solo se cambiano link, immagine o codice
    if tg_op = 'UPDATE'
       and new.url is not distinct from old.url and new.immagine is not distinct from old.immagine
       and new.codice is not distinct from old.codice and new.lingua is not distinct from old.lingua then
        return new;
    end if;
    begin
        -- l'immagine vale come prova solo se è appena stata letta dalla pagina (carta nuova o foto rinfrescata):
        -- se è cambiato solo il link, la foto può essere ancora quella della pagina di prima
        perform public._catalogo_impara(
            new.codice, new.lingua, new.url,
            case when tg_op = 'INSERT' or new.immagine is distinct from old.immagine then new.immagine end);
    exception when others then
        -- il catalogo non deve mai impedire di salvare una carta
        raise warning '[catalogo] carta % non imparata: %', new.id, sqlerrm;
    end;
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._carte_location_secondaria_pulisci()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_nome text;
begin
  new.location_secondaria := nullif(btrim(new.location_secondaria), '');
  if new.location_secondaria = '?' then
    new.location_secondaria := null;
  end if;
  if new.location_secondaria is not null then
    new.location_secondaria := left(new.location_secondaria, 60);
    select c.nome into v_nome from public.contenitori c
     where c.owner_id = new.owner_id and lower(c.nome) = lower(new.location_secondaria);
    if v_nome is null then
      insert into public.contenitori (owner_id, nome) values (new.owner_id, new.location_secondaria)
      on conflict do nothing;
    else
      new.location_secondaria := v_nome;
    end if;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._carte_scambio_automatico()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_nuova_auto boolean := false;
    v_vecchia_auto boolean := false;
    v_binder uuid;
begin
    if new.stato = 'collezione' and new.location is not null then
        select exists (select 1 from public.location l
                        where l.owner_id = new.owner_id and l.tipo = 'carta' and l.nome = new.location and l.scambio_automatico)
          into v_nuova_auto;
    end if;

    if tg_op = 'UPDATE' and new.location is not distinct from old.location and new.owner_id = old.owner_id then
        -- Stessa location: si allinea quando cambiano le copie.
        if v_nuova_auto and coalesce(new.qty, 1) <> coalesce(old.qty, 1) and coalesce(new.qty, 1) > 0 then
            v_binder := public._binder_scambio_di(new.owner_id);
            insert into public.binder_carte (owner_id, binder_id, carta_id, quantita_offerta)
            values (new.owner_id, v_binder, new.id, coalesce(new.qty, 1))
            on conflict (owner_id, binder_id, carta_id) do update set quantita_offerta = excluded.quantita_offerta;
        end if;
        return new;
    end if;

    if v_nuova_auto then
        v_binder := public._binder_scambio_di(new.owner_id);
        insert into public.binder_carte (owner_id, binder_id, carta_id, quantita_offerta)
        values (new.owner_id, v_binder, new.id, coalesce(new.qty, 1))
        on conflict (owner_id, binder_id, carta_id) do update set quantita_offerta = excluded.quantita_offerta;
        return new;
    end if;

    if tg_op = 'UPDATE' and old.location is not null then
        select exists (select 1 from public.location l
                        where l.owner_id = old.owner_id and l.tipo = 'carta' and l.nome = old.location and l.scambio_automatico)
          into v_vecchia_auto;
        if v_vecchia_auto then
            delete from public.binder_carte bc
             using public.binders b
             where b.id = bc.binder_id and b.tipo = 'scambio' and b.owner_id = old.owner_id and bc.carta_id = new.id;
        end if;
    end if;
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._carte_sigillata_pulisci()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  -- sql/148: senza la spunta "Sigillata" il minimo e l'origine del prezzo non valgono più
  if not coalesce(new.sigillata_originale, false) then
    new.prezzo_minimo_cm := null;
    new.prezzo_da_sigillata := null;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_cron_ok(p_segreto text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce(length(p_segreto) = 64 and p_segreto = (select decrypted_secret from vault.decrypted_secrets
                                                            where name = 'catalogo_cron' limit 1), false);
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_foto_chiedi()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    f record;
    n integer := 0;
begin
    for f in select * from public.catalogo_foto_fonti order by sigla loop
        insert into public.catalogo_foto_giri (sigla, richiesta)
        values (f.sigla, net.http_get(
            'https://api.tcgdex.net/v2/' || f.lingua_tcgdex || '/sets/' || f.set_tcgdex,
            timeout_milliseconds := 30000));
        n := n + 1;
    end loop;
    return n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_foto_leggi()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    g record;
    r record;
    v_cards jsonb;
    v_con integer;
    v_nuove integer;
    v_totale integer := 0;
begin
    for g in select * from public.catalogo_foto_giri where letta_il is null order by id loop
        select status_code, content into r from net._http_response where id = g.richiesta;
        if not found then
            -- risposta non (ancora) arrivata: dopo 3 ore si chiude il giro
            if g.inviata_il < now() - interval '3 hours' then
                update public.catalogo_foto_giri set letta_il = now(), esito = 'nessuna risposta' where id = g.id;
            end if;
            continue;
        end if;
        if r.status_code is distinct from 200 then
            update public.catalogo_foto_giri set letta_il = now(), esito = 'http ' || coalesce(r.status_code::text, '?') where id = g.id;
            continue;
        end if;

        begin
            v_cards := coalesce(r.content::jsonb -> 'cards', '[]'::jsonb);
        exception when others then
            update public.catalogo_foto_giri set letta_il = now(), esito = 'risposta non leggibile' where id = g.id;
            continue;
        end;

        with foto as (
            select ltrim(c ->> 'localId', '0')::integer as n, c ->> 'image' as base
            from jsonb_array_elements(v_cards) c
            where c ? 'image'
              and (c ->> 'localId') ~ '^[0-9]+$'
              and (c ->> 'image') ~ '^https://assets\.tcgdex\.net/'
        ),
        righe as (
            select s.sigla, s.numero, s.variante, split_part(s.codice, ' ', 2)::integer as n,
                   count(*) over (partition by split_part(s.codice, ' ', 2)::integer) as quante
            from public.set_carte s
            where s.sigla = g.sigla and s.codice ~ '^\S+ [0-9]+$'
        ),
        scritte as (
            update public.set_carte s
               set immagine = f.base || '/low.webp', aggiornato_il = now()
              from righe x join foto f on f.n = x.n
             where x.quante = 1
               and s.sigla = x.sigla and s.numero = x.numero and s.variante = x.variante
               and s.immagine is null
            returning 1
        )
        select (select count(*) from foto), (select count(*) from scritte) into v_con, v_nuove;

        update public.catalogo_foto_giri
           set letta_il = now(), esito = 'ok', con_foto = v_con, foto_nuove = v_nuove
         where id = g.id;
        v_totale := v_totale + v_nuove;
    end loop;
    return v_totale;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_impara(p_codice text, p_lingua text, p_url text, p_immagine text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_pagina  text;
    v_slug    text;
    v_img     text;
    v_foto    text;
    v_sigla   text;      -- sigla scritta nel codice della carta ("MEW", "XPRE")
    v_set     text;      -- set del catalogo ("MEW", "PRE")
    v_cartella text;     -- la sigla come la scrive Cardmarket nell'indirizzo e nella foto ("MEW", "xPRE")
    v_numero  integer;
    v_codice  boolean := false;
    v_id      bigint;
begin
    if p_url is null then return; end if;
    v_pagina := split_part(p_url, '?', 1);
    if v_pagina !~ '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/Singles/[^/?#]+/[^/?#[:space:]"<>'']+$' then
        return;
    end if;
    -- il catalogo tiene i link della versione italiana del sito
    v_pagina := regexp_replace(v_pagina, '^https://www\.cardmarket\.com/[a-z]{2}/', 'https://www.cardmarket.com/it/');
    v_slug   := split_part(v_pagina, '/', 9);
    if p_immagine ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/immagini-carte/[A-Za-z0-9._-]+$' then
        v_img  := p_immagine;
        v_foto := substring(p_immagine from '/immagini-carte/([0-9a-f]{24})\.[a-z]+$');
    end if;

    -- codice "SIGLA NUMERO" dei set normali, e pagina che finisce con quel codice (Blissey-LOT153 per "LOT 153")
    if p_codice ~ '^[A-Za-z0-9]+ [0-9]{1,4}$' and coalesce(p_lingua, '') in ('IT', 'EN', 'DE', 'FR', 'ES', 'PT') then
        v_sigla    := upper(split_part(p_codice, ' ', 1));
        v_numero   := split_part(p_codice, ' ', 2)::integer;
        v_cartella := substring(v_slug from '(?i)-(' || v_sigla || ')-?0*' || v_numero::text || '$');
        v_codice   := v_numero > 0 and v_cartella is not null;
        -- "xPRE", "xBLK", "xASC"…: su Cardmarket sono le versioni speciali (Poké Ball, Master Ball, cosmos…)
        -- dei set PRE, BLK, ASC; nel catalogo stanno nel set senza la x, ognuna col suo numero di prodotto
        v_set := case when v_sigla ~ '^X[A-Z0-9]{2,}$'
                           and not exists (select 1 from public.set_espansioni e where e.sigla = v_sigla)
                      then substr(v_sigla, 2) else v_sigla end;
    end if;

    -- A. la foto dice di quale prodotto è la pagina
    if v_codice and v_foto is not null then
        select s.cardmarket_id into v_id
        from public.set_carte s
        where s.sigla = v_set and s.numero = v_numero and s.codice is null and s.cardmarket_id is not null
          and left(encode(sha256(convert_to('https://product-images.s3.cardmarket.com/51/' || v_cartella || '/'
                   || s.cardmarket_id::text || '/' || s.cardmarket_id::text || '.jpg', 'UTF8')), 'hex'), 24) = v_foto
        limit 1;
        if v_id is not null then
            -- la pagina non è degli altri prodotti di questa carta: da lì si toglie (e con lei la sua foto)
            update public.set_carte s
            set cardmarket_url = null,
                immagine = case when s.immagine = v_img
                                then (select min(x.immagine) from public.set_carte x
                                      where x.sigla = s.sigla and x.numero = s.numero
                                        and x.immagine ~ '^https://(assets\.tcgdex\.net|images\.pokemontcg\.io|images\.scrydex\.com)/')
                                else s.immagine end,
                aggiornato_il = now()
            where s.sigla = v_set and s.numero = v_numero and s.codice is null
              and s.cardmarket_url = v_pagina and s.cardmarket_id is distinct from v_id;
            update public.set_carte s
            set cardmarket_url = v_pagina, immagine = v_img, aggiornato_il = now()
            where s.sigla = v_set and s.numero = v_numero and s.codice is null and s.cardmarket_id = v_id
              and (s.cardmarket_url is distinct from v_pagina or s.immagine is distinct from v_img);
            return;
        end if;
    end if;

    -- B. pagina già nel catalogo: al massimo le manca la miniatura vera
    if exists (select 1 from public.set_carte s where s.cardmarket_url = v_pagina) then
        if v_img is not null then
            update public.set_carte s
            set immagine = v_img, aggiornato_il = now()
            where s.cardmarket_url = v_pagina
              and (s.immagine is null or s.immagine ~ '^https://(assets\.tcgdex\.net|images\.pokemontcg\.io|images\.scrydex\.com)/');
        end if;
        return;
    end if;

    -- C. senza prova: solo indirizzi senza segno di versione (un solo prodotto con quel nome),
    --    e mai le espansioni con la x, che non sono la carta base
    if not v_codice or v_set <> v_sigla or v_slug ~ '-V[0-9]+-' then return; end if;
    -- l'espansione dev'essere quella degli altri link del set (una ristampa in un'altra espansione no)
    if exists (select 1 from public.set_carte s
               where s.sigla = v_sigla and s.codice is null and s.cardmarket_url is not null
                 and split_part(s.cardmarket_url, '/', 8) <> split_part(v_pagina, '/', 8)) then
        return;
    end if;
    update public.set_carte s
    set cardmarket_url = v_pagina,
        immagine = case when v_img is not null and (s.immagine is null or s.immagine ~ '^https://(assets\.tcgdex\.net|images\.pokemontcg\.io|images\.scrydex\.com)/')
                        then v_img else s.immagine end,
        aggiornato_il = now()
    where s.sigla = v_sigla and s.numero = v_numero and s.variante in ('normale', 'reverse')
      and s.codice is null and s.cardmarket_url is null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_prossimo_set()
 RETURNS TABLE(sigla text, tcgdex_id text, cursore integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select e.sigla, e.tcgdex_id, coalesce(a.cursore, 0)
    from public.set_espansioni e
    left join public.catalogo_aggiornamenti a on a.sigla = e.sigla
    where e.tcgdex_id is not null and e.lingua = 'INT' and e.sigla !~ ':'
      and (e.data_uscita >= current_date - 120 or a.fino_al >= current_date)
      and (coalesce(a.cursore, 0) > 0 or a.controllato_il is null or a.controllato_il < now() - interval '20 hours')
    order by (coalesce(a.cursore, 0) > 0) desc, (a.controllato_il is null) desc, a.controllato_il, e.data_uscita desc, e.sigla
    limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_segna(p_sigla text, p_cursore integer, p_finito boolean, p_esito text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    insert into public.catalogo_aggiornamenti as a (sigla, cursore, controllato_il, esito, aggiornato_il)
    values (p_sigla, case when p_finito then 0 else p_cursore end, case when p_finito then now() end, p_esito, now())
    on conflict (sigla) do update
    set cursore = excluded.cursore,
        controllato_il = case when p_finito then now() else a.controllato_il end,
        esito = excluded.esito, aggiornato_il = now();
$function$
;

CREATE OR REPLACE FUNCTION public._catalogo_tcgdex_scrivi(p_sigla text, p_righe jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_nuove    integer := 0;
    v_complete integer := 0;
    v_n        integer;
begin
    if not exists (select 1 from public.set_espansioni where sigla = p_sigla) then
        raise exception 'Set % non nel catalogo', p_sigla;
    end if;

    create temp table if not exists _righe_tcgdex (numero integer, variante text, nome text, rarita text,
        immagine text, cardmarket_id bigint) on commit drop;
    truncate _righe_tcgdex;
    insert into _righe_tcgdex
    select distinct on ((r ->> 'numero')::integer, r ->> 'variante')
           (r ->> 'numero')::integer, r ->> 'variante', nullif(r ->> 'nome', ''), nullif(r ->> 'rarita', ''),
           case when r ->> 'immagine' ~ '^https://assets\.tcgdex\.net/[A-Za-z0-9._/-]+$' then r ->> 'immagine' end,
           nullif(r ->> 'cardmarket_id', '')::bigint
    from jsonb_array_elements(coalesce(p_righe, '[]'::jsonb)) r
    where (r ->> 'numero') ~ '^[0-9]{1,4}$' and (r ->> 'numero')::integer > 0
      and (r ->> 'variante') ~ '^[a-z0-9][a-z0-9-]{0,60}$';

    -- numero di prodotto già di un'altra carta (nel catalogo o in questo stesso lotto): non si usa
    update _righe_tcgdex n set cardmarket_id = null
    where n.cardmarket_id is not null
      and (exists (select 1 from public.set_carte s
                   where (s.cardmarket_id = n.cardmarket_id or s.cardmarket_id_dubbio = n.cardmarket_id)
                     and (s.sigla, s.numero) <> (p_sigla, n.numero))
           or exists (select 1 from _righe_tcgdex x where x.cardmarket_id = n.cardmarket_id and x.numero <> n.numero));

    insert into public.set_carte (sigla, numero, variante, nome, rarita, immagine, cardmarket_id)
    select p_sigla, n.numero, n.variante, n.nome, n.rarita, n.immagine, n.cardmarket_id
    from _righe_tcgdex n
    on conflict (sigla, numero, variante) do nothing;
    get diagnostics v_nuove = row_count;

    update public.set_carte s
    set nome = coalesce(s.nome, n.nome),
        rarita = coalesce(s.rarita, n.rarita),
        immagine = coalesce(s.immagine, n.immagine),
        cardmarket_id = case when s.cardmarket_id is null and s.cardmarket_id_dubbio is null then n.cardmarket_id
                             else s.cardmarket_id end,
        aggiornato_il = now()
    from _righe_tcgdex n
    where s.sigla = p_sigla and s.numero = n.numero and s.variante = n.variante
      and ((s.nome is null and n.nome is not null) or (s.rarita is null and n.rarita is not null)
           or (s.immagine is null and n.immagine is not null)
           or (s.cardmarket_id is null and s.cardmarket_id_dubbio is null and n.cardmarket_id is not null));
    get diagnostics v_complete = row_count;

    select count(*) into v_n from _righe_tcgdex;
    return jsonb_build_object('lette', v_n, 'nuove', v_nuove, 'completate', v_complete);
end;
$function$
;

CREATE OR REPLACE FUNCTION public._cestino_registra()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_collegamenti jsonb;
begin
    if tg_table_name = 'carte' then
        select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) into v_collegamenti
        from public.binder_carte b where b.carta_id = old.id;
    else
        select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) into v_collegamenti
        from public.scaffale_prodotti s where s.prodotto_id = old.id;
    end if;

    insert into public.cestino (owner_id, tabella, oggetto_id, riga, collegamenti)
    values (old.owner_id, tg_table_name, old.id, to_jsonb(old), v_collegamenti);

    delete from public.cestino
    where owner_id = old.owner_id and eliminato_il < now() - interval '30 days';

    return old;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._chat_ha_link_esterno(p_testo text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    select exists (
        select 1
        from regexp_matches(coalesce(p_testo, ''), '(?:https?://|www\.)\S+', 'gi') as m(arr)
        where m.arr[1] !~* '^(?:https?://)?(?:www\.)?bindexxx\.github\.io(?:$|[/?#)\],;!]|\.(?:$|[^a-z0-9-]))'
    );
$function$
;

CREATE OR REPLACE FUNCTION public._chat_ha_parolacce(p_testo text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    select p_testo ~* '\y(cazzo|cazzata|cazzone|stronzo|stronza|puttana|troia|merda|merdoso|vaffanculo|bastardo|bastarda|coglione|cogliona|porco dio|porca madonna|zoccola|figlio di puttana)\y';
$function$
;

CREATE OR REPLACE FUNCTION public._chat_restrizioni_traccia_modifica()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    new.impostato_da := auth.uid();
    new.impostato_il := now();
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._chat_utente_vietato(p_uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select coalesce((select minorenne from chat_restrizioni_utente where owner_id = p_uid), false);
$function$
;

CREATE OR REPLACE FUNCTION public._coda_carte_view_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_proprietario uuid;
begin
  select creato_da into v_proprietario from coda_lavoro where id = old.id;
  if v_proprietario is distinct from auth.uid() and not is_admin() then
    raise exception 'puoi cancellare solo le tue righe di coda';
  end if;
  delete from coda_lavoro where id = old.id;
  return old;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._coda_carte_view_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.owner_id is distinct from auth.uid() then
    raise exception 'owner_id deve corrispondere all''utente autenticato';
  end if;
  if not (new.url_diretto is null or new.url_diretto in ('', '#') or (new.url_diretto ~ '^https://(www\.)?cardmarket\.com/' and new.url_diretto !~ '[[:space:]"<>'']')) then
    raise exception 'Link non valido: e'' ammesso solo un indirizzo https://www.cardmarket.com/';
  end if;
  insert into coda_lavoro (tipo, creato_da, payload)
  values (
    case when coalesce(new.destinazione, 'collezione') = 'wishlist' then 'aggiungi_wishlist' else 'aggiungi_carta' end,
    new.owner_id,
    jsonb_strip_nulls(jsonb_build_object(
      'nome', new.nome, 'lingua', coalesce(new.lingua, 'IT'), 'condizione', coalesce(new.condizione, 'NM'),
      'qty', coalesce(new.qty, 1), 'reverse', coalesce(new.reverse, false), 'first_ed', coalesce(new.first_ed, false),
      'nota', new.nota, 'location', new.location, 'location_secondaria', nullif(btrim(new.location_secondaria), ''), 'url_diretto', new.url_diretto,
      'tipo_prodotto', new.tipo, 'destinazione', coalesce(new.destinazione, 'collezione'),
      'prezzo_obiettivo', new.prezzo_obiettivo,
      'sigillata_originale', coalesce(new.sigillata_originale, false),
      'integrita_packaging', new.integrita_packaging
    ))
  );
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._coda_carte_view_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_proprietario boolean;
begin
  -- sql/114: chi può modificare una riga di coda. Una modifica non permessa
  -- non dà errore: la riga resta com'è (return null = riga non toccata).
  v_proprietario := old.owner_id = v_io or is_admin();
  if not v_proprietario then
    if v_io is null then
      return null;
    end if;
    if not (
         old.claimed_by = v_io                                   -- già in carico a me
      or (new.claimed_by = v_io and new.stato = 'in_corso'        -- la prendo in carico ora
          and (old.stato = 'pending'
               or (old.stato = 'in_corso' and old.claimed_at < now() - interval '10 minutes')))
    ) then
      return null;
    end if;
    -- nome e link della richiesta sono del proprietario
    if new.nome is distinct from old.nome or new.url_diretto is distinct from old.url_diretto then
      return null;
    end if;
    -- la presa in carico si può solo dare a sé stessi o togliere
    if new.claimed_by is distinct from old.claimed_by and new.claimed_by is not null and new.claimed_by <> v_io then
      return null;
    end if;
  end if;

  if not (new.url_diretto is null or new.url_diretto in ('', '#') or (new.url_diretto ~ '^https://(www\.)?cardmarket\.com/' and new.url_diretto !~ '[[:space:]"<>'']')) then
    raise exception 'Link non valido: e'' ammesso solo un indirizzo https://www.cardmarket.com/';
  end if;
  update coda_lavoro set
    stato          = coalesce(new.stato, stato),
    errore_msg     = new.errore_msg,
    claimed_by     = new.claimed_by,
    claimed_at     = new.claimed_at,
    dispositivo    = new.dispositivo,   -- sql/117
    completato_il  = new.completato_il,
    tentativi_falliti = coalesce(new.tentativi_falliti, tentativi_falliti),
    esito          = case when new.opzioni_disambiguazione is not null
                          then jsonb_build_object('opzioni_disambiguazione', new.opzioni_disambiguazione)
                          else esito end,
    payload        = payload || jsonb_strip_nulls(jsonb_build_object('nome', new.nome, 'url_diretto', new.url_diretto))
  where id = old.id;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._foto_carte_controlla()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_difetti integer;
begin
    if new.tabella = 'carte' then
        if not exists (select 1 from carte where id = new.carta_id and owner_id = new.owner_id) then
            raise exception 'Puoi fotografare solo le tue carte';
        end if;
    elsif new.tabella = 'prodotti_sealed' then
        if not exists (select 1 from prodotti_sealed where id = new.carta_id and owner_id = new.owner_id) then
            raise exception 'Puoi fotografare solo i tuoi prodotti';
        end if;
    end if;
    if split_part(new.storage_path, '/', 1) <> new.owner_id::text then
        raise exception 'Percorso del file non valido';
    end if;
    if new.tipo = 'difetto' and (tg_op = 'INSERT' or old.tipo <> 'difetto') then
        select count(*) into v_difetti from foto_carte
        where carta_id = new.carta_id and tabella = new.tabella and tipo = 'difetto' and id <> new.id;
        if v_difetti >= 4 then raise exception 'Al massimo 4 foto di difetti per carta'; end if;
    end if;
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._foto_carte_pulisci_oggetto()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_tabella text := tg_table_name;
begin
    insert into foto_carte_da_pulire (storage_path, owner_id)
    select f.storage_path, f.owner_id from foto_carte f
    where f.carta_id = old.id and f.tabella = v_tabella
    on conflict (storage_path) do nothing;
    delete from foto_carte where carta_id = old.id and tabella = v_tabella;
    return old;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._foto_media_approvata(p_percorso text, p_file_cambiato_il timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select auth.uid() is not null and exists (
        select 1 from public.user_media m
         where m.storage_path = p_percorso and m.source = 'upload' and m.status = 'approved'
           and m.reviewed_at >= p_file_cambiato_il);
$function$
;

CREATE OR REPLACE FUNCTION public._genera_codice_rq()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_codice text;
    i integer;
    tentativo integer := 0;
begin
    loop
        v_codice := 'RQ-';
        for i in 1..4 loop
            v_codice := v_codice || substr(v_alfabeto, 1 + floor(random() * length(v_alfabeto))::integer, 1);
        end loop;
        exit when not exists (select 1 from richieste_scambio where codice_rq = v_codice);
        tentativo := tentativo + 1;
        if tentativo > 50 then raise exception 'Impossibile generare un codice, riprova'; end if;
    end loop;
    return v_codice;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._giorni_controllo_automatico(p_prezzo numeric, p_giorni_minimi integer)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  -- sql/152: giorni dall'ultimo controllo prima che il controllo automatico ripassi una carta
  select greatest(coalesce(p_giorni_minimi, 3),
                  case when p_prezzo is null then 0
                       when p_prezzo < 0.25 then 30
                       when p_prezzo < 1 then 14
                       when p_prezzo < 5 then 7
                       else 0 end);
$function$
;

CREATE OR REPLACE FUNCTION public._pulisci_dati_ospite(p_richiesta_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    update richieste_scambio rs
    set ospite_nome = null, ospite_contatto = null, ospite_messaggio = null, ospite_dispositivo = null
    where rs.codice_rq is not null
      and (p_richiesta_id is null or rs.id = p_richiesta_id)
      and (rs.ospite_nome is not null or rs.ospite_contatto is not null or rs.ospite_messaggio is not null or rs.ospite_dispositivo is not null)
      and not exists (select 1 from richieste_scambio_righe r
                      where r.richiesta_id = rs.id and r.stato_riga in ('in_attesa', 'accettata'));
$function$
;

CREATE OR REPLACE FUNCTION public._rank_condizione(p_condizione text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    select case p_condizione
        when 'MT' then 7 when 'NM' then 6 when 'EX' then 5 when 'GD' then 4
        when 'LP' then 3 when 'PL' then 2 when 'PO' then 1
        else 0
    end;
$function$
;

CREATE OR REPLACE FUNCTION public._rank_integrita(p_integrita text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    select case p_integrita
        when 'sigillato_integro' then 4 when 'sigillo_danneggiato' then 3
        when 'confezione_danneggiata' then 2 when 'aperto_non_sealed' then 1
        else 0
    end;
$function$
;

CREATE OR REPLACE FUNCTION public._scadi_proposte()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update richieste_scambio_righe r
     set stato_riga = 'annullata', motivo_chiusura = 'scaduta', aggiornato_il = now()
    from richieste_scambio p
   where p.id = r.richiesta_id and p.tipo = 'proposta' and p.stato_proposta = 'in_attesa'
     and p.scade_il < now() and r.stato_riga = 'in_attesa';
  update richieste_scambio
     set stato_proposta = 'scaduta', stato = 'chiusa', motivo_chiusura = 'scaduta', aggiornato_il = now()
   where tipo = 'proposta' and stato_proposta = 'in_attesa' and scade_il < now();
end;
$function$
;

CREATE OR REPLACE FUNCTION public._scadi_richieste_ospite()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    update richieste_scambio_righe r
    set stato_riga = 'annullata', motivo_chiusura = 'scaduta', aggiornato_il = now()
    from richieste_scambio rs
    where rs.id = r.richiesta_id
      and rs.codice_rq is not null
      and r.stato_riga = 'in_attesa'
      and rs.creato_il < now() - interval '7 days';
    perform _pulisci_dati_ospite(null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public._scambio_disponibile(p_owner uuid, p_tipo text, p_oggetto uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_offerta integer;
  v_impegnate integer;
begin
  if p_tipo = 'carta' then
    select least(bc.quantita_offerta, coalesce(c.qty, 1)) into v_offerta
      from binder_carte bc
      join binders b on b.id = bc.binder_id and b.owner_id = p_owner and b.tipo = 'scambio'
      join carte c on c.id = bc.carta_id and c.owner_id = p_owner and c.stato = 'collezione'
     where bc.carta_id = p_oggetto
     order by bc.quantita_offerta desc
     limit 1
     for update of bc;
    select coalesce(sum(quantita_richiesta), 0) into v_impegnate
      from richieste_scambio_righe where carta_id = p_oggetto and stato_riga = 'accettata';
  elsif p_tipo = 'sealed' then
    select least(sp.quantita_offerta, coalesce(p.qty, 1)) into v_offerta
      from scaffale_prodotti sp
      join scaffali s on s.id = sp.scaffale_id and s.owner_id = p_owner and s.tipo = 'scambio'
      join prodotti_sealed p on p.id = sp.prodotto_id and p.owner_id = p_owner and p.stato = 'collezione'
     where sp.prodotto_id = p_oggetto
     order by sp.quantita_offerta desc
     limit 1
     for update of sp;
    select coalesce(sum(quantita_richiesta), 0) into v_impegnate
      from richieste_scambio_righe where prodotto_sealed_id = p_oggetto and stato_riga = 'accettata';
  else
    return null;
  end if;
  if v_offerta is null then return null; end if;
  return v_offerta - v_impegnate;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._scambio_trasferisci_riga(p_riga_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_riga record;
  v_carta record;
  v_prodotto record;
  v_snap jsonb;
  v_nuovo_id uuid;
begin
  select * into v_riga from richieste_scambio_righe where id = p_riga_id for update;
  if v_riga is null or v_riga.stato_riga <> 'accettata' then raise exception 'Riga non riservata'; end if;
  v_snap := v_riga.snapshot;

  if v_riga.carta_id is not null then
    select * into v_carta from carte where id = v_riga.carta_id and owner_id = v_riga.proprietario_id for update;
    if v_carta is null then
      raise exception '%: la carta non c''è più nella collezione di chi la dà', coalesce(v_snap->>'nome', 'una carta');
    end if;
    if coalesce(v_carta.qty, 1) < v_riga.quantita_richiesta then
      raise exception '%: le copie sono meno di quelle dello scambio', coalesce(v_carta.nome, 'una carta');
    end if;
    if coalesce(v_carta.qty, 1) = v_riga.quantita_richiesta then
      delete from carte where id = v_carta.id;
    else
      update carte set qty = qty - v_riga.quantita_richiesta, updated_at = now() where id = v_carta.id;
      update binder_carte set quantita_offerta = greatest(0, quantita_offerta - v_riga.quantita_richiesta)
       where carta_id = v_carta.id
         and binder_id in (select id from binders where owner_id = v_riga.proprietario_id and tipo = 'scambio')
         and not exists (select 1 from location l where l.owner_id = v_carta.owner_id and l.tipo = 'carta'
                                                    and l.nome = v_carta.location and l.scambio_automatico);
    end if;
    insert into carte (owner_id, tipo, nome, codice, location, qty, lingua, condizione, reverse_holo, first_ed,
                       url, prezzo, note, immagine, sigillata_originale, variante, stato)
    values (v_riga.richiedente_id, 'carta', v_snap->>'nome', v_snap->>'codice', '?', v_riga.quantita_richiesta,
            v_snap->>'lingua', v_snap->>'condizione',
            coalesce((v_snap->>'reverse_holo')::boolean, false), coalesce((v_snap->>'first_ed')::boolean, false),
            v_snap->>'url', v_riga.prezzo_congelato, v_snap->>'note', v_snap->>'immagine',
            coalesce((v_snap->>'sigillata_originale')::boolean, false), v_snap->>'variante', 'collezione')
    returning id into v_nuovo_id;
    if v_riga.prezzo_congelato is not null then
      insert into movimenti_collezione
        (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
      values
        (v_riga.proprietario_id, 'vendita_scambio', 'carta', v_carta.id, coalesce(v_snap->>'nome', '—'),
         -v_riga.quantita_richiesta, v_riga.prezzo_congelato, -(v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc'),
        (v_riga.richiedente_id, 'vendita_scambio', 'carta', v_nuovo_id, coalesce(v_snap->>'nome', '—'),
         v_riga.quantita_richiesta, v_riga.prezzo_congelato, (v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc');
    end if;

  elsif v_riga.prodotto_sealed_id is not null then
    select * into v_prodotto from prodotti_sealed where id = v_riga.prodotto_sealed_id and owner_id = v_riga.proprietario_id for update;
    if v_prodotto is null then
      raise exception '%: il prodotto non c''è più nella collezione di chi lo dà', coalesce(v_snap->>'nome', 'un prodotto');
    end if;
    if coalesce(v_prodotto.qty, 1) < v_riga.quantita_richiesta then
      raise exception '%: le copie sono meno di quelle dello scambio', coalesce(v_prodotto.nome, 'un prodotto');
    end if;
    if coalesce(v_prodotto.qty, 1) = v_riga.quantita_richiesta then
      delete from prodotti_sealed where id = v_prodotto.id;
    else
      update prodotti_sealed set qty = qty - v_riga.quantita_richiesta where id = v_prodotto.id;
      update scaffale_prodotti set quantita_offerta = greatest(0, quantita_offerta - v_riga.quantita_richiesta)
       where prodotto_id = v_prodotto.id
         and scaffale_id in (select id from scaffali where owner_id = v_riga.proprietario_id and tipo = 'scambio');
    end if;
    insert into prodotti_sealed (owner_id, nome, codice, set_espansione, qty, lingua, integrita_packaging, prezzo, note, immagine, stato)
    values (v_riga.richiedente_id, v_snap->>'nome', v_snap->>'codice', v_snap->>'set_espansione', v_riga.quantita_richiesta,
            v_snap->>'lingua', v_snap->>'integrita_packaging', v_riga.prezzo_congelato, v_snap->>'note', v_snap->>'immagine', 'collezione')
    returning id into v_nuovo_id;
    if v_riga.prezzo_congelato is not null then
      insert into movimenti_collezione
        (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
      values
        (v_riga.proprietario_id, 'vendita_scambio', 'sealed', v_prodotto.id, coalesce(v_snap->>'nome', '—'),
         -v_riga.quantita_richiesta, v_riga.prezzo_congelato, -(v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc'),
        (v_riga.richiedente_id, 'vendita_scambio', 'sealed', v_nuovo_id, coalesce(v_snap->>'nome', '—'),
         v_riga.quantita_richiesta, v_riga.prezzo_congelato, (v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc');
    end if;

  else
    raise exception '%: l''oggetto non esiste più', coalesce(v_snap->>'nome', 'un oggetto');
  end if;

  update richieste_scambio_righe set stato_riga = 'conclusa', location_scelta = '?', aggiornato_il = now() where id = p_riga_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._sealed_integrita_pulisci()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  -- sql/150: integrità cambiata → minimo e origine del prezzo valgono dal prossimo controllo
  new.prezzo_minimo_cm := null;
  new.prezzo_da_integrita := null;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._shop_attiva_esclusivo(p_owner uuid, p_articolo uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_gruppo text;
begin
    select public._shop_gruppo(categoria, stile) into v_gruppo from shop_articoli where id = p_articolo;
    update shop_possessi sp set attivo = false
      from shop_articoli a
     where a.id = sp.articolo_id and sp.owner_id = p_owner and sp.articolo_id <> p_articolo
       and sp.attivo and public._shop_gruppo(a.categoria, a.stile) = v_gruppo;
    update shop_possessi set attivo = true where owner_id = p_owner and articolo_id = p_articolo;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._shop_gruppo(p_categoria text, p_stile jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    select case when p_categoria = 'retro' then 'retro:' || coalesce(p_stile->>'retro', 'altro') else p_categoria end;
$function$
;

CREATE OR REPLACE FUNCTION public._user_media_approva_solo_admin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    -- l'admin, le sue funzioni e l'SQL Editor scrivono quello che vogliono
    if auth.uid() is null or public.is_admin() then
        return new;
    end if;
    -- uno sfondo predefinito del sito vale subito
    if new.source = 'default' and exists (select 1 from storage.objects o
                                           where o.bucket_id = 'default-assets' and o.name = new.storage_path) then
        return new;
    end if;
    -- stessa foto e stesso stato (per esempio le posizioni sul retro della carta): la revisione resta quella dell'admin
    if tg_op = 'UPDATE' and (new.source, new.storage_path, new.status) = (old.source, old.storage_path, old.status) then
        new.admin_note := old.admin_note;
        new.reviewed_at := old.reviewed_at;
        new.reviewed_by := old.reviewed_by;
        return new;
    end if;
    new.status := 'pending';
    new.admin_note := null;
    new.reviewed_at := null;
    new.reviewed_by := null;
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.accetta_riga_richiesta(p_riga_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga record;
    v_offerta integer;
    v_gia_accettato integer;
begin
    perform _scadi_richieste_ospite(); -- sql/88: una richiesta ospite scaduta non si accetta più
    select * into v_riga from richieste_scambio_righe where id = p_riga_id;
    if v_riga is null then raise exception 'Riga non trovata'; end if;
    if exists (select 1 from richieste_scambio p where p.id = v_riga.richiesta_id and p.tipo = 'proposta') then raise exception 'Fa parte di una proposta di scambio: si gestisce dalla proposta'; end if; -- sql/154
    if v_riga.proprietario_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
    if v_riga.stato_riga <> 'in_attesa' then raise exception 'Questa riga non è più in attesa'; end if;

    if v_riga.carta_id is not null then
        select bc.quantita_offerta into v_offerta
        from binder_carte bc
        join binders b on b.id = bc.binder_id
        where b.owner_id = v_riga.proprietario_id and b.tipo = 'scambio' and bc.carta_id = v_riga.carta_id
        for update;
    else
        select sp.quantita_offerta into v_offerta
        from scaffale_prodotti sp
        join scaffali s on s.id = sp.scaffale_id
        where s.owner_id = v_riga.proprietario_id and s.tipo = 'scambio' and sp.prodotto_id = v_riga.prodotto_sealed_id
        for update;
    end if;
    if v_offerta is null then raise exception 'Oggetto non più offerto in Scambio'; end if;

    select coalesce(sum(quantita_richiesta), 0) into v_gia_accettato
    from richieste_scambio_righe
    where stato_riga = 'accettata'
      and id <> p_riga_id
      and ((carta_id is not null and carta_id = v_riga.carta_id) or (prodotto_sealed_id is not null and prodotto_sealed_id = v_riga.prodotto_sealed_id));

    if v_gia_accettato + v_riga.quantita_richiesta > v_offerta then
        raise exception 'Quantità non più disponibile — altre richieste hanno già impegnato l''offerta';
    end if;

    update richieste_scambio_righe set stato_riga = 'accettata', aggiornato_il = now() where id = p_riga_id;

    if v_riga.richiedente_id is not null then -- sql/88: ospite = nessun log
        insert into activity_log (user_id, source, action, details)
        values (v_riga.richiedente_id, 'sito', 'riga_scambio_accettata', jsonb_build_object('riga_id', p_riga_id));
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_ban_user(p_target uuid, p_until timestamp with time zone, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;

  update public.profiles set banned_until = p_until, ban_reason = p_reason where id = p_target;
  delete from auth.refresh_tokens where user_id = p_target::text;
  delete from auth.sessions where user_id = p_target;

  perform public.log_admin_action('ban', p_target, jsonb_build_object('until', p_until, 'reason', p_reason));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_contesto_richiesta(p_request_id uuid)
 RETURNS TABLE(prima text, dopo text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_req record;
begin
    if not public.is_admin() then
        raise exception 'Non autorizzato';
    end if;
    select * into v_req from public.pending_requests where id = p_request_id;
    if v_req is null then return; end if;
    if v_req.type = 'binder_nome' then
        return query select b.nome, b.nome_proposto from public.binders b
                     where b.id = (v_req.payload->>'binder_id')::uuid;
    elsif v_req.type = 'scaffale_nome' then
        return query select s.nome, s.nome_proposto from public.scaffali s
                     where s.id = (v_req.payload->>'scaffale_id')::uuid;
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_hard_delete_user(p_target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;
  if p_target = auth.uid() then
    raise exception 'Non puoi eliminare il tuo stesso account';
  end if;
  perform public.log_admin_action('hard_delete', p_target, null);

  -- 1. Scambi (le righe cadono in cascata dalla richiesta; poi gli avanzi)
  delete from public.richieste_scambio where proprietario_id = p_target or richiedente_id = p_target;
  delete from public.richieste_scambio_righe where proprietario_id = p_target or richiedente_id = p_target;

  -- 2. Dati propri (colonne NOT NULL) — figli prima dei padri
  delete from public.binder_carte where owner_id = p_target;
  delete from public.scaffale_prodotti where owner_id = p_target;
  delete from public.foto_carte where owner_id = p_target;
  delete from public.user_media where user_id = p_target;
  delete from public.carte where owner_id = p_target;
  delete from public.prodotti_sealed where owner_id = p_target;
  delete from public.wishlist where owner_id = p_target;
  delete from public.wishlist_sealed where owner_id = p_target;
  delete from public.location where owner_id = p_target;
  delete from public.preferenze_utente where owner_id = p_target;
  delete from public.missioni_completate where owner_id = p_target;
  delete from public.traguardi_riscossi where owner_id = p_target;
  delete from public.inventario_ricompense where owner_id = p_target;
  delete from public.bustina_carte_possedute where owner_id = p_target;
  delete from public.achievement_sbloccati where owner_id = p_target;
  delete from public.segnalazioni_bug where owner_id = p_target;
  delete from public.activity_log where user_id = p_target;
  delete from public.worker_presenza where user_id = p_target;
  delete from public.coda_lavoro where creato_da = p_target;

  -- 3. Tracce su righe altrui (colonne nullable) — la riga resta
  update public.admin_audit_log set admin_id = null where admin_id = p_target;
  update public.chat_restrizioni_utente set impostato_da = null where impostato_da = p_target;
  update public.coda_lavoro set claimed_by = null where claimed_by = p_target;
  update public.ordini set creato_da = null where creato_da = p_target;
  update public.ordini set preso_in_carico_da = null where preso_in_carico_da = p_target;
  update public.pending_requests set user_id = null where user_id = p_target;
  update public.pending_requests set reviewed_by = null where reviewed_by = p_target;
  update public.user_media set reviewed_by = null where reviewed_by = p_target;
  update public.work_in_progress set attivato_da = null where attivato_da = p_target;

  -- 4. Profilo e utente (il resto va in cascata)
  delete from public.profiles where id = p_target;
  delete from auth.users where id = p_target;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_process_pending_request(p_request_id uuid, p_decisione text, p_payload jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_req record;
  v_nuovo_username text;
  v_nuova_email text;
  v_media_id uuid;
  v_conflitti int;
  v_binder_id uuid; -- 21_binder_nome_con_approvazione.sql
  v_scaffale_id uuid; -- 41_fase1_3_scaffali.sql
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;
  if p_decisione not in ('approved', 'rejected') then
    raise exception 'Decisione non valida';
  end if;
  select * into v_req from public.pending_requests where id = p_request_id;
  if v_req is null then
    raise exception 'Richiesta non trovata';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Richiesta già gestita in precedenza';
  end if;
  if p_decisione = 'approved' then
    if v_req.type = 'password_reset' then
      if p_payload is null or length(coalesce(p_payload->>'new_password', '')) < 6 then
        raise exception 'Password mancante o troppo corta';
      end if;
      update auth.users
      set encrypted_password = extensions.crypt(p_payload->>'new_password', extensions.gen_salt('bf')),
          updated_at = now()
      where id = v_req.user_id;
      delete from auth.refresh_tokens where user_id = v_req.user_id::text;
      delete from auth.sessions where user_id = v_req.user_id;
    elsif v_req.type = 'username_change' then
      v_nuovo_username := trim(v_req.payload->>'nuovo_username');
      if v_nuovo_username is null or length(v_nuovo_username) < 3 then
        raise exception 'Nuovo username mancante o troppo corto nella richiesta';
      end if;
      -- AMBIENTE DI TEST (sql/110, 2026-10-15): account @test.local, come il
      -- completamento del nome in sito ed estensione. In produzione:
      -- '@cardsyncpro.local' (sql/110_..._ROLLBACK.sql).
      v_nuova_email := lower(v_nuovo_username) || '@bindex.it';
      select count(*) into v_conflitti
      from public.profiles
      where lower(username) = lower(v_nuovo_username) and id <> v_req.user_id;
      if v_conflitti > 0 then
        raise exception 'Username già in uso da un altro account';
      end if;
      select count(*) into v_conflitti
      from auth.users
      where email = v_nuova_email and id <> v_req.user_id;
      if v_conflitti > 0 then
        raise exception 'Username già in uso da un altro account (conflitto email interna)';
      end if;
      update public.profiles set username = v_nuovo_username where id = v_req.user_id;
      update auth.users set email = v_nuova_email, updated_at = now() where id = v_req.user_id;
      delete from auth.refresh_tokens where user_id = v_req.user_id::text;
      delete from auth.sessions where user_id = v_req.user_id;
    elsif v_req.type = 'photo_upload' then
      v_media_id := (v_req.payload->>'media_id')::uuid;
      if v_media_id is null then
        raise exception 'Riferimento foto mancante nella richiesta';
      end if;
      update public.user_media
      set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid()
      where id = v_media_id;
    elsif v_req.type = 'binder_nome' then
      v_binder_id := (v_req.payload->>'binder_id')::uuid;
      if v_binder_id is null then
        raise exception 'Riferimento binder mancante nella richiesta';
      end if;
      -- 65b_admin_process_binder_nome_context.sql: flag locale alla
      -- transazione che autorizza QUESTO update di binders.nome (trigger
      -- trg_binders_blocca_rinomina_diretta, sql/26). Era andato perso
      -- quando la funzione è stata ripubblicata da sql/41.
      perform set_config('cardsync.admin_context', 'true', true);
      update public.binders
      set nome = nome_proposto, nome_stato = 'approved', nome_admin_note = null
      where id = v_binder_id and nome_stato = 'pending';
    elsif v_req.type = 'scaffale_nome' then
      -- 41_fase1_3_scaffali.sql: stessa identica logica di 'binder_nome'
      -- sopra, solo tabella diversa.
      v_scaffale_id := (v_req.payload->>'scaffale_id')::uuid;
      if v_scaffale_id is null then
        raise exception 'Riferimento scaffale mancante nella richiesta';
      end if;
      update public.scaffali
      set nome = nome_proposto, nome_stato = 'approved', nome_admin_note = null
      where id = v_scaffale_id and nome_stato = 'pending';
    else
      null;
    end if;
  else
    if v_req.type = 'photo_upload' then
      v_media_id := (v_req.payload->>'media_id')::uuid;
      if v_media_id is not null then
        update public.user_media
        set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(),
            admin_note = p_payload->>'nota'
        where id = v_media_id;
      end if;
    elsif v_req.type = 'binder_nome' then
      v_binder_id := (v_req.payload->>'binder_id')::uuid;
      if v_binder_id is not null then
        update public.binders
        set nome_stato = 'rejected', nome_admin_note = p_payload->>'nota'
        where id = v_binder_id and nome_stato = 'pending';
      end if;
    elsif v_req.type = 'scaffale_nome' then
      -- 41_fase1_3_scaffali.sql: mirror del ramo binder_nome sopra.
      v_scaffale_id := (v_req.payload->>'scaffale_id')::uuid;
      if v_scaffale_id is not null then
        update public.scaffali
        set nome_stato = 'rejected', nome_admin_note = p_payload->>'nota'
        where id = v_scaffale_id and nome_stato = 'pending';
      end if;
    end if;
  end if;
  update public.pending_requests
  set status = p_decisione, reviewed_at = now(), reviewed_by = auth.uid(),
      admin_note = coalesce(p_payload->>'nota', admin_note)
  where id = p_request_id;
  perform public.log_admin_action(
    case when p_decisione = 'approved' then 'request_approved' else 'request_rejected' end,
    v_req.user_id,
    jsonb_build_object('request_id', p_request_id, 'type', v_req.type)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_reset_password(p_target uuid, p_new_password text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;
  if length(p_new_password) < 6 then
    raise exception 'Password troppo corta';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  where id = p_target;

  delete from auth.refresh_tokens where user_id = p_target::text;
  delete from auth.sessions where user_id = p_target;

  perform public.log_admin_action('reset_password', p_target, null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_restore_user(p_target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;

  update public.profiles set deleted_at = null where id = p_target;
  perform public.log_admin_action('restore', p_target, null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_revoke_sessions(p_target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;

  delete from auth.refresh_tokens where user_id = p_target::text;
  delete from auth.sessions where user_id = p_target;

  perform public.log_admin_action('revoke_sessions', p_target, null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_soft_delete_user(p_target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;

  update public.profiles set deleted_at = now() where id = p_target;
  delete from auth.refresh_tokens where user_id = p_target::text;
  delete from auth.sessions where user_id = p_target;

  perform public.log_admin_action('soft_delete', p_target, null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_unban_user(p_target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;

  update public.profiles set banned_until = null, ban_reason = null where id = p_target;
  perform public.log_admin_action('unban', p_target, null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_integrita_controllo_sealed(p_id uuid, p_minimo numeric, p_da_integrita boolean, p_riga_coda_id bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_ok boolean := false;
begin
  -- sql/150: prezzo dei sealed secondo l'integrità (estensione 5.77).
  if v_uid is null then
    return;
  end if;
  if p_minimo is not null and (p_minimo < 0 or p_minimo > 1000000) then
    raise exception 'MINIMO_NON_VALIDO';
  end if;

  if p_riga_coda_id is null then
    -- controllo prezzi: stessa regola di aggiorna_prezzo_controllo_gruppo_sealed
    select true into v_ok
      from prodotti_sealed
     where id = p_id
       and stato = 'collezione'
       and (claimed_by = v_uid or owner_id = v_uid);
  else
    -- coda: il prodotto creato da completa_riga_coda_carte per quella riga (stessa transazione)
    select true into v_ok
      from coda_lavoro q
      join prodotti_sealed s on s.id = p_id
     where q.id = p_riga_coda_id
       and q.stato = 'completato'
       and (q.creato_da = v_uid or q.claimed_by = v_uid)
       and s.owner_id = q.creato_da
       and s.stato = 'collezione'
       and s.created_at between q.completato_il - interval '1 minute' and q.completato_il + interval '1 minute';
  end if;

  if not coalesce(v_ok, false) then
    return;
  end if;

  update prodotti_sealed
     set prezzo_minimo_cm = case when p_minimo is null then null else round(p_minimo, 2) end,
         prezzo_da_integrita = p_da_integrita
   where id = p_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_nota_controllo_gruppo(p_id uuid, p_nota text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- sql/111 (punto 27): la diagnosi va in esito_controllo, mai in note; solo
  -- su carte prenotate da chi chiama o proprie.
  -- sql/113: nota null = prezzo trovato → esito e data tolti insieme.
  update carte
  set esito_controllo = p_nota,
      esito_controllo_il = case when p_nota is null then null else now() end
  where id = p_id
    and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_prezzo_controllo_gruppo(p_id uuid, p_prezzo numeric, p_immagine text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_owner_id uuid;
  v_nome text;
  v_prezzo_vecchio numeric;
  v_qty integer;
begin
  -- sql/111 (punto 27b): solo carte prenotate da chi chiama o proprie.
  select owner_id, nome, prezzo, qty into v_owner_id, v_nome, v_prezzo_vecchio, v_qty
  from carte
  where id = p_id and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());

  if v_owner_id is null then
    return; -- carta non trovata, non in collezione, o non prenotata da chi chiama
  end if;

  update carte
  set prezzo = p_prezzo,
      ultimo_controllo = now(),
      immagine = coalesce(p_immagine, immagine),
      -- sql/111: prezzo nuovo trovato → la diagnosi precedente non vale più
      esito_controllo = case when prezzo is distinct from p_prezzo then null else esito_controllo end,
      esito_controllo_il = case when prezzo is distinct from p_prezzo then null else esito_controllo_il end
  where id = p_id
    and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());

  if v_prezzo_vecchio is distinct from p_prezzo then
    insert into public.movimenti_collezione
        (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
    values
        (v_owner_id, 'prezzo_automatico', 'carta', p_id, v_nome, null, p_prezzo,
         (p_prezzo - coalesce(v_prezzo_vecchio, p_prezzo)) * coalesce(v_qty, 1), 'estensione');
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_prezzo_controllo_gruppo_sealed(p_id uuid, p_prezzo numeric, p_immagine text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_owner_id uuid;
  v_nome text;
  v_prezzo_cardmarket_vecchio numeric;
begin
  -- sql/111 (punto 27b): solo prodotti prenotati da chi chiama o propri.
  select owner_id, nome, prezzo_cardmarket into v_owner_id, v_nome, v_prezzo_cardmarket_vecchio
  from prodotti_sealed
  where id = p_id and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());

  if v_owner_id is null then
    return;
  end if;

  update prodotti_sealed
  set prezzo_cardmarket = p_prezzo,
      ultimo_controllo = now(),
      immagine = coalesce(p_immagine, immagine)
  where id = p_id
    and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());

  if v_prezzo_cardmarket_vecchio is distinct from p_prezzo then
    -- valore_delta SEMPRE null qui — vedi header del file: prezzo_cardmarket
    -- non è il campo che conta per il valore dichiarato della collezione.
    insert into public.movimenti_collezione
        (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
    values
        (v_owner_id, 'prezzo_automatico', 'sealed', p_id, v_nome, null, p_prezzo, null, 'estensione');
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_prezzo_controllo_gruppo_wishlist(p_id uuid, p_prezzo numeric, p_immagine text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return;
  end if;
  update wishlist
     set prezzo = p_prezzo,
         ultimo_controllo = now(),
         immagine = coalesce(p_immagine, immagine)
   where id = p_id
     and (claimed_by = auth.uid() or owner_id = auth.uid());
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_sigillata_controllo(p_id uuid, p_minimo numeric, p_da_sigillata boolean, p_riga_coda_id bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_ok boolean := false;
begin
  -- sql/148: prezzo delle carte sigillate (estensione 5.76).
  if v_uid is null then
    return;
  end if;
  if p_minimo is not null and (p_minimo < 0 or p_minimo > 1000000) then
    raise exception 'MINIMO_NON_VALIDO';
  end if;

  if p_riga_coda_id is null then
    -- controllo prezzi: stessa regola di aggiorna_prezzo_controllo_gruppo
    select true into v_ok
      from carte
     where id = p_id
       and stato = 'collezione'
       and sigillata_originale
       and (claimed_by = v_uid or owner_id = v_uid);
  else
    -- coda: la carta creata da completa_riga_coda_carte per quella riga (stessa transazione:
    -- created_at e completato_il coincidono), completata da chi chiama
    select true into v_ok
      from coda_lavoro q
      join carte c on c.id = p_id
     where q.id = p_riga_coda_id
       and q.stato = 'completato'
       and (q.creato_da = v_uid or q.claimed_by = v_uid)
       and c.owner_id = q.creato_da
       and c.stato = 'collezione'
       and c.sigillata_originale
       and c.created_at between q.completato_il - interval '1 minute' and q.completato_il + interval '1 minute';
  end if;

  if not coalesce(v_ok, false) then
    return;
  end if;

  update carte
     set prezzo_minimo_cm = case when p_minimo is null then null else round(p_minimo, 2) end,
         prezzo_da_sigillata = p_da_sigillata
   where id = p_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_url_controllo_gruppo(p_id uuid, p_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if not (p_url is null or p_url in ('', '#') or (p_url ~ '^https://(www\.)?cardmarket\.com/' and p_url !~ '[[:space:]"<>'']')) then
        raise exception 'Link non valido: e'' ammesso solo un indirizzo https://www.cardmarket.com/';
    end if;
    -- sql/111 (punto 27b): solo carte prenotate da chi chiama o proprie.
    update carte
    set url = p_url
    where id = p_id
      and stato = 'collezione'
      and (claimed_by = auth.uid() or owner_id = auth.uid());
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_url_controllo_gruppo_sealed(p_id uuid, p_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if not (p_url is null or p_url in ('', '#') or (p_url ~ '^https://(www\.)?cardmarket\.com/' and p_url !~ '[[:space:]"<>'']')) then
        raise exception 'Link non valido: e'' ammesso solo un indirizzo https://www.cardmarket.com/';
    end if;
    -- sql/111 (punto 27b): solo prodotti prenotati da chi chiama o propri.
    update prodotti_sealed
    set url = p_url
    where id = p_id
      and stato = 'collezione'
      and (claimed_by = auth.uid() or owner_id = auth.uid());
end;
$function$
;

CREATE OR REPLACE FUNCTION public.aggiorna_url_controllo_gruppo_wishlist(p_id uuid, p_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return;
  end if;
  if not (p_url is null or p_url in ('', '#') or (p_url ~ '^https://(www\.)?cardmarket\.com/' and p_url !~ '[[:space:]"<>'']')) then
    raise exception 'Link non valido: e'' ammesso solo un indirizzo https://www.cardmarket.com/';
  end if;
  update wishlist
     set url = p_url
   where id = p_id
     and (claimed_by = auth.uid() or owner_id = auth.uid());
end;
$function$
;

CREATE OR REPLACE FUNCTION public.annulla_ordine(p_ordine_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NON_AUTENTICATO';
  end if;

  update ordini
     set stato = 'annullato',
         completato_il = now()
   where id = p_ordine_id
     and creato_da = v_uid
     and stato in ('pending', 'in_corso');

  if not found then
    raise exception 'ORDINE_NON_ANNULLABILE';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.annulla_proposta(p_richiesta_id uuid, p_motivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_p record;
  v_motivo text := nullif(p_motivo, '');
begin
  if v_io is null then raise exception 'Non autenticato'; end if;
  select * into v_p from richieste_scambio where id = p_richiesta_id for update;
  if v_p is null or v_p.tipo <> 'proposta' or v_io not in (v_p.richiedente_id, v_p.proprietario_id) then
    raise exception 'Proposta non trovata';
  end if;
  if v_p.stato_proposta = 'in_attesa' then
    if v_io <> v_p.richiedente_id then raise exception 'Una proposta ricevuta si rifiuta'; end if;
    v_motivo := coalesce(v_motivo, 'ho_cambiato_idea');
  elsif v_p.stato_proposta = 'accettata' then
    if v_motivo is null then raise exception 'Scegli un motivo'; end if;
  else
    raise exception 'La proposta è già chiusa';
  end if;
  if v_motivo not in ('ho_cambiato_idea', 'non_piu_disponibile', 'accordo_non_concluso', 'errore_prenotazione', 'sostituito_altro_accordo') then
    raise exception 'Motivo non valido';
  end if;

  update richieste_scambio_righe set stato_riga = 'annullata', motivo_chiusura = v_motivo, aggiornato_il = now()
   where richiesta_id = p_richiesta_id and stato_riga in ('in_attesa', 'accettata');
  update richieste_scambio
     set stato_proposta = 'annullata', stato = 'chiusa', motivo_chiusura = v_motivo, chiusa_da = v_io, aggiornato_il = now()
   where id = p_richiesta_id;
  insert into activity_log (user_id, source, action, details)
  values (case when v_io = v_p.richiedente_id then v_p.proprietario_id else v_p.richiedente_id end,
          'sito', 'proposta_scambio_annullata', jsonb_build_object('richiesta_id', p_richiesta_id, 'motivo', v_motivo, 'da', v_io));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.annulla_riga_richiesta(p_riga_id uuid, p_motivo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga record;
    v_altra_parte uuid;
begin
    select * into v_riga from richieste_scambio_righe where id = p_riga_id;
    if v_riga is null then raise exception 'Riga non trovata'; end if;
    if exists (select 1 from richieste_scambio p where p.id = v_riga.richiesta_id and p.tipo = 'proposta') then raise exception 'Fa parte di una proposta di scambio: si gestisce dalla proposta'; end if; -- sql/154
    -- sql/88: "is distinct from" (con richiedente NULL il vecchio "<>" lasciava passare chiunque)
    if auth.uid() is null or (auth.uid() is distinct from v_riga.richiedente_id and auth.uid() is distinct from v_riga.proprietario_id) then
        raise exception 'Non autorizzato';
    end if;
    if v_riga.stato_riga not in ('in_attesa', 'accettata') then
        raise exception 'Questa riga non può più essere annullata';
    end if;

    update richieste_scambio_righe
    set stato_riga = 'annullata', motivo_chiusura = p_motivo, aggiornato_il = now()
    where id = p_riga_id;

    v_altra_parte := case when auth.uid() = v_riga.richiedente_id then v_riga.proprietario_id else v_riga.richiedente_id end;
    if v_altra_parte is not null then -- sql/88
        insert into activity_log (user_id, source, action, details)
        values (v_altra_parte, 'sito', 'riga_scambio_annullata', jsonb_build_object('riga_id', p_riga_id, 'motivo', p_motivo, 'da', auth.uid()));
    end if;
    perform _pulisci_dati_ospite(v_riga.richiesta_id); -- sql/88
end;
$function$
;

CREATE OR REPLACE FUNCTION public.apri_bustina(p_rarita_forzata text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_uid          uuid := auth.uid();
    v_oggi         date := (now() AT TIME ZONE 'Europe/Rome')::date;
    v_ultimo       date;
    v_aperte       integer;
    v_mesi         integer;
    v_fonte        text;
    v_guadagnate   integer;
    v_slot         smallint;
    v_tot_peso     integer;
    v_roll         integer;
    v_rarita       text;
    v_carta        record;
    v_esistente    integer;
    v_doppione     boolean;
    v_polvere      integer;
    v_polvere_tot  integer := 0;
    v_carte        jsonb   := '[]'::jsonb;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Utente non autenticato';
    END IF;

    -- ── NUOVO: controllo forzatura rarita', solo admin ──────────────────
    IF p_rarita_forzata IS NOT NULL AND NOT is_admin() THEN
        RAISE EXCEPTION 'Invece di barare, vieni a lavorare per noi: sei evidentemente troppo bravo per perdere tempo con la console. — Giovanni';
    END IF;

    -- FOR UPDATE: blocca la riga del profilo per tutta la transazione. Senza,
    -- due clic ravvicinati (o due schede aperte) potrebbero leggere entrambi
    -- "giornaliera disponibile" e consumarla due volte.
    SELECT bustina_giornaliera_ultimo_giorno, bustine_aperte, mesi_completati
      INTO v_ultimo, v_aperte, v_mesi
    FROM profiles WHERE id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profilo non trovato per l''utente %', v_uid;
    END IF;

    -- ── Quale bustina consumo ───────────────────────────────────────────
    IF v_ultimo IS NULL OR v_ultimo < v_oggi THEN
        v_fonte := 'giornaliera';

        UPDATE profiles
           SET bustina_giornaliera_ultimo_giorno = v_oggi
         WHERE id = v_uid;

        -- Storico: UNA riga con quantita=0. Traccia l'apertura con data e ora
        -- senza toccare il saldo, che somma le quantita'.
        INSERT INTO inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
        VALUES (v_uid, 'bustina', 'giornaliera', 0);
    ELSE
        v_fonte := 'guadagnata';

        SELECT COALESCE(SUM(quantita), 0) INTO v_guadagnate
        FROM inventario_ricompense
        WHERE owner_id = v_uid AND tipo = 'bustina';

        IF v_guadagnate < 1 THEN
            RAISE EXCEPTION 'Nessuna bustina disponibile';
        END IF;

        INSERT INTO inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
        VALUES (v_uid, 'bustina', 'guadagnata', -1);
    END IF;

    -- ── Contatore cutscene: 1..30, poi riparte e conta un mese ──────────
    -- Incrementato PRIMA di scegliere la cutscene: la primissima apertura
    -- in assoluto vale 1 e mostra giorno1.
    v_aperte := v_aperte + 1;
    IF v_aperte > 30 THEN
        v_aperte := 1;
        v_mesi   := v_mesi + 1;
    END IF;
    UPDATE profiles SET bustine_aperte = v_aperte, mesi_completati = v_mesi
     WHERE id = v_uid;

    -- ── Sorteggio dei 4 slot ────────────────────────────────────────────
    FOR v_slot IN 1..4 LOOP

        -- ── NUOVO: slot 4 forzato, solo se ammesso dal controllo sopra ──
        -- Slot 1-3 NON sono mai forzabili di proposito: il bottone serve a
        -- vedere la carta voluta, non a fabbricare bustine finte ovunque.
        IF v_slot = 4 AND p_rarita_forzata IS NOT NULL THEN
            v_rarita := p_rarita_forzata;

            IF NOT EXISTS (
                SELECT 1 FROM bustina_probabilita
                WHERE slot = v_slot AND rarita = v_rarita
            ) THEN
                RAISE EXCEPTION 'Rarita'' "%" non valida per lo slot %', v_rarita, v_slot;
            END IF;
        ELSE
            -- Rarita': estrazione pesata sul totale dei pesi dello slot. I pesi
            -- non devono sommare a 100 — vedi commento su bustina_probabilita.
            SELECT COALESCE(SUM(peso), 0) INTO v_tot_peso
            FROM bustina_probabilita WHERE slot = v_slot;

            IF v_tot_peso <= 0 THEN
                RAISE EXCEPTION 'Slot % senza probabilita'' configurate', v_slot;
            END IF;

            v_roll := floor(random() * v_tot_peso)::integer + 1;   -- 1..v_tot_peso

            SELECT t.rarita INTO v_rarita FROM (
                SELECT rarita,
                       SUM(peso) OVER (ORDER BY rarita ROWS UNBOUNDED PRECEDING) AS cum
                FROM bustina_probabilita WHERE slot = v_slot
            ) t
            WHERE t.cum >= v_roll
            ORDER BY t.cum
            LIMIT 1;
        END IF;

        -- Carta: una a caso fra le attive di quella rarita'.
        -- NESSUN ripiego su altre rarita' (decisione: "non sara' mai vuota").
        -- Se capita e' un errore di configurazione e deve farsi sentire
        -- subito, non travestirsi da bustina sfortunata. L'eccezione annulla
        -- l'intera transazione: la bustina NON risulta consumata.
        SELECT carta_id, rarita, nome, nome_file INTO v_carta
        FROM bustina_catalogo
        WHERE rarita = v_rarita AND attiva
        ORDER BY random()
        LIMIT 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Nessuna carta attiva per la rarita'' "%" (slot %). Apertura annullata.', v_rarita, v_slot;
        END IF;

        -- Nuova o doppione? Una carta gia' uscita in QUESTA stessa bustina
        -- risulta correttamente doppione: la riga e' stata appena inserita
        -- dal giro precedente del ciclo.
        UPDATE bustina_carte_possedute
           SET quantita = quantita + 1
         WHERE owner_id = v_uid AND carta_id = v_carta.carta_id;

        GET DIAGNOSTICS v_esistente = ROW_COUNT;
        v_doppione := (v_esistente > 0);

        IF v_doppione THEN
            SELECT polvere INTO v_polvere
            FROM bustina_polvere_doppione WHERE rarita = v_carta.rarita;
            v_polvere     := COALESCE(v_polvere, 0);
            v_polvere_tot := v_polvere_tot + v_polvere;
        ELSE
            v_polvere := 0;
            INSERT INTO bustina_carte_possedute (owner_id, carta_id, quantita)
            VALUES (v_uid, v_carta.carta_id, 1);
        END IF;

        v_carte := v_carte || jsonb_build_object(
            'slot',      v_slot,
            'carta_id',  v_carta.carta_id,
            'rarita',    v_carta.rarita,
            'nome',      v_carta.nome,
            'nome_file', v_carta.nome_file,
            'doppione',  v_doppione,
            'polvere',   v_polvere
        );
    END LOOP;

    -- ── Polvere: UNA riga aggregata per bustina ─────────────────────────
    IF v_polvere_tot > 0 THEN
        INSERT INTO inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
        VALUES (v_uid, 'polvere', 'doppione', v_polvere_tot);
    END IF;

    RETURN jsonb_build_object(
        'fonte',           v_fonte,        -- 'giornaliera' | 'guadagnata'
        'carte',           v_carte,        -- 4 oggetti, in ordine di slot
        'polvere_totale',  v_polvere_tot,
        'cutscene_giorno', v_aperte,       -- 1..30, per cutscenes/giorno{N}.json
        'mesi_completati', v_mesi
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.blocca_ospite(p_richiesta_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_rs record;
begin
    select * into v_rs from richieste_scambio where id = p_richiesta_id;
    if v_rs is null or v_rs.proprietario_id is distinct from auth.uid() then raise exception 'Richiesta non trovata'; end if;
    if v_rs.codice_rq is null then raise exception 'Non è una richiesta di un ospite'; end if;

    if v_rs.ospite_dispositivo is not null then
        insert into blocchi_ospiti (proprietario_id, dispositivo) values (v_rs.proprietario_id, v_rs.ospite_dispositivo)
        on conflict do nothing;
        update richieste_scambio_righe r
        set stato_riga = 'annullata', motivo_chiusura = 'bloccato', aggiornato_il = now()
        from richieste_scambio rs
        where rs.id = r.richiesta_id and rs.proprietario_id = v_rs.proprietario_id
          and rs.ospite_dispositivo = v_rs.ospite_dispositivo
          and r.stato_riga in ('in_attesa', 'accettata');
    else
        update richieste_scambio_righe
        set stato_riga = 'annullata', motivo_chiusura = 'bloccato', aggiornato_il = now()
        where richiesta_id = p_richiesta_id and stato_riga in ('in_attesa', 'accettata');
    end if;
    perform _pulisci_dati_ospite(null);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.blocca_utente(p_bloccato_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if auth.uid() is null then raise exception 'Non autenticato'; end if;
    if auth.uid() = p_bloccato_id then raise exception 'Non puoi bloccare te stesso'; end if;
    insert into blocchi_chat (blocca_id, bloccato_id) values (auth.uid(), p_bloccato_id)
    on conflict do nothing;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bustine_stato()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_uid           uuid := auth.uid();
    v_oggi          date := (now() AT TIME ZONE 'Europe/Rome')::date;
    v_ultimo        date;
    v_disponibile   boolean;
    v_guadagnate    integer;
    v_ap_giorn      integer;
    v_ap_guad       integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Utente non autenticato';
    END IF;

    SELECT bustina_giornaliera_ultimo_giorno INTO v_ultimo
    FROM profiles WHERE id = v_uid;

    v_disponibile := (v_ultimo IS NULL OR v_ultimo < v_oggi);

    -- Saldo delle 'guadagnata': le coppie +1/-1 della giornaliera si
    -- annullano da sole, quindi questa somma resta il saldo corretto senza
    -- bisogno di escluderle.
    SELECT COALESCE(SUM(quantita), 0) INTO v_guadagnate
    FROM inventario_ricompense
    WHERE owner_id = v_uid AND tipo = 'bustina';

    -- Giornaliere: una riga con quantita=0 per apertura. Si CONTANO le righe,
    -- non si sommano: la somma darebbe sempre zero, che e' precisamente il
    -- motivo per cui queste righe non sporcano il saldo.
    SELECT COUNT(*) INTO v_ap_giorn
    FROM inventario_ricompense
    WHERE owner_id = v_uid AND tipo = 'bustina'
      AND quantita = 0 AND riferimento_id = 'giornaliera';

    -- Guadagnate: righe negative, qui la somma serve davvero. -SUM e non
    -- COUNT(*): regge anche se un domani una riga di consumo valesse piu' di 1.
    SELECT COALESCE(-SUM(quantita), 0) INTO v_ap_guad
    FROM inventario_ricompense
    WHERE owner_id = v_uid AND tipo = 'bustina'
      AND quantita < 0 AND riferimento_id = 'guadagnata';

    RETURN jsonb_build_object(
        'giornaliera_disponibile', v_disponibile,
        'saldo_guadagnate',        v_guadagnate,
        'saldo_totale',            v_guadagnate + (CASE WHEN v_disponibile THEN 1 ELSE 0 END),
        'aperte_giornaliere',      v_ap_giorn,
        'aperte_guadagnate',       v_ap_guad,
        'aperte_totali',           v_ap_giorn + v_ap_guad
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_cerca(p_nome text DEFAULT NULL::text, p_numero integer DEFAULT NULL::integer, p_sigle text[] DEFAULT NULL::text[], p_lingue text[] DEFAULT NULL::text[], p_totale integer DEFAULT NULL::integer, p_limite integer DEFAULT 12, p_serie text DEFAULT NULL::text)
 RETURNS TABLE(sigla text, numero integer, variante text, nome text, immagine text, cardmarket_id bigint, cardmarket_url text, set_nome text, lingua text, data_uscita date, carte_base integer, base boolean, versioni integer, trovate bigint, codice text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    with pulito as (
        select nullif(btrim(regexp_replace(
                   translate(lower(coalesce(p_nome, '')), 'àáâäèéêëìíîïòóôöùúûü%_\', 'aaaaeeeeiiiioooouuuu'),
                   '\s+', ' ', 'g')), '') as nome_norm
    ),
    par as (
        select p.nome_norm,
               (select array_agg('%' || w || '%') from unnest(string_to_array(p.nome_norm, ' ')) as w where w <> '') as modelli
        from pulito p
    ),
    righe as (
        select c.sigla, c.numero, c.variante, c.nome, c.immagine, c.cardmarket_id, c.cardmarket_url, c.codice,
               e.nome as set_nome, e.lingua, e.data_uscita, e.carte_base,
               translate(lower(coalesce(c.nome, '')), 'àáâäèéêëìíîïòóôöùúûü', 'aaaaeeeeiiiioooouuuu') as nome_norm,
               -- nome + nome inglese preso dall'indirizzo Cardmarket ("Prime-Catcher-V1-WCD25157" → "prime catcher v1"):
               -- così "prime catcher" trova anche la carta che nel catalogo ha il nome italiano
               translate(lower(coalesce(c.nome, '') || ' ' || replace(regexp_replace(coalesce(split_part(c.cardmarket_url, '/', 9), ''),
                         '-[A-Za-z0-9]*[0-9][A-Za-z0-9]*(-[0-9]+[A-Za-z]?)?$', ''), '-', ' ')),
                         'àáâäèéêëìíîïòóôöùúûü', 'aaaaeeeeiiiioooouuuu') as cerca_norm,
               case c.variante when 'normale' then 0 when 'reverse' then 1 else 2 end as ord
        from public.set_carte c
        join public.set_espansioni e on e.sigla = c.sigla
        cross join par
        where (par.nome_norm is not null or p_numero is not null or p_sigle is not null)
          and (p_numero is null
               or (c.codice is null and c.numero = p_numero)
               or (c.codice is not null and c.codice ~ ('(^|[^0-9])0*' || p_numero::text || '$')))
          and (p_serie is null
               or (c.codice is not null and left(upper(c.codice), length(p_serie) + 1) = upper(p_serie) || ' '))
          and (p_sigle  is null or c.sigla = any (p_sigle))
          and (p_lingue is null or e.lingua = any (p_lingue))
          and (p_totale is null or e.carte_base = p_totale or e.carte_totali = p_totale)
    ),
    filtrate as (
        select r.*
        from righe r
        cross join par
        where par.nome_norm is null
           or r.cerca_norm like all (par.modelli)
    ),
    con_primo as (
        select f.*,
               first_value(f.cardmarket_id) over (partition by f.sigla, f.numero order by f.ord, f.variante) as id_primo
        from filtrate f
    ),
    con_chiave as (
        select p.*,
               case when p.cardmarket_id is null or p.cardmarket_id is not distinct from p.id_primo
                    then 0 else p.cardmarket_id end as k
        from con_primo p
    ),
    pagine as (
        select g.sigla, g.numero, g.k,
               (array_agg(g.variante order by g.ord, g.variante))[1] as variante,
               max(g.nome) as nome,
               (array_agg(g.immagine order by g.ord, g.variante) filter (where g.immagine is not null))[1] as immagine,
               max(g.cardmarket_id) as cardmarket_id,
               (array_agg(g.cardmarket_url order by g.ord, g.variante) filter (where g.cardmarket_url is not null))[1] as cardmarket_url,
               max(g.set_nome) as set_nome, max(g.lingua) as lingua,
               max(g.data_uscita) as data_uscita, max(g.carte_base) as carte_base,
               count(*)::integer as versioni,
               max(g.nome_norm) as nome_norm,
               max(g.codice) as codice
        from con_chiave g
        group by g.sigla, g.numero, g.k
    )
    select q.sigla, q.numero, q.variante, q.nome,
           coalesce(q.immagine, max(q.immagine) over (partition by q.sigla, q.numero)) as immagine,
           q.cardmarket_id, q.cardmarket_url,
           q.set_nome, q.lingua, q.data_uscita, q.carte_base,
           (q.k = 0) as base, q.versioni,
           count(*) over () as trovate,
           q.codice
    from pagine q
    cross join par
    order by (q.k = 0) desc,
             case when par.nome_norm is null then 0
                  when q.nome_norm = par.nome_norm then 0
                  when q.nome_norm like par.nome_norm || '%' then 1
                  else 2 end,
             q.data_uscita desc nulls last, q.sigla, q.numero, q.k
    limit greatest(1, least(coalesce(p_limite, 12), 60));
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_copia_applica(p_giro bigint DEFAULT NULL::bigint)
 RETURNS TABLE(voce text, quante bigint)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    g public.catalogo_copia_giri;
    gia text;
    n_nuove bigint; n_id bigint; n_url bigint; n_rar bigint;
begin
    -- carica il file nella prova (stesse verifiche di 172)
    perform * from public.catalogo_copia_confronta(p_giro);
    select * into g from public.catalogo_copia_giri
     where id = coalesce(p_giro, (select max(id) from public.catalogo_copia_giri));

    select generato_dal_catalogo into gia from public.catalogo_copia_giri
     where applicato_il is not null order by applicato_il desc limit 1;
    if gia is not distinct from g.generato_dal_catalogo then
        update public.catalogo_copia_giri set applicato_il = now(), esito_copia = '{"niente_di_nuovo": true}' where id = g.id;
        return query select 'niente di nuovo dal catalogo'::text, 0::bigint;
        return;
    end if;

    -- 1. carte nuove
    with nuove as (
        insert into public.set_carte (sigla, numero, variante, nome, rarita, immagine, aggiornato_il, cardmarket_id, cardmarket_url, codice)
        select c.sigla, c.numero, c.variante, c.nome, public.catalogo_rarita_bindex(c.sigla, c.rarita, c.nome), c.immagine, now(), c.cardmarket_id,
               case when c.cardmarket_url ~ '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/[^[:space:]"<>'']+$' then c.cardmarket_url end,
               case when exists (select 1 from public.set_carte x where x.sigla = c.sigla and x.codice is not null)
                     and c.codice ~ '^[A-Z0-9][A-Z0-9.-]*( [A-Z0-9]+)?$' then c.codice end
          from public.catalogo_copia_prova_carte c
         where not c.eliminata and c.numero > 0 and nullif(trim(c.nome), '') is not null
           and exists (select 1 from public.set_espansioni e where e.sigla = c.sigla)
           and not exists (select 1 from public.set_carte b where (b.sigla, b.numero, b.variante) = (c.sigla, c.numero, c.variante))
        on conflict (sigla, numero, variante) do nothing
        returning sigla, numero, variante
    )
    insert into public.catalogo_copia_registro (giro, sigla, numero, variante, azione)
    select g.id, sigla, numero, variante, 'nuova' from nuove;
    get diagnostics n_nuove = row_count;

    -- 2. riempie solo i campi vuoti
    with da_riempire as (
        select b.sigla, b.numero, b.variante,
               case when b.cardmarket_id is null and b.cardmarket_id_dubbio is null then c.cardmarket_id end as id_nuovo,
               case when b.cardmarket_url is null
                     and c.cardmarket_url ~ '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/[^[:space:]"<>'']+$' then c.cardmarket_url end as url_nuovo,
               case when b.rarita is null then public.catalogo_rarita_bindex(c.sigla, c.rarita, b.nome) end as rarita_nuova
          from public.set_carte b
          join public.catalogo_copia_prova_carte c using (sigla, numero, variante)
         where not c.eliminata
           and not exists (select 1 from public.catalogo_copia_registro r
                            where r.giro = g.id and (r.sigla, r.numero, r.variante) = (b.sigla, b.numero, b.variante))
    ), cambiate as (
        update public.set_carte b
           set cardmarket_id = coalesce(d.id_nuovo, b.cardmarket_id),
               cardmarket_url = coalesce(d.url_nuovo, b.cardmarket_url),
               rarita = coalesce(d.rarita_nuova, b.rarita),
               aggiornato_il = now()
          from da_riempire d
         where (b.sigla, b.numero, b.variante) = (d.sigla, d.numero, d.variante)
           and (d.id_nuovo is not null or d.url_nuovo is not null or d.rarita_nuova is not null)
        returning b.sigla, b.numero, b.variante,
                  (d.id_nuovo is not null) as con_id, (d.url_nuovo is not null) as con_url, (d.rarita_nuova is not null) as con_rar
    ), registrate as (
        insert into public.catalogo_copia_registro (giro, sigla, numero, variante, azione, prima)
        select g.id, sigla, numero, variante, 'riempie',
               jsonb_strip_nulls(jsonb_build_object('cardmarket_id', case when con_id then 'vuoto' end,
                                                    'cardmarket_url', case when con_url then 'vuoto' end,
                                                    'rarita', case when con_rar then 'vuoto' end))
          from cambiate
        returning 1
    )
    select count(*) filter (where con_id), count(*) filter (where con_url), count(*) filter (where con_rar)
      into n_id, n_url, n_rar from cambiate;

    update public.catalogo_copia_giri
       set applicato_il = now(),
           esito_copia = jsonb_build_object('nuove', n_nuove, 'numeri_di_prodotto', n_id, 'pagine', n_url, 'rarita', n_rar)
     where id = g.id;

    return query
        select 'carte nuove'::text, n_nuove
        union all select 'numeri di prodotto aggiunti', n_id
        union all select 'pagine Cardmarket aggiunte', n_url
        union all select 'rarità aggiunte', n_rar;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_copia_confronta(p_giro bigint DEFAULT NULL::bigint)
 RETURNS TABLE(voce text, quante bigint)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    g public.catalogo_copia_giri;
    r record;
    dati jsonb;
begin
    select * into g from public.catalogo_copia_giri
     where id = coalesce(p_giro, (select max(id) from public.catalogo_copia_giri));
    if g.id is null then raise exception 'Nessun giro: lancia prima select public.catalogo_copia_scarica();'; end if;
    select status_code, content, timed_out, error_msg into r from net._http_response where id = g.richiesta;
    if not found then raise exception 'Il file non è ancora arrivato: riprova tra qualche secondo.'; end if;
    if r.status_code is distinct from 200 then
        raise exception 'Scaricamento non riuscito: HTTP % % %', r.status_code, coalesce(r.error_msg, ''), case when r.timed_out then '(tempo scaduto)' else '' end;
    end if;
    dati := r.content::jsonb;
    if dati->>'contract' is distinct from 'bindex-v1' then raise exception 'Contratto inatteso: %', dati->>'contract'; end if;

    truncate public.catalogo_copia_prova_carte, public.catalogo_copia_prova_set;
    insert into public.catalogo_copia_prova_set
    select x.sigla, x.tcgdex_id, x.nome, x.carte_base, x.carte_totali, x.data_uscita, x.lingua, x.aggiornato_il
      from jsonb_to_recordset(dati->'set_espansioni') as x(sigla text, tcgdex_id text, nome text, carte_base integer,
           carte_totali integer, data_uscita date, lingua text, aggiornato_il timestamptz);
    insert into public.catalogo_copia_prova_carte
    select x.sigla, x.numero, x.variante, x.nome, x.rarita, x.codice, x.cardmarket_id, x.cardmarket_url, x.immagine,
           x.tag, x.aggiornato_il, coalesce(x.eliminata, false)
      from jsonb_to_recordset(dati->'set_carte') as x(sigla text, numero integer, variante text, nome text, rarita text,
           codice text, cardmarket_id bigint, cardmarket_url text, immagine text, tag text[], aggiornato_il timestamptz,
           eliminata boolean);

    update public.catalogo_copia_giri
       set caricato_il = now(), generato_dal_catalogo = dati->>'generated',
           esito = (select jsonb_object_agg(d.tipo, d.n) from (select tipo, count(*) n from public.catalogo_copia_differenze group by tipo) d)
     where id = g.id;

    return query
        select 'carte nel catalogo'::text, count(*)::bigint from public.catalogo_copia_prova_carte
        union all select 'espansioni nel catalogo', count(*) from public.catalogo_copia_prova_set
        union all select tipo, count(*) from public.catalogo_copia_differenze group by tipo
        order by 1;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_copia_scarica()
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare g bigint;
begin
    insert into public.catalogo_copia_giri (richiesta)
    values (net.http_get('https://bindexxx.github.io/bindex/ricerca/bindex-copia.json',
                         timeout_milliseconds := 120000))
    returning id into g;
    return g;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_rarita_bindex(p_sigla text, p_rarita text, p_nome text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    base text := upper(split_part(coalesce(p_sigla, ''), '@', 1));
    t text := lower(trim(coalesce(p_rarita, '')));
    ep text;
    ris text;
begin
    if t = '' then return null; end if;
    if position('@' in coalesce(p_sigla, '')) = 0 then return nullif(trim(p_rarita), ''); end if;
    if upper(p_sigla) = 'CP6@KOR' then return null; end if;

    ep := case when base ~ '^SM' then 'SM'
               when base ~ '^(SV|M)' then 'SV'
               when base ~ '^S' then 'SWSH' end;
    if ep is null then return null; end if;

    t := regexp_replace(t, '^rare_', '');
    t := regexp_replace(t, '_(c|2)$', '');

    if ep = 'SWSH' and t in ('rrr', 'triple rare', 'rr') then
        if p_nome ~* 'v-union' then return 'Holo Rare V'; end if;
        if p_nome ~* '(vstar|v astro)' then return 'Holo Rare VSTAR'; end if;
        if t <> 'rr' and p_nome ~* 'vmax' then return 'Holo Rare VMAX'; end if;
    end if;

    select x.rarita into ris from public.catalogo_rarita_traduzioni x where x.epoca = ep and x.codice = t;
    if found then return ris; end if;
    select x.rarita into ris from public.catalogo_rarita_traduzioni x where x.epoca = '*' and x.codice = t;
    return ris;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_e_mio()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- sql/151: solo l'account indicato in configurazione_app riempie l'elenco sealed
  select auth.uid() is not null and exists (
    select 1 from configurazione_app
     where chiave = 'catalogo_sealed_utente' and valore = auth.uid()::text);
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_errore(p_id_categoria integer, p_id_espansione integer, p_esito text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- sql/151: lettura non riuscita; alla terza di fila la coppia aspetta il prossimo giro (30 giorni)
  if not catalogo_sealed_e_mio() then
    return;
  end if;
  update sealed_catalogo_giri g
     set preso_il = null,
         esito = left(coalesce(p_esito, 'errore'), 100),
         tentativi = g.tentativi + 1,
         letto_il = case when g.tentativi + 1 >= 3 then now() else g.letto_il end
   where g.id_categoria = p_id_categoria and g.id_espansione = p_id_espansione;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_foto_mancanti(p_limite integer DEFAULT 30)
 RETURNS TABLE(url text, id_prodotto integer, foto_cm text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  -- sql/151: prodotti senza foto nostra, ognuno provato al massimo una volta al giorno
  if not catalogo_sealed_e_mio() then
    return;
  end if;
  return query
    update sealed_catalogo c
       set foto_tentata_il = now()
     where c.url in (
       select c2.url from sealed_catalogo c2
        where c2.foto is null and c2.foto_cm is not null and c2.id_prodotto is not null
          and (c2.foto_tentata_il is null or c2.foto_tentata_il < now() - interval '1 day')
        order by c2.foto_tentata_il nulls first, c2.creato_il
        limit least(greatest(coalesce(p_limite, 30), 1), 100)
        for update skip locked)
    returning c.url, c.id_prodotto, c.foto_cm;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_foto_salvata(p_url text, p_foto text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- sql/151: la foto (id_prodotto.webp) è nel bucket sealed-foto
  if not catalogo_sealed_e_mio() then
    return;
  end if;
  if p_foto !~ '^\d+\.webp$' then
    raise exception 'FOTO_NON_VALIDA';
  end if;
  update sealed_catalogo c
     set foto = p_foto
   where c.url = p_url and p_foto = c.id_prodotto::text || '.webp';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_prossimo()
 RETURNS TABLE(id_categoria integer, categoria text, id_espansione integer, letto_il timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  r record;
begin
  -- sql/151: prima le pagine-elenco delle categorie (ogni giorno), poi le coppie mai lette
  -- (espansioni più nuove prima), poi quelle lette da più di 30 giorni
  if not catalogo_sealed_e_mio() then
    return;
  end if;
  select g.id_categoria, g.categoria, g.id_espansione, g.letto_il into r
    from sealed_catalogo_giri g
   where (g.preso_il is null or g.preso_il < now() - interval '15 minutes')
     and (g.letto_il is null
          or (g.id_espansione = 0 and g.letto_il < now() - interval '1 day')
          or g.letto_il < now() - interval '30 days')
   order by (g.id_espansione = 0 and g.letto_il is null) desc,
            (g.letto_il is null) desc,
            (g.id_espansione = 0) desc,
            g.letto_il nulls first,
            g.id_espansione desc,
            g.id_categoria
   limit 1
   for update skip locked;
  if not found then
    return;
  end if;
  update sealed_catalogo_giri g
     set preso_il = now()
   where g.id_categoria = r.id_categoria and g.id_espansione = r.id_espansione;
  return query select r.id_categoria, r.categoria, r.id_espansione, r.letto_il;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_salva_espansioni(p_id_categoria integer, p_espansioni jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_categoria text;
  v_nuove integer := 0;
  v_tot integer;
begin
  -- sql/151: espansioni elencate nel filtro della pagina di una categoria
  if not catalogo_sealed_e_mio() then
    return 0;
  end if;
  select g.categoria into v_categoria
    from sealed_catalogo_giri g
   where g.id_categoria = p_id_categoria and g.id_espansione = 0;
  if v_categoria is null then
    raise exception 'CATEGORIA_NON_PREVISTA';
  end if;
  if jsonb_typeof(p_espansioni) <> 'array' or jsonb_array_length(p_espansioni) > 3000 then
    raise exception 'ESPANSIONI_NON_VALIDE';
  end if;
  v_tot := jsonb_array_length(p_espansioni);

  insert into sealed_espansioni_cm (id_espansione, nome, visto_il)
  select distinct on ((e->>'id')::integer) (e->>'id')::integer, left(btrim(e->>'nome'), 200), now()
    from jsonb_array_elements(p_espansioni) e
   where (e->>'id') ~ '^\d{1,9}$' and (e->>'id')::integer > 0 and length(btrim(coalesce(e->>'nome', ''))) > 0
  on conflict (id_espansione) do update set nome = excluded.nome, visto_il = now();

  insert into sealed_catalogo_giri (id_categoria, categoria, id_espansione)
  select distinct p_id_categoria, v_categoria, (e->>'id')::integer
    from jsonb_array_elements(p_espansioni) e
   where (e->>'id') ~ '^\d{1,9}$' and (e->>'id')::integer > 0 and length(btrim(coalesce(e->>'nome', ''))) > 0
  on conflict do nothing;
  get diagnostics v_nuove = row_count;

  update sealed_catalogo_giri g
     set letto_il = now(), preso_il = null, prodotti = v_tot, esito = 'ok', tentativi = 0
   where g.id_categoria = p_id_categoria and g.id_espansione = 0;
  return v_nuove;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_sealed_salva_pagina(p_id_categoria integer, p_id_espansione integer, p_prodotti jsonb, p_completa boolean DEFAULT true, p_totale integer DEFAULT NULL::integer)
 RETURNS TABLE(url text, id_prodotto integer, foto_cm text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_categoria text;
  v_url_re constant text := '^https://www\.cardmarket\.com/it/Pokemon/Products/[A-Za-z-]+/[^/?#]+$';
  v_foto_re constant text := '^https://product-images\.s3\.cardmarket\.com/\d+/\d+/[^/?#]+$';
begin
  -- sql/151: prodotti di una pagina-elenco (categoria + espansione). Restituisce quelli della
  -- pagina che non hanno ancora la foto nostra (e li segna come "foto provata adesso").
  if not catalogo_sealed_e_mio() then
    return;
  end if;
  select g.categoria into v_categoria
    from sealed_catalogo_giri g
   where g.id_categoria = p_id_categoria and g.id_espansione = p_id_espansione and p_id_espansione > 0;
  if v_categoria is null then
    raise exception 'PAGINA_NON_PREVISTA';
  end if;
  if jsonb_typeof(p_prodotti) <> 'array' or jsonb_array_length(p_prodotti) > 60 then
    raise exception 'PRODOTTI_NON_VALIDI';
  end if;

  insert into sealed_catalogo as c (url, id_prodotto, id_categoria, categoria, id_espansione, nome, slug, foto_cm, visto_il)
  select distinct on (e->>'url')
         e->>'url',
         case when (e->>'id_prodotto') ~ '^\d{1,9}$' then (e->>'id_prodotto')::integer end,
         p_id_categoria, v_categoria, p_id_espansione,
         left(btrim(e->>'nome'), 300), left(e->>'slug', 300),
         case when (e->>'foto_cm') ~ v_foto_re then e->>'foto_cm' end,
         now()
    from jsonb_array_elements(p_prodotti) e
   where (e->>'url') ~ v_url_re
     and length(btrim(coalesce(e->>'nome', ''))) > 0
     and length(coalesce(e->>'slug', '')) > 0
  on conflict on constraint sealed_catalogo_pkey do update
     set id_prodotto = coalesce(excluded.id_prodotto, c.id_prodotto),
         id_categoria = excluded.id_categoria,
         categoria = excluded.categoria,
         id_espansione = excluded.id_espansione,
         nome = excluded.nome,
         slug = excluded.slug,
         foto_cm = excluded.foto_cm,
         foto = case when excluded.foto_cm is distinct from c.foto_cm then null else c.foto end,
         visto_il = now();

  if p_completa then
    update sealed_catalogo_giri g
       set letto_il = now(), preso_il = null, esito = 'ok', tentativi = 0,
           prodotti = coalesce(p_totale, jsonb_array_length(p_prodotti))
     where g.id_categoria = p_id_categoria and g.id_espansione = p_id_espansione;
  else
    update sealed_catalogo_giri g
       set preso_il = now()
     where g.id_categoria = p_id_categoria and g.id_espansione = p_id_espansione;
  end if;

  return query
    update sealed_catalogo c
       set foto_tentata_il = now()
     where c.url in (select e->>'url' from jsonb_array_elements(p_prodotti) e)
       and c.foto is null and c.foto_cm is not null and c.id_prodotto is not null
    returning c.url, c.id_prodotto, c.foto_cm;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_set_conferma(p_tcgdex_id text, p_sigla text, p_nome text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_set public.catalogo_tcgdex%rowtype;
    v_sigla text := upper(btrim(coalesce(p_sigla, '')));
    v_nome  text := btrim(coalesce(p_nome, ''));
begin
    if not is_admin() then raise exception 'Solo un admin può confermare un set'; end if;
    select * into v_set from public.catalogo_tcgdex where tcgdex_id = p_tcgdex_id for update;
    if not found or v_set.stato <> 'da_confermare' then raise exception 'Set % non da confermare', p_tcgdex_id; end if;
    if v_sigla !~ '^[A-Z0-9][A-Z0-9-]{0,11}$' then
        raise exception 'Sigla non valida: lettere maiuscole, numeri e trattino, al massimo 12';
    end if;
    if v_nome = '' or length(v_nome) > 120 then raise exception 'Scrivi il nome del set'; end if;
    if exists (select 1 from public.set_espansioni where sigla = v_sigla) then
        raise exception 'La sigla % c''è già nel catalogo', v_sigla;
    end if;
    if coalesce(v_set.carte_totali, 0) <= 0 then raise exception 'TCGdex non dice quante carte ha il set'; end if;

    insert into public.set_espansioni (sigla, tcgdex_id, nome, carte_base, carte_totali, data_uscita, lingua, aggiornato_il)
    values (v_sigla, v_set.tcgdex_id, v_nome, v_set.carte_base, v_set.carte_totali, v_set.data_uscita, 'INT', now());
    insert into public.catalogo_aggiornamenti (sigla, fino_al)
    values (v_sigla, greatest(coalesce(v_set.data_uscita, current_date), current_date) + 120);
    update public.catalogo_tcgdex
    set stato = 'nostro', nome_it = v_nome, sigla_proposta = v_sigla, deciso_da = auth.uid(), deciso_il = now()
    where tcgdex_id = p_tcgdex_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.catalogo_set_ignora(p_tcgdex_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if not is_admin() then raise exception 'Solo un admin può scartare un set'; end if;
    update public.catalogo_tcgdex
    set stato = 'ignorato', deciso_da = auth.uid(), deciso_il = now(), nota = 'scartato dall''admin'
    where tcgdex_id = p_tcgdex_id and stato = 'da_confermare';
    if not found then raise exception 'Set % non da confermare', p_tcgdex_id; end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.chiudi_ordini_abbandonati()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chiusi integer;
  v_scaduti integer;
  v_ripresi integer;
begin
  if auth.uid() is null then
    return 0;
  end if;

  -- sealed e altri tipi: come prima (sql/120)
  update ordini
     set stato = 'errore',
         errore_msg = 'Interrotto: nessun PC ci ha lavorato per più di 6 ore.',
         completato_il = now()
   where stato = 'in_corso'
     and tipo not in ('controlla_prezzi', 'controlla_prezzi_wishlist')
     and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
         < now() - interval '6 hours';
  get diagnostics v_chiusi = row_count;

  -- sql/195: carte e wishlist fermi, creati da più di 3 giorni → errore
  update ordini
     set stato = 'errore',
         errore_msg = 'Interrotto: non finito in 3 giorni. Premi Riprova per rifarlo.',
         completato_il = now()
   where tipo in ('controlla_prezzi', 'controlla_prezzi_wishlist')
     and creato_il < now() - interval '3 days'
     and ((stato = 'in_corso'
           and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
               < now() - interval '2 hours')
          or (stato = 'pending' and iniziato_il is not null));
  get diagnostics v_scaduti = row_count;

  -- sql/195: carte e wishlist fermi da più di 2 ore → di nuovo in attesa, l'inizio resta
  update ordini
     set stato = 'pending',
         iniziato_il = coalesce(iniziato_il, preso_in_carico_il),
         preso_in_carico_da = null,
         preso_in_carico_il = null
   where stato = 'in_corso'
     and tipo in ('controlla_prezzi', 'controlla_prezzi_wishlist')
     and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
         < now() - interval '2 hours';
  get diagnostics v_ripresi = row_count;

  return v_chiusi + v_scaduti + v_ripresi;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.completa_lavoro(p_id bigint, p_esito jsonb DEFAULT NULL::jsonb, p_errore_msg text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update coda_lavoro
  set stato = case when p_errore_msg is null then 'completato' else 'errore' end,
      esito = p_esito, errore_msg = p_errore_msg,
      completato_il = now()
  where id = p_id;
$function$
;

CREATE OR REPLACE FUNCTION public.completa_riga_coda_carte(p_riga_coda_id bigint, p_nome text, p_codice text, p_location text, p_qty integer, p_lingua text, p_condizione text, p_url text, p_prezzo numeric, p_note text, p_immagine text DEFAULT NULL::text, p_tipo text DEFAULT NULL::text, p_destinazione text DEFAULT 'collezione'::text, p_prezzo_obiettivo numeric DEFAULT NULL::numeric, p_sigillata_originale boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga     coda_lavoro%rowtype;
    v_nuovo_id uuid;
    v_integr   text;
    v_location text;
    v_loc2     text;
begin
    if auth.uid() is null then raise exception 'Utente non autenticato'; end if;
    select * into v_riga from coda_lavoro
     where id = p_riga_coda_id and tipo in ('aggiungi_carta', 'aggiungi_wishlist')
     for update;
    if not found then
        raise exception 'Riga coda_carte % non trovata — impossibile determinare il proprietario', p_riga_coda_id;
    end if;
    if v_riga.stato = 'completato' then
        raise exception 'Riga coda_carte % già completata', p_riga_coda_id;
    end if;
    -- sql/114: solo il proprietario o chi ha la riga in carico.
    if v_riga.creato_da is distinct from auth.uid()
       and v_riga.claimed_by is distinct from auth.uid()
       and not is_admin() then
        raise exception 'Riga coda_carte % non presa in carico da te', p_riga_coda_id;
    end if;
    v_integr := coalesce(nullif(v_riga.payload ->> 'integrita_packaging', ''), 'sigillato_integro');
    -- sql/106: per le righe degli altri la location viene SOLO dalla
    -- richiesta del proprietario, mai da chi completa.
    v_location := case when v_riga.creato_da = auth.uid() then p_location
                       else nullif(v_riga.payload ->> 'location', '') end;

    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then
        insert into wishlist_sealed (owner_id, nome, qty, lingua, integrita_minima, prezzo_obiettivo, note, immagine)
        values (v_riga.creato_da, p_nome, p_qty, p_lingua, v_integr, p_prezzo_obiettivo, p_note, p_immagine)
        returning id into v_nuovo_id;
    elsif p_tipo = 'sealed' then
        insert into prodotti_sealed (owner_id, nome, codice, qty, lingua, integrita_packaging, prezzo, url, note, immagine)
        values (v_riga.creato_da, p_nome, nullif(p_codice, ''), p_qty, p_lingua, v_integr, p_prezzo, p_url, p_note, p_immagine)
        returning id into v_nuovo_id;
        insert into public.movimenti_collezione
            (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
        values
            (v_riga.creato_da, 'aggiunta', 'sealed', v_nuovo_id, p_nome, p_qty,
             p_prezzo, case when p_prezzo is not null then p_prezzo * p_qty else null end, 'rpc');
    elsif p_destinazione = 'wishlist' then
        insert into wishlist (owner_id, nome, codice, location, qty, lingua, condizione, url, prezzo, note, immagine, tipo, prezzo_obiettivo)
        values (v_riga.creato_da, p_nome, p_codice, v_location, p_qty, p_lingua, p_condizione, p_url, p_prezzo, p_note, p_immagine, p_tipo, p_prezzo_obiettivo)
        returning id into v_nuovo_id;
    else
        -- sql/170: la stessa carta già in collezione → si somma la quantità
        v_loc2 := nullif(btrim(v_riga.payload ->> 'location_secondaria'), '');
        if v_loc2 = '?' then v_loc2 := null; end if;
        select c.id into v_nuovo_id
          from carte c
         where c.owner_id = v_riga.creato_da
           and c.stato = 'collezione'
           and coalesce(c.codice, '§' || coalesce(c.nome, '')) = coalesce(p_codice, '§' || coalesce(p_nome, ''))
           and c.location is not distinct from v_location
           and lower(coalesce(c.location_secondaria, '')) = lower(coalesce(left(v_loc2, 60), ''))
           and c.lingua is not distinct from p_lingua
           and c.condizione is not distinct from p_condizione
           and coalesce(c.tipo, 'carta') = coalesce(p_tipo, 'carta')
           and c.sigillata_originale = coalesce(p_sigillata_originale, false)
           and coalesce(c.note, '') = coalesce(p_note, '')
           and c.variante is null and not c.reverse_holo and not c.first_ed
         order by c.created_at, c.id
         limit 1
         for update;
        if v_nuovo_id is not null then
            update carte
               set qty = coalesce(qty, 1) + coalesce(p_qty, 1),
                   url = coalesce(url, p_url),
                   immagine = coalesce(immagine, p_immagine),
                   prezzo = coalesce(prezzo, p_prezzo)
             where id = v_nuovo_id;
        else
            insert into carte (owner_id, nome, codice, location, qty, lingua, condizione, url, prezzo, note, immagine, tipo, stato, sigillata_originale, location_secondaria)
            values (v_riga.creato_da, p_nome, p_codice, v_location, p_qty, p_lingua, p_condizione, p_url, p_prezzo, p_note, p_immagine, p_tipo, 'collezione', coalesce(p_sigillata_originale, false), nullif(v_riga.payload ->> 'location_secondaria', ''))
            returning id into v_nuovo_id;
        end if;
        insert into public.movimenti_collezione
            (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
        values
            (v_riga.creato_da, 'aggiunta', 'carta', v_nuovo_id, p_nome, p_qty,
             p_prezzo, case when p_prezzo is not null then p_prezzo * p_qty else null end, 'rpc');
    end if;
    update coda_lavoro set stato = 'completato', completato_il = now() where id = p_riga_coda_id;
    return v_nuovo_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.concludi_riga_richiesta(p_riga_id uuid, p_location_scelta text DEFAULT '?'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga record;
    v_carta record;
    v_prodotto record;
    v_snap jsonb;
    v_nuovo_id uuid;
begin
    select * into v_riga from richieste_scambio_righe where id = p_riga_id;
    if v_riga is null then raise exception 'Riga non trovata'; end if;
    if exists (select 1 from richieste_scambio p where p.id = v_riga.richiesta_id and p.tipo = 'proposta') then raise exception 'Fa parte di una proposta di scambio: si gestisce dalla proposta'; end if; -- sql/154
    if v_riga.proprietario_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
    if v_riga.stato_riga <> 'accettata' then raise exception 'Questa riga non è riservata'; end if;

    v_snap := v_riga.snapshot;

    if v_riga.carta_id is not null then
        select * into v_carta from carte where id = v_riga.carta_id and owner_id = v_riga.proprietario_id for update;
        if v_carta is null then raise exception 'La carta originale non esiste più'; end if;
        if v_carta.qty < v_riga.quantita_richiesta then
            raise exception 'La quantità posseduta è scesa sotto quella concordata — sistema manualmente prima di concludere';
        end if;

        if v_carta.qty = v_riga.quantita_richiesta then
            delete from carte where id = v_carta.id;
        else
            update carte set qty = qty - v_riga.quantita_richiesta, updated_at = now() where id = v_carta.id;
            update binder_carte set quantita_offerta = greatest(0, quantita_offerta - v_riga.quantita_richiesta)
            where carta_id = v_carta.id and binder_id = (select id from binders where owner_id = v_riga.proprietario_id and tipo = 'scambio') and not exists (select 1 from location l where l.owner_id = v_carta.owner_id and l.tipo = 'carta' and l.nome = v_carta.location and l.scambio_automatico);
        end if;

        -- sql/88: con un ospite la carta esce dalla collezione e basta
        -- (nessun destinatario nel DB, nessuna copia creata).
        if v_riga.richiedente_id is not null then
            insert into carte (owner_id, tipo, nome, codice, location, qty, lingua, condizione, reverse_holo, first_ed, url, prezzo, note, immagine, sigillata_originale, variante, stato)
            values (
                v_riga.richiedente_id, 'carta', v_snap->>'nome', v_snap->>'codice', coalesce(nullif(p_location_scelta, ''), '?'),
                v_riga.quantita_richiesta, v_snap->>'lingua', v_snap->>'condizione',
                coalesce((v_snap->>'reverse_holo')::boolean, false), coalesce((v_snap->>'first_ed')::boolean, false),
                v_snap->>'url', v_riga.prezzo_congelato, v_snap->>'note', v_snap->>'immagine',
                coalesce((v_snap->>'sigillata_originale')::boolean, false), v_snap->>'variante', 'collezione'
            )
            returning id into v_nuovo_id;
        end if;

        if v_riga.prezzo_congelato is not null then
            insert into public.movimenti_collezione
                (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
            values
                (v_riga.proprietario_id, 'vendita_scambio', 'carta', v_carta.id, v_snap->>'nome',
                 -v_riga.quantita_richiesta, v_riga.prezzo_congelato, -(v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc');
            if v_riga.richiedente_id is not null then
                insert into public.movimenti_collezione
                    (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
                values
                    (v_riga.richiedente_id, 'vendita_scambio', 'carta', v_nuovo_id, v_snap->>'nome',
                     v_riga.quantita_richiesta, v_riga.prezzo_congelato, (v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc');
            end if;
        end if;

    else
        select * into v_prodotto from prodotti_sealed where id = v_riga.prodotto_sealed_id and owner_id = v_riga.proprietario_id for update;
        if v_prodotto is null then raise exception 'Il prodotto originale non esiste più'; end if;
        if v_prodotto.qty < v_riga.quantita_richiesta then
            raise exception 'La quantità posseduta è scesa sotto quella concordata — sistema manualmente prima di concludere';
        end if;

        if v_prodotto.qty = v_riga.quantita_richiesta then
            delete from prodotti_sealed where id = v_prodotto.id;
        else
            update prodotti_sealed set qty = qty - v_riga.quantita_richiesta where id = v_prodotto.id;
            update scaffale_prodotti set quantita_offerta = greatest(0, quantita_offerta - v_riga.quantita_richiesta)
            where prodotto_id = v_prodotto.id and scaffale_id = (select id from scaffali where owner_id = v_riga.proprietario_id and tipo = 'scambio');
        end if;

        if v_riga.richiedente_id is not null then -- sql/88
            insert into prodotti_sealed (owner_id, nome, codice, set_espansione, qty, lingua, integrita_packaging, prezzo, note, immagine, stato)
            values (
                v_riga.richiedente_id, v_snap->>'nome', v_snap->>'codice', v_snap->>'set_espansione',
                v_riga.quantita_richiesta, v_snap->>'lingua', v_snap->>'integrita_packaging',
                v_riga.prezzo_congelato, v_snap->>'note', v_snap->>'immagine', 'collezione'
            )
            returning id into v_nuovo_id;
        end if;

        if v_riga.prezzo_congelato is not null then
            insert into public.movimenti_collezione
                (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
            values
                (v_riga.proprietario_id, 'vendita_scambio', 'sealed', v_prodotto.id, v_snap->>'nome',
                 -v_riga.quantita_richiesta, v_riga.prezzo_congelato, -(v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc');
            if v_riga.richiedente_id is not null then
                insert into public.movimenti_collezione
                    (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot, quantita_delta, prezzo_unitario, valore_delta, fonte)
                values
                    (v_riga.richiedente_id, 'vendita_scambio', 'sealed', v_nuovo_id, v_snap->>'nome',
                     v_riga.quantita_richiesta, v_riga.prezzo_congelato, (v_riga.prezzo_congelato * v_riga.quantita_richiesta), 'rpc');
            end if;
        end if;
    end if;

    update richieste_scambio_righe
    set stato_riga = 'conclusa', location_scelta = coalesce(nullif(p_location_scelta, ''), '?'), aggiornato_il = now()
    where id = p_riga_id;

    if v_riga.richiedente_id is not null then -- sql/88
        insert into activity_log (user_id, source, action, details)
        values (v_riga.richiedente_id, 'sito', 'riga_scambio_conclusa', jsonb_build_object('riga_id', p_riga_id));
    end if;
    perform _pulisci_dati_ospite(v_riga.richiesta_id); -- sql/88
end;
$function$
;

CREATE OR REPLACE FUNCTION public.conta_carte_da_controllare_gruppo(p_owner_id_richiesto uuid DEFAULT NULL::uuid, p_solo_proprie boolean DEFAULT true, p_filtro_location text[] DEFAULT NULL::text[], p_solo_vecchie boolean DEFAULT false, p_giorni_minimi integer DEFAULT 3, p_ordine_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
  v_soglia timestamptz;
  v_owner uuid := coalesce(p_owner_id_richiesto, auth.uid());
  v_filtro text[] := p_filtro_location;
  v_ha_filtro boolean;
  v_privati record;
  v_inizio timestamptz; -- sql/123: inizio dell'ordine in corso (null senza ordine)
begin
  -- sql/108 (punto 26): stessa regola di reclama_carte_per_controllo_prezzi.
  if p_ordine_id is not null then
    select pp.owner_id, pp.locations,
           (o.tipo = 'controlla_prezzi' and o.stato = 'in_corso') as attivo,
           coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) as inizio
      into v_privati
      from ordini_parametri_privati pp
      join ordini o on o.id = pp.ordine_id
     where pp.ordine_id = p_ordine_id;
    if found then
      if not v_privati.attivo then
        return 0;
      end if;
      v_owner := v_privati.owner_id;
      v_filtro := v_privati.locations;
      v_inizio := v_privati.inizio;
    end if;
  end if;
  v_ha_filtro := v_filtro is not null and array_length(v_filtro, 1) is not null;

  v_soglia := now() - (p_giorni_minimi || ' days')::interval;

  select count(*) into v_count
  from carte
  where stato = 'collezione'
    and (not p_solo_proprie or owner_id = v_owner)
    -- B1 (sql/105): il filtro location vale solo per le carte del
    -- proprietario delle location, come in reclama_carte_per_controllo_prezzi.
    and (not v_ha_filtro or (owner_id = v_owner and location = any(v_filtro)))
    and (not p_solo_vecchie or ultimo_controllo is null or ultimo_controllo < now() - make_interval(days => public._giorni_controllo_automatico(prezzo, p_giorni_minimi))) -- sql/152
    and (v_inizio is null or ultimo_controllo is null or ultimo_controllo < v_inizio);

  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.conta_lavoro_pendente(p_user_id uuid, p_aiuta_gruppo boolean DEFAULT false, p_tipi text[] DEFAULT NULL::text[])
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from coda_lavoro
  where stato = 'pending'
    and (p_aiuta_gruppo or creato_da = p_user_id)
    and (p_tipi is null or tipo = any(p_tipi));
$function$
;

CREATE OR REPLACE FUNCTION public.conta_prodotti_sealed_da_controllare_gruppo(p_owner_id_richiesto uuid DEFAULT NULL::uuid, p_solo_proprie boolean DEFAULT true, p_filtro_scaffali uuid[] DEFAULT NULL::uuid[], p_solo_vecchie boolean DEFAULT false, p_giorni_minimi integer DEFAULT 3)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
  v_soglia timestamptz;
begin
  v_soglia := now() - (p_giorni_minimi || ' days')::interval;

  select count(*) into v_count
  from prodotti_sealed p
  where p.stato = 'collezione'
    and (not p_solo_proprie or p.owner_id = coalesce(p_owner_id_richiesto, auth.uid()))
    and (p_filtro_scaffali is null or array_length(p_filtro_scaffali, 1) is null or exists (
      select 1 from scaffale_prodotti sp where sp.prodotto_id = p.id and sp.scaffale_id = any(p_filtro_scaffali)
    ))
    and (not p_solo_vecchie or p.ultimo_controllo is null or p.ultimo_controllo < v_soglia);

  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.conta_wishlist_da_controllare_gruppo(p_ordine_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_inizio timestamptz; -- inizio dell'ordine (null senza ordine)
begin
  if v_uid is null then
    return 0;
  end if;
  if p_ordine_id is null then
    v_owner := v_uid;
  else
    select o.creato_da, coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio
      from ordini o
     where o.id = p_ordine_id and o.tipo = 'controlla_prezzi_wishlist' and o.stato = 'in_corso';
    if v_owner is null then
      return 0;
    end if;
  end if;
  return (select count(*)::integer from wishlist w
           where w.owner_id = v_owner and w.url like '%/Singles/%'
             and (v_inizio is null or w.ultimo_controllo is null or w.ultimo_controllo < v_inizio));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crea_ordine_controllo_prezzi(p_locations text[] DEFAULT NULL::text[], p_aiuta_gruppo boolean DEFAULT false, p_soglia numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_locations text[];
  v_parametri jsonb;
  v_id uuid;
begin
  -- sql/108 (punto 26): ordine + location private in un colpo solo.
  -- sql/147: soglia di variazione facoltativa (euro, > 0 e <= 100).
  if v_uid is null then
    raise exception 'NON_AUTENTICATO';
  end if;

  -- Location ripulite: niente vuoti, niente doppioni. Nessuna = tutte.
  select coalesce(array_agg(distinct l order by l), '{}'::text[]) into v_locations
  from unnest(coalesce(p_locations, '{}'::text[])) as l
  where l is not null and btrim(l) <> '';
  if coalesce(array_length(v_locations, 1), 0) > 200 then
    raise exception 'TROPPE_LOCATION';
  end if;
  if exists (select 1 from unnest(v_locations) as l where length(l) > 200) then
    raise exception 'LOCATION_NON_VALIDA';
  end if;
  if p_soglia is not null and (p_soglia <= 0 or p_soglia > 100) then
    raise exception 'SOGLIA_NON_VALIDA';
  end if;

  v_parametri := jsonb_build_object('aiutaGruppo', coalesce(p_aiuta_gruppo, false));
  if p_soglia is not null then
    v_parametri := v_parametri || jsonb_build_object('sogliaVariazione', round(p_soglia, 2));
  end if;

  insert into ordini (tipo, creato_da, parametri)
  values ('controlla_prezzi', v_uid, v_parametri)
  returning id into v_id;

  insert into ordini_parametri_privati (ordine_id, owner_id, locations)
  values (v_id, v_uid, v_locations);

  return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles (id, username, role)
  values (new.id, split_part(new.email, '@', 1), 'user')
  on conflict (id) do nothing;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_password_verification_attempt(event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid;
  v_banned_until timestamptz;
  v_deleted_at timestamptz;
begin
  if (event->>'valid')::boolean is not true then
    return jsonb_build_object('decision', 'continue');
  end if;

  v_user_id := (event->>'user_id')::uuid;

  select banned_until, deleted_at into v_banned_until, v_deleted_at
  from public.profiles
  where id = v_user_id;

  if v_deleted_at is not null then
    return jsonb_build_object(
      'decision', 'reject',
      'message', 'Account disattivato. Contatta un amministratore.',
      'should_logout_user', true
    );
  end if;

  if v_banned_until is not null and v_banned_until > now() then
    return jsonb_build_object(
      'decision', 'reject',
      'message', 'Account sospeso fino al ' || to_char(v_banned_until, 'DD/MM/YYYY HH24:MI') || '.',
      'should_logout_user', true
    );
  end if;

  return jsonb_build_object('decision', 'continue');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.imposta_colore_cornice(p_principale text, p_secondario text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF p_principale !~ '^#[0-9a-fA-F]{6}$' OR p_secondario !~ '^#[0-9a-fA-F]{6}$' THEN
        RAISE EXCEPTION 'Formato colore non valido — atteso #RRGGBB';
    END IF;

    UPDATE public.profiles
    SET colore_principale = p_principale,
        colore_secondario = p_secondario
    WHERE id = auth.uid();
END;
$function$
;

CREATE OR REPLACE FUNCTION public.imposta_location_scambio_automatico(p_nome text, p_attivo boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    v_uid uuid := auth.uid();
    v_nome text := btrim(coalesce(p_nome, ''));
    v_binder uuid;
    v_n int := 0;
begin
    if v_uid is null then raise exception 'Non autenticato'; end if;
    if v_nome = '' then raise exception 'Nome mancante'; end if;
    if upper(v_nome) in ('?', 'SCAMBIO', 'WISHLIST', '—') then
        raise exception 'Contenitore di sistema: non si può mandare in Scambio da solo';
    end if;

    insert into public.location (owner_id, nome, tipo, scambio_automatico)
    values (v_uid, v_nome, 'carta', coalesce(p_attivo, false))
    on conflict (owner_id, nome, tipo) do update set scambio_automatico = excluded.scambio_automatico;

    -- Binder Scambio cercato/creato qui, con i permessi dell'utente (RLS): _binder_scambio_di
    -- è riservata ai trigger e l'utente non la può chiamare.
    select id into v_binder from public.binders where owner_id = v_uid and tipo = 'scambio' order by created_at limit 1;
    if v_binder is null then
        insert into public.binders (owner_id, tipo, nome) values (v_uid, 'scambio', 'Scambio') returning id into v_binder;
    end if;
    if coalesce(p_attivo, false) then
        insert into public.binder_carte (owner_id, binder_id, carta_id, quantita_offerta)
        select v_uid, v_binder, c.id, coalesce(c.qty, 1)
          from public.carte c
         where c.owner_id = v_uid and c.stato = 'collezione' and c.location = v_nome
        on conflict (owner_id, binder_id, carta_id) do update set quantita_offerta = excluded.quantita_offerta;
        get diagnostics v_n = row_count;
    else
        delete from public.binder_carte bc
         using public.carte c
         where bc.binder_id = v_binder and bc.owner_id = v_uid and c.id = bc.carta_id
           and c.owner_id = v_uid and c.location = v_nome;
        get diagnostics v_n = row_count;
    end if;
    return jsonb_build_object('nome', v_nome, 'attivo', coalesce(p_attivo, false), 'carte', v_n);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.imposta_nickname(p_nickname text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_me uuid := auth.uid();
    v_pulito text := nullif(trim(coalesce(p_nickname, '')), '');
begin
    if v_me is null then raise exception 'Non autenticato'; end if;
    if v_pulito is not null and char_length(v_pulito) > 30 then
        raise exception 'Nickname troppo lungo (max 30 caratteri)';
    end if;

    update preferenze_utente set nickname = v_pulito, aggiornato_il = now() where owner_id = v_me;
    if not found then
        insert into preferenze_utente (owner_id, nickname) values (v_me, v_pulito);
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.invia_messaggio(p_conversazione_id uuid, p_testo text, p_richiesta_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_me uuid := auth.uid();
    v_conv record;
    v_altro uuid;
    v_ultimo timestamptz;
    v_conta_10min integer;
    v_id uuid;
    v_etichetta text := null;
    v_req record;
    v_n integer;
begin
    if v_me is null then raise exception 'Non autenticato'; end if;

    select * into v_conv from conversazioni where id = p_conversazione_id;
    if v_conv is null or v_me not in (v_conv.owner_a, v_conv.owner_b) then
        raise exception 'Conversazione non trovata';
    end if;
    v_altro := case when v_conv.owner_a = v_me then v_conv.owner_b else v_conv.owner_a end;

    if _chat_utente_vietato(v_me) or _chat_utente_vietato(v_altro) then
        raise exception 'Chat non disponibile per questo account';
    end if;

    if exists (select 1 from blocchi_chat where (blocca_id = v_me and bloccato_id = v_altro)
                                              or (blocca_id = v_altro and bloccato_id = v_me)) then
        raise exception 'Contatto non disponibile';
    end if;

    if _chat_ha_parolacce(p_testo) then
        raise exception 'Messaggio non consentito: contiene linguaggio non ammesso';
    end if;
    if _chat_ha_link_esterno(p_testo) then
        raise exception 'Messaggio non consentito: sono ammessi solo link interni a Bindex';
    end if;

    -- NUOVO (sql/83): richiesta allegata — deve essere tra me e l'altro.
    if p_richiesta_id is not null then
        select * into v_req from richieste_scambio r
        where r.id = p_richiesta_id
          and ((r.richiedente_id = v_me and r.proprietario_id = v_altro)
            or (r.proprietario_id = v_me and r.richiedente_id = v_altro));
        if v_req is null then raise exception 'Richiesta non trovata'; end if;
        select count(*) into v_n from richieste_scambio_righe where richiesta_id = p_richiesta_id;
        v_etichetta := case when v_req.tipo = 'proposta' then 'Proposta del ' else 'Richiesta del ' end /* sql/154 */ || to_char(v_req.creato_il at time zone 'Europe/Rome', 'DD/MM')
                       || ' · ' || v_n || case when v_n = 1 then ' oggetto' else ' oggetti' end;
    end if;

    select max(creato_il) into v_ultimo from messaggi
    where conversazione_id = p_conversazione_id and mittente_id = v_me;
    if v_ultimo is not null and v_ultimo > now() - interval '1 second' then
        raise exception 'Troppo veloce, riprova tra un attimo';
    end if;

    select count(*) into v_conta_10min from messaggi
    where conversazione_id = p_conversazione_id and mittente_id = v_me and creato_il > now() - interval '10 minutes';
    if v_conta_10min >= 60 then
        raise exception 'Troppi messaggi in poco tempo, rallenta';
    end if;

    insert into messaggi (conversazione_id, mittente_id, testo, richiesta_id, richiesta_etichetta)
    values (p_conversazione_id, v_me, p_testo, p_richiesta_id, v_etichetta)
    returning id into v_id;
    return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.invia_richiesta_ospite(p_proprietario_id uuid, p_righe jsonb, p_nome text, p_contatto_tipo text, p_contatto text, p_messaggio text, p_dispositivo text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_nome text := nullif(trim(coalesce(p_nome, '')), '');
    v_tipo_contatto text := lower(trim(coalesce(p_contatto_tipo, '')));
    v_contatto text := nullif(trim(coalesce(p_contatto, '')), '');
    v_messaggio text := nullif(trim(coalesce(p_messaggio, '')), '');
    v_dispositivo text := trim(coalesce(p_dispositivo, ''));
    v_codice text;
    v_richiesta_id uuid;
    v_riga jsonb;
    v_tipo text;
    v_oggetto_id uuid;
    v_quantita integer;
    v_binder_scambio_id uuid;
    v_scaffale_scambio_id uuid;
    v_carta record;
    v_prodotto record;
    v_offerta integer;
    v_snapshot jsonb;
    v_prezzo numeric;
    v_in_attesa integer;
begin
    perform _scadi_richieste_ospite();

    if v_nome is null or char_length(v_nome) > 40 then raise exception 'Scrivi un nome (massimo 40 caratteri)'; end if;
    if v_tipo_contatto not in ('whatsapp', 'telegram', 'instagram', 'email', 'persona') then raise exception 'Scegli come vuoi essere contattato'; end if;
    if v_tipo_contatto = 'persona' then v_contatto := null;
    elsif v_contatto is null or char_length(v_contatto) > 100 then raise exception 'Scrivi il contatto (massimo 100 caratteri)';
    end if;
    if v_messaggio is not null and char_length(v_messaggio) > 300 then raise exception 'Il messaggio può avere al massimo 300 caratteri'; end if;
    if char_length(v_dispositivo) < 16 or char_length(v_dispositivo) > 64 then raise exception 'Dispositivo non riconosciuto, ricarica la pagina'; end if;
    if _chat_ha_parolacce(v_nome) or (v_messaggio is not null and _chat_ha_parolacce(v_messaggio)) then
        raise exception 'Messaggio non consentito: contiene linguaggio non ammesso';
    end if;
    if v_messaggio is not null and _chat_ha_link_esterno(v_messaggio) then
        raise exception 'Messaggio non consentito: niente link nel messaggio';
    end if;
    if p_righe is null or jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) = 0 then raise exception 'Nessuna riga nella richiesta'; end if;
    if jsonb_array_length(p_righe) > 50 then raise exception 'Troppi oggetti in una sola richiesta'; end if;
    if not exists (select 1 from auth.users where id = p_proprietario_id) then raise exception 'Proprietario non trovato'; end if;
    if auth.uid() is not null and auth.uid() = p_proprietario_id then raise exception 'Non puoi inviare una richiesta a te stesso'; end if;

    if exists (select 1 from blocchi_ospiti where proprietario_id = p_proprietario_id and dispositivo = v_dispositivo) then
        raise exception 'Non puoi più inviare richieste a questa persona';
    end if;

    select count(*) into v_in_attesa from richieste_scambio rs
    where rs.ospite_dispositivo = v_dispositivo
      and exists (select 1 from richieste_scambio_righe r where r.richiesta_id = rs.id and r.stato_riga = 'in_attesa');
    if v_in_attesa >= 3 then raise exception 'Hai già 3 richieste in attesa: aspetta una risposta prima di inviarne altre'; end if;

    select count(*) into v_in_attesa from richieste_scambio rs
    where rs.proprietario_id = p_proprietario_id and rs.codice_rq is not null
      and exists (select 1 from richieste_scambio_righe r where r.richiesta_id = rs.id and r.stato_riga = 'in_attesa');
    if v_in_attesa >= 20 then raise exception 'Questa persona ha già troppe richieste in attesa, riprova più avanti'; end if;

    v_codice := _genera_codice_rq();
    insert into richieste_scambio (richiedente_id, proprietario_id, codice_rq, ospite_nome, ospite_contatto_tipo, ospite_contatto, ospite_messaggio, ospite_dispositivo)
    values (null, p_proprietario_id, v_codice, v_nome, v_tipo_contatto, v_contatto, v_messaggio, v_dispositivo)
    returning id into v_richiesta_id;

    select id into v_binder_scambio_id from binders where owner_id = p_proprietario_id and tipo = 'scambio';
    select id into v_scaffale_scambio_id from scaffali where owner_id = p_proprietario_id and tipo = 'scambio';

    for v_riga in select * from jsonb_array_elements(p_righe)
    loop
        v_tipo := v_riga->>'tipo';
        v_oggetto_id := (v_riga->>'oggetto_id')::uuid;
        v_quantita := coalesce((v_riga->>'quantita')::integer, 1);
        if v_quantita < 1 then raise exception 'Quantità non valida per un oggetto della richiesta'; end if;

        if v_tipo = 'carta' then
            select c.* into v_carta from carte c where c.id = v_oggetto_id and c.owner_id = p_proprietario_id and c.stato = 'collezione';
            if v_carta is null then raise exception 'Carta non trovata o non più del proprietario indicato'; end if;
            select bc.quantita_offerta into v_offerta from binder_carte bc where bc.binder_id = v_binder_scambio_id and bc.carta_id = v_oggetto_id;
            if v_offerta is null or v_offerta < v_quantita then raise exception 'Quantità richiesta superiore a quella offerta per questa carta'; end if;
            v_prezzo := v_carta.prezzo;
            v_snapshot := jsonb_build_object(
                'nome', v_carta.nome, 'codice', v_carta.codice, 'lingua', v_carta.lingua,
                'condizione', v_carta.condizione, 'reverse_holo', v_carta.reverse_holo,
                'first_ed', v_carta.first_ed, 'url', v_carta.url, 'immagine', v_carta.immagine,
                'sigillata_originale', v_carta.sigillata_originale, 'note', v_carta.note,
                'variante', v_carta.variante, 'prezzo', v_prezzo, 'quantita', v_quantita,
                'richiedente_id', null, 'ospite', true, 'proprietario_id', p_proprietario_id, 'data', now());
            insert into richieste_scambio_righe (richiesta_id, richiedente_id, proprietario_id, carta_id, quantita_richiesta, prezzo_congelato, snapshot)
            values (v_richiesta_id, null, p_proprietario_id, v_oggetto_id, v_quantita, v_prezzo, v_snapshot);

        elsif v_tipo = 'sealed' then
            select p.* into v_prodotto from prodotti_sealed p where p.id = v_oggetto_id and p.owner_id = p_proprietario_id and p.stato = 'collezione';
            if v_prodotto is null then raise exception 'Prodotto sealed non trovato o non più del proprietario indicato'; end if;
            select sp.quantita_offerta into v_offerta from scaffale_prodotti sp where sp.scaffale_id = v_scaffale_scambio_id and sp.prodotto_id = v_oggetto_id;
            if v_offerta is null or v_offerta < v_quantita then raise exception 'Quantità richiesta superiore a quella offerta per questo prodotto'; end if;
            v_prezzo := v_prodotto.prezzo;
            v_snapshot := jsonb_build_object(
                'nome', v_prodotto.nome, 'codice', v_prodotto.codice, 'set_espansione', v_prodotto.set_espansione,
                'lingua', v_prodotto.lingua, 'integrita_packaging', v_prodotto.integrita_packaging,
                'immagine', v_prodotto.immagine, 'note', v_prodotto.note, 'prezzo', v_prezzo, 'quantita', v_quantita,
                'richiedente_id', null, 'ospite', true, 'proprietario_id', p_proprietario_id, 'data', now());
            insert into richieste_scambio_righe (richiesta_id, richiedente_id, proprietario_id, prodotto_sealed_id, quantita_richiesta, prezzo_congelato, snapshot)
            values (v_richiesta_id, null, p_proprietario_id, v_oggetto_id, v_quantita, v_prezzo, v_snapshot);
        else
            raise exception 'Tipo oggetto non riconosciuto: %', v_tipo;
        end if;
    end loop;

    insert into activity_log (user_id, source, action, details)
    values (p_proprietario_id, 'sito', 'richiesta_scambio_ricevuta', jsonb_build_object('richiesta_id', v_richiesta_id, 'ospite', true, 'codice', v_codice));

    return v_codice;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.invia_richiesta_scambio(p_proprietario_id uuid, p_righe jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_richiedente_id uuid := auth.uid();
    v_richiesta_id uuid;
    v_riga jsonb;
    v_tipo text;
    v_oggetto_id uuid;
    v_quantita integer;
    v_binder_scambio_id uuid;
    v_scaffale_scambio_id uuid;
    v_carta record;
    v_prodotto record;
    v_offerta integer;
    v_snapshot jsonb;
    v_prezzo numeric;
begin
    if v_richiedente_id is null then
        raise exception 'Non autenticato';
    end if;
    if v_richiedente_id = p_proprietario_id then
        raise exception 'Non puoi inviare una richiesta a te stesso';
    end if;
    if jsonb_array_length(p_righe) = 0 then
        raise exception 'Nessuna riga nella richiesta';
    end if;

    insert into richieste_scambio (richiedente_id, proprietario_id)
    values (v_richiedente_id, p_proprietario_id)
    returning id into v_richiesta_id;

    select id into v_binder_scambio_id from binders where owner_id = p_proprietario_id and tipo = 'scambio';
    select id into v_scaffale_scambio_id from scaffali where owner_id = p_proprietario_id and tipo = 'scambio';

    for v_riga in select * from jsonb_array_elements(p_righe)
    loop
        v_tipo := v_riga->>'tipo';
        v_oggetto_id := (v_riga->>'oggetto_id')::uuid;
        v_quantita := coalesce((v_riga->>'quantita')::integer, 1);
        if v_quantita < 1 then
            raise exception 'Quantità non valida per un oggetto della richiesta';
        end if;

        if v_tipo = 'carta' then
            select c.* into v_carta from carte c where c.id = v_oggetto_id and c.owner_id = p_proprietario_id and c.stato = 'collezione';
            if v_carta is null then
                raise exception 'Carta non trovata o non più del proprietario indicato';
            end if;
            select bc.quantita_offerta into v_offerta
            from binder_carte bc where bc.binder_id = v_binder_scambio_id and bc.carta_id = v_oggetto_id;
            if v_offerta is null or v_offerta < v_quantita then
                raise exception 'Quantità richiesta superiore a quella offerta per questa carta';
            end if;

            v_prezzo := v_carta.prezzo;
            v_snapshot := jsonb_build_object(
                'nome', v_carta.nome, 'codice', v_carta.codice, 'lingua', v_carta.lingua,
                'condizione', v_carta.condizione, 'reverse_holo', v_carta.reverse_holo,
                'first_ed', v_carta.first_ed, 'url', v_carta.url, 'immagine', v_carta.immagine,
                'sigillata_originale', v_carta.sigillata_originale, 'note', v_carta.note,
                'variante', v_carta.variante,  -- VARIANTE (2026-09-20)
                'prezzo', v_prezzo, 'quantita', v_quantita,
                'richiedente_id', v_richiedente_id, 'proprietario_id', p_proprietario_id,
                'data', now()
            );

            insert into richieste_scambio_righe
                (richiesta_id, richiedente_id, proprietario_id, carta_id, quantita_richiesta, prezzo_congelato, snapshot)
            values
                (v_richiesta_id, v_richiedente_id, p_proprietario_id, v_oggetto_id, v_quantita, v_prezzo, v_snapshot);

        elsif v_tipo = 'sealed' then
            select p.* into v_prodotto from prodotti_sealed p where p.id = v_oggetto_id and p.owner_id = p_proprietario_id and p.stato = 'collezione';
            if v_prodotto is null then
                raise exception 'Prodotto sealed non trovato o non più del proprietario indicato';
            end if;
            select sp.quantita_offerta into v_offerta
            from scaffale_prodotti sp where sp.scaffale_id = v_scaffale_scambio_id and sp.prodotto_id = v_oggetto_id;
            if v_offerta is null or v_offerta < v_quantita then
                raise exception 'Quantità richiesta superiore a quella offerta per questo prodotto';
            end if;

            v_prezzo := v_prodotto.prezzo;
            v_snapshot := jsonb_build_object(
                'nome', v_prodotto.nome, 'codice', v_prodotto.codice, 'set_espansione', v_prodotto.set_espansione,
                'lingua', v_prodotto.lingua, 'integrita_packaging', v_prodotto.integrita_packaging,
                'immagine', v_prodotto.immagine, 'note', v_prodotto.note, 'prezzo', v_prezzo, 'quantita', v_quantita,
                'richiedente_id', v_richiedente_id, 'proprietario_id', p_proprietario_id,
                'data', now()
            );

            insert into richieste_scambio_righe
                (richiesta_id, richiedente_id, proprietario_id, prodotto_sealed_id, quantita_richiesta, prezzo_congelato, snapshot)
            values
                (v_richiesta_id, v_richiedente_id, p_proprietario_id, v_oggetto_id, v_quantita, v_prezzo, v_snapshot);
        else
            raise exception 'Tipo oggetto non riconosciuto: %', v_tipo;
        end if;
    end loop;

    insert into activity_log (user_id, source, action, details)
    values (p_proprietario_id, 'sito', 'richiesta_scambio_ricevuta', jsonb_build_object('richiesta_id', v_richiesta_id, 'richiedente_id', v_richiedente_id));

    return v_richiesta_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and deleted_at is null
  )
  and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_binder_id_owner(p_owner_id uuid, p_tipo text, p_location_valore text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT id FROM binders
  WHERE owner_id = p_owner_id
    AND tipo = p_tipo
    AND (p_location_valore IS NULL OR location_valore = p_location_valore)
  LIMIT 1;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_binder_pubblico(p_binder_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, prezzo_obiettivo numeric, note text, url text, immagine text, riservato integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_binder record;
begin
    select b.* into v_binder from public.binders b where b.id = p_binder_id and b.stato_pubblicazione = 'pubblico';
    if v_binder is null then
        return;
    end if;
    if v_binder.tipo = 'location' then
        return query
        select c.id, c.nome, c.codice, c.lingua, c.condizione, c.qty, c.prezzo, null::numeric as prezzo_obiettivo, c.note, c.url, c.immagine, 0::integer as riservato
        from public.carte c
        where c.owner_id = v_binder.owner_id
          and c.location = v_binder.location_valore
          and c.stato = 'collezione'
        order by c.nome;
    elsif v_binder.tipo = 'extra' then
        return query
        select c.id, c.nome, c.codice, c.lingua, c.condizione, c.qty, c.prezzo, null::numeric as prezzo_obiettivo, c.note, c.url, c.immagine, 0::integer as riservato
        from public.carte c
        join public.binder_carte bc on bc.carta_id = c.id
        where bc.binder_id = p_binder_id
          and bc.owner_id = v_binder.owner_id
          and c.owner_id = v_binder.owner_id
          and c.stato = 'collezione'
        order by c.nome;
    elsif v_binder.tipo = 'wishlist' then
        return query
        select w.id, w.nome, w.codice, w.lingua, w.condizione, w.qty, w.prezzo, w.prezzo_obiettivo, w.note, w.url, w.immagine, 0::integer as riservato
        from public.wishlist w
        where w.owner_id = v_binder.owner_id
        order by w.nome;
    elsif v_binder.tipo = 'scambio' then
        return query
        select c.id, c.nome, c.codice, c.lingua, c.condizione, bc.quantita_offerta as qty, c.prezzo, null::numeric as prezzo_obiettivo, c.note, c.url, c.immagine,
               coalesce((select sum(rsr.quantita_richiesta)::integer from public.richieste_scambio_righe rsr
                         where rsr.carta_id = c.id and rsr.stato_riga = 'accettata'), 0) as riservato
        from public.carte c
        join public.binder_carte bc on bc.carta_id = c.id
        where bc.binder_id = p_binder_id
          and bc.owner_id = v_binder.owner_id
          and c.owner_id = v_binder.owner_id
          and c.stato = 'collezione'
          and bc.quantita_offerta > 0
        order by c.nome;
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_binder_pubblico_info(p_binder_id uuid)
 RETURNS TABLE(nome text, tipo text, location_valore text, owner_id uuid, layout text, colore text, nickname text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select b.nome, b.tipo, b.location_valore, b.owner_id, b.layout, b.colore, p.nickname
    from public.binders b
    left join public.preferenze_utente p on p.owner_id = b.owner_id
    where b.id = p_binder_id and b.stato_pubblicazione = 'pubblico';
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_card_back_approvata(p_owner_id uuid, p_binder_id uuid)
 RETURNS TABLE(storage_path text, source text, metadata jsonb, reviewed_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT storage_path, source, metadata, reviewed_at
  FROM user_media
  WHERE user_id = p_owner_id
    AND binder_id = p_binder_id
    AND slot = 'card_back'
    AND status = 'approved'
  LIMIT 1;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_colore_cornice_pubblico(p_owner_id uuid)
 RETURNS TABLE(colore_principale text, colore_secondario text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT p.colore_principale, p.colore_secondario
    FROM public.profiles p
    WHERE p.id = p_owner_id;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_contributi_gruppo()
 RETURNS TABLE(miei bigint, persone_aiutate bigint, gruppo bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_io UUID := auth.uid();
BEGIN
    IF v_io IS NULL THEN
        RETURN QUERY SELECT 0::BIGINT, 0::BIGINT, 0::BIGINT;
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        -- I miei: quante volte ho completato il lavoro di qualcun altro.
        (SELECT count(*) FROM activity_log
          WHERE action = 'aiuto_gruppo' AND user_id = v_io),
        -- Quante persone diverse ho aiutato. Sempre dalle MIE righe.
        (SELECT count(DISTINCT details->>'owner') FROM activity_log
          WHERE action = 'aiuto_gruppo' AND user_id = v_io),
        -- Il totale del gruppo: UN NUMERO SOLO, mai spezzato per utente.
        -- E' il punto in cui il livello intermedio vive o muore: non
        -- aggiungere qui un GROUP BY user_id "per comodita'".
        (SELECT count(*) FROM activity_log
          WHERE action = 'aiuto_gruppo');
END;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_foto_carte(p_carta_ids uuid[])
 RETURNS TABLE(carta_id uuid, tipo text, etichetta text, storage_path text, creato_il timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select f.carta_id, f.tipo, f.etichetta, f.storage_path, f.creato_il
    from foto_carte f
    where f.tabella = 'carte'
      and f.carta_id = any(p_carta_ids)
      and coalesce(array_length(p_carta_ids, 1), 0) <= 200
      and (f.owner_id = auth.uid() or _carta_in_binder_pubblico(f.carta_id))
    order by f.carta_id,
             case f.tipo when 'fronte' then 0 when 'retro' then 1 else 2 end,
             f.creato_il;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_foto_profilo(p_user_ids uuid[])
 RETURNS TABLE(user_id uuid, storage_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select m.user_id, m.storage_path
    from user_media m
    where auth.uid() is not null
      and coalesce(array_length(p_user_ids, 1), 0) <= 100
      and m.user_id = any(p_user_ids)
      and m.slot = 'profilo' and m.binder_id is null and m.scaffale_id is null
      and m.status = 'approved' and m.source = 'upload';
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_media_binder_pubblico(p_binder_id uuid)
 RETURNS TABLE(slot text, storage_path text, source text, metadata jsonb)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select um.slot, um.storage_path, um.source, um.metadata
    from public.user_media um
    join public.binders b on b.id = um.binder_id
    where um.binder_id = p_binder_id
      and um.status = 'approved'
      and b.stato_pubblicazione = 'pubblico';
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_richiesta_ospite(p_codice text)
 RETURNS TABLE(nome text, quantita integer, stato_riga text, motivo_chiusura text, prezzo numeric, immagine text, creato_il timestamp with time zone, proprietario_nickname text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_codice text := upper(regexp_replace(coalesce(p_codice, ''), '[^A-Za-z0-9]', '', 'g'));
begin
    if v_codice like 'RQ%' then v_codice := substr(v_codice, 3); end if;
    if char_length(v_codice) <> 4 then return; end if;
    v_codice := 'RQ-' || v_codice;
    perform _scadi_richieste_ospite();
    return query
        select coalesce(r.snapshot->>'nome', r.snapshot->>'codice'), r.quantita_richiesta, r.stato_riga, r.motivo_chiusura,
               r.prezzo_congelato, r.snapshot->>'immagine', rs.creato_il, pu.nickname
        from richieste_scambio rs
        join richieste_scambio_righe r on r.richiesta_id = rs.id
        left join preferenze_utente pu on pu.owner_id = rs.proprietario_id
        where rs.codice_rq = v_codice
        order by r.creato_il, r.id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_scaffale_pubblico(p_scaffale_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, set_espansione text, lingua text, integrita_packaging text, qty integer, prezzo numeric, note text, immagine text, riservato integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_scaffale record;
begin
    select * into v_scaffale from public.scaffali where scaffali.id = p_scaffale_id and stato_pubblicazione = 'pubblico';
    if v_scaffale is null then
        return;
    end if;

    if v_scaffale.tipo = 'scambio' then
        return query
        select p.id, p.nome, p.codice, p.set_espansione, p.lingua,
               p.integrita_packaging, sp.quantita_offerta as qty, p.prezzo, p.note, p.immagine,
               coalesce((select sum(rsr.quantita_richiesta)::integer from public.richieste_scambio_righe rsr
                         where rsr.prodotto_sealed_id = p.id and rsr.stato_riga = 'accettata'), 0) as riservato
        from public.prodotti_sealed p
        join public.scaffale_prodotti sp on sp.prodotto_id = p.id
        where sp.scaffale_id = p_scaffale_id
          and sp.owner_id = v_scaffale.owner_id
          and p.owner_id = v_scaffale.owner_id
          and p.stato = 'collezione'
          and sp.quantita_offerta > 0
        order by sp.ordine asc nulls last, p.nome;
    else
        return query
        select p.id, p.nome, p.codice, p.set_espansione, p.lingua,
               p.integrita_packaging, p.qty, p.prezzo, p.note, p.immagine, 0::integer as riservato
        from public.prodotti_sealed p
        join public.scaffale_prodotti sp on sp.prodotto_id = p.id
        where sp.scaffale_id = p_scaffale_id
          and sp.owner_id = v_scaffale.owner_id
          and p.owner_id = v_scaffale.owner_id
          and p.stato = 'collezione'
        order by sp.ordine asc nulls last, p.nome;
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_scaffale_pubblico_info(p_scaffale_id uuid)
 RETURNS TABLE(nome text, tipo text, owner_id uuid, nickname text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select s.nome, s.tipo, s.owner_id, p.nickname
    from public.scaffali s
    left join public.preferenze_utente p on p.owner_id = s.owner_id
    where s.id = p_scaffale_id and s.stato_pubblicazione = 'pubblico';
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_scaffale_scambio_pubblico(p_owner_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select s.id
    from public.scaffali s
    where s.owner_id = p_owner_id and s.tipo = 'scambio' and s.stato_pubblicazione = 'pubblico'
    order by s.created_at
    limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_scambio_condiviso(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, note text, url text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id, nome, codice, lingua, condizione, qty, prezzo,
           note, url, immagine
    from public.carte
    where owner_id = p_owner_id
      and location = 'SCAMBIO'
      and stato = 'collezione'
    order by nome;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_scambio_per_proposta(p_altro uuid)
 RETURNS TABLE(owner_id uuid, tipo text, oggetto_id uuid, nome text, codice text, lingua text, condizione text, variante text, integrita text, immagine text, prezzo numeric, disponibili integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with io as (select auth.uid() as id),
  chi as (
    select io.id as owner_id from io where io.id is not null
    union
    select p_altro from io
     where io.id is not null and p_altro is not null and p_altro <> io.id
       and not exists (select 1 from preferenze_utente pu where pu.owner_id = p_altro and pu.nascondi_scambio_da_match)
       and not exists (select 1 from blocchi_chat bl
                        where (bl.blocca_id = io.id and bl.bloccato_id = p_altro) or (bl.blocca_id = p_altro and bl.bloccato_id = io.id))
  ),
  voci as (
    select c.owner_id, 'carta'::text as tipo, c.id as oggetto_id, c.nome, c.codice, c.lingua, c.condizione,
           c.variante, null::text as integrita, c.immagine, c.prezzo,
           (least(bc.quantita_offerta, coalesce(c.qty, 1)) - coalesce((select sum(r.quantita_richiesta) from richieste_scambio_righe r
              where r.carta_id = c.id and r.stato_riga = 'accettata'), 0))::integer as disponibili
      from chi
      join binders b on b.owner_id = chi.owner_id and b.tipo = 'scambio'
      join binder_carte bc on bc.binder_id = b.id and bc.quantita_offerta > 0
      join carte c on c.id = bc.carta_id and c.owner_id = chi.owner_id and c.stato = 'collezione'
    union all
    select p.owner_id, 'sealed'::text, p.id, p.nome, p.codice, p.lingua, null::text,
           null::text, p.integrita_packaging, p.immagine, p.prezzo,
           (least(sp.quantita_offerta, coalesce(p.qty, 1)) - coalesce((select sum(r.quantita_richiesta) from richieste_scambio_righe r
              where r.prodotto_sealed_id = p.id and r.stato_riga = 'accettata'), 0))::integer
      from chi
      join scaffali s on s.owner_id = chi.owner_id and s.tipo = 'scambio'
      join scaffale_prodotti sp on sp.scaffale_id = s.id and sp.quantita_offerta > 0
      join prodotti_sealed p on p.id = sp.prodotto_id and p.owner_id = chi.owner_id and p.stato = 'collezione'
  )
  select * from voci where disponibili > 0 order by owner_id, tipo, nome;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_sealed_condiviso(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, note text, url text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id, nome, codice, lingua, condizione, qty, prezzo,
           note, url, immagine
    from public.carte
    where owner_id = p_owner_id
      and tipo = 'sealed'
      and stato = 'collezione'
      and location = 'SCAMBIO'
    order by nome;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_stato_claim_gruppo(p_soglia_minuti integer DEFAULT 10)
 RETURNS TABLE(id uuid, dispositivo text, claimed_by uuid, claimed_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select id, dispositivo, claimed_by, claimed_at
  from carte
  where stato = 'collezione'
    and claimed_by is not null
    and claimed_at > (now() - (p_soglia_minuti || ' minutes')::interval)
  order by claimed_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_variazioni_da(p_da timestamp with time zone)
 RETURNS TABLE(oggetto_id uuid, tabella text, prezzo_base numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    with dopo as (
        select s.carta_id, s.tabella, count(*) as n_dopo
        from public.storico_prezzi s
        where s.owner_id = auth.uid()
          and s.registrato_il > p_da
        group by s.carta_id, s.tabella
    ),
    prima as (
        select distinct on (s.carta_id, s.tabella)
               s.carta_id, s.tabella, s.prezzo
        from public.storico_prezzi s
        join dopo d on d.carta_id = s.carta_id and d.tabella = s.tabella
        where s.owner_id = auth.uid()
          and s.registrato_il <= p_da
        order by s.carta_id, s.tabella, s.registrato_il desc
    ),
    risolto as (
        select d.carta_id, d.tabella,
               coalesce(
                   p.prezzo,
                   case when d.n_dopo = 1 then
                       case d.tabella
                           when 'carte' then
                               (select c.prezzo_precedente from public.carte c where c.id = d.carta_id)
                           when 'prodotti_sealed' then
                               (select b.prezzo_precedente from public.prodotti_sealed b where b.id = d.carta_id)
                       end
                   end
               ) as prezzo_base
        from dopo d
        left join prima p on p.carta_id = d.carta_id and p.tabella = d.tabella
    )
    select r.carta_id, r.tabella, r.prezzo_base
    from risolto r
    where r.prezzo_base is not null
    order by r.tabella, r.carta_id;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_wishlist_condivisa(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, prezzo_obiettivo numeric, note text, url text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select w.id, w.nome, w.codice, w.lingua, w.condizione, w.qty, w.prezzo,
           w.prezzo_obiettivo, w.note, w.url, w.immagine
    from public.wishlist w
    where w.owner_id = p_owner_id
      and exists (select 1 from public.binders b
                  where b.owner_id = p_owner_id and b.tipo = 'wishlist' and b.stato_pubblicazione = 'pubblico')
    order by w.nome;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_wishlist_sealed_condivisa(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, set_espansione text, lingua text, integrita_minima text, qty integer, prezzo_obiettivo numeric, note text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select w.id, w.nome, w.codice, w.set_espansione, w.lingua, w.integrita_minima, w.qty,
           w.prezzo_obiettivo, w.note, w.immagine
    from public.wishlist_sealed w
    where w.owner_id = p_owner_id
      and exists (select 1 from public.binders b
                  where b.owner_id = p_owner_id and b.tipo = 'wishlist' and b.stato_pubblicazione = 'pubblico')
    order by w.nome;
$function$
;

CREATE OR REPLACE FUNCTION public.log_admin_action(p_action text, p_target uuid, p_details jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then
    raise exception 'Solo un admin puo'' scrivere nel registro admin';
  end if;
  insert into public.admin_audit_log (admin_id, action, target_user_id, details)
  values (auth.uid(), p_action, p_target, p_details);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ordini_annullato_resta_annullato()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  -- Restano fermi SOLO i campi dell'esito: stato, risultato, errore_msg,
  -- completato_il. Gli altri si possono ancora cambiare, perché
  -- admin_hard_delete_user azzera creato_da / preso_in_carico_da degli
  -- ordini dell'utente cancellato (altrimenti la chiave esterna verso
  -- auth.users bloccherebbe la cancellazione). Nessun errore: l'UPDATE
  -- dell'estensione riesce, ma non cambia l'esito.
  if old.stato = 'annullato' then
    new.stato := old.stato;
    new.risultato := old.risultato;
    new.errore_msg := old.errore_msg;
    new.completato_il := old.completato_il;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ottieni_nicknames(p_owner_ids uuid[])
 RETURNS TABLE(owner_id uuid, nickname text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if auth.uid() is null then raise exception 'Non autenticato'; end if;
    return query select p.owner_id, p.nickname from preferenze_utente p where p.owner_id = any(p_owner_ids);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ottieni_o_crea_conversazione(p_altro_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_me uuid := auth.uid();
    v_a uuid; v_b uuid;
    v_id uuid;
    v_nuove_oggi integer;
begin
    if v_me is null then raise exception 'Non autenticato'; end if;
    if v_me = p_altro_id then raise exception 'Non puoi aprire una chat con te stesso'; end if;

    -- AGGIUNTO (2026-09-24, sql/72): stesso controllo di invia_messaggio.
    if _chat_utente_vietato(v_me) or _chat_utente_vietato(p_altro_id) then
        raise exception 'Chat non disponibile per questo account';
    end if;

    if exists (select 1 from blocchi_chat where (blocca_id = v_me and bloccato_id = p_altro_id)
                                              or (blocca_id = p_altro_id and bloccato_id = v_me)) then
        raise exception 'Contatto non disponibile';
    end if;

    v_a := least(v_me, p_altro_id);
    v_b := greatest(v_me, p_altro_id);

    select id into v_id from conversazioni where owner_a = v_a and owner_b = v_b;
    if v_id is not null then return v_id; end if;

    -- rate limit: max 20 nuove conversazioni al giorno per utente
    select count(*) into v_nuove_oggi from conversazioni
    where (owner_a = v_me or owner_b = v_me) and creato_il > now() - interval '1 day';
    if v_nuove_oggi >= 20 then
        raise exception 'Hai raggiunto il limite di nuove conversazioni per oggi';
    end if;

    insert into conversazioni (owner_a, owner_b) values (v_a, v_b)
    on conflict (owner_a, owner_b) do nothing
    returning id into v_id;

    if v_id is null then
        select id into v_id from conversazioni where owner_a = v_a and owner_b = v_b;
    end if;
    return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.polvere_saldo()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT COALESCE(SUM(quantita), 0)::integer
    FROM inventario_ricompense
    WHERE owner_id = auth.uid() AND tipo = 'polvere';
$function$
;

CREATE OR REPLACE FUNCTION public.proponi_scambio(p_destinatario uuid, p_ricevo jsonb, p_do jsonb, p_euro_do numeric DEFAULT 0, p_euro_ricevo numeric DEFAULT 0, p_sostituisce uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_id uuid;
  v_vecchia record;
  v_lato text;
  v_voci jsonb;
  v_voce jsonb;
  v_tipo text;
  v_oggetto uuid;
  v_quantita integer;
  v_da uuid;
  v_a uuid;
  v_carta record;
  v_prodotto record;
  v_disp integer;
  v_prezzo numeric;
  v_snapshot jsonb;
  v_visti text[] := '{}';
  v_euro_do numeric := round(coalesce(p_euro_do, 0), 2);
  v_euro_ricevo numeric := round(coalesce(p_euro_ricevo, 0), 2);
  v_n_ricevo integer := case when jsonb_typeof(p_ricevo) = 'array' then jsonb_array_length(p_ricevo) else 0 end;
  v_n_do integer := case when jsonb_typeof(p_do) = 'array' then jsonb_array_length(p_do) else 0 end;
begin
  if v_io is null then raise exception 'Non autenticato'; end if;
  if p_destinatario is null or p_destinatario = v_io then raise exception 'Scegli con chi fare lo scambio'; end if;
  if not exists (select 1 from profiles where id = p_destinatario and deleted_at is null
                   and (banned_until is null or banned_until <= now())) then
    raise exception 'Questa persona non può ricevere proposte';
  end if;
  if exists (select 1 from blocchi_chat where (blocca_id = v_io and bloccato_id = p_destinatario)
                                           or (blocca_id = p_destinatario and bloccato_id = v_io)) then
    raise exception 'Contatto non disponibile';
  end if;
  if v_n_ricevo + v_n_do = 0 then raise exception 'Metti almeno un oggetto nella proposta'; end if;
  if v_n_ricevo > 40 or v_n_do > 40 then raise exception 'Al massimo 40 oggetti per parte'; end if;
  if v_euro_do < 0 or v_euro_ricevo < 0 or v_euro_do > 10000 or v_euro_ricevo > 10000 then
    raise exception 'Importo non valido';
  end if;
  if v_euro_do > 0 and v_euro_ricevo > 0 then raise exception 'Gli euro li mette una parte sola'; end if;
  if v_n_ricevo > 0 and exists (select 1 from preferenze_utente where owner_id = p_destinatario and nascondi_scambio_da_match) then
    raise exception 'Lo Scambio di questa persona non è visibile';
  end if;

  perform _scadi_proposte();

  if p_sostituisce is not null then
    select * into v_vecchia from richieste_scambio where id = p_sostituisce for update;
    if v_vecchia is null or v_vecchia.tipo <> 'proposta' or v_vecchia.stato_proposta <> 'in_attesa'
       or not ((v_vecchia.richiedente_id = v_io and v_vecchia.proprietario_id = p_destinatario)
            or (v_vecchia.proprietario_id = v_io and v_vecchia.richiedente_id = p_destinatario)) then
      raise exception 'La proposta da cambiare non è più in attesa';
    end if;
    update richieste_scambio_righe
       set stato_riga = 'annullata', motivo_chiusura = 'sostituito_altro_accordo', aggiornato_il = now()
     where richiesta_id = p_sostituisce and stato_riga = 'in_attesa';
    update richieste_scambio
       set stato_proposta = 'superata', stato = 'chiusa', motivo_chiusura = 'sostituito_altro_accordo',
           chiusa_da = v_io, aggiornato_il = now()
     where id = p_sostituisce;
  end if;

  insert into richieste_scambio (richiedente_id, proprietario_id, tipo, stato, stato_proposta,
                                 euro_da_richiedente, euro_da_proprietario, sostituisce_id, scade_il, aggiornato_il)
  values (v_io, p_destinatario, 'proposta', 'aperta', 'in_attesa',
          v_euro_do, v_euro_ricevo, p_sostituisce, now() + interval '14 days', now())
  returning id into v_id;

  foreach v_lato in array array['ricevo', 'do'] loop
    v_voci := case when v_lato = 'ricevo' then p_ricevo else p_do end;
    if v_voci is null or jsonb_typeof(v_voci) <> 'array' then continue; end if;
    v_da := case when v_lato = 'ricevo' then p_destinatario else v_io end;   -- chi dà
    v_a  := case when v_lato = 'ricevo' then v_io else p_destinatario end;   -- chi riceve
    for v_voce in select * from jsonb_array_elements(v_voci) loop
      v_tipo := v_voce->>'tipo';
      v_oggetto := (v_voce->>'oggetto_id')::uuid;
      v_quantita := coalesce((v_voce->>'quantita')::integer, 1);
      if v_quantita < 1 then raise exception 'Quantità non valida'; end if;
      if (coalesce(v_tipo, '') || ':' || v_oggetto::text) = any(v_visti) then
        raise exception 'Lo stesso oggetto è due volte nella proposta';
      end if;
      v_visti := v_visti || (coalesce(v_tipo, '') || ':' || v_oggetto::text);
      v_disp := _scambio_disponibile(v_da, v_tipo, v_oggetto);

      if v_tipo = 'carta' then
        select * into v_carta from carte where id = v_oggetto and owner_id = v_da and stato = 'collezione';
        if v_carta is null or v_disp is null then raise exception 'Una carta della proposta non è più nello Scambio'; end if;
        if v_disp < v_quantita then
          raise exception '%: nello Scambio ne restano %', coalesce(v_carta.nome, v_carta.codice, 'una carta'), greatest(v_disp, 0);
        end if;
        v_prezzo := v_carta.prezzo;
        v_snapshot := jsonb_build_object(
          'nome', v_carta.nome, 'codice', v_carta.codice, 'lingua', v_carta.lingua,
          'condizione', v_carta.condizione, 'reverse_holo', v_carta.reverse_holo,
          'first_ed', v_carta.first_ed, 'url', v_carta.url, 'immagine', v_carta.immagine,
          'sigillata_originale', v_carta.sigillata_originale, 'note', v_carta.note,
          'variante', v_carta.variante, 'prezzo', v_prezzo, 'quantita', v_quantita,
          'richiedente_id', v_a, 'proprietario_id', v_da, 'data', now());
        insert into richieste_scambio_righe
          (richiesta_id, richiedente_id, proprietario_id, carta_id, quantita_richiesta, prezzo_congelato, snapshot)
        values (v_id, v_a, v_da, v_oggetto, v_quantita, v_prezzo, v_snapshot);

      elsif v_tipo = 'sealed' then
        select * into v_prodotto from prodotti_sealed where id = v_oggetto and owner_id = v_da and stato = 'collezione';
        if v_prodotto is null or v_disp is null then raise exception 'Un prodotto della proposta non è più nello Scambio'; end if;
        if v_disp < v_quantita then
          raise exception '%: nello Scambio ne restano %', coalesce(v_prodotto.nome, v_prodotto.codice, 'un prodotto'), greatest(v_disp, 0);
        end if;
        v_prezzo := v_prodotto.prezzo;
        v_snapshot := jsonb_build_object(
          'nome', v_prodotto.nome, 'codice', v_prodotto.codice, 'set_espansione', v_prodotto.set_espansione,
          'lingua', v_prodotto.lingua, 'integrita_packaging', v_prodotto.integrita_packaging,
          'immagine', v_prodotto.immagine, 'note', v_prodotto.note, 'prezzo', v_prezzo, 'quantita', v_quantita,
          'richiedente_id', v_a, 'proprietario_id', v_da, 'data', now());
        insert into richieste_scambio_righe
          (richiesta_id, richiedente_id, proprietario_id, prodotto_sealed_id, quantita_richiesta, prezzo_congelato, snapshot)
        values (v_id, v_a, v_da, v_oggetto, v_quantita, v_prezzo, v_snapshot);

      else
        raise exception 'Tipo oggetto non riconosciuto';
      end if;
    end loop;
  end loop;

  insert into activity_log (user_id, source, action, details)
  values (p_destinatario, 'sito', 'proposta_scambio_ricevuta', jsonb_build_object('richiesta_id', v_id, 'da', v_io));
  return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pulisci_storico_prezzi()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  delete from storico_prezzi sp
  where sp.registrato_il < now() - interval '30 days'
    and sp.id not in (
      select distinct on (carta_id, tabella, date_trunc('day', registrato_il))
        id
      from storico_prezzi
      where registrato_il < now() - interval '30 days'
      order by carta_id, tabella, date_trunc('day', registrato_il), registrato_il desc
    );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reclama_carte_per_controllo_prezzi(p_user_id uuid, p_owner_id_richiesto uuid DEFAULT NULL::uuid, p_solo_proprie boolean DEFAULT true, p_filtro_location text[] DEFAULT NULL::text[], p_solo_vecchie boolean DEFAULT false, p_giorni_minimi integer DEFAULT 3, p_lotto_size integer DEFAULT 3, p_ordine_id uuid DEFAULT NULL::uuid)
 RETURNS SETOF carte
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_soglia_claim timestamptz := now() - interval '10 minutes';
  v_soglia_vecchie timestamptz;
  v_lotto integer := least(greatest(coalesce(p_lotto_size, 3), 1), 10);
  v_owner uuid;
  v_filtro text[] := p_filtro_location;
  v_ha_filtro boolean;
  v_privati record;
  v_inizio timestamptz; -- sql/123: inizio dell'ordine in corso (null senza ordine)
begin
  -- p_user_id ignorato di proposito: vedi intestazione di sql/105.
  if v_uid is null then
    raise exception 'NON_AUTENTICATO';
  end if;
  v_owner := coalesce(p_owner_id_richiesto, v_uid);

  -- sql/108 (punto 26): ordine con parametri privati → proprietario e
  -- location letti qui, mai dal client. Ordine non più in corso: niente.
  if p_ordine_id is not null then
    select pp.owner_id, pp.locations,
           (o.tipo = 'controlla_prezzi' and o.stato = 'in_corso') as attivo,
           coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) as inizio
      into v_privati
      from ordini_parametri_privati pp
      join ordini o on o.id = pp.ordine_id
     where pp.ordine_id = p_ordine_id;
    if found then
      if not v_privati.attivo then
        return;
      end if;
      v_owner := v_privati.owner_id;
      v_filtro := v_privati.locations;
      v_inizio := v_privati.inizio;
      update ordini set attivo_il = now(), iniziato_il = coalesce(iniziato_il, v_inizio) where id = p_ordine_id; -- sql/120: l'ordine è vivo
    end if;
  end if;
  v_ha_filtro := v_filtro is not null and array_length(v_filtro, 1) is not null;

  if p_solo_vecchie then
    v_soglia_vecchie := now() - (p_giorni_minimi || ' days')::interval;
  end if;

  return query
  with reclamate as (
    update carte c
    set claimed_by = v_uid, claimed_at = now()
    where c.id in (
      select k.id from carte k
      where k.stato = 'collezione'
        and (p_solo_proprie = false or k.owner_id = v_owner)
        and (not v_ha_filtro or (k.owner_id = v_owner and k.location = any(v_filtro)))
        and (p_solo_vecchie = false or k.ultimo_controllo is null or k.ultimo_controllo < now() - make_interval(days => public._giorni_controllo_automatico(k.prezzo, p_giorni_minimi))) -- sql/152
        and (v_inizio is null or k.ultimo_controllo is null or k.ultimo_controllo < v_inizio)
        and (k.claimed_by is null or k.claimed_by = v_uid or k.claimed_at < v_soglia_claim)
      order by k.ultimo_controllo asc nulls first
      limit v_lotto
      for update skip locked
    )
    returning c.*
  )
  select x.*
  from reclamate r
  cross join lateral jsonb_populate_record(
    null::carte,
    case when r.owner_id = v_uid then to_jsonb(r)
    else jsonb_build_object(
      'id', r.id, 'owner_id', r.owner_id, 'url', r.url, 'lingua', r.lingua,
      'condizione', r.condizione, 'codice', r.codice, 'nome', r.nome,
      'prezzo', r.prezzo, 'stato', r.stato, 'ultimo_controllo', r.ultimo_controllo,
      'claimed_by', r.claimed_by, 'claimed_at', r.claimed_at,
      'sigillata_originale', r.sigillata_originale)
    end
  ) x;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reclama_lavoro(p_user_id uuid, p_dispositivo text, p_aiuta_gruppo boolean DEFAULT false, p_lotto_size integer DEFAULT 3, p_tipi text[] DEFAULT NULL::text[])
 RETURNS SETOF coda_lavoro
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_soglia_stallo timestamptz := now() - interval '10 minutes';
begin
  return query
  with eleggibili as (
    select id from coda_lavoro
    where (stato = 'pending' or (stato = 'in_corso' and claimed_at < v_soglia_stallo))
      and (p_aiuta_gruppo or creato_da = p_user_id)
      and (p_tipi is null or tipo = any(p_tipi))
    order by creato_il asc
    limit p_lotto_size
    for update skip locked
  )
  update coda_lavoro
  set stato = 'in_corso', claimed_by = p_user_id,
      claimed_at = now(), dispositivo = p_dispositivo
  where id in (select id from eleggibili)
  returning *;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reclama_prodotti_sealed_per_controllo_prezzi(p_user_id uuid, p_owner_id_richiesto uuid DEFAULT NULL::uuid, p_solo_proprie boolean DEFAULT true, p_filtro_scaffali uuid[] DEFAULT NULL::uuid[], p_solo_vecchie boolean DEFAULT false, p_giorni_minimi integer DEFAULT 3, p_lotto_size integer DEFAULT 3)
 RETURNS SETOF prodotti_sealed
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_soglia_claim timestamptz := now() - interval '10 minutes';
  v_soglia_vecchie timestamptz;
  v_lotto integer := least(greatest(coalesce(p_lotto_size, 3), 1), 10);
begin
  -- p_user_id ignorato di proposito: vedi intestazione di sql/105.
  if v_uid is null then
    raise exception 'NON_AUTENTICATO';
  end if;
  if p_solo_vecchie then
    v_soglia_vecchie := now() - (p_giorni_minimi || ' days')::interval;
  end if;

  return query
  with reclamati as (
    update prodotti_sealed c
    set claimed_by = v_uid, claimed_at = now()
    where c.id in (
      select p.id from prodotti_sealed p
      where p.stato = 'collezione'
        and (p_solo_proprie = false or p.owner_id = coalesce(p_owner_id_richiesto, v_uid))
        and (p_filtro_scaffali is null or array_length(p_filtro_scaffali, 1) is null or exists (
          select 1 from scaffale_prodotti sp where sp.prodotto_id = p.id and sp.scaffale_id = any(p_filtro_scaffali)
        ))
        and (p_solo_vecchie = false or p.ultimo_controllo is null or p.ultimo_controllo < v_soglia_vecchie)
        and (p.claimed_by is null or p.claimed_by = v_uid or p.claimed_at < v_soglia_claim)
      order by p.ultimo_controllo asc nulls first
      limit v_lotto
      for update skip locked
    )
    returning c.*
  )
  select x.*
  from reclamati r
  cross join lateral jsonb_populate_record(
    null::prodotti_sealed,
    case when r.owner_id = v_uid then to_jsonb(r)
    else jsonb_build_object(
      'id', r.id, 'owner_id', r.owner_id, 'url', r.url, 'codice', r.codice,
      'nome', r.nome, 'prezzo_cardmarket', r.prezzo_cardmarket, 'stato', r.stato,
      'ultimo_controllo', r.ultimo_controllo, 'claimed_by', r.claimed_by,
      'claimed_at', r.claimed_at)
    end
  ) x;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reclama_wishlist_per_controllo_prezzi(p_ordine_id uuid DEFAULT NULL::uuid, p_lotto_size integer DEFAULT 3)
 RETURNS TABLE(id uuid, owner_id uuid, nome text, codice text, url text, lingua text, condizione text, prezzo numeric, ultimo_controllo timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_inizio timestamptz; -- inizio dell'ordine (null senza ordine)
  v_soglia_claim timestamptz := now() - interval '10 minutes';
  v_lotto integer := least(greatest(coalesce(p_lotto_size, 3), 1), 10);
begin
  if v_uid is null then
    raise exception 'NON_AUTENTICATO';
  end if;
  if p_ordine_id is null then
    v_owner := v_uid;
  else
    select o.creato_da, coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio
      from ordini o
     where o.id = p_ordine_id and o.tipo = 'controlla_prezzi_wishlist' and o.stato = 'in_corso';
    if v_owner is null then
      return; -- ordine non più in corso (finito, annullato) o non wishlist: niente
    end if;
    update ordini set attivo_il = now(), iniziato_il = coalesce(ordini.iniziato_il, v_inizio) where ordini.id = p_ordine_id; -- sql/120: l'ordine è vivo
  end if;

  return query
  with reclamate as (
    update wishlist w
       set claimed_by = v_uid, claimed_at = now()
     where w.id in (
       select k.id from wishlist k
        where k.owner_id = v_owner
          and k.url like '%/Singles/%'
          and (v_inizio is null or k.ultimo_controllo is null or k.ultimo_controllo < v_inizio)
          and (k.claimed_by is null or k.claimed_by = v_uid or k.claimed_at < v_soglia_claim)
        order by k.ultimo_controllo asc nulls first
        limit v_lotto
        for update skip locked
     )
    returning w.id, w.owner_id, w.nome, w.codice, w.url, w.lingua, w.condizione, w.prezzo, w.ultimo_controllo
  )
  select r.id, r.owner_id, r.nome, r.codice, r.url, r.lingua, r.condizione, r.prezzo, r.ultimo_controllo
    from reclamate r;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.registra_aiuto_gruppo(p_riga_id text, p_owner_riga uuid, p_tipo text DEFAULT 'coda_carte'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_tipo text := coalesce(p_tipo, 'coda_carte');
  v_recente timestamptz := now() - interval '15 minutes';
  v_ok boolean := false;
begin
  if v_io is null then
    return; -- non autenticato: niente da registrare
  end if;
  -- LAVORARE UNA PROPRIA RIGA NON E' UN CONTRIBUTO (regola invariata).
  if p_owner_riga is null or p_owner_riga = v_io or p_riga_id is null then
    return;
  end if;

  if v_tipo = 'coda_carte' then
    if p_riga_id ~ '^[0-9]{1,18}$' then
      select exists (
        select 1 from coda_lavoro c
         where c.id = p_riga_id::bigint
           and c.stato = 'completato'
           and c.claimed_by = v_io
           and c.creato_da = p_owner_riga
      ) into v_ok;
    end if;
  elsif v_tipo = 'controllo_prezzi' then
    select exists (
      select 1 from carte k
       where k.id::text = p_riga_id and k.owner_id = p_owner_riga
         and k.claimed_by = v_io and k.claimed_at > v_recente
    ) into v_ok;
  elsif v_tipo = 'controllo_prezzi_wishlist' then
    select exists (
      select 1 from wishlist w
       where w.id::text = p_riga_id and w.owner_id = p_owner_riga
         and w.claimed_by = v_io and w.claimed_at > v_recente
    ) into v_ok;
  elsif v_tipo = 'controllo_prezzi_sealed' then
    select exists (
      select 1 from prodotti_sealed s
       where s.id::text = p_riga_id and s.owner_id = p_owner_riga
         and s.claimed_by = v_io and s.claimed_at > v_recente
    ) into v_ok;
  end if;

  if not v_ok then
    return; -- riga inesistente, non lavorata da chi chiama, o tipo sconosciuto
  end if;

  insert into activity_log (user_id, source, action, details)
  values (
    v_io,
    'estensione',
    'aiuto_gruppo',
    jsonb_build_object(
      'riga_id', p_riga_id,
      -- Serve a contare le PERSONE aiutate (vedi leggi_contributi_gruppo).
      'owner', p_owner_riga::text,
      'tipo', v_tipo
    ) || case when v_tipo = 'coda_carte' then '{}'::jsonb
              else jsonb_build_object('giorno', to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD')) end
  )
  on conflict (user_id, (details ->> 'riga_id'), (details ->> 'tipo'), (coalesce(details ->> 'giorno', '')))
     where action = 'aiuto_gruppo'
  do nothing;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.registra_apertura_binder_pubblico(p_binder_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_owner_id uuid;
    v_pubblico boolean;
BEGIN
    -- Valida che il binder esista e sia DAVVERO pubblico ORA — non fidarsi
    -- ciecamente dell'input: un binder_id valido ma privato non deve
    -- generare un evento.
    SELECT owner_id, (stato_pubblicazione = 'pubblico')
    INTO v_owner_id, v_pubblico
    FROM binders WHERE id = p_binder_id;
    IF v_owner_id IS NULL OR NOT v_pubblico THEN
        RETURN; -- silenzioso: nessun errore visibile al visitatore anonimo
    END IF;
    -- (97) Al massimo una apertura registrata ogni 10 minuti per binder.
    IF EXISTS (
        SELECT 1 FROM activity_log
        WHERE user_id = v_owner_id
          AND created_at > now() - interval '10 minutes'
          AND action = 'aperto'
          AND details->>'binder_id' = p_binder_id::text
    ) THEN
        RETURN;
    END IF;
    INSERT INTO activity_log (user_id, source, action, details)
    VALUES (v_owner_id, 'sito', 'aperto', jsonb_build_object('binder_id', p_binder_id));
END;
$function$
;

CREATE OR REPLACE FUNCTION public.registra_apertura_scaffale_pubblico(p_scaffale_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_owner_id uuid;
    v_pubblico boolean;
begin
    select owner_id, (stato_pubblicazione = 'pubblico')
    into v_owner_id, v_pubblico
    from public.scaffali where id = p_scaffale_id;

    if v_owner_id is null or not v_pubblico then
        return;
    end if;

    -- (97) Al massimo una apertura registrata ogni 10 minuti per scaffale.
    if exists (
        select 1 from public.activity_log
        where user_id = v_owner_id
          and created_at > now() - interval '10 minutes'
          and action = 'scaffale_pubblico_aperto'
          and details->>'scaffale_id' = p_scaffale_id::text
    ) then
        return;
    end if;

    insert into public.activity_log (user_id, source, action, details)
    values (v_owner_id, 'sito', 'scaffale_pubblico_aperto', jsonb_build_object('scaffale_id', p_scaffale_id));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.registra_visita(p_pausa_ore numeric DEFAULT 4)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    v_baseline timestamptz;
begin
    if auth.uid() is null then
        raise exception 'Non autenticato';
    end if;
    if p_pausa_ore is null or p_pausa_ore < 0 or p_pausa_ore > 720 then
        raise exception 'Pausa non valida (0-720 ore)';
    end if;

    -- Un solo statement atomico: in ON CONFLICT DO UPDATE le espressioni del
    -- SET leggono i valori VECCHI della riga (u.ultima_apertura e' quella
    -- precedente anche se piu' in basso la si riassegna a now()), quindi due
    -- dispositivi che aprono insieme non possono pestarsi i piedi.
    insert into public.ultima_visita as u (owner_id, ultima_apertura, baseline, aggiornata_il)
    values (auth.uid(), now(), null, now())
    on conflict (owner_id) do update
        set baseline = case
                           when u.ultima_apertura < now() - (interval '1 hour' * p_pausa_ore)
                               then u.ultima_apertura
                           else u.baseline
                       end,
            ultima_apertura = now(),
            aggiornata_il = now()
    returning u.baseline into v_baseline;

    return v_baseline;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.request_password_reset(p_username text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid;
  v_recenti int;
begin
  select id into v_user_id
  from public.profiles
  where lower(username) = lower(trim(p_username))
  limit 1;

  if v_user_id is null then
    return;
  end if;

  select count(*) into v_recenti
  from public.pending_requests
  where user_id = v_user_id
    and type = 'password_reset'
    and status = 'pending'
    and created_at > now() - interval '1 hour';

  -- Limite invariato (3/ora), ma in silenzio: prima l'errore compariva solo
  -- per gli username esistenti.
  if v_recenti >= 3 then
    return;
  end if;

  insert into public.pending_requests (user_id, type, status, payload)
  values (v_user_id, 'password_reset', 'pending', jsonb_build_object('richiesto_il', now()));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rifiuta_riga_richiesta(p_riga_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga record;
begin
    select * into v_riga from richieste_scambio_righe where id = p_riga_id;
    if v_riga is null then raise exception 'Riga non trovata'; end if;
    if exists (select 1 from richieste_scambio p where p.id = v_riga.richiesta_id and p.tipo = 'proposta') then raise exception 'Fa parte di una proposta di scambio: si gestisce dalla proposta'; end if; -- sql/154
    if v_riga.proprietario_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
    if v_riga.stato_riga <> 'in_attesa' then raise exception 'Questa riga non è più in attesa'; end if;

    update richieste_scambio_righe set stato_riga = 'rifiutata', aggiornato_il = now() where id = p_riga_id;

    if v_riga.richiedente_id is not null then -- sql/88
        insert into activity_log (user_id, source, action, details)
        values (v_riga.richiedente_id, 'sito', 'riga_scambio_rifiutata', jsonb_build_object('riga_id', p_riga_id));
    end if;
    perform _pulisci_dati_ospite(v_riga.richiesta_id); -- sql/88
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rilascia_claim_controllo_prezzi(p_dispositivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update carte
  set claimed_by = null, claimed_at = null, dispositivo = null
  where claimed_by = auth.uid()
    and (p_dispositivo is null or dispositivo = p_dispositivo);
$function$
;

CREATE OR REPLACE FUNCTION public.rilascia_claim_controllo_prezzi_sealed(p_dispositivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update prodotti_sealed
  set claimed_by = null, claimed_at = null, dispositivo = null
  where claimed_by = auth.uid()
    and (p_dispositivo is null or dispositivo = p_dispositivo);
$function$
;

CREATE OR REPLACE FUNCTION public.rilascia_claim_controllo_prezzi_wishlist(p_dispositivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return;
  end if;
  update wishlist
     set claimed_by = null, claimed_at = null, dispositivo = null
   where claimed_by = auth.uid()
     and (p_dispositivo is null or dispositivo = p_dispositivo);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rinomina_contenitore(p_da text, p_a text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_a text := btrim(coalesce(p_a, ''));
  v_n int;
begin
  if v_uid is null then raise exception 'Non autenticato'; end if;
  if coalesce(p_da, '') = '' or v_a = '' or v_a = '?' then raise exception 'Nome mancante'; end if;
  if length(v_a) > 60 then raise exception 'Nome troppo lungo'; end if;
  if exists (select 1 from contenitori where owner_id = v_uid and lower(nome) = lower(v_a) and nome <> p_da) then
    raise exception 'Esiste già un contenitore "%"', v_a;
  end if;
  update contenitori set nome = v_a where owner_id = v_uid and nome = p_da;
  if not found then raise exception 'Contenitore "%" non trovato', p_da; end if;
  update carte set location_secondaria = v_a where owner_id = v_uid and location_secondaria = p_da;
  get diagnostics v_n = row_count;
  return v_n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rinomina_location(p_da text, p_a text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_uid            uuid := auth.uid();
    v_da             text := nullif(p_da, '');
    v_a              text := btrim(coalesce(p_a, ''));
    v_n_location     int  := 0;
    v_n_carte        int  := 0;
    v_binder_id      uuid;
    v_binder_nome    text;
    v_binder_stato   text;
    v_binder_prop    text;
    v_proposta_nome  boolean := false;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Non autenticato';
    END IF;
    IF v_da IS NULL OR v_a = '' THEN
        RAISE EXCEPTION 'Nome mancante';
    END IF;
    IF v_da = v_a THEN
        RAISE EXCEPTION 'Il nuovo nome coincide con quello attuale';
    END IF;
    IF upper(btrim(v_da)) IN ('?', 'SCAMBIO', 'WISHLIST', '—')
       OR upper(v_a) IN ('?', 'SCAMBIO', 'WISHLIST', '—') THEN
        RAISE EXCEPTION 'Contenitore di sistema: non si può rinominare né usare come nuovo nome';
    END IF;

    -- La location di partenza deve esistere da qualche parte (può essere
    -- "orfana": usata da carte ma senza riga in location).
    IF NOT EXISTS (SELECT 1 FROM public.location WHERE owner_id = v_uid AND tipo = 'carta' AND nome = v_da)
       AND NOT EXISTS (SELECT 1 FROM public.carte WHERE owner_id = v_uid AND location = v_da)
       AND NOT EXISTS (SELECT 1 FROM public.binders WHERE owner_id = v_uid AND tipo = 'location' AND location_valore = v_da) THEN
        RAISE EXCEPTION 'Location "%" non trovata', v_da;
    END IF;

    -- Nome di arrivo già in uso (case-insensitive, esclusa la location
    -- stessa: "bulk" → "BULK" resta un cambio di maiuscole lecito).
    IF EXISTS (SELECT 1 FROM public.location WHERE owner_id = v_uid AND tipo = 'carta' AND nome <> v_da AND lower(nome) = lower(v_a))
       OR EXISTS (SELECT 1 FROM public.binders WHERE owner_id = v_uid AND tipo = 'location' AND location_valore <> v_da AND lower(location_valore) = lower(v_a))
       OR EXISTS (SELECT 1 FROM public.carte WHERE owner_id = v_uid AND location <> v_da AND lower(location) = lower(v_a)) THEN
        RAISE EXCEPTION 'Esiste già una location "%"', v_a;
    END IF;

    UPDATE public.location SET nome = v_a
     WHERE owner_id = v_uid AND tipo = 'carta' AND nome = v_da;
    GET DIAGNOSTICS v_n_location = ROW_COUNT;

    UPDATE public.carte SET location = v_a
     WHERE owner_id = v_uid AND location = v_da;
    GET DIAGNOSTICS v_n_carte = ROW_COUNT;

    -- Binder-location: location_valore sempre; nome MAI. Il nuovo nome va
    -- in nome_proposto/'pending' solo se il binder "seguiva" la location.
    SELECT id, nome, nome_stato, nome_proposto
      INTO v_binder_id, v_binder_nome, v_binder_stato, v_binder_prop
      FROM public.binders
     WHERE owner_id = v_uid AND tipo = 'location' AND location_valore = v_da;
    IF FOUND THEN
        IF v_binder_nome = v_da
           OR (v_binder_stato = 'pending' AND v_binder_prop = v_da) THEN
            UPDATE public.binders
               SET location_valore = v_a,
                   nome_proposto   = v_a,
                   nome_stato      = 'pending',
                   nome_admin_note = null
             WHERE id = v_binder_id;
            v_proposta_nome := true;
        ELSE
            UPDATE public.binders SET location_valore = v_a WHERE id = v_binder_id;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'location',       v_n_location,
        'carte',          v_n_carte,
        'binder_id',      v_binder_id,
        'proposta_nome',  v_proposta_nome
    );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.ripristina_dal_cestino(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v public.cestino%rowtype;
begin
    select * into v from public.cestino where id = p_id and owner_id = auth.uid();
    if not found then
        raise exception 'Elemento non trovato nel cestino';
    end if;

    if v.tabella = 'carte' then
        if exists (select 1 from public.carte where id = v.oggetto_id) then
            raise exception 'La carta è già nella collezione';
        end if;
        insert into public.carte select * from jsonb_populate_record(null::public.carte, v.riga);
        insert into public.binder_carte
            select * from jsonb_populate_recordset(null::public.binder_carte, v.collegamenti) b
            where exists (select 1 from public.binders x where x.id = b.binder_id and x.owner_id = v.owner_id)
        on conflict do nothing;
    else
        if exists (select 1 from public.prodotti_sealed where id = v.oggetto_id) then
            raise exception 'Il prodotto è già nella collezione';
        end if;
        insert into public.prodotti_sealed select * from jsonb_populate_record(null::public.prodotti_sealed, v.riga);
        insert into public.scaffale_prodotti
            select * from jsonb_populate_recordset(null::public.scaffale_prodotti, v.collegamenti) s
            where exists (select 1 from public.scaffali x where x.id = s.scaffale_id and x.owner_id = v.owner_id)
        on conflict do nothing;
    end if;

    -- Il trigger dello storico registra un prezzo a ogni inserimento: qui non
    -- è un prezzo nuovo, si toglie (stessa transazione = stesso now()).
    delete from public.storico_prezzi
    where carta_id = v.oggetto_id and tabella = v.tabella and registrato_il = now();

    -- Registro movimenti (come fa il sito per aggiunte e rimozioni): il
    -- ripristino è un'aggiunta, così lo storico non resta fermo a "Rimossa".
    insert into public.movimenti_collezione
        (owner_id, tipo_evento, oggetto_tipo, oggetto_id, nome_snapshot,
         quantita_delta, prezzo_unitario, valore_delta, fonte, note)
    values (
        v.owner_id, 'aggiunta', case when v.tabella = 'carte' then 'carta' else 'sealed' end, v.oggetto_id,
        coalesce(v.riga->>'nome', ''),
        nullif(v.riga->>'qty', '')::integer,
        nullif(v.riga->>'prezzo', '')::numeric,
        nullif(v.riga->>'prezzo', '')::numeric * coalesce(nullif(v.riga->>'qty', '')::integer, 1),
        'rpc', 'ripristino dal cestino');

    delete from public.cestino where id = p_id;
    return jsonb_build_object('tabella', v.tabella, 'id', v.oggetto_id);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.riscatta_missione_completata(p_missione_id text, p_finestra text, p_periodo text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_owner_id uuid := auth.uid();
    v_ricompensa record;
begin
    if v_owner_id is null then
        raise exception 'Non autenticato';
    end if;

    begin
        insert into public.missioni_completate (owner_id, missione_id, finestra, periodo, origine, completato_il)
        values (v_owner_id, p_missione_id, p_finestra, p_periodo, 'normale', now());
    exception when unique_violation then
        return false; -- già completata per questo periodo, nessuna nuova ricompensa
    end;

    select tipo_ricompensa, quantita, riferimento into v_ricompensa
    from public.catalogo_ricompense
    where voce_id = p_missione_id and categoria = 'missione';

    if v_ricompensa is null then
        -- Completamento registrato comunque; nessuna ricompensa nel
        -- catalogo per questo id (dato mancante/da sincronizzare col
        -- catalogo JS) — mai inventare una quantità.
        return true;
    end if;

    insert into public.inventario_ricompense (owner_id, tipo, riferimento_id, quantita, ottenuto_il)
    values (v_owner_id, v_ricompensa.tipo_ricompensa, p_missione_id, coalesce(v_ricompensa.quantita, 1), now());

    return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.riscatta_traguardo(p_traguardo_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_owner_id uuid := auth.uid();
    v_ricompensa record;
begin
    if v_owner_id is null then
        raise exception 'Non autenticato';
    end if;

    begin
        insert into public.traguardi_riscossi (owner_id, traguardo_id, riscosso_il)
        values (v_owner_id, p_traguardo_id, now());
    exception when unique_violation then
        return false;
    end;

    select tipo_ricompensa, quantita, riferimento into v_ricompensa
    from public.catalogo_ricompense
    where voce_id = p_traguardo_id and categoria = 'traguardo';

    if v_ricompensa is null then
        return true;
    end if;

    insert into public.inventario_ricompense (owner_id, tipo, riferimento_id, quantita, ottenuto_il)
    values (v_owner_id, v_ricompensa.tipo_ricompensa, p_traguardo_id, coalesce(v_ricompensa.quantita, 1), now());

    -- RIMOSSO (2026-09-25): scrittura in achievement_sbloccati. Il widget
    -- Achievement ora legge da traguardi_riscossi (già scritta sopra),
    -- non serve più duplicare lo sblocco in una seconda tabella.
    return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rispondi_proposta(p_richiesta_id uuid, p_accetta boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_p record;
  v_r record;
  v_disp integer;
begin
  if v_io is null then raise exception 'Non autenticato'; end if;
  perform _scadi_proposte();
  select * into v_p from richieste_scambio where id = p_richiesta_id for update;
  if v_p is null or v_p.tipo <> 'proposta' or v_io not in (v_p.richiedente_id, v_p.proprietario_id) then
    raise exception 'Proposta non trovata';
  end if;
  if v_p.stato_proposta <> 'in_attesa' then raise exception 'La proposta non è più in attesa'; end if;
  if v_p.proprietario_id <> v_io then raise exception 'Risponde chi ha ricevuto la proposta'; end if;

  if p_accetta then
    for v_r in select * from richieste_scambio_righe where richiesta_id = p_richiesta_id order by creato_il, id loop
      v_disp := _scambio_disponibile(v_r.proprietario_id,
                  case when v_r.carta_id is not null then 'carta' when v_r.prodotto_sealed_id is not null then 'sealed' end,
                  coalesce(v_r.carta_id, v_r.prodotto_sealed_id));
      if v_disp is null or v_disp < v_r.quantita_richiesta then
        raise exception '%: non è più libero nello Scambio', coalesce(v_r.snapshot->>'nome', v_r.snapshot->>'codice', 'un oggetto');
      end if;
    end loop;
    update richieste_scambio_righe set stato_riga = 'accettata', aggiornato_il = now()
     where richiesta_id = p_richiesta_id and stato_riga = 'in_attesa';
    update richieste_scambio set stato_proposta = 'accettata', aggiornato_il = now() where id = p_richiesta_id;
    insert into activity_log (user_id, source, action, details)
    values (v_p.richiedente_id, 'sito', 'proposta_scambio_accettata', jsonb_build_object('richiesta_id', p_richiesta_id));
  else
    update richieste_scambio_righe set stato_riga = 'rifiutata', aggiornato_il = now()
     where richiesta_id = p_richiesta_id and stato_riga = 'in_attesa';
    update richieste_scambio set stato_proposta = 'rifiutata', stato = 'chiusa', chiusa_da = v_io, aggiornato_il = now()
     where id = p_richiesta_id;
    insert into activity_log (user_id, source, action, details)
    values (v_p.richiedente_id, 'sito', 'proposta_scambio_rifiutata', jsonb_build_object('richiesta_id', p_richiesta_id));
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sblocca_riga_richiesta(p_riga_id uuid, p_motivo text DEFAULT 'intervento_amministrativo'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga record;
begin
    select * into v_riga from richieste_scambio_righe where id = p_riga_id;
    if v_riga is null then raise exception 'Riga non trovata'; end if;
    if exists (select 1 from richieste_scambio p where p.id = v_riga.richiesta_id and p.tipo = 'proposta') then raise exception 'Fa parte di una proposta di scambio: si gestisce dalla proposta'; end if; -- sql/154
    if v_riga.proprietario_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
    if v_riga.stato_riga <> 'accettata' then raise exception 'Questa riga non è riservata'; end if;

    update richieste_scambio_righe
    set stato_riga = 'annullata', motivo_chiusura = p_motivo, aggiornato_il = now()
    where id = p_riga_id;

    if v_riga.richiedente_id is not null then -- sql/88
        insert into activity_log (user_id, source, action, details)
        values (v_riga.richiedente_id, 'sito', 'riga_scambio_sbloccata', jsonb_build_object('riga_id', p_riga_id, 'motivo', p_motivo));
    end if;
    perform _pulisci_dati_ospite(v_riga.richiesta_id); -- sql/88
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sblocca_utente(p_bloccato_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    delete from blocchi_chat where blocca_id = auth.uid() and bloccato_id = p_bloccato_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.scadi_proposte()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  perform _scadi_proposte();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.scadi_richieste_ospite()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if auth.uid() is null then raise exception 'Non autenticato'; end if;
    perform _scadi_richieste_ospite();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.segna_controllata_gruppo(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- sql/111 (punto 27b): solo carte prenotate da chi chiama o proprie.
  update carte
  set ultimo_controllo = now()
  where id = p_id
    and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.segna_controllata_gruppo_sealed(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- sql/111 (punto 27b): solo prodotti prenotati da chi chiama o propri.
  update prodotti_sealed
  set ultimo_controllo = now()
  where id = p_id
    and stato = 'collezione'
    and (claimed_by = auth.uid() or owner_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.segna_controllata_gruppo_wishlist(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return;
  end if;
  update wishlist
     set ultimo_controllo = now()
   where id = p_id
     and (claimed_by = auth.uid() or owner_id = auth.uid());
end;
$function$
;

CREATE OR REPLACE FUNCTION public.segna_fatto_proposta(p_richiesta_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_p record;
  v_r record;
  v_altro uuid;
begin
  if v_io is null then raise exception 'Non autenticato'; end if;
  select * into v_p from richieste_scambio where id = p_richiesta_id for update;
  if v_p is null or v_p.tipo <> 'proposta' or v_io not in (v_p.richiedente_id, v_p.proprietario_id) then
    raise exception 'Proposta non trovata';
  end if;
  if v_p.stato_proposta <> 'accettata' then raise exception 'La proposta non è accettata'; end if;
  v_altro := case when v_io = v_p.richiedente_id then v_p.proprietario_id else v_p.richiedente_id end;

  if v_io = v_p.richiedente_id then
    update richieste_scambio set fatto_richiedente_il = coalesce(fatto_richiedente_il, now()), aggiornato_il = now()
     where id = p_richiesta_id returning * into v_p;
  else
    update richieste_scambio set fatto_proprietario_il = coalesce(fatto_proprietario_il, now()), aggiornato_il = now()
     where id = p_richiesta_id returning * into v_p;
  end if;

  if v_p.fatto_richiedente_il is null or v_p.fatto_proprietario_il is null then
    insert into activity_log (user_id, source, action, details)
    values (v_altro, 'sito', 'proposta_scambio_fatto', jsonb_build_object('richiesta_id', p_richiesta_id, 'da', v_io));
    return 'aspetta_altro';
  end if;

  for v_r in select id from richieste_scambio_righe where richiesta_id = p_richiesta_id and stato_riga = 'accettata' order by creato_il, id loop
    perform _scambio_trasferisci_riga(v_r.id);
  end loop;
  update richieste_scambio set stato_proposta = 'conclusa', stato = 'chiusa', aggiornato_il = now() where id = p_richiesta_id;
  insert into activity_log (user_id, source, action, details)
  values (v_p.richiedente_id, 'sito', 'scambio_concluso', jsonb_build_object('richiesta_id', p_richiesta_id)),
         (v_p.proprietario_id, 'sito', 'scambio_concluso', jsonb_build_object('richiesta_id', p_richiesta_id));
  return 'conclusa';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.segna_letti_conversazione(p_conversazione_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    update messaggi set letto_il = now()
    where conversazione_id = p_conversazione_id
      and mittente_id <> auth.uid()
      and letto_il is null;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.segnala_conversazione(p_conversazione_id uuid, p_motivo text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_me uuid := auth.uid();
    v_conv record;
    v_id uuid;
begin
    if v_me is null then raise exception 'Non autenticato'; end if;
    select * into v_conv from conversazioni where id = p_conversazione_id;
    if v_conv is null or v_me not in (v_conv.owner_a, v_conv.owner_b) then
        raise exception 'Conversazione non trovata';
    end if;
    insert into segnalazioni_chat (conversazione_id, segnalato_da, motivo)
    values (p_conversazione_id, v_me, p_motivo)
    returning id into v_id;
    return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.segnala_dispositivo(p_dispositivo text, p_versione text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_io uuid := auth.uid();
  v_disp text := left(trim(coalesce(p_dispositivo, '')), 60);
  v_ver text := left(trim(coalesce(p_versione, '')), 20);
begin
  if v_io is null or v_disp = '' or v_ver !~ '^[0-9]+(\.[0-9]+){0,3}$' then
    return;
  end if;
  insert into dispositivi_estensione (owner_id, dispositivo, versione, visto_il)
  values (v_io, v_disp, v_ver, now())
  on conflict (owner_id, dispositivo)
  do update set versione = excluded.versione, visto_il = excluded.visto_il;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_carte_conteggi()
 RETURNS TABLE(sigla text, carte integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    select c.sigla, count(*)::integer
    from public.set_carte c
    group by c.sigla;
$function$
;

CREATE OR REPLACE FUNCTION public.shop_admin_ritira(p_articolo uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_n integer := 0; r record;
begin
    if not public.is_admin() then raise exception 'Solo admin'; end if;
    update shop_articoli set stato = 'ritirato', aggiornato_il = now() where id = p_articolo and stato <> 'ritirato';
    if not found then raise exception 'Articolo non trovato o già ritirato'; end if;
    for r in
        select sp.id as possesso_id, sp.owner_id, a.id as acquisto_id, a.prezzo
          from shop_possessi sp join shop_acquisti a on a.id = sp.acquisto_id
         where sp.articolo_id = p_articolo and a.rimborsato_il is null
    loop
        insert into inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
        values (r.owner_id, 'polvere', 'rimborso:' || r.acquisto_id, r.prezzo);
        update shop_acquisti set rimborsato_il = now() where id = r.acquisto_id;
        delete from shop_possessi where id = r.possesso_id;
        v_n := v_n + 1;
    end loop;
    insert into admin_audit_log (admin_id, action, details)
    values (auth.uid(), 'shop_ritira', jsonb_build_object('articolo_id', p_articolo, 'rimborsati', v_n));
    return v_n;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.shop_admin_salva(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_id uuid := nullif(p->>'id', '')::uuid;
    v_stato text := coalesce(p->>'stato', 'bozza');
    v_prima text;
begin
    if not public.is_admin() then raise exception 'Solo admin'; end if;
    if v_stato = 'ritirato' then raise exception 'Per ritirare usa "Ritira dallo Shop"'; end if;
    if v_id is null then
        insert into shop_articoli (chiave, nome, categoria, descrizione, prezzo, limite_utente, regalabile,
                                   stato, in_vendita_dal, fino_al, immagine_path, stile, ordine)
        values (coalesce(nullif(p->>'chiave', ''), 'art_' || replace(gen_random_uuid()::text, '-', '')),
                p->>'nome', p->>'categoria', coalesce(p->>'descrizione', ''), (p->>'prezzo')::integer,
                nullif(p->>'limite_utente', '')::integer, coalesce((p->>'regalabile')::boolean, false),
                v_stato, case when v_stato in ('in_vendita','a_tempo') then now() end,
                nullif(p->>'fino_al', '')::timestamptz, nullif(p->>'immagine_path', ''),
                coalesce(p->'stile', '{}'::jsonb), coalesce((p->>'ordine')::integer, 0))
        returning id into v_id;
    else
        select stato into v_prima from shop_articoli where id = v_id for update;
        if not found then raise exception 'Articolo non trovato'; end if;
        if v_prima = 'ritirato' then raise exception 'Articolo ritirato: non si modifica più'; end if;
        update shop_articoli set
            nome = p->>'nome', categoria = p->>'categoria', descrizione = coalesce(p->>'descrizione', ''),
            prezzo = (p->>'prezzo')::integer, limite_utente = nullif(p->>'limite_utente', '')::integer,
            regalabile = coalesce((p->>'regalabile')::boolean, false), stato = v_stato,
            in_vendita_dal = case when v_stato in ('in_vendita','a_tempo') then coalesce(in_vendita_dal, now()) else in_vendita_dal end,
            fino_al = nullif(p->>'fino_al', '')::timestamptz,
            immagine_path = case when p ? 'immagine_path' then nullif(p->>'immagine_path', '') else immagine_path end,
            stile = coalesce(p->'stile', stile), aggiornato_il = now()
        where id = v_id;
    end if;
    return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.shop_attiva(p_articolo uuid, p_attivo boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid();
begin
    if v_uid is null then raise exception 'Utente non autenticato'; end if;
    if not exists (select 1 from shop_possessi where owner_id = v_uid and articolo_id = p_articolo) then
        raise exception 'Non è nel tuo Zaino';
    end if;
    if p_attivo then
        perform public._shop_attiva_esclusivo(v_uid, p_articolo);
    else
        update shop_possessi set attivo = false where owner_id = v_uid and articolo_id = p_articolo;
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.shop_compra(p_articolo uuid, p_destinatario uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_uid uuid := auth.uid();
    v_dest uuid;
    v_art shop_articoli%rowtype;
    v_saldo integer;
    v_gia integer;
    v_acq uuid;
    v_n integer;
begin
    if v_uid is null then raise exception 'Utente non autenticato'; end if;
    perform pg_advisory_xact_lock(hashtext('shop:' || v_uid::text));
    select * into v_art from shop_articoli where id = p_articolo;
    if not found or v_art.stato not in ('in_vendita','a_tempo') then
        raise exception 'Articolo non in vendita';
    end if;
    if v_art.stato = 'a_tempo' and v_art.fino_al <= now() then
        raise exception 'Offerta scaduta';
    end if;
    v_dest := coalesce(p_destinatario, v_uid);
    if v_dest <> v_uid then
        if not v_art.regalabile then raise exception 'Questo articolo non si può regalare'; end if;
        if not exists (select 1 from profiles where id = v_dest and deleted_at is null) then
            raise exception 'Destinatario non trovato';
        end if;
    end if;
    if v_art.categoria not in ('bustine','altro') then
        if exists (select 1 from shop_possessi where owner_id = v_uid and articolo_id = v_art.id) then
            raise exception 'Ce l''hai già: lo trovi nello Zaino';
        end if;
    end if;
    if v_art.limite_utente is not null then
        select count(*) into v_gia from shop_acquisti
         where compratore_id = v_uid and articolo_id = v_art.id and rimborsato_il is null;
        if v_gia >= v_art.limite_utente then
            raise exception 'Hai raggiunto il limite per questo articolo (%)', v_art.limite_utente;
        end if;
    end if;
    select coalesce(sum(quantita), 0)::integer into v_saldo
      from inventario_ricompense where owner_id = v_uid and tipo = 'polvere';
    if v_saldo < v_art.prezzo then
        raise exception 'Polvere insufficiente: ti servono % ✧, ne hai %', v_art.prezzo, v_saldo;
    end if;
    insert into shop_acquisti (articolo_id, compratore_id, destinatario_id, prezzo)
    values (v_art.id, v_uid, v_dest, v_art.prezzo) returning id into v_acq;
    insert into inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
    values (v_uid, 'polvere', 'shop:' || v_acq, -v_art.prezzo);
    if v_art.categoria = 'bustine' then
        v_n := greatest(1, least(20, coalesce((v_art.stile->>'bustine')::integer, 1)));
        insert into inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
        values (v_dest, 'bustina', 'shop:' || v_acq, v_n);
    elsif v_art.categoria = 'altro' and v_art.stile->>'ricompensa' = 'skip_missione' then
        insert into inventario_ricompense (owner_id, tipo, riferimento_id, quantita)
        values (v_uid, 'skip_missione', 'shop:' || v_acq, 1);
    else
        insert into shop_possessi (owner_id, articolo_id, acquisto_id, attivo)
        values (v_uid, v_art.id, v_acq, false);
        perform public._shop_attiva_esclusivo(v_uid, v_art.id);
    end if;
    return jsonb_build_object('acquisto_id', v_acq, 'saldo', v_saldo - v_art.prezzo);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.shop_destinatari_regalo()
 RETURNS TABLE(user_id uuid, nickname text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    if auth.uid() is null then raise exception 'Utente non autenticato'; end if;
    return query
        select p.id, pu.nickname
          from profiles p join preferenze_utente pu on pu.owner_id = p.id
         where p.id <> auth.uid() and p.deleted_at is null
           and (p.banned_until is null or p.banned_until < now())
           and coalesce(btrim(pu.nickname), '') <> ''
         order by lower(pu.nickname);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sposta_riga_in_correzione_manuale(p_riga_id bigint, p_errore_msg text, p_opzioni jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_riga     public.coda_carte%rowtype;
    v_nuovo_id uuid;
begin
    if auth.uid() is null then raise exception 'Utente non autenticato'; end if;
    perform 1 from coda_lavoro where id = p_riga_id for update;
    select * into v_riga from public.coda_carte where id = p_riga_id;
    if not found then
        raise exception 'Riga coda_carte % non trovata (già spostata o eliminata?)', p_riga_id;
    end if;
    if v_riga.stato = 'completato' then
        raise exception 'Riga coda_carte % già completata', p_riga_id;
    end if;
    -- sql/114: solo il proprietario o chi ha la riga in carico.
    if v_riga.owner_id is distinct from auth.uid()
       and v_riga.claimed_by is distinct from auth.uid()
       and not is_admin() then
        raise exception 'Riga coda_carte % non presa in carico da te', p_riga_id;
    end if;
    -- La vista nasconde la location delle righe altrui: per la correzione
    -- (che legge solo il proprietario) va presa dalla richiesta originale.
    -- sql/155: anche integrità della confezione (sealed) e spunta "Sigillata" (carte).
    insert into public.correzioni_manuali_carte (
        coda_carte_id_originale, owner_id, nome, lingua, condizione, qty,
        reverse, first_ed, nota, location, tipo, destinazione,
        prezzo_obiettivo, url_diretto, opzioni_disambiguazione, errore_msg, tentativi_falliti,
        integrita_packaging, sigillata_originale, location_secondaria
    ) values (
        v_riga.id, v_riga.owner_id, v_riga.nome, v_riga.lingua, v_riga.condizione, v_riga.qty,
        v_riga.reverse, v_riga.first_ed, v_riga.nota,
        (select nullif(l.payload ->> 'location', '') from coda_lavoro l where l.id = p_riga_id),
        v_riga.tipo, v_riga.destinazione,
        v_riga.prezzo_obiettivo, v_riga.url_diretto, coalesce(p_opzioni, v_riga.opzioni_disambiguazione), p_errore_msg,
        v_riga.tentativi_falliti,
        v_riga.integrita_packaging, coalesce(v_riga.sigillata_originale, false),
        (select nullif(l.payload ->> 'location_secondaria', '') from coda_lavoro l where l.id = p_riga_id)
    )
    returning id into v_nuovo_id;
    delete from public.coda_lavoro where id = p_riga_id;
    return v_nuovo_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.tagga_dispositivo_claim_gruppo(p_ids uuid[], p_dispositivo text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update carte
  set dispositivo = p_dispositivo
  where id = any(p_ids)
    and claimed_by = auth.uid()
    and stato = 'collezione';
$function$
;

CREATE OR REPLACE FUNCTION public.tagga_dispositivo_claim_gruppo_sealed(p_ids uuid[], p_dispositivo text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update prodotti_sealed
  set dispositivo = p_dispositivo
  where id = any(p_ids)
    and claimed_by = auth.uid()
    and stato = 'collezione';
$function$
;

CREATE OR REPLACE FUNCTION public.tagga_dispositivo_claim_gruppo_wishlist(p_ids uuid[], p_dispositivo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    return;
  end if;
  update wishlist
     set dispositivo = p_dispositivo
   where id = any(p_ids)
     and claimed_by = auth.uid();
end;
$function$
;

CREATE OR REPLACE FUNCTION public.trova_match_scambio_wishlist(p_owner_id uuid)
 RETURNS TABLE(mia_carta_id uuid, mio_nome text, mio_prezzo numeric, altro_owner_id uuid, altra_email text, altra_wishlist_id uuid, altro_prezzo_obiettivo numeric, altro_nickname text, altra_disponibili integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select c.id, c.nome, c.prezzo, w.owner_id, null::text, w.id, w.prezzo_obiettivo, pn.nickname, (bc.quantita_offerta - coalesce((select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr where rsr.carta_id = c.id and rsr.stato_riga = 'accettata'), 0))::integer
    from public.carte c
    join public.binder_carte bc on bc.carta_id = c.id
    join public.binders b on b.id = bc.binder_id and b.owner_id = c.owner_id and b.tipo = 'scambio'
    join public.wishlist w on upper(trim(w.codice)) = upper(trim(c.codice))
    join auth.users u on u.id = w.owner_id
    left join public.preferenze_utente pn on pn.owner_id = w.owner_id
    where p_owner_id = auth.uid()
      and c.owner_id = p_owner_id
      and c.stato = 'collezione'
      and c.codice is not null and trim(c.codice) <> ''
      and w.codice is not null and trim(w.codice) <> ''
      and (bc.quantita_offerta - coalesce((
            select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr
            where rsr.carta_id = c.id and rsr.stato_riga = 'accettata'
          ), 0)) > 0
      and w.owner_id != p_owner_id
      and (w.lingua is null or w.lingua = '' or w.lingua = c.lingua)
      and (w.prezzo_obiettivo is null or c.prezzo is null or c.prezzo <= w.prezzo_obiettivo)
      and public._rank_condizione(c.condizione) >= public._rank_condizione(w.condizione)
      and not exists (
        select 1 from preferenze_utente pu
        where pu.owner_id = w.owner_id and pu.nascondi_wishlist_da_match = true
      );
$function$
;

CREATE OR REPLACE FUNCTION public.trova_match_scambio_wishlist_sealed(p_owner_id uuid)
 RETURNS TABLE(mio_prodotto_id uuid, mio_nome text, mio_prezzo numeric, altro_owner_id uuid, altra_email text, altra_wishlist_sealed_id uuid, altro_prezzo_obiettivo numeric, altro_nickname text, altra_disponibili integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select p.id, p.nome, p.prezzo, ws.owner_id, null::text, ws.id, ws.prezzo_obiettivo, pn.nickname, (sp.quantita_offerta - coalesce((select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr where rsr.prodotto_sealed_id = p.id and rsr.stato_riga = 'accettata'), 0))::integer
    from public.prodotti_sealed p
    join public.scaffale_prodotti sp on sp.prodotto_id = p.id
    join public.scaffali s on s.id = sp.scaffale_id and s.owner_id = p.owner_id and s.tipo = 'scambio'
    join public.wishlist_sealed ws on upper(trim(ws.codice)) = upper(trim(p.codice))
    join auth.users u on u.id = ws.owner_id
    left join public.preferenze_utente pn on pn.owner_id = ws.owner_id
    where p_owner_id = auth.uid()
      and p.owner_id = p_owner_id
      and p.stato = 'collezione'
      and p.codice is not null and trim(p.codice) <> ''
      and ws.codice is not null and trim(ws.codice) <> ''
      and (sp.quantita_offerta - coalesce((
            select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr
            where rsr.prodotto_sealed_id = p.id and rsr.stato_riga = 'accettata'
          ), 0)) > 0
      and ws.owner_id != p_owner_id
      and (ws.lingua is null or ws.lingua = '' or ws.lingua = p.lingua)
      and (ws.prezzo_obiettivo is null or p.prezzo is null or p.prezzo <= ws.prezzo_obiettivo)
      and public._rank_integrita(p.integrita_packaging) >= public._rank_integrita(ws.integrita_minima)
      and not exists (
        select 1 from preferenze_utente pu
        where pu.owner_id = ws.owner_id and pu.nascondi_wishlist_da_match = true
      );
$function$
;

CREATE OR REPLACE FUNCTION public.trova_match_wishlist_scambio(p_owner_id uuid)
 RETURNS TABLE(mia_wishlist_id uuid, mio_nome text, mio_prezzo_obiettivo numeric, altro_owner_id uuid, altra_email text, altra_carta_id uuid, altro_prezzo numeric, altro_nickname text, altra_disponibili integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select w.id, w.nome, w.prezzo_obiettivo, c.owner_id, null::text, c.id, c.prezzo, pn.nickname, (bc.quantita_offerta - coalesce((select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr where rsr.carta_id = c.id and rsr.stato_riga = 'accettata'), 0))::integer
    from public.wishlist w
    join public.carte c on upper(trim(c.codice)) = upper(trim(w.codice))
    join public.binder_carte bc on bc.carta_id = c.id
    join public.binders b on b.id = bc.binder_id and b.owner_id = c.owner_id and b.tipo = 'scambio'
    join auth.users u on u.id = c.owner_id
    left join public.preferenze_utente pn on pn.owner_id = c.owner_id
    where p_owner_id = auth.uid()
      and w.owner_id = p_owner_id
      and c.stato = 'collezione'
      and c.codice is not null and trim(c.codice) <> ''
      and w.codice is not null and trim(w.codice) <> ''
      and (bc.quantita_offerta - coalesce((
            select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr
            where rsr.carta_id = c.id and rsr.stato_riga = 'accettata'
          ), 0)) > 0
      and c.owner_id != p_owner_id
      and (w.lingua is null or w.lingua = '' or w.lingua = c.lingua)
      and (w.prezzo_obiettivo is null or c.prezzo is null or c.prezzo <= w.prezzo_obiettivo)
      and public._rank_condizione(c.condizione) >= public._rank_condizione(w.condizione)
      and not exists (
        select 1 from preferenze_utente pu
        where pu.owner_id = c.owner_id and pu.nascondi_scambio_da_match = true
      );
$function$
;

CREATE OR REPLACE FUNCTION public.trova_match_wishlist_scambio_sealed(p_owner_id uuid)
 RETURNS TABLE(mia_wishlist_sealed_id uuid, mio_nome text, mio_prezzo_obiettivo numeric, altro_owner_id uuid, altra_email text, altro_prodotto_id uuid, altro_prezzo numeric, altro_nickname text, altra_disponibili integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select ws.id, ws.nome, ws.prezzo_obiettivo, p.owner_id, null::text, p.id, p.prezzo, pn.nickname, (sp.quantita_offerta - coalesce((select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr where rsr.prodotto_sealed_id = p.id and rsr.stato_riga = 'accettata'), 0))::integer
    from public.wishlist_sealed ws
    join public.prodotti_sealed p on upper(trim(p.codice)) = upper(trim(ws.codice))
    join public.scaffale_prodotti sp on sp.prodotto_id = p.id
    join public.scaffali s on s.id = sp.scaffale_id and s.owner_id = p.owner_id and s.tipo = 'scambio'
    join auth.users u on u.id = p.owner_id
    left join public.preferenze_utente pn on pn.owner_id = p.owner_id
    where p_owner_id = auth.uid()
      and ws.owner_id = p_owner_id
      and p.stato = 'collezione'
      and p.codice is not null and trim(p.codice) <> ''
      and ws.codice is not null and trim(ws.codice) <> ''
      and (sp.quantita_offerta - coalesce((
            select sum(rsr.quantita_richiesta) from public.richieste_scambio_righe rsr
            where rsr.prodotto_sealed_id = p.id and rsr.stato_riga = 'accettata'
          ), 0)) > 0
      and p.owner_id != p_owner_id
      and (ws.lingua is null or ws.lingua = '' or ws.lingua = p.lingua)
      and (ws.prezzo_obiettivo is null or p.prezzo is null or p.prezzo <= ws.prezzo_obiettivo)
      and public._rank_integrita(p.integrita_packaging) >= public._rank_integrita(ws.integrita_minima)
      and not exists (
        select 1 from preferenze_utente pu
        where pu.owner_id = p.owner_id and pu.nascondi_scambio_da_match = true
      );
$function$
;

CREATE OR REPLACE FUNCTION public.verifica_versione_minima(p_versione_client text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_minima text;
  v_parti_client int[];
  v_parti_minima int[];
begin
  select valore into v_minima from configurazione_app where chiave = 'versione_minima';
  if v_minima is null then
    return true;
  end if;

  v_parti_client := string_to_array(p_versione_client, '.')::int[];
  v_parti_minima := string_to_array(v_minima, '.')::int[];

  if v_parti_client < v_parti_minima then
    raise exception 'ESTENSIONE_NON_AGGIORNATA: versione minima richiesta %, hai dichiarato %', v_minima, p_versione_client
      using errcode = 'P0001';
  end if;

  return true;
end;
$function$
;


-- ============================================================================
-- VISTE
-- ============================================================================

create or replace view public.catalogo_copia_differenze as
 WITH b AS (
         SELECT set_carte.sigla,
            set_carte.numero,
            set_carte.variante,
            set_carte.nome,
            set_carte.rarita,
            set_carte.immagine,
            set_carte.aggiornato_il,
            set_carte.cardmarket_id,
            set_carte.cardmarket_url,
            set_carte.codice,
            set_carte.cardmarket_id_dubbio
           FROM set_carte
        ), c AS (
         SELECT catalogo_copia_prova_carte.sigla,
            catalogo_copia_prova_carte.numero,
            catalogo_copia_prova_carte.variante,
            catalogo_copia_prova_carte.nome,
            catalogo_copia_prova_carte.rarita,
            catalogo_copia_prova_carte.codice,
            catalogo_copia_prova_carte.cardmarket_id,
            catalogo_copia_prova_carte.cardmarket_url,
            catalogo_copia_prova_carte.immagine,
            catalogo_copia_prova_carte.tag,
            catalogo_copia_prova_carte.aggiornato_il,
            catalogo_copia_prova_carte.eliminata
           FROM catalogo_copia_prova_carte
        )
 SELECT 'nuova'::text AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    NULL::text AS in_bindex,
    c.nome AS nel_catalogo
   FROM c
     LEFT JOIN b USING (sigla, numero, variante)
  WHERE b.sigla IS NULL AND NOT c.eliminata
UNION ALL
 SELECT 'tolta_dal_catalogo'::text AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    b.nome AS in_bindex,
    NULL::text AS nel_catalogo
   FROM c
     JOIN b USING (sigla, numero, variante)
  WHERE c.eliminata
UNION ALL
 SELECT 'solo_in_bindex'::text AS tipo,
    b.sigla,
    b.numero,
    b.variante,
    b.nome AS in_bindex,
    NULL::text AS nel_catalogo
   FROM b
     LEFT JOIN c USING (sigla, numero, variante)
  WHERE c.sigla IS NULL
UNION ALL
 SELECT
        CASE
            WHEN b.nome IS NULL THEN 'nome (aggiunge)'::text
            ELSE 'nome'::text
        END AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    b.nome AS in_bindex,
    c.nome AS nel_catalogo
   FROM c
     JOIN b USING (sigla, numero, variante)
  WHERE NOT c.eliminata AND c.nome IS NOT NULL AND c.nome IS DISTINCT FROM b.nome
UNION ALL
 SELECT
        CASE
            WHEN b.codice IS NULL THEN 'codice (aggiunge)'::text
            ELSE 'codice'::text
        END AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    b.codice AS in_bindex,
    c.codice AS nel_catalogo
   FROM c
     JOIN b USING (sigla, numero, variante)
  WHERE NOT c.eliminata AND c.codice IS NOT NULL AND c.codice IS DISTINCT FROM b.codice
UNION ALL
 SELECT
        CASE
            WHEN b.cardmarket_id IS NULL THEN 'cardmarket_id (aggiunge)'::text
            ELSE 'cardmarket_id'::text
        END AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    b.cardmarket_id::text AS in_bindex,
    c.cardmarket_id::text AS nel_catalogo
   FROM c
     JOIN b USING (sigla, numero, variante)
  WHERE NOT c.eliminata AND c.cardmarket_id IS NOT NULL AND c.cardmarket_id IS DISTINCT FROM b.cardmarket_id
UNION ALL
 SELECT
        CASE
            WHEN b.cardmarket_url IS NULL THEN 'cardmarket_url (aggiunge)'::text
            ELSE 'cardmarket_url'::text
        END AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    b.cardmarket_url AS in_bindex,
    c.cardmarket_url AS nel_catalogo
   FROM c
     JOIN b USING (sigla, numero, variante)
  WHERE NOT c.eliminata AND c.cardmarket_url IS NOT NULL AND c.cardmarket_url IS DISTINCT FROM b.cardmarket_url
UNION ALL
 SELECT
        CASE
            WHEN b.rarita IS NULL THEN 'rarita (aggiunge)'::text
            ELSE 'rarita'::text
        END AS tipo,
    c.sigla,
    c.numero,
    c.variante,
    b.rarita AS in_bindex,
    c.rarita AS nel_catalogo
   FROM c
     JOIN b USING (sigla, numero, variante)
  WHERE NOT c.eliminata AND c.rarita IS NOT NULL AND c.rarita IS DISTINCT FROM b.rarita;

create or replace view public.coda_carte as
 SELECT id,
    payload ->> 'nome'::text AS nome,
    COALESCE(payload ->> 'lingua'::text, 'IT'::text) AS lingua,
    COALESCE(payload ->> 'condizione'::text, 'NM'::text) AS condizione,
    COALESCE((payload ->> 'qty'::text)::integer, 1) AS qty,
    COALESCE((payload ->> 'reverse'::text)::boolean, false) AS reverse,
    COALESCE((payload ->> 'first_ed'::text)::boolean, false) AS first_ed,
    payload ->> 'nota'::text AS nota,
        CASE
            WHEN creato_da = auth.uid() THEN payload ->> 'location'::text
            ELSE NULL::text
        END AS location,
    payload ->> 'url_diretto'::text AS url_diretto,
    payload ->> 'tipo_prodotto'::text AS tipo,
    COALESCE(payload ->> 'destinazione'::text, 'collezione'::text) AS destinazione,
    NULLIF(payload ->> 'prezzo_obiettivo'::text, ''::text)::numeric AS prezzo_obiettivo,
    stato,
    creato_da AS owner_id,
    creato_il,
    claimed_by,
    claimed_at,
    dispositivo,
    errore_msg,
    completato_il,
    esito -> 'opzioni_disambiguazione'::text AS opzioni_disambiguazione,
    tentativi_falliti,
    COALESCE((payload ->> 'sigillata_originale'::text)::boolean, false) AS sigillata_originale,
    payload ->> 'integrita_packaging'::text AS integrita_packaging,
        CASE
            WHEN creato_da = auth.uid() THEN payload ->> 'location_secondaria'::text
            ELSE NULL::text
        END AS location_secondaria
   FROM coda_lavoro
  WHERE tipo = ANY (ARRAY['aggiungi_carta'::text, 'aggiungi_wishlist'::text]);


-- ============================================================================
-- VINCOLI (chiavi primarie, esterne, unique, check)
-- ============================================================================

alter table public.achievement_catalogo add constraint achievement_catalogo_pkey PRIMARY KEY (id);

alter table public.achievement_catalogo add constraint achievement_catalogo_rarita_check CHECK ((rarita = ANY (ARRAY['comune'::text, 'rara'::text, 'leggendaria'::text])));

alter table public.achievement_sbloccati add constraint achievement_sbloccati_achievement_id_fkey FOREIGN KEY (achievement_id) REFERENCES achievement_catalogo(id);

alter table public.achievement_sbloccati add constraint achievement_sbloccati_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.achievement_sbloccati add constraint achievement_sbloccati_pkey PRIMARY KEY (owner_id, achievement_id);

alter table public.activity_log add constraint activity_log_pkey PRIMARY KEY (id);

alter table public.activity_log add constraint activity_log_source_check CHECK ((source = ANY (ARRAY['sito'::text, 'estensione'::text])));

alter table public.activity_log add constraint activity_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

alter table public.admin_audit_log add constraint admin_audit_log_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES auth.users(id);

alter table public.admin_audit_log add constraint admin_audit_log_pkey PRIMARY KEY (id);

alter table public.binder_carte add constraint binder_carte_binder_id_fkey FOREIGN KEY (binder_id) REFERENCES binders(id) ON DELETE CASCADE;

alter table public.binder_carte add constraint binder_carte_carta_id_fkey FOREIGN KEY (carta_id) REFERENCES carte(id) ON DELETE CASCADE;

alter table public.binder_carte add constraint binder_carte_owner_binder_carta_key UNIQUE (owner_id, binder_id, carta_id);

alter table public.binder_carte add constraint binder_carte_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.binder_carte add constraint binder_carte_pkey PRIMARY KEY (id);

alter table public.binders add constraint binders_colore_formato CHECK (((colore IS NULL) OR (colore ~ '^#[0-9a-fA-F]{6}$'::text)));

alter table public.binders add constraint binders_location_valore_richiesto CHECK (((tipo <> 'location'::text) OR (location_valore IS NOT NULL)));

alter table public.binders add constraint binders_location_valore_solo_per_location CHECK (((tipo = 'location'::text) OR (location_valore IS NULL)));

alter table public.binders add constraint binders_nome_stato_check CHECK ((nome_stato = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table public.binders add constraint binders_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.binders add constraint binders_owner_tipo_location_uniq UNIQUE (owner_id, tipo, location_valore);

alter table public.binders add constraint binders_pkey PRIMARY KEY (id);

alter table public.binders add constraint binders_stato_pubblicazione_check CHECK ((stato_pubblicazione = ANY (ARRAY['privato'::text, 'in_approvazione'::text, 'pubblico'::text])));

alter table public.binders add constraint binders_tipo_check CHECK ((tipo = ANY (ARRAY['location'::text, 'wishlist'::text, 'extra'::text, 'scambio'::text])));

alter table public.blocchi_chat add constraint blocchi_chat_blocca_id_fkey FOREIGN KEY (blocca_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.blocchi_chat add constraint blocchi_chat_bloccato_id_fkey FOREIGN KEY (bloccato_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.blocchi_chat add constraint blocchi_chat_pkey PRIMARY KEY (blocca_id, bloccato_id);

alter table public.blocchi_chat add constraint blocchi_no_autoblocco CHECK ((blocca_id <> bloccato_id));

alter table public.blocchi_ospiti add constraint blocchi_ospiti_pkey PRIMARY KEY (proprietario_id, dispositivo);

alter table public.blocchi_ospiti add constraint blocchi_ospiti_proprietario_id_fkey FOREIGN KEY (proprietario_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.bustina_carte_possedute add constraint bustina_carte_possedute_owner_carta_key UNIQUE (owner_id, carta_id);

alter table public.bustina_carte_possedute add constraint bustina_carte_possedute_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.bustina_carte_possedute add constraint bustina_carte_possedute_pkey PRIMARY KEY (id);

alter table public.bustina_carte_possedute add constraint bustina_carte_possedute_quantita_check CHECK ((quantita > 0));

alter table public.bustina_catalogo add constraint bustina_catalogo_pkey PRIMARY KEY (carta_id);

alter table public.bustina_catalogo add constraint bustina_catalogo_rarita_check CHECK ((rarita = ANY (ARRAY['comuni'::text, 'non comuni'::text, 'rare'::text, 'ultra rare'::text, 'leggendarie'::text])));

alter table public.bustina_polvere_doppione add constraint bustina_polvere_doppione_pkey PRIMARY KEY (rarita);

alter table public.bustina_polvere_doppione add constraint bustina_polvere_doppione_polvere_check CHECK ((polvere >= 0));

alter table public.bustina_polvere_doppione add constraint bustina_polvere_doppione_rarita_check CHECK ((rarita = ANY (ARRAY['comuni'::text, 'non comuni'::text, 'rare'::text, 'ultra rare'::text, 'leggendarie'::text])));

alter table public.bustina_probabilita add constraint bustina_probabilita_peso_check CHECK ((peso >= 0));

alter table public.bustina_probabilita add constraint bustina_probabilita_pkey PRIMARY KEY (slot, rarita);

alter table public.bustina_probabilita add constraint bustina_probabilita_rarita_check CHECK ((rarita = ANY (ARRAY['comuni'::text, 'non comuni'::text, 'rare'::text, 'ultra rare'::text, 'leggendarie'::text])));

alter table public.bustina_probabilita add constraint bustina_probabilita_slot_check CHECK (((slot >= 1) AND (slot <= 4)));

alter table public.cancellati_193 add constraint cancellati_193_pkey PRIMARY KEY (id);

alter table public.carte add constraint carte_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.carte add constraint carte_pkey PRIMARY KEY (id);

alter table public.carte add constraint carte_url_cardmarket CHECK (((url IS NULL) OR (url = ANY (ARRAY[''::text, '#'::text])) OR ((url ~ '^https://(www\.)?cardmarket\.com/'::text) AND (url !~ '[[:space:]"<>'']'::text)))) NOT VALID;

alter table public.catalogo_aggiornamenti add constraint catalogo_aggiornamenti_pkey PRIMARY KEY (sigla);

alter table public.catalogo_aggiornamenti add constraint catalogo_aggiornamenti_sigla_fkey FOREIGN KEY (sigla) REFERENCES set_espansioni(sigla) ON UPDATE CASCADE ON DELETE CASCADE;

alter table public.catalogo_copia_giri add constraint catalogo_copia_giri_pkey PRIMARY KEY (id);

alter table public.catalogo_copia_prova_carte add constraint catalogo_copia_prova_carte_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.catalogo_copia_prova_set add constraint catalogo_copia_prova_set_pkey PRIMARY KEY (sigla);

alter table public.catalogo_copia_registro add constraint catalogo_copia_registro_giro_fkey FOREIGN KEY (giro) REFERENCES catalogo_copia_giri(id);

alter table public.catalogo_copia_registro add constraint catalogo_copia_registro_pkey PRIMARY KEY (id);

alter table public.catalogo_foto_fonti add constraint catalogo_foto_fonti_lingua_tcgdex_check CHECK ((lingua_tcgdex = ANY (ARRAY['ja'::text, 'ko'::text, 'zh-tw'::text, 'zh-cn'::text])));

alter table public.catalogo_foto_fonti add constraint catalogo_foto_fonti_pkey PRIMARY KEY (sigla);

alter table public.catalogo_foto_fonti add constraint catalogo_foto_fonti_sigla_fkey FOREIGN KEY (sigla) REFERENCES set_espansioni(sigla) ON DELETE CASCADE;

alter table public.catalogo_foto_giri add constraint catalogo_foto_giri_pkey PRIMARY KEY (id);

alter table public.catalogo_giri add constraint catalogo_giri_pkey PRIMARY KEY (id);

alter table public.catalogo_rarita_traduzioni add constraint catalogo_rarita_traduzioni_pkey PRIMARY KEY (epoca, codice);

alter table public.catalogo_ricompense add constraint catalogo_ricompense_categoria_check CHECK ((categoria = ANY (ARRAY['missione'::text, 'traguardo'::text])));

alter table public.catalogo_ricompense add constraint catalogo_ricompense_pkey PRIMARY KEY (voce_id);

alter table public.catalogo_tcgdex add constraint catalogo_tcgdex_deciso_da_fkey FOREIGN KEY (deciso_da) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public.catalogo_tcgdex add constraint catalogo_tcgdex_pkey PRIMARY KEY (tcgdex_id);

alter table public.catalogo_tcgdex add constraint catalogo_tcgdex_stato_check CHECK ((stato = ANY (ARRAY['nostro'::text, 'da_confermare'::text, 'ignorato'::text])));

alter table public.cestino add constraint cestino_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.cestino add constraint cestino_pkey PRIMARY KEY (id);

alter table public.cestino add constraint cestino_tabella_check CHECK ((tabella = ANY (ARRAY['carte'::text, 'prodotti_sealed'::text])));

alter table public.chat_restrizioni_utente add constraint chat_restrizioni_utente_impostato_da_fkey FOREIGN KEY (impostato_da) REFERENCES auth.users(id);

alter table public.chat_restrizioni_utente add constraint chat_restrizioni_utente_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.chat_restrizioni_utente add constraint chat_restrizioni_utente_pkey PRIMARY KEY (owner_id);

alter table public.coda_lavoro add constraint coda_lavoro_claimed_by_fkey FOREIGN KEY (claimed_by) REFERENCES auth.users(id);

alter table public.coda_lavoro add constraint coda_lavoro_creato_da_fkey FOREIGN KEY (creato_da) REFERENCES auth.users(id);

alter table public.coda_lavoro add constraint coda_lavoro_pkey PRIMARY KEY (id);

alter table public.coda_lavoro add constraint coda_lavoro_stato_check CHECK ((stato = ANY (ARRAY['pending'::text, 'in_corso'::text, 'completato'::text, 'errore'::text])));

alter table public.coda_lavoro add constraint coda_lavoro_tipo_check CHECK ((tipo = ANY (ARRAY['aggiungi_carta'::text, 'aggiungi_wishlist'::text, 'controlla_prezzi'::text, 'controlla_prezzi_wishlist'::text])));

alter table public.configurazione_app add constraint configurazione_app_pkey PRIMARY KEY (chiave);

alter table public.contenitori add constraint contenitori_nome_check CHECK (((btrim(nome) <> ''::text) AND (nome = btrim(nome)) AND (length(nome) <= 60) AND (nome <> '?'::text)));

alter table public.contenitori add constraint contenitori_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.contenitori add constraint contenitori_pkey PRIMARY KEY (id);

alter table public.conversazioni add constraint conversazioni_coppia_unica UNIQUE (owner_a, owner_b);

alter table public.conversazioni add constraint conversazioni_ordine CHECK ((owner_a < owner_b));

alter table public.conversazioni add constraint conversazioni_owner_a_fkey FOREIGN KEY (owner_a) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.conversazioni add constraint conversazioni_owner_b_fkey FOREIGN KEY (owner_b) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.conversazioni add constraint conversazioni_pkey PRIMARY KEY (id);

alter table public.correzioni_manuali_carte add constraint correzioni_manuali_carte_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.correzioni_manuali_carte add constraint correzioni_manuali_carte_pkey PRIMARY KEY (id);

alter table public.correzioni_manuali_carte add constraint correzioni_url_diretto_cardmarket CHECK (((url_diretto IS NULL) OR (url_diretto = ANY (ARRAY[''::text, '#'::text])) OR ((url_diretto ~ '^https://(www\.)?cardmarket\.com/'::text) AND (url_diretto !~ '[[:space:]"<>'']'::text)))) NOT VALID;

alter table public.dispositivi_estensione add constraint dispositivi_estensione_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.dispositivi_estensione add constraint dispositivi_estensione_pkey PRIMARY KEY (owner_id, dispositivo);

alter table public.foto_carte add constraint foto_carte_etichetta_check CHECK (((etichetta IS NULL) OR ((tipo = 'difetto'::text) AND (etichetta = ANY (ARRAY['angolo'::text, 'bordo'::text, 'graffio'::text, 'centratura'::text, 'stampa'::text, 'altro'::text])))));

alter table public.foto_carte add constraint foto_carte_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.foto_carte add constraint foto_carte_pkey PRIMARY KEY (id);

alter table public.foto_carte add constraint foto_carte_tabella_check CHECK ((tabella = ANY (ARRAY['carte'::text, 'prodotti_sealed'::text])));

alter table public.foto_carte add constraint foto_carte_tipo_check CHECK ((tipo = ANY (ARRAY['fronte'::text, 'retro'::text, 'difetto'::text])));

alter table public.foto_carte_da_pulire add constraint foto_carte_da_pulire_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.foto_carte_da_pulire add constraint foto_carte_da_pulire_pkey PRIMARY KEY (storage_path);

alter table public.inventario_ricompense add constraint inventario_ricompense_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.inventario_ricompense add constraint inventario_ricompense_pkey PRIMARY KEY (id);

alter table public.inventario_ricompense add constraint inventario_ricompense_tipo_check CHECK ((tipo = ANY (ARRAY['polvere'::text, 'stampino'::text, 'bustina'::text, 'skip_missione'::text])));

alter table public.location add constraint location_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.location add constraint location_owner_id_nome_tipo_key UNIQUE (owner_id, nome, tipo);

alter table public.location add constraint location_pkey PRIMARY KEY (id);

alter table public.location add constraint location_tipo_check CHECK ((tipo = ANY (ARRAY['carta'::text, 'sealed'::text])));

alter table public.messaggi add constraint messaggi_conversazione_id_fkey FOREIGN KEY (conversazione_id) REFERENCES conversazioni(id) ON DELETE CASCADE;

alter table public.messaggi add constraint messaggi_mittente_id_fkey FOREIGN KEY (mittente_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.messaggi add constraint messaggi_pkey PRIMARY KEY (id);

alter table public.messaggi add constraint messaggi_richiesta_etichetta_len CHECK (((richiesta_etichetta IS NULL) OR (char_length(richiesta_etichetta) <= 120)));

alter table public.messaggi add constraint messaggi_richiesta_id_fkey FOREIGN KEY (richiesta_id) REFERENCES richieste_scambio(id) ON DELETE SET NULL;

alter table public.messaggi add constraint messaggi_testo_check CHECK (((char_length(testo) >= 1) AND (char_length(testo) <= 2000)));

alter table public.missioni_completate add constraint missioni_completate_finestra_check CHECK ((finestra = ANY (ARRAY['giornaliera'::text, 'settimanale'::text, 'mensile'::text, 'una_tantum'::text])));

alter table public.missioni_completate add constraint missioni_completate_origine_check CHECK ((origine = ANY (ARRAY['normale'::text, 'skip'::text])));

alter table public.missioni_completate add constraint missioni_completate_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.missioni_completate add constraint missioni_completate_owner_id_periodo_missione_id_key UNIQUE (owner_id, periodo, missione_id);

alter table public.missioni_completate add constraint missioni_completate_pkey PRIMARY KEY (id);

alter table public.movimenti_collezione add constraint movimenti_collezione_fonte_check CHECK ((fonte = ANY (ARRAY['sito'::text, 'estensione'::text, 'rpc'::text])));

alter table public.movimenti_collezione add constraint movimenti_collezione_oggetto_tipo_check CHECK ((oggetto_tipo = ANY (ARRAY['carta'::text, 'sealed'::text])));

alter table public.movimenti_collezione add constraint movimenti_collezione_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.movimenti_collezione add constraint movimenti_collezione_pkey PRIMARY KEY (id);

alter table public.movimenti_collezione add constraint movimenti_collezione_tipo_evento_check CHECK ((tipo_evento = ANY (ARRAY['aggiunta'::text, 'rimozione'::text, 'vendita_scambio'::text, 'prezzo_automatico'::text, 'prezzo_manuale'::text, 'variazione_quantita'::text, 'correzione'::text])));

alter table public.ordini add constraint ordini_creato_da_fkey FOREIGN KEY (creato_da) REFERENCES auth.users(id);

alter table public.ordini add constraint ordini_parametri_senza_location CHECK (((parametri IS NULL) OR (NOT (parametri ? 'locations'::text))));

alter table public.ordini add constraint ordini_pkey PRIMARY KEY (id);

alter table public.ordini add constraint ordini_preso_in_carico_da_fkey FOREIGN KEY (preso_in_carico_da) REFERENCES auth.users(id);

alter table public.ordini add constraint ordini_tipo_check CHECK ((tipo = ANY (ARRAY['aggiungi_carta'::text, 'aggiungi_carte'::text, 'aggiungi_wishlist'::text, 'controlla_prezzi'::text, 'controlla_prezzi_wishlist'::text, 'controlla_prezzi_sealed'::text])));

alter table public.ordini_parametri_privati add constraint ordini_parametri_privati_ordine_id_fkey FOREIGN KEY (ordine_id) REFERENCES ordini(id) ON DELETE CASCADE;

alter table public.ordini_parametri_privati add constraint ordini_parametri_privati_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.ordini_parametri_privati add constraint ordini_parametri_privati_pkey PRIMARY KEY (ordine_id);

alter table public.pending_requests add constraint pending_requests_pkey PRIMARY KEY (id);

alter table public.pending_requests add constraint pending_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);

alter table public.pending_requests add constraint pending_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table public.pending_requests add constraint pending_requests_type_check CHECK ((type = ANY ('{photo_upload,password_reset,username_change,other,binder_nome,scaffale_nome}'::text[])));

alter table public.pending_requests add constraint pending_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

alter table public.preferenze_utente add constraint preferenze_utente_binder_modalita_visualizzazione_check CHECK ((binder_modalita_visualizzazione = ANY (ARRAY['immagini'::text, 'elenco'::text])));

alter table public.preferenze_utente add constraint preferenze_utente_layout_home_pc_check CHECK (((layout_home_pc IS NULL) OR ((jsonb_typeof(layout_home_pc) = 'array'::text) AND (pg_column_size(layout_home_pc) < 100000))));

alter table public.preferenze_utente add constraint preferenze_utente_layout_home_telefono_check CHECK (((layout_home_telefono IS NULL) OR ((jsonb_typeof(layout_home_telefono) = 'array'::text) AND (pg_column_size(layout_home_telefono) < 100000))));

alter table public.preferenze_utente add constraint preferenze_utente_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.preferenze_utente add constraint preferenze_utente_pkey PRIMARY KEY (owner_id);

alter table public.preferenze_utente add constraint preferenze_utente_tab_predefinita_check CHECK (((tab_predefinita IS NULL) OR (tab_predefinita = ANY (ARRAY['home'::text, 'visualizzazione'::text, 'inserimento'::text, 'prezzi'::text, 'binder'::text, 'sealed'::text, 'richieste'::text, 'dafare'::text]))));

alter table public.prodotti_sealed add constraint prodotti_sealed_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.prodotti_sealed add constraint prodotti_sealed_pkey PRIMARY KEY (id);

alter table public.prodotti_sealed add constraint prodotti_sealed_url_cardmarket CHECK (((url IS NULL) OR (url = ANY (ARRAY[''::text, '#'::text])) OR ((url ~ '^https://(www\.)?cardmarket\.com/'::text) AND (url !~ '[[:space:]"<>'']'::text)))) NOT VALID;

alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id);

alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table public.profiles add constraint profiles_role_check CHECK ((role = ANY (ARRAY['user'::text, 'admin'::text])));

alter table public.pulizia_181 add constraint pulizia_181_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_183 add constraint pulizia_183_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_189 add constraint pulizia_189_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_190 add constraint pulizia_190_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_199 add constraint pulizia_199_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_carte_175 add constraint pulizia_carte_175_pkey PRIMARY KEY (carta);

alter table public.pulizia_pagine_177 add constraint pulizia_pagine_177_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_pagine_178 add constraint pulizia_pagine_178_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_pagine_182 add constraint pulizia_pagine_182_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.pulizia_pagine_188 add constraint pulizia_pagine_188_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.richieste_scambio add constraint richieste_scambio_codice_rq_key UNIQUE (codice_rq);

alter table public.richieste_scambio add constraint richieste_scambio_euro_check CHECK ((((euro_da_richiedente >= (0)::numeric) AND (euro_da_richiedente <= (10000)::numeric)) AND ((euro_da_proprietario >= (0)::numeric) AND (euro_da_proprietario <= (10000)::numeric)) AND ((euro_da_richiedente = (0)::numeric) OR (euro_da_proprietario = (0)::numeric))));

alter table public.richieste_scambio add constraint richieste_scambio_motivo_chiusura_check CHECK (((motivo_chiusura IS NULL) OR (motivo_chiusura = ANY (ARRAY['ho_cambiato_idea'::text, 'non_piu_disponibile'::text, 'accordo_non_concluso'::text, 'errore_prenotazione'::text, 'sostituito_altro_accordo'::text, 'intervento_amministrativo'::text, 'scaduta'::text, 'bloccato'::text]))));

alter table public.richieste_scambio add constraint richieste_scambio_ospite_contatto_tipo_check CHECK (((ospite_contatto_tipo IS NULL) OR (ospite_contatto_tipo = ANY (ARRAY['whatsapp'::text, 'telegram'::text, 'instagram'::text, 'email'::text, 'persona'::text]))));

alter table public.richieste_scambio add constraint richieste_scambio_ospite_lunghezze CHECK ((((ospite_nome IS NULL) OR (char_length(ospite_nome) <= 40)) AND ((ospite_contatto IS NULL) OR (char_length(ospite_contatto) <= 100)) AND ((ospite_messaggio IS NULL) OR (char_length(ospite_messaggio) <= 300)) AND ((ospite_dispositivo IS NULL) OR (char_length(ospite_dispositivo) <= 64))));

alter table public.richieste_scambio add constraint richieste_scambio_pkey PRIMARY KEY (id);

alter table public.richieste_scambio add constraint richieste_scambio_proposta_senza_ospite CHECK (((tipo = 'richiesta'::text) OR ((codice_rq IS NULL) AND (richiedente_id IS NOT NULL))));

alter table public.richieste_scambio add constraint richieste_scambio_proprietario_id_fkey FOREIGN KEY (proprietario_id) REFERENCES auth.users(id);

alter table public.richieste_scambio add constraint richieste_scambio_richiedente_id_fkey FOREIGN KEY (richiedente_id) REFERENCES auth.users(id);

alter table public.richieste_scambio add constraint richieste_scambio_richiedente_o_ospite CHECK (((richiedente_id IS NOT NULL) <> (codice_rq IS NOT NULL)));

alter table public.richieste_scambio add constraint richieste_scambio_sostituisce_id_fkey FOREIGN KEY (sostituisce_id) REFERENCES richieste_scambio(id) ON DELETE SET NULL;

alter table public.richieste_scambio add constraint richieste_scambio_stato_check CHECK ((stato = ANY (ARRAY['aperta'::text, 'chiusa'::text])));

alter table public.richieste_scambio add constraint richieste_scambio_stato_proposta_check CHECK ((((tipo = 'proposta'::text) = (stato_proposta IS NOT NULL)) AND ((stato_proposta IS NULL) OR (stato_proposta = ANY (ARRAY['in_attesa'::text, 'accettata'::text, 'conclusa'::text, 'rifiutata'::text, 'annullata'::text, 'superata'::text, 'scaduta'::text])))));

alter table public.richieste_scambio add constraint richieste_scambio_tipo_check CHECK ((tipo = ANY (ARRAY['richiesta'::text, 'proposta'::text])));

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_carta_id_fkey FOREIGN KEY (carta_id) REFERENCES carte(id) ON DELETE SET NULL;

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_motivo_chiusura_check CHECK (((motivo_chiusura IS NULL) OR (motivo_chiusura = ANY (ARRAY['ho_cambiato_idea'::text, 'non_piu_disponibile'::text, 'accordo_non_concluso'::text, 'errore_prenotazione'::text, 'sostituito_altro_accordo'::text, 'intervento_amministrativo'::text, 'scaduta'::text, 'bloccato'::text]))));

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_pkey PRIMARY KEY (id);

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_prodotto_sealed_id_fkey FOREIGN KEY (prodotto_sealed_id) REFERENCES prodotti_sealed(id) ON DELETE SET NULL;

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_proprietario_id_fkey FOREIGN KEY (proprietario_id) REFERENCES auth.users(id);

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_quantita_richiesta_check CHECK ((quantita_richiesta > 0));

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_richiedente_id_fkey FOREIGN KEY (richiedente_id) REFERENCES auth.users(id);

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_richiesta_id_fkey FOREIGN KEY (richiesta_id) REFERENCES richieste_scambio(id) ON DELETE CASCADE;

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_stato_riga_check CHECK ((stato_riga = ANY (ARRAY['in_attesa'::text, 'accettata'::text, 'rifiutata'::text, 'annullata'::text, 'conclusa'::text])));

alter table public.richieste_scambio_righe add constraint richieste_scambio_righe_un_solo_tipo CHECK (((((carta_id IS NOT NULL))::integer + ((prodotto_sealed_id IS NOT NULL))::integer) <= 1));

alter table public.scaffale_prodotti add constraint scaffale_prodotti_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.scaffale_prodotti add constraint scaffale_prodotti_owner_id_scaffale_id_prodotto_id_key UNIQUE (owner_id, scaffale_id, prodotto_id);

alter table public.scaffale_prodotti add constraint scaffale_prodotti_pkey PRIMARY KEY (id);

alter table public.scaffale_prodotti add constraint scaffale_prodotti_prodotto_id_fkey FOREIGN KEY (prodotto_id) REFERENCES prodotti_sealed(id) ON DELETE CASCADE;

alter table public.scaffale_prodotti add constraint scaffale_prodotti_scaffale_id_fkey FOREIGN KEY (scaffale_id) REFERENCES scaffali(id) ON DELETE CASCADE;

alter table public.scaffali add constraint scaffali_nome_stato_check CHECK ((nome_stato = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table public.scaffali add constraint scaffali_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.scaffali add constraint scaffali_pkey PRIMARY KEY (id);

alter table public.scaffali add constraint scaffali_stato_pubblicazione_check CHECK ((stato_pubblicazione = ANY (ARRAY['privato'::text, 'in_approvazione'::text, 'pubblico'::text])));

alter table public.scaffali add constraint scaffali_tipo_check CHECK ((tipo = ANY (ARRAY['libero'::text, 'vetrina'::text, 'scambio'::text])));

alter table public.sealed_catalogo add constraint sealed_catalogo_foto_check CHECK ((foto ~ '^\d+\.webp$'::text));

alter table public.sealed_catalogo add constraint sealed_catalogo_foto_cm_check CHECK ((foto_cm ~ '^https://product-images\.s3\.cardmarket\.com/\d+/\d+/[^/?#]+$'::text));

alter table public.sealed_catalogo add constraint sealed_catalogo_id_espansione_fkey FOREIGN KEY (id_espansione) REFERENCES sealed_espansioni_cm(id_espansione);

alter table public.sealed_catalogo add constraint sealed_catalogo_id_prodotto_check CHECK ((id_prodotto > 0));

alter table public.sealed_catalogo add constraint sealed_catalogo_id_prodotto_key UNIQUE (id_prodotto);

alter table public.sealed_catalogo add constraint sealed_catalogo_nome_check CHECK (((length(nome) >= 1) AND (length(nome) <= 300)));

alter table public.sealed_catalogo add constraint sealed_catalogo_pkey PRIMARY KEY (url);

alter table public.sealed_catalogo add constraint sealed_catalogo_slug_check CHECK (((length(slug) >= 1) AND (length(slug) <= 300)));

alter table public.sealed_catalogo add constraint sealed_catalogo_url_check CHECK ((url ~ '^https://www\.cardmarket\.com/it/Pokemon/Products/[A-Za-z-]+/[^/?#]+$'::text));

alter table public.sealed_catalogo_giri add constraint sealed_catalogo_giri_id_espansione_check CHECK ((id_espansione >= 0));

alter table public.sealed_catalogo_giri add constraint sealed_catalogo_giri_pkey PRIMARY KEY (id_categoria, id_espansione);

alter table public.sealed_espansioni_cm add constraint sealed_espansioni_cm_id_espansione_check CHECK ((id_espansione > 0));

alter table public.sealed_espansioni_cm add constraint sealed_espansioni_cm_nome_check CHECK (((length(nome) >= 1) AND (length(nome) <= 200)));

alter table public.sealed_espansioni_cm add constraint sealed_espansioni_cm_pkey PRIMARY KEY (id_espansione);

alter table public.segnalazioni_bug add constraint segnalazioni_bug_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.segnalazioni_bug add constraint segnalazioni_bug_pkey PRIMARY KEY (id);

alter table public.segnalazioni_chat add constraint segnalazioni_chat_conversazione_id_fkey FOREIGN KEY (conversazione_id) REFERENCES conversazioni(id) ON DELETE CASCADE;

alter table public.segnalazioni_chat add constraint segnalazioni_chat_pkey PRIMARY KEY (id);

alter table public.segnalazioni_chat add constraint segnalazioni_chat_segnalato_da_fkey FOREIGN KEY (segnalato_da) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.set_carte add constraint set_carte_cardmarket_url_check CHECK (((cardmarket_url IS NULL) OR (cardmarket_url ~ '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/[^[:space:]"<>'']+$'::text)));

alter table public.set_carte add constraint set_carte_codice_check CHECK (((codice IS NULL) OR (codice ~ '^[A-Z0-9][A-Z0-9.-]*( [A-Z0-9]+)?$'::text)));

alter table public.set_carte add constraint set_carte_numero_check CHECK ((numero > 0));

alter table public.set_carte add constraint set_carte_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.set_carte add constraint set_carte_sigla_fkey FOREIGN KEY (sigla) REFERENCES set_espansioni(sigla) ON UPDATE CASCADE ON DELETE CASCADE;

alter table public.set_carte_ignorate add constraint set_carte_ignorate_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.set_carte_ignorate add constraint set_carte_ignorate_pkey PRIMARY KEY (owner_id, sigla, numero, variante);

alter table public.set_carte_prima_176 add constraint set_carte_prima_176_pkey PRIMARY KEY (sigla, numero, variante);

alter table public.set_espansioni add constraint set_espansioni_carte_totali_check CHECK ((carte_totali > 0));

alter table public.set_espansioni add constraint set_espansioni_lingua_check CHECK ((lingua = ANY (ARRAY['INT'::text, 'JP'::text, 'KOR'::text, 'CHN'::text, 'CHN-T'::text])));

alter table public.set_espansioni add constraint set_espansioni_pkey PRIMARY KEY (sigla);

alter table public.set_espansioni add constraint set_espansioni_totale_coerente CHECK (((carte_base IS NULL) OR (carte_totali >= carte_base)));

alter table public.set_nascosti add constraint set_nascosti_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.set_nascosti add constraint set_nascosti_pkey PRIMARY KEY (owner_id, sigla);

alter table public.set_soglie_notificate add constraint set_soglie_notificate_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.set_soglie_notificate add constraint set_soglie_notificate_pkey PRIMARY KEY (owner_id, sigla, soglia);

alter table public.set_soglie_notificate add constraint set_soglie_notificate_soglia_check CHECK ((soglia = ANY (ARRAY[0, 25, 50, 75, 90, 99, 100])));

alter table public.shop_acquisti add constraint shop_acquisti_articolo_id_fkey FOREIGN KEY (articolo_id) REFERENCES shop_articoli(id);

alter table public.shop_acquisti add constraint shop_acquisti_compratore_id_fkey FOREIGN KEY (compratore_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.shop_acquisti add constraint shop_acquisti_destinatario_id_fkey FOREIGN KEY (destinatario_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public.shop_acquisti add constraint shop_acquisti_pkey PRIMARY KEY (id);

alter table public.shop_acquisti add constraint shop_acquisti_prezzo_check CHECK ((prezzo > 0));

alter table public.shop_articoli add constraint shop_articoli_a_tempo_scadenza CHECK (((stato <> 'a_tempo'::text) OR (fino_al IS NOT NULL)));

alter table public.shop_articoli add constraint shop_articoli_categoria_check CHECK ((categoria = ANY (ARRAY['sfere'::text, 'scaffali'::text, 'tema'::text, 'cornici'::text, 'retro'::text, 'bustine'::text, 'altro'::text])));

alter table public.shop_articoli add constraint shop_articoli_chiave_key UNIQUE (chiave);

alter table public.shop_articoli add constraint shop_articoli_descrizione_check CHECK ((length(descrizione) <= 400));

alter table public.shop_articoli add constraint shop_articoli_limite_utente_check CHECK (((limite_utente IS NULL) OR (limite_utente > 0)));

alter table public.shop_articoli add constraint shop_articoli_nome_check CHECK (((length(btrim(nome)) >= 1) AND (length(btrim(nome)) <= 60)));

alter table public.shop_articoli add constraint shop_articoli_pkey PRIMARY KEY (id);

alter table public.shop_articoli add constraint shop_articoli_prezzo_check CHECK (((prezzo > 0) AND (prezzo <= 100000)));

alter table public.shop_articoli add constraint shop_articoli_regalo_solo_bustine CHECK (((NOT regalabile) OR (categoria = 'bustine'::text)));

alter table public.shop_articoli add constraint shop_articoli_stato_check CHECK ((stato = ANY (ARRAY['bozza'::text, 'in_vendita'::text, 'a_tempo'::text, 'ritirato'::text])));

alter table public.shop_possessi add constraint shop_possessi_acquisto_id_fkey FOREIGN KEY (acquisto_id) REFERENCES shop_acquisti(id) ON DELETE SET NULL;

alter table public.shop_possessi add constraint shop_possessi_articolo_id_fkey FOREIGN KEY (articolo_id) REFERENCES shop_articoli(id);

alter table public.shop_possessi add constraint shop_possessi_owner_id_articolo_id_key UNIQUE (owner_id, articolo_id);

alter table public.shop_possessi add constraint shop_possessi_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.shop_possessi add constraint shop_possessi_pkey PRIMARY KEY (id);

alter table public.storico_prezzi add constraint storico_prezzi_pkey PRIMARY KEY (id);

alter table public.storico_valore_collezione add constraint storico_valore_collezione_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.storico_valore_collezione add constraint storico_valore_collezione_pkey PRIMARY KEY (id);

alter table public.storico_valore_collezione add constraint storico_valore_uno_al_giorno UNIQUE (owner_id, giorno);

alter table public.traguardi_riscossi add constraint traguardi_riscossi_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.traguardi_riscossi add constraint traguardi_riscossi_owner_id_traguardo_id_key UNIQUE (owner_id, traguardo_id);

alter table public.traguardi_riscossi add constraint traguardi_riscossi_pkey PRIMARY KEY (id);

alter table public.ultima_visita add constraint ultima_visita_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.ultima_visita add constraint ultima_visita_pkey PRIMARY KEY (owner_id);

alter table public.user_media add constraint user_media_binder_id_fkey FOREIGN KEY (binder_id) REFERENCES binders(id) ON DELETE CASCADE;

alter table public.user_media add constraint user_media_binder_o_scaffale_non_entrambi CHECK (((binder_id IS NULL) OR (scaffale_id IS NULL)));

alter table public.user_media add constraint user_media_pkey PRIMARY KEY (id);

alter table public.user_media add constraint user_media_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);

alter table public.user_media add constraint user_media_scaffale_id_fkey FOREIGN KEY (scaffale_id) REFERENCES scaffali(id) ON DELETE CASCADE;

alter table public.user_media add constraint user_media_source_check CHECK ((source = ANY (ARRAY['upload'::text, 'default'::text])));

alter table public.user_media add constraint user_media_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table public.user_media add constraint user_media_user_binder_slot_uniq UNIQUE (user_id, binder_id, slot);

alter table public.user_media add constraint user_media_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

alter table public.wishlist add constraint wishlist_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.wishlist add constraint wishlist_pkey PRIMARY KEY (id);

alter table public.wishlist add constraint wishlist_url_cardmarket CHECK (((url IS NULL) OR (url = ANY (ARRAY[''::text, '#'::text])) OR ((url ~ '^https://(www\.)?cardmarket\.com/'::text) AND (url !~ '[[:space:]"<>'']'::text)))) NOT VALID;

alter table public.wishlist_sealed add constraint wishlist_sealed_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id);

alter table public.wishlist_sealed add constraint wishlist_sealed_pkey PRIMARY KEY (id);

alter table public.work_in_progress add constraint work_in_progress_attivato_da_fkey FOREIGN KEY (attivato_da) REFERENCES auth.users(id);

alter table public.work_in_progress add constraint work_in_progress_messaggio_check CHECK ((messaggio = ANY (ARRAY['Un Ditto ha copiato qualche impostazione di troppo. Stiamo sistemando.'::text, 'Il Professor Oak sta facendo un controllo qualità. Torniamo presto.'::text, 'Team Rocket ha temporaneamente preso possesso di questa pagina. Stiamo recuperando tutto.'::text, 'Porygon sta aggiornando questa funzione. Nessun Pokémon è stato danneggiato.'::text, 'Questa funzione è in evoluzione. Torna a trovarci tra poco.'::text])));

alter table public.work_in_progress add constraint work_in_progress_pkey PRIMARY KEY (id);

alter table public.work_in_progress add constraint work_in_progress_target_tipo_check CHECK ((target_tipo = ANY (ARRAY['widget'::text, 'pagina'::text, 'binder_speciale'::text, 'funzione'::text])));

alter table public.work_in_progress add constraint work_in_progress_target_tipo_target_id_key UNIQUE (target_tipo, target_id);

alter table public.worker_presenza add constraint worker_presenza_pkey PRIMARY KEY (user_id);

alter table public.worker_presenza add constraint worker_presenza_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);


-- ============================================================================
-- INDICI
-- ============================================================================

CREATE UNIQUE INDEX activity_log_aiuto_gruppo_unico ON public.activity_log USING btree (user_id, ((details ->> 'riga_id'::text)), ((details ->> 'tipo'::text)), COALESCE((details ->> 'giorno'::text), ''::text)) WHERE (action = 'aiuto_gruppo'::text);

CREATE INDEX activity_log_user_idx ON public.activity_log USING btree (user_id, created_at DESC);

CREATE INDEX binder_carte_binder_id_idx ON public.binder_carte USING btree (binder_id);

CREATE INDEX binder_carte_carta_id_idx ON public.binder_carte USING btree (carta_id);

CREATE INDEX binders_owner_id_idx ON public.binders USING btree (owner_id);

CREATE INDEX bustina_catalogo_rarita_attiva_idx ON public.bustina_catalogo USING btree (rarita) WHERE attiva;

CREATE INDEX catalogo_foto_giri_aperti_idx ON public.catalogo_foto_giri USING btree (inviata_il) WHERE (letta_il IS NULL);

CREATE INDEX catalogo_giri_il_idx ON public.catalogo_giri USING btree (il DESC);

CREATE INDEX cestino_owner_idx ON public.cestino USING btree (owner_id, eliminato_il DESC);

CREATE UNIQUE INDEX contenitori_owner_nome_key ON public.contenitori USING btree (owner_id, lower(nome));

CREATE UNIQUE INDEX foto_carte_un_fronte_retro ON public.foto_carte USING btree (carta_id, tabella, tipo) WHERE (tipo = ANY (ARRAY['fronte'::text, 'retro'::text]));

CREATE INDEX idx_activity_log_aiuto_gruppo ON public.activity_log USING btree (action, user_id) WHERE (action = 'aiuto_gruppo'::text);

CREATE INDEX idx_carte_claim ON public.carte USING btree (stato, claimed_by, claimed_at);

CREATE INDEX idx_carte_lookup ON public.carte USING btree (owner_id, codice, lingua, condizione);

CREATE INDEX idx_carte_stato ON public.carte USING btree (stato);

CREATE INDEX idx_carte_ultimo_controllo ON public.carte USING btree (owner_id, stato, ultimo_controllo);

CREATE INDEX idx_coda_lavoro_creato_da ON public.coda_lavoro USING btree (creato_da);

CREATE INDEX idx_coda_lavoro_stato_creato ON public.coda_lavoro USING btree (stato, creato_il);

CREATE INDEX idx_correzioni_manuali_owner ON public.correzioni_manuali_carte USING btree (owner_id);

CREATE INDEX idx_foto_carte_carta ON public.foto_carte USING btree (carta_id);

CREATE INDEX idx_foto_carte_owner ON public.foto_carte USING btree (owner_id);

CREATE INDEX idx_inventario_owner_tipo ON public.inventario_ricompense USING btree (owner_id, tipo);

CREATE INDEX idx_messaggi_conversazione ON public.messaggi USING btree (conversazione_id, creato_il);

CREATE INDEX idx_movimenti_collezione_owner_data ON public.movimenti_collezione USING btree (owner_id, avvenuto_il DESC);

CREATE INDEX idx_movimenti_collezione_owner_tipo ON public.movimenti_collezione USING btree (owner_id, tipo_evento);

CREATE INDEX idx_prodotti_sealed_claim ON public.prodotti_sealed USING btree (stato, claimed_by, claimed_at);

CREATE INDEX idx_prodotti_sealed_owner ON public.prodotti_sealed USING btree (owner_id);

CREATE INDEX idx_prodotti_sealed_stato ON public.prodotti_sealed USING btree (stato);

CREATE INDEX idx_richieste_scambio_ospite_dispositivo ON public.richieste_scambio USING btree (ospite_dispositivo) WHERE (ospite_dispositivo IS NOT NULL);

CREATE INDEX idx_richieste_scambio_righe_accettate ON public.richieste_scambio_righe USING btree (carta_id, prodotto_sealed_id) WHERE (stato_riga = 'accettata'::text);

CREATE INDEX idx_richieste_scambio_righe_carta ON public.richieste_scambio_righe USING btree (carta_id) WHERE (carta_id IS NOT NULL);

CREATE INDEX idx_richieste_scambio_righe_prodotto ON public.richieste_scambio_righe USING btree (prodotto_sealed_id) WHERE (prodotto_sealed_id IS NOT NULL);

CREATE INDEX idx_richieste_scambio_righe_richiesta ON public.richieste_scambio_righe USING btree (richiesta_id);

CREATE INDEX idx_segnalazioni_conversazione ON public.segnalazioni_chat USING btree (conversazione_id);

CREATE INDEX idx_storico_prezzi_carta ON public.storico_prezzi USING btree (carta_id, registrato_il);

CREATE INDEX idx_storico_valore_owner_giorno ON public.storico_valore_collezione USING btree (owner_id, giorno DESC);

CREATE INDEX messaggi_richiesta_id_idx ON public.messaggi USING btree (richiesta_id);

CREATE INDEX ordini_parametri_privati_owner_id_idx ON public.ordini_parametri_privati USING btree (owner_id);

CREATE INDEX scaffale_prodotti_prodotto_id_idx ON public.scaffale_prodotti USING btree (prodotto_id);

CREATE INDEX scaffale_prodotti_scaffale_id_idx ON public.scaffale_prodotti USING btree (scaffale_id);

CREATE UNIQUE INDEX scaffali_owner_vetrina_uniq ON public.scaffali USING btree (owner_id) WHERE (tipo = 'vetrina'::text);

CREATE INDEX sealed_catalogo_espansione_idx ON public.sealed_catalogo USING btree (id_espansione, id_categoria);

CREATE INDEX set_carte_cardmarket_id_idx ON public.set_carte USING btree (cardmarket_id) WHERE (cardmarket_id IS NOT NULL);

CREATE INDEX set_carte_cardmarket_url_idx ON public.set_carte USING btree (cardmarket_url) WHERE (cardmarket_url IS NOT NULL);

CREATE INDEX set_carte_numero_idx ON public.set_carte USING btree (numero);

CREATE INDEX set_espansioni_data_uscita_idx ON public.set_espansioni USING btree (data_uscita DESC NULLS LAST);

CREATE INDEX shop_acquisti_articolo ON public.shop_acquisti USING btree (articolo_id);

CREATE INDEX shop_acquisti_compratore ON public.shop_acquisti USING btree (compratore_id, articolo_id);

CREATE INDEX shop_acquisti_destinatario ON public.shop_acquisti USING btree (destinatario_id);

CREATE UNIQUE INDEX user_media_un_profilo ON public.user_media USING btree (user_id) WHERE ((slot = 'profilo'::text) AND (binder_id IS NULL) AND (scaffale_id IS NULL));

CREATE UNIQUE INDEX user_media_user_scaffale_slot_uniq ON public.user_media USING btree (user_id, scaffale_id, slot) WHERE (scaffale_id IS NOT NULL);

CREATE INDEX wishlist_owner_id_idx ON public.wishlist USING btree (owner_id);


-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

alter table public.achievement_catalogo enable row level security;

alter table public.achievement_sbloccati enable row level security;

alter table public.activity_log enable row level security;

alter table public.admin_audit_log enable row level security;

alter table public.binder_carte enable row level security;

alter table public.binders enable row level security;

alter table public.blocchi_chat enable row level security;

alter table public.blocchi_ospiti enable row level security;

alter table public.bustina_carte_possedute enable row level security;

alter table public.bustina_catalogo enable row level security;

alter table public.bustina_polvere_doppione enable row level security;

alter table public.bustina_probabilita enable row level security;

alter table public.cancellati_193 enable row level security;

alter table public.carte enable row level security;

alter table public.catalogo_aggiornamenti enable row level security;

alter table public.catalogo_copia_giri enable row level security;

alter table public.catalogo_copia_prova_carte enable row level security;

alter table public.catalogo_copia_prova_set enable row level security;

alter table public.catalogo_copia_registro enable row level security;

alter table public.catalogo_foto_fonti enable row level security;

alter table public.catalogo_foto_giri enable row level security;

alter table public.catalogo_giri enable row level security;

alter table public.catalogo_rarita_traduzioni enable row level security;

alter table public.catalogo_ricompense enable row level security;

alter table public.catalogo_tcgdex enable row level security;

alter table public.cestino enable row level security;

alter table public.chat_restrizioni_utente enable row level security;

alter table public.coda_lavoro enable row level security;

alter table public.configurazione_app enable row level security;

alter table public.contenitori enable row level security;

alter table public.conversazioni enable row level security;

alter table public.correzioni_manuali_carte enable row level security;

alter table public.dispositivi_estensione enable row level security;

alter table public.foto_carte enable row level security;

alter table public.foto_carte_da_pulire enable row level security;

alter table public.inventario_ricompense enable row level security;

alter table public.location enable row level security;

alter table public.messaggi enable row level security;

alter table public.missioni_completate enable row level security;

alter table public.movimenti_collezione enable row level security;

alter table public.ordini enable row level security;

alter table public.ordini_parametri_privati enable row level security;

alter table public.pending_requests enable row level security;

alter table public.preferenze_utente enable row level security;

alter table public.prodotti_sealed enable row level security;

alter table public.profiles enable row level security;

alter table public.pulizia_180_set enable row level security;

alter table public.pulizia_180_soglie enable row level security;

alter table public.pulizia_181 enable row level security;

alter table public.pulizia_183 enable row level security;

alter table public.pulizia_189 enable row level security;

alter table public.pulizia_190 enable row level security;

alter table public.pulizia_199 enable row level security;

alter table public.pulizia_carte_175 enable row level security;

alter table public.pulizia_pagine_177 enable row level security;

alter table public.pulizia_pagine_178 enable row level security;

alter table public.pulizia_pagine_182 enable row level security;

alter table public.pulizia_pagine_188 enable row level security;

alter table public.rarita_prima_192 enable row level security;

alter table public.richieste_scambio enable row level security;

alter table public.richieste_scambio_righe enable row level security;

alter table public.scaffale_prodotti enable row level security;

alter table public.scaffali enable row level security;

alter table public.sealed_catalogo enable row level security;

alter table public.sealed_catalogo_giri enable row level security;

alter table public.sealed_espansioni_cm enable row level security;

alter table public.segnalazioni_bug enable row level security;

alter table public.segnalazioni_chat enable row level security;

alter table public.set_carte enable row level security;

alter table public.set_carte_ignorate enable row level security;

alter table public.set_carte_prima_176 enable row level security;

alter table public.set_espansioni enable row level security;

alter table public.set_nascosti enable row level security;

alter table public.set_soglie_notificate enable row level security;

alter table public.shop_acquisti enable row level security;

alter table public.shop_articoli enable row level security;

alter table public.shop_possessi enable row level security;

alter table public.storico_prezzi enable row level security;

alter table public.storico_valore_collezione enable row level security;

alter table public.traguardi_riscossi enable row level security;

alter table public.ultima_visita enable row level security;

alter table public.user_media enable row level security;

alter table public.wishlist enable row level security;

alter table public.wishlist_sealed enable row level security;

alter table public.work_in_progress enable row level security;

alter table public.worker_presenza enable row level security;


-- ============================================================================
-- POLICY RLS (tabelle)
-- ============================================================================

create policy "chiunque autenticato legge il catalogo achievement" on public.achievement_catalogo as PERMISSIVE for SELECT to public using ((( SELECT auth.role() AS role) = 'authenticated'::text));

create policy "utenti leggono i propri achievement sbloccati" on public.achievement_sbloccati as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "admin legge tutto il log attività" on public.activity_log as PERMISSIVE for SELECT to public using (is_admin());

create policy "utente crea le proprie voci di log" on public.activity_log as PERMISSIVE for INSERT to public with check (((( SELECT auth.uid() AS uid) = user_id) AND (action <> 'aiuto_gruppo'::text)));

create policy "utente legge le proprie voci di log" on public.activity_log as PERMISSIVE for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));

create policy "solo admin legge il log admin" on public.admin_audit_log as PERMISSIVE for SELECT to public using (is_admin());

create policy "utenti gestiscono il proprio binder" on public.binder_carte as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti gestiscono i propri binder" on public.binders as PERMISSIVE for ALL to public using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy blocchi_select on public.blocchi_chat as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = blocca_id));

create policy "proprietario legge i propri blocchi ospite" on public.blocchi_ospiti as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = proprietario_id));

create policy "propria collezione bustina" on public.bustina_carte_possedute as PERMISSIVE for SELECT to public using (((owner_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin)));

create policy "catalogo bustina in lettura" on public.bustina_catalogo as PERMISSIVE for SELECT to authenticated using (true);

create policy "polvere doppione in lettura" on public.bustina_polvere_doppione as PERMISSIVE for SELECT to authenticated using (true);

create policy "probabilita bustina in lettura" on public.bustina_probabilita as PERMISSIVE for SELECT to authenticated using (true);

create policy "propria collezione" on public.carte as PERMISSIVE for ALL to public using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "admin legge gli aggiornamenti del catalogo" on public.catalogo_aggiornamenti as PERMISSIVE for SELECT to authenticated using (is_admin());

create policy "admin legge le fonti delle foto" on public.catalogo_foto_fonti as PERMISSIVE for SELECT to authenticated using (is_admin());

create policy "admin legge i giri delle foto" on public.catalogo_foto_giri as PERMISSIVE for SELECT to authenticated using (is_admin());

create policy "admin legge i giri del catalogo" on public.catalogo_giri as PERMISSIVE for SELECT to authenticated using (is_admin());

create policy "chiunque autenticato legge il catalogo ricompense" on public.catalogo_ricompense as PERMISSIVE for SELECT to public using ((( SELECT auth.role() AS role) = 'authenticated'::text));

create policy "admin legge i set di tcgdex" on public.catalogo_tcgdex as PERMISSIVE for SELECT to authenticated using (is_admin());

create policy "cestino: ognuno svuota il suo" on public.cestino as PERMISSIVE for DELETE to authenticated using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "cestino: ognuno vede il suo" on public.cestino as PERMISSIVE for SELECT to authenticated using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy chat_restrizioni_admin_delete on public.chat_restrizioni_utente as PERMISSIVE for DELETE to public using (is_admin());

create policy chat_restrizioni_admin_insert on public.chat_restrizioni_utente as PERMISSIVE for INSERT to public with check (is_admin());

create policy chat_restrizioni_admin_update on public.chat_restrizioni_utente as PERMISSIVE for UPDATE to public using (is_admin()) with check (is_admin());

create policy chat_restrizioni_select_proprio on public.chat_restrizioni_utente as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = owner_id) OR ( SELECT is_admin() AS is_admin)));

create policy "crea proprie richieste" on public.coda_lavoro as PERMISSIVE for INSERT to public with check ((creato_da = ( SELECT auth.uid() AS uid)));

create policy "vede le proprie richieste" on public.coda_lavoro as PERMISSIVE for SELECT to public using ((creato_da = ( SELECT auth.uid() AS uid)));

create policy "chiunque legge la configurazione" on public.configurazione_app as PERMISSIVE for SELECT to authenticated using (true);

create policy "propri contenitori" on public.contenitori as PERMISSIVE for ALL to public using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "admin legge le conversazioni segnalate" on public.conversazioni as PERMISSIVE for SELECT to authenticated using ((( SELECT is_admin() AS is_admin) AND (EXISTS ( SELECT 1
   FROM segnalazioni_chat s
  WHERE (s.conversazione_id = conversazioni.id)))));

create policy conversazioni_select on public.conversazioni as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = owner_a) OR (( SELECT auth.uid() AS uid) = owner_b)));

create policy "owner elimina le proprie correzioni manuali" on public.correzioni_manuali_carte as PERMISSIVE for DELETE to public using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "owner inserisce le proprie correzioni manuali" on public.correzioni_manuali_carte as PERMISSIVE for INSERT to public with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "owner legge le proprie correzioni manuali" on public.correzioni_manuali_carte as PERMISSIVE for SELECT to public using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "dispositivi: lettura propri o admin" on public.dispositivi_estensione as PERMISSIVE for SELECT to public using (((owner_id = ( SELECT auth.uid() AS uid)) OR is_admin()));

create policy "utenti gestiscono le foto delle proprie carte" on public.foto_carte as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "proprietario legge i propri file da pulire" on public.foto_carte_da_pulire as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "proprietario toglie i propri file da pulire" on public.foto_carte_da_pulire as PERMISSIVE for DELETE to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono le proprie ricompense" on public.inventario_ricompense as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "proprie location" on public.location as PERMISSIVE for ALL to public using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy messaggi_select on public.messaggi as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) IN ( SELECT conversazioni.owner_a
   FROM conversazioni
  WHERE (conversazioni.id = messaggi.conversazione_id)
UNION
 SELECT conversazioni.owner_b
   FROM conversazioni
  WHERE (conversazioni.id = messaggi.conversazione_id))) OR (is_admin() AND (EXISTS ( SELECT 1
   FROM segnalazioni_chat s
  WHERE (s.conversazione_id = messaggi.conversazione_id))))));

create policy "utenti leggono le proprie missioni completate" on public.missioni_completate as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono i propri movimenti collezione" on public.movimenti_collezione as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti scrivono i propri movimenti collezione" on public.movimenti_collezione as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "ordini: creazione solo propri e in attesa" on public.ordini as PERMISSIVE for INSERT to authenticated with check (((creato_da = ( SELECT auth.uid() AS uid)) AND (stato = 'pending'::text) AND (preso_in_carico_da IS NULL) AND (preso_in_carico_il IS NULL) AND (completato_il IS NULL) AND (risultato IS NULL) AND (errore_msg IS NULL)));

create policy "ordini: modifica se in attesa o preso in carico da me" on public.ordini as PERMISSIVE for UPDATE to authenticated using (((stato = 'pending'::text) OR (preso_in_carico_da = ( SELECT auth.uid() AS uid)))) with check (((preso_in_carico_da = ( SELECT auth.uid() AS uid)) OR ((stato = 'pending'::text) AND (preso_in_carico_da IS NULL))));

create policy "utenti autenticati possono leggere ordini" on public.ordini as PERMISSIVE for SELECT to authenticated using (true);

create policy "proprietario legge i propri parametri privati" on public.ordini_parametri_privati as PERMISSIVE for SELECT to authenticated using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "admin aggiorna le richieste" on public.pending_requests as PERMISSIVE for UPDATE to public using (is_admin());

create policy "utente crea le proprie richieste" on public.pending_requests as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "utente vede le proprie richieste" on public.pending_requests as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = user_id) OR ( SELECT is_admin() AS is_admin)));

create policy "utenti gestiscono le proprie preferenze" on public.preferenze_utente as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "propria collezione sealed" on public.prodotti_sealed as PERMISSIVE for ALL to public using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "admin modifica i profili" on public.profiles as PERMISSIVE for UPDATE to public using (is_admin());

create policy "utente vede il proprio profilo" on public.profiles as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = id) OR ( SELECT is_admin() AS is_admin)));

create policy "coinvolti leggono la propria richiesta" on public.richieste_scambio as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = richiedente_id) OR (( SELECT auth.uid() AS uid) = proprietario_id) OR is_admin()));

create policy "coinvolti leggono le proprie righe" on public.richieste_scambio_righe as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = richiedente_id) OR (( SELECT auth.uid() AS uid) = proprietario_id) OR is_admin()));

create policy "utenti gestiscono il proprio scaffale" on public.scaffale_prodotti as PERMISSIVE for ALL to public using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti gestiscono i propri scaffali" on public.scaffali as PERMISSIVE for ALL to public using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "gruppo legge l'elenco sealed" on public.sealed_catalogo as PERMISSIVE for SELECT to authenticated using (true);

create policy "gruppo legge i giri dell'elenco sealed" on public.sealed_catalogo_giri as PERMISSIVE for SELECT to authenticated using (true);

create policy "gruppo legge le espansioni Cardmarket" on public.sealed_espansioni_cm as PERMISSIVE for SELECT to authenticated using (true);

create policy "admin legge tutte le segnalazioni" on public.segnalazioni_bug as PERMISSIVE for SELECT to public using (is_admin());

create policy "admin segna gestite le segnalazioni" on public.segnalazioni_bug as PERMISSIVE for UPDATE to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));

create policy "utenti inviano le proprie segnalazioni" on public.segnalazioni_bug as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "admin segna gestite le segnalazioni" on public.segnalazioni_chat as PERMISSIVE for UPDATE to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));

create policy segnalazioni_select on public.segnalazioni_chat as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = segnalato_da) OR is_admin()));

create policy "admin aggiorna il catalogo set" on public.set_carte as PERMISSIVE for UPDATE to authenticated using (is_admin()) with check (is_admin());

create policy "admin elimina dal catalogo set" on public.set_carte as PERMISSIVE for DELETE to authenticated using (is_admin());

create policy "admin inserisce nel catalogo set" on public.set_carte as PERMISSIVE for INSERT to authenticated with check (is_admin());

create policy "chiunque legge il catalogo set" on public.set_carte as PERMISSIVE for SELECT to anon, authenticated using (true);

create policy "utenti aggiornano le proprie carte ignorate" on public.set_carte_ignorate as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti eliminano le proprie carte ignorate" on public.set_carte_ignorate as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti inseriscono le proprie carte ignorate" on public.set_carte_ignorate as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono le proprie carte ignorate" on public.set_carte_ignorate as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "admin aggiorna le espansioni" on public.set_espansioni as PERMISSIVE for UPDATE to authenticated using (is_admin()) with check (is_admin());

create policy "admin elimina le espansioni" on public.set_espansioni as PERMISSIVE for DELETE to authenticated using (is_admin());

create policy "admin inserisce le espansioni" on public.set_espansioni as PERMISSIVE for INSERT to authenticated with check (is_admin());

create policy "chiunque legge le espansioni" on public.set_espansioni as PERMISSIVE for SELECT to anon, authenticated using (true);

create policy "utenti aggiornano i propri set nascosti" on public.set_nascosti as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti eliminano i propri set nascosti" on public.set_nascosti as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti inseriscono i propri set nascosti" on public.set_nascosti as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono i propri set nascosti" on public.set_nascosti as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti aggiornano le proprie soglie set" on public.set_soglie_notificate as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti eliminano le proprie soglie set" on public.set_soglie_notificate as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti inseriscono le proprie soglie set" on public.set_soglie_notificate as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono le proprie soglie set" on public.set_soglie_notificate as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "shop acquisti miei o admin" on public.shop_acquisti as PERMISSIVE for SELECT to authenticated using (((compratore_id = ( SELECT auth.uid() AS uid)) OR (destinatario_id = ( SELECT auth.uid() AS uid)) OR is_admin()));

create policy "shop articoli visibili" on public.shop_articoli as PERMISSIVE for SELECT to authenticated using (((stato <> 'bozza'::text) OR is_admin()));

create policy "shop possessi miei" on public.shop_possessi as PERMISSIVE for SELECT to authenticated using (((owner_id = ( SELECT auth.uid() AS uid)) OR is_admin()));

create policy "utenti leggono il proprio storico prezzi" on public.storico_prezzi as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy storico_valore_aggiornamento_proprio on public.storico_valore_collezione as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy storico_valore_lettura_propria on public.storico_valore_collezione as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy storico_valore_scrittura_propria on public.storico_valore_collezione as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono i propri traguardi riscossi" on public.traguardi_riscossi as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "propria visita" on public.ultima_visita as PERMISSIVE for ALL to authenticated using ((owner_id = ( SELECT auth.uid() AS uid))) with check ((owner_id = ( SELECT auth.uid() AS uid)));

create policy "admin aggiorna tutti i media" on public.user_media as PERMISSIVE for UPDATE to public using (is_admin());

create policy "utente aggiorna sempre i propri media" on public.user_media as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "utente crea/aggiorna i propri media" on public.user_media as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "utente vede i propri media" on public.user_media as PERMISSIVE for SELECT to public using (((( SELECT auth.uid() AS uid) = user_id) OR ( SELECT is_admin() AS is_admin)));

create policy "utenti aggiornano la propria wishlist" on public.wishlist as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti eliminano dalla propria wishlist" on public.wishlist as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti inseriscono nella propria wishlist" on public.wishlist as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono la propria wishlist" on public.wishlist as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti aggiornano la propria wishlist sealed" on public.wishlist_sealed as PERMISSIVE for UPDATE to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti eliminano dalla propria wishlist sealed" on public.wishlist_sealed as PERMISSIVE for DELETE to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti inseriscono nella propria wishlist sealed" on public.wishlist_sealed as PERMISSIVE for INSERT to public with check ((( SELECT auth.uid() AS uid) = owner_id));

create policy "utenti leggono la propria wishlist sealed" on public.wishlist_sealed as PERMISSIVE for SELECT to public using ((( SELECT auth.uid() AS uid) = owner_id));

create policy "chiunque autenticato legge i work in progress" on public.work_in_progress as PERMISSIVE for SELECT to public using ((( SELECT auth.role() AS role) = 'authenticated'::text));

create policy "solo admin cancella i work in progress" on public.work_in_progress as PERMISSIVE for DELETE to public using (( SELECT is_admin() AS is_admin));

create policy "solo admin inserisce i work in progress" on public.work_in_progress as PERMISSIVE for INSERT to public with check (( SELECT is_admin() AS is_admin));

create policy "solo admin modifica i work in progress" on public.work_in_progress as PERMISSIVE for UPDATE to public using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));

create policy "propria presenza" on public.worker_presenza as PERMISSIVE for ALL to public using ((user_id = ( SELECT auth.uid() AS uid))) with check ((user_id = ( SELECT auth.uid() AS uid)));


-- ============================================================================
-- TRIGGER
-- ============================================================================

CREATE TRIGGER coda_carte_instead_delete INSTEAD OF DELETE ON public.coda_carte FOR EACH ROW EXECUTE FUNCTION _coda_carte_view_delete();

CREATE TRIGGER coda_carte_instead_insert INSTEAD OF INSERT ON public.coda_carte FOR EACH ROW EXECUTE FUNCTION _coda_carte_view_insert();

CREATE TRIGGER coda_carte_instead_update INSTEAD OF UPDATE ON public.coda_carte FOR EACH ROW EXECUTE FUNCTION _coda_carte_view_update();

CREATE TRIGGER ordini_annullato_resta_annullato BEFORE UPDATE ON public.ordini FOR EACH ROW EXECUTE FUNCTION ordini_annullato_resta_annullato();

CREATE TRIGGER trg_binders_blocca_rinomina_diretta BEFORE UPDATE ON public.binders FOR EACH ROW EXECUTE FUNCTION _binders_blocca_rinomina_diretta();

CREATE TRIGGER trg_binders_forza_condivisione BEFORE INSERT OR UPDATE ON public.binders FOR EACH ROW EXECUTE FUNCTION _binders_forza_condivisione();

CREATE TRIGGER trg_carte_cestino BEFORE DELETE ON public.carte FOR EACH ROW EXECUTE FUNCTION _cestino_registra();

CREATE TRIGGER trg_carte_insegna_al_catalogo AFTER INSERT OR UPDATE ON public.carte FOR EACH ROW EXECUTE FUNCTION _carte_insegna_al_catalogo();

CREATE TRIGGER trg_carte_location_secondaria BEFORE INSERT OR UPDATE OF location, location_secondaria ON public.carte FOR EACH ROW EXECUTE FUNCTION _carte_location_secondaria_pulisci();

CREATE TRIGGER trg_carte_pulisci_foto AFTER DELETE ON public.carte FOR EACH ROW EXECUTE FUNCTION _foto_carte_pulisci_oggetto();

CREATE TRIGGER trg_carte_scambio_automatico AFTER INSERT OR UPDATE OF location, qty, stato, owner_id ON public.carte FOR EACH ROW EXECUTE FUNCTION _carte_scambio_automatico();

CREATE TRIGGER trg_carte_sigillata_pulisci BEFORE UPDATE OF sigillata_originale ON public.carte FOR EACH ROW WHEN ((old.sigillata_originale IS DISTINCT FROM new.sigillata_originale)) EXECUTE FUNCTION _carte_sigillata_pulisci();

CREATE TRIGGER trg_carte_updated_at BEFORE UPDATE ON public.carte FOR EACH ROW EXECUTE FUNCTION aggiorna_updated_at();

CREATE TRIGGER trg_chat_restrizioni_traccia BEFORE INSERT OR UPDATE ON public.chat_restrizioni_utente FOR EACH ROW EXECUTE FUNCTION _chat_restrizioni_traccia_modifica();

CREATE TRIGGER trg_foto_carte_controlla BEFORE INSERT OR UPDATE ON public.foto_carte FOR EACH ROW EXECUTE FUNCTION _foto_carte_controlla();

CREATE TRIGGER trg_prodotti_sealed_cestino BEFORE DELETE ON public.prodotti_sealed FOR EACH ROW EXECUTE FUNCTION _cestino_registra();

CREATE TRIGGER trg_prodotti_sealed_pulisci_foto AFTER DELETE ON public.prodotti_sealed FOR EACH ROW EXECUTE FUNCTION _foto_carte_pulisci_oggetto();

CREATE TRIGGER trg_prodotti_sealed_updated_at BEFORE UPDATE ON public.prodotti_sealed FOR EACH ROW EXECUTE FUNCTION aggiorna_updated_at();

CREATE TRIGGER trg_sealed_integrita_pulisci BEFORE UPDATE OF integrita_packaging ON public.prodotti_sealed FOR EACH ROW WHEN ((old.integrita_packaging IS DISTINCT FROM new.integrita_packaging)) EXECUTE FUNCTION _sealed_integrita_pulisci();

CREATE TRIGGER trg_storico_prezzo_carte AFTER INSERT OR UPDATE ON public.carte FOR EACH ROW EXECUTE FUNCTION _cardsync_registra_storico_prezzo();

CREATE TRIGGER trg_storico_prezzo_sealed AFTER INSERT OR UPDATE ON public.prodotti_sealed FOR EACH ROW EXECUTE FUNCTION _cardsync_registra_storico_prezzo();

CREATE TRIGGER trg_storico_prezzo_wishlist AFTER INSERT OR UPDATE ON public.wishlist FOR EACH ROW EXECUTE FUNCTION _cardsync_registra_storico_prezzo();

CREATE TRIGGER trg_traccia_prezzo_precedente BEFORE UPDATE ON public.carte FOR EACH ROW EXECUTE FUNCTION _cardsync_traccia_prezzo_precedente();

CREATE TRIGGER trg_traccia_prezzo_precedente_sealed BEFORE UPDATE ON public.prodotti_sealed FOR EACH ROW EXECUTE FUNCTION _cardsync_traccia_prezzo_precedente();

CREATE TRIGGER trg_traccia_prezzo_precedente_wishlist BEFORE UPDATE ON public.wishlist FOR EACH ROW EXECUTE FUNCTION _cardsync_traccia_prezzo_precedente();

CREATE TRIGGER trg_user_media_approva_solo_admin BEFORE INSERT OR UPDATE ON public.user_media FOR EACH ROW EXECUTE FUNCTION _user_media_approva_solo_admin();


-- ============================================================================
-- BUCKET STORAGE
-- ============================================================================

insert into storage.buckets (id, name, public) values ('bustina-assets', 'bustina-assets', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('bustina-immagini', 'bustina-immagini', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('bustina-quotes', 'bustina-quotes', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('bustina-testi', 'bustina-testi', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('default-assets', 'default-assets', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('foto-carte', 'foto-carte', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('immagini-carte', 'immagini-carte', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('immaginivisibili', 'immaginivisibili', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('sealed-foto', 'sealed-foto', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('shop-articoli', 'shop-articoli', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('user-media', 'user-media', false) on conflict (id) do nothing;


-- ============================================================================
-- POLICY STORAGE (storage.objects)
-- ============================================================================

create policy "Public read bustina-assets" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'bustina-assets'::text));

create policy "admin elimina file bustina" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = ANY (ARRAY['bustina-immagini'::text, 'bustina-testi'::text, 'bustina-assets'::text])) AND is_admin()));

create policy "admin legge tutti i file" on storage.objects as PERMISSIVE for SELECT to public using (((bucket_id = 'user-media'::text) AND is_admin()));

create policy "admin modifica file bustina" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = ANY (ARRAY['bustina-immagini'::text, 'bustina-testi'::text, 'bustina-assets'::text])) AND is_admin())) with check (((bucket_id = ANY (ARRAY['bustina-immagini'::text, 'bustina-testi'::text, 'bustina-assets'::text])) AND is_admin()));

create policy "admin scrive file bustina" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = ANY (ARRAY['bustina-immagini'::text, 'bustina-testi'::text, 'bustina-assets'::text])) AND is_admin()));

create policy "admin scrive immaginivisibili" on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'immaginivisibili'::text) AND is_admin()));

create policy "admin sovrascrive immaginivisibili" on storage.objects as PERMISSIVE for UPDATE to public using (((bucket_id = 'immaginivisibili'::text) AND is_admin()));

create policy "catalogo sealed carica le foto" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'sealed-foto'::text) AND catalogo_sealed_e_mio()));

create policy "catalogo sealed sostituisce le foto" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'sealed-foto'::text) AND catalogo_sealed_e_mio())) with check (((bucket_id = 'sealed-foto'::text) AND catalogo_sealed_e_mio()));

create policy "chiunque legge le foto sealed" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'sealed-foto'::text));

create policy "chiunque legge le immagini carte (bucket pubblico)" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'immagini-carte'::text));

create policy "lettura pubblica bustina-immagini" on storage.objects as PERMISSIVE for SELECT to anon, authenticated using ((bucket_id = 'bustina-immagini'::text));

create policy "lettura pubblica bustina-testi" on storage.objects as PERMISSIVE for SELECT to anon, authenticated using ((bucket_id = 'bustina-testi'::text));

create policy "lettura pubblica default-assets" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'default-assets'::text));

create policy "lettura pubblica immaginivisibili" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'immaginivisibili'::text));

create policy "shop articoli: admin aggiorna" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'shop-articoli'::text) AND is_admin()));

create policy "shop articoli: admin cancella" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'shop-articoli'::text) AND is_admin()));

create policy "shop articoli: admin carica" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'shop-articoli'::text) AND is_admin()));

create policy "utente carica i propri file" on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'user-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "utente legge i propri file" on storage.objects as PERMISSIVE for SELECT to public using (((bucket_id = 'user-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "utente sostituisce i propri file" on storage.objects as PERMISSIVE for UPDATE to public using (((bucket_id = 'user-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "utenti autenticati caricano immagini carte" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'immagini-carte'::text) AND (name ~ '^[0-9a-f]{24}\.(jpg|png|webp)$'::text)));

create policy "utenti autenticati leggono i file approvati altrui" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'user-media'::text) AND _foto_media_approvata(name, updated_at)));

create policy "utenti autenticati sovrascrivono immagini carte" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'immagini-carte'::text) AND (owner_id = (( SELECT auth.uid() AS uid))::text))) with check (((bucket_id = 'immagini-carte'::text) AND (owner_id = (( SELECT auth.uid() AS uid))::text) AND (name ~ '^[0-9a-f]{24}\.(jpg|png|webp)$'::text)));

create policy "utenti caricano le proprie foto dettaglio" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'foto-carte'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "utenti elencano le proprie foto dettaglio" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'foto-carte'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "utenti eliminano le proprie foto dettaglio" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'foto-carte'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));


-- ============================================================================
-- PERMESSI DI ESECUZIONE DELLE FUNZIONI (solo documentazione)
-- ============================================================================

-- _binder_scambio_di(p_owner uuid) → postgres=X/postgres

-- _binders_blocca_rinomina_diretta() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _binders_forza_condivisione() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _cardsync_registra_storico_prezzo() → postgres=X/postgres, service_role=X/postgres

-- _cardsync_traccia_prezzo_precedente() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _carta_in_binder_pubblico(p_carta_id uuid) → postgres=X/postgres

-- _carte_insegna_al_catalogo() → postgres=X/postgres

-- _carte_location_secondaria_pulisci() → postgres=X/postgres

-- _carte_scambio_automatico() → postgres=X/postgres

-- _carte_sigillata_pulisci() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _catalogo_cron_ok(p_segreto text) → postgres=X/postgres, service_role=X/postgres

-- _catalogo_foto_chiedi() → postgres=X/postgres

-- _catalogo_foto_leggi() → postgres=X/postgres

-- _catalogo_impara(p_codice text, p_lingua text, p_url text, p_immagine text) → postgres=X/postgres

-- _catalogo_prossimo_set() → postgres=X/postgres, service_role=X/postgres

-- _catalogo_segna(p_sigla text, p_cursore integer, p_finito boolean, p_esito text) → postgres=X/postgres, service_role=X/postgres

-- _catalogo_tcgdex_scrivi(p_sigla text, p_righe jsonb) → postgres=X/postgres, service_role=X/postgres

-- _cestino_registra() → postgres=X/postgres

-- _chat_ha_link_esterno(p_testo text) → postgres=X/postgres

-- _chat_ha_parolacce(p_testo text) → postgres=X/postgres

-- _chat_restrizioni_traccia_modifica() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _chat_utente_vietato(p_uid uuid) → postgres=X/postgres

-- _coda_carte_view_delete() → postgres=X/postgres, service_role=X/postgres

-- _coda_carte_view_insert() → postgres=X/postgres, service_role=X/postgres

-- _coda_carte_view_update() → postgres=X/postgres, service_role=X/postgres

-- _foto_carte_controlla() → postgres=X/postgres

-- _foto_carte_pulisci_oggetto() → postgres=X/postgres

-- _foto_media_approvata(p_percorso text, p_file_cambiato_il timestamp with time zone) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _genera_codice_rq() → postgres=X/postgres

-- _giorni_controllo_automatico(p_prezzo numeric, p_giorni_minimi integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- _pulisci_dati_ospite(p_richiesta_id uuid) → postgres=X/postgres

-- _rank_condizione(p_condizione text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _rank_integrita(p_integrita text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _scadi_proposte() → postgres=X/postgres

-- _scadi_richieste_ospite() → postgres=X/postgres

-- _scambio_disponibile(p_owner uuid, p_tipo text, p_oggetto uuid) → postgres=X/postgres

-- _scambio_trasferisci_riga(p_riga_id uuid) → postgres=X/postgres

-- _sealed_integrita_pulisci() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _shop_attiva_esclusivo(p_owner uuid, p_articolo uuid) → postgres=X/postgres

-- _shop_gruppo(p_categoria text, p_stile jsonb) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- _user_media_approva_solo_admin() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- accetta_riga_richiesta(p_riga_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_ban_user(p_target uuid, p_until timestamp with time zone, p_reason text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_contesto_richiesta(p_request_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_hard_delete_user(p_target uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_process_pending_request(p_request_id uuid, p_decisione text, p_payload jsonb) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_reset_password(p_target uuid, p_new_password text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_restore_user(p_target uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_revoke_sessions(p_target uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_soft_delete_user(p_target uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- admin_unban_user(p_target uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_integrita_controllo_sealed(p_id uuid, p_minimo numeric, p_da_integrita boolean, p_riga_coda_id bigint) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_nota_controllo_gruppo(p_id uuid, p_nota text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_prezzo_controllo_gruppo(p_id uuid, p_prezzo numeric, p_immagine text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_prezzo_controllo_gruppo_sealed(p_id uuid, p_prezzo numeric, p_immagine text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_prezzo_controllo_gruppo_wishlist(p_id uuid, p_prezzo numeric, p_immagine text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_sigillata_controllo(p_id uuid, p_minimo numeric, p_da_sigillata boolean, p_riga_coda_id bigint) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_updated_at() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- aggiorna_url_controllo_gruppo(p_id uuid, p_url text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_url_controllo_gruppo_sealed(p_id uuid, p_url text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- aggiorna_url_controllo_gruppo_wishlist(p_id uuid, p_url text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- annulla_ordine(p_ordine_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- annulla_proposta(p_richiesta_id uuid, p_motivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- annulla_riga_richiesta(p_riga_id uuid, p_motivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- apri_bustina(p_rarita_forzata text) → postgres=X/postgres, authenticated=X/postgres

-- blocca_ospite(p_richiesta_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- blocca_utente(p_bloccato_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- bustine_stato() → postgres=X/postgres, authenticated=X/postgres

-- catalogo_cerca(p_nome text, p_numero integer, p_sigle text[], p_lingue text[], p_totale integer, p_limite integer, p_serie text) → postgres=X/postgres, authenticated=X/postgres

-- catalogo_copia_applica(p_giro bigint) → postgres=X/postgres

-- catalogo_copia_confronta(p_giro bigint) → postgres=X/postgres

-- catalogo_copia_scarica() → postgres=X/postgres

-- catalogo_rarita_bindex(p_sigla text, p_rarita text, p_nome text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- catalogo_sealed_e_mio() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_sealed_errore(p_id_categoria integer, p_id_espansione integer, p_esito text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_sealed_foto_mancanti(p_limite integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_sealed_foto_salvata(p_url text, p_foto text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_sealed_prossimo() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_sealed_salva_espansioni(p_id_categoria integer, p_espansioni jsonb) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_sealed_salva_pagina(p_id_categoria integer, p_id_espansione integer, p_prodotti jsonb, p_completa boolean, p_totale integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- catalogo_set_conferma(p_tcgdex_id text, p_sigla text, p_nome text) → postgres=X/postgres, authenticated=X/postgres

-- catalogo_set_ignora(p_tcgdex_id text) → postgres=X/postgres, authenticated=X/postgres

-- chiudi_ordini_abbandonati() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- completa_lavoro(p_id bigint, p_esito jsonb, p_errore_msg text) → postgres=X/postgres, service_role=X/postgres

-- completa_riga_coda_carte(p_riga_coda_id bigint, p_nome text, p_codice text, p_location text, p_qty integer, p_lingua text, p_condizione text, p_url text, p_prezzo numeric, p_note text, p_immagine text, p_tipo text, p_destinazione text, p_prezzo_obiettivo numeric, p_sigillata_originale boolean) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- concludi_riga_richiesta(p_riga_id uuid, p_location_scelta text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- conta_carte_da_controllare_gruppo(p_owner_id_richiesto uuid, p_solo_proprie boolean, p_filtro_location text[], p_solo_vecchie boolean, p_giorni_minimi integer, p_ordine_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- conta_lavoro_pendente(p_user_id uuid, p_aiuta_gruppo boolean, p_tipi text[]) → postgres=X/postgres, service_role=X/postgres

-- conta_prodotti_sealed_da_controllare_gruppo(p_owner_id_richiesto uuid, p_solo_proprie boolean, p_filtro_scaffali uuid[], p_solo_vecchie boolean, p_giorni_minimi integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- conta_wishlist_da_controllare_gruppo(p_ordine_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- crea_ordine_controllo_prezzi(p_locations text[], p_aiuta_gruppo boolean, p_soglia numeric) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- handle_new_user() → postgres=X/postgres

-- handle_password_verification_attempt(event jsonb) → postgres=X/postgres, supabase_auth_admin=X/postgres

-- imposta_colore_cornice(p_principale text, p_secondario text) → postgres=X/postgres, authenticated=X/postgres

-- imposta_location_scambio_automatico(p_nome text, p_attivo boolean) → postgres=X/postgres, authenticated=X/postgres

-- imposta_nickname(p_nickname text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- invia_messaggio(p_conversazione_id uuid, p_testo text, p_richiesta_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- invia_richiesta_ospite(p_proprietario_id uuid, p_righe jsonb, p_nome text, p_contatto_tipo text, p_contatto text, p_messaggio text, p_dispositivo text) → postgres=X/postgres, anon=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- invia_richiesta_scambio(p_proprietario_id uuid, p_righe jsonb) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- is_admin() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_binder_id_owner(p_owner_id uuid, p_tipo text, p_location_valore text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_binder_pubblico(p_binder_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_binder_pubblico_info(p_binder_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_card_back_approvata(p_owner_id uuid, p_binder_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_colore_cornice_pubblico(p_owner_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_contributi_gruppo() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_foto_carte(p_carta_ids uuid[]) → postgres=X/postgres, anon=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_foto_profilo(p_user_ids uuid[]) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_media_binder_pubblico(p_binder_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_richiesta_ospite(p_codice text) → postgres=X/postgres, anon=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_scaffale_pubblico(p_scaffale_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_scaffale_pubblico_info(p_scaffale_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_scaffale_scambio_pubblico(p_owner_id uuid) → postgres=X/postgres, anon=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_scambio_condiviso(p_owner_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_scambio_per_proposta(p_altro uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_sealed_condiviso(p_owner_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_stato_claim_gruppo(p_soglia_minuti integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- leggi_variazioni_da(p_da timestamp with time zone) → postgres=X/postgres, authenticated=X/postgres

-- leggi_wishlist_condivisa(p_owner_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- leggi_wishlist_sealed_condivisa(p_owner_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- log_admin_action(p_action text, p_target uuid, p_details jsonb) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- ordini_annullato_resta_annullato() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- ottieni_nicknames(p_owner_ids uuid[]) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- ottieni_o_crea_conversazione(p_altro_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- polvere_saldo() → postgres=X/postgres, authenticated=X/postgres

-- proponi_scambio(p_destinatario uuid, p_ricevo jsonb, p_do jsonb, p_euro_do numeric, p_euro_ricevo numeric, p_sostituisce uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- pulisci_storico_prezzi() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- reclama_carte_per_controllo_prezzi(p_user_id uuid, p_owner_id_richiesto uuid, p_solo_proprie boolean, p_filtro_location text[], p_solo_vecchie boolean, p_giorni_minimi integer, p_lotto_size integer, p_ordine_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- reclama_lavoro(p_user_id uuid, p_dispositivo text, p_aiuta_gruppo boolean, p_lotto_size integer, p_tipi text[]) → postgres=X/postgres, service_role=X/postgres

-- reclama_prodotti_sealed_per_controllo_prezzi(p_user_id uuid, p_owner_id_richiesto uuid, p_solo_proprie boolean, p_filtro_scaffali uuid[], p_solo_vecchie boolean, p_giorni_minimi integer, p_lotto_size integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- reclama_wishlist_per_controllo_prezzi(p_ordine_id uuid, p_lotto_size integer) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- registra_aiuto_gruppo(p_riga_id text, p_owner_riga uuid, p_tipo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- registra_apertura_binder_pubblico(p_binder_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- registra_apertura_scaffale_pubblico(p_scaffale_id uuid) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- registra_visita(p_pausa_ore numeric) → postgres=X/postgres, authenticated=X/postgres

-- request_password_reset(p_username text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- rifiuta_riga_richiesta(p_riga_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- rilascia_claim_controllo_prezzi(p_dispositivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- rilascia_claim_controllo_prezzi_sealed(p_dispositivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- rilascia_claim_controllo_prezzi_wishlist(p_dispositivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- rinomina_contenitore(p_da text, p_a text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- rinomina_location(p_da text, p_a text) → postgres=X/postgres, authenticated=X/postgres

-- ripristina_dal_cestino(p_id uuid) → postgres=X/postgres, authenticated=X/postgres

-- riscatta_missione_completata(p_missione_id text, p_finestra text, p_periodo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- riscatta_traguardo(p_traguardo_id text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- rispondi_proposta(p_richiesta_id uuid, p_accetta boolean) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- rls_auto_enable() → postgres=X/postgres

-- sblocca_riga_richiesta(p_riga_id uuid, p_motivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- sblocca_utente(p_bloccato_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- scadi_proposte() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- scadi_richieste_ospite() → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segna_controllata_gruppo(p_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segna_controllata_gruppo_sealed(p_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segna_controllata_gruppo_wishlist(p_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segna_fatto_proposta(p_richiesta_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segna_letti_conversazione(p_conversazione_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segnala_conversazione(p_conversazione_id uuid, p_motivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- segnala_dispositivo(p_dispositivo text, p_versione text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- set_carte_conteggi() → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres

-- shop_admin_ritira(p_articolo uuid) → postgres=X/postgres, authenticated=X/postgres

-- shop_admin_salva(p jsonb) → postgres=X/postgres, authenticated=X/postgres

-- shop_attiva(p_articolo uuid, p_attivo boolean) → postgres=X/postgres, authenticated=X/postgres

-- shop_compra(p_articolo uuid, p_destinatario uuid) → postgres=X/postgres, authenticated=X/postgres

-- shop_destinatari_regalo() → postgres=X/postgres, authenticated=X/postgres

-- sposta_riga_in_correzione_manuale(p_riga_id bigint, p_errore_msg text, p_opzioni jsonb) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- tagga_dispositivo_claim_gruppo(p_ids uuid[], p_dispositivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- tagga_dispositivo_claim_gruppo_sealed(p_ids uuid[], p_dispositivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- tagga_dispositivo_claim_gruppo_wishlist(p_ids uuid[], p_dispositivo text) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- trova_match_scambio_wishlist(p_owner_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- trova_match_scambio_wishlist_sealed(p_owner_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- trova_match_wishlist_scambio(p_owner_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- trova_match_wishlist_scambio_sealed(p_owner_id uuid) → postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres

-- verifica_versione_minima(p_versione_client text) → =X/postgres, postgres=X/postgres, anon=X/postgres, authenticated=X/postgres
