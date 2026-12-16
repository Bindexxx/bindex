-- 172 — Copia del catalogo in Bindex: SOLO PROVA (fase 5, 17/12/2026).
-- Legge le tabelle pubblicate dal catalogo (set_espansioni e set_carte del contratto bindex-v1)
-- dal file ricerca/bindex-copia.json del sito di Bindex (lo mette lì la pubblicazione del sito, dalla
-- release "ricerca-dati" del catalogo): nessuna lettura su Turso, nessuna chiave su GitHub.
-- NON scrive in set_carte né in set_espansioni: carica le righe in una tabella di prova e conta le
-- differenze. La copia vera sarà un altro file, dopo aver guardato insieme il risultato.
--
-- Uso (SQL Editor):
--   select public.catalogo_copia_scarica();            -- chiede il file (pg_net), restituisce il giro
--   -- dopo qualche secondo:
--   select * from public.catalogo_copia_confronta();   -- carica la prova e conta le differenze
--   select * from public.catalogo_copia_differenze;    -- le differenze, una riga per carta
-- Rollback: 172_copia_catalogo_prova_ROLLBACK.sql

create table if not exists public.catalogo_copia_giri (
    id bigserial primary key,
    richiesta bigint,                 -- id della richiesta pg_net
    creato_il timestamptz not null default now(),
    caricato_il timestamptz,
    generato_dal_catalogo text,
    esito jsonb
);
alter table public.catalogo_copia_giri enable row level security;   -- nessuna policy: solo SQL Editor

create table if not exists public.catalogo_copia_prova_carte (
    sigla text not null, numero integer not null, variante text not null,
    nome text, rarita text, codice text, cardmarket_id bigint, cardmarket_url text, immagine text,
    tag text[], aggiornato_il timestamptz, eliminata boolean not null default false,
    primary key (sigla, numero, variante)
);
alter table public.catalogo_copia_prova_carte enable row level security;

create table if not exists public.catalogo_copia_prova_set (
    sigla text primary key, tcgdex_id text, nome text, carte_base integer, carte_totali integer,
    data_uscita date, lingua text, aggiornato_il timestamptz
);
alter table public.catalogo_copia_prova_set enable row level security;

create or replace function public.catalogo_copia_scarica()
returns bigint
language plpgsql
set search_path = public
as $$
declare g bigint;
begin
    insert into public.catalogo_copia_giri (richiesta)
    values (net.http_get('https://bindexxx.github.io/bindex/ricerca/bindex-copia.json',
                         timeout_milliseconds := 120000))
    returning id into g;
    return g;
end;
$$;

create or replace function public.catalogo_copia_confronta(p_giro bigint default null)
returns table (voce text, quante bigint)
language plpgsql
set search_path = public
as $$
declare
    g public.catalogo_copia_giri;
    r record;
    dati jsonb;
begin
    select * into g from public.catalogo_copia_giri
     where id = coalesce(p_giro, (select max(id) from public.catalogo_copia_giri));
    if g.id is null then raise exception 'Nessun giro: lancia prima select public.catalogo_copia_scarica();'; end if;
    select status_code, content, timed_out, error_msg into r from net._http_response where id = g.richiesta;
    if not found then raise exception 'Il file non è ancora arrivato: riprova tra qualche secondo.'; end if;
    if r.status_code is distinct from 200 then
        raise exception 'Scaricamento non riuscito: HTTP % % %', r.status_code, coalesce(r.error_msg, ''), case when r.timed_out then '(tempo scaduto)' else '' end;
    end if;
    dati := r.content::jsonb;
    if dati->>'contract' is distinct from 'bindex-v1' then raise exception 'Contratto inatteso: %', dati->>'contract'; end if;

    truncate public.catalogo_copia_prova_carte, public.catalogo_copia_prova_set;
    insert into public.catalogo_copia_prova_set
    select x.sigla, x.tcgdex_id, x.nome, x.carte_base, x.carte_totali, x.data_uscita, x.lingua, x.aggiornato_il
      from jsonb_to_recordset(dati->'set_espansioni') as x(sigla text, tcgdex_id text, nome text, carte_base integer,
           carte_totali integer, data_uscita date, lingua text, aggiornato_il timestamptz);
    insert into public.catalogo_copia_prova_carte
    select x.sigla, x.numero, x.variante, x.nome, x.rarita, x.codice, x.cardmarket_id, x.cardmarket_url, x.immagine,
           x.tag, x.aggiornato_il, coalesce(x.eliminata, false)
      from jsonb_to_recordset(dati->'set_carte') as x(sigla text, numero integer, variante text, nome text, rarita text,
           codice text, cardmarket_id bigint, cardmarket_url text, immagine text, tag text[], aggiornato_il timestamptz,
           eliminata boolean);

    update public.catalogo_copia_giri
       set caricato_il = now(), generato_dal_catalogo = dati->>'generated',
           esito = (select jsonb_object_agg(d.tipo, d.n) from (select tipo, count(*) n from public.catalogo_copia_differenze group by tipo) d)
     where id = g.id;

    return query
        select 'carte nel catalogo'::text, count(*)::bigint from public.catalogo_copia_prova_carte
        union all select 'espansioni nel catalogo', count(*) from public.catalogo_copia_prova_set
        union all select tipo, count(*) from public.catalogo_copia_differenze group by tipo
        order by 1;
