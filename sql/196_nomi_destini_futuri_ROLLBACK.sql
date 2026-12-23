-- ============================================================================
-- ROLLBACK della 196 — le 198 righe di Destini Futuri (NXD) tornano a nome e rarità
-- letti sul DB il 23/12/2026 (quelli di Vittorie Regali).
-- Cambia solo le righe ancora come le ha scritte la 196; se non sono 198 si ferma.
-- ============================================================================

do $$
declare
    v_righe integer;
begin
    update public.set_carte s
       set nome = n.nome, rarita = n.rarita, aggiornato_il = now()
      from (values
        -- numero, nome e rarità giusti (sql/196), nome e rarità di prima
        (1, 'Pinsir', 'Rare', 'Sewaddle', 'Common'),
        (2, 'Seedot', 'Common', 'Swadloon', 'Uncommon'),
        (3, 'Kricketot', 'Common', 'Leavanny', 'Rare'),
        (4, 'Kricketune', 'Uncommon', 'Petilil', 'Common'),
        (5, 'Shaymin-EX', 'Rare', 'Lilligant', 'Rare'),
        (6, 'Pansage', 'Common', 'Dwebble', 'Common'),
        (7, 'Simisage', 'Rare', 'Crustle', 'Uncommon'),
        (8, 'Foongus', 'Common', 'Karrablast', 'Common'),
        (9, 'Amoonguss', 'Rare', 'Foongus', 'Common'),
        (10, 'Growlithe', 'Common', 'Amoonguss', 'Uncommon'),
        (11, 'Growlithe', 'Common', 'Shelmet', 'Common'),
        (12, 'Arcanine', 'Rare', 'Accelgor', 'Rare'),
        (13, 'Arcanine', 'Uncommon', 'Virizion', 'Rare'),
        (14, 'Moltres', 'Rare', 'Victini', 'Rare'),
        (15, 'Pansear', 'Common', 'Victini', 'Rare'),
        (16, 'Simisear', 'Rare', 'Pansear', 'Common'),
        (17, 'Darumaka', 'Common', 'Simisear', 'Uncommon'),
        (18, 'Litwick', 'Common', 'Heatmor', 'Uncommon'),
        (19, 'Lampent', 'Uncommon', 'Larvesta', 'Common'),
        (20, 'Chandelure', 'Rare', 'Larvesta', 'Common'),
        (21, 'Reshiram', 'Rare', 'Volcarona', 'Rare'),
        (22, 'Reshiram-EX', 'Rare', 'Tympole', 'Common'),
        (23, 'Staryu', 'Common', 'Palpitoad', 'Uncommon'),
        (24, 'Starmie', 'Uncommon', 'Seismitoad', 'Rare'),
        (25, 'Lapras', 'Rare', 'Tirtouga', 'Uncommon'),
        (26, 'Lapras', 'Uncommon', 'Carracosta', 'Rare'),
        (27, 'Articuno', 'Rare', 'Vanillite', 'Common'),
        (28, 'Panpour', 'Common', 'Vanillish', 'Uncommon'),
        (29, 'Simipour', 'Rare', 'Vanilluxe', 'Rare'),
        (30, 'Basculin', 'Uncommon', 'Frillish', 'Common'),
        (31, 'Vanillite', 'Common', 'Jellicent', 'Rare'),
        (32, 'Vanillish', 'Uncommon', 'Cryogonal', 'Uncommon'),
        (33, 'Vanilluxe', 'Rare', 'Cryogonal', 'Rare'),
        (34, 'Frillish', 'Uncommon', 'Kyurem', 'Rare'),
        (35, 'Jellicent', 'Rare', 'Blitzle', 'Common'),
        (36, 'Cubchoo', 'Common', 'Zebstrika', 'Rare'),
        (37, 'Beartic', 'Rare', 'Emolga', 'Uncommon'),
        (38, 'Kyurem-EX', 'Rare', 'Tynamo', 'Common'),
        (39, 'Pikachu', 'Common', 'Tynamo', 'Common'),
        (40, 'Raichu', 'Uncommon', 'Eelektrik', 'Uncommon'),
        (41, 'Zapdos', 'Rare', 'Eelektross', 'Rare'),
        (42, 'Shinx', 'Common', 'Stunfisk', 'Common'),
        (43, 'Shinx', 'Common', 'Victini', 'Rare'),
        (44, 'Luxio', 'Uncommon', 'Yamask', 'Common'),
        (45, 'Luxio', 'Uncommon', 'Yamask', 'Common'),
        (46, 'Luxray', 'Rare', 'Cofagrigus', 'Rare'),
        (47, 'Blitzle', 'Common', 'Cofagrigus', 'Rare'),
        (48, 'Zebstrika', 'Rare', 'Trubbish', 'Common'),
        (49, 'Emolga', 'Uncommon', 'Garbodor', 'Uncommon'),
        (50, 'Zekrom', 'Rare', 'Solosis', 'Common'),
        (51, 'Zekrom-EX', 'Rare', 'Duosion', 'Uncommon'),
        (52, 'Grimer', 'Common', 'Reuniclus', 'Rare'),
        (53, 'Muk', 'Rare', 'Reuniclus', 'Rare'),
        (54, 'Mewtwo-EX', 'Rare', 'Elgyem', 'Common'),
        (55, 'Ralts', 'Common', 'Elgyem', 'Common'),
        (56, 'Kirlia', 'Uncommon', 'Beheeyem', 'Rare'),
        (57, 'Gardevoir', 'Rare', 'Litwick', 'Common'),
        (58, 'Munna', 'Common', 'Litwick', 'Common'),
        (59, 'Musharna', 'Rare', 'Lampent', 'Uncommon'),
        (60, 'Darmanitan', 'Rare', 'Chandelure', 'Rare'),
        (61, 'Elgyem', 'Common', 'Gigalith', 'Rare'),
        (62, 'Beheeyem', 'Rare', 'Timburr', 'Common'),
        (63, 'Riolu', 'Common', 'Gurdurr', 'Uncommon'),
        (64, 'Lucario', 'Rare', 'Conkeldurr', 'Rare'),
        (65, 'Hippopotas', 'Common', 'Conkeldurr', 'Rare'),
        (66, 'Hippowdon', 'Uncommon', 'Archen', 'Uncommon'),
        (67, 'Mienfoo', 'Common', 'Archeops', 'Rare'),
        (68, 'Mienshao', 'Uncommon', 'Stunfisk', 'Uncommon'),
        (69, 'Sneasel', 'Common', 'Mienfoo', 'Common'),
        (70, 'Weavile', 'Rare', 'Mienshao', 'Uncommon'),
        (71, 'Nuzleaf', 'Uncommon', 'Golett', 'Common'),
        (72, 'Shiftry', 'Rare', 'Golurk', 'Rare'),
        (73, 'Scraggy', 'Uncommon', 'Terrakion', 'Rare'),
        (74, 'Scrafty', 'Rare', 'Landorus', 'Rare'),
        (75, 'Bronzor', 'Common', 'Pawniard', 'Common'),
        (76, 'Bronzong', 'Rare', 'Bisharp', 'Uncommon'),
        (77, 'Ferroseed', 'Common', 'Deino', 'Common'),
        (78, 'Jigglypuff', 'Uncommon', 'Zweilous', 'Uncommon'),
        (79, 'Wigglytuff', 'Rare', 'Hydreigon', 'Rare'),
        (80, 'Meowth', 'Common', 'Escavalier', 'Rare'),
        (81, 'Persian', 'Rare', 'Pawniard', 'Common'),
        (82, 'Regigigas-EX', 'Rare', 'Bisharp', 'Rare'),
        (83, 'Pidove', 'Common', 'Durant', 'Uncommon'),
        (84, 'Minccino', 'Uncommon', 'Cobalion', 'Rare'),
        (85, 'Cinccino', 'Rare', 'Audino', 'Uncommon'),
        (86, 'Spighetto', 'Uncommon', 'Axew', 'Common'),
        (87, 'Condividi Esperienza', 'Uncommon', 'Fraxure', 'Uncommon'),
        (88, 'Peso Ball', 'Uncommon', 'Haxorus', 'Rare'),
        (89, 'Level Ball', 'Uncommon', 'Druddigon', 'Rare'),
        (90, 'Centro Pokémon', 'Uncommon', 'Fossiltappo', 'Uncommon'),
        (91, 'Ponte Freccialuce', 'Uncommon', 'Evolcondensa', 'Uncommon'),
        (92, 'Energia Incolore doppia', 'Uncommon', 'N', 'Uncommon'),
        (93, 'Energia Prisma', 'Uncommon', 'Fossilpiuma', 'Uncommon'),
        (94, 'Shaymin-EX', 'Ultra Rare', 'Bitorzolelmo', 'Uncommon'),
        (95, 'Reshiram-EX', 'Ultra Rare', 'Super Amo', 'Uncommon'),
        (96, 'Kyurem-EX', 'Ultra Rare', 'Interpoké', 'Uncommon'),
        (97, 'Zekrom-EX', 'Ultra Rare', 'Virizion', 'Ultra Rare'),
        (98, 'Mewtwo-EX', 'Ultra Rare', 'Victini', 'Ultra Rare'),
        (99, 'Regigigas-EX', 'Ultra Rare', 'Terrakion', 'Ultra Rare'),
        (100, 'Emboar', 'Secret Rare', 'Cobalion', 'Ultra Rare'),
        (101, 'Chandelure', 'Secret Rare', 'N', 'Ultra Rare'),
        (102, 'Zoroark', 'Secret Rare', 'Meowth', 'Secret Rare')
      ) as n(numero, nome_prima, rarita_prima, nome, rarita)
     where s.sigla = 'NXD' and s.numero = n.numero
       and s.variante in ('normale', 'reverse')
       and s.nome = n.nome_prima and s.rarita = n.rarita_prima;
    get diagnostics v_righe = row_count;
    if v_righe <> 198 then
        raise exception '196 ROLLBACK: righe trovate % invece di 198, non cambia niente', v_righe;
    end if;
end $$;

-- Controllo (non cambia niente): 201 righe, 198 col nome di Vittorie Regali
select count(*) as righe,
       count(*) filter (where exists (
           select 1 from public.set_carte v
            where v.sigla = 'NVI' and v.numero = s.numero and v.nome = s.nome)) as col_nome_di_nvi
  from public.set_carte s
 where s.sigla = 'NXD';
