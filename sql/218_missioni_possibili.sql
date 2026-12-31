-- 218 (31/12/2026): missioni che nessuno poteva completare, o che contavano la cosa sbagliata.
--
-- Prima di questo script, in circa un giorno su cinque usciva almeno una missione impossibile. Cosa cambia:
--  1. "Giornata piena" e "Super giornata" non escono più: chiedevano 5 e 7 missioni in un giorno, ma ne escono 4.
--  2. "Qualcuno ti ha trovato", "Doppio interesse", "Molto cercato" e i 10 traguardi sulle visite contano i tuoi binder
--     pubblici aperti dagli altri. Prima contavano i tocchi sul proprio widget Binders.
--  3. "Binder pubblico" e i 13 traguardi sui binder visitati contano di nuovo: la visita la segna il database quando si
--     apre il binder pubblico di qualcun altro dopo essere entrati nel sito.
--  4. "Condividi" conta i binder pubblicati oggi, anche se creati prima. "Nuovo posto" conta anche le carte che c'erano già
--     e che oggi hanno avuto una location. "?" (da decidere) non è più una location, nemmeno per "Due luoghi".
--  5. "Una giornata Bindex" chiede 6 categorie su 8: in più di metà delle settimane non uscivano tutte e 8.
--  6. "Collezionista sociale": basta una carta aggiunta o guardata, e Binders o Match aperti. Prima servivano due missioni
--     finite di due categorie precise, che di solito quel giorno non uscivano.
--  7. "Panoramica completa" guarda i widget che hai sulla home, non tutti quelli che esistono. "Metti ordine" vuole la
--     lista "Carte con problemi" vuota: prima andava svuotata quel giorno, e se era già vuota non si poteva.
--  8. Due missioni che chiedono la stessa cosa con un nome diverso non escono più lo stesso giorno, e "Giornata perfetta" e
--     "Inarrestabile" non si aspettano più a vicenda.
-- I premi già presi restano. Il giorno in cui lo lanci le missioni di oggi cambiano.
--
-- Da lanciare DOPO aver pubblicato il sito nuovo (e dopo lo script 211). Il sito nuovo funziona anche prima di questo script:
-- le missioni di oggi sono quelle che dice il database.
-- Ritorno indietro: 218_missioni_possibili_ROLLBACK.sql

begin;

do $do$
declare
  v record;
begin
  if to_regprocedure('public._missioni_valuta(uuid,integer,text)') is null then
    raise exception '218: prima va lanciato lo script 211';
  end if;
  if to_regprocedure('public._missioni_binder_pubblicato()') is not null then
    raise exception '218: è già stato lanciato: non cambia niente';
  end if;
  for v in select * from (values
      ('public._missioni_pool(uuid,text,text,integer)', '7a8650c70c425ec5d1acd169906b91b8'),
      ('public._missioni_dati(uuid,integer)', '23dade132340ccf68d03c64483025627'),
      ('public._missioni_valuta(uuid,integer,text)', 'c03211f399de857390c684e56c30fe4b'),
      ('public.registra_apertura_binder_pubblico(uuid)', '65dcd79f18e77a6e15a4552c2b32b801')) as x(firma, atteso)
  loop
    if md5(regexp_replace(pg_get_functiondef(to_regprocedure(v.firma)), '\s+', ' ', 'g')) is distinct from v.atteso then
      raise exception '218: % sul DB non è quella che conosco: mandami il suo testo prima di continuare', v.firma;
    end if;
  end loop;
end
$do$;

