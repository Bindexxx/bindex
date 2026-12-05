-- sql/170 — Carte uguali aggiunte in momenti diversi: si somma la quantità alla riga che c'è già
-- (05/12/2026, segnalazione di Claudio: "se aggiungo due carte uguali in due momenti diversi le segna
-- due volte").
--
-- Prima: completa_riga_coda_carte (l'estensione la chiama quando finisce una riga della coda) faceva
-- SEMPRE insert into carte. Due copie nello stesso invio stavano su una riga, in due invii diversi su
-- due righe.
-- Adesso, per le carte della collezione: se il proprietario ha già una riga in collezione con
--   stesso codice (o stesso nome se il codice manca), stessa location, stessa location 2 (maiuscole
--   ignorate, come fa il trigger _carte_location_secondaria_pulisci), stessa lingua, stessa
--   condizione, stesso tipo, stessa "sigillata", stessa nota (scelta di Claudio: "somma solo se uguale
--   anche la nota"), e niente variante / reverse / 1ª edizione (la coda non le imposta),
-- allora a quella riga si aggiunge la quantità (prezzo, link e foto restano i suoi; si riempiono solo
-- se vuoti) e il movimento "aggiunta" va su quella riga. Se no, riga nuova come prima.
-- Wishlist e sealed: invariati.
-- Rollback: sql/170_carte_uguali_sommate_ROLLBACK.sql (rimette la funzione di prima).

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
$function$;
