-- ROLLBACK della 214: tornano i vincoli e le funzioni di prima. I doppi uniti restano uniti.
begin;

drop index public.scaffali_owner_scambio_uniq;
alter table public.binders drop constraint binders_owner_tipo_location_uniq;
alter table public.binders add constraint binders_owner_tipo_location_uniq unique (owner_id, tipo, location_valore);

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
        insert into public.binders (owner_id, tipo, nome) values (p_owner, 'scambio', 'Scambio') returning id into v_id;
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
        insert into public.binders (owner_id, tipo, nome) values (v_uid, 'scambio', 'Scambio') returning id into v_binder;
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

-- Atteso: true
select to_regclass('public.scaffali_owner_scambio_uniq') is null as tornato_indietro;
