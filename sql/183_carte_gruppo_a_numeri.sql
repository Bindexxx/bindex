-- 183 — Fase 6, gruppo A, seconda parte (17/12/2026, deciso con Claudio): 21 carte (37 righe) di Bindex prendono
-- numero di prodotto e pagina Cardmarket letti il 17/12/2026 col Chrome di Claudio (numero e nome sulla
-- pagina combaciano con la carta di Bindex).
--   - "dubbio" giusto, confermato: Celebi e Machamp (TRI), Croconaw (N1), Litten e Turtwig (MCD21 normale)
--   - "dubbio" sbagliato, sostituito: Espeon (N2 20), Scorbunny e Snivy (MCD21 normale)
--   - nessun numero, riempito: Nidoran ♀/♂ (TRI), 8 carte di Fronte di Tempesta (SF), Ducklett (TK9S 24),
--     Sylveon (TK6S 15)
--   - corregge la 182 su Oshawott (MCD21 21): Bindex dava alla holo il numero della normale (538978),
--     così la 182 le ha messo la pagina V1. Ora normale = V1 (538978), holo = V2 (538983), come le altre
--     13 carte McDonald's 25° (holo = normale + 5).
-- Toccate solo le varianti normale, reverse, holo e normale-1st-edition (stesso prodotto su Cardmarket);
-- per MCD21 solo la variante indicata. Ogni riga cambiata è scritta in pulizia_183 con i valori di prima.
-- Rollback: 183_carte_gruppo_a_numeri_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_183 (
    sigla text not null, numero integer not null, variante text not null,
    id_prima bigint, dubbio_prima bigint, url_prima text,
    primary key (sigla, numero, variante)
);
alter table public.pulizia_183 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_183 from anon, authenticated;

create temp table _v183 (sigla text, numero integer, variante text, nome text, cardmarket_id bigint, pagina text) on commit drop;
insert into _v183 values
  ('TRI', 3, null, 'Celebi', 279533, 'Triumphant/Celebi-TM3'),
  ('TRI', 26, null, 'Machamp', 279556, 'Triumphant/Machamp-TM26'),
  ('TRI', 69, null, 'Nidoran ♀', 279599, 'Triumphant/Nidoran-F-TM69'),
  ('TRI', 70, null, 'Nidoran ♂', 279600, 'Triumphant/Nidoran-M-TM70'),
  ('N1', 31, null, 'Croconaw', 274431, 'Neo-Genesis/Croconaw-NG31'),
  ('N2', 20, null, 'Espeon', 274531, 'Neo-Discovery/Espeon-NDI20'),
  ('SF', 25, null, 'Scizor', 278323, 'Stormfront/Scizor-Lv47-STF25'),
  ('SF', 48, null, 'Sableye', 278346, 'Stormfront/Sableye-Lv31-STF48'),
  ('SF', 50, null, 'Shelgon', 278348, 'Stormfront/Shelgon-Lv35-STF50'),
  ('SF', 58, null, 'Drifloon', 278356, 'Stormfront/Drifloon-Lv15-STF58'),
  ('SF', 60, null, 'Duskull', 278358, 'Stormfront/Duskull-Lv10-STF60'),
  ('SF', 72, null, 'Roselia', 278370, 'Stormfront/Roselia-Lv27-STF72'),
  ('SF', 73, null, 'Skorupi', 278371, 'Stormfront/Skorupi-Lv11-STF73'),
  ('SF', 74, null, 'Snover', 278372, 'Stormfront/Snover-Lv17-STF74'),
  ('TK9S', 24, null, 'Ducklett', 290315, 'XY-Trainer-Kit-Pikachu-Libre-Suicune/Ducklett-TK9S-24'),
  ('TK6S', 15, null, 'Sylveon', 281622, 'XY-Trainer-Kit/Sylveon-TK615S'),
  ('MCD21', 4, 'normale-25th-celebration', 'Turtwig', 538808, 'McDonalds-Collection-25th-Anniversary/Turtwig-V1'),
  ('MCD21', 5, 'normale-25th-celebration', 'Snivy', 538818, 'McDonalds-Collection-25th-Anniversary/Snivy-V1'),
  ('MCD21', 15, 'normale-25th-celebration', 'Litten', 538918, 'McDonalds-Collection-25th-Anniversary/Litten-V1'),
  ('MCD21', 16, 'normale-25th-celebration', 'Scorbunny', 538928, 'McDonalds-Collection-25th-Anniversary/Scorbunny-V1'),
  ('MCD21', 21, 'normale-25th-celebration', 'Oshawott', 538978, 'McDonalds-Collection-25th-Anniversary/Oshawott-V1'),
  ('MCD21', 21, 'holo-25th-celebration', 'Oshawott', 538983, 'McDonalds-Collection-25th-Anniversary/Oshawott-V2');

create temp table _r183 on commit drop as
select s.sigla, s.numero, s.variante, v.cardmarket_id, v.pagina
  from public.set_carte s
  join _v183 v on (s.sigla, s.numero) = (v.sigla, v.numero) and s.nome = v.nome
 where (v.variante is null and s.variante in ('normale', 'reverse', 'holo', 'normale-1st-edition'))
    or s.variante = v.variante;

do $$
begin
    if (select count(*) from _r183) <> 37 then
        raise exception 'Righe trovate: % invece di 37 — i dati non sono più come il 17/12, niente da fare',
            (select count(*) from _r183);
    end if;
end $$;

insert into public.pulizia_183 (sigla, numero, variante, id_prima, dubbio_prima, url_prima)
select s.sigla, s.numero, s.variante, s.cardmarket_id, s.cardmarket_id_dubbio, s.cardmarket_url
  from public.set_carte s join _r183 r using (sigla, numero, variante)
on conflict do nothing;

update public.set_carte s
   set cardmarket_id = r.cardmarket_id,
       cardmarket_id_dubbio = null,
       cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || r.pagina,
       aggiornato_il = now()
  from _r183 r
 where (s.sigla, s.numero, s.variante) = (r.sigla, r.numero, r.variante);

-- le carte del gruppo con queste pagine insegnano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(c.url, '?', 1) in (select distinct 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || pagina from _r183)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 37 righe cambiate, 22 pagine, 0 dubbi, e quante hanno la foto
select count(*) as righe, count(distinct s.cardmarket_url) as pagine,
       count(s.cardmarket_id_dubbio) as dubbi, count(s.immagine) as con_foto
from public.pulizia_183 p join public.set_carte s using (sigla, numero, variante);
