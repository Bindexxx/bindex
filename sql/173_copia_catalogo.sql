-- 173 — Copia del catalogo in Bindex, quella vera (fase 5, 17/12/2026). Richiede sql/172.
-- Regole decise con Claudio il 17/12 guardando la prova (172):
--   COPIA   carte nuove (non segnate "eliminata"), con la loro foto; il codice solo nelle espansioni
--           dove Bindex usa già il codice (asiatiche, promo, masterset), mai nei set normali
--   RIEMPIE numero di prodotto, pagina Cardmarket e rarità SOLO dove in Bindex sono vuoti; il numero
--           di prodotto non si riempie dove Bindex ne ha uno segnato dubbio (cardmarket_id_dubbio, sql/138)
--   MAI     nome, codice o foto di una carta che Bindex ha già; nessuna carta tolta (le "eliminate" e le
--           "solo in Bindex" restano, si vedono nella vista di 172)
-- Ogni modifica è scritta in catalogo_copia_registro: il ROLLBACK la annulla.
-- Ogni notte (pg_cron, ora UTC): 04:30 chiede il file, 04:45 copia. Se il catalogo non è cambiato
-- dall'ultima copia non fa niente.
-- Prima volta, a mano (SQL Editor):
--   select public.catalogo_copia_scarica();
--   -- dopo una decina di secondi:
--   select * from public.catalogo_copia_applica();

alter table public.catalogo_copia_giri add column if not exists applicato_il timestamptz;
alter table public.catalogo_copia_giri add column if not exists esito_copia jsonb;

create table if not exists public.catalogo_copia_registro (
    id bigserial primary key,
    giro bigint not null references public.catalogo_copia_giri(id),
    sigla text not null, numero integer not null, variante text not null,
    azione text not null,             -- 'nuova' oppure 'riempie'
    prima jsonb,                      -- per 'riempie': i valori di prima (tutti vuoti)
    creato_il timestamptz not null default now()
);
alter table public.catalogo_copia_registro enable row level security;   -- solo SQL Editor

create or replace function public.catalogo_copia_applica(p_giro bigint default null)
returns table (voce text, quante bigint)
language plpgsql
set search_path = public
as $$
declare
    g public.catalogo_copia_giri;
    gia text;
    n_nuove bigint; n_id bigint; n_url bigint; n_rar bigint;
begin
    -- carica il file nella prova (stesse verifiche di 172)
    perform * from public.catalogo_copia_confronta(p_giro);
    select * into g from public.catalogo_copia_giri
     where id = coalesce(p_giro, (select max(id) from public.catalogo_copia_giri));

    select generato_dal_catalogo into gia from public.catalogo_copia_giri
     where applicato_il is not null order by applicato_il desc limit 1;
    if gia is not distinct from g.generato_dal_catalogo then
        update public.catalogo_copia_giri set applicato_il = now(), esito_copia = '{"niente_di_nuovo": true}' where id = g.id;
        return query select 'niente di nuovo dal catalogo'::text, 0::bigint;
        return;
    end if;

    -- 1. carte nuove
    with nuove as (
        insert into public.set_carte (sigla, numero, variante, nome, rarita, immagine, aggiornato_il, cardmarket_id, cardmarket_url, codice)
        select c.sigla, c.numero, c.variante, c.nome, c.rarita, c.immagine, now(), c.cardmarket_id,
               case when c.cardmarket_url ~ '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/[^[:space:]"<>'']+$' then c.cardmarket_url end,
               case when exists (select 1 from public.set_carte x where x.sigla = c.sigla and x.codice is not null)
                     and c.codice ~ '^[A-Z0-9][A-Z0-9.-]*( [A-Z0-9]+)?$' then c.codice end
          from public.catalogo_copia_prova_carte c
         where not c.eliminata and c.numero > 0 and nullif(trim(c.nome), '') is not null
           and exists (select 1 from public.set_espansioni e where e.sigla = c.sigla)
           and not exists (select 1 from public.set_carte b where (b.sigla, b.numero, b.variante) = (c.sigla, c.numero, c.variante))
        on conflict (sigla, numero, variante) do nothing
        returning sigla, numero, variante
    )
    insert into public.catalogo_copia_registro (giro, sigla, numero, variante, azione)
    select g.id, sigla, numero, variante, 'nuova' from nuove;
    get diagnostics n_nuove = row_count;

    -- 2. riempie solo i campi vuoti
    with da_riempire as (
        select b.sigla, b.numero, b.variante,
               case when b.cardmarket_id is null and b.cardmarket_id_dubbio is null then c.cardmarket_id end as id_nuovo,
               case when b.cardmarket_url is null
                     and c.cardmarket_url ~ '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/[^[:space:]"<>'']+$' then c.cardmarket_url end as url_nuovo,
               case when b.rarita is null then nullif(trim(c.rarita), '') end as rarita_nuova
          from public.set_carte b
          join public.catalogo_copia_prova_carte c using (sigla, numero, variante)
         where not c.eliminata
           and not exists (select 1 from public.catalogo_copia_registro r
                            where r.giro = g.id and (r.sigla, r.numero, r.variante) = (b.sigla, b.numero, b.variante))
    ), cambiate as (
        update public.set_carte b
           set cardmarket_id = coalesce(d.id_nuovo, b.cardmarket_id),
               cardmarket_url = coalesce(d.url_nuovo, b.cardmarket_url),
               rarita = coalesce(d.rarita_nuova, b.rarita),
               aggiornato_il = now()
          from da_riempire d
         where (b.sigla, b.numero, b.variante) = (d.sigla, d.numero, d.variante)
           and (d.id_nuovo is not null or d.url_nuovo is not null or d.rarita_nuova is not null)
        returning b.sigla, b.numero, b.variante,
                  (d.id_nuovo is not null) as con_id, (d.url_nuovo is not null) as con_url, (d.rarita_nuova is not null) as con_rar
    ), registrate as (
        insert into public.catalogo_copia_registro (giro, sigla, numero, variante, azione, prima)
        select g.id, sigla, numero, variante, 'riempie',
               jsonb_strip_nulls(jsonb_build_object('cardmarket_id', case when con_id then 'vuoto' end,
                                                    'cardmarket_url', case when con_url then 'vuoto' end,
                                                    'rarita', case when con_rar then 'vuoto' end))
          from cambiate
        returning 1
    )
    select count(*) filter (where con_id), count(*) filter (where con_url), count(*) filter (where con_rar)
      into n_id, n_url, n_rar from cambiate;

    update public.catalogo_copia_giri
       set applicato_il = now(),
           esito_copia = jsonb_build_object('nuove', n_nuove, 'numeri_di_prodotto', n_id, 'pagine', n_url, 'rarita', n_rar)
     where id = g.id;

    return query
        select 'carte nuove'::text, n_nuove
        union all select 'numeri di prodotto aggiunti', n_id
        union all select 'pagine Cardmarket aggiunte', n_url
        union all select 'rarità aggiunte', n_rar;
end;
$$;

revoke all on public.catalogo_copia_registro from anon, authenticated;
revoke all on function public.catalogo_copia_applica(bigint) from public, anon, authenticated;

-- ogni notte (UTC): il sito si ripubblica alle 03:41 se il catalogo è cambiato
select cron.schedule('catalogo-copia-scarica', '30 4 * * *', $c$select public.catalogo_copia_scarica()$c$);
select cron.schedule('catalogo-copia-applica', '45 4 * * *', $c$select public.catalogo_copia_applica()$c$);
