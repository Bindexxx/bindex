-- 223 (31/12/2026): le copie offerte in Scambio sono sempre quelle giuste.
--
-- Per offrire 1 copia di una carta che ne ha 4 il sito faceva quattro chiamate: leggeva la carta, creava una riga nuova
-- con 1 copia, abbassava l'altra a 3 e metteva la nuova in Scambio. Con due tocchi veloci, o se una chiamata non
-- riusciva, restavano una copia in più o un'offerta sbagliata.
--  1. dividi_copie: divide in due righe le copie di una carta o di un prodotto sealed, tutto insieme. Si rifiuta se nel
--     frattempo le copie sono cambiate, o se sulla riga ne resterebbero meno di quelle promesse in uno scambio accettato.
--  2. scambio_offri_carta: mette in Scambio il numero di copie chiesto. Se la carta era già in Scambio con più copie, lì
--     resta la stessa riga (le richieste già arrivate sono legate a lei) e le altre copie ne escono.
--  3. Un'offerta non supera mai le copie che si hanno, né quando si scrive né quando le copie diminuiscono. Le offerte
--     che oggi le superano si abbassano: nessuno poteva comunque ricevere quelle copie.
--  4. Chi ha già 50 richieste in attesa di un admin riesce a pubblicare un binder o uno scaffale con un nome nuovo: per
--     le richieste che partono da sole (sql/213) il limite di sql/215 diventa 200.
--
-- Va lanciato PRIMA di pubblicare il sito nuovo, che usa le due funzioni. Il sito di adesso funziona anche dopo.
-- Ritorno indietro: 223_copie_in_scambio_ROLLBACK.sql (le offerte abbassate restano abbassate).

begin;

do $do$
begin
  if to_regprocedure('public.dividi_copie(text, uuid, integer, integer)') is not null then
    raise exception '223: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

-- ── 1. Dividere le copie ──────────────────────────────────────────────────────

-- p_quantita copie passano in una riga nuova, uguale in tutto il resto; restituisce l'id della riga nuova.
-- p_copie_viste: quante copie vedeva la pagina quando lo ha chiesto.
-- Lavora con i permessi di chi la chiama (RLS): ognuno divide solo le cose sue.
create function public.dividi_copie(p_tipo text, p_id uuid, p_quantita integer, p_copie_viste integer)
 returns uuid
 language plpgsql
 set search_path to 'public'
as $function$
declare
    v_copie integer;
    v_riga jsonb;
    v_promesse integer;
    v_nuova uuid := gen_random_uuid();
begin
    if auth.uid() is null then raise exception 'Non autenticato'; end if;

    if p_tipo = 'carta' then
        select coalesce(c.qty, 1), to_jsonb(c) into v_copie, v_riga
          from public.carte c where c.id = p_id and c.owner_id = auth.uid() and c.stato = 'collezione' for update;
    elsif p_tipo = 'sealed' then
        select coalesce(p.qty, 1), to_jsonb(p) into v_copie, v_riga
          from public.prodotti_sealed p where p.id = p_id and p.owner_id = auth.uid() and p.stato = 'collezione' for update;
    else
        raise exception 'Tipo non riconosciuto: %', p_tipo;
    end if;
    if v_riga is null then raise exception 'non è più nella tua collezione'; end if;
    if v_copie is distinct from p_copie_viste then raise exception 'nel frattempo le copie sono cambiate, riprova'; end if;
    if p_quantita is null or p_quantita < 1 or p_quantita >= v_copie then raise exception 'quantità non valida'; end if;

    select coalesce(sum(r.quantita_richiesta), 0) into v_promesse
      from public.richieste_scambio_righe r
     where r.stato_riga = 'accettata' and p_id = case p_tipo when 'carta' then r.carta_id else r.prodotto_sealed_id end;
    if v_copie - p_quantita < v_promesse then
        raise exception 'hai promesso % di queste copie in uno scambio già accettato: prima concludilo o annullalo', v_promesse;
    end if;

    -- la riga nuova non eredita il controllo prezzi eventualmente in corso
    v_riga := v_riga || jsonb_build_object('id', v_nuova, 'qty', p_quantita, 'updated_at', now(), 'claimed_by', null, 'claimed_at', null);
    if p_tipo = 'carta' then
        insert into public.carte select * from jsonb_populate_record(null::public.carte, v_riga);
        update public.carte set qty = v_copie - p_quantita where id = p_id;
    else
        insert into public.prodotti_sealed select * from jsonb_populate_record(null::public.prodotti_sealed, v_riga);
        update public.prodotti_sealed set qty = v_copie - p_quantita where id = p_id;
    end if;
    return v_nuova;
