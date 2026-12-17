-- 176 — Fase 6 (17/12/2026): Bindex impara le pagine Cardmarket dalle carte del gruppo inserite prima
-- della regola della 137 (deciso con Claudio il 17/12, gruppo "A").
-- Perché: la 137 fa imparare al catalogo il link di una carta solo quando la carta viene salvata
-- (trigger trg_carte_insegna_al_catalogo). Le carte inserite prima e mai più toccate non l'hanno mai
-- fatto: il 17/12 ci sono 773 carte con una pagina che il catalogo non conosce, e per circa 150 di
-- loro la carta di Bindex esiste ma è senza pagina (es. Axew UNM 154).
-- Cosa fa: passa queste carte alla stessa funzione della 137 (public._catalogo_impara), senza regole
-- nuove. Quindi una pagina entra solo con una prova: il codice della carta nell'indirizzo (Axew-UNM154
-- per "UNM 154") e niente segno di versione (-V1-, -V2-), oppure la foto salvata della carta che
-- corrisponde al numero di prodotto. Mai nelle espansioni con la x, mai per le lingue asiatiche.
-- Le pagine "vecchie" senza codice (Fusion-Strike/Absol) restano fuori: senza prova non si decide.
-- Le carte del gruppo NON cambiano: cambia solo il catalogo (set_carte: pagina e miniatura).
-- Prima di cambiare salva pagina e miniatura di tutto il catalogo: il ROLLBACK le rimette.
-- Rollback: 176_catalogo_impara_dalle_carte_vecchie_ROLLBACK.sql.

begin;

do $$
begin
    if to_regprocedure('public._catalogo_impara(text, text, text, text)') is null then
        raise exception 'Prima va eseguita sql/137_catalogo_impara_dalle_carte.sql';
    end if;
    if to_regclass('public.set_carte_prima_176') is not null then
        raise exception 'La 176 è già stata eseguita (c''è set_carte_prima_176): niente da fare';
    end if;
end $$;

create table public.set_carte_prima_176 as
select sigla, numero, variante, cardmarket_url, immagine from public.set_carte;
alter table public.set_carte_prima_176 add primary key (sigla, numero, variante);
alter table public.set_carte_prima_176 enable row level security;   -- solo SQL Editor
revoke all on public.set_carte_prima_176 from anon, authenticated;

do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where c.url ~* '^https://www\.cardmarket\.com/[a-z]{2}/Pokemon/Products/Singles/'
               and not exists (select 1 from public.set_carte s
                               where s.cardmarket_url = regexp_replace(split_part(c.url, '?', 1),
                                     '^https://www\.cardmarket\.com/[a-z]{2}/', 'https://www.cardmarket.com/it/'))
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): quante carte del catalogo hanno preso una pagina o una miniatura
select count(*) filter (where p.cardmarket_url is null and s.cardmarket_url is not null) as pagine_imparate,
       count(*) filter (where p.cardmarket_url is not null and s.cardmarket_url is null) as pagine_tolte,
       count(*) filter (where p.cardmarket_url is not null and s.cardmarket_url is not null
                          and p.cardmarket_url <> s.cardmarket_url) as pagine_cambiate,
       count(*) filter (where p.immagine is distinct from s.immagine) as miniature_cambiate
from public.set_carte s join public.set_carte_prima_176 p using (sigla, numero, variante);
