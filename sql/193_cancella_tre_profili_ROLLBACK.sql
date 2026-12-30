-- NON FUNZIONA PIÙ dal 30/12/2026: sql/204 ha cancellato per sempre cancellati_193, la copia da cui rimetteva i dati.
--
-- ROLLBACK di 193 (18/12/2026): rimette i tre account e tutte le righe salvate in cancellati_193.
-- Va lanciato dall'SQL Editor. Tutto in un solo blocco: o va tutto o niente.
-- Mentre rimette le righe spegne i trigger delle tabelle public (per non creare movimenti, cestino o
-- avvisi nuovi) e li riaccende alla fine. Le sessioni di accesso non tornano: i tre rientrano con la
-- loro password di prima.

do $$
declare
    -- gli id si leggono dalla copia: nel repo pubblico non ci sono
    ids uuid[] := array(select (riga ->> 'id')::uuid from public.cancellati_193 where tabella = 'auth.users');
    prima text[] := array['profiles', 'carte', 'binders', 'scaffali', 'prodotti_sealed', 'conversazioni',
                          'richieste_scambio', 'ordini'];
    dopo text[] := array['binder_carte', 'user_media', 'scaffale_prodotti', 'richieste_scambio_righe',
                         'messaggi', 'segnalazioni_chat', 'ordini_parametri_privati'];
    tabelle text[];
    t text;
    colonne text;
    n bigint;
    rapporto text := '';
begin
    if not exists (select 1 from public.cancellati_193 where tabella = 'auth.users') then
        raise exception 'ROLLBACK 193: cancellati_193 è vuota';
    end if;
    if exists (select 1 from auth.users where id = any(ids)) then
        raise exception 'ROLLBACK 193: gli account esistono già';
    end if;

    select array_agg(distinct tabella) into tabelle from public.cancellati_193 where tabella not like 'auth.%';
    tabelle := prima || array(select x from unnest(tabelle) x where x <> all(prima || dopo) order by x) || dopo;

    foreach t in array tabelle loop
        execute format('alter table public.%I disable trigger user', t);
    end loop;

    -- account (il trigger on_auth_user_created crea un profilo vuoto: si toglie e si rimette quello salvato)
    foreach t in array array['users', 'identities'] loop
        select string_agg(format('(x).%I', column_name), ', ' order by ordinal_position) into colonne
          from information_schema.columns
         where table_schema = 'auth' and table_name = t and is_generated = 'NEVER';
        execute format(
            'insert into auth.%I (%s) select %s from (select jsonb_populate_record(null::auth.%I, riga) x
                                                      from public.cancellati_193 where tabella = %L) q
             on conflict do nothing',
            t, replace(colonne, '(x).', ''), colonne, t, 'auth.' || t);
        get diagnostics n = row_count;
        rapporto := rapporto || 'auth.' || t || '=' || n || ' ';
    end loop;
    delete from public.profiles where id = any(ids);
    delete from public.preferenze_utente where owner_id = any(ids);

    foreach t in array tabelle loop
        select string_agg(format('(x).%I', column_name), ', ' order by ordinal_position) into colonne
          from information_schema.columns
         where table_schema = 'public' and table_name = t and is_generated = 'NEVER';
        if colonne is null then continue; end if;
        execute format(
            'insert into public.%I (%s) overriding system value
             select %s from (select jsonb_populate_record(null::public.%I, riga) x
                                        from public.cancellati_193 where tabella = %L) q
             on conflict do nothing',
            t, replace(colonne, '(x).', ''), colonne, t, t);
        get diagnostics n = row_count;
        rapporto := rapporto || t || '=' || n || ' ';
    end loop;

    foreach t in array tabelle loop
        execute format('alter table public.%I enable trigger user', t);
    end loop;

    raise notice 'ROLLBACK 193 fatto. %', rapporto;
end $$;

-- verifica
with ids as (select (riga ->> 'id')::uuid as id from public.cancellati_193 where tabella = 'auth.users')
select (select count(*) from auth.users where id in (select id from ids)) as account,
       (select count(*) from public.carte where owner_id in (select id from ids)) as carte;
