-- sql/167 — 29/11/2026 — Carte con link di ricerca Cardmarket (115, tutte di Claudio, importate il 22/08)
-- Il link era una ricerca (/Products/Search?searchString=...): il controllo prezzi leggeva una pagina di risultati
-- e il prezzo poteva essere quello di un'altra carta.
--   1. catalogo: link della pagina giusta (letto da Cardmarket il 28-29/11 aprendo idProduct) per 42 prodotti
--      che avevano solo il numero di prodotto;
--   2. tutte le 115 tornano "da controllare" (ultimo_controllo = null): le altre (xBLK, xWHT, PPS6…, SSP 037/235
--      con due prodotti, i 19 prodotti non letti per il limite di Cardmarket) le sistema l'estensione al controllo,
--      che dalla 5.80 apre la ricerca, trova la pagina della carta e salva quel link;
--   3. carte: le carte "SIGLA NUMERO" che nel catalogo hanno un solo prodotto con link (45 prodotti) passano al
--      link della pagina, con lingua e condizione come li costruisce l'estensione (costruisciUrlFiltrato).
-- Solo UPDATE di dati. Annullare: sql/167_ROLLBACK.sql.

begin;

-- 1. catalogo
with nuovi(cardmarket_id, url) as (values
    (715477, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldea-Evolved/Forretress-ex-V1-PAL005'),
    (715707, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldea-Evolved/Wo-Chien-ex-V2-PAL232'),
    (725290, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Obsidian-Flames/Eiscue-ex-V2-OBF210'),
    (740661, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paradox-Rift/Roaring-Moon-ex-V1-PAR124'),
    (751528, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldean-Fates/Forretress-ex-V1-PAF002'),
    (751613, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldean-Fates/Squawkabilly-ex-V1-PAF075'),
    (751765, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldean-Fates/Glimmora-ex-V1-PAF218'),
    (751772, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldean-Fates/Palafin-V2-PAF225'),
    (751774, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldean-Fates/Clive-V2-PAF227'),
    (751777, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldean-Fates/Paldean-Student-V3-PAF230'),
    (805406, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Hearthflame-Mask-Ogerpon-ex-V1-PRE017'),
    (805416, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Wellspring-Mask-Ogerpon-ex-V1-PRE027'),
    (805421, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Iron-Thorns-ex-PRE032'),
    (805430, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Sylveon-ex-V1-PRE041'),
    (805445, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Sandy-Shocks-ex-V1-PRE056'),
    (805466, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Snorlax-ex-PRE076'),
    (805483, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Noivern-ex-PRE091'),
    (805484, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Terapagos-ex-V1-PRE092'),
    (805527, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Prismatic-Evolutions/Atticus-V1-PRE133'),
    (817221, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Journey-Together/Mimikyu-ex-JTG069'),
    (817231, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Journey-Together/Mamoswine-ex-V1-JTG079'),
    (817263, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Journey-Together/Hops-Zacian-ex-V1-JTG111'),
    (817324, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Journey-Together/Volcanion-ex-V2-JTG171'),
    (817330, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Journey-Together/Salamence-ex-V2-JTG177'),
    (825913, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Destined-Rivals/Ethans-Ho-Oh-ex-V1-DRI039'),
    (825943, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Destined-Rivals/Electivire-ex-V1-DRI069'),
    (825975, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Destined-Rivals/Regirock-ex-V1-DRI101'),
    (826013, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Destined-Rivals/Arvens-Mabosstiff-ex-V1-DRI139'),
    (835996, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Black-Bolt/Meloetta-ex-V1-BLK044'),
    (835999, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Black-Bolt/Excadrill-ex-V1-BLK046'),
    (836235, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Black-Bolt/Genesect-ex-V2-BLK161'),
    (836236, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Black-Bolt/Fennel-V2-BLK162'),
    (857604, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Phantasmal-Flames/Rotom-ex-V1-PFL029'),
    (857645, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Phantasmal-Flames/Empoleon-ex-V1-PFL070'),
    (857671, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Phantasmal-Flames/Nymble-V2-PFL096'),
    (857686, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Phantasmal-Flames/Rotom-ex-V2-PFL111'),
    (869642, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Ascended-Heroes/Mega-Emboar-ex-V1-ASC031'),
    (869654, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Ascended-Heroes/Mega-Feraligatr-ex-V1-ASC043'),
    (869722, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Ascended-Heroes/Cynthias-Garchomp-ex-ASC111'),
    (869756, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Ascended-Heroes/Registeel-ex-ASC145'),
    (869773, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Ascended-Heroes/Team-Rockets-Kangaskhan-ex-ASC162'),
    (877471, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Perfect-Order/Mega-Skarmory-ex-V1-POR055')
)
update public.set_carte s
set cardmarket_url = n.url, aggiornato_il = now()
from nuovi n
where s.cardmarket_id = n.cardmarket_id and s.cardmarket_url is null;

-- 2. tutte da ricontrollare (prima di cambiare i link, finché si riconoscono)
update public.carte
set ultimo_controllo = null
where stato = 'collezione' and url like '%/Products/Search%';

-- 3. carte con un solo prodotto nel catalogo
with c as (
    select id, lingua, condizione, reverse_holo,
           upper(split_part(codice, ' ', 1)) s,
           nullif(regexp_replace(split_part(codice, ' ', 2), '\D', '', 'g'), '')::int n
    from public.carte
    where stato = 'collezione' and url like '%/Products/Search%'
      and cardinality(string_to_array(codice, ' ')) = 2
),
m as (
    select sc.sigla, sc.numero, min(sc.cardmarket_url) pagina
    from public.set_carte sc
    where sc.variante = 'normale' and sc.cardmarket_id is not null
      and exists (select 1 from c where c.s = sc.sigla and c.n = sc.numero)
    group by sc.sigla, sc.numero
    having count(*) = 1 and min(sc.cardmarket_url) like 'https://www.cardmarket.com/it/Pokemon/Products/Singles/%'
)
update public.carte k
set url = m.pagina
        || case upper(coalesce(c.lingua, ''))
               when 'IT' then '?language=5' when 'EN' then '?language=1' when 'JP' then '?language=7'
               when 'CHN' then '?language=6' when 'KOR' then '?language=10' else '?' end
        || case when upper(coalesce(c.lingua, '')) in ('IT', 'EN', 'JP', 'CHN', 'KOR') then '&' else '' end
        || 'minCondition=' || case upper(coalesce(c.condizione, 'NM'))
               when 'MT' then '1' when 'EX' then '3' when 'GD' then '4' when 'LP' then '5'
               when 'PL' then '6' when 'PO' then '7' else '2' end
        || case when c.reverse_holo then '&isReverseHolo=Y' else '' end
from c join m on m.sigla = c.s and m.numero = c.n
where k.id = c.id;

commit;
