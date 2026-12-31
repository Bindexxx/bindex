-- 193 (18/12/2026): cancella tre account, deciso da Claudio:
--   <email-account-1>  <uuid-account-1>
--   <email-account-2>         <uuid-account-2>
--   <email-account-3>        <uuid-account-3>
-- Con tutto quello che è loro: carte (2.363), raccoglitori, wishlist, sealed, scaffali, missioni,
-- ricompense, storico, preferenze, dispositivi dell'estensione, coda... e anche le cose in comune
-- con gli altri: ordini, scambi, chat e messaggi (scelta di Claudio: togliere tutto).
-- NON tocca i file salvati (immagini-carte, user-media, bustina-assets): alcune foto possono essere
-- usate anche dalle carte di Bindex. Restano dove sono.
-- Prima di cancellare salva TUTTO in public.cancellati_193 (una riga jsonb per riga cancellata,
-- compresi auth.users e auth.identities). Quella copia è stata tolta per sempre con la 204 (30/12/2026):
-- non si torna più indietro, e il file ROLLBACK non c'è più.
-- Già eseguita. Email e id sono stati tolti dal repo pubblico: per rilanciarla vanno rimessi a mano.
-- Contiene DELETE: si lancia dall'SQL Editor. Tutto in un solo blocco: o va tutto o niente.

create table if not exists public.cancellati_193 (
    id bigserial primary key,
    tabella text not null,
    riga jsonb not null,
    salvato_il timestamptz not null default now()
);
alter table public.cancellati_193 enable row level security;

do $$
declare
    ids uuid[] := array['<uuid-account-1>',
                        '<uuid-account-2>',
                        '<uuid-account-3>']::uuid[];
    r record;
    n bigint;
    rapporto text := '';
begin
    -- controlli
    if (select count(*) from auth.users where id = any(ids)
          and email in ('<email-account-1>', '<email-account-2>', '<email-account-3>')) <> 3 then
        raise exception '193: i tre account non corrispondono (id/email)';
    end if;
    if exists (select 1 from public.cancellati_193) then
        raise exception '193: cancellati_193 non è vuota, la 193 è già stata lanciata';
    end if;

    -- 1. copia di sicurezza
    insert into public.cancellati_193 (tabella, riga)
    select 'auth.users', to_jsonb(u) from auth.users u where u.id = any(ids);
    insert into public.cancellati_193 (tabella, riga)
    select 'auth.identities', to_jsonb(i) from auth.identities i where i.user_id = any(ids);

    for r in
        select distinct c.conrelid::regclass::text as tab, a.attname as col
          from pg_constraint c
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
         where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
           and c.connamespace = 'public'::regnamespace
         order by 1, 2
    loop
        execute format('insert into public.cancellati_193 (tabella, riga)
                        select %L, to_jsonb(t) from %s t where t.%I = any($1)', r.tab, r.tab, r.col)
          using ids;
    end loop;

    -- righe di altre tabelle che si cancellano insieme a quelle dei tre (cascade)
    insert into public.cancellati_193 (tabella, riga)
    select 'binder_carte', to_jsonb(b) from public.binder_carte b
     where b.carta_id in (select id from public.carte where owner_id = any(ids))
        or b.binder_id in (select id from public.binders where owner_id = any(ids));
    insert into public.cancellati_193 (tabella, riga)
    select 'richieste_scambio_righe', to_jsonb(x) from public.richieste_scambio_righe x
     where x.richiesta_id in (select id from public.richieste_scambio
                               where richiedente_id = any(ids) or proprietario_id = any(ids));
    insert into public.cancellati_193 (tabella, riga)
    select 'messaggi', to_jsonb(m) from public.messaggi m
     where m.conversazione_id in (select id from public.conversazioni where owner_a = any(ids) or owner_b = any(ids));
    insert into public.cancellati_193 (tabella, riga)
    select 'segnalazioni_chat', to_jsonb(s) from public.segnalazioni_chat s
     where s.conversazione_id in (select id from public.conversazioni where owner_a = any(ids) or owner_b = any(ids));
    insert into public.cancellati_193 (tabella, riga)
    select 'ordini_parametri_privati', to_jsonb(o) from public.ordini_parametri_privati o
     where o.ordine_id in (select id from public.ordini where creato_da = any(ids) or preso_in_carico_da = any(ids));
    insert into public.cancellati_193 (tabella, riga)
    select 'scaffale_prodotti', to_jsonb(s) from public.scaffale_prodotti s
     where s.scaffale_id in (select id from public.scaffali where owner_id = any(ids))
        or s.prodotto_id in (select id from public.prodotti_sealed where owner_id = any(ids));
    insert into public.cancellati_193 (tabella, riga)
    select 'user_media', to_jsonb(u) from public.user_media u
     where u.binder_id in (select id from public.binders where owner_id = any(ids))
        or u.scaffale_id in (select id from public.scaffali where owner_id = any(ids));

    -- 2. lavori della coda creati da altri ma presi da loro: tornano liberi (oggi 0)
    update public.coda_lavoro set claimed_by = null
     where claimed_by = any(ids) and not (creato_da = any(ids));

    -- 3. cancellazione delle righe che non si cancellano da sole (le altre vanno con auth.users)
    for r in
        select distinct c.conrelid::regclass::text as tab, a.attname as col
          from pg_constraint c
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
         where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
           and c.connamespace = 'public'::regnamespace and c.confdeltype = 'a'
         order by 1, 2
    loop
        execute format('delete from %s t where t.%I = any($1)', r.tab, r.col) using ids;
        get diagnostics n = row_count;
        if n > 0 then rapporto := rapporto || r.tab || '.' || r.col || '=' || n || ' '; end if;
    end loop;

    -- 4. gli account
    delete from auth.users where id = any(ids);
    get diagnostics n = row_count;
    if n <> 3 then raise exception '193: cancellati % account invece di 3', n; end if;

    raise notice '193 fatta. %', rapporto;
end $$;

-- verifica: tutto a zero tranne la copia di sicurezza
select (select count(*) from auth.users where email in ('<email-account-1>', '<email-account-2>', '<email-account-3>')) as account_rimasti,
       (select count(*) from public.carte where owner_id in ('<uuid-account-1>',
               '<uuid-account-2>', '<uuid-account-3>')) as carte_rimaste,
       (select count(*) from public.carte) as carte_in_bindex,
       (select count(*) from public.cancellati_193) as righe_salvate;
