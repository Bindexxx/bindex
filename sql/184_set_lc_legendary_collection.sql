-- 184 — Espansione nuova: Legendary Collection, sigla LC (17/12/2026, fase 6 roadmap ricerca carte,
-- gruppo B "espansioni che mancano davvero", una alla volta; deciso con Claudio).
-- Letto il 17/12/2026 col Chrome di Claudio dall'elenco Cardmarket (Legendary-Collection, 117 pagine):
--   - le 110 carte LC 1…LC 110, una riga per pagina, variante 'normale' (le reverse di questo set su
--     Cardmarket non sono prodotti a parte);
--   - le 4 carte giganti dei box (LC S1-S4 = Charizard, Dark Blastoise, Dark Raichu, Mewtwo), come in
--     Bindex: variante 'holo-jumbo' sul numero della carta;
--   - lasciate fuori 3 pagine aggiunte di recente da Cardmarket senza dire che versione sono
--     (Charizard-V3-LC3 855023, Dark-Blastoise-V2-LC4 901315, Dark-Raichu-V2-LC7 901316).
-- Nomi come li scrive Cardmarket (inglese: il set non è uscito in italiano). Uscita 24/05/2002.
-- Stesse regole della 179. Le 5 carte del gruppo (Gastly, Pidgey, Spearow, Squirtle, Vulpix) usano già
-- queste pagine. Verificato sul DB il 17/12: LC non esiste; nessuno dei 114 numeri di prodotto è in Bindex.
-- Rollback: 184_set_lc_legendary_collection_ROLLBACK.sql.

begin;

do $$
begin
    if exists (select 1 from public.set_espansioni where sigla = 'LC') then
        raise exception 'LC esiste già: niente da fare';
    end if;
end $$;

