-- ROLLBACK di 223: la coda torna in ordine di arrivo. L'estensione 5.87 continua a funzionare per coda, carte e wishlist
-- (senza prossimo_lavoro fa come la 5.86), ma non per i controlli dei sealed: prima si rimette online la 5.86.

begin;
drop trigger if exists turno_da_coda on public.coda_lavoro;
drop trigger if exists turno_da_ordine on public.ordini;
drop function if exists public.prossimo_lavoro(boolean, boolean, boolean, uuid);
drop function if exists public._turno_da_coda();
drop function if exists public._turno_da_ordine();
drop function if exists public._turno_segna(uuid, integer, text);
drop table if exists public.turni_lavoro;

drop function if exists public.reclama_prodotti_sealed_per_controllo_prezzi(uuid, uuid, boolean, uuid[], boolean, integer, integer, uuid);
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
$function$;
revoke all on function public.reclama_prodotti_sealed_per_controllo_prezzi(uuid, uuid, boolean, uuid[], boolean, integer, integer) from public, anon;
grant execute on function public.reclama_prodotti_sealed_per_controllo_prezzi(uuid, uuid, boolean, uuid[], boolean, integer, integer) to authenticated;

drop function if exists public.conta_prodotti_sealed_da_controllare_gruppo(uuid, boolean, uuid[], boolean, integer, uuid);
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
$function$;
revoke all on function public.conta_prodotti_sealed_da_controllare_gruppo(uuid, boolean, uuid[], boolean, integer) from public, anon;
grant execute on function public.conta_prodotti_sealed_da_controllare_gruppo(uuid, boolean, uuid[], boolean, integer) to authenticated;

create or replace function public.pc_bill_acceso()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    select exists (select 1 from dispositivi_estensione d
                    where d.owner_id::text = c.valore and d.visto_il > now() - interval '75 minutes')
      from configurazione_app c
     where c.chiave = 'catalogo_sealed_utente' and auth.uid() is not null;
$function$;
revoke all on function public.pc_bill_acceso() from public, anon;
grant execute on function public.pc_bill_acceso() to authenticated;
commit;
