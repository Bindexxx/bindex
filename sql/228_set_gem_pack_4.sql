-- 228 (1/1/2027): il set cinese Gem Pack Vol. 4 (CBB4C) nel catalogo. Prima le sue carte si aggiungevano solo incollando il link.
--
-- Letto l'1/1/2027 col Chrome di Claudio dall'elenco di Cardmarket: 196 pagine, quante ne dichiara Cardmarket. Sono 28 carte
-- (CBB4C 01-28) in 7 versioni ognuna, coi numeri di prodotto in fila da 871598 a 871793. Uscita 6/2/2026, dalla pagina
-- dell'espansione. Tornano anche la lista di PokiPair (numeri e nomi) e quella di TCG Collector (versioni, totale e data).
-- Stesse regole dei Gem Pack 1, 2 e 3 (sql/142): una riga per pagina, numero progressivo, codice della carta «CBB4C 01», variante
-- normale, nome come lo scrive Cardmarket, niente foto (le portano le carte del gruppo).
-- La versione è il secondo numero stampato: «04 07/07» è Eevee V7. La pagina di Sawsbuck V1 finisce davvero con «CBB4C178».
-- Rollback: 228_set_gem_pack_4_ROLLBACK.sql

begin;

do $do$
begin
  if exists (select 1 from public.set_espansioni where sigla = 'CBB4C@CHN') then
    raise exception '228: Gem Pack Vol. 4 è già nel catalogo: non cambia niente';
  end if;
  if exists (select 1 from public.set_carte where cardmarket_id between 871598 and 871793) then
    raise exception '228: un numero di prodotto di questo set è già di un''altra carta del catalogo: non cambia niente';
  end if;
end
$do$;

insert into public.set_espansioni (sigla, tcgdex_id, nome, carte_base, carte_totali, data_uscita, lingua, aggiornato_il)
values ('CBB4C@CHN', null, 'Gem Pack Vol. 4', null, 196, '2026-02-06', 'CHN', now());

