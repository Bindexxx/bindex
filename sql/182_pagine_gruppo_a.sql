-- 182 — Fase 6, gruppo A (17/12/2026, deciso con Claudio): 109 pagine Cardmarket che le carte del
-- gruppo usano e che Bindex non conosceva, in espansioni che Bindex ha già con un'altra sigla
-- (Triumphant = TRI, SWSH Black Star Promos = SWSHP, McDonald's 25° = MCD21, Neo Genesis = N1, …).
-- Lette una per una il 17/12/2026 col Chrome di Claudio: per ognuna il numero di prodotto della pagina
-- Cardmarket è lo stesso che Bindex ha già su quella carta, e numero e nome combaciano.
-- Lasciate fuori, da vedere dopo: le pagine con -V1/-V2 nell'indirizzo (tranne McDonald's 25°, dove il
-- numero di prodotto combacia), quelle con codici da Prize Pack/Battle Academy/WCD, le 44 pagine il cui
-- numero di prodotto Bindex non ha su nessuna carta, e 2 pagine che non esistono più
-- (MEP-Black-Star-Promos/Miraidon-MEP082, Phantasmal-Flames-Additionals/Zacian-xPFL045).
-- Come la 178: la pagina entra solo sulle righe con quel numero di prodotto e quella sigla, senza pagina,
-- e solo se nessun'altra riga ha già quella pagina. Poi le carte del gruppo con queste pagine passano
-- dalla 137 (_catalogo_impara), che dà alle righe di Bindex la foto vera. Le carte del gruppo non cambiano.
-- Rollback: 182_pagine_gruppo_a_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_pagine_182 (
    sigla text not null, numero integer not null, variante text not null,
    pagina text not null,
    messa_il timestamptz not null default now(),
    primary key (sigla, numero, variante)
);
alter table public.pulizia_pagine_182 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_pagine_182 from anon, authenticated;

