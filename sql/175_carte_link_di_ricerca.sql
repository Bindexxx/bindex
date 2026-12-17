-- 175 — Fase 6 (17/12/2026): 6 carte del gruppo con un link di RICERCA Cardmarket al posto della
-- pagina della carta, corrette con la pagina giusta trovata in Bindex. Deciso con Claudio il 17/12
-- ("dammi un sql per aggiustarle").
-- Verificato sul DB il 17/12: le 32 carte con link di ricerca; per queste 6 Bindex ha una sola carta
-- possibile con il suo numero di prodotto Cardmarket. Le 5 pagine che Bindex conosceva solo col numero
-- di prodotto sono state aperte il 17/12 col Chrome di Claudio (…/Products?idProduct=N → pagina vera):
--   MEP 069 Chikorita       → MEP-Black-Star-Promos/Chikorita-MEP069 (già in Bindex)
--   SCR 118 Rotom Vortice   → 785972 → Stellar-Crown/Fan-Rotom-SCR118
--   SVP 026 Varoom          → 703194 → SV-Black-Star-Promos/Varoom-SVPen026
--   SVP 144 Vampeaguzze ex  → 775958 → SV-Black-Star-Promos/Gouging-Fire-ex-SVP (pagina "SVP 144")
--   xBLK 083 Piano di N (Poké Ball)     → 836474 → Black-Bolt-Additionals/Ns-Plan-xBLK083
--   xBLK 086 Energia Prisma (Poké Ball) → 836477 → Black-Bolt-Additionals/Prism-Energy-xBLK086
-- Tutte carte italiane: filtro lingua 5 e condizione 2, come gli altri link italiani del gruppo.
-- Le altre 26 restano com'erano: le xBLK/xWHT/xASC senza versione scritta (Poké Ball o Master Ball?)
-- e la SWSH 298 (promo che Bindex non ha) non si possono decidere dal database.
-- Si cambia solo se il link è ancora quello di ricerca di oggi. Rollback: 175_carte_link_di_ricerca_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_carte_175 (
    carta uuid primary key,
    url_prima text not null,
    url_dopo text not null,
    cambiato_il timestamptz not null default now()
);
alter table public.pulizia_carte_175 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_carte_175 from anon, authenticated;

with nuovi (carta, url_dopo) as (values
  ('8902a51f-8338-41c5-bb0b-829fda7ff7de'::uuid, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/MEP-Black-Star-Promos/Chikorita-MEP069?language=5&minCondition=2'),
  ('8d6081a5-eaa3-4dff-8cb7-e211036b3f11'::uuid, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Stellar-Crown/Fan-Rotom-SCR118?language=5&minCondition=2'),
  ('6d36b617-1221-407e-87df-1add903474e5'::uuid, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/SV-Black-Star-Promos/Varoom-SVPen026?language=5&minCondition=2'),
  ('d8fa99cb-b11d-4e43-b075-2c905aa861ce'::uuid, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/SV-Black-Star-Promos/Gouging-Fire-ex-SVP?language=5&minCondition=2'),
  ('a2618286-06be-4098-88c3-93d9b8177a03'::uuid, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Black-Bolt-Additionals/Ns-Plan-xBLK083?language=5&minCondition=2'),
  ('5eabb5b8-c954-4912-9b97-e7b1d6bc3780'::uuid, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Black-Bolt-Additionals/Prism-Energy-xBLK086?language=5&minCondition=2')
), registrate as (
    insert into public.pulizia_carte_175 (carta, url_prima, url_dopo)
    select c.id, c.url, n.url_dopo
      from public.carte c join nuovi n on n.carta = c.id
     where c.url ~* '/Products/Search\?.*searchString='
    on conflict (carta) do nothing
    returning carta, url_dopo
)
update public.carte c set url = r.url_dopo from registrate r where c.id = r.carta;

commit;

-- Controllo (non cambia niente): 6 righe, link nuovo al posto di quello di ricerca
select c.codice, c.nome, c.url from public.carte c join public.pulizia_carte_175 p on p.carta = c.id order by c.codice;
