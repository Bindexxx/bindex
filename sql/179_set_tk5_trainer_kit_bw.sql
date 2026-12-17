-- 179 — Espansione nuova: BW Trainer Kit (Excadrill e Zoroark), sigla TK5 (17/12/2026, fase 6 roadmap
-- ricerca carte: "espansioni mancanti, una alla volta", partendo da quella con più carte del gruppo: 59).
-- Letto il 17/12/2026 col Chrome di Claudio dall'elenco Cardmarket (BW-Trainer-Kit): 61 pagine, 60 carte
-- + la "Online Code Card", che non è una carta e resta fuori. Ogni carta ha il suo numero di prodotto.
-- Uscita 12/09/2011 (Bulbapedia): due mezzi mazzi da 30, Excadrill (E) e Zoroark (Z).
-- Stesse regole della 142/143/174: una riga per pagina, variante 'normale', pagina in cardmarket_url,
-- nome come lo scrive Cardmarket; codice stampato "TK5 1E"…"TK5 30Z". Numero progressivo: prima il
-- mazzo Excadrill (1-30 = 1E-30E), poi Zoroark (31-60 = 1Z-30Z).
-- Correzione: Cardmarket segna l'Energia Oscurità 280067 come "TK5 20E", ma la 20E è l'Energia
-- Combattimento (280100) e l'Oscurità è del mazzo Zoroark: qui è "TK5 20Z" (l'unica carta del mazzo Z
-- che mancava all'elenco). Le 59 carte del gruppo usano già queste pagine.
-- Verificato sul DB il 17/12: TK5 non esiste; nessuno dei 60 numeri di prodotto è già in set_carte.
-- Rollback: 179_set_tk5_trainer_kit_bw_ROLLBACK.sql.

begin;

do $$
begin
    if exists (select 1 from public.set_espansioni where sigla = 'TK5') then
        raise exception 'TK5 esiste già: niente da fare';
    end if;
end $$;

