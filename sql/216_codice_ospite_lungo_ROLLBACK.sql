-- ROLLBACK della 216: i codici tornano di 4 lettere. Quelli lunghi già dati non si possono più controllare.
begin;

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

commit;

-- Atteso: un codice come RQ-7F3K
select public._genera_codice_rq() as esempio_di_codice;