create temp table _v182 (cardmarket_id bigint, sigla text, pagina text) on commit drop;
insert into _v182 values
  (907949, '30C-CC', '30th-Celebration/Metagross-Delta-Species-30CDS-11'),
  (658879, 'ASR-TG', 'Astral-Radiance/Flapple-ASRTG02'),
  (658887, 'ASR-TG', 'Astral-Radiance/Galarian-Obstagoon-ASRTG10'),
  (658882, 'ASR-TG', 'Astral-Radiance/Gardevoir-ASRTG05'),
  (658880, 'ASR-TG', 'Astral-Radiance/Kingdra-ASRTG03'),
  (836474, 'BLK', 'Black-Bolt-Additionals/Ns-Plan-xBLK083'),
  (836477, 'BLK', 'Black-Bolt-Additionals/Prism-Energy-xBLK086'),
  (608742, 'BRS-TG', 'Brilliant-Stars/Houndoom-BRSTG10'),
  (608736, 'BRS-TG', 'Brilliant-Stars/Jolteon-BRSTG04'),
  (276230, 'RG', 'EX-FireRed-LeafGreen/Bulbasaur-FL54'),
  (276231, 'RG', 'EX-FireRed-LeafGreen/Bulbasaur-FL55'),
  (276208, 'RG', 'EX-FireRed-LeafGreen/Drowzee-FL32'),
  (276211, 'RG', 'EX-FireRed-LeafGreen/Ivysaur-FL35'),
  (276244, 'RG', 'EX-FireRed-LeafGreen/Magnemite-FL68'),
  (276252, 'RG', 'EX-FireRed-LeafGreen/Ponyta-FL76'),
  (276256, 'RG', 'EX-FireRed-LeafGreen/Slowpoke-FL80'),
  (277205, 'TK2M', 'EX-Trainer-Kit-2/Arcanine-TK2M1'),
  (277199, 'TK2M', 'EX-Trainer-Kit-2/Charmeleon-TK2M3'),
  (275763, 'TK1O', 'EX-Trainer-Kit/Pikachu-TK1Latios-6'),
  (670827, 'LOR-TG', 'Lost-Origin/Charizard-LORTG03'),
  (670829, 'LOR-TG', 'Lost-Origin/Snorlax-LORTG10'),
  (802828, 'MCD24', 'McDonalds-Collection-2024/Dragapult-M24006'),
  (802835, 'MCD24', 'McDonalds-Collection-2024/Eevee-M24013'),
  (802826, 'MCD24', 'McDonalds-Collection-2024/Jigglypuff-M24004'),
  (802824, 'MCD24', 'McDonalds-Collection-2024/Pikachu-M24002'),
  (538778, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Bulbasaur-V1'),
  (538783, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Bulbasaur-V2'),
  (538863, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Charmander-V2'),
  (538828, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Chespin-V1'),
  (538868, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Cyndaquil-V1'),
  (538848, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Grookey-V1'),
  (538963, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Mudkip-V2'),
  (538978, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Oshawott-V1'),
  (538973, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Piplup-V2'),
  (538998, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Popplio-V1'),
  (539008, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Sobble-V1'),
  (538898, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Tepig-V1'),
  (538948, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Totodile-V1'),
  (538798, 'MCD21', 'McDonalds-Collection-25th-Anniversary/Treecko-V1'),
  (274677, 'N4', 'Neo-Destiny/Light-Machamp-NDE25'),
  (274572, 'N2', 'Neo-Discovery/Pineco-NDI61'),
  (274577, 'N2', 'Neo-Discovery/Tyrogue-NDI66'),
  (274455, 'N1', 'Neo-Genesis/Chinchou-NG55'),
  (274422, 'N1', 'Neo-Genesis/Elekid-NG22'),
  (274462, 'N1', 'Neo-Genesis/Horsea-NG62'),
  (274509, 'N1', 'Neo-Genesis/Lightning-Energy-NG109'),
  (274511, 'N1', 'Neo-Genesis/Water-Energy-NG111'),
  (274628, 'N3', 'Neo-Revelation/Chinchou-NR42'),
  (274610, 'N3', 'Neo-Revelation/Sneasel-NR24'),
  (277425, 'P1', 'POP-Series-1/Larvitar-POP111'),
  (312548, 'SMP', 'SM-Black-Star-Promos/Decidueye-SMSM55'),
  (296831, 'SMP', 'SM-Black-Star-Promos/Rowlet-SMSM22'),
  (426041, 'SMP', 'SM-Black-Star-Promos/Venusaur-Snivy-GX-SM229'),
  (775958, 'SVP', 'SV-Black-Star-Promos/Gouging-Fire-ex-SVP'),
  (703194, 'SVP', 'SV-Black-Star-Promos/Varoom-SVPen026'),
  (530487, 'SWSHP', 'SWSH-Black-Star-Promos/Alakazam-V-SWSH083'),
  (505255, 'SWSHP', 'SWSH-Black-Star-Promos/Charizard-V-SWSH50'),
  (674369, 'SWSHP', 'SWSH-Black-Star-Promos/Charizard-VMAX-SWSH261'),
  (609467, 'SWSHP', 'SWSH-Black-Star-Promos/Cyndaquil-SWSH221'),
  (540626, 'SWSHP', 'SWSH-Black-Star-Promos/Dedenne'),
  (540656, 'SWSHP', 'SWSH-Black-Star-Promos/Eevee-VMAX'),
  (692427, 'SWSHP', 'SWSH-Black-Star-Promos/Galarian-Moltres-SWSH284'),
  (540621, 'SWSHP', 'SWSH-Black-Star-Promos/Galarian-Mr-Rime-SWSH079'),
  (692426, 'SWSHP', 'SWSH-Black-Star-Promos/Galarian-Zapdos-SWSH283'),
  (516349, 'SWSHP', 'SWSH-Black-Star-Promos/Grookey-SWSH70'),
  (650948, 'SWSHP', 'SWSH-Black-Star-Promos/Hisuian-Decidueye-V-SWSH238'),
  (650947, 'SWSHP', 'SWSH-Black-Star-Promos/Hisuian-Typhlosion-V-SWSH237'),
  (671762, 'SWSHP', 'SWSH-Black-Star-Promos/Hisuian-Zoroark-V-SWSH297'),
  (682976, 'SWSHP', 'SWSH-Black-Star-Promos/Inteleon-SWSH279'),
  (692433, 'SWSHP', 'SWSH-Black-Star-Promos/Lucario-VSTAR-SWSH291'),
  (461594, 'SWSHP', 'SWSH-Black-Star-Promos/Pikachu-SWSH20'),
  (681799, 'SWSHP', 'SWSH-Black-Star-Promos/Rapidash-SWSH270'),
  (674373, 'SWSHP', 'SWSH-Black-Star-Promos/Rotom-V-SWSH257'),
  (609466, 'SWSHP', 'SWSH-Black-Star-Promos/Rowlet-SWSH220'),
  (653694, 'SWSHP', 'SWSH-Black-Star-Promos/Spark-SWSH226'),
  (719675, 'SWSHP', 'SWSH-Black-Star-Promos/Unown-V-SWSH300'),
  (665989, 'SWSHP', 'SWSH-Black-Star-Promos/Weavile-SWSH246'),
  (682272, 'SIT-TG', 'Silver-Tempest/Passimian-SITTG08'),
  (274102, 'RO', 'Team-Rocket/Abra-TR49'),
  (274092, 'RO', 'Team-Rocket/Dark-Kadabra-TR39'),
  (274110, 'RO', 'Team-Rocket/Grimer-TR57'),
  (279544, 'TRI', 'Triumphant/Banette-TM14'),
  (279590, 'TRI', 'Triumphant/Cubone-TM60'),
  (279534, 'TRI', 'Triumphant/Drapion-TM4'),
  (279592, 'TRI', 'Triumphant/Dratini-TM62'),
  (279593, 'TRI', 'Triumphant/Gastly-TM63'),
  (279553, 'TRI', 'Triumphant/Grumpig-TM23'),
  (279565, 'TRI', 'Triumphant/Haunter-TM35'),
  (279566, 'TRI', 'Triumphant/Kangaskhan-TM36'),
  (279570, 'TRI', 'Triumphant/Machoke-TM40'),
  (279597, 'TRI', 'Triumphant/Machop-TM67'),
  (279574, 'TRI', 'Triumphant/Marowak-TM44'),
  (279536, 'TRI', 'Triumphant/Nidoking-TM6'),
  (279576, 'TRI', 'Triumphant/Nidorino-TM46'),
  (279601, 'TRI', 'Triumphant/Pidgey-TM71'),
  (279579, 'TRI', 'Triumphant/Porygon2-TM49'),
  (279560, 'TRI', 'Triumphant/Sharpedo-TM30'),
  (279605, 'TRI', 'Triumphant/Shuppet-TM75'),
  (279606, 'TRI', 'Triumphant/Skorupi-TM76'),
  (279607, 'TRI', 'Triumphant/Spoink-TM77'),
  (279581, 'TRI', 'Triumphant/Unown-TM51'),
  (279541, 'TRI', 'Triumphant/Venomoth-TM11'),
  (279613, 'TRI', 'Triumphant/Voltorb-TM83'),
  (279300, 'UND', 'Undaunted/Eevee-UD47'),
  (279301, 'UND', 'Undaunted/Eevee-UD48'),
  (279314, 'UND', 'Undaunted/Pikachu-UD61'),
  (279330, 'UND', 'Undaunted/Sages-Training-UD77'),
  (279274, 'UND', 'Undaunted/Skarmory-UD21'),
  (279262, 'UND', 'Undaunted/Togekiss-UD9');

with cambiate as (
    update public.set_carte s
       set cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina,
           aggiornato_il = now()
      from _v182 v
     where s.cardmarket_id = v.cardmarket_id and s.sigla = v.sigla and s.cardmarket_url is null
       and not exists (select 1 from public.set_carte x
                       where x.cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina)
    returning s.sigla, s.numero, s.variante, s.cardmarket_url
)
insert into public.pulizia_pagine_182 (sigla, numero, variante, pagina)
select sigla, numero, variante, cardmarket_url from cambiate
on conflict do nothing;

-- le carte del gruppo con queste pagine insegnano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(c.url, '?', 1) in (select distinct pagina from public.pulizia_pagine_182)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): righe di Bindex che hanno preso una pagina, pagine, e di queste
-- righe quante hanno ora la foto
select count(*) as righe, count(distinct p.pagina) as pagine, count(s.immagine) as con_foto
from public.pulizia_pagine_182 p
join public.set_carte s using (sigla, numero, variante);