-- ── 1. Il catalogo ──────────────────────────────────────────────────────────────────────────────────────────────────
-- CATALOGO MISSIONI: inizio (lo scrive tools/catalogo-missioni.js, non modificarlo a mano)
-- Le voci tolte dal sito restano (servono allo storico) senza posizione: non escono più e non danno premi.
update public.catalogo_ricompense set posizione = null where posizione is not null;
insert into public.catalogo_ricompense (voce_id, categoria, tipo_ricompensa, quantita, riferimento, posizione, finestra, gruppo, metrica, operatore, valore) values
  ('m01_primo_accesso', 'missione', 'polvere', 1, null, 0, 'giornaliera', 'costanza', 'accesso_oggi', '==', 1),
  ('m101_in_serie', 'missione', 'polvere', 3, null, 1, 'giornaliera', 'costanza', 'giorni_consecutivi', '>=', 3),
  ('m02_una_carta_in_piu', 'missione', 'polvere', 2, null, 2, 'giornaliera', 'inserimento', 'carte_aggiunte_periodo', '>=', 1),
  ('m03_fai_scorta', 'missione', 'polvere', 5, null, 3, 'giornaliera', 'inserimento', 'carte_aggiunte_periodo', '>=', 3),
  ('m04_giornata_produttiva', 'missione', 'polvere', 8, null, 4, 'giornaliera', 'inserimento', 'carte_aggiunte_periodo', '>=', 5),
  ('m05_grande_raccolto', 'missione', 'polvere', 15, null, 5, 'giornaliera', 'inserimento', 'carte_aggiunte_periodo', '>=', 10),
  ('m06_occhiata_alla_collezione', 'missione', 'polvere', 2, null, 6, 'giornaliera', 'esplorazione', 'apertura_visualizzazione_periodo', '>=', 1),
  ('m07_controllo_wishlist', 'missione', 'polvere', 2, null, 7, 'giornaliera', 'esplorazione', 'apertura_wishlist_obiettivi_periodo', '>=', 1),
  ('m08_occhiata_ai_prezzi', 'missione', 'polvere', 2, null, 8, 'giornaliera', 'esplorazione', 'apertura_prezzi_periodo', '>=', 1),
  ('m09_controllo_mercato', 'missione', 'polvere', 3, null, 9, 'giornaliera', 'prezzi', 'prezzi_aggiornati_periodo', '>=', 1),
  ('m10_analista', 'missione', 'polvere', 6, null, 10, 'giornaliera', 'prezzi', 'prezzi_aggiornati_periodo', '>=', 3),
  ('m11_metti_ordine', 'missione', 'polvere', 3, null, 11, 'giornaliera', 'inserimento', 'errori_coda_vuota', '==', 1),
  ('m13_sfoglia_larchivio', 'missione', 'polvere', 8, null, 12, 'giornaliera', 'esplorazione', 'apertura_dettaglio_carta_periodo', '>=', 10),
  ('m14_cerca_un_doppione', 'missione', 'polvere', 2, null, 13, 'giornaliera', 'esplorazione', 'apertura_doppioni_periodo', '>=', 1),
  ('m16_cacciatore_di_carte', 'missione', 'polvere', 2, null, 14, 'giornaliera', 'inserimento', 'carte_aggiunte_periodo', '>=', 1),
  ('m17_completa_una_ricerca', 'missione', 'polvere', 2, null, 15, 'giornaliera', 'esplorazione', 'ricerche_eseguite_periodo', '>=', 1),
  ('m84_cerca_e_trova', 'missione', 'polvere', 4, null, 16, 'giornaliera', 'esplorazione', 'ricerche_eseguite_periodo', '>=', 3),
  ('m85_ricerca_completa', 'missione', 'polvere', 7, null, 17, 'giornaliera', 'esplorazione', 'ricerche_eseguite_periodo', '>=', 5),
  ('m18_qualcuno_ti_ha_trovato', 'missione', 'polvere', 3, null, 18, 'giornaliera', 'social', 'binder_aperture_periodo', '>=', 1),
  ('m19_doppio_interesse', 'missione', 'polvere', 5, null, 19, 'giornaliera', 'social', 'binder_aperture_periodo', '>=', 2),
  ('m20_molto_cercato', 'missione', 'polvere', 7, null, 20, 'giornaliera', 'social', 'binder_aperture_periodo', '>=', 3),
  ('m23_match_point', 'missione', 'polvere', 2, null, 21, 'giornaliera', 'social', 'apertura_match_periodo', '>=', 1),
  ('m24_primo_match', 'missione', 'polvere', 4, null, 22, 'giornaliera', 'social', 'match_attivi_totale', '>=', 1),
  ('m25_caccia_di_scambi', 'missione', 'polvere', 7, null, 23, 'giornaliera', 'social', 'match_attivi_totale', '>=', 3),
  ('m27_condividi', 'missione', 'polvere', 3, null, 24, 'giornaliera', 'social', 'binder_pubblicati_periodo', '>=', 1),
  ('m29_qr_hunter', 'missione', 'polvere', 3, null, 25, 'giornaliera', 'social', 'qr_generato_periodo', '>=', 1),
  ('m30_esplora_una_location', 'missione', 'polvere', 2, null, 26, 'giornaliera', 'esplorazione', 'apertura_location_periodo', '>=', 1),
  ('m31_nuovo_posto', 'missione', 'polvere', 2, null, 27, 'giornaliera', 'inserimento', 'location_aggiunta_periodo', '>=', 1),
  ('m32_due_luoghi', 'missione', 'polvere', 4, null, 28, 'giornaliera', 'inserimento', 'location_distinte', '>=', 2),
  ('m36_controllo_qualita', 'missione', 'polvere', 8, null, 29, 'giornaliera', 'inserimento', 'errori_coda_vuota', '==', 1),
  ('m37_il_prezzo_giusto', 'missione', 'polvere', 3, null, 30, 'giornaliera', 'prezzi', 'prezzi_aggiornati_periodo', '>=', 1),
  ('m38_occhio_al_valore', 'missione', 'polvere', 2, null, 31, 'giornaliera', 'esplorazione', 'apertura_valore_collezione_periodo', '>=', 1),
  ('m40_portfolio', 'missione', 'polvere', 3, null, 32, 'giornaliera', 'esplorazione', 'apertura_valore_collezione_periodo', '>=', 1),
  ('m39_tesori_nascosti', 'missione', 'polvere', 4, null, 33, 'giornaliera', 'esplorazione', 'apertura_carta_top_valore_periodo', '>=', 1),
  ('m41_prima_apertura', 'missione', 'polvere', 2, null, 34, 'giornaliera', 'esplorazione', 'apertura_dettaglio_carta_periodo', '>=', 1),
  ('m42_carta_preferita', 'missione', 'polvere', 2, null, 35, 'giornaliera', 'esplorazione', 'apertura_ultima_carta_periodo', '>=', 1),
  ('m51_inarrestabile', 'missione', 'polvere', 6, null, 36, 'giornaliera', 'meta', 'missioni_completate_periodo', '>=', 3),
  ('m53_giornata_perfetta', 'missione', 'polvere', 15, null, 37, 'giornaliera', 'meta', 'percentuale_missioni_giorno', '>=', 100),
  ('m57_raccoglitore', 'missione', 'polvere', 4, null, 38, 'giornaliera', 'inserimento', 'carte_stessa_espansione_max', '>=', 2),
  ('m63_un_desiderio_in_meno', 'missione', 'polvere', 5, null, 39, 'giornaliera', 'prezzi', 'wishlist_obiettivi_raggiunti', '>=', 1),
  ('m64_obiettivo_raggiunto', 'missione', 'polvere', 6, null, 40, 'giornaliera', 'prezzi', 'wishlist_obiettivi_raggiunti', '>=', 1),
  ('m66_aggiornamento_completo', 'missione', 'polvere', 10, null, 41, 'settimanale', 'prezzi', 'prezzi_aggiornati_settimana', '>=', 5),
  ('m68_mercato_pulito', 'missione', 'polvere', 10, null, 42, 'giornaliera', 'prezzi', 'prezzi_scaduti_totale', '==', 0),
  ('m69_binder_aperto', 'missione', 'polvere', 2, null, 43, 'giornaliera', 'esplorazione', 'apertura_binder_periodo', '>=', 1),
  ('m70_binder_pubblico', 'missione', 'polvere', 2, null, 44, 'giornaliera', 'social', 'binder_pubblico_visitato_periodo', '>=', 1),
  ('m78_esplora_il_gruppo', 'missione', 'polvere', 3, null, 45, 'giornaliera', 'social', 'esplorazione_sociale_oggi', '==', 1),
  ('m79_pokedex_aggiornato', 'missione', 'polvere', 2, null, 46, 'giornaliera', 'estensione', 'apertura_estensione_periodo', '>=', 1),
  ('m80_numeri_alla_mano', 'missione', 'polvere', 1, null, 47, 'giornaliera', 'esplorazione', 'apertura_visualizzazione_periodo', '>=', 1),
  ('m81_conta_tutto', 'missione', 'polvere', 5, null, 48, 'giornaliera', 'esplorazione', 'statistiche_distinte_periodo', '>=', 3),
  ('m82_occhio_ai_dettagli', 'missione', 'polvere', 4, null, 49, 'giornaliera', 'esplorazione', 'carte_distinte_dettaglio_periodo', '>=', 3),
  ('m83_tre_tesori', 'missione', 'polvere', 6, null, 50, 'giornaliera', 'esplorazione', 'apertura_carta_top_valore_periodo', '>=', 3),
  ('m86_archivio_digitale', 'missione', 'polvere', 2, null, 51, 'giornaliera', 'esplorazione', 'apertura_dettaglio_carta_periodo', '>=', 1),
  ('m87_ritorno_al_passato', 'missione', 'polvere', 3, null, 52, 'giornaliera', 'esplorazione', 'carta_vecchia_aperta_periodo', '>=', 1),
  ('m88_estensione_pronta', 'missione', 'polvere', 2, null, 53, 'giornaliera', 'estensione', 'apertura_estensione_periodo', '>=', 1),
  ('m89_apri_il_pokedex', 'missione', 'polvere', 3, null, 54, 'giornaliera', 'estensione', 'apertura_estensione_periodo', '>=', 1),
  ('m90_collega_il_mondo', 'missione', 'polvere', 5, null, 55, 'giornaliera', 'estensione', 'estensione_funzione_usata_periodo', '>=', 1),
  ('m91_widget_explorer', 'missione', 'polvere', 3, null, 56, 'giornaliera', 'home', 'widget_distinti_periodo', '>=', 3),
  ('m92_telefono_completo', 'missione', 'polvere', 6, null, 57, 'giornaliera', 'home', 'widget_distinti_periodo', '>=', 5),
  ('m93_panoramica_completa', 'missione', 'polvere', 8, null, 58, 'giornaliera', 'home', 'tutti_widget_informativi_periodo', '==', 1),
  ('m94_personalizza', 'missione', 'polvere', 3, null, 59, 'giornaliera', 'home', 'layout_modificato_periodo', '>=', 1),
  ('m100_leggenda_del_giorno', 'missione', 'polvere', 20, null, 60, 'giornaliera', 'meta', 'percentuale_missioni_giorno', '>=', 100),
  ('m96_una_giornata_cardsync', 'missione', 'polvere', 12, null, 61, 'settimanale', 'meta', 'categorie_distinte_settimana', '>=', 6),
  ('m97_collezionista_sociale', 'missione', 'polvere', 8, null, 62, 'giornaliera', 'meta', 'collezione_e_social_oggi', '==', 1),
  ('m98_tuttofare', 'missione', 'polvere', 12, null, 63, 'settimanale', 'meta', 'categorie_distinte_settimana', '>=', 5),
  ('t_carte_1', 'traguardo', 'stampino', null, 'primo_passo', 0, null, 'inserimento', 'carte_totali', '>=', 1),
  ('t_carte_2', 'traguardo', 'polvere', 5, null, 1, null, 'inserimento', 'carte_totali', '>=', 5),
  ('t_carte_3', 'traguardo', 'polvere', 10, null, 2, null, 'inserimento', 'carte_totali', '>=', 10),
  ('t_carte_4', 'traguardo', 'stampino', null, 'apprendista', 3, null, 'inserimento', 'carte_totali', '>=', 25),
  ('t_carte_5', 'traguardo', 'polvere', 25, null, 4, null, 'inserimento', 'carte_totali', '>=', 50),
  ('t_carte_6', 'traguardo', 'bustina', 1, null, 5, null, 'inserimento', 'carte_totali', '>=', 100),
  ('t_carte_7', 'traguardo', 'polvere', 50, null, 6, null, 'inserimento', 'carte_totali', '>=', 250),
  ('t_carte_8', 'traguardo', 'stampino', null, 'archivista', 7, null, 'inserimento', 'carte_totali', '>=', 500),
  ('t_carte_9', 'traguardo', 'bustina', 2, null, 8, null, 'inserimento', 'carte_totali', '>=', 1000),
  ('t_carte_10', 'traguardo', 'stampino', null, 'maestro', 9, null, 'inserimento', 'carte_totali', '>=', 2500),
  ('t_carte_11', 'traguardo', 'polvere', 100, null, 10, null, 'inserimento', 'carte_totali', '>=', 5000),
  ('t_carte_12', 'traguardo', 'stampino', null, 'raro', 11, null, 'inserimento', 'carte_totali', '>=', 10000),
  ('t_carte_13', 'traguardo', 'polvere', 250, null, 12, null, 'inserimento', 'carte_totali', '>=', 25000),
  ('t_carte_14', 'traguardo', 'bustina', null, 'speciale', 13, null, 'inserimento', 'carte_totali', '>=', 50000),
  ('t_carte_15', 'traguardo', 'stampino', null, 'leggendario', 14, null, 'inserimento', 'carte_totali', '>=', 100000),
  ('t_valore_1', 'traguardo', 'polvere', 5, null, 15, null, 'inserimento', 'valore_collezione', '>=', 10),
  ('t_valore_2', 'traguardo', 'polvere', 10, null, 16, null, 'inserimento', 'valore_collezione', '>=', 50),
  ('t_valore_3', 'traguardo', 'polvere', 15, null, 17, null, 'inserimento', 'valore_collezione', '>=', 100),
  ('t_valore_4', 'traguardo', 'stampino', null, 'tesoro', 18, null, 'inserimento', 'valore_collezione', '>=', 250),
  ('t_valore_5', 'traguardo', 'bustina', 1, null, 19, null, 'inserimento', 'valore_collezione', '>=', 500),
  ('t_valore_6', 'traguardo', 'polvere', 50, null, 20, null, 'inserimento', 'valore_collezione', '>=', 1000),
  ('t_valore_7', 'traguardo', 'stampino', null, 'raro', 21, null, 'inserimento', 'valore_collezione', '>=', 2500),
  ('t_valore_8', 'traguardo', 'polvere', 100, null, 22, null, 'inserimento', 'valore_collezione', '>=', 5000),
  ('t_valore_9', 'traguardo', 'bustina', 2, null, 23, null, 'inserimento', 'valore_collezione', '>=', 10000),
  ('t_valore_10', 'traguardo', 'stampino', null, 'leggendario', 24, null, 'inserimento', 'valore_collezione', '>=', 25000),
  ('t_location_1', 'traguardo', 'polvere', 5, null, 25, null, 'inserimento', 'location_distinte', '>=', 1),
  ('t_location_2', 'traguardo', 'stampino', null, 'viaggiatore', 26, null, 'inserimento', 'location_distinte', '>=', 3),
  ('t_location_3', 'traguardo', 'polvere', 15, null, 27, null, 'inserimento', 'location_distinte', '>=', 5),
  ('t_location_4', 'traguardo', 'bustina', 1, null, 28, null, 'inserimento', 'location_distinte', '>=', 10),
  ('t_location_5', 'traguardo', 'stampino', null, 'cartografo', 29, null, 'inserimento', 'location_distinte', '>=', 20),
  ('t_location_6', 'traguardo', 'polvere', 30, null, 30, null, 'inserimento', 'location_distinte', '>=', 30),
  ('t_location_7', 'traguardo', 'bustina', null, 'speciale', 31, null, 'inserimento', 'location_distinte', '>=', 50),
  ('t_location_8', 'traguardo', 'stampino', null, 'raro', 32, null, 'inserimento', 'location_distinte', '>=', 100),
  ('t_location_9', 'traguardo', 'polvere', 100, null, 33, null, 'inserimento', 'location_distinte', '>=', 250),
  ('t_location_10', 'traguardo', 'stampino', null, 'leggendario', 34, null, 'inserimento', 'location_distinte', '>=', 500),
  ('t_wishlist_1', 'traguardo', 'polvere', 3, null, 35, null, 'prezzi', 'wishlist_totale', '>=', 1),
  ('t_wishlist_2', 'traguardo', 'polvere', 5, null, 36, null, 'prezzi', 'wishlist_totale', '>=', 5),
  ('t_wishlist_3', 'traguardo', 'polvere', 10, null, 37, null, 'prezzi', 'wishlist_totale', '>=', 10),
  ('t_wishlist_4', 'traguardo', 'stampino', null, 'cacciatore', 38, null, 'prezzi', 'wishlist_totale', '>=', 25),
  ('t_wishlist_5', 'traguardo', 'bustina', 1, null, 39, null, 'prezzi', 'wishlist_totale', '>=', 50),
  ('t_wishlist_6', 'traguardo', 'polvere', 50, null, 40, null, 'prezzi', 'wishlist_totale', '>=', 100),
  ('t_wishlist_7', 'traguardo', 'stampino', null, 'raro', 41, null, 'prezzi', 'wishlist_totale', '>=', 250),
  ('t_wishlist_8', 'traguardo', 'polvere', 100, null, 42, null, 'prezzi', 'wishlist_totale', '>=', 500),
  ('t_wishlist_9', 'traguardo', 'bustina', 2, null, 43, null, 'prezzi', 'wishlist_totale', '>=', 1000),
  ('t_wishlist_10', 'traguardo', 'stampino', null, 'leggendario', 44, null, 'prezzi', 'wishlist_totale', '>=', 2500),
  ('t_doppioni_1', 'traguardo', 'polvere', 3, null, 45, null, 'inserimento', 'doppioni_totali', '>=', 1),
  ('t_doppioni_2', 'traguardo', 'polvere', 5, null, 46, null, 'inserimento', 'doppioni_totali', '>=', 5),
  ('t_doppioni_3', 'traguardo', 'polvere', 10, null, 47, null, 'inserimento', 'doppioni_totali', '>=', 10),
  ('t_doppioni_4', 'traguardo', 'stampino', null, 'doppione', 48, null, 'inserimento', 'doppioni_totali', '>=', 25),
  ('t_doppioni_5', 'traguardo', 'bustina', 1, null, 49, null, 'inserimento', 'doppioni_totali', '>=', 50),
  ('t_doppioni_6', 'traguardo', 'polvere', 50, null, 50, null, 'inserimento', 'doppioni_totali', '>=', 100),
  ('t_doppioni_7', 'traguardo', 'stampino', null, 'raro', 51, null, 'inserimento', 'doppioni_totali', '>=', 250),
  ('t_doppioni_8', 'traguardo', 'polvere', 100, null, 52, null, 'inserimento', 'doppioni_totali', '>=', 500),
  ('t_doppioni_9', 'traguardo', 'bustina', 2, null, 53, null, 'inserimento', 'doppioni_totali', '>=', 1000),
  ('t_doppioni_10', 'traguardo', 'stampino', null, 'leggendario', 54, null, 'inserimento', 'doppioni_totali', '>=', 2500),
  ('t_missioni_1', 'traguardo', 'stampino', null, 'recluta', 55, null, 'meta', 'missioni_completate_totale', '>=', 1),
  ('t_missioni_2', 'traguardo', 'polvere', 10, null, 56, null, 'meta', 'missioni_completate_totale', '>=', 5),
  ('t_missioni_3', 'traguardo', 'polvere', 15, null, 57, null, 'meta', 'missioni_completate_totale', '>=', 10),
  ('t_missioni_4', 'traguardo', 'stampino', null, null, 58, null, 'meta', 'missioni_completate_totale', '>=', 25),
  ('t_missioni_5', 'traguardo', 'bustina', 1, null, 59, null, 'meta', 'missioni_completate_totale', '>=', 50),
  ('t_missioni_6', 'traguardo', 'polvere', 50, null, 60, null, 'meta', 'missioni_completate_totale', '>=', 100),
  ('t_missioni_7', 'traguardo', 'stampino', null, 'raro', 61, null, 'meta', 'missioni_completate_totale', '>=', 250),
  ('t_missioni_8', 'traguardo', 'bustina', 2, null, 62, null, 'meta', 'missioni_completate_totale', '>=', 500),
  ('t_missioni_9', 'traguardo', 'stampino', null, 'leggendario', 63, null, 'meta', 'missioni_completate_totale', '>=', 1000),
  ('t_missioni_10', 'traguardo', 'polvere', 250, null, 64, null, 'meta', 'missioni_completate_totale', '>=', 2500),
  ('t_accessi_1', 'traguardo', 'polvere', 3, null, 65, null, 'costanza', 'accessi_totali', '>=', 1),
  ('t_accessi_2', 'traguardo', 'polvere', 5, null, 66, null, 'costanza', 'accessi_totali', '>=', 3),
  ('t_accessi_3', 'traguardo', 'polvere', 10, null, 67, null, 'costanza', 'accessi_totali', '>=', 7),
  ('t_accessi_4', 'traguardo', 'stampino', null, null, 68, null, 'costanza', 'accessi_totali', '>=', 30),
  ('t_accessi_5', 'traguardo', 'bustina', 1, null, 69, null, 'costanza', 'accessi_totali', '>=', 100),
  ('t_accessi_6', 'traguardo', 'polvere', 50, null, 70, null, 'costanza', 'accessi_totali', '>=', 250),
  ('t_accessi_7', 'traguardo', 'stampino', null, 'raro', 71, null, 'costanza', 'accessi_totali', '>=', 500),
  ('t_accessi_8', 'traguardo', 'bustina', 2, null, 72, null, 'costanza', 'accessi_totali', '>=', 1000),
  ('t_accessi_9', 'traguardo', 'stampino', null, 'leggendario', 73, null, 'costanza', 'accessi_totali', '>=', 2500),
  ('t_accessi_10', 'traguardo', 'polvere', 250, null, 74, null, 'costanza', 'accessi_totali', '>=', 5000),
  ('t_streak_1', 'traguardo', 'polvere', 4, null, 75, null, 'costanza', 'giorni_consecutivi', '>=', 2),
  ('t_streak_2', 'traguardo', 'polvere', 7, null, 76, null, 'costanza', 'giorni_consecutivi', '>=', 3),
  ('t_streak_3', 'traguardo', 'polvere', 15, null, 77, null, 'costanza', 'giorni_consecutivi', '>=', 7),
  ('t_streak_4', 'traguardo', 'polvere', 25, null, 78, null, 'costanza', 'giorni_consecutivi', '>=', 14),
  ('t_streak_5', 'traguardo', 'stampino', null, 'costante', 79, null, 'costanza', 'giorni_consecutivi', '>=', 30),
  ('t_streak_6', 'traguardo', 'bustina', 1, null, 80, null, 'costanza', 'giorni_consecutivi', '>=', 60),
  ('t_streak_7', 'traguardo', 'polvere', 75, null, 81, null, 'costanza', 'giorni_consecutivi', '>=', 100),
  ('t_streak_8', 'traguardo', 'stampino', null, 'raro', 82, null, 'costanza', 'giorni_consecutivi', '>=', 250),
  ('t_streak_9', 'traguardo', 'stampino', null, 'leggendario', 83, null, 'costanza', 'giorni_consecutivi', '>=', 365),
  ('t_binder_aperture_1', 'traguardo', 'polvere', 3, null, 84, null, 'social', 'binder_aperture_totale', '>=', 1),
  ('t_binder_aperture_2', 'traguardo', 'polvere', 5, null, 85, null, 'social', 'binder_aperture_totale', '>=', 5),
  ('t_binder_aperture_3', 'traguardo', 'polvere', 10, null, 86, null, 'social', 'binder_aperture_totale', '>=', 10),
  ('t_binder_aperture_4', 'traguardo', 'stampino', null, null, 87, null, 'social', 'binder_aperture_totale', '>=', 25),
  ('t_binder_aperture_5', 'traguardo', 'bustina', 1, null, 88, null, 'social', 'binder_aperture_totale', '>=', 50),
  ('t_binder_aperture_6', 'traguardo', 'polvere', 50, null, 89, null, 'social', 'binder_aperture_totale', '>=', 100),
  ('t_binder_aperture_7', 'traguardo', 'stampino', null, 'raro', 90, null, 'social', 'binder_aperture_totale', '>=', 250),
  ('t_binder_aperture_8', 'traguardo', 'polvere', 100, null, 91, null, 'social', 'binder_aperture_totale', '>=', 500),
  ('t_binder_aperture_9', 'traguardo', 'bustina', 2, null, 92, null, 'social', 'binder_aperture_totale', '>=', 1000),
  ('t_binder_aperture_10', 'traguardo', 'stampino', null, 'leggendario', 93, null, 'social', 'binder_aperture_totale', '>=', 2500),
  ('t_match_1', 'traguardo', 'polvere', 5, null, 94, null, 'social', 'match_trovati_totale', '>=', 1),
  ('t_match_2', 'traguardo', 'polvere', 5, null, 95, null, 'social', 'match_trovati_totale', '>=', 2),
  ('t_match_3', 'traguardo', 'polvere', 6, null, 96, null, 'social', 'match_trovati_totale', '>=', 3),
  ('t_match_4', 'traguardo', 'polvere', 8, null, 97, null, 'social', 'match_trovati_totale', '>=', 4),
  ('t_match_5', 'traguardo', 'polvere', 10, null, 98, null, 'social', 'match_trovati_totale', '>=', 5),
  ('t_match_6', 'traguardo', 'stampino', null, 'social', 99, null, 'social', 'match_trovati_totale', '>=', 10),
  ('t_match_7', 'traguardo', 'polvere', 25, null, 100, null, 'social', 'match_trovati_totale', '>=', 25),
  ('t_match_8', 'traguardo', 'bustina', 1, null, 101, null, 'social', 'match_trovati_totale', '>=', 50),
  ('t_match_9', 'traguardo', 'stampino', null, 'raro', 102, null, 'social', 'match_trovati_totale', '>=', 100),
  ('t_match_10', 'traguardo', 'polvere', 75, null, 103, null, 'social', 'match_trovati_totale', '>=', 250),
  ('t_match_11', 'traguardo', 'bustina', 2, null, 104, null, 'social', 'match_trovati_totale', '>=', 500),
  ('t_match_12', 'traguardo', 'stampino', null, 'leggendario', 105, null, 'social', 'match_trovati_totale', '>=', 1000),
  ('t_match_13', 'traguardo', 'polvere', 250, null, 106, null, 'social', 'match_trovati_totale', '>=', 2500),
  ('t_binder_visitati_1', 'traguardo', 'polvere', 3, null, 107, null, 'social', 'binder_visitati_distinti_totale', '>=', 1),
  ('t_binder_visitati_2', 'traguardo', 'polvere', 4, null, 108, null, 'social', 'binder_visitati_distinti_totale', '>=', 2),
  ('t_binder_visitati_3', 'traguardo', 'polvere', 5, null, 109, null, 'social', 'binder_visitati_distinti_totale', '>=', 3),
  ('t_binder_visitati_4', 'traguardo', 'polvere', 6, null, 110, null, 'social', 'binder_visitati_distinti_totale', '>=', 4),
  ('t_binder_visitati_5', 'traguardo', 'polvere', 5, null, 111, null, 'social', 'binder_visitati_distinti_totale', '>=', 5),
  ('t_binder_visitati_6', 'traguardo', 'polvere', 10, null, 112, null, 'social', 'binder_visitati_distinti_totale', '>=', 10),
  ('t_binder_visitati_7', 'traguardo', 'stampino', null, 'esploratore', 113, null, 'social', 'binder_visitati_distinti_totale', '>=', 25),
  ('t_binder_visitati_8', 'traguardo', 'bustina', 1, null, 114, null, 'social', 'binder_visitati_distinti_totale', '>=', 50),
  ('t_binder_visitati_9', 'traguardo', 'polvere', 50, null, 115, null, 'social', 'binder_visitati_distinti_totale', '>=', 100),
  ('t_binder_visitati_10', 'traguardo', 'stampino', null, 'raro', 116, null, 'social', 'binder_visitati_distinti_totale', '>=', 250),
  ('t_binder_visitati_11', 'traguardo', 'polvere', 100, null, 117, null, 'social', 'binder_visitati_distinti_totale', '>=', 500),
  ('t_binder_visitati_12', 'traguardo', 'bustina', 2, null, 118, null, 'social', 'binder_visitati_distinti_totale', '>=', 1000),
  ('t_binder_visitati_13', 'traguardo', 'stampino', null, 'leggendario', 119, null, 'social', 'binder_visitati_distinti_totale', '>=', 2500),
  ('t_il_tuo_telefono', 'traguardo', 'polvere', 5, null, 120, null, 'home', 'layout_personalizzato_mai', '==', 1),
  ('t_giorno_impeccabile', 'traguardo', 'bustina', 1, null, 121, null, 'meta', 'giorno_perfetto_mai', '==', 1),
  ('t_collezionista_completo', 'traguardo', 'bustina', 2, null, 122, null, 'meta', 'categorie_traguardi_distinte_totale', '>=', 5),
  ('t_maestro_cardsync', 'traguardo', 'stampino', null, 'maestro_cardsync', 123, null, 'meta', 'percentuale_traguardi_sbloccati', '>=', 50),
  ('t_leggenda_cardsync', 'traguardo', 'stampino', null, 'leggendario_esclusivo', 124, null, 'meta', 'percentuale_traguardi_sbloccati', '>=', 100)
