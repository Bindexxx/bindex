-- ROLLBACK di 219: rimette le 6 funzioni com'erano, coi loro permessi.

begin;

CREATE OR REPLACE FUNCTION public.leggi_sealed_condiviso(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, note text, url text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id, nome, codice, lingua, condizione, qty, prezzo,
           null::text as note, url, immagine
    from public.carte
    where owner_id = p_owner_id
      and tipo = 'sealed'
      and stato = 'collezione'
      and location = 'SCAMBIO'
    order by nome;
$function$;
revoke all on function public.leggi_sealed_condiviso(uuid) from public, anon, authenticated, service_role;
grant execute on function public.leggi_sealed_condiviso(uuid) to anon, public, authenticated;

CREATE OR REPLACE FUNCTION public.leggi_scambio_condiviso(p_owner_id uuid)
 RETURNS TABLE(id uuid, nome text, codice text, lingua text, condizione text, qty integer, prezzo numeric, note text, url text, immagine text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select id, nome, codice, lingua, condizione, qty, prezzo,
           null::text as note, url, immagine
    from public.carte
    where owner_id = p_owner_id
      and location = 'SCAMBIO'
      and stato = 'collezione'
    order by nome;
$function$;
revoke all on function public.leggi_scambio_condiviso(uuid) from public, anon, authenticated, service_role;
grant execute on function public.leggi_scambio_condiviso(uuid) to authenticated, service_role;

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
$function$;
revoke all on function public.reclama_lavoro(uuid,text,boolean,integer,text[]) from public, anon, authenticated, service_role;
grant execute on function public.reclama_lavoro(uuid,text,boolean,integer,text[]) to service_role;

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
$function$;
revoke all on function public.completa_lavoro(bigint,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.completa_lavoro(bigint,jsonb,text) to service_role;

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
$function$;
revoke all on function public.conta_lavoro_pendente(uuid,boolean,text[]) from public, anon, authenticated, service_role;
grant execute on function public.conta_lavoro_pendente(uuid,boolean,text[]) to service_role;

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
$function$;
revoke all on function public.aggiorna_url_controllo_gruppo_sealed(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.aggiorna_url_controllo_gruppo_sealed(uuid,text) to authenticated, service_role;

commit;

-- Atteso: 6
select count(*) as funzioni_rimesse
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('leggi_sealed_condiviso', 'leggi_scambio_condiviso', 'reclama_lavoro', 'completa_lavoro', 'conta_lavoro_pendente', 'aggiorna_url_controllo_gruppo_sealed');
