-- ============================================================================
-- 196 (23/12/2026) — DESTINI FUTURI (NXD): I NOMI E LE RARITÀ DELLE SUE CARTE (già lanciata)
--
-- Letto sul DB LIVE il 23/12: le righe NXD hanno numero di prodotto e foto giusti
-- (280226…280328 in fila, foto TCGdex bw4), ma nome e rarità erano quelli di Vittorie
-- Regali (NVI): NXD 1 era "Sewaddle, Common", ed è Pinsir, Rare. Sono 198 righe su 201;
-- erano già giuste la 54 holo-jumbo, la 90 reverse-pokemon-center e la 103.
-- Controllati tutti i set europei (180 col catalogo, numero per numero; 38 raccolte, che il
-- catalogo non ha, con la pagina Cardmarket): è l'unico coi nomi di un altro.
--
-- Nomi giusti da tre fonti d'accordo su tutte le 103 carte: indice del catalogo, righe
-- con numero di prodotto nella copia del catalogo, elenco inglese del set.
-- Rarità scritte come negli altri set Nero e Bianco: normali, holo ed EX rare "Rare",
-- EX a figura intera (94-99) "Ultra Rare", segrete (100-103) "Secret Rare".
--
-- COSA FA: solo nome e rarita di set_carte, solo set NXD. Una riga cambia se ha ancora
-- nome e rarità letti il 23/12; se non sono 198 si ferma e non cambia niente.
-- Nessuna carta né wishlist del gruppo è di questo set. I lavori notturni del catalogo
-- riempiono solo i campi vuoti: non rimettono i nomi vecchi.
-- Ritorno indietro: 196_nomi_destini_futuri_ROLLBACK.sql.
-- ============================================================================

do $$
declare
    v_righe integer;
