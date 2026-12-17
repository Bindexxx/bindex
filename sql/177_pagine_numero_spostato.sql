-- 177 — Fase 6 (17/12/2026): 11 pagine Cardmarket che il catalogo non poteva imparare da solo perché
-- Cardmarket le chiama con un numero diverso da quello stampato sulla carta (Raikou V BRS 048 ha la
-- pagina "Raikou-V-BRS047"). Le carte del gruppo hanno il codice GIUSTO: non si toccano.
-- Verificato il 17/12/2026 col Chrome di Claudio: ogni pagina aperta mostra il codice della carta
-- ("Raikou V (BRS 048)") e la foto del prodotto col numero che Bindex ha già per quella carta.
-- Entra la pagina solo dove la carta di Bindex con QUEL numero di prodotto non ha ancora una pagina.
-- Rollback: 177_pagine_numero_spostato_ROLLBACK.sql (toglie solo le pagine messe da qui).

begin;

create table if not exists public.pulizia_pagine_177 (
    sigla text not null, numero integer not null, variante text not null,
    pagina text not null,
    messa_il timestamptz not null default now(),
    primary key (sigla, numero, variante)
);
alter table public.pulizia_pagine_177 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_pagine_177 from anon, authenticated;

with verificate (cardmarket_id, pagina) as (values
  (835966, 'Black-Bolt/Zekrom-ex-V1-BLK033'),              -- Zekrom ex BLK 034
  (608498, 'Brilliant-Stars/Raikou-V-BRS047'),             -- Raikou V BRS 048
  (608499, 'Brilliant-Stars/Shinx-BRS048'),                -- Shinx BRS 049
  (608502, 'Brilliant-Stars/Pachirisu-BRS051'),            -- Pachirisu BRS 052
  (608503, 'Brilliant-Stars/Clefairy-BRS052'),             -- Clefairy BRS 053
  (886486, 'Chaos-Rising/Sliggoo-V2-CRI094'),              -- Sliggoo CRI 095
  (918974, 'Delta-Reign/Bubbly-W-Energy-DLR133'),          -- Energia [W] Frizzante DLR 132
  (725294, 'Obsidian-Flames/Charizard-ex-V2-OBF214'),      -- Charizard ex OBF 215
  (665250, 'Pokemon-GO/Blastoise-PGO015'),                 -- Blastoise PGO 017
  (836655, 'SV-Black-Star-Promos/Thundurus-V1-SVP208'),    -- Thundurus SVP 209
  (836656, 'SV-Black-Star-Promos/Tornadus-V1-SVP209')      -- Tornadus SVP 210
), cambiate as (
    update public.set_carte s
       set cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina,
           aggiornato_il = now()
      from verificate v
     where s.cardmarket_id = v.cardmarket_id and s.codice is null and s.cardmarket_url is null
       and not exists (select 1 from public.set_carte x
                       where x.cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina)
    returning s.sigla, s.numero, s.variante, s.cardmarket_url
)
insert into public.pulizia_pagine_177 (sigla, numero, variante, pagina)
select sigla, numero, variante, cardmarket_url from cambiate
on conflict do nothing;

commit;

-- Controllo (non cambia niente): le righe del catalogo che hanno preso la pagina
select sigla, numero, variante, pagina from public.pulizia_pagine_177 order by sigla, numero, variante;
