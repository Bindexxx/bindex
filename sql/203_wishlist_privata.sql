-- ============================================================================
-- 203 (30/12/2026) — LA WISHLIST È PRIVATA FINCHÉ CHI LA POSSIEDE NON LA PUBBLICA
--
-- Prima il binder Wishlist era sempre pubblico (trigger _binders_forza_condivisione) e le due funzioni di wishlist.html non
-- guardavano la pubblicazione.
--   1. Il trigger tiene sempre pubblico solo lo Scambio. La wishlist nuova nasce privata e si pubblica come gli altri binder.
--   2. leggi_wishlist_condivisa e leggi_wishlist_sealed_condivisa rispondono solo se il binder Wishlist è pubblico.
--   3. Tutte le wishlist di oggi diventano private: i link già mandati non mostrano più niente finché il proprietario non la
--      pubblica (Binder → Wishlist → Impostazioni → Pubblico, oppure Condividi). Poi lo stesso link torna a funzionare.
--
-- Non cambia il Match: chi non vuole che le sue carte cercate compaiano lì ha già la sua scelta in Impostazioni.
-- Va lanciata PRIMA di pubblicare il sito che ha l'interruttore per la wishlist.
-- Ritorno indietro: 203_wishlist_privata_ROLLBACK.sql.
-- ============================================================================

begin;

do $$
begin
    if position('stato_pubblicazione' in pg_get_functiondef('public.leggi_wishlist_condivisa(uuid)'::regprocedure)) > 0 then
        raise exception '203: è già stato lanciato: non cambia niente';
    end if;
end $$;

create or replace function public._binders_forza_condivisione()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
    if new.tipo = 'scambio'
       or (new.tipo = 'location' and new.location_valore = 'SCAMBIO') then
        -- Scambio: sempre pubblico, qualunque valore arrivi dal client. Il ramo location='SCAMBIO' resta per compatibilità.
        new.condivisibile := true;
        new.stato_pubblicazione := 'pubblico';
    end if;
    return new;
end;
$function$;

create or replace function public.leggi_wishlist_condivisa(p_owner_id uuid)
 returns table(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, prezzo_obiettivo numeric, note text, url text, immagine text)
 language sql
 security definer
 set search_path to 'public'
as $function$
    select w.id, w.nome, w.codice, w.lingua, w.condizione, w.qty, w.prezzo,
           w.prezzo_obiettivo, w.note, w.url, w.immagine
    from public.wishlist w
    where w.owner_id = p_owner_id
      and exists (select 1 from public.binders b
                  where b.owner_id = p_owner_id and b.tipo = 'wishlist' and b.stato_pubblicazione = 'pubblico')
    order by w.nome;
$function$;

create or replace function public.leggi_wishlist_sealed_condivisa(p_owner_id uuid)
 returns table(id uuid, nome text, codice text, set_espansione text, lingua text, integrita_minima text, qty integer, prezzo_obiettivo numeric, note text, immagine text)
 language sql
 security definer
 set search_path to 'public'
as $function$
    select w.id, w.nome, w.codice, w.set_espansione, w.lingua, w.integrita_minima, w.qty,
           w.prezzo_obiettivo, w.note, w.immagine
    from public.wishlist_sealed w
    where w.owner_id = p_owner_id
      and exists (select 1 from public.binders b
                  where b.owner_id = p_owner_id and b.tipo = 'wishlist' and b.stato_pubblicazione = 'pubblico')
    order by w.nome;
$function$;

update public.binders set stato_pubblicazione = 'privato', condivisibile = false
 where tipo = 'wishlist' and (stato_pubblicazione <> 'privato' or condivisibile);

commit;

-- Controllo (non cambia niente). Atteso: 0 · 0 · 2
select 1 as n, 'wishlist ancora pubbliche' as voce, count(*) as valore from public.binders where tipo = 'wishlist' and stato_pubblicazione <> 'privato'
union all select 2, 'binder Scambio non pubblici', count(*) from public.binders where tipo = 'scambio' and stato_pubblicazione <> 'pubblico'
union all select 3, 'funzioni che controllano la pubblicazione', count(*) from pg_proc
 where pronamespace = 'public'::regnamespace and proname in ('leggi_wishlist_condivisa', 'leggi_wishlist_sealed_condivisa') and prosrc like '%stato_pubblicazione%'
order by n;