end;
$function$;

-- ── 2. Offrire una carta in Scambio ───────────────────────────────────────────

-- Restituisce l'id della riga che sta in Scambio. Per toglierla del tutto basta cancellare la riga da binder_carte.
create function public.scambio_offri_carta(p_carta_id uuid, p_quantita integer, p_copie_viste integer)
 returns uuid
 language plpgsql
 set search_path to 'public'
as $function$
declare
    v_io uuid := auth.uid();
    v_copie integer;
    v_binder uuid;
    v_nuova uuid;
    v_in_scambio uuid := p_carta_id;
begin
    if v_io is null then raise exception 'Non autenticato'; end if;
    select coalesce(qty, 1) into v_copie
      from public.carte where id = p_carta_id and owner_id = v_io and stato = 'collezione' for update;
    if v_copie is null then raise exception 'la carta non è più nella tua collezione'; end if;
    if v_copie is distinct from p_copie_viste then raise exception 'nel frattempo le copie sono cambiate, riprova'; end if;
    if p_quantita is null or p_quantita < 1 or p_quantita > v_copie then raise exception 'quantità non valida'; end if;
    select id into v_binder from public.binders where owner_id = v_io and tipo = 'scambio' order by created_at limit 1;
    if v_binder is null then raise exception 'il binder Scambio non è ancora pronto, riprova tra un istante'; end if;

    if p_quantita < v_copie then
        if exists (select 1 from public.binder_carte
                    where owner_id = v_io and binder_id = v_binder and carta_id = p_carta_id and quantita_offerta > 0) then
            v_nuova := public.dividi_copie('carta', p_carta_id, v_copie - p_quantita, v_copie);
            -- le copie che escono dallo Scambio restano negli altri binder in cui erano
            insert into public.binder_carte (owner_id, binder_id, carta_id, ordine)
            select owner_id, binder_id, v_nuova, ordine
              from public.binder_carte where owner_id = v_io and carta_id = p_carta_id and binder_id <> v_binder
            on conflict do nothing;
        else
            v_in_scambio := public.dividi_copie('carta', p_carta_id, p_quantita, v_copie);
            v_nuova := p_carta_id;
        end if;
        -- In una location che va in Scambio da sola (sql/129) ci avrebbe messo tutte e due le righe: vale quello che ha chiesto la persona.
        delete from public.binder_carte where owner_id = v_io and binder_id = v_binder and carta_id = v_nuova;
    end if;

    insert into public.binder_carte (owner_id, binder_id, carta_id, quantita_offerta)
    values (v_io, v_binder, v_in_scambio, p_quantita)
    on conflict (owner_id, binder_id, carta_id) do update set quantita_offerta = excluded.quantita_offerta;
    return v_in_scambio;
end;
$function$;

revoke all on function public.dividi_copie(text, uuid, integer, integer) from public, anon;
revoke all on function public.scambio_offri_carta(uuid, integer, integer) from public, anon;
grant execute on function public.dividi_copie(text, uuid, integer, integer) to authenticated;
grant execute on function public.scambio_offri_carta(uuid, integer, integer) to authenticated;

-- ── 3. Un'offerta non supera mai le copie ─────────────────────────────────────

create function public._offerta_entro_copie()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare
    v_copie integer;
begin
    if tg_table_name = 'binder_carte' then
        select coalesce(qty, 1) into v_copie from public.carte where id = new.carta_id and owner_id = new.owner_id;
    else
        select coalesce(qty, 1) into v_copie from public.prodotti_sealed where id = new.prodotto_id and owner_id = new.owner_id;
    end if;
    new.quantita_offerta := least(new.quantita_offerta, v_copie);
    return new;
end;
$function$;

create function public._copie_abbassano_offerta()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
    if tg_table_name = 'carte' then
        update public.binder_carte set quantita_offerta = coalesce(new.qty, 1)
         where owner_id = new.owner_id and carta_id = new.id and quantita_offerta > coalesce(new.qty, 1);
    else
        update public.scaffale_prodotti set quantita_offerta = coalesce(new.qty, 1)
         where owner_id = new.owner_id and prodotto_id = new.id and quantita_offerta > coalesce(new.qty, 1);
    end if;
    return null;
end;
$function$;

revoke all on function public._offerta_entro_copie() from public, anon, authenticated;
revoke all on function public._copie_abbassano_offerta() from public, anon, authenticated;

create trigger trg_binder_carte_offerta_entro_copie before insert or update of quantita_offerta on public.binder_carte
  for each row when (new.quantita_offerta > 0) execute function public._offerta_entro_copie();