end;
$$;

-- Differenze tra la prova e Bindex, una riga per carta. Tipi:
--   nuova            nel catalogo, non in Bindex
--   tolta_dal_catalogo  il catalogo la segna eliminata (in Bindex c'è): chi ce l'ha si guarda prima della copia vera
--   solo_in_bindex   in Bindex, non nel catalogo
--   nome / codice / cardmarket_id / cardmarket_url / rarita: campo diverso (vuoto in Bindex = "aggiunge")
create or replace view public.catalogo_copia_differenze as
with b as (select * from public.set_carte),
     c as (select * from public.catalogo_copia_prova_carte)
select 'nuova'::text as tipo, c.sigla, c.numero, c.variante, null::text as in_bindex, c.nome as nel_catalogo
  from c left join b using (sigla, numero, variante) where b.sigla is null and not c.eliminata
union all
select 'tolta_dal_catalogo', c.sigla, c.numero, c.variante, b.nome, null
  from c join b using (sigla, numero, variante) where c.eliminata
union all
select 'solo_in_bindex', b.sigla, b.numero, b.variante, b.nome, null
  from b left join c using (sigla, numero, variante) where c.sigla is null
union all
select case when b.nome is null then 'nome (aggiunge)' else 'nome' end, c.sigla, c.numero, c.variante, b.nome, c.nome
  from c join b using (sigla, numero, variante) where not c.eliminata and c.nome is not null and c.nome is distinct from b.nome
union all
select case when b.codice is null then 'codice (aggiunge)' else 'codice' end, c.sigla, c.numero, c.variante, b.codice, c.codice
  from c join b using (sigla, numero, variante) where not c.eliminata and c.codice is not null and c.codice is distinct from b.codice
union all
select case when b.cardmarket_id is null then 'cardmarket_id (aggiunge)' else 'cardmarket_id' end, c.sigla, c.numero, c.variante,
       b.cardmarket_id::text, c.cardmarket_id::text
  from c join b using (sigla, numero, variante) where not c.eliminata and c.cardmarket_id is not null and c.cardmarket_id is distinct from b.cardmarket_id
union all
select case when b.cardmarket_url is null then 'cardmarket_url (aggiunge)' else 'cardmarket_url' end, c.sigla, c.numero, c.variante,
       b.cardmarket_url, c.cardmarket_url
  from c join b using (sigla, numero, variante) where not c.eliminata and c.cardmarket_url is not null and c.cardmarket_url is distinct from b.cardmarket_url
union all
select case when b.rarita is null then 'rarita (aggiunge)' else 'rarita' end, c.sigla, c.numero, c.variante, b.rarita, c.rarita
  from c join b using (sigla, numero, variante) where not c.eliminata and c.rarita is not null and c.rarita is distinct from b.rarita;

-- solo dal SQL Editor (postgres): niente accesso dal sito
revoke all on public.catalogo_copia_giri, public.catalogo_copia_prova_carte, public.catalogo_copia_prova_set,
              public.catalogo_copia_differenze from anon, authenticated;
revoke all on function public.catalogo_copia_scarica() from public, anon, authenticated;
revoke all on function public.catalogo_copia_confronta(bigint) from public, anon, authenticated;
