-- 216 (31/12/2026): il codice delle richieste degli ospiti è più lungo: RQ-XXXX-XXXX invece di RQ-XXXX.
--
-- Con il codice chi non ha un account controlla la sua richiesta di scambio. I codici già dati continuano a funzionare.
-- Meglio lanciarlo dopo aver pubblicato il sito: nella pagina di prima il campo del codice si ferma a 8 caratteri.
-- Ritorno indietro: 216_codice_ospite_lungo_ROLLBACK.sql

begin;

do $do$
declare
  v record;
begin
  if pg_get_functiondef('public._genera_codice_rq()'::regprocedure) like '%RQ-XXXX-XXXX%' then
    raise exception '216: è già stato lanciato: non cambia niente';
  end if;
  for v in select * from (values
      ('public._genera_codice_rq()', '5d04e77f364ad0103ded13aea5b0b9d6'),
      ('public.leggi_richiesta_ospite(text)', '813dc66cfbeadcee92c646a4125b1d13')) as x(firma, atteso)
  loop
    if md5(regexp_replace(pg_get_functiondef(to_regprocedure(v.firma)), '\s+', ' ', 'g')) is distinct from v.atteso then
      raise exception '216: % sul DB non è quella che conosco: mandami il suo testo prima di continuare', v.firma;
    end if;
  end loop;
end
$do$;

CREATE OR REPLACE FUNCTION public._genera_codice_rq()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_codice text;
    v_caso bytea;
    i integer;
    tentativo integer := 0;
begin
    loop
        -- RQ-XXXX-XXXX: 8 lettere su 32, dai primi 6 e dagli ultimi 2 byte (tutti casuali) di un uuid.
        v_caso := uuid_send(gen_random_uuid());
        v_codice := 'RQ-';
        for i in 0..7 loop
            v_codice := v_codice || case when i = 4 then '-' else '' end
                     || substr(v_alfabeto, 1 + (get_byte(v_caso, case when i < 6 then i else i + 8 end) & 31), 1);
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
    if v_codice like 'RQ%' and char_length(v_codice) in (6, 10) then v_codice := substr(v_codice, 3); end if;
    -- 4 lettere: i codici dati prima della sql/216.
    if char_length(v_codice) not in (4, 8) then return; end if;
    v_codice := 'RQ-' || left(v_codice, 4) || case when char_length(v_codice) = 8 then '-' || right(v_codice, 4) else '' end;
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

-- Controllo (non cambia niente). Atteso: un codice come RQ-7F3K-9QXT
select public._genera_codice_rq() as esempio_di_codice;
