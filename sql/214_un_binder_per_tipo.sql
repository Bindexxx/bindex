-- 214 (31/12/2026): un solo binder «Scambio», «Wishlist» e «Il mio binder» per persona, e un solo scaffale «Scambio».
--
-- Il sito li crea da solo la prima volta che servono: entrando da due dispositivi nello stesso momento ne potevano nascere
-- due, e da lì la lettura andava in errore. Ora lo impedisce il DB (per la Vetrina lo faceva già).
--  1. Se qualcuno ha già dei doppi, resta il più vecchio: ci finiscono le carte e i prodotti di tutti (con la quantità
--     offerta più alta) e la copertina, se non ne aveva una. Gli altri si eliminano.
--  2. Il vincolo che c'era sui binder delle location vale anche per quelli senza location; uno nuovo per lo scaffale.
--  3. Le due funzioni che creano «Scambio» rileggono quello appena nato invece di fermarsi.
--
-- Si può lanciare prima o dopo aver pubblicato il sito. Ritorno indietro: 214_un_binder_per_tipo_ROLLBACK.sql

begin;

do $do$
declare
  v record;
begin
  if to_regclass('public.scaffali_owner_scambio_uniq') is not null then
    raise exception '214: è già stato lanciato: non cambia niente';
  end if;
  for v in select * from (values
      ('public._binder_scambio_di(uuid)', '41de38b7775f11c9bda03bc27766c120'),
      ('public.imposta_location_scambio_automatico(text, boolean)', 'f1e3ebfec147c2e7b85dba842d400043')) as x(firma, atteso)
  loop
    if md5(regexp_replace(pg_get_functiondef(to_regprocedure(v.firma)), '\s+', ' ', 'g')) is distinct from v.atteso then
      raise exception '214: % sul DB non è quella che conosco: mandami il suo testo prima di continuare', v.firma;
    end if;
  end loop;
end
$do$;

lock table public.binders, public.scaffali, public.binder_carte, public.scaffale_prodotti in share row exclusive mode;

-- ── 1. I doppi che ci sono già ────────────────────────────────────────────────

create temp table doppi_214 on commit drop as
  select * from (
    select 'binder' as cosa, id, first_value(id) over (partition by owner_id, tipo order by created_at, id) as resta
      from public.binders where tipo <> 'location'
    union all
    select 'scaffale', id, first_value(id) over (partition by owner_id order by created_at, id)
      from public.scaffali where tipo = 'scambio') x
   where id <> resta;
select set_config('bindex.doppi_214', count(*)::text, false) from doppi_214;

insert into public.binder_carte (owner_id, binder_id, carta_id, ordine, aggiunta_il, quantita_offerta)
select bc.owner_id, d.resta, bc.carta_id, min(bc.ordine), min(bc.aggiunta_il), max(bc.quantita_offerta)
  from public.binder_carte bc join doppi_214 d on d.cosa = 'binder' and d.id = bc.binder_id
 group by bc.owner_id, d.resta, bc.carta_id
on conflict (owner_id, binder_id, carta_id) do update set quantita_offerta = greatest(binder_carte.quantita_offerta, excluded.quantita_offerta);

insert into public.scaffale_prodotti (owner_id, scaffale_id, prodotto_id, ordine, aggiunta_il, quantita_offerta)
select sp.owner_id, d.resta, sp.prodotto_id, min(sp.ordine), min(sp.aggiunta_il), max(sp.quantita_offerta)
  from public.scaffale_prodotti sp join doppi_214 d on d.cosa = 'scaffale' and d.id = sp.scaffale_id
 group by sp.owner_id, d.resta, sp.prodotto_id
on conflict (owner_id, scaffale_id, prodotto_id) do update set quantita_offerta = greatest(scaffale_prodotti.quantita_offerta, excluded.quantita_offerta);

update public.user_media m set binder_id = d.resta
  from (select distinct on (d.resta, x.slot) x.id, d.resta from doppi_214 d join public.user_media x on x.binder_id = d.id
         where not exists (select 1 from public.user_media gia where gia.binder_id = d.resta and gia.slot = x.slot)
         order by d.resta, x.slot, x.created_at desc) d
 where m.id = d.id;

