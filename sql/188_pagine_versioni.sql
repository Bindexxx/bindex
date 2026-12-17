-- 188 — Fase 6, versioni (18/12/2026, deciso con Claudio): 26 pagine Cardmarket "-V1/-V2…" che le carte
-- del gruppo usano e Bindex non conosceva. Lette una per una il 18/12/2026 col Chrome di Claudio: per ognuna
-- il numero di prodotto della pagina è già su una carta di Bindex con quella sigla (stessa regola della 182):
-- la pagina va su quella carta, e quindi sulla versione giusta (es. Pikachu V4 SWSH234 → SWSHP 234
-- holo-cosmos, Eiscue ex V4 → OBF 42 normale-snowflake, Dark Sylveon V → SWSHP 134 normale-25th-celebration).
-- Lasciate fuori, da vedere dopo: 28 pagine il cui numero di prodotto Bindex non ha su nessuna carta.
-- Come la 178/182: la pagina entra solo sulle righe con quel numero di prodotto e quella sigla, senza pagina,
-- e solo se nessun'altra riga ha già quella pagina. Poi le carte del gruppo con queste pagine passano dalla
-- 137 (_catalogo_impara), che dà alle righe di Bindex la foto vera. Le carte del gruppo non cambiano.
-- Rollback: 188_pagine_versioni_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_pagine_188 (
    sigla text not null, numero integer not null, variante text not null,
    pagina text not null,
    messa_il timestamptz not null default now(),
    primary key (sigla, numero, variante)
);
alter table public.pulizia_pagine_188 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_pagine_188 from anon, authenticated;

create temp table _v188 (cardmarket_id bigint, sigla text, pagina text) on commit drop;
insert into _v188 values
  (869769, 'ASC', 'Ascended-Heroes/Dreepy-V1-ASC158'),
  (608739, 'BRS-TG', 'Brilliant-Stars/Dedenne-V2-BRSTG07'),
  (279735, 'COL', 'Call-of-Legends/Psychic-Energy-V1-CL92'),
  (691901, 'CRZ-GG', 'Crown-Zenith/Ditto-V2-CRZGG22'),
  (674227, 'LOR-TG', 'Lost-Origin/Banette-V2-LORTG07'),
  (674229, 'LOR-TG', 'Lost-Origin/Spiritomb-V2-LORTG09'),
  (785464, 'OBF', 'Obsidian-Flames/Eiscue-ex-V4-OBF042'),
  (748124, 'PAR', 'Paradox-Rift/Iron-Moth-V5-PAR028'),
  (372210, 'SMP', 'SM-Black-Star-Promos/Detective-Pikachu-V1-SM190'),
  (576733, 'SWSHP', 'SWSH-Black-Star-Promos/Dark-Sylveon-V-V1-SWSH134'),
  (665992, 'SWSHP', 'SWSH-Black-Star-Promos/Infernape-V-V1-SWSH'),
  (450618, 'SWSHP', 'SWSH-Black-Star-Promos/Inteleon-V-V1-SWSH016'),
  (665982, 'SWSHP', 'SWSH-Black-Star-Promos/Mewtwo-V-V2-SWSH229'),
  (651353, 'SWSHP', 'SWSH-Black-Star-Promos/Morpeko-V-UNION-V1-SWSH215'),
  (651354, 'SWSHP', 'SWSH-Black-Star-Promos/Morpeko-V-UNION-V2-SWSH216'),
  (651355, 'SWSHP', 'SWSH-Black-Star-Promos/Morpeko-V-UNION-V3-SWSH217'),
  (651356, 'SWSHP', 'SWSH-Black-Star-Promos/Morpeko-V-UNION-V4-SWSH218'),
  (540616, 'SWSHP', 'SWSH-Black-Star-Promos/Pikachu-V-V1-SWSH061'),
  (604984, 'SWSHP', 'SWSH-Black-Star-Promos/Pikachu-V-V6-SWSH198'),
  (653698, 'SWSHP', 'SWSH-Black-Star-Promos/Pikachu-V4-SWSH234'),
  (669623, 'SWSHP', 'SWSH-Black-Star-Promos/Virizion-V-V1-SWSH295'),
  (465534, 'SWSHP', 'SWSH-Black-Star-Promos/Zamazenta-V-V1-SWSH019'),
  (682983, 'SWSHP', 'SWSH-Black-Star-Promos/Zamazenta-V-V3-SWSH293'),
  (682275, 'SIT-TG', 'Silver-Tempest/Altaria-V2-SITTG11'),
  (682269, 'SIT-TG', 'Silver-Tempest/Gardevoir-V2-SITTG05'),
  (682268, 'SIT-TG', 'Silver-Tempest/Jynx-V2-SITTG04');

with cambiate as (
    update public.set_carte s
       set cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina,
           aggiornato_il = now()
      from _v188 v
     where s.cardmarket_id = v.cardmarket_id and s.sigla = v.sigla and s.cardmarket_url is null
       and not exists (select 1 from public.set_carte x
                       where x.cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina)
    returning s.sigla, s.numero, s.variante, s.cardmarket_url
)
insert into public.pulizia_pagine_188 (sigla, numero, variante, pagina)
select sigla, numero, variante, cardmarket_url from cambiate
on conflict do nothing;

-- le carte del gruppo con queste pagine insegnano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(c.url, '?', 1) in (select distinct pagina from public.pulizia_pagine_188)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): righe di Bindex che hanno preso una pagina, pagine, e di queste
-- righe quante hanno ora la foto
select count(*) as righe, count(distinct p.pagina) as pagine, count(s.immagine) as con_foto
from public.pulizia_pagine_188 p
join public.set_carte s using (sigla, numero, variante);
