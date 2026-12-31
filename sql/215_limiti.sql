-- 215 (31/12/2026): limiti su quantità, prezzi, testi, richieste e foto caricate.
--
-- Il sito limitava qualcosa nei campi, il DB quasi niente. I limiti sono larghi: servono a fermare un errore di
-- battitura o un programma impazzito, non chi usa Bindex.
--  1. Quantità da 0 a 100.000, prezzi da 0 a 1.000.000, testi con una lunghezza massima (nome 300, note 5.000, location 120).
--     Un limite per tabella, chiamato <tabella>_limiti. Se nei dati di oggi c'è già una riga che non ci sta, quel limite
--     non si mette e il risultato finale dice quale tabella e quante righe: così nessuna riga resta bloccata.
--  2. Richieste: 50 in attesa di un admin, 100 di scambio aperte e 300 oggetti l'una, 50 controlli prezzi in attesa,
--     20 segnalazioni al giorno.
--  3. File caricati: 5 MB per una foto di carta e 10 MB per copertine e avatar, solo immagini; 3.000 foto e 500 fra
--     copertine e avatar a persona.
--  4. In Chat si segnano come letti solo i messaggi delle proprie conversazioni.
--
-- Il sito funziona sia prima sia dopo. Ritorno indietro: 215_limiti_ROLLBACK.sql

begin;

do $do$
begin
  if to_regprocedure('public._limite_richieste()') is not null then
    raise exception '215: è già stato lanciato: non cambia niente';
  end if;
  if md5(regexp_replace(pg_get_functiondef('public.segna_letti_conversazione(uuid)'::regprocedure), '\s+', ' ', 'g')) <> '50479241c1162fe0ed44f54e70b1dfd0' then
    raise exception '215: segna_letti_conversazione sul DB non è quella che conosco: mandami il suo testo prima di continuare';
  end if;
end
$do$;

-- ── 1. Quantità, prezzi, testi ────────────────────────────────────────────────

