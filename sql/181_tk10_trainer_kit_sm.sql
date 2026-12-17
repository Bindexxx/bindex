-- 181 — Sole e Luna Trainer Kit Lycanroc e Raichu di Alola (TK10A = mazzo Raichu di Alola, TK10L = mazzo
-- Lycanroc): numeri di prodotto e pagine Cardmarket giusti (17/12/2026, deciso con Claudio).
-- Letto il 17/12/2026 col Chrome di Claudio dall'elenco Cardmarket (SM-Trainer-Kit-Lycanroc-Alolan-Raichu):
-- 60 carte, "TK10 A01"…"TK10 A30" e "TK10 L01"…"TK10 L30", ognuna col suo numero di prodotto (più 2
-- Online Code Card, fuori). I nomi di Bindex combaciano numero per numero (A04 Stufful, L04 Trumbeak…).
-- Cosa era sbagliato (verificato sul DB il 17/12):
--   TK10A: 12 carte avevano come numero di prodotto quello della carta del mazzo Lycanroc con lo stesso
--          numero (es. Raichu di Alola A17 → 297248, che è l'Energia Combattimento L17); le altre 18 lo
--          stesso numero sbagliato segnato "dubbio". Tutti e 30 vengono sostituiti con quelli del mazzo A.
--   TK10L: 18 carte su 30, tutte col numero giusto ma segnato "dubbio": diventa il numero di prodotto.
--          Mancavano le 12 Energie Combattimento (L02, 03, 06-10, 17, 20, 24, 26, 28): entrano qui.
-- Tutte e 60 prendono la pagina Cardmarket. Ogni riga cambiata o aggiunta è scritta in pulizia_181:
-- il ROLLBACK rimette i valori di prima e toglie le 12 aggiunte.
-- Rollback: 181_tk10_trainer_kit_sm_ROLLBACK.sql.

begin;

do $$
begin
    if (select count(*) from public.set_carte where sigla = 'TK10A') <> 30
       or (select count(*) from public.set_carte where sigla = 'TK10L') <> 18 then
        raise exception 'TK10A/TK10L non sono come il 17/12 (30 e 18 righe): niente da fare';
    end if;
    if exists (select 1 from public.set_carte where cardmarket_id between 297262 and 297291) then
        raise exception 'Un numero di prodotto del mazzo A è già usato in Bindex: controllare';
    end if;
end $$;

create table if not exists public.pulizia_181 (
    sigla text not null, numero integer not null, variante text not null,
    azione text not null,                 -- 'corretta' oppure 'nuova'
    id_prima bigint, dubbio_prima bigint, url_prima text,
    primary key (sigla, numero, variante)
);
alter table public.pulizia_181 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_181 from anon, authenticated;

create temp table _tk10 (sigla text, numero integer, cardmarket_id bigint, slug text) on commit drop;
insert into _tk10 values
  ('TK10A', 1, 297262, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V1-TK10A01'),
  ('TK10A', 2, 297263, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V2-TK10A02'),
  ('TK10A', 3, 297264, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V3-TK10A03'),
  ('TK10A', 4, 297271, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Stufful-TK10A04'),
  ('TK10A', 5, 297265, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V4-TK10A05'),
  ('TK10A', 6, 297272, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Golbat-TK10A06'),
  ('TK10A', 7, 297266, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V5-TK10A07'),
  ('TK10A', 8, 297267, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V6-TK10A08'),
  ('TK10A', 9, 297268, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V7-TK10A09'),
  ('TK10A', 10, 297269, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V8-TK10A10'),
  ('TK10A', 11, 297273, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Zubat-TK10A11'),
  ('TK10A', 12, 297270, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lightning-Energy-V9-TK10A12'),
  ('TK10A', 13, 297274, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Spearow-TK10A13'),
  ('TK10A', 14, 297275, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Pikachu-V1-TK10A14'),
  ('TK10A', 15, 297277, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Potion-TK10A15'),
  ('TK10A', 16, 297278, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Grubbin-TK10A16'),
  ('TK10A', 17, 297279, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Alolan-Raichu-V1-TK10A17'),
  ('TK10A', 18, 297281, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Bewear-TK10A18'),
  ('TK10A', 19, 297282, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Hau-V3-TK10A19'),
  ('TK10A', 20, 297284, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Psychic-Energy-V1-TK10A20'),
  ('TK10A', 21, 297288, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Great-Ball-V3-TK10A21'),
  ('TK10A', 22, 297290, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Drowzee-TK10A22'),
  ('TK10A', 23, 297283, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Hau-V4-TK10A23'),
  ('TK10A', 24, 297285, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Psychic-Energy-V2-TK10A24'),
  ('TK10A', 25, 297289, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Great-Ball-V4-TK10A25'),
  ('TK10A', 26, 297291, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Togedemaru-TK10A26'),
  ('TK10A', 27, 297286, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Psychic-Energy-V3-TK10A27'),
  ('TK10A', 28, 297287, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Psychic-Energy-V4-TK10A28'),
  ('TK10A', 29, 297276, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Pikachu-V2-TK10A29'),
  ('TK10A', 30, 297280, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Alolan-Raichu-V2-TK10A30'),
  ('TK10L', 1, 297232, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Caterpie-TK10L01'),
  ('TK10L', 2, 297233, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V1-TK10L02'),
  ('TK10L', 3, 297234, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V2-TK10L03'),
  ('TK10L', 4, 297241, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Trumbeak-TK10L04'),
  ('TK10L', 5, 297235, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V3-TK10L05'),
  ('TK10L', 6, 297236, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V4-TK10L06'),
  ('TK10L', 7, 297237, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V5-TK10L07'),
  ('TK10L', 8, 297238, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V6-TK10L08'),
  ('TK10L', 9, 297239, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V7-TK10L09'),
  ('TK10L', 10, 297240, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V8-TK10L10'),
  ('TK10L', 11, 297242, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fletchling-TK10L11'),
  ('TK10L', 12, 297243, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Yungoos-TK10L12'),
  ('TK10L', 13, 297244, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fletchinder-TK10L13'),
  ('TK10L', 14, 297245, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Rockruff-V1-TK10L14'),
  ('TK10L', 15, 297246, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Pikipek-TK10L15'),
  ('TK10L', 16, 297247, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lycanroc-V1-TK10L16'),
  ('TK10L', 17, 297248, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V9-TK10L17'),
  ('TK10L', 18, 297253, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Makuhita-TK10L18'),
  ('TK10L', 19, 297254, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Hau-V1-TK10L19'),
  ('TK10L', 20, 297249, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V10-TK10L20'),
  ('TK10L', 21, 297255, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Great-Ball-V1-TK10L21'),
  ('TK10L', 22, 297256, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Toucannon-TK10L22'),
  ('TK10L', 23, 297257, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Hau-V2-TK10L23'),
  ('TK10L', 24, 297250, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V11-TK10L24'),
  ('TK10L', 25, 297258, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Great-Ball-V2-TK10L25'),
  ('TK10L', 26, 297251, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V12-TK10L26'),
  ('TK10L', 27, 297259, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Big-Malasada-TK10L27'),
  ('TK10L', 28, 297252, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Fighting-Energy-V13-TK10L28'),
  ('TK10L', 29, 297260, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Rockruff-V2-TK10L29'),
  ('TK10L', 30, 297261, 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu/Lycanroc-V2-TK10L30');

-- registro dei valori di prima
insert into public.pulizia_181 (sigla, numero, variante, azione, id_prima, dubbio_prima, url_prima)
select s.sigla, s.numero, s.variante, 'corretta', s.cardmarket_id, s.cardmarket_id_dubbio, s.cardmarket_url
from public.set_carte s join _tk10 t using (sigla, numero)
on conflict do nothing;

-- prima si liberano i numeri (nessuna carta deve avere per un attimo il numero di un'altra)
update public.set_carte s set cardmarket_id = null, cardmarket_id_dubbio = null
 where s.sigla in ('TK10A', 'TK10L');

update public.set_carte s
   set cardmarket_id = t.cardmarket_id,
       cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || t.slug,
       aggiornato_il = now()
  from _tk10 t
 where (s.sigla, s.numero) = (t.sigla, t.numero) and s.variante = 'normale';

-- le 12 Energie Combattimento che mancavano al mazzo Lycanroc
with nuove as (
    insert into public.set_carte (sigla, numero, variante, nome, rarita, cardmarket_id, cardmarket_url)
    select t.sigla, t.numero, 'normale', 'Energia Lotta', 'Common', t.cardmarket_id,
           'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || t.slug
      from _tk10 t
     where t.sigla = 'TK10L'
       and not exists (select 1 from public.set_carte s where (s.sigla, s.numero) = (t.sigla, t.numero))
    returning sigla, numero, variante
)
insert into public.pulizia_181 (sigla, numero, variante, azione)
select sigla, numero, variante, 'nuova' from nuove;

-- le vostre carte di questo kit portano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(split_part(c.url, '?', 1), '/', 8) = 'SM-Trainer-Kit-Lycanroc-Alolan-Raichu'
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 30 + 30 righe, tutte con numero di prodotto e pagina, nessun "dubbio"
select sigla, count(*) as righe, count(cardmarket_id) as con_prodotto, count(cardmarket_url) as con_pagina,
       count(cardmarket_id_dubbio) as dubbi, count(immagine) as con_foto
from public.set_carte where sigla in ('TK10A', 'TK10L') group by sigla order by sigla;