insert into public.set_carte (sigla, numero, variante, nome, cardmarket_id, cardmarket_url, codice)
select 'CBB4C@CHN', p.numero, 'normale', p.nome, p.prodotto, 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Gem-Pack-Vol-4/' || p.pagina, p.codice
  from (values
  (1, 'CBB4C 01', 'Ponyta', 871598, 'Ponyta-V1-CBB4C01'),
  (2, 'CBB4C 01', 'Ponyta', 871599, 'Ponyta-V2-CBB4C01'),
  (3, 'CBB4C 01', 'Ponyta', 871600, 'Ponyta-V3-CBB4C01'),
  (4, 'CBB4C 01', 'Ponyta', 871601, 'Ponyta-V4-CBB4C01'),
  (5, 'CBB4C 01', 'Ponyta', 871602, 'Ponyta-V5-CBB4C01'),
  (6, 'CBB4C 01', 'Ponyta', 871603, 'Ponyta-V6-CBB4C01'),
  (7, 'CBB4C 01', 'Ponyta', 871604, 'Ponyta-V7-CBB4C01'),
  (8, 'CBB4C 02', 'Lickitung', 871605, 'Lickitung-V1-CBB4C02'),
  (9, 'CBB4C 02', 'Lickitung', 871606, 'Lickitung-V2-CBB4C02'),
  (10, 'CBB4C 02', 'Lickitung', 871607, 'Lickitung-V3-CBB4C02'),
  (11, 'CBB4C 02', 'Lickitung', 871608, 'Lickitung-V4-CBB4C02'),
  (12, 'CBB4C 02', 'Lickitung', 871609, 'Lickitung-V5-CBB4C02'),
  (13, 'CBB4C 02', 'Lickitung', 871610, 'Lickitung-V6-CBB4C02'),
  (14, 'CBB4C 02', 'Lickitung', 871611, 'Lickitung-V7-CBB4C02'),
  (15, 'CBB4C 03', 'Pinsir', 871612, 'Pinsir-V1-CBB4C03'),
  (16, 'CBB4C 03', 'Pinsir', 871613, 'Pinsir-V2-CBB4C03'),
  (17, 'CBB4C 03', 'Pinsir', 871614, 'Pinsir-V3-CBB4C03'),
  (18, 'CBB4C 03', 'Pinsir', 871615, 'Pinsir-V4-CBB4C03'),
  (19, 'CBB4C 03', 'Pinsir', 871616, 'Pinsir-V5-CBB4C03'),
  (20, 'CBB4C 03', 'Pinsir', 871617, 'Pinsir-V6-CBB4C03'),
  (21, 'CBB4C 03', 'Pinsir', 871618, 'Pinsir-V7-CBB4C03'),
  (22, 'CBB4C 04', 'Eevee', 871619, 'Eevee-V1-CBB4C04'),
  (23, 'CBB4C 04', 'Eevee', 871620, 'Eevee-V2-CBB4C04'),
  (24, 'CBB4C 04', 'Eevee', 871621, 'Eevee-V3-CBB4C04'),
  (25, 'CBB4C 04', 'Eevee', 871622, 'Eevee-V4-CBB4C04'),
  (26, 'CBB4C 04', 'Eevee', 871623, 'Eevee-V5-CBB4C04'),
  (27, 'CBB4C 04', 'Eevee', 871624, 'Eevee-V6-CBB4C04'),
  (28, 'CBB4C 04', 'Eevee', 871625, 'Eevee-V7-CBB4C04'),
  (29, 'CBB4C 05', 'Wooper di Paldea', 871626, 'Paldean-Wooper-V1-CBB4C05'),
  (30, 'CBB4C 05', 'Wooper di Paldea', 871627, 'Paldean-Wooper-V2-CBB4C05'),
  (31, 'CBB4C 05', 'Wooper di Paldea', 871628, 'Paldean-Wooper-V3-CBB4C05'),
  (32, 'CBB4C 05', 'Wooper di Paldea', 871629, 'Paldean-Wooper-V4-CBB4C05'),
  (33, 'CBB4C 05', 'Wooper di Paldea', 871630, 'Paldean-Wooper-V5-CBB4C05'),
  (34, 'CBB4C 05', 'Wooper di Paldea', 871631, 'Paldean-Wooper-V6-CBB4C05'),
  (35, 'CBB4C 05', 'Wooper di Paldea', 871632, 'Paldean-Wooper-V7-CBB4C05'),
  (36, 'CBB4C 06', 'Torkoal', 871633, 'Torkoal-V1-CBB4C06'),
  (37, 'CBB4C 06', 'Torkoal', 871634, 'Torkoal-V2-CBB4C06'),
  (38, 'CBB4C 06', 'Torkoal', 871635, 'Torkoal-V3-CBB4C06'),
  (39, 'CBB4C 06', 'Torkoal', 871636, 'Torkoal-V4-CBB4C06'),
  (40, 'CBB4C 06', 'Torkoal', 871637, 'Torkoal-V5-CBB4C06'),
  (41, 'CBB4C 06', 'Torkoal', 871638, 'Torkoal-V6-CBB4C06'),
  (42, 'CBB4C 06', 'Torkoal', 871639, 'Torkoal-V7-CBB4C06'),
  (43, 'CBB4C 07', 'Relicanth', 871640, 'Relicanth-V1-CBB4C07'),
  (44, 'CBB4C 07', 'Relicanth', 871641, 'Relicanth-V2-CBB4C07'),
  (45, 'CBB4C 07', 'Relicanth', 871642, 'Relicanth-V3-CBB4C07'),
  (46, 'CBB4C 07', 'Relicanth', 871643, 'Relicanth-V4-CBB4C07'),
  (47, 'CBB4C 07', 'Relicanth', 871644, 'Relicanth-V5-CBB4C07'),
  (48, 'CBB4C 07', 'Relicanth', 871645, 'Relicanth-V6-CBB4C07'),
  (49, 'CBB4C 07', 'Relicanth', 871646, 'Relicanth-V7-CBB4C07'),
  (50, 'CBB4C 08', 'Grotle', 871647, 'Grotle-V1-CBB4C08'),
  (51, 'CBB4C 08', 'Grotle', 871648, 'Grotle-V2-CBB4C08'),
  (52, 'CBB4C 08', 'Grotle', 871649, 'Grotle-V3-CBB4C08'),
  (53, 'CBB4C 08', 'Grotle', 871650, 'Grotle-V4-CBB4C08'),
  (54, 'CBB4C 08', 'Grotle', 871651, 'Grotle-V5-CBB4C08'),
  (55, 'CBB4C 08', 'Grotle', 871652, 'Grotle-V6-CBB4C08'),
  (56, 'CBB4C 08', 'Grotle', 871653, 'Grotle-V7-CBB4C08'),
  (57, 'CBB4C 09', 'Infernape', 871654, 'Infernape-V1-CBB4C09'),
  (58, 'CBB4C 09', 'Infernape', 871655, 'Infernape-V2-CBB4C09'),
  (59, 'CBB4C 09', 'Infernape', 871656, 'Infernape-V3-CBB4C09'),
  (60, 'CBB4C 09', 'Infernape', 871657, 'Infernape-V4-CBB4C09'),
  (61, 'CBB4C 09', 'Infernape', 871658, 'Infernape-V5-CBB4C09'),
  (62, 'CBB4C 09', 'Infernape', 871659, 'Infernape-V6-CBB4C09'),
  (63, 'CBB4C 09', 'Infernape', 871660, 'Infernape-V7-CBB4C09'),
  (64, 'CBB4C 10', 'Chatot', 871661, 'Chatot-V1-CBB4C10'),
  (65, 'CBB4C 10', 'Chatot', 871662, 'Chatot-V2-CBB4C10'),
  (66, 'CBB4C 10', 'Chatot', 871663, 'Chatot-V3-CBB4C10'),
  (67, 'CBB4C 10', 'Chatot', 871664, 'Chatot-V4-CBB4C10'),
  (68, 'CBB4C 10', 'Chatot', 871665, 'Chatot-V5-CBB4C10'),
  (69, 'CBB4C 10', 'Chatot', 871666, 'Chatot-V6-CBB4C10'),
  (70, 'CBB4C 10', 'Chatot', 871667, 'Chatot-V7-CBB4C10'),
  (71, 'CBB4C 11', 'Probopass', 871668, 'Probopass-V1-CBB4C11'),
  (72, 'CBB4C 11', 'Probopass', 871669, 'Probopass-V2-CBB4C11'),
  (73, 'CBB4C 11', 'Probopass', 871670, 'Probopass-V3-CBB4C11'),
  (74, 'CBB4C 11', 'Probopass', 871671, 'Probopass-V4-CBB4C11'),
  (75, 'CBB4C 11', 'Probopass', 871672, 'Probopass-V5-CBB4C11'),
  (76, 'CBB4C 11', 'Probopass', 871673, 'Probopass-V6-CBB4C11'),
  (77, 'CBB4C 11', 'Probopass', 871674, 'Probopass-V7-CBB4C11'),
  (78, 'CBB4C 12', 'Froslass', 871675, 'Froslass-V1-CBB4C12'),
  (79, 'CBB4C 12', 'Froslass', 871676, 'Froslass-V2-CBB4C12'),
  (80, 'CBB4C 12', 'Froslass', 871677, 'Froslass-V3-CBB4C12'),
  (81, 'CBB4C 12', 'Froslass', 871678, 'Froslass-V4-CBB4C12'),
  (82, 'CBB4C 12', 'Froslass', 871679, 'Froslass-V5-CBB4C12'),
  (83, 'CBB4C 12', 'Froslass', 871680, 'Froslass-V6-CBB4C12'),
  (84, 'CBB4C 12', 'Froslass', 871681, 'Froslass-V7-CBB4C12'),
  (85, 'CBB4C 13', 'Phione', 871682, 'Phione-V1-CBB4C13'),
  (86, 'CBB4C 13', 'Phione', 871683, 'Phione-V2-CBB4C13'),
  (87, 'CBB4C 13', 'Phione', 871684, 'Phione-V3-CBB4C13'),
  (88, 'CBB4C 13', 'Phione', 871685, 'Phione-V4-CBB4C13'),
  (89, 'CBB4C 13', 'Phione', 871686, 'Phione-V5-CBB4C13'),
  (90, 'CBB4C 13', 'Phione', 871687, 'Phione-V6-CBB4C13'),
  (91, 'CBB4C 13', 'Phione', 871688, 'Phione-V7-CBB4C13'),
  (92, 'CBB4C 14', 'Excadrill', 871689, 'Excadrill-V1-CBB4C14'),
  (93, 'CBB4C 14', 'Excadrill', 871690, 'Excadrill-V2-CBB4C14'),
  (94, 'CBB4C 14', 'Excadrill', 871691, 'Excadrill-V3-CBB4C14'),
  (95, 'CBB4C 14', 'Excadrill', 871692, 'Excadrill-V4-CBB4C14'),
  (96, 'CBB4C 14', 'Excadrill', 871693, 'Excadrill-V5-CBB4C14'),
  (97, 'CBB4C 14', 'Excadrill', 871694, 'Excadrill-V6-CBB4C14'),
  (98, 'CBB4C 14', 'Excadrill', 871695, 'Excadrill-V7-CBB4C14'),
  (99, 'CBB4C 15', 'Minccino', 871696, 'Minccino-V1-CBB4C15'),
  (100, 'CBB4C 15', 'Minccino', 871697, 'Minccino-V2-CBB4C15'),
  (101, 'CBB4C 15', 'Minccino', 871698, 'Minccino-V3-CBB4C15'),
  (102, 'CBB4C 15', 'Minccino', 871699, 'Minccino-V4-CBB4C15'),
  (103, 'CBB4C 15', 'Minccino', 871700, 'Minccino-V5-CBB4C15'),
  (104, 'CBB4C 15', 'Minccino', 871701, 'Minccino-V6-CBB4C15'),
  (105, 'CBB4C 15', 'Minccino', 871702, 'Minccino-V7-CBB4C15'),
  (106, 'CBB4C 16', 'Cinccino', 871703, 'Cinccino-V1-CBB4C16'),
  (107, 'CBB4C 16', 'Cinccino', 871704, 'Cinccino-V2-CBB4C16'),
  (108, 'CBB4C 16', 'Cinccino', 871705, 'Cinccino-V3-CBB4C16'),
  (109, 'CBB4C 16', 'Cinccino', 871706, 'Cinccino-V4-CBB4C16'),
  (110, 'CBB4C 16', 'Cinccino', 871707, 'Cinccino-V5-CBB4C16'),
  (111, 'CBB4C 16', 'Cinccino', 871708, 'Cinccino-V6-CBB4C16'),
  (112, 'CBB4C 16', 'Cinccino', 871709, 'Cinccino-V7-CBB4C16'),
  (113, 'CBB4C 17', 'Deerling', 871710, 'Deerling-V1-CBB4C17'),
  (114, 'CBB4C 17', 'Deerling', 871711, 'Deerling-V2-CBB4C17'),
  (115, 'CBB4C 17', 'Deerling', 871712, 'Deerling-V3-CBB4C17'),
  (116, 'CBB4C 17', 'Deerling', 871713, 'Deerling-V4-CBB4C17'),
  (117, 'CBB4C 17', 'Deerling', 871714, 'Deerling-V5-CBB4C17'),
  (118, 'CBB4C 17', 'Deerling', 871715, 'Deerling-V6-CBB4C17'),
  (119, 'CBB4C 17', 'Deerling', 871716, 'Deerling-V7-CBB4C17'),
  (120, 'CBB4C 18', 'Sawsbuck', 871717, 'Sawsbuck-V1-CBB4C178'),
  (121, 'CBB4C 18', 'Sawsbuck', 871718, 'Sawsbuck-V2-CBB4C18'),
  (122, 'CBB4C 18', 'Sawsbuck', 871719, 'Sawsbuck-V3-CBB4C18'),
  (123, 'CBB4C 18', 'Sawsbuck', 871720, 'Sawsbuck-V4-CBB4C18'),
  (124, 'CBB4C 18', 'Sawsbuck', 871721, 'Sawsbuck-V5-CBB4C18'),
  (125, 'CBB4C 18', 'Sawsbuck', 871722, 'Sawsbuck-V6-CBB4C18'),
  (126, 'CBB4C 18', 'Sawsbuck', 871723, 'Sawsbuck-V7-CBB4C18'),
  (127, 'CBB4C 19', 'Heliolisk', 871724, 'Heliolisk-V1-CBB4C19'),
  (128, 'CBB4C 19', 'Heliolisk', 871725, 'Heliolisk-V2-CBB4C19'),
  (129, 'CBB4C 19', 'Heliolisk', 871726, 'Heliolisk-V3-CBB4C19'),
  (130, 'CBB4C 19', 'Heliolisk', 871727, 'Heliolisk-V4-CBB4C19'),
  (131, 'CBB4C 19', 'Heliolisk', 871728, 'Heliolisk-V5-CBB4C19'),
  (132, 'CBB4C 19', 'Heliolisk', 871729, 'Heliolisk-V6-CBB4C19'),
  (133, 'CBB4C 19', 'Heliolisk', 871730, 'Heliolisk-V7-CBB4C19'),
  (134, 'CBB4C 20', 'Litten', 871731, 'Litten-V1-CBB4C20'),
  (135, 'CBB4C 20', 'Litten', 871732, 'Litten-V2-CBB4C20'),
  (136, 'CBB4C 20', 'Litten', 871733, 'Litten-V3-CBB4C20'),
  (137, 'CBB4C 20', 'Litten', 871734, 'Litten-V4-CBB4C20'),
  (138, 'CBB4C 20', 'Litten', 871735, 'Litten-V5-CBB4C20'),
  (139, 'CBB4C 20', 'Litten', 871736, 'Litten-V6-CBB4C20'),
  (140, 'CBB4C 20', 'Litten', 871737, 'Litten-V7-CBB4C20'),
  (141, 'CBB4C 21', 'Charjabug', 871738, 'Charjabug-V1-CBB4C21'),
  (142, 'CBB4C 21', 'Charjabug', 871739, 'Charjabug-V2-CBB4C21'),
  (143, 'CBB4C 21', 'Charjabug', 871740, 'Charjabug-V3-CBB4C21'),
  (144, 'CBB4C 21', 'Charjabug', 871741, 'Charjabug-V4-CBB4C21'),
  (145, 'CBB4C 21', 'Charjabug', 871742, 'Charjabug-V5-CBB4C21'),
  (146, 'CBB4C 21', 'Charjabug', 871743, 'Charjabug-V6-CBB4C21'),
  (147, 'CBB4C 21', 'Charjabug', 871744, 'Charjabug-V7-CBB4C21'),
  (148, 'CBB4C 22', 'Cutiefly', 871745, 'Cutiefly-V1-CBB4C22'),
  (149, 'CBB4C 22', 'Cutiefly', 871746, 'Cutiefly-V2-CBB4C22'),
  (150, 'CBB4C 22', 'Cutiefly', 871747, 'Cutiefly-V3-CBB4C22'),
  (151, 'CBB4C 22', 'Cutiefly', 871748, 'Cutiefly-V4-CBB4C22'),
  (152, 'CBB4C 22', 'Cutiefly', 871749, 'Cutiefly-V5-CBB4C22'),
  (153, 'CBB4C 22', 'Cutiefly', 871750, 'Cutiefly-V6-CBB4C22'),
  (154, 'CBB4C 22', 'Cutiefly', 871751, 'Cutiefly-V7-CBB4C22'),
  (155, 'CBB4C 23', 'Mudsdale', 871752, 'Mudsdale-V1-CBB4C23'),
  (156, 'CBB4C 23', 'Mudsdale', 871753, 'Mudsdale-V2-CBB4C23'),
  (157, 'CBB4C 23', 'Mudsdale', 871754, 'Mudsdale-V3-CBB4C23'),
  (158, 'CBB4C 23', 'Mudsdale', 871755, 'Mudsdale-V4-CBB4C23'),
  (159, 'CBB4C 23', 'Mudsdale', 871756, 'Mudsdale-V5-CBB4C23'),
  (160, 'CBB4C 23', 'Mudsdale', 871757, 'Mudsdale-V6-CBB4C23'),
  (161, 'CBB4C 23', 'Mudsdale', 871758, 'Mudsdale-V7-CBB4C23'),
  (162, 'CBB4C 24', 'Meltan', 871759, 'Meltan-V1-CBB4C24'),
  (163, 'CBB4C 24', 'Meltan', 871760, 'Meltan-V2-CBB4C24'),
  (164, 'CBB4C 24', 'Meltan', 871761, 'Meltan-V3-CBB4C24'),
  (165, 'CBB4C 24', 'Meltan', 871762, 'Meltan-V4-CBB4C24'),
  (166, 'CBB4C 24', 'Meltan', 871763, 'Meltan-V5-CBB4C24'),
  (167, 'CBB4C 24', 'Meltan', 871764, 'Meltan-V6-CBB4C24'),
  (168, 'CBB4C 24', 'Meltan', 871765, 'Meltan-V7-CBB4C24'),
  (169, 'CBB4C 25', 'Cramorant', 871766, 'Cramorant-V1-CBB4C25'),
  (170, 'CBB4C 25', 'Cramorant', 871767, 'Cramorant-V2-CBB4C25'),
  (171, 'CBB4C 25', 'Cramorant', 871768, 'Cramorant-V3-CBB4C25'),
  (172, 'CBB4C 25', 'Cramorant', 871769, 'Cramorant-V4-CBB4C25'),
  (173, 'CBB4C 25', 'Cramorant', 871770, 'Cramorant-V5-CBB4C25'),
  (174, 'CBB4C 25', 'Cramorant', 871771, 'Cramorant-V6-CBB4C25'),
  (175, 'CBB4C 25', 'Cramorant', 871772, 'Cramorant-V7-CBB4C25'),
  (176, 'CBB4C 26', 'Snom', 871773, 'Snom-V1-CBB4C26'),
  (177, 'CBB4C 26', 'Snom', 871774, 'Snom-V2-CBB4C26'),
  (178, 'CBB4C 26', 'Snom', 871775, 'Snom-V3-CBB4C26'),
  (179, 'CBB4C 26', 'Snom', 871776, 'Snom-V4-CBB4C26'),
  (180, 'CBB4C 26', 'Snom', 871777, 'Snom-V5-CBB4C26'),
  (181, 'CBB4C 26', 'Snom', 871778, 'Snom-V6-CBB4C26'),
  (182, 'CBB4C 26', 'Snom', 871779, 'Snom-V7-CBB4C26'),
  (183, 'CBB4C 27', 'Enamorus', 871780, 'Enamorus-V1-CBB4C27'),
  (184, 'CBB4C 27', 'Enamorus', 871781, 'Enamorus-V2-CBB4C27'),
  (185, 'CBB4C 27', 'Enamorus', 871782, 'Enamorus-V3-CBB4C27'),
  (186, 'CBB4C 27', 'Enamorus', 871783, 'Enamorus-V4-CBB4C27'),
  (187, 'CBB4C 27', 'Enamorus', 871784, 'Enamorus-V5-CBB4C27'),
  (188, 'CBB4C 27', 'Enamorus', 871785, 'Enamorus-V6-CBB4C27'),
  (189, 'CBB4C 27', 'Enamorus', 871786, 'Enamorus-V7-CBB4C27'),
  (190, 'CBB4C 28', 'Crinealato', 871787, 'Flutter-Mane-V1-CBB4C28'),
  (191, 'CBB4C 28', 'Crinealato', 871788, 'Flutter-Mane-V2-CBB4C28'),
  (192, 'CBB4C 28', 'Crinealato', 871789, 'Flutter-Mane-V3-CBB4C28'),
  (193, 'CBB4C 28', 'Crinealato', 871790, 'Flutter-Mane-V4-CBB4C28'),
  (194, 'CBB4C 28', 'Crinealato', 871791, 'Flutter-Mane-V5-CBB4C28'),
  (195, 'CBB4C 28', 'Crinealato', 871792, 'Flutter-Mane-V6-CBB4C28'),
  (196, 'CBB4C 28', 'Crinealato', 871793, 'Flutter-Mane-V7-CBB4C28')
  ) as p (numero, codice, nome, prodotto, pagina);

-- Le carte del gruppo di questo set danno la loro foto al catalogo (sql/137)
do $do$
declare
  r record;
begin
  for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
            where split_part(split_part(c.url, '?', 1), '/', 8) = 'Gem-Pack-Vol-4'
            order by c.ultimo_controllo nulls first, c.id loop
    perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
  end loop;
end
$do$;

commit;

-- Controllo (non cambia niente): 196 righe nel catalogo, tutte col numero di prodotto, e quante hanno già una foto. Poi le carte
-- di questo set che il gruppo ha già, e quante di loro il catalogo riconosce.
select count(*) as righe, count(s.cardmarket_id) as con_prodotto, count(s.immagine) as con_foto,
       (select count(*) from public.carte c where c.codice ilike 'CBB4C%') as carte_del_gruppo,
       (select count(*) from public.carte c where c.codice ilike 'CBB4C%'
           and exists (select 1 from public.set_carte x where x.sigla = 'CBB4C@CHN' and public._pagina_carta(x.cardmarket_url) = public._pagina_carta(c.url))) as riconosciute
  from public.set_carte s
 where s.sigla = 'CBB4C@CHN';
