-- ROLLBACK della 203 — ATTENZIONE: TUTTE le wishlist tornano pubbliche, anche quelle che il proprietario ha tenuto private.
-- Prima va tolto dal sito l'interruttore "Pubblico" della wishlist, che altrimenti non avrebbe più effetto.
begin;

CREATE OR REPLACE FUNCTION public._binders_forza_condivisione()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if new.tipo = 'wishlist'
       or new.tipo = 'scambio'
       or (new.tipo = 'location' and new.location_valore = 'SCAMBIO') then
        -- Wishlist e Scambio: sempre pubblici, l'utente non può renderli
        -- privati — qualunque valore arrivi dal client viene sovrascritto.
        -- Il ramo location='SCAMBIO' resta per compatibilità storica (non
        -- dovrebbe più esistere nessuna riga così dopo il blocco 5 sotto,
        -- ma non c'è motivo di romperlo se qualcosa sfuggisse).
        new.condivisibile := true;
        new.stato_pubblicazione := 'pubblico';
    end if;
    return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.leggi_wishlist_condivisa(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, prezzo_obiettivo numeric, note text, url text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id, nome, codice, lingua, condizione, qty, prezzo,
           prezzo_obiettivo, note, url, immagine
    from public.wishlist
    where owner_id = p_owner_id
    order by nome;
$function$;

CREATE OR REPLACE FUNCTION public.leggi_wishlist_sealed_condivisa(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, set_espansione text, lingua text, integrita_minima text, qty integer, prezzo_obiettivo numeric, note text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id, nome, codice, set_espansione, lingua, integrita_minima, qty,
           prezzo_obiettivo, note, immagine
    from public.wishlist_sealed
    where owner_id = p_owner_id
    order by nome;
$function$;

update public.binders set stato_pubblicazione = 'pubblico', condivisibile = true where tipo = 'wishlist';

commit;

-- Controllo (non cambia niente): 0
select count(*) as wishlist_private from public.binders where tipo = 'wishlist' and stato_pubblicazione <> 'pubblico';
