-- 190 — Fase 6, versioni scelte da Claudio (18/12/2026, pagina "Versioni da scegliere"): per ogni carta
-- del gruppo Claudio ha confermato la versione Cardmarket guardando le foto. Qui entra in Bindex solo
-- quello che si può fare senza inventare:
--   - 8 carte con UNA sola versione su Cardmarket per quel numero: la riga normale di Bindex (senza numero
--     di prodotto) prende numero e pagina: SVI 32, 45, 234; TEU 1, 159, 162, 182; UNM 54.
--   - Totodile N1 81: su Cardmarket ci sono V1 (274481, la stampa del set, scelta da Claudio) e V2 (547261,
--     uscita molto dopo). Il "dubbio" di Bindex (274480) era sbagliato: normale e 1ª edizione prendono la V1
--     (come le altre carte di N1, stesso prodotto); la riga gigante (25th-celebration-jumbo) non si tocca.
--   - 5 promo MEP che Bindex non aveva (111 Masquerain, 112 Magmortar, 113 Enamorus, 114 Kommo-o,
--     117 Kyogre): entrano come 'normale', rarità 'Promo' come le altre MEP, con la V1 scelta da Claudio.
-- Restano fuori (la carta del gruppo è una versione che Bindex non ha ancora, da capire che versione sia):
--   Meowscarada SVI 15 (V2, V3), Fuecoco SVI 36 (V2), Lechonk SVI 154 (V3), Jirachi TEU 99 (V3),
--   Absol ASR 97 (V2), Fuecoco PAL 34 (V2), Capsula Energia Booster Futura PAR 164 (V2).
-- Ogni riga cambiata o aggiunta è scritta in pulizia_190: il ROLLBACK rimette i valori di prima e toglie le
-- 5 aggiunte. Rollback: 190_versioni_scelte_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_190 (
    sigla text not null, numero integer not null, variante text not null,
    azione text not null,                 -- 'corretta' oppure 'nuova'
    id_prima bigint, dubbio_prima bigint, url_prima text,
    primary key (sigla, numero, variante)
);
alter table public.pulizia_190 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_190 from anon, authenticated;

create temp table _v190 (sigla text, numero integer, variante text, nome text, cardmarket_id bigint, pagina text, dubbio_atteso bigint) on commit drop;
insert into _v190 values
  ('SVI', 32, 'normale', 'Arcanine-ex', 702328, 'Scarlet-Violet/Arcanine-ex-V1-SVI032', null),
  ('SVI', 45, 'normale', 'Gyarados-ex', 702340, 'Scarlet-Violet/Gyarados-ex-V1-SVI045', null),
  ('SVI', 234, 'normale', 'Oinkologne-ex', 702530, 'Scarlet-Violet/Oinkologne-ex-V2-SVI234', null),
  ('TEU', 1, 'normale', 'Celebi e Venusaur GX', 367097, 'Team-Up/Celebi-Venusaur-GX-V1-TEU1', null),
  ('TEU', 159, 'normale', 'Celebi e Venusaur GX', 369084, 'Team-Up/Celebi-Venusaur-GX-V2-TEU159', null),
  ('TEU', 162, 'normale', 'Pikachu e Zekrom GX', 369087, 'Team-Up/Pikachu-Zekrom-GX-V2-TEU162', null),
  ('TEU', 182, 'normale', 'Celebi e Venusaur GX', 369107, 'Team-Up/Celebi-Venusaur-GX-V3-TEU182', null),
  ('UNM', 54, 'normale', 'Raichu e Raichu di Alola GX', 377517, 'Unified-Minds/Raichu-Alolan-Raichu-GX-V1-UNM54', null),
  ('N1', 81, 'normale', 'Totodile', 274481, 'Neo-Genesis/Totodile-V1-NG81', 274480),
  ('N1', 81, 'normale-1st-edition', 'Totodile', 274481, 'Neo-Genesis/Totodile-V1-NG81', 274480);

create temp table _n190 (numero integer, nome text, cardmarket_id bigint, pagina text) on commit drop;
insert into _n190 values
  (111, 'Masquerain', 921287, 'MEP-Black-Star-Promos/Masquerain-V1-MEP111'),
  (112, 'Magmortar', 921289, 'MEP-Black-Star-Promos/Magmortar-V1-MEP112'),
  (113, 'Enamorus', 921291, 'MEP-Black-Star-Promos/Enamorus-V1-MEP113'),
  (114, 'Kommo-o', 921293, 'MEP-Black-Star-Promos/Kommo-o-V1-MEP114'),
  (117, 'Kyogre', 922655, 'MEP-Black-Star-Promos/Kyogre-V1-MEP117');

do $$
begin
    if (select count(*) from public.set_carte s join _v190 v using (sigla, numero, variante)
         where s.nome = v.nome and s.cardmarket_id is null and s.cardmarket_url is null
           and s.cardmarket_id_dubbio is not distinct from v.dubbio_atteso) <> 10 then
        raise exception 'Le 10 righe da completare non sono più come il 18/12: niente da fare';
    end if;
    if exists (select 1 from public.set_carte s join _n190 n on s.sigla = 'MEP' and s.numero = n.numero) then
        raise exception 'Una delle 5 promo MEP esiste già: niente da fare';
    end if;
    if exists (select 1 from public.set_carte c where c.cardmarket_id in (select cardmarket_id from _v190 union all select cardmarket_id from _n190)) then
        raise exception 'Un numero di prodotto è già usato in Bindex: controllare';
    end if;
end $$;

insert into public.pulizia_190 (sigla, numero, variante, azione, id_prima, dubbio_prima, url_prima)
select s.sigla, s.numero, s.variante, 'corretta', s.cardmarket_id, s.cardmarket_id_dubbio, s.cardmarket_url
from public.set_carte s join _v190 v using (sigla, numero, variante)
on conflict do nothing;

update public.set_carte s
   set cardmarket_id = v.cardmarket_id,
       cardmarket_id_dubbio = null,
       cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina,
       aggiornato_il = now()
  from _v190 v
 where (s.sigla, s.numero, s.variante) = (v.sigla, v.numero, v.variante);

with nuove as (
    insert into public.set_carte (sigla, numero, variante, nome, rarita, cardmarket_id, cardmarket_url)
    select 'MEP', n.numero, 'normale', n.nome, 'Promo', n.cardmarket_id,
           'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || n.pagina
      from _n190 n
    returning sigla, numero, variante
)
insert into public.pulizia_190 (sigla, numero, variante, azione)
select sigla, numero, variante, 'nuova' from nuove;

-- le carte del gruppo con queste pagine insegnano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(c.url, '?', 1) in (select 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || pagina from _v190
                                                 union select 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || pagina from _n190)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 10 righe completate + 5 nuove, tutte con numero di prodotto e pagina
select p.azione, count(*) as righe, count(s.cardmarket_id) as con_prodotto, count(s.cardmarket_url) as con_pagina,
       count(s.cardmarket_id_dubbio) as dubbi, count(s.immagine) as con_foto
from public.pulizia_190 p join public.set_carte s using (sigla, numero, variante)
group by p.azione order by p.azione;
