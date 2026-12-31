-- 223 (31/12/2026): il lavoro dei PC del gruppo a turno, 3 a testa (scelta di Claudio).
--
-- Prima la coda andava in ordine di arrivo e un controllo prezzi teneva il PC fino alla fine: chi mandava 400 carte faceva
-- aspettare tutti. Ora tocca a un utente alla volta: 3 carte della coda oppure 3 prezzi di un suo controllo, poi al prossimo.
--
--   turni_lavoro      quando è cominciato l'ultimo turno di ognuno e quante ne sono state fatte. La scrivono solo due trigger:
--                     quando una riga della coda viene presa in carico (1) e quando un controllo prezzi prende un lotto (3).
--                     Valgono anche per i PC con l'estensione vecchia, che continuano ad andare in ordine di arrivo
--   prossimo_lavoro   a chi tocca: la riga della coda o l'ordine di prezzi da fare adesso. Prima chi non ha ancora avuto un
--                     turno, poi chi lo aspetta da più tempo. Dice solo che cosa e il suo id
--   controllo dei sealed   riprende da dove era (come carte e wishlist, sql/123): serve per fermarsi a ogni turno
--   pc_bill_acceso    con la 5.87 i PC si segnalano ogni 5 minuti: Bill risulta spento dopo 15 minuti, non 75 (sql/222)
--
-- Non cambia nessuna carta. Da lanciare PRIMA di unire la PR dell'estensione 5.87, e dopo il 222.
-- Ritorno indietro: 223_coda_a_turno_ROLLBACK.sql

begin;

do $$
begin
    if to_regclass('public.turni_lavoro') is not null then
        raise exception '223: è già stato lanciato: non cambia niente';
    end if;
end $$;

create table public.turni_lavoro (
    owner_id uuid primary key references auth.users (id) on delete cascade,
    inizio timestamptz not null default clock_timestamp(),
    fatti integer not null default 0,
    ultimo_tipo text not null
);
comment on table public.turni_lavoro is 'Turni dei PC del gruppo (sql/223): il più recente è quello in corso, finisce a 3. La scrivono solo i trigger.';
alter table public.turni_lavoro enable row level security;
revoke all on public.turni_lavoro from public, anon, authenticated;