on conflict (voce_id) do update set
  categoria = excluded.categoria, tipo_ricompensa = excluded.tipo_ricompensa, quantita = excluded.quantita, riferimento = excluded.riferimento, posizione = excluded.posizione, finestra = excluded.finestra, gruppo = excluded.gruppo, metrica = excluded.metrica, operatore = excluded.operatore, valore = excluded.valore;
-- CATALOGO MISSIONI: fine

-- ── 2. Quali missioni escono ────────────────────────────────────────────────────────────────────────────────────────
-- Identica a _estraiDaPool in ui/missioni.ui.js (prova-missioni.js controlla che le due diano lo stesso risultato). Di
-- quelle che chiedono la stessa cosa (stessa metrica e stesso valore) esce solo la prima.
create or replace function public._missioni_pool(p_uid uuid, p_finestra text, p_periodo text, p_quante integer)
 returns text[]
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare
  v_voci text[];
  v_testo text := p_uid::text || '|' || p_periodo;
  v_seme bigint := 0;
  v_j integer;
  v_voce text;
begin
  select array_agg(voce_id order by posizione) into v_voci
    from catalogo_ricompense where categoria = 'missione' and finestra = p_finestra and posizione is not null;
  for i in 1..length(v_testo) loop
    v_seme := (v_seme * 31 + ascii(substr(v_testo, i, 1))) & 4294967295;
  end loop;
  if v_seme > 2147483647 then
    v_seme := 4294967296 - v_seme;
  end if;
  for i in reverse coalesce(array_length(v_voci, 1), 0) - 1 .. 1 loop
    v_seme := (v_seme::double precision * 1103515245 + 12345)::bigint & 2147483647;
    v_j := v_seme % (i + 1);
    v_voce := v_voci[i + 1];
    v_voci[i + 1] := v_voci[v_j + 1];
    v_voci[v_j + 1] := v_voce;
  end loop;
  return coalesce((
    select array_agg(voce_id order by n) from (
      select v.voce_id, v.n from (
        select c.voce_id, m.n, row_number() over (partition by c.metrica, c.valore order by m.n) as volta
          from unnest(v_voci) with ordinality as m(voce_id, n) join catalogo_ricompense c using (voce_id)) v
       where v.volta = 1 order by v.n limit p_quante) uscite), '{}');