create temp table _pagine_179 (numero integer, codice text, nome text, cardmarket_id bigint, slug text) on commit drop;
insert into _pagine_179 values
  (1, 'TK5 1E', 'Lillipup', 280123, 'BW-Trainer-Kit/Lillipup-TK51E'),
  (2, 'TK5 2E', 'Energia Combattimento', 280098, 'BW-Trainer-Kit/Fighting-Energy-TK52E'),
  (3, 'TK5 3E', 'Energia Combattimento', 280116, 'BW-Trainer-Kit/Fighting-Energy-TK53E'),
  (4, 'TK5 4E', 'Scambio di Energia', 280110, 'BW-Trainer-Kit/Energy-Switch-TK54E'),
  (5, 'TK5 5E', 'Energia Combattimento', 280112, 'BW-Trainer-Kit/Fighting-Energy-TK55E'),
  (6, 'TK5 6E', 'Energia Combattimento', 280113, 'BW-Trainer-Kit/Fighting-Energy-TK56E'),
  (7, 'TK5 7E', 'Energia Combattimento', 280115, 'BW-Trainer-Kit/Fighting-Energy-TK57E'),
  (8, 'TK5 8E', 'Energia Combattimento', 280114, 'BW-Trainer-Kit/Fighting-Energy-TK58E'),
  (9, 'TK5 9E', 'Energia Combattimento', 280094, 'BW-Trainer-Kit/Fighting-Energy-TK59E'),
  (10, 'TK5 10E', 'Energia Combattimento', 280104, 'BW-Trainer-Kit/Fighting-Energy-TK510E'),
  (11, 'TK5 11E', 'Timburr', 280103, 'BW-Trainer-Kit/Timburr-TK511E'),
  (12, 'TK5 12E', 'Audino', 280105, 'BW-Trainer-Kit/Audino-TK512E'),
  (13, 'TK5 13E', 'Drilbur', 280106, 'BW-Trainer-Kit/Drilbur-TK513E'),
  (14, 'TK5 14E', 'Gurdurr', 280107, 'BW-Trainer-Kit/Gurdurr-TK514E'),
  (15, 'TK5 15E', 'Pozione', 280102, 'BW-Trainer-Kit/Potion-TK515E'),
  (16, 'TK5 16E', 'PlusPotenza', 280101, 'BW-Trainer-Kit/PlusPower-TK516E'),
  (17, 'TK5 17E', 'Excadrill', 280096, 'BW-Trainer-Kit/Excadrill-TK517E'),
  (18, 'TK5 18E', 'Audino', 280095, 'BW-Trainer-Kit/Audino-TK518E'),
  (19, 'TK5 19E', 'Herdier', 280097, 'BW-Trainer-Kit/Herdier-TK519E'),
  (20, 'TK5 20E', 'Energia Combattimento', 280100, 'BW-Trainer-Kit/Fighting-Energy-TK520E'),
  (21, 'TK5 21E', 'Ricerca di Energia', 280099, 'BW-Trainer-Kit/Energy-Search-TK521E'),
  (22, 'TK5 22E', 'Energia Combattimento', 280108, 'BW-Trainer-Kit/Fighting-Energy-TK522E'),
  (23, 'TK5 23E', 'Pozione', 280109, 'BW-Trainer-Kit/Potion-TK523E'),
  (24, 'TK5 24E', 'Comunicazione Pokémon', 280119, 'BW-Trainer-Kit/Pokemon-Communication-TK524E'),
  (25, 'TK5 25E', 'Drilbur', 280118, 'BW-Trainer-Kit/Drilbur-TK525E'),
  (26, 'TK5 26E', 'Energia Combattimento', 280120, 'BW-Trainer-Kit/Fighting-Energy-TK526E'),
  (27, 'TK5 27E', 'Lillipup', 280121, 'BW-Trainer-Kit/Lillipup-TK527E'),
  (28, 'TK5 28E', 'Energia Combattimento', 280122, 'BW-Trainer-Kit/Fighting-Energy-TK528E'),
  (29, 'TK5 29E', 'Timburr', 280117, 'BW-Trainer-Kit/Timburr-TK529E'),
  (30, 'TK5 30E', 'Excadrill', 280111, 'BW-Trainer-Kit/Excadrill-TK530E'),
  (31, 'TK5 1Z', 'Purrloin', 280093, 'BW-Trainer-Kit/Purrloin-TK51Z'),
  (32, 'TK5 2Z', 'Watchog', 280066, 'BW-Trainer-Kit/Watchog-TK52Z'),
  (33, 'TK5 3Z', 'Energia Oscurità', 280087, 'BW-Trainer-Kit/Darkness-Energy-TK53Z'),
  (34, 'TK5 4Z', 'Minccino', 280081, 'BW-Trainer-Kit/Minccino-TK54Z'),
  (35, 'TK5 5Z', 'Energia Oscurità', 280080, 'BW-Trainer-Kit/Darkness-Energy-TK55Z'),
  (36, 'TK5 6Z', 'Energia Oscurità', 280082, 'BW-Trainer-Kit/Darkness-Energy-TK56Z'),
  (37, 'TK5 7Z', 'Energia Oscurità', 280083, 'BW-Trainer-Kit/Darkness-Energy-TK57Z'),
  (38, 'TK5 8Z', 'Energia Oscurità', 280085, 'BW-Trainer-Kit/Darkness-Energy-TK58Z'),
  (39, 'TK5 9Z', 'Energia Oscurità', 280084, 'BW-Trainer-Kit/Darkness-Energy-TK59Z'),
  (40, 'TK5 10Z', 'Energia Oscurità', 280073, 'BW-Trainer-Kit/Darkness-Energy-TK510Z'),
  (41, 'TK5 11Z', 'PlusPotenza', 280072, 'BW-Trainer-Kit/PlusPower-TK511Z'),
  (42, 'TK5 12Z', 'Patrat', 280074, 'BW-Trainer-Kit/Patrat-TK512Z'),
  (43, 'TK5 13Z', 'Zorua', 280075, 'BW-Trainer-Kit/Zorua-TK513Z'),
  (44, 'TK5 14Z', 'Pidove', 280077, 'BW-Trainer-Kit/Pidove-TK514Z'),
  (45, 'TK5 15Z', 'Tranquill', 280076, 'BW-Trainer-Kit/Tranquill-TK515Z'),
  (46, 'TK5 16Z', 'Recupero di Energia', 280071, 'BW-Trainer-Kit/Energy-Retrieval-TK516Z'),
  (47, 'TK5 17Z', 'Zoroark', 280070, 'BW-Trainer-Kit/Zoroark-TK517Z'),
  (48, 'TK5 18Z', 'Comunicazione Pokémon', 280065, 'BW-Trainer-Kit/Pokemon-Communication-TK518Z'),
  (49, 'TK5 19Z', 'Minccino', 280064, 'BW-Trainer-Kit/Minccino-TK519Z'),
  (50, 'TK5 20Z', 'Energia Oscurità', 280067, 'BW-Trainer-Kit/Darkness-Energy-TK520E'),
  (51, 'TK5 21Z', 'Pidove', 280069, 'BW-Trainer-Kit/Pidove-TK521Z'),
  (52, 'TK5 22Z', 'Energia Oscurità', 280068, 'BW-Trainer-Kit/Darkness-Energy-TK522Z'),
  (53, 'TK5 23Z', 'Zorua', 280078, 'BW-Trainer-Kit/Zorua-TK523Z'),
  (54, 'TK5 24Z', 'Energia Oscurità', 280079, 'BW-Trainer-Kit/Darkness-Energy-TK524Z'),
  (55, 'TK5 25Z', 'Purrloin', 280089, 'BW-Trainer-Kit/Purrloin-TK525Z'),
  (56, 'TK5 26Z', 'Energia Oscurità', 280088, 'BW-Trainer-Kit/Darkness-Energy-TK526Z'),
  (57, 'TK5 27Z', 'Ricerca di Energia', 280090, 'BW-Trainer-Kit/Energy-Search-TK527Z'),
  (58, 'TK5 28Z', 'Energia Oscurità', 280091, 'BW-Trainer-Kit/Darkness-Energy-TK528Z'),
  (59, 'TK5 29Z', 'Patrat', 280092, 'BW-Trainer-Kit/Patrat-TK529Z'),
  (60, 'TK5 30Z', 'Zoroark', 280086, 'BW-Trainer-Kit/Zoroark-TK530Z');

do $$
begin
    if (select count(*) from _pagine_179) <> 60
       or exists (select 1 from public.set_carte c join _pagine_179 p on p.cardmarket_id = c.cardmarket_id) then
        raise exception 'Pagine diverse da 60 o numero di prodotto già usato in Bindex';
    end if;
end $$;

insert into public.set_espansioni (sigla, tcgdex_id, nome, carte_base, carte_totali, data_uscita, lingua, aggiornato_il)
values ('TK5', null, 'BW Trainer Kit (Excadrill e Zoroark)', null, 60, '2011-09-12', 'INT', now());

insert into public.set_carte (sigla, numero, variante, nome, cardmarket_id, cardmarket_url, codice)
select 'TK5', p.numero, 'normale', p.nome, p.cardmarket_id,
       'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || p.slug, p.codice
from _pagine_179 p;

-- le vostre carte di questo set portano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(split_part(c.url, '?', 1), '/', 8) = 'BW-Trainer-Kit'
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 60 righe, tutte con numero di prodotto; quante con la foto
select count(*) as righe, count(cardmarket_id) as con_prodotto, count(immagine) as con_foto
from public.set_carte where sigla = 'TK5';