delete from public.binders where id in (select id from doppi_214 where cosa = 'binder');
delete from public.scaffali where id in (select id from doppi_214 where cosa = 'scaffale');

-- ── 2. D'ora in poi ───────────────────────────────────────────────────────────

alter table public.binders drop constraint binders_owner_tipo_location_uniq;
alter table public.binders add constraint binders_owner_tipo_location_uniq unique nulls not distinct (owner_id, tipo, location_valore);
create unique index scaffali_owner_scambio_uniq on public.scaffali (owner_id) where tipo = 'scambio';

-- ── 3. Le funzioni che creano «Scambio» ───────────────────────────────────────

CREATE OR REPLACE FUNCTION public._binder_scambio_di(p_owner uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_id uuid;
begin
    select id into v_id from public.binders where owner_id = p_owner and tipo = 'scambio' order by created_at limit 1;
    if v_id is null then
        insert into public.binders (owner_id, tipo, nome) values (p_owner, 'scambio', 'Scambio')
        on conflict do nothing returning id into v_id;
        if v_id is null then
            select id into v_id from public.binders where owner_id = p_owner and tipo = 'scambio';
        end if;
    end if;
    return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.imposta_location_scambio_automatico(p_nome text, p_attivo boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    v_uid uuid := auth.uid();
    v_nome text := btrim(coalesce(p_nome, ''));
    v_binder uuid;
    v_n int := 0;
begin
    if v_uid is null then raise exception 'Non autenticato'; end if;
    if v_nome = '' then raise exception 'Nome mancante'; end if;
    if upper(v_nome) in ('?', 'SCAMBIO', 'WISHLIST', '—') then
        raise exception 'Contenitore di sistema: non si può mandare in Scambio da solo';
    end if;

    insert into public.location (owner_id, nome, tipo, scambio_automatico)
    values (v_uid, v_nome, 'carta', coalesce(p_attivo, false))
    on conflict (owner_id, nome, tipo) do update set scambio_automatico = excluded.scambio_automatico;

    -- Binder Scambio cercato/creato qui, con i permessi dell'utente (RLS): _binder_scambio_di
    -- è riservata ai trigger e l'utente non la può chiamare.
    select id into v_binder from public.binders where owner_id = v_uid and tipo = 'scambio' order by created_at limit 1;
    if v_binder is null then
        insert into public.binders (owner_id, tipo, nome) values (v_uid, 'scambio', 'Scambio')
        on conflict do nothing returning id into v_binder;
        if v_binder is null then
            select id into v_binder from public.binders where owner_id = v_uid and tipo = 'scambio';
        end if;
    end if;
    if coalesce(p_attivo, false) then
        insert into public.binder_carte (owner_id, binder_id, carta_id, quantita_offerta)
        select v_uid, v_binder, c.id, coalesce(c.qty, 1)
          from public.carte c
         where c.owner_id = v_uid and c.stato = 'collezione' and c.location = v_nome
        on conflict (owner_id, binder_id, carta_id) do update set quantita_offerta = excluded.quantita_offerta;
        get diagnostics v_n = row_count;
    else
        delete from public.binder_carte bc
         using public.carte c
         where bc.binder_id = v_binder and bc.owner_id = v_uid and c.id = bc.carta_id
           and c.owner_id = v_uid and c.location = v_nome;
        get diagnostics v_n = row_count;
    end if;
    return jsonb_build_object('nome', v_nome, 'attivo', coalesce(p_attivo, false), 'carte', v_n);
end;
$function$
;

commit;

-- Controllo (non cambia niente). Atteso: true · true; l'ultimo numero può essere qualsiasi (0 = non c'erano doppi).
select (select pg_get_constraintdef(oid) like '%NULLS NOT DISTINCT%' from pg_constraint where conname = 'binders_owner_tipo_location_uniq') as un_binder_per_tipo,
       to_regclass('public.scaffali_owner_scambio_uniq') is not null as uno_scaffale_scambio,
       current_setting('bindex.doppi_214', true) as doppi_uniti;
