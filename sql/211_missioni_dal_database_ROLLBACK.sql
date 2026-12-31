-- ROLLBACK della 211: tornano le due funzioni dei premi di prima e le regole di prima su activity_log.
-- Da usare solo dopo aver rimesso online il sito precedente (quello nuovo chiama missioni_valuta).
-- Restano: i premi già dati e le voci "In serie" e "giorni consecutivi" nel catalogo (senza, si sbloccavano senza premio).
begin;

drop function public.missioni_valuta(integer);
drop function public._missioni_valuta(uuid, integer, text);
drop function public._missioni_dati(uuid, integer);
drop function public._missioni_pool(uuid, text, text, integer);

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
$function$;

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
$function$;

revoke insert (user_id, source, action, details) on public.activity_log from authenticated;
grant insert on public.activity_log to anon, authenticated;
alter policy "utente crea le proprie voci di log" on public.activity_log
  with check ((select auth.uid()) = user_id and action <> 'aiuto_gruppo');

drop index if exists public.idx_storico_prezzi_owner;

alter table public.catalogo_ricompense
  drop column posizione, drop column finestra, drop column gruppo, drop column metrica, drop column operatore, drop column valore;

commit;

-- Atteso: true · false
select has_column_privilege('authenticated', 'public.activity_log', 'created_at', 'insert') as eventi_come_prima,
       to_regprocedure('public.missioni_valuta(integer)') is not null as funzione_nuova;
