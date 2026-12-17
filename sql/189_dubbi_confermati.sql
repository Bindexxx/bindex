-- 189 — Fase 6, versioni (18/12/2026, deciso con Claudio): 3 carte di Bindex il cui numero di prodotto
-- "dubbio" è proprio quello della pagina Cardmarket "-V" usata dal gruppo, letta il 18/12/2026 col Chrome di
-- Claudio (numero e nome combaciano): Ho-Oh GX SMP 57 (301978), Meowth TK4R 4 (279113), Pikachu TK4R 16
-- (279103). Il dubbio diventa il numero di prodotto e la riga prende la pagina. Stesse regole della 183:
-- ogni riga cambiata è scritta in pulizia_189 con i valori di prima. Rollback: 189_dubbi_confermati_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_189 (
    sigla text not null, numero integer not null, variante text not null,
    id_prima bigint, dubbio_prima bigint, url_prima text,
    primary key (sigla, numero, variante)
);
alter table public.pulizia_189 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_189 from anon, authenticated;

create temp table _v189 (sigla text, numero integer, variante text, nome text, cardmarket_id bigint, pagina text) on commit drop;
insert into _v189 values
  ('SMP', 57, 'normale', 'Ho-Oh GX', 301978, 'SM-Black-Star-Promos/Ho-Oh-GX-V1-SM57'),
  ('TK4R', 4, 'normale', 'Meowth', 279113, 'HS-Trainer-Kit/Meowth-V1-TK4yellow-4'),
  ('TK4R', 16, 'normale', 'Pikachu', 279103, 'HS-Trainer-Kit/Pikachu-V2-TK4R16');

create temp table _r189 on commit drop as
select s.sigla, s.numero, s.variante, v.cardmarket_id, v.pagina
  from public.set_carte s
  join _v189 v on (s.sigla, s.numero, s.variante) = (v.sigla, v.numero, v.variante) and s.nome = v.nome
 where s.cardmarket_id is null and s.cardmarket_id_dubbio = v.cardmarket_id;

do $$
begin
    if (select count(*) from _r189) <> 3 then
        raise exception 'Righe trovate: % invece di 3 — i dati non sono più come il 17/12, niente da fare',
            (select count(*) from _r189);
    end if;
end $$;

insert into public.pulizia_189 (sigla, numero, variante, id_prima, dubbio_prima, url_prima)
select s.sigla, s.numero, s.variante, s.cardmarket_id, s.cardmarket_id_dubbio, s.cardmarket_url
  from public.set_carte s join _r189 r using (sigla, numero, variante)
on conflict do nothing;

update public.set_carte s
   set cardmarket_id = r.cardmarket_id,
       cardmarket_id_dubbio = null,
       cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || r.pagina,
       aggiornato_il = now()
  from _r189 r
 where (s.sigla, s.numero, s.variante) = (r.sigla, r.numero, r.variante);

-- le carte del gruppo con queste pagine insegnano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(c.url, '?', 1) in (select distinct 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || pagina from _r189)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 3 righe cambiate, 3 pagine, 0 dubbi, e quante hanno la foto
select count(*) as righe, count(distinct s.cardmarket_url) as pagine,
       count(s.cardmarket_id_dubbio) as dubbi, count(s.immagine) as con_foto
from public.pulizia_189 p join public.set_carte s using (sigla, numero, variante);