create function public._turno_segna(p_owner uuid, p_quanti integer, p_tipo text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    v_ultimo turni_lavoro;
begin
    if p_owner is null then return; end if;
    perform pg_advisory_xact_lock(223);
    select * into v_ultimo from turni_lavoro order by inizio desc limit 1;
    if v_ultimo.owner_id = p_owner and v_ultimo.fatti < 3 then
        update turni_lavoro set fatti = fatti + p_quanti, ultimo_tipo = p_tipo where owner_id = p_owner;
    else
        insert into turni_lavoro (owner_id, inizio, fatti, ultimo_tipo) values (p_owner, clock_timestamp(), p_quanti, p_tipo)
        on conflict (owner_id) do update set inizio = excluded.inizio, fatti = excluded.fatti, ultimo_tipo = excluded.ultimo_tipo;
    end if;
end;
$function$;
revoke all on function public._turno_segna(uuid, integer, text) from public, anon, authenticated;

create function public._turno_da_coda()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
    perform _turno_segna(new.creato_da, 1, 'carta');
    return null;
end;
$function$;
revoke all on function public._turno_da_coda() from public, anon, authenticated;

create function public._turno_da_ordine()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
    perform _turno_segna(new.creato_da, 3, 'ordine');
    return null;
end;
$function$;
revoke all on function public._turno_da_ordine() from public, anon, authenticated;

create trigger turno_da_coda after update on public.coda_lavoro for each row
    when (new.stato = 'in_corso' and new.claimed_at is distinct from old.claimed_at
          and (old.stato <> 'in_corso' or old.claimed_by is distinct from new.claimed_by))
    execute function public._turno_da_coda();
create trigger turno_da_ordine after update on public.ordini for each row
    when (new.stato = 'in_corso' and new.attivo_il is distinct from old.attivo_il)
    execute function public._turno_da_ordine();

-- p_aiuta_gruppo = "Aiuta il gruppo" del PC (vale per la coda, come prima); p_carte / p_ordini = che cosa può fare adesso;
-- p_ordine = l'ordine che questo PC ha già in mano e che si è fermato per lasciare il turno.
create function public.prossimo_lavoro(p_aiuta_gruppo boolean default false, p_carte boolean default true, p_ordini boolean default true, p_ordine uuid default null)
 returns table (tipo text, id text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    with io as (select auth.uid() as uid),
    lavori as (
        (select distinct on (c.creato_da) c.creato_da as di, 'carta'::text as tipo, c.id::text as id, c.creato_il as da
           from coda_lavoro c, io
          where p_carte and io.uid is not null and c.tipo in ('aggiungi_carta', 'aggiungi_wishlist')
            and (c.stato = 'pending' or (c.stato = 'in_corso' and c.claimed_at < now() - interval '10 minutes'))
            and (p_aiuta_gruppo or c.creato_da = io.uid)
          order by c.creato_da, c.creato_il, c.id)
        union all
        (select distinct on (o.creato_da) o.creato_da, 'ordine', o.id::text, o.creato_il
           from ordini o, io
          where io.uid is not null and o.creato_da is not null
            and o.tipo in ('controlla_prezzi', 'controlla_prezzi_sealed', 'controlla_prezzi_wishlist')
            and ((o.id = p_ordine and o.stato = 'in_corso')
              or (p_ordini and o.stato = 'pending' and greatest(o.creato_il, o.attivo_il) > now() - interval '2 hours'))
          order by o.creato_da, (o.id is not distinct from p_ordine) desc, o.attivo_il desc nulls last, o.creato_il, o.id)
    ),
    in_corso as (select t.owner_id from turni_lavoro t where t.fatti < 3 and t.inizio = (select max(inizio) from turni_lavoro))
    select l.tipo, l.id
      from lavori l
      left join turni_lavoro t on t.owner_id = l.di
      left join in_corso i on i.owner_id = l.di
     order by (i.owner_id is not null) desc,                                  -- chi non ha finito il suo turno
              t.inizio nulls first,                                           -- poi chi aspetta da più tempo
              min(l.da) over (partition by l.di), l.di,
              case when i.owner_id is not null then l.tipo is distinct from t.ultimo_tipo   -- nello stesso turno continua,
                   else l.tipo is not distinct from t.ultimo_tipo end,        -- in quello dopo alterna carte e prezzi
              l.da
     limit 1;
$function$;
revoke all on function public.prossimo_lavoro(boolean, boolean, boolean, uuid) from public, anon;
grant execute on function public.prossimo_lavoro(boolean, boolean, boolean, uuid) to authenticated;

-- Sealed: le stesse funzioni di prima, con l'ordine in più.
drop function public.reclama_prodotti_sealed_per_controllo_prezzi(uuid, uuid, boolean, uuid[], boolean, integer, integer);
CREATE OR REPLACE FUNCTION public.reclama_prodotti_sealed_per_controllo_prezzi(p_user_id uuid, p_owner_id_richiesto uuid DEFAULT NULL::uuid, p_solo_proprie boolean DEFAULT true, p_filtro_scaffali uuid[] DEFAULT NULL::uuid[], p_solo_vecchie boolean DEFAULT false, p_giorni_minimi integer DEFAULT 3, p_lotto_size integer DEFAULT 3, p_ordine_id uuid DEFAULT NULL::uuid)
 RETURNS SETOF prodotti_sealed
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_soglia_claim timestamptz := now() - interval '10 minutes';
  v_soglia_vecchie timestamptz;
  v_owner uuid := coalesce(p_owner_id_richiesto, auth.uid());
  v_inizio timestamptz; -- sql/223: inizio dell'ordine in corso (null senza ordine)
  v_lotto integer := least(greatest(coalesce(p_lotto_size, 3), 1), 10);
begin
  -- p_user_id ignorato di proposito: vedi intestazione di sql/105.
  if v_uid is null then
    raise exception 'NON_AUTENTICATO';
  end if;
  -- sql/223: come per le carte. Ordine non più in corso: niente.
  if p_ordine_id is not null then
    select o.creato_da, coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio
      from ordini o where o.id = p_ordine_id and o.tipo = 'controlla_prezzi_sealed' and o.stato = 'in_corso';
    if v_owner is null then
      return;
    end if;
    update ordini set attivo_il = now(), iniziato_il = coalesce(iniziato_il, v_inizio) where id = p_ordine_id;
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
        and (p_solo_proprie = false or p.owner_id = v_owner)
        and (p_filtro_scaffali is null or array_length(p_filtro_scaffali, 1) is null or exists (
          select 1 from scaffale_prodotti sp where sp.prodotto_id = p.id and sp.scaffale_id = any(p_filtro_scaffali)
        ))
        and (p_solo_vecchie = false or p.ultimo_controllo is null or p.ultimo_controllo < v_soglia_vecchie)
        and (v_inizio is null or p.ultimo_controllo is null or p.ultimo_controllo < v_inizio)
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
revoke all on function public.reclama_prodotti_sealed_per_controllo_prezzi(uuid, uuid, boolean, uuid[], boolean, integer, integer, uuid) from public, anon;
grant execute on function public.reclama_prodotti_sealed_per_controllo_prezzi(uuid, uuid, boolean, uuid[], boolean, integer, integer, uuid) to authenticated;

drop function public.conta_prodotti_sealed_da_controllare_gruppo(uuid, boolean, uuid[], boolean, integer);
CREATE OR REPLACE FUNCTION public.conta_prodotti_sealed_da_controllare_gruppo(p_owner_id_richiesto uuid DEFAULT NULL::uuid, p_solo_proprie boolean DEFAULT true, p_filtro_scaffali uuid[] DEFAULT NULL::uuid[], p_solo_vecchie boolean DEFAULT false, p_giorni_minimi integer DEFAULT 3, p_ordine_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
  v_soglia timestamptz;
  v_owner uuid := coalesce(p_owner_id_richiesto, auth.uid());
  v_inizio timestamptz; -- sql/223: inizio dell'ordine in corso (null senza ordine)
begin
  if p_ordine_id is not null then
    select o.creato_da, coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio
      from ordini o where o.id = p_ordine_id and o.tipo = 'controlla_prezzi_sealed' and o.stato = 'in_corso';
    if v_owner is null then
      return 0;
    end if;
  end if;
  v_soglia := now() - (p_giorni_minimi || ' days')::interval;

  select count(*) into v_count
  from prodotti_sealed p
  where p.stato = 'collezione'
    and (not p_solo_proprie or p.owner_id = v_owner)
    and (p_filtro_scaffali is null or array_length(p_filtro_scaffali, 1) is null or exists (
      select 1 from scaffale_prodotti sp where sp.prodotto_id = p.id and sp.scaffale_id = any(p_filtro_scaffali)
    ))
    and (not p_solo_vecchie or p.ultimo_controllo is null or p.ultimo_controllo < v_soglia)
    and (v_inizio is null or p.ultimo_controllo is null or p.ultimo_controllo < v_inizio);

  return v_count;
end;
$function$;
revoke all on function public.conta_prodotti_sealed_da_controllare_gruppo(uuid, boolean, uuid[], boolean, integer, uuid) from public, anon;
grant execute on function public.conta_prodotti_sealed_da_controllare_gruppo(uuid, boolean, uuid[], boolean, integer, uuid) to authenticated;

create or replace function public.pc_bill_acceso()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    select exists (select 1 from dispositivi_estensione d
                    where d.owner_id::text = c.valore
                      and d.visto_il > now() - case when string_to_array(d.versione, '.')::int[] >= array[5, 87] then interval '15 minutes' else interval '75 minutes' end)
      from configurazione_app c
     where c.chiave = 'catalogo_sealed_utente' and auth.uid() is not null;
$function$;
revoke all on function public.pc_bill_acceso() from public, anon;
grant execute on function public.pc_bill_acceso() to authenticated;

commit;

-- Controllo (non cambia niente). Atteso: true · 2 · 4 · false
select (select relrowsecurity from pg_class where oid = 'public.turni_lavoro'::regclass) as protetta,
       (select count(*) from pg_trigger where tgname in ('turno_da_coda', 'turno_da_ordine')) as trigger,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
           and proname in ('prossimo_lavoro', 'reclama_prodotti_sealed_per_controllo_prezzi', 'conta_prodotti_sealed_da_controllare_gruppo', 'pc_bill_acceso')) as funzioni,
       has_function_privilege('anon', 'public.prossimo_lavoro(boolean, boolean, boolean, uuid)', 'execute') as la_usa_un_ospite;