create temp table _pagine_184 (numero integer, variante text, codice text, nome text, cardmarket_id bigint, slug text) on commit drop;
insert into _pagine_184 values
  (1, 'normale', 'LC 1', 'Alakazam', 274766, 'Legendary-Collection/Alakazam-LC1'),
  (2, 'normale', 'LC 2', 'Articuno', 274767, 'Legendary-Collection/Articuno-LC2'),
  (3, 'normale', 'LC 3', 'Charizard', 274768, 'Legendary-Collection/Charizard-V1-LC3'),
  (4, 'normale', 'LC 4', 'Dark Blastoise', 274769, 'Legendary-Collection/Dark-Blastoise-V1-LC4'),
  (5, 'normale', 'LC 5', 'Dark Dragonite', 274770, 'Legendary-Collection/Dark-Dragonite-LC5'),
  (6, 'normale', 'LC 6', 'Dark Persian', 274771, 'Legendary-Collection/Dark-Persian-LC6'),
  (7, 'normale', 'LC 7', 'Dark Raichu', 274772, 'Legendary-Collection/Dark-Raichu-V1-LC7'),
  (8, 'normale', 'LC 8', 'Dark Slowbro', 274773, 'Legendary-Collection/Dark-Slowbro-LC8'),
  (9, 'normale', 'LC 9', 'Dark Vaporeon', 274774, 'Legendary-Collection/Dark-Vaporeon-LC9'),
  (10, 'normale', 'LC 10', 'Flareon', 274775, 'Legendary-Collection/Flareon-LC10'),
  (11, 'normale', 'LC 11', 'Gengar', 274776, 'Legendary-Collection/Gengar-LC11'),
  (12, 'normale', 'LC 12', 'Gyarados', 274777, 'Legendary-Collection/Gyarados-LC12'),
  (13, 'normale', 'LC 13', 'Hitmonlee', 274778, 'Legendary-Collection/Hitmonlee-LC13'),
  (14, 'normale', 'LC 14', 'Jolteon', 274779, 'Legendary-Collection/Jolteon-LC14'),
  (15, 'normale', 'LC 15', 'Machamp', 274780, 'Legendary-Collection/Machamp-LC15'),
  (16, 'normale', 'LC 16', 'Muk', 274781, 'Legendary-Collection/Muk-LC16'),
  (17, 'normale', 'LC 17', 'Ninetales', 274782, 'Legendary-Collection/Ninetales-LC17'),
  (18, 'normale', 'LC 18', 'Venusaur', 274783, 'Legendary-Collection/Venusaur-LC18'),
  (19, 'normale', 'LC 19', 'Zapdos', 274784, 'Legendary-Collection/Zapdos-LC19'),
  (20, 'normale', 'LC 20', 'Beedrill', 274785, 'Legendary-Collection/Beedrill-LC20'),
  (21, 'normale', 'LC 21', 'Butterfree', 274786, 'Legendary-Collection/Butterfree-LC21'),
  (22, 'normale', 'LC 22', 'Electrode', 274787, 'Legendary-Collection/Electrode-LC22'),
  (23, 'normale', 'LC 23', 'Exeggutor', 274788, 'Legendary-Collection/Exeggutor-LC23'),
  (24, 'normale', 'LC 24', 'Golem', 274789, 'Legendary-Collection/Golem-LC24'),
  (25, 'normale', 'LC 25', 'Hypno', 274790, 'Legendary-Collection/Hypno-LC25'),
  (26, 'normale', 'LC 26', 'Jynx', 274791, 'Legendary-Collection/Jynx-LC26'),
  (27, 'normale', 'LC 27', 'Kabutops', 274792, 'Legendary-Collection/Kabutops-LC27'),
  (28, 'normale', 'LC 28', 'Magneton', 274793, 'Legendary-Collection/Magneton-LC28'),
  (29, 'normale', 'LC 29', 'Mewtwo', 274794, 'Legendary-Collection/Mewtwo-V1-LC29'),
  (30, 'normale', 'LC 30', 'Moltres', 274795, 'Legendary-Collection/Moltres-LC30'),
  (31, 'normale', 'LC 31', 'Nidoking', 274796, 'Legendary-Collection/Nidoking-LC31'),
  (32, 'normale', 'LC 32', 'Nidoqueen', 274797, 'Legendary-Collection/Nidoqueen-LC32'),
  (33, 'normale', 'LC 33', 'Pidgeot', 274798, 'Legendary-Collection/Pidgeot-LC33'),
  (34, 'normale', 'LC 34', 'Pidgeotto', 274799, 'Legendary-Collection/Pidgeotto-LC34'),
  (35, 'normale', 'LC 35', 'Rhydon', 274800, 'Legendary-Collection/Rhydon-LC35'),
  (36, 'normale', 'LC 36', 'Arcanine', 274801, 'Legendary-Collection/Arcanine-LC36'),
  (37, 'normale', 'LC 37', 'Charmeleon', 274802, 'Legendary-Collection/Charmeleon-LC37'),
  (38, 'normale', 'LC 38', 'Dark Dragonair', 274803, 'Legendary-Collection/Dark-Dragonair-LC38'),
  (39, 'normale', 'LC 39', 'Dark Wartortle', 274804, 'Legendary-Collection/Dark-Wartortle-LC39'),
  (40, 'normale', 'LC 40', 'Dewgong', 274805, 'Legendary-Collection/Dewgong-LC40'),
  (41, 'normale', 'LC 41', 'Dodrio', 274806, 'Legendary-Collection/Dodrio-LC41'),
  (42, 'normale', 'LC 42', 'Fearow', 274807, 'Legendary-Collection/Fearow-LC42'),
  (43, 'normale', 'LC 43', 'Golduck', 274808, 'Legendary-Collection/Golduck-LC43'),
  (44, 'normale', 'LC 44', 'Graveler', 274809, 'Legendary-Collection/Graveler-LC44'),
  (45, 'normale', 'LC 45', 'Growlithe', 274810, 'Legendary-Collection/Growlithe-LC45'),
  (46, 'normale', 'LC 46', 'Haunter', 274811, 'Legendary-Collection/Haunter-LC46'),
  (47, 'normale', 'LC 47', 'Ivysaur', 274812, 'Legendary-Collection/Ivysaur-LC47'),
  (48, 'normale', 'LC 48', 'Kabuto', 274813, 'Legendary-Collection/Kabuto-LC48'),
  (49, 'normale', 'LC 49', 'Kadabra', 274814, 'Legendary-Collection/Kadabra-LC49'),
  (50, 'normale', 'LC 50', 'Kakuna', 274815, 'Legendary-Collection/Kakuna-LC50'),
  (51, 'normale', 'LC 51', 'Machoke', 274816, 'Legendary-Collection/Machoke-LC51'),
  (52, 'normale', 'LC 52', 'Magikarp', 274817, 'Legendary-Collection/Magikarp-LC52'),
  (53, 'normale', 'LC 53', 'Meowth', 274818, 'Legendary-Collection/Meowth-LC53'),
  (54, 'normale', 'LC 54', 'Metapod', 274819, 'Legendary-Collection/Metapod-LC54'),
  (55, 'normale', 'LC 55', 'Nidorina', 274820, 'Legendary-Collection/Nidorina-LC55'),
  (56, 'normale', 'LC 56', 'Nidorino', 274821, 'Legendary-Collection/Nidorino-LC56'),
  (57, 'normale', 'LC 57', 'Omanyte', 274822, 'Legendary-Collection/Omanyte-LC57'),
  (58, 'normale', 'LC 58', 'Omastar', 274823, 'Legendary-Collection/Omastar-LC58'),
  (59, 'normale', 'LC 59', 'Primeape', 274824, 'Legendary-Collection/Primeape-LC59'),
  (60, 'normale', 'LC 60', 'Rapidash', 274825, 'Legendary-Collection/Rapidash-LC60'),
  (61, 'normale', 'LC 61', 'Raticate', 274826, 'Legendary-Collection/Raticate-LC61'),
  (62, 'normale', 'LC 62', 'Sandslash', 274827, 'Legendary-Collection/Sandslash-LC62'),
  (63, 'normale', 'LC 63', 'Seadra', 274828, 'Legendary-Collection/Seadra-LC63'),
  (64, 'normale', 'LC 64', 'Snorlax', 274829, 'Legendary-Collection/Snorlax-LC64'),
  (65, 'normale', 'LC 65', 'Tauros', 274830, 'Legendary-Collection/Tauros-LC65'),
  (66, 'normale', 'LC 66', 'Tentacruel', 274831, 'Legendary-Collection/Tentacruel-LC66'),
  (67, 'normale', 'LC 67', 'Abra', 274832, 'Legendary-Collection/Abra-LC67'),
  (68, 'normale', 'LC 68', 'Bulbasaur', 274833, 'Legendary-Collection/Bulbasaur-LC68'),
  (69, 'normale', 'LC 69', 'Caterpie', 274834, 'Legendary-Collection/Caterpie-LC69'),
  (70, 'normale', 'LC 70', 'Charmander', 274835, 'Legendary-Collection/Charmander-LC70'),
  (71, 'normale', 'LC 71', 'Doduo', 274836, 'Legendary-Collection/Doduo-LC71'),
  (72, 'normale', 'LC 72', 'Dratini', 274837, 'Legendary-Collection/Dratini-LC72'),
  (73, 'normale', 'LC 73', 'Drowzee', 274838, 'Legendary-Collection/Drowzee-LC73'),
  (74, 'normale', 'LC 74', 'Eevee', 274839, 'Legendary-Collection/Eevee-LC74'),
  (75, 'normale', 'LC 75', 'Exeggcute', 274840, 'Legendary-Collection/Exeggcute-LC75'),
  (76, 'normale', 'LC 76', 'Gastly', 274841, 'Legendary-Collection/Gastly-LC76'),
  (77, 'normale', 'LC 77', 'Geodude', 274842, 'Legendary-Collection/Geodude-LC77'),
  (78, 'normale', 'LC 78', 'Grimer', 274843, 'Legendary-Collection/Grimer-LC78'),
  (79, 'normale', 'LC 79', 'Machop', 274844, 'Legendary-Collection/Machop-LC79'),
  (80, 'normale', 'LC 80', 'Magnemite', 274845, 'Legendary-Collection/Magnemite-LC80'),
  (81, 'normale', 'LC 81', 'Mankey', 274846, 'Legendary-Collection/Mankey-LC81'),
  (82, 'normale', 'LC 82', 'Nidoran ♀', 274847, 'Legendary-Collection/Nidoran-F-LC82'),
  (83, 'normale', 'LC 83', 'Nidoran ♂', 274848, 'Legendary-Collection/Nidoran-M-LC83'),
  (84, 'normale', 'LC 84', 'Onix', 274849, 'Legendary-Collection/Onix-LC84'),
  (85, 'normale', 'LC 85', 'Pidgey', 274850, 'Legendary-Collection/Pidgey-LC85'),
  (86, 'normale', 'LC 86', 'Pikachu', 274851, 'Legendary-Collection/Pikachu-LC86'),
  (87, 'normale', 'LC 87', 'Ponyta', 274852, 'Legendary-Collection/Ponyta-LC87'),
  (88, 'normale', 'LC 88', 'Psyduck', 274853, 'Legendary-Collection/Psyduck-LC88'),
  (89, 'normale', 'LC 89', 'Rattata', 274854, 'Legendary-Collection/Rattata-LC89'),
  (90, 'normale', 'LC 90', 'Rhyhorn', 274855, 'Legendary-Collection/Rhyhorn-LC90'),
  (91, 'normale', 'LC 91', 'Sandshrew', 274856, 'Legendary-Collection/Sandshrew-LC91'),
  (92, 'normale', 'LC 92', 'Seel', 274857, 'Legendary-Collection/Seel-LC92'),
  (93, 'normale', 'LC 93', 'Slowpoke', 274858, 'Legendary-Collection/Slowpoke-LC93'),
  (94, 'normale', 'LC 94', 'Spearow', 274859, 'Legendary-Collection/Spearow-LC94'),
  (95, 'normale', 'LC 95', 'Squirtle', 274860, 'Legendary-Collection/Squirtle-LC95'),
  (96, 'normale', 'LC 96', 'Tentacool', 274861, 'Legendary-Collection/Tentacool-LC96'),
  (97, 'normale', 'LC 97', 'Voltorb', 274862, 'Legendary-Collection/Voltorb-LC97'),
  (98, 'normale', 'LC 98', 'Vulpix', 274863, 'Legendary-Collection/Vulpix-LC98'),
  (99, 'normale', 'LC 99', 'Weedle', 274864, 'Legendary-Collection/Weedle-LC99'),
  (100, 'normale', 'LC 100', 'Full Heal Energy', 274865, 'Legendary-Collection/Full-Heal-Energy-LC100'),
  (101, 'normale', 'LC 101', 'Potion Energy', 274866, 'Legendary-Collection/Potion-Energy-LC101'),
  (102, 'normale', 'LC 102', 'Pokémon Breeder', 274867, 'Legendary-Collection/Pokemon-Breeder-LC102'),
  (103, 'normale', 'LC 103', 'Pokémon Trader', 274868, 'Legendary-Collection/Pokemon-Trader-LC103'),
  (104, 'normale', 'LC 104', 'Scoop Up', 274869, 'Legendary-Collection/Scoop-Up-LC104'),
  (105, 'normale', 'LC 105', 'The Boss''s Way', 274870, 'Legendary-Collection/The-Bosss-Way-LC105'),
  (106, 'normale', 'LC 106', 'Challenge!', 274871, 'Legendary-Collection/Challenge-LC106'),
  (107, 'normale', 'LC 107', 'Energy Retrieval', 274872, 'Legendary-Collection/Energy-Retrieval-LC107'),
  (108, 'normale', 'LC 108', 'Bill', 274873, 'Legendary-Collection/Bill-LC108'),
  (109, 'normale', 'LC 109', 'Mysterious Fossil', 274874, 'Legendary-Collection/Mysterious-Fossil-LC109'),
  (110, 'normale', 'LC 110', 'Potion', 274875, 'Legendary-Collection/Potion-LC110'),
  (3, 'holo-jumbo', 'LC S1', 'Charizard', 362871, 'Legendary-Collection/Charizard-V2-LC3'),
  (4, 'holo-jumbo', 'LC S2', 'Dark Blastoise', 362872, 'Legendary-Collection/Dark-Blastoise-V2-OS'),
  (7, 'holo-jumbo', 'LC S3', 'Dark Raichu', 362873, 'Legendary-Collection/Dark-Raichu-V2-OS'),
  (29, 'holo-jumbo', 'LC S4', 'Mewtwo', 362874, 'Legendary-Collection/Mewtwo-V2-OS');

do $$
begin
    if (select count(*) from _pagine_184) <> 114
       or exists (select 1 from public.set_carte c join _pagine_184 p on p.cardmarket_id = c.cardmarket_id) then
        raise exception 'Pagine diverse da 114 o numero di prodotto già usato in Bindex';
    end if;
end $$;

insert into public.set_espansioni (sigla, tcgdex_id, nome, carte_base, carte_totali, data_uscita, lingua, aggiornato_il)
values ('LC', null, 'Legendary Collection', 110, 110, '2002-05-24', 'INT', now());

insert into public.set_carte (sigla, numero, variante, nome, cardmarket_id, cardmarket_url, codice)
select 'LC', p.numero, p.variante, p.nome, p.cardmarket_id,
       'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || p.slug, p.codice
from _pagine_184 p;

-- le vostre carte di questo set portano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(split_part(c.url, '?', 1), '/', 8) = 'Legendary-Collection'
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 114 righe, tutte con numero di prodotto; quante con la foto
select count(*) as righe, count(cardmarket_id) as con_prodotto, count(immagine) as con_foto
from public.set_carte where sigla = 'LC';