create trigger trg_scaffale_prodotti_offerta_entro_copie before insert or update of quantita_offerta on public.scaffale_prodotti
  for each row when (new.quantita_offerta > 0) execute function public._offerta_entro_copie();
create trigger trg_carte_abbassano_offerta after update of qty on public.carte
  for each row when (coalesce(new.qty, 1) < coalesce(old.qty, 1)) execute function public._copie_abbassano_offerta();
create trigger trg_sealed_abbassano_offerta after update of qty on public.prodotti_sealed
  for each row when (coalesce(new.qty, 1) < coalesce(old.qty, 1)) execute function public._copie_abbassano_offerta();

-- Quando uno scambio si conclude, queste due funzioni abbassavano prima le copie e poi l'offerta. Ora che l'offerta segue
-- le copie da sola le toglierebbero due volte: si fa prima l'offerta e poi le copie.
do $do$
declare
  v_nome text;
  v_def text;
  v_coppia text := '(update (?:carte|prodotti_sealed) set qty = qty - v_riga\.quantita_richiesta[^;]*;)(\s*)'
                || '(update (?:binder_carte|scaffale_prodotti) set quantita_offerta = greatest\(0, quantita_offerta - v_riga\.quantita_richiesta\)[^;]*;)';
begin
  foreach v_nome in array array['concludi_riga_richiesta(uuid,text)', '_scambio_trasferisci_riga(uuid)'] loop
    v_def := pg_get_functiondef(('public.' || v_nome)::regprocedure);
    if (select count(*) from regexp_matches(v_def, v_coppia, 'g')) <> 2 then
      raise exception '223: in % le righe da scambiare non sono quelle che conosco', v_nome;
    end if;
    execute regexp_replace(v_def, v_coppia, '\3\2\1 -- sql/223', 'g');
  end loop;
end
$do$;

-- Le offerte di oggi più alte delle copie. Le copie qui non cambiano.
do $do$
declare
  v_carte integer;
  v_sealed integer;
begin
  update public.binder_carte b set quantita_offerta = coalesce(c.qty, 1)
    from public.carte c where c.id = b.carta_id and b.quantita_offerta > coalesce(c.qty, 1);
  get diagnostics v_carte = row_count;
  update public.scaffale_prodotti s set quantita_offerta = coalesce(p.qty, 1)
    from public.prodotti_sealed p where p.id = s.prodotto_id and s.quantita_offerta > coalesce(p.qty, 1);
  get diagnostics v_sealed = row_count;
  perform set_config('bindex.offerte_abbassate', format('%s di carte, %s di sealed', v_carte, v_sealed), false);
end
$do$;

-- ── 4. Richieste agli admin che partono da sole ───────────────────────────────

do $do$
declare
  v_def text := pg_get_functiondef('public._limite_richieste()'::regprocedure);
  v_prima text := $a$if v_n >= 50 then raise exception 'Hai già 50 richieste in attesa di un admin: aspetta la risposta prima di mandarne altre'; end if;$a$;
  v_dopo text := $b$if v_n >= (case when pg_trigger_depth() > 1 then 200 else 50 end) then raise exception 'Hai già % richieste in attesa di un admin: aspetta la risposta prima di mandarne altre', v_n; end if; -- sql/223$b$;
begin
  if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
    raise exception '223: in _limite_richieste la riga da cambiare non c''è una volta sola';
  end if;
  execute replace(v_def, v_prima, v_dopo);
end
$do$;

commit;

-- Controllo (non cambia niente). Atteso: 4 · 4 · 3 · 0 · (quante offerte ha abbassato)
select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
           and proname in ('dividi_copie', 'scambio_offri_carta', '_offerta_entro_copie', '_copie_abbassano_offerta')) as funzioni_nuove,
       (select count(*) from pg_trigger where tgname in ('trg_binder_carte_offerta_entro_copie', 'trg_scaffale_prodotti_offerta_entro_copie',
           'trg_carte_abbassano_offerta', 'trg_sealed_abbassano_offerta') and tgenabled = 'O') as controlli_attivi,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%-- sql/223%'
           and proname in ('concludi_riga_richiesta', '_scambio_trasferisci_riga', '_limite_richieste')) as funzioni_aggiornate,
       (select count(*) from public.binder_carte b join public.carte c on c.id = b.carta_id where b.quantita_offerta > coalesce(c.qty, 1))
     + (select count(*) from public.scaffale_prodotti s join public.prodotti_sealed p on p.id = s.prodotto_id where s.quantita_offerta > coalesce(p.qty, 1)) as offerte_troppo_alte,
       current_setting('bindex.offerte_abbassate', true) as offerte_abbassate;