end;
$function$;

-- ── 3. Cosa contano ─────────────────────────────────────────────────────────────────────────────────────────────────
-- Tutti i numeri che servono alle regole del catalogo, tranne quelli che dipendono dai premi stessi (li aggiunge
-- _missioni_valuta). I sì/no sono 1 e 0. "periodo" e "oggi" vogliono dire oggi, ora di Roma.
create or replace function public._missioni_dati(p_uid uuid, p_widget integer)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare
  v_oggi date := (now() at time zone 'Europe/Rome')::date;
  v_da timestamptz := v_oggi::timestamp at time zone 'Europe/Rome';
  v_a timestamptz := (v_oggi + 1)::timestamp at time zone 'Europe/Rome';
  v_lunedi timestamp := date_trunc('week', v_oggi::timestamp);
  v_scaduto timestamptz := now() - interval '7 days';   -- SOGLIA_GIORNI_PREZZO_SCADUTO del sito
  v_dati jsonb := '{}';
  v_parte jsonb;
begin
  -- Collezione. "esclusa" come utils/valore-escluso.js: la sua location e tutti i suoi binder sono fuori dal valore.
  select jsonb_build_object(
      'carte_totali', count(*),
      'carte_aggiunte_periodo', count(*) filter (where c.created_at >= v_da and c.created_at < v_a),
      'doppioni_totali', count(*) filter (where c.qty > 1),
      -- "?" vuol dire location da decidere
      'location_distinte', count(distinct btrim(c.location)) filter (where btrim(c.location) not in ('', '?')),
      'location_aggiunta_periodo', count(*) filter (where btrim(c.location) not in ('', '?') and c.created_at >= v_da and c.created_at < v_a),
      'prezzi_scaduti_totale', count(*) filter (where c.ultimo_controllo < v_scaduto
          or (c.ultimo_controllo is null and (c.prezzo is null or c.prezzo <= 0 or c.created_at < v_scaduto))),
      'valore_collezione', coalesce(sum(c.prezzo * coalesce(nullif(c.qty, 0), 1)) filter (where not c.esclusa), 0))
    into v_parte
    from (
      select x.*, exists (select 1 from binders b where b.owner_id = p_uid and b.tipo = 'location'
                             and b.location_valore = x.location and b.escludi_valore_collezione)
              and not exists (select 1 from binder_carte bc join binders b on b.id = bc.binder_id
                               where bc.carta_id = x.id and not b.escludi_valore_collezione) as esclusa
        from carte x where x.owner_id = p_uid and x.stato = 'collezione'
    ) c;
  v_dati := v_dati || v_parte;

  -- La stessa espansione: il codice senza il numero finale ("OBF 125" è OBF)
  select jsonb_build_object('carte_stessa_espansione_max', coalesce(max(n), 0)) into v_parte
    from (select count(*) as n
            from (select regexp_replace(upper(btrim(codice)), '[\s_-]*\d{1,3}$', '') as espansione
                    from carte where owner_id = p_uid and stato = 'collezione') s
           where espansione ~ '[A-Z]' group by espansione) e;
  v_dati := v_dati || v_parte;

  select jsonb_build_object(
      'wishlist_totale', count(*),
      'wishlist_obiettivi_raggiunti', count(*) filter (where prezzo > 0 and prezzo <= prezzo_obiettivo))
    into v_parte from wishlist where owner_id = p_uid;
  v_dati := v_dati || v_parte;

  select jsonb_build_object(
      'prezzi_aggiornati_periodo', count(distinct carta_id) filter (where registrato_il >= v_da and registrato_il < v_a),
      'prezzi_aggiornati_settimana', count(distinct carta_id))
    into v_parte from storico_prezzi
   where owner_id = p_uid and tabella = 'carte' and registrato_il >= v_lunedi at time zone 'Europe/Rome'
     and registrato_il < (v_lunedi + interval '7 days') at time zone 'Europe/Rome';
  v_dati := v_dati || v_parte;

  v_dati := v_dati || jsonb_build_object(
      'errori_coda_vuota', (not exists (select 1 from correzioni_manuali_carte where owner_id = p_uid))::int);

  -- Quello che è successo oggi. "aperto" è un suo binder pubblico aperto da qualcun altro; una carta conta per
  -- "Nuovo posto" se è nuova e ha già la location, o se la location l'ha avuta oggi.
  select jsonb_build_object(
      'accesso_oggi', (count(*) filter (where action = 'accesso') > 0)::int,
      'ricerche_eseguite_periodo', count(*) filter (where action = 'ricerca_eseguita'),
      'qr_generato_periodo', count(*) filter (where action = 'qr_generato'),
      'binder_pubblico_visitato_periodo', count(*) filter (where action = 'binder_pubblico_visitato'),
      'binder_aperture_periodo', count(*) filter (where action = 'aperto'),
      'binder_pubblicati_periodo', count(distinct details ->> 'binderId') filter (where action = 'binder_pubblicato'),
      'location_aggiunta_periodo', (v_dati ->> 'location_aggiunta_periodo')::bigint + count(*) filter (where action = 'location_assegnata'),
      'estensione_funzione_usata_periodo', count(*) filter (where action = 'estensione_funzione_usata'),
      'layout_modificato_periodo', count(*) filter (where action = 'layout_modificato'),
      'apertura_dettaglio_carta_periodo', count(*) filter (where action = 'apertura_dettaglio_carta'),
      'apertura_carta_top_valore_periodo', count(*) filter (where action = 'apertura_dettaglio_carta' and details ->> 'origine' = 'top_valore'),
      'carta_vecchia_aperta_periodo', count(*) filter (where action = 'apertura_dettaglio_carta' and details ->> 'vecchia' = 'true'),
      'carte_distinte_dettaglio_periodo', count(distinct details ->> 'cartaId') filter (where action = 'apertura_dettaglio_carta'))
    || jsonb_build_object(
      'apertura_visualizzazione_periodo', count(*) filter (where widget = 'visualizzazione'),
      'apertura_wishlist_obiettivi_periodo', count(*) filter (where widget = 'wishlist_obiettivi'),
      'apertura_prezzi_periodo', count(*) filter (where widget = 'prezzi'),
      'apertura_doppioni_periodo', count(*) filter (where widget = 'doppioni'),
      'apertura_match_periodo', count(*) filter (where widget = 'match'),
      'apertura_location_periodo', count(*) filter (where widget = 'location'),
      'apertura_valore_collezione_periodo', count(*) filter (where widget = 'valore_collezione'),
      'apertura_ultima_carta_periodo', count(*) filter (where widget = 'ultima_carta'),
      'apertura_estensione_periodo', count(*) filter (where widget = 'estensione'),
      'apertura_binder_periodo', count(*) filter (where widget = 'binder'),
      'esplorazione_sociale_oggi', (count(*) filter (where widget in ('binder', 'match')) > 0)::int,
      'statistiche_distinte_periodo', count(distinct widget) filter (where widget in ('visualizzazione', 'valore_collezione', 'location')),
      'widget_distinti_periodo', count(distinct widget),
      -- quanti sono sulla home lo dice il sito, ma mai meno di 5
      'tutti_widget_informativi_periodo', (count(distinct widget) >= greatest(coalesce(p_widget, 20), 5))::int,
      -- una carta aggiunta o guardata, e Binders o Match
      'collezione_e_social_oggi', (((v_dati ->> 'carte_aggiunte_periodo')::int > 0 or count(*) filter (where action = 'apertura_dettaglio_carta') > 0)
                                   and count(*) filter (where widget in ('binder', 'match')) > 0)::int)
    into v_parte
    from (select action, details, case when action = 'apertura_widget' then details ->> 'widget' end as widget
            from activity_log where user_id = p_uid and created_at >= v_da and created_at < v_a) e;
  v_dati := v_dati || v_parte;

  -- Da sempre
  select jsonb_build_object(
      'binder_aperture_totale', count(*) filter (where action = 'aperto'),
      'match_trovati_totale', count(distinct details ->> 'chiave') filter (where action = 'match_trovato'),
      'layout_personalizzato_mai', (count(*) filter (where action = 'layout_modificato') > 0)::int,
      'binder_visitati_distinti_totale', (
        select count(distinct b.id) from activity_log v join binders b on b.id::text = v.details ->> 'binderId' and b.owner_id <> p_uid
         where v.user_id = p_uid and v.action = 'binder_pubblico_visitato'))
    into v_parte
    from activity_log where user_id = p_uid;
  v_dati := v_dati || v_parte;

  -- Giorni di accesso, e quanti di fila fino a oggi (o a ieri, se oggi non c'è ancora)
  select jsonb_build_object(
      'accessi_totali', count(*),
      'giorni_consecutivi', count(*) filter (where ultimo >= v_oggi - 1 and giorno = ultimo - (n - 1)))
    into v_parte
    from (select giorno, max(giorno) over () as ultimo, (row_number() over (order by giorno desc))::int as n
            from (select distinct (created_at at time zone 'Europe/Rome')::date as giorno
                    from activity_log where user_id = p_uid and action = 'accesso') g) s;
  return v_dati || v_parte;
end;
$function$;

-- Controlla tutto, segna quello che è completato e dà i premi. p_solo: guarda solo quella voce (pagine col sito di prima).
create or replace function public._missioni_valuta(p_uid uuid, p_widget integer, p_solo text)
 returns jsonb
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_oggi date := (now() at time zone 'Europe/Rome')::date;
  v_giorno text := to_char(v_oggi, 'YYYY-MM-DD');
  v_settimana text := to_char(v_oggi, 'IYYY-"W"IW');
  v_mese text := to_char(v_oggi, 'YYYY-MM');
  v_del_giorno text[] := _missioni_pool(p_uid, 'giornaliera', v_giorno, 4);         -- quante: NUMERO_MISSIONI_* del sito
  v_della_settimana text[] := _missioni_pool(p_uid, 'settimanale', v_settimana, 2);
  v_del_mese text[] := _missioni_pool(p_uid, 'mensile', v_mese, 2);
  v_match text[];
  v_dati jsonb;
  v_parte jsonb;
  v_nuove_missioni text[] := '{}';
  v_nuovi_traguardi text[] := '{}';
  v_trovato boolean;
begin
  -- I match di adesso: quelli mai visti si registrano (chiave come _chiaveMatch in ui/queue.ui.js)
  select coalesce(array_agg(chiave), '{}') into v_match from (
    select mia_carta_id || '_' || altra_wishlist_id as chiave from trova_match_scambio_wishlist(p_uid)
    union all
    select mia_wishlist_id || '_' || altra_carta_id from trova_match_wishlist_scambio(p_uid)) m;
  insert into activity_log (user_id, source, action, details)
  select p_uid, 'sito', 'match_trovato', jsonb_build_object('chiave', chiave)
    from (select unnest(v_match) except select details ->> 'chiave' from activity_log where user_id = p_uid and action = 'match_trovato') n(chiave);

  v_dati := _missioni_dati(p_uid, p_widget) || jsonb_build_object('match_attivi_totale', cardinality(v_match));

  -- Alcune voci dipendono da quelle appena completate ("Inarrestabile", i traguardi sulle missioni…): si ripete finché ne escono
  for v_giro in 1..10 loop
    select jsonb_build_object(
        'missioni_completate_totale', count(*),
        'missioni_completate_periodo', count(*) filter (where m.periodo = v_giorno),
        'categorie_distinte_settimana', count(distinct c.gruppo) filter (where m.in_settimana),
        -- le altre missioni di oggi: "Giornata perfetta" non aspetta sé stessa, né "Inarrestabile" che può aspettare lei
        'percentuale_missioni_giorno', coalesce((
          select round(100.0 * count(f.missione_id) / nullif(count(*), 0)) from catalogo_ricompense g
            left join missioni_completate f on f.owner_id = p_uid and f.periodo = v_giorno and f.missione_id = g.voce_id
           where g.voce_id = any (v_del_giorno) and g.metrica not in ('percentuale_missioni_giorno', 'missioni_completate_periodo')), 0),
        'giorno_perfetto_mai', (cardinality(v_del_giorno) > 0 and cardinality(v_del_giorno)
          = count(*) filter (where m.periodo = v_giorno and m.missione_id = any (v_del_giorno)))::int)
      into v_parte
      from (select x.missione_id, x.periodo,
                   to_char(x.completato_il at time zone 'Europe/Rome', 'IYYY-"W"IW') = v_settimana as in_settimana
              from missioni_completate x where x.owner_id = p_uid) m
      left join catalogo_ricompense c on c.voce_id = m.missione_id and c.posizione is not null;
    v_dati := v_dati || v_parte;

    select jsonb_build_object(
        'categorie_traguardi_distinte_totale', count(distinct c.gruppo) filter (where r.id is not null),
        'percentuale_traguardi_sbloccati', coalesce(round(100.0 * count(r.id) filter (where c.metrica <> 'percentuale_traguardi_sbloccati')
          / nullif(count(*) filter (where c.metrica <> 'percentuale_traguardi_sbloccati'), 0)), 0))
      into v_parte
      from catalogo_ricompense c left join traguardi_riscossi r on r.owner_id = p_uid and r.traguardo_id = c.voce_id
     where c.categoria = 'traguardo' and c.posizione is not null;
    v_dati := v_dati || v_parte;

    with vinte as (
      select voce_id, categoria, finestra, tipo_ricompensa, coalesce(quantita, 1) as quantita from catalogo_ricompense
       where posizione is not null
         and (categoria = 'traguardo' or voce_id = any (v_del_giorno || v_della_settimana || v_del_mese))
         and (p_solo is null or voce_id = p_solo)
         and case operatore when '==' then (v_dati ->> metrica)::numeric = valore else (v_dati ->> metrica)::numeric >= valore end
    ), missioni as (
      insert into missioni_completate (owner_id, missione_id, finestra, periodo, origine, completato_il)
      select p_uid, voce_id, finestra, case finestra when 'giornaliera' then v_giorno when 'settimanale' then v_settimana else v_mese end, 'normale', now()
        from vinte where categoria = 'missione'
      on conflict (owner_id, periodo, missione_id) do nothing
      returning missione_id as voce_id
    ), traguardi as (
      insert into traguardi_riscossi (owner_id, traguardo_id, riscosso_il)
      select p_uid, voce_id, now() from vinte where categoria = 'traguardo'
      on conflict (owner_id, traguardo_id) do nothing
      returning traguardo_id as voce_id
    ), premi as (
      insert into inventario_ricompense (owner_id, tipo, riferimento_id, quantita, ottenuto_il)
      select p_uid, v.tipo_ricompensa, v.voce_id, v.quantita, now()
        from vinte v join (select voce_id from missioni union all select voce_id from traguardi) n using (voce_id)
    )
    select v_nuove_missioni || coalesce((select array_agg(voce_id) from missioni), '{}'),
           v_nuovi_traguardi || coalesce((select array_agg(voce_id) from traguardi), '{}'),
           exists (select 1 from missioni) or exists (select 1 from traguardi)
      into v_nuove_missioni, v_nuovi_traguardi, v_trovato;
    exit when not v_trovato;
  end loop;

  return jsonb_build_object(
    'dati', v_dati,
    'missioni', jsonb_build_object('oggi', v_del_giorno, 'settimana', v_della_settimana, 'mese', v_del_mese),
    'completate', (select coalesce(jsonb_agg(missione_id), '[]') from missioni_completate
                    where owner_id = p_uid and periodo in (v_giorno, v_settimana, v_mese)),
    'traguardi', (select coalesce(jsonb_agg(traguardo_id), '[]') from traguardi_riscossi where owner_id = p_uid),
    'nuove_missioni', to_jsonb(v_nuove_missioni),
    'nuovi_traguardi', to_jsonb(v_nuovi_traguardi));
end;
$function$;

-- ── 4. Gli eventi che segna il database ─────────────────────────────────────────────────────────────────────────────
create or replace function public.registra_apertura_binder_pubblico(p_binder_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_owner_id uuid;
  v_visitatore uuid := auth.uid();   -- vuoto se chi guarda non è entrato nel sito
begin
  -- Solo se è pubblico adesso; negli altri casi non succede niente e chi guarda non vede errori. Il proprio non conta.
  select owner_id into v_owner_id from binders where id = p_binder_id and stato_pubblicazione = 'pubblico';
  if v_owner_id is null or v_owner_id = v_visitatore then
    return;
  end if;
  -- Per chi guarda ("Binder pubblico"): una visita ogni 10 minuti per binder.
  if v_visitatore is not null and not exists (
      select 1 from activity_log where user_id = v_visitatore and created_at > now() - interval '10 minutes'
         and action = 'binder_pubblico_visitato' and details ->> 'binderId' = p_binder_id::text) then
    insert into activity_log (user_id, source, action, details)
    values (v_visitatore, 'sito', 'binder_pubblico_visitato', jsonb_build_object('binderId', p_binder_id));
  end if;
  -- Per chi ha il binder ("Qualcuno ti ha trovato"): un'apertura ogni 10 minuti per binder.
  if not exists (
      select 1 from activity_log where user_id = v_owner_id and created_at > now() - interval '10 minutes'
         and action = 'aperto' and details ->> 'binder_id' = p_binder_id::text) then
    insert into activity_log (user_id, source, action, details)
    values (v_owner_id, 'sito', 'aperto', jsonb_build_object('binder_id', p_binder_id));
  end if;
end;
$function$;

create function public._missioni_binder_pubblicato()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' or old.stato_pubblicazione is distinct from new.stato_pubblicazione then
    insert into activity_log (user_id, source, action, details)
    values (new.owner_id, 'sito', 'binder_pubblicato', jsonb_build_object('binderId', new.id));
  end if;
  return null;
end;
$function$;

create trigger trg_binders_missione_pubblicato after insert or update of stato_pubblicazione on public.binders
  for each row when (new.stato_pubblicazione = 'pubblico') execute function public._missioni_binder_pubblicato();

-- Ne basta uno al giorno: la missione chiede una carta. Il segno in "bindex.location_assegnata" vale per la modifica in
-- corso: spostando migliaia di carte insieme si controlla solo la prima.
create function public._missioni_location_assegnata()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if current_setting('bindex.location_assegnata', true) is not distinct from new.owner_id::text then
    return null;
  end if;
  perform set_config('bindex.location_assegnata', new.owner_id::text, true);
  if not exists (select 1 from activity_log where user_id = new.owner_id and action = 'location_assegnata'
                    and created_at >= date_trunc('day', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome') then
    insert into activity_log (user_id, source, action, details) values (new.owner_id, 'sito', 'location_assegnata', '{}');
  end if;
  return null;
end;
$function$;

create trigger trg_carte_missione_location after update of location on public.carte
  for each row when (btrim(new.location) not in ('', '?') and new.location is distinct from old.location)
  execute function public._missioni_location_assegnata();

revoke all on function public._missioni_binder_pubblicato() from public, anon, authenticated;
revoke all on function public._missioni_location_assegnata() from public, anon, authenticated;

-- Questi eventi li scrive solo il database
alter policy "utente crea le proprie voci di log" on public.activity_log
  with check ((select auth.uid()) = user_id and action not in ('aiuto_gruppo', 'match_trovato', 'aperto', 'scaffale_pubblico_aperto',
                                                               'binder_pubblico_visitato', 'binder_pubblicato', 'location_assegnata'));

commit;

-- Controllo (non cambia niente). Atteso: 189 · 0 · 2 · true
-- ESTRAZIONI DI PROVA: inizio (fatte da tools/catalogo-missioni.js col codice del sito)
with estrazioni (utente, finestra, periodo, quante, attese) as (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 'giornaliera', '2026-12-31', 4, array['m37_il_prezzo_giusto', 'm40_portfolio', 'm23_match_point', 'm32_due_luoghi']),
  ('00000000-0000-4000-8000-000000000001'::uuid, 'giornaliera', '2027-01-01', 4, array['m40_portfolio', 'm88_estensione_pronta', 'm87_ritorno_al_passato', 'm02_una_carta_in_piu']),
  ('00000000-0000-4000-8000-000000000001'::uuid, 'giornaliera', '2027-06-15', 4, array['m23_match_point', 'm100_leggenda_del_giorno', 'm11_metti_ordine', 'm07_controllo_wishlist']),
  ('00000000-0000-4000-8000-000000000001'::uuid, 'settimanale', '2026-W53', 2, array['m96_una_giornata_cardsync', 'm98_tuttofare']),
  ('00000000-0000-4000-8000-000000000001'::uuid, 'settimanale', '2027-W24', 2, array['m96_una_giornata_cardsync', 'm98_tuttofare']),
  ('3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59'::uuid, 'giornaliera', '2026-12-31', 4, array['m09_controllo_mercato', 'm03_fai_scorta', 'm05_grande_raccolto', 'm85_ricerca_completa']),
  ('3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59'::uuid, 'giornaliera', '2027-01-01', 4, array['m91_widget_explorer', 'm25_caccia_di_scambi', 'm92_telefono_completo', 'm07_controllo_wishlist']),
  ('3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59'::uuid, 'giornaliera', '2027-06-15', 4, array['m101_in_serie', 'm86_archivio_digitale', 'm53_giornata_perfetta', 'm07_controllo_wishlist']),
  ('3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59'::uuid, 'settimanale', '2026-W53', 2, array['m96_una_giornata_cardsync', 'm98_tuttofare']),
  ('3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59'::uuid, 'settimanale', '2027-W24', 2, array['m96_una_giornata_cardsync', 'm66_aggiornamento_completo']),
  ('ffffffff-ffff-4fff-bfff-ffffffffffff'::uuid, 'giornaliera', '2026-12-31', 4, array['m90_collega_il_mondo', 'm85_ricerca_completa', 'm101_in_serie', 'm68_mercato_pulito']),
  ('ffffffff-ffff-4fff-bfff-ffffffffffff'::uuid, 'giornaliera', '2027-01-01', 4, array['m57_raccoglitore', 'm09_controllo_mercato', 'm30_esplora_una_location', 'm05_grande_raccolto']),
  ('ffffffff-ffff-4fff-bfff-ffffffffffff'::uuid, 'giornaliera', '2027-06-15', 4, array['m31_nuovo_posto', 'm10_analista', 'm24_primo_match', 'm07_controllo_wishlist']),
  ('ffffffff-ffff-4fff-bfff-ffffffffffff'::uuid, 'settimanale', '2026-W53', 2, array['m98_tuttofare', 'm66_aggiornamento_completo']),
  ('ffffffff-ffff-4fff-bfff-ffffffffffff'::uuid, 'settimanale', '2027-W24', 2, array['m96_una_giornata_cardsync', 'm98_tuttofare'])
)
-- ESTRAZIONI DI PROVA: fine
select (select count(*) from public.catalogo_ricompense where posizione is not null) as voci,
       (select count(*) from estrazioni where public._missioni_pool(utente, finestra, periodo, quante) is distinct from attese) as estrazioni_diverse,
       (select count(*) from pg_trigger where tgname in ('trg_binders_missione_pubblicato', 'trg_carte_missione_location') and tgenabled = 'O') as eventi_nuovi,
       has_function_privilege('anon', 'public.registra_apertura_binder_pubblico(uuid)', 'execute')
         and not has_function_privilege('authenticated', 'public._missioni_valuta(uuid, integer, text)', 'execute')
         and not has_function_privilege('authenticated', 'public._missioni_dati(uuid, integer)', 'execute')
         and not has_function_privilege('authenticated', 'public._missioni_pool(uuid, text, text, integer)', 'execute') as permessi_a_posto;