create temp table limiti_215 (tabella text, nome text, condizione text) on commit drop;
insert into limiti_215 values
 ('carte', 'carte_limiti', 'qty between 0 and 100000 and prezzo between 0 and 1000000 and prezzo_obiettivo between 0 and 1000000 and prezzo_precedente between 0 and 1000000 and prezzo_minimo_cm between 0 and 1000000 and length(nome) <= 300 and length(codice) <= 100 and length(location) <= 120 and length(location_secondaria) <= 120 and length(note) <= 5000 and length(url) <= 1000 and length(lingua) <= 40 and length(condizione) <= 40 and length(stato) <= 40 and length(tipo) <= 40 and length(variante) <= 120 and length(dispositivo) <= 120 and length(esito_controllo) <= 1000'),
 ('carte', 'carte_limiti_immagine', 'length(immagine) <= 2000'),
 ('prodotti_sealed', 'prodotti_sealed_limiti', 'qty between 0 and 100000 and prezzo between 0 and 1000000 and prezzo_cardmarket between 0 and 1000000 and prezzo_acquisto between 0 and 1000000 and prezzo_precedente between 0 and 1000000 and prezzo_minimo_cm between 0 and 1000000 and length(nome) <= 300 and length(codice) <= 100 and length(set_espansione) <= 300 and length(note) <= 5000 and length(url) <= 1000 and length(lingua) <= 40 and length(integrita_packaging) <= 60 and length(stato) <= 40 and length(dispositivo) <= 120'),
 ('prodotti_sealed', 'prodotti_sealed_limiti_immagine', 'length(immagine) <= 2000'),
 ('wishlist', 'wishlist_limiti', 'qty between 0 and 100000 and prezzo between 0 and 1000000 and prezzo_precedente between 0 and 1000000 and prezzo_obiettivo between 0 and 1000000 and length(nome) <= 300 and length(codice) <= 100 and length(location) <= 120 and length(note) <= 5000 and length(url) <= 1000 and length(lingua) <= 40 and length(condizione) <= 40 and length(tipo) <= 40 and length(dispositivo) <= 120'),
 ('wishlist', 'wishlist_limiti_immagine', 'length(immagine) <= 2000'),
 ('wishlist_sealed', 'wishlist_sealed_limiti', 'qty between 0 and 100000 and prezzo_obiettivo between 0 and 1000000 and length(nome) <= 300 and length(codice) <= 100 and length(set_espansione) <= 300 and length(note) <= 5000 and length(lingua) <= 40 and length(integrita_minima) <= 60'),
 ('wishlist_sealed', 'wishlist_sealed_limiti_immagine', 'length(immagine) <= 2000'),
 ('binder_carte', 'binder_carte_limiti', 'quantita_offerta between 0 and 100000'),
 ('scaffale_prodotti', 'scaffale_prodotti_limiti', 'quantita_offerta between 0 and 100000'),
 ('location', 'location_limiti', 'length(nome) <= 120'),
 ('binders', 'binders_limiti', 'length(nome) <= 120 and length(location_valore) <= 120 and length(nome_proposto) <= 120 and length(nome_admin_note) <= 2000 and length(layout) <= 40'),
 ('scaffali', 'scaffali_limiti', 'length(nome) <= 120 and length(nome_proposto) <= 120 and length(nome_admin_note) <= 2000 and length(layout) <= 40'),
 ('coda_lavoro', 'coda_lavoro_limiti', 'pg_column_size(payload) < 200000'),
 ('correzioni_manuali_carte', 'correzioni_manuali_carte_limiti', 'qty between 0 and 100000 and prezzo_obiettivo between 0 and 1000000 and length(nome) <= 300 and length(nota) <= 5000 and length(location) <= 120 and length(location_secondaria) <= 120 and length(url_diretto) <= 1000 and length(errore_msg) <= 10000 and pg_column_size(opzioni_disambiguazione) < 200000'),
 ('foto_carte', 'foto_carte_limiti', 'length(nota) <= 1000 and length(storage_path) <= 300'),
 ('user_media', 'user_media_limiti', 'length(slot) <= 40 and length(storage_path) <= 300 and length(admin_note) <= 2000 and pg_column_size(metadata) < 100000'),
 ('pending_requests', 'pending_requests_limiti', 'length(admin_note) <= 2000 and pg_column_size(payload) < 10000'),
 ('segnalazioni_bug', 'segnalazioni_bug_limiti', 'length(descrizione) <= 5000 and length(log_diagnostico) <= 300000 and length(pagina) <= 1000 and length(browser) <= 1000 and length(schermo) <= 200'),
 ('segnalazioni_chat', 'segnalazioni_chat_limiti', 'length(motivo) <= 1000'),
 ('preferenze_utente', 'preferenze_utente_limiti', 'soglia_prezzi between 0 and 1000000 and length(email_notifiche) <= 320 and length(achievement_vetrina) <= 10000 and length(match_nascosti) <= 300000 and length(dafare_risolti) <= 300000'),
 ('ordini', 'ordini_limiti', 'pg_column_size(parametri) < 1000000 and pg_column_size(risultato) < 1000000 and length(errore_msg) <= 10000'),
 ('activity_log', 'activity_log_limiti', 'length(action) <= 100 and pg_column_size(details) < 50000'),
 ('movimenti_collezione', 'movimenti_collezione_limiti', 'length(nome_snapshot) <= 300 and length(note) <= 5000');

do $do$
declare
  v record;
  v_righe bigint;
  v_messi int := 0;
  v_saltati text := '';
begin
  for v in select * from limiti_215 loop
    begin
      execute format('alter table public.%I add constraint %I check (%s)', v.tabella, v.nome, v.condizione);
      v_messi := v_messi + 1;
    exception when check_violation then
      execute format('select count(*) from public.%I where not (%s)', v.tabella, v.condizione) into v_righe;
      v_saltati := v_saltati || v.nome || ' (' || v_righe || ' righe) ';
    end;
  end loop;
  perform set_config('bindex.limiti_messi', v_messi::text, false), set_config('bindex.limiti_saltati', v_saltati, false);
end
$do$;

-- ── 2. Richieste ──────────────────────────────────────────────────────────────

create function public._limite_richieste()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    v_n integer;
begin
    if tg_table_name = 'pending_requests' then
        select count(*) into v_n from public.pending_requests where user_id = new.user_id and status = 'pending';
        if v_n >= 50 then raise exception 'Hai già 50 richieste in attesa di un admin: aspetta la risposta prima di mandarne altre'; end if;
    elsif tg_table_name = 'ordini' then
        select count(*) into v_n from public.ordini where creato_da = new.creato_da and stato = 'pending';
        if v_n >= 50 then raise exception 'Hai già 50 richieste in attesa dell''estensione: apri Chrome col PC acceso e aspetta che finisca'; end if;
    elsif tg_table_name = 'segnalazioni_bug' then
        select count(*) into v_n from public.segnalazioni_bug where owner_id = new.owner_id and creato_il > now() - interval '1 day';
        if v_n >= 20 then raise exception 'Hai già mandato 20 segnalazioni oggi: riprova domani'; end if;
    elsif tg_table_name = 'segnalazioni_chat' then
        select count(*) into v_n from public.segnalazioni_chat where segnalato_da = new.segnalato_da and creato_il > now() - interval '1 day';
        if v_n >= 20 then raise exception 'Hai già mandato 20 segnalazioni oggi: riprova domani'; end if;
    elsif tg_table_name = 'richieste_scambio' then
        select count(*) into v_n from public.richieste_scambio where richiedente_id = new.richiedente_id and stato = 'aperta';
        if v_n >= 100 then raise exception 'Hai già 100 richieste di scambio aperte: chiudine qualcuna prima di mandarne altre'; end if;
    elsif tg_table_name = 'richieste_scambio_righe' then
        select count(*) into v_n from public.richieste_scambio_righe where richiesta_id = new.richiesta_id;
        if v_n >= 300 then raise exception 'Al massimo 300 oggetti in una richiesta'; end if;
    end if;
    return new;