begin
    update public.set_carte s
       set nome = n.nome, rarita = n.rarita, aggiornato_il = now()
      from (values
        -- numero, nome e rarità di prima (Vittorie Regali), nome e rarità giusti
        (1, 'Sewaddle', 'Common', 'Pinsir', 'Rare'),
        (2, 'Swadloon', 'Uncommon', 'Seedot', 'Common'),
        (3, 'Leavanny', 'Rare', 'Kricketot', 'Common'),
        (4, 'Petilil', 'Common', 'Kricketune', 'Uncommon'),
        (5, 'Lilligant', 'Rare', 'Shaymin-EX', 'Rare'),
        (6, 'Dwebble', 'Common', 'Pansage', 'Common'),
        (7, 'Crustle', 'Uncommon', 'Simisage', 'Rare'),
        (8, 'Karrablast', 'Common', 'Foongus', 'Common'),
        (9, 'Foongus', 'Common', 'Amoonguss', 'Rare'),
        (10, 'Amoonguss', 'Uncommon', 'Growlithe', 'Common'),
        (11, 'Shelmet', 'Common', 'Growlithe', 'Common'),
        (12, 'Accelgor', 'Rare', 'Arcanine', 'Rare'),
        (13, 'Virizion', 'Rare', 'Arcanine', 'Uncommon'),
        (14, 'Victini', 'Rare', 'Moltres', 'Rare'),
        (15, 'Victini', 'Rare', 'Pansear', 'Common'),
        (16, 'Pansear', 'Common', 'Simisear', 'Rare'),
        (17, 'Simisear', 'Uncommon', 'Darumaka', 'Common'),
        (18, 'Heatmor', 'Uncommon', 'Litwick', 'Common'),
        (19, 'Larvesta', 'Common', 'Lampent', 'Uncommon'),
        (20, 'Larvesta', 'Common', 'Chandelure', 'Rare'),
        (21, 'Volcarona', 'Rare', 'Reshiram', 'Rare'),
        (22, 'Tympole', 'Common', 'Reshiram-EX', 'Rare'),
        (23, 'Palpitoad', 'Uncommon', 'Staryu', 'Common'),
        (24, 'Seismitoad', 'Rare', 'Starmie', 'Uncommon'),
        (25, 'Tirtouga', 'Uncommon', 'Lapras', 'Rare'),
        (26, 'Carracosta', 'Rare', 'Lapras', 'Uncommon'),
        (27, 'Vanillite', 'Common', 'Articuno', 'Rare'),
        (28, 'Vanillish', 'Uncommon', 'Panpour', 'Common'),
        (29, 'Vanilluxe', 'Rare', 'Simipour', 'Rare'),
        (30, 'Frillish', 'Common', 'Basculin', 'Uncommon'),
        (31, 'Jellicent', 'Rare', 'Vanillite', 'Common'),
        (32, 'Cryogonal', 'Uncommon', 'Vanillish', 'Uncommon'),
        (33, 'Cryogonal', 'Rare', 'Vanilluxe', 'Rare'),
        (34, 'Kyurem', 'Rare', 'Frillish', 'Uncommon'),
        (35, 'Blitzle', 'Common', 'Jellicent', 'Rare'),
        (36, 'Zebstrika', 'Rare', 'Cubchoo', 'Common'),
        (37, 'Emolga', 'Uncommon', 'Beartic', 'Rare'),
        (38, 'Tynamo', 'Common', 'Kyurem-EX', 'Rare'),
        (39, 'Tynamo', 'Common', 'Pikachu', 'Common'),
        (40, 'Eelektrik', 'Uncommon', 'Raichu', 'Uncommon'),
        (41, 'Eelektross', 'Rare', 'Zapdos', 'Rare'),
        (42, 'Stunfisk', 'Common', 'Shinx', 'Common'),
        (43, 'Victini', 'Rare', 'Shinx', 'Common'),
        (44, 'Yamask', 'Common', 'Luxio', 'Uncommon'),
        (45, 'Yamask', 'Common', 'Luxio', 'Uncommon'),
        (46, 'Cofagrigus', 'Rare', 'Luxray', 'Rare'),
        (47, 'Cofagrigus', 'Rare', 'Blitzle', 'Common'),
        (48, 'Trubbish', 'Common', 'Zebstrika', 'Rare'),
        (49, 'Garbodor', 'Uncommon', 'Emolga', 'Uncommon'),
        (50, 'Solosis', 'Common', 'Zekrom', 'Rare'),
        (51, 'Duosion', 'Uncommon', 'Zekrom-EX', 'Rare'),
        (52, 'Reuniclus', 'Rare', 'Grimer', 'Common'),
        (53, 'Reuniclus', 'Rare', 'Muk', 'Rare'),
        (54, 'Elgyem', 'Common', 'Mewtwo-EX', 'Rare'),
        (55, 'Elgyem', 'Common', 'Ralts', 'Common'),
        (56, 'Beheeyem', 'Rare', 'Kirlia', 'Uncommon'),
        (57, 'Litwick', 'Common', 'Gardevoir', 'Rare'),
        (58, 'Litwick', 'Common', 'Munna', 'Common'),
        (59, 'Lampent', 'Uncommon', 'Musharna', 'Rare'),
        (60, 'Chandelure', 'Rare', 'Darmanitan', 'Rare'),
        (61, 'Gigalith', 'Rare', 'Elgyem', 'Common'),
        (62, 'Timburr', 'Common', 'Beheeyem', 'Rare'),
        (63, 'Gurdurr', 'Uncommon', 'Riolu', 'Common'),
        (64, 'Conkeldurr', 'Rare', 'Lucario', 'Rare'),
        (65, 'Conkeldurr', 'Rare', 'Hippopotas', 'Common'),
        (66, 'Archen', 'Uncommon', 'Hippowdon', 'Uncommon'),
        (67, 'Archeops', 'Rare', 'Mienfoo', 'Common'),
        (68, 'Stunfisk', 'Uncommon', 'Mienshao', 'Uncommon'),
        (69, 'Mienfoo', 'Common', 'Sneasel', 'Common'),
        (70, 'Mienshao', 'Uncommon', 'Weavile', 'Rare'),
        (71, 'Golett', 'Common', 'Nuzleaf', 'Uncommon'),
        (72, 'Golurk', 'Rare', 'Shiftry', 'Rare'),
        (73, 'Terrakion', 'Rare', 'Scraggy', 'Uncommon'),
        (74, 'Landorus', 'Rare', 'Scrafty', 'Rare'),
        (75, 'Pawniard', 'Common', 'Bronzor', 'Common'),
        (76, 'Bisharp', 'Uncommon', 'Bronzong', 'Rare'),
        (77, 'Deino', 'Common', 'Ferroseed', 'Common'),
        (78, 'Zweilous', 'Uncommon', 'Jigglypuff', 'Uncommon'),
        (79, 'Hydreigon', 'Rare', 'Wigglytuff', 'Rare'),
        (80, 'Escavalier', 'Rare', 'Meowth', 'Common'),
        (81, 'Pawniard', 'Common', 'Persian', 'Rare'),
        (82, 'Bisharp', 'Rare', 'Regigigas-EX', 'Rare'),
        (83, 'Durant', 'Uncommon', 'Pidove', 'Common'),
        (84, 'Cobalion', 'Rare', 'Minccino', 'Uncommon'),
        (85, 'Audino', 'Uncommon', 'Cinccino', 'Rare'),
        (86, 'Axew', 'Common', 'Spighetto', 'Uncommon'),
        (87, 'Fraxure', 'Uncommon', 'Condividi Esperienza', 'Uncommon'),
        (88, 'Haxorus', 'Rare', 'Peso Ball', 'Uncommon'),
        (89, 'Druddigon', 'Rare', 'Level Ball', 'Uncommon'),
        (90, 'Fossiltappo', 'Uncommon', 'Centro Pokémon', 'Uncommon'),
        (91, 'Evolcondensa', 'Uncommon', 'Ponte Freccialuce', 'Uncommon'),
        (92, 'N', 'Uncommon', 'Energia Incolore doppia', 'Uncommon'),
        (93, 'Fossilpiuma', 'Uncommon', 'Energia Prisma', 'Uncommon'),
        (94, 'Bitorzolelmo', 'Uncommon', 'Shaymin-EX', 'Ultra Rare'),
        (95, 'Super Amo', 'Uncommon', 'Reshiram-EX', 'Ultra Rare'),
        (96, 'Interpoké', 'Uncommon', 'Kyurem-EX', 'Ultra Rare'),
        (97, 'Virizion', 'Ultra Rare', 'Zekrom-EX', 'Ultra Rare'),
        (98, 'Victini', 'Ultra Rare', 'Mewtwo-EX', 'Ultra Rare'),
        (99, 'Terrakion', 'Ultra Rare', 'Regigigas-EX', 'Ultra Rare'),
        (100, 'Cobalion', 'Ultra Rare', 'Emboar', 'Secret Rare'),
        (101, 'N', 'Ultra Rare', 'Chandelure', 'Secret Rare'),
        (102, 'Meowth', 'Secret Rare', 'Zoroark', 'Secret Rare')
      ) as n(numero, nome_prima, rarita_prima, nome, rarita)
     where s.sigla = 'NXD' and s.numero = n.numero
       and s.variante in ('normale', 'reverse')
       and s.nome = n.nome_prima and s.rarita = n.rarita_prima;
    get diagnostics v_righe = row_count;
    if v_righe <> 198 then
        raise exception '196: righe trovate % invece di 198, non cambia niente', v_righe;
    end if;
end $$;

-- Controllo (non cambia niente): 201 righe, 0 col nome di Vittorie Regali
select count(*) as righe,
       count(*) filter (where exists (
           select 1 from public.set_carte v
            where v.sigla = 'NVI' and v.numero = s.numero and v.nome = s.nome)) as col_nome_di_nvi
  from public.set_carte s
 where s.sigla = 'NXD';