end;
$function$;

create trigger trg_limite_richieste before insert on public.pending_requests for each row execute function public._limite_richieste();
create trigger trg_limite_richieste before insert on public.ordini for each row execute function public._limite_richieste();
create trigger trg_limite_richieste before insert on public.segnalazioni_bug for each row execute function public._limite_richieste();
create trigger trg_limite_richieste before insert on public.segnalazioni_chat for each row execute function public._limite_richieste();
create trigger trg_limite_richieste before insert on public.richieste_scambio for each row when (new.richiedente_id is not null) execute function public._limite_richieste();
create trigger trg_limite_richieste before insert on public.richieste_scambio_righe for each row execute function public._limite_richieste();

-- ── 3. File caricati ──────────────────────────────────────────────────────────

update storage.buckets b
   set file_size_limit = least(coalesce(b.file_size_limit, l.byte), l.byte), allowed_mime_types = coalesce(b.allowed_mime_types, l.tipi)
  from (values ('foto-carte', 5 * 1024 * 1024::bigint, array['image/jpeg', 'image/png', 'image/webp']),
               ('user-media', 10 * 1024 * 1024, array['image/png', 'image/jpeg', 'image/webp']),
               ('immagini-carte', 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']),
               ('sealed-foto', 1024 * 1024, array['image/webp'])) as l(id, byte, tipi)
 where b.id = l.id;

-- Quanti file ha già chi sta caricando.
create function public._file_ancora(p_bucket text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case p_bucket
    when 'immagini-carte' then (select count(*) < 30000 from storage.objects where bucket_id = p_bucket and owner_id = auth.uid()::text)
    else (select count(*) < case p_bucket when 'foto-carte' then 3000 else 500 end
            from storage.objects where bucket_id = p_bucket and split_part(name, '/', 1) = auth.uid()::text)
  end;
$function$;
revoke all on function public._file_ancora(text) from public;
grant execute on function public._file_ancora(text) to anon, authenticated;

alter policy "utenti caricano le proprie foto dettaglio" on storage.objects
  with check (((bucket_id = 'foto-carte'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)) and public._file_ancora(bucket_id));
alter policy "utente carica i propri file" on storage.objects
  with check (((bucket_id = 'user-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)) and public._file_ancora(bucket_id));
alter policy "utenti autenticati caricano immagini carte" on storage.objects
  with check (((bucket_id = 'immagini-carte'::text) AND (name ~ '^[0-9a-f]{24}\.(jpg|png|webp)$'::text)) and public._file_ancora(bucket_id));

-- ── 4. Messaggi letti ─────────────────────────────────────────────────────────

create or replace function public.segna_letti_conversazione(p_conversazione_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
    update messaggi set letto_il = now()
    where conversazione_id = p_conversazione_id
      and mittente_id <> auth.uid()
      and letto_il is null
      and exists (select 1 from conversazioni c where c.id = p_conversazione_id and auth.uid() in (c.owner_a, c.owner_b));
end;
$function$;

commit;

-- Controllo (non cambia niente). Atteso: 24 · (vuoto) · 6 · 4 · 3
select current_setting('bindex.limiti_messi', true) as limiti_messi,
       current_setting('bindex.limiti_saltati', true) as limiti_saltati,
       (select count(*) from pg_trigger where tgname = 'trg_limite_richieste') as limiti_richieste,
       (select count(*) from storage.buckets where id in ('foto-carte', 'user-media', 'immagini-carte', 'sealed-foto')
           and file_size_limit is not null and allowed_mime_types is not null) as cartelle_con_limiti,
       (select count(*) from pg_policies where schemaname = 'storage' and with_check like '%_file_ancora%') as regole_caricamento;
