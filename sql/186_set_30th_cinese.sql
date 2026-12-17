-- 186 — Due espansioni cinesi nuove: 30° Anniversario in cinese semplificato (30THC@CHN) e le sue
-- Promo (30TH-P@CHN) (17/12/2026, fase 6 roadmap ricerca carte, gruppo B; deciso con Claudio).
-- Letto il 17/12/2026 col Chrome di Claudio dagli elenchi Cardmarket in ordine di numero di collezione:
--   30th-Celebration-Simplified-Chinese        176 pagine su 176: 30thC 001-165, poi 3 Mew "RGB"
--                                              (R/G/B) e 8 Energie base senza numero (DAR, FIG, …)
--   30th-Celebration-Simplified-Chinese-Promo   37 pagine su 37: 30th-P 001-037
-- Stesse regole della 174/185: una riga per pagina, numero progressivo nell'ordine di Cardmarket
-- (per le 11 carte senza numero: 166-176), codice "30THC 001" / "30TH-P 001" (maiuscolo; per le carte senza
-- numero il codice di Cardmarket senza la barra, es. "30THC RRGB", perché il codice di Bindex non la
-- accetta), variante 'normale', nome come lo scrive Cardmarket.
-- Uscita del set: 16/09/2026 (pagina dell'espansione su Cardmarket); delle Promo non c'è la data.
-- Le 36 carte del gruppo usano già queste pagine (34 del set, 2 delle Promo).
-- Verificato sul DB il 17/12: le due sigle non esistono; nessuno dei 213 numeri di prodotto è in Bindex.
-- Rollback: 186_set_30th_cinese_ROLLBACK.sql.

begin;

do $$
begin
    if exists (select 1 from public.set_espansioni where sigla in ('30THC@CHN', '30TH-P@CHN')) then
        raise exception 'Una delle due sigle esiste già: niente da fare';
    end if;
end $$;

create temp table _set_186 (sigla text, esp text, nome text, totale integer, data_uscita date, lingua text) on commit drop;
insert into _set_186 values
  ('30THC@CHN', '30th-Celebration-Simplified-Chinese', '30th Celebration', 176, '2026-09-16', 'CHN'),
  ('30TH-P@CHN', '30th-Celebration-Simplified-Chinese-Promo', '30th Celebration Promo', 37, null, 'CHN');

create temp table _pagine_186 (esp text, numero integer, codice text, nome text, cardmarket_id bigint, slug text) on commit drop;
insert into _pagine_186 values
  ('30th-Celebration-Simplified-Chinese', 1, '30THC 001', 'Exeggcute', 908179, '30th-Celebration-Simplified-Chinese/Exeggcute-30thC001'),
  ('30th-Celebration-Simplified-Chinese', 2, '30THC 002', 'Exeggutor di Alola', 908180, '30th-Celebration-Simplified-Chinese/Alolan-Exeggutor-V1-30thC002'),
  ('30th-Celebration-Simplified-Chinese', 3, '30THC 003', 'Volbeat', 908181, '30th-Celebration-Simplified-Chinese/Volbeat-30thC003'),
  ('30th-Celebration-Simplified-Chinese', 4, '30THC 004', 'Illumise', 908182, '30th-Celebration-Simplified-Chinese/Illumise-30thC004'),
  ('30th-Celebration-Simplified-Chinese', 5, '30THC 005', 'Vivillon', 908183, '30th-Celebration-Simplified-Chinese/Vivillon-30thC005'),
  ('30th-Celebration-Simplified-Chinese', 6, '30THC 006', 'Moltres', 908184, '30th-Celebration-Simplified-Chinese/Moltres-V1-30thC006'),
  ('30th-Celebration-Simplified-Chinese', 7, '30THC 007', 'Ho-Oh', 908185, '30th-Celebration-Simplified-Chinese/Ho-Oh-30thC007'),
  ('30th-Celebration-Simplified-Chinese', 8, '30THC 008', 'Reshiram', 908186, '30th-Celebration-Simplified-Chinese/Reshiram-30thC008'),
  ('30th-Celebration-Simplified-Chinese', 9, '30THC 009', 'Fuecoco ex', 908187, '30th-Celebration-Simplified-Chinese/Fuecoco-ex-V1-30thC009'),
  ('30th-Celebration-Simplified-Chinese', 10, '30THC 010', 'Slowpoke', 908188, '30th-Celebration-Simplified-Chinese/Slowpoke-30thC010'),
  ('30th-Celebration-Simplified-Chinese', 11, '30THC 011', 'Lapras', 908189, '30th-Celebration-Simplified-Chinese/Lapras-V1-30thC011'),
  ('30th-Celebration-Simplified-Chinese', 12, '30THC 012', 'Articuno', 908190, '30th-Celebration-Simplified-Chinese/Articuno-V1-30thC012'),
  ('30th-Celebration-Simplified-Chinese', 13, '30THC 013', 'Kyogre', 908191, '30th-Celebration-Simplified-Chinese/Kyogre-30thC013'),
  ('30th-Celebration-Simplified-Chinese', 14, '30THC 014', 'Palkia', 908192, '30th-Celebration-Simplified-Chinese/Palkia-30thC014'),
  ('30th-Celebration-Simplified-Chinese', 15, '30THC 015', 'Greninja ex', 908193, '30th-Celebration-Simplified-Chinese/Greninja-ex-V1-30thC015'),
  ('30th-Celebration-Simplified-Chinese', 16, '30THC 016', 'Wishiwashi', 908194, '30th-Celebration-Simplified-Chinese/Wishiwashi-30thC016'),
  ('30th-Celebration-Simplified-Chinese', 17, '30THC 017', 'Pikachu', 908195, '30th-Celebration-Simplified-Chinese/Pikachu-30thC017'),
  ('30th-Celebration-Simplified-Chinese', 18, '30THC 018', 'Pikachu', 908196, '30th-Celebration-Simplified-Chinese/Pikachu-30thC018'),
  ('30th-Celebration-Simplified-Chinese', 19, '30THC 019', 'Pikachu', 908197, '30th-Celebration-Simplified-Chinese/Pikachu-30thC019'),
  ('30th-Celebration-Simplified-Chinese', 20, '30THC 020', 'Pikachu', 908198, '30th-Celebration-Simplified-Chinese/Pikachu-30thC020'),
  ('30th-Celebration-Simplified-Chinese', 21, '30THC 021', 'Pikachu', 908199, '30th-Celebration-Simplified-Chinese/Pikachu-30thC021'),
  ('30th-Celebration-Simplified-Chinese', 22, '30THC 022', 'Pikachu', 908200, '30th-Celebration-Simplified-Chinese/Pikachu-30thC022'),
  ('30th-Celebration-Simplified-Chinese', 23, '30THC 023', 'Pikachu', 908201, '30th-Celebration-Simplified-Chinese/Pikachu-30thC023'),
  ('30th-Celebration-Simplified-Chinese', 24, '30THC 024', 'Pikachu', 908202, '30th-Celebration-Simplified-Chinese/Pikachu-30thC024'),
  ('30th-Celebration-Simplified-Chinese', 25, '30THC 025', 'Pikachu', 908203, '30th-Celebration-Simplified-Chinese/Pikachu-30thC025'),
  ('30th-Celebration-Simplified-Chinese', 26, '30THC 026', 'Pikachu', 908204, '30th-Celebration-Simplified-Chinese/Pikachu-30thC026'),
  ('30th-Celebration-Simplified-Chinese', 27, '30THC 027', 'Pikachu', 908205, '30th-Celebration-Simplified-Chinese/Pikachu-30thC027'),
  ('30th-Celebration-Simplified-Chinese', 28, '30THC 028', 'Pikachu', 908206, '30th-Celebration-Simplified-Chinese/Pikachu-30thC028'),
  ('30th-Celebration-Simplified-Chinese', 29, '30THC 029', 'Pikachu', 908207, '30th-Celebration-Simplified-Chinese/Pikachu-30thC029'),
  ('30th-Celebration-Simplified-Chinese', 30, '30THC 030', 'Pikachu', 908208, '30th-Celebration-Simplified-Chinese/Pikachu-30thC030'),
  ('30th-Celebration-Simplified-Chinese', 31, '30THC 031', 'Pikachu', 908209, '30th-Celebration-Simplified-Chinese/Pikachu-30thC031'),
  ('30th-Celebration-Simplified-Chinese', 32, '30THC 032', 'Pikachu', 908210, '30th-Celebration-Simplified-Chinese/Pikachu-30thC032'),
  ('30th-Celebration-Simplified-Chinese', 33, '30THC 033', 'Pikachu', 908211, '30th-Celebration-Simplified-Chinese/Pikachu-30thC033'),
  ('30th-Celebration-Simplified-Chinese', 34, '30THC 034', 'Pikachu', 908212, '30th-Celebration-Simplified-Chinese/Pikachu-30thC034'),
  ('30th-Celebration-Simplified-Chinese', 35, '30THC 035', 'Pikachu', 908213, '30th-Celebration-Simplified-Chinese/Pikachu-30thC035'),
  ('30th-Celebration-Simplified-Chinese', 36, '30THC 036', 'Pikachu', 908214, '30th-Celebration-Simplified-Chinese/Pikachu-30thC036'),
  ('30th-Celebration-Simplified-Chinese', 37, '30THC 037', 'Pikachu', 908215, '30th-Celebration-Simplified-Chinese/Pikachu-30thC037'),
  ('30th-Celebration-Simplified-Chinese', 38, '30THC 038', 'Pikachu', 908216, '30th-Celebration-Simplified-Chinese/Pikachu-30thC038'),
  ('30th-Celebration-Simplified-Chinese', 39, '30THC 039', 'Pikachu', 908217, '30th-Celebration-Simplified-Chinese/Pikachu-30thC039'),
  ('30th-Celebration-Simplified-Chinese', 40, '30THC 040', 'Pikachu', 908218, '30th-Celebration-Simplified-Chinese/Pikachu-30thC040'),
  ('30th-Celebration-Simplified-Chinese', 41, '30THC 041', 'Pikachu', 908219, '30th-Celebration-Simplified-Chinese/Pikachu-30thC041'),
  ('30th-Celebration-Simplified-Chinese', 42, '30THC 042', 'Pikachu', 908220, '30th-Celebration-Simplified-Chinese/Pikachu-30thC042'),
  ('30th-Celebration-Simplified-Chinese', 43, '30THC 043', 'Pikachu', 908221, '30th-Celebration-Simplified-Chinese/Pikachu-30thC043'),
  ('30th-Celebration-Simplified-Chinese', 44, '30THC 044', 'Pikachu', 908222, '30th-Celebration-Simplified-Chinese/Pikachu-30thC044'),
  ('30th-Celebration-Simplified-Chinese', 45, '30THC 045', 'Pikachu', 908223, '30th-Celebration-Simplified-Chinese/Pikachu-30thC045'),
  ('30th-Celebration-Simplified-Chinese', 46, '30THC 046', 'Pikachu', 908224, '30th-Celebration-Simplified-Chinese/Pikachu-30thC046'),
  ('30th-Celebration-Simplified-Chinese', 47, '30THC 047', 'Pikachu ex', 908225, '30th-Celebration-Simplified-Chinese/Pikachu-ex-V1-30thC047'),
  ('30th-Celebration-Simplified-Chinese', 48, '30THC 048', 'Pikachu ex', 908226, '30th-Celebration-Simplified-Chinese/Pikachu-ex-V1-30thC048'),
  ('30th-Celebration-Simplified-Chinese', 49, '30THC 049', 'Zapdos', 908227, '30th-Celebration-Simplified-Chinese/Zapdos-V1-30thC049'),
  ('30th-Celebration-Simplified-Chinese', 50, '30THC 050', 'Zekrom', 908228, '30th-Celebration-Simplified-Chinese/Zekrom-30thC050'),
  ('30th-Celebration-Simplified-Chinese', 51, '30THC 051', 'Toxtricity', 908229, '30th-Celebration-Simplified-Chinese/Toxtricity-V1-30thC051'),
  ('30th-Celebration-Simplified-Chinese', 52, '30THC 052', 'Morpeko', 908230, '30th-Celebration-Simplified-Chinese/Morpeko-V1-30thC052'),
  ('30th-Celebration-Simplified-Chinese', 53, '30THC 053', 'Miraidon', 908231, '30th-Celebration-Simplified-Chinese/Miraidon-30thC053'),
  ('30th-Celebration-Simplified-Chinese', 54, '30THC 054', 'Mewtwo', 908232, '30th-Celebration-Simplified-Chinese/Mewtwo-30thC054'),
  ('30th-Celebration-Simplified-Chinese', 55, '30THC 055', 'Mewtwo ex', 908233, '30th-Celebration-Simplified-Chinese/Mewtwo-ex-V1-30thC055'),
  ('30th-Celebration-Simplified-Chinese', 56, '30THC 056', 'Mew', 908234, '30th-Celebration-Simplified-Chinese/Mew-30thC056'),
  ('30th-Celebration-Simplified-Chinese', 57, '30THC 057', 'Mew ex', 908235, '30th-Celebration-Simplified-Chinese/Mew-ex-V1-30thC057'),
  ('30th-Celebration-Simplified-Chinese', 58, '30THC 058', 'Espeon', 908236, '30th-Celebration-Simplified-Chinese/Espeon-30thC058'),
  ('30th-Celebration-Simplified-Chinese', 59, '30THC 059', 'Sylveon ex', 908237, '30th-Celebration-Simplified-Chinese/Sylveon-ex-V1-30thC059'),
  ('30th-Celebration-Simplified-Chinese', 60, '30THC 060', 'Unown', 908238, '30th-Celebration-Simplified-Chinese/Unown-30thC060'),
  ('30th-Celebration-Simplified-Chinese', 61, '30THC 061', 'Drifloon', 908239, '30th-Celebration-Simplified-Chinese/Drifloon-V1-30thC061'),
  ('30th-Celebration-Simplified-Chinese', 62, '30THC 062', 'Chandelure', 908240, '30th-Celebration-Simplified-Chinese/Chandelure-V1-30thC062'),
  ('30th-Celebration-Simplified-Chinese', 63, '30THC 063', 'Xerneas', 908241, '30th-Celebration-Simplified-Chinese/Xerneas-30thC063'),
  ('30th-Celebration-Simplified-Chinese', 64, '30THC 064', 'Cosmog', 908242, '30th-Celebration-Simplified-Chinese/Cosmog-30thC064'),
  ('30th-Celebration-Simplified-Chinese', 65, '30THC 065', 'Cosmoem', 908243, '30th-Celebration-Simplified-Chinese/Cosmoem-30thC065'),
  ('30th-Celebration-Simplified-Chinese', 66, '30THC 066', 'Lunala', 908244, '30th-Celebration-Simplified-Chinese/Lunala-30thC066'),
  ('30th-Celebration-Simplified-Chinese', 67, '30THC 067', 'Gimmighoul', 908245, '30th-Celebration-Simplified-Chinese/Gimmighoul-30thC067'),
  ('30th-Celebration-Simplified-Chinese', 68, '30THC 068', 'Groudon', 908246, '30th-Celebration-Simplified-Chinese/Groudon-30thC068'),
  ('30th-Celebration-Simplified-Chinese', 69, '30THC 069', 'Lucario', 908247, '30th-Celebration-Simplified-Chinese/Lucario-30thC069'),
  ('30th-Celebration-Simplified-Chinese', 70, '30THC 070', 'Seismitoad', 908248, '30th-Celebration-Simplified-Chinese/Seismitoad-30thC070'),
  ('30th-Celebration-Simplified-Chinese', 71, '30THC 071', 'Lycanroc', 908249, '30th-Celebration-Simplified-Chinese/Lycanroc-V1-30thC071'),
  ('30th-Celebration-Simplified-Chinese', 72, '30THC 072', 'Koraidon', 908250, '30th-Celebration-Simplified-Chinese/Koraidon-30thC072'),
  ('30th-Celebration-Simplified-Chinese', 73, '30THC 073', 'Nidoran ♀', 908251, '30th-Celebration-Simplified-Chinese/Nidoran-F-30thC073'),
  ('30th-Celebration-Simplified-Chinese', 74, '30THC 074', 'Nidorina', 908252, '30th-Celebration-Simplified-Chinese/Nidorina-V1-30thC074'),
  ('30th-Celebration-Simplified-Chinese', 75, '30THC 075', 'Meowth di Alola', 908253, '30th-Celebration-Simplified-Chinese/Alolan-Meowth-V1-30thC075'),
  ('30th-Celebration-Simplified-Chinese', 76, '30THC 076', 'Gengar ex', 908254, '30th-Celebration-Simplified-Chinese/Gengar-ex-V1-30thC076'),
  ('30th-Celebration-Simplified-Chinese', 77, '30THC 077', 'Umbreon', 908255, '30th-Celebration-Simplified-Chinese/Umbreon-30thC077'),
  ('30th-Celebration-Simplified-Chinese', 78, '30THC 078', 'Scraggy', 908256, '30th-Celebration-Simplified-Chinese/Scraggy-V1-30thC078'),
  ('30th-Celebration-Simplified-Chinese', 79, '30THC 079', 'Yveltal', 908257, '30th-Celebration-Simplified-Chinese/Yveltal-30thC079'),
  ('30th-Celebration-Simplified-Chinese', 80, '30THC 080', 'Meowth di Galar', 908258, '30th-Celebration-Simplified-Chinese/Galarian-Meowth-V1-30thC080'),
  ('30th-Celebration-Simplified-Chinese', 81, '30THC 081', 'Jirachi ex', 908259, '30th-Celebration-Simplified-Chinese/Jirachi-ex-V1-30thC081'),
  ('30th-Celebration-Simplified-Chinese', 82, '30THC 082', 'Dialga', 908260, '30th-Celebration-Simplified-Chinese/Dialga-30thC082'),
  ('30th-Celebration-Simplified-Chinese', 83, '30THC 083', 'Ferrothorn', 908261, '30th-Celebration-Simplified-Chinese/Ferrothorn-30thC083'),
  ('30th-Celebration-Simplified-Chinese', 84, '30THC 084', 'Solgaleo', 908262, '30th-Celebration-Simplified-Chinese/Solgaleo-30thC084'),
  ('30th-Celebration-Simplified-Chinese', 85, '30THC 085', 'Zacian', 908263, '30th-Celebration-Simplified-Chinese/Zacian-30thC085'),
  ('30th-Celebration-Simplified-Chinese', 86, '30THC 086', 'Zamazenta', 908264, '30th-Celebration-Simplified-Chinese/Zamazenta-30thC086'),
  ('30th-Celebration-Simplified-Chinese', 87, '30THC 087', 'Gholdengo', 908265, '30th-Celebration-Simplified-Chinese/Gholdengo-V1-30thC087'),
  ('30th-Celebration-Simplified-Chinese', 88, '30THC 088', 'Salamence ex', 908266, '30th-Celebration-Simplified-Chinese/Salamence-ex-V1-30thC088'),
  ('30th-Celebration-Simplified-Chinese', 89, '30THC 089', 'Jangmo-o', 908267, '30th-Celebration-Simplified-Chinese/Jangmo-o-30thC089'),
  ('30th-Celebration-Simplified-Chinese', 90, '30THC 090', 'Hakamo-o', 908268, '30th-Celebration-Simplified-Chinese/Hakamo-o-30thC090'),
  ('30th-Celebration-Simplified-Chinese', 91, '30THC 091', 'Kommo-o', 908269, '30th-Celebration-Simplified-Chinese/Kommo-o-V1-30thC091'),
  ('30th-Celebration-Simplified-Chinese', 92, '30THC 092', 'Meowth', 908270, '30th-Celebration-Simplified-Chinese/Meowth-V1-30thC092'),
  ('30th-Celebration-Simplified-Chinese', 93, '30THC 093', 'Ditto', 908271, '30th-Celebration-Simplified-Chinese/Ditto-V1-30thC093'),
  ('30th-Celebration-Simplified-Chinese', 94, '30THC 094', 'Eevee', 908272, '30th-Celebration-Simplified-Chinese/Eevee-30thC094'),
  ('30th-Celebration-Simplified-Chinese', 95, '30THC 095', 'Snorlax', 908273, '30th-Celebration-Simplified-Chinese/Snorlax-30thC095'),
  ('30th-Celebration-Simplified-Chinese', 96, '30THC 096', 'Igglybuff', 908274, '30th-Celebration-Simplified-Chinese/Igglybuff-30thC096'),
  ('30th-Celebration-Simplified-Chinese', 97, '30THC 097', 'Lugia', 908275, '30th-Celebration-Simplified-Chinese/Lugia-30thC097'),
  ('30th-Celebration-Simplified-Chinese', 98, '30THC 098', 'Zorua di Hisui', 908276, '30th-Celebration-Simplified-Chinese/Hisuian-Zorua-V1-30thC098'),
  ('30th-Celebration-Simplified-Chinese', 99, '30THC 099', 'Zoroark di Hisui', 908277, '30th-Celebration-Simplified-Chinese/Hisuian-Zoroark-30thC099'),
  ('30th-Celebration-Simplified-Chinese', 100, '30THC 100', 'Maushold', 908278, '30th-Celebration-Simplified-Chinese/Maushold-V1-30thC100'),
  ('30th-Celebration-Simplified-Chinese', 101, '30THC 101', 'Ultra Ball', 908279, '30th-Celebration-Simplified-Chinese/Ultra-Ball-30thC101'),
  ('30th-Celebration-Simplified-Chinese', 102, '30THC 102', 'Poké Pad', 908280, '30th-Celebration-Simplified-Chinese/Poke-Pad-30thC102'),
  ('30th-Celebration-Simplified-Chinese', 103, '30THC 103', 'Scambio', 908281, '30th-Celebration-Simplified-Chinese/Switch-30thC103'),
  ('30th-Celebration-Simplified-Chinese', 104, '30THC 104', 'Exeggutor di Alola', 908282, '30th-Celebration-Simplified-Chinese/Alolan-Exeggutor-V2-30thC104'),
  ('30th-Celebration-Simplified-Chinese', 105, '30THC 105', 'Moltres', 908283, '30th-Celebration-Simplified-Chinese/Moltres-V2-30thC105'),
  ('30th-Celebration-Simplified-Chinese', 106, '30THC 106', 'Lapras', 908284, '30th-Celebration-Simplified-Chinese/Lapras-V2-30thC106'),
  ('30th-Celebration-Simplified-Chinese', 107, '30THC 107', 'Articuno', 908285, '30th-Celebration-Simplified-Chinese/Articuno-V2-30thC107'),
  ('30th-Celebration-Simplified-Chinese', 108, '30THC 108', 'Zapdos', 908286, '30th-Celebration-Simplified-Chinese/Zapdos-V2-30thC108'),
  ('30th-Celebration-Simplified-Chinese', 109, '30THC 109', 'Toxtricity', 908287, '30th-Celebration-Simplified-Chinese/Toxtricity-V2-30thC109'),
  ('30th-Celebration-Simplified-Chinese', 110, '30THC 110', 'Morpeko', 908288, '30th-Celebration-Simplified-Chinese/Morpeko-V2-30thC110'),
  ('30th-Celebration-Simplified-Chinese', 111, '30THC 111', 'Drifloon', 908289, '30th-Celebration-Simplified-Chinese/Drifloon-V2-30thC111'),
  ('30th-Celebration-Simplified-Chinese', 112, '30THC 112', 'Chandelure', 908290, '30th-Celebration-Simplified-Chinese/Chandelure-V2-30thC112'),
  ('30th-Celebration-Simplified-Chinese', 113, '30THC 113', 'Lycanroc', 908291, '30th-Celebration-Simplified-Chinese/Lycanroc-V2-30thC113'),
  ('30th-Celebration-Simplified-Chinese', 114, '30THC 114', 'Nidorina', 908292, '30th-Celebration-Simplified-Chinese/Nidorina-V2-30thC114'),
  ('30th-Celebration-Simplified-Chinese', 115, '30THC 115', 'Meowth di Alola', 908293, '30th-Celebration-Simplified-Chinese/Alolan-Meowth-V2-30thC115'),
  ('30th-Celebration-Simplified-Chinese', 116, '30THC 116', 'Scraggy', 908294, '30th-Celebration-Simplified-Chinese/Scraggy-V2-30thC116'),
  ('30th-Celebration-Simplified-Chinese', 117, '30THC 117', 'Meowth di Galar', 908295, '30th-Celebration-Simplified-Chinese/Galarian-Meowth-V2-30thC117'),
  ('30th-Celebration-Simplified-Chinese', 118, '30THC 118', 'Gholdengo', 908296, '30th-Celebration-Simplified-Chinese/Gholdengo-V2-30thC118'),
  ('30th-Celebration-Simplified-Chinese', 119, '30THC 119', 'Kommo-o', 908297, '30th-Celebration-Simplified-Chinese/Kommo-o-V2-30thC119'),
  ('30th-Celebration-Simplified-Chinese', 120, '30THC 120', 'Meowth', 908298, '30th-Celebration-Simplified-Chinese/Meowth-V2-30thC120'),
  ('30th-Celebration-Simplified-Chinese', 121, '30THC 121', 'Ditto', 908299, '30th-Celebration-Simplified-Chinese/Ditto-V2-30thC121'),
  ('30th-Celebration-Simplified-Chinese', 122, '30THC 122', 'Zorua di Hisui', 908300, '30th-Celebration-Simplified-Chinese/Hisuian-Zorua-V2-30thC122'),
  ('30th-Celebration-Simplified-Chinese', 123, '30THC 123', 'Maushold', 908301, '30th-Celebration-Simplified-Chinese/Maushold-V2-30thC123'),
  ('30th-Celebration-Simplified-Chinese', 124, '30THC 124', 'Fuecoco ex', 908302, '30th-Celebration-Simplified-Chinese/Fuecoco-ex-V2-30thC124'),
  ('30th-Celebration-Simplified-Chinese', 125, '30THC 125', 'Greninja ex', 908303, '30th-Celebration-Simplified-Chinese/Greninja-ex-V2-30thC125'),
  ('30th-Celebration-Simplified-Chinese', 126, '30THC 126', 'Pikachu ex', 908304, '30th-Celebration-Simplified-Chinese/Pikachu-ex-V2-30thC126'),
  ('30th-Celebration-Simplified-Chinese', 127, '30THC 127', 'Pikachu ex', 908305, '30th-Celebration-Simplified-Chinese/Pikachu-ex-V2-30thC127'),
  ('30th-Celebration-Simplified-Chinese', 128, '30THC 128', 'Mewtwo ex', 908306, '30th-Celebration-Simplified-Chinese/Mewtwo-ex-V2-30thC128'),
  ('30th-Celebration-Simplified-Chinese', 129, '30THC 129', 'Mew ex', 908307, '30th-Celebration-Simplified-Chinese/Mew-ex-V2-30thC129'),
  ('30th-Celebration-Simplified-Chinese', 130, '30THC 130', 'Sylveon ex', 908308, '30th-Celebration-Simplified-Chinese/Sylveon-ex-V2-30thC130'),
  ('30th-Celebration-Simplified-Chinese', 131, '30THC 131', 'Gengar ex', 908309, '30th-Celebration-Simplified-Chinese/Gengar-ex-V2-30thC131'),
  ('30th-Celebration-Simplified-Chinese', 132, '30THC 132', 'Jirachi ex', 908310, '30th-Celebration-Simplified-Chinese/Jirachi-ex-V2-30thC132'),
  ('30th-Celebration-Simplified-Chinese', 133, '30THC 133', 'Salamence ex', 908311, '30th-Celebration-Simplified-Chinese/Salamence-ex-V2-30thC133'),
  ('30th-Celebration-Simplified-Chinese', 134, '30THC 134', 'Mewtwo ex', 908312, '30th-Celebration-Simplified-Chinese/Mewtwo-ex-V3-30thC134'),
  ('30th-Celebration-Simplified-Chinese', 135, '30THC 135', 'Mew ex', 908313, '30th-Celebration-Simplified-Chinese/Mew-ex-V3-30thC135'),
  ('30th-Celebration-Simplified-Chinese', 136, '30THC 136', 'Pikachu', 908314, '30th-Celebration-Simplified-Chinese/Pikachu-30thC136'),
  ('30th-Celebration-Simplified-Chinese', 137, '30THC 137', 'Charizard', 908315, '30th-Celebration-Simplified-Chinese/Charizard-30thC137'),
  ('30th-Celebration-Simplified-Chinese', 138, '30THC 138', 'Misty', 908316, '30th-Celebration-Simplified-Chinese/Misty-30thC138'),
  ('30th-Celebration-Simplified-Chinese', 139, '30THC 139', 'Erika''s Jigglypuff', 908317, '30th-Celebration-Simplified-Chinese/Erikas-Jigglypuff-30thC139'),
  ('30th-Celebration-Simplified-Chinese', 140, '30THC 140', 'Sneasel', 908318, '30th-Celebration-Simplified-Chinese/Sneasel-30thC140'),
  ('30th-Celebration-Simplified-Chinese', 141, '30THC 141', 'Shining Celebi', 908319, '30th-Celebration-Simplified-Chinese/Shining-Celebi-30thC141'),
  ('30th-Celebration-Simplified-Chinese', 142, '30THC 142', 'Lugia', 908320, '30th-Celebration-Simplified-Chinese/Lugia-30thC142'),
  ('30th-Celebration-Simplified-Chinese', 143, '30THC 143', 'Delcatty', 908321, '30th-Celebration-Simplified-Chinese/Delcatty-30thC143'),
  ('30th-Celebration-Simplified-Chinese', 144, '30THC 144', 'Dark Tyranitar', 908322, '30th-Celebration-Simplified-Chinese/Dark-Tyranitar-30thC144'),
  ('30th-Celebration-Simplified-Chinese', 145, '30THC 145', 'Scizor ex', 908323, '30th-Celebration-Simplified-Chinese/Scizor-ex-30thC145'),
  ('30th-Celebration-Simplified-Chinese', 146, '30THC 146', 'Metagross δ Delta Species', 908324, '30th-Celebration-Simplified-Chinese/Metagross-Delta-Species-30thC145'),
  ('30th-Celebration-Simplified-Chinese', 147, '30THC 147', 'Palkia LV.X', 908325, '30th-Celebration-Simplified-Chinese/Palkia-LVX-30thC147'),
  ('30th-Celebration-Simplified-Chinese', 148, '30THC 148', 'Uxie Lv.55', 908326, '30th-Celebration-Simplified-Chinese/Uxie-Lv55-30thC148'),
  ('30th-Celebration-Simplified-Chinese', 149, '30THC 149', 'Crobat [G] Lv.44', 908327, '30th-Celebration-Simplified-Chinese/Crobat-G-Lv44-30thC149'),
  ('30th-Celebration-Simplified-Chinese', 150, '30THC 150', 'Gengar', 908328, '30th-Celebration-Simplified-Chinese/Gengar-30thC150'),
  ('30th-Celebration-Simplified-Chinese', 151, '30THC 151', 'Darkrai & Cresselia LEGGENDA', 908329, '30th-Celebration-Simplified-Chinese/Darkrai-Cresselia-LEGEND-30thC151'),
  ('30th-Celebration-Simplified-Chinese', 152, '30THC 152', 'Darkrai & Cresselia LEGGENDA', 908330, '30th-Celebration-Simplified-Chinese/Darkrai-Cresselia-LEGEND-30thC152'),
  ('30th-Celebration-Simplified-Chinese', 153, '30THC 153', 'N', 908331, '30th-Celebration-Simplified-Chinese/N-30thC153'),
  ('30th-Celebration-Simplified-Chinese', 154, '30THC 154', 'Rayquaza EX', 908332, '30th-Celebration-Simplified-Chinese/Rayquaza-EX-30thC154'),
  ('30th-Celebration-Simplified-Chinese', 155, '30THC 155', 'Genesect EX', 908333, '30th-Celebration-Simplified-Chinese/Genesect-EX-30thC155'),
  ('30th-Celebration-Simplified-Chinese', 156, '30THC 156', 'MGardevoir EX', 908334, '30th-Celebration-Simplified-Chinese/MGardevoir-EX-30thC156'),
  ('30th-Celebration-Simplified-Chinese', 157, '30THC 157', 'Greninja TURBO', 908335, '30th-Celebration-Simplified-Chinese/Greninja-BREAK-30thC157'),
  ('30th-Celebration-Simplified-Chinese', 158, '30THC 158', 'Solgaleo GX', 908336, '30th-Celebration-Simplified-Chinese/Solgaleo-GX-30thC158'),
  ('30th-Celebration-Simplified-Chinese', 159, '30THC 159', 'Buzzwole GX', 908337, '30th-Celebration-Simplified-Chinese/Buzzwole-GX-30thC159'),
  ('30th-Celebration-Simplified-Chinese', 160, '30THC 160', 'Pikachu & Zekrom GX', 908338, '30th-Celebration-Simplified-Chinese/Pikachu-Zekrom-GX-30thC160'),
  ('30th-Celebration-Simplified-Chinese', 161, '30THC 161', 'Zacian V', 908339, '30th-Celebration-Simplified-Chinese/Zacian-V-30thC161'),
  ('30th-Celebration-Simplified-Chinese', 162, '30THC 162', 'Raikou', 908340, '30th-Celebration-Simplified-Chinese/Raikou-30thC162'),
  ('30th-Celebration-Simplified-Chinese', 163, '30THC 163', 'Mew VMAX', 908341, '30th-Celebration-Simplified-Chinese/Mew-VMAX-30thC163'),
  ('30th-Celebration-Simplified-Chinese', 164, '30THC 164', 'Arceus V ASTRO', 908342, '30th-Celebration-Simplified-Chinese/Arceus-VSTAR-30thC164'),
  ('30th-Celebration-Simplified-Chinese', 165, '30THC 165', 'Magikarp', 908343, '30th-Celebration-Simplified-Chinese/Magikarp-30thC165'),
  ('30th-Celebration-Simplified-Chinese', 166, '30THC BRGB', 'Mew', 909520, '30th-Celebration-Simplified-Chinese/Mew-V3-30thCBRGB'),
  ('30th-Celebration-Simplified-Chinese', 167, '30THC DAR', 'Energia base Oscurità', 908350, '30th-Celebration-Simplified-Chinese/Basic-Darkness-Energy-30thCDAR'),
  ('30th-Celebration-Simplified-Chinese', 168, '30THC FIG', 'Energia base Lotta', 908349, '30th-Celebration-Simplified-Chinese/Basic-Fighting-Energy-30thCFIG'),
  ('30th-Celebration-Simplified-Chinese', 169, '30THC FIR', 'Energia base Fuoco', 908345, '30th-Celebration-Simplified-Chinese/Basic-Fire-Energy-30thCFIR'),
  ('30th-Celebration-Simplified-Chinese', 170, '30THC GRGB', 'Mew', 909519, '30th-Celebration-Simplified-Chinese/Mew-V2-30thCGRGB'),
  ('30th-Celebration-Simplified-Chinese', 171, '30THC GRA', 'Energia base Erba', 908344, '30th-Celebration-Simplified-Chinese/Basic-Grass-Energy-30thCGRA'),
  ('30th-Celebration-Simplified-Chinese', 172, '30THC LIG', 'Energia base Lampo', 908347, '30th-Celebration-Simplified-Chinese/Basic-Lightning-Energy-30thCLIG'),
  ('30th-Celebration-Simplified-Chinese', 173, '30THC MET', 'Energia base Metallo', 908351, '30th-Celebration-Simplified-Chinese/Basic-Metal-Energy-30thCMET'),
  ('30th-Celebration-Simplified-Chinese', 174, '30THC PSY', 'Energia base Psico', 908348, '30th-Celebration-Simplified-Chinese/Basic-Psychic-Energy-30thCPSY'),
  ('30th-Celebration-Simplified-Chinese', 175, '30THC RRGB', 'Mew', 909518, '30th-Celebration-Simplified-Chinese/Mew-V1-30thCRRGB'),
  ('30th-Celebration-Simplified-Chinese', 176, '30THC WAT', 'Energia base Acqua', 908346, '30th-Celebration-Simplified-Chinese/Basic-Water-Energy-30thCWAT'),
  ('30th-Celebration-Simplified-Chinese-Promo', 1, '30TH-P 001', 'Bulbasaur', 876872, '30th-Celebration-Simplified-Chinese-Promo/Bulbasaur-30th-P001'),
  ('30th-Celebration-Simplified-Chinese-Promo', 2, '30TH-P 002', 'Charmander', 876873, '30th-Celebration-Simplified-Chinese-Promo/Charmander-30th-P002'),
  ('30th-Celebration-Simplified-Chinese-Promo', 3, '30TH-P 003', 'Squirtle', 876874, '30th-Celebration-Simplified-Chinese-Promo/Squirtle-30th-P003'),
  ('30th-Celebration-Simplified-Chinese-Promo', 4, '30TH-P 004', 'Chikorita', 886583, '30th-Celebration-Simplified-Chinese-Promo/Chikorita-30th-P004'),
  ('30th-Celebration-Simplified-Chinese-Promo', 5, '30TH-P 005', 'Cyndaquil', 886584, '30th-Celebration-Simplified-Chinese-Promo/Cyndaquil-30th-P005'),
  ('30th-Celebration-Simplified-Chinese-Promo', 6, '30TH-P 006', 'Totodile', 886585, '30th-Celebration-Simplified-Chinese-Promo/Totodile-30th-P006'),
  ('30th-Celebration-Simplified-Chinese-Promo', 7, '30TH-P 007', 'Treecko', 897849, '30th-Celebration-Simplified-Chinese-Promo/Treecko-30th-P007'),
  ('30th-Celebration-Simplified-Chinese-Promo', 8, '30TH-P 008', 'Torchic', 897850, '30th-Celebration-Simplified-Chinese-Promo/Torchic-30th-P008'),
  ('30th-Celebration-Simplified-Chinese-Promo', 9, '30TH-P 009', 'Mudkip', 897851, '30th-Celebration-Simplified-Chinese-Promo/Mudkip-30th-P009'),
  ('30th-Celebration-Simplified-Chinese-Promo', 10, '30TH-P 010', 'Turtwig', 876875, '30th-Celebration-Simplified-Chinese-Promo/Turtwig-30th-P010'),
  ('30th-Celebration-Simplified-Chinese-Promo', 11, '30TH-P 011', 'Chimchar', 876876, '30th-Celebration-Simplified-Chinese-Promo/Chimchar-30th-P011'),
  ('30th-Celebration-Simplified-Chinese-Promo', 12, '30TH-P 012', 'Piplup', 876877, '30th-Celebration-Simplified-Chinese-Promo/Piplup-30th-P012'),
  ('30th-Celebration-Simplified-Chinese-Promo', 13, '30TH-P 013', 'Snivy', 886586, '30th-Celebration-Simplified-Chinese-Promo/Snivy-30th-P013'),
  ('30th-Celebration-Simplified-Chinese-Promo', 14, '30TH-P 014', 'Tepig', 886587, '30th-Celebration-Simplified-Chinese-Promo/Tepig-30th-P014'),
  ('30th-Celebration-Simplified-Chinese-Promo', 15, '30TH-P 015', 'Oshawott', 886588, '30th-Celebration-Simplified-Chinese-Promo/Oshawott-30th-P015'),
  ('30th-Celebration-Simplified-Chinese-Promo', 16, '30TH-P 016', 'Chespin', 897852, '30th-Celebration-Simplified-Chinese-Promo/Chespin-30th-P016'),
  ('30th-Celebration-Simplified-Chinese-Promo', 17, '30TH-P 017', 'Fennekin', 897853, '30th-Celebration-Simplified-Chinese-Promo/Fennekin-30th-P017'),
  ('30th-Celebration-Simplified-Chinese-Promo', 18, '30TH-P 018', 'Froakie', 897854, '30th-Celebration-Simplified-Chinese-Promo/Froakie-30th-P018'),
  ('30th-Celebration-Simplified-Chinese-Promo', 19, '30TH-P 019', 'Rowlet', 876878, '30th-Celebration-Simplified-Chinese-Promo/Rowlet-30th-P019'),
  ('30th-Celebration-Simplified-Chinese-Promo', 20, '30TH-P 020', 'Litten', 876879, '30th-Celebration-Simplified-Chinese-Promo/Litten-30th-P020'),
  ('30th-Celebration-Simplified-Chinese-Promo', 21, '30TH-P 021', 'Popplio', 876880, '30th-Celebration-Simplified-Chinese-Promo/Popplio-30th-P021'),
  ('30th-Celebration-Simplified-Chinese-Promo', 22, '30TH-P 022', 'Grookey', 886589, '30th-Celebration-Simplified-Chinese-Promo/Grookey-30th-P022'),
  ('30th-Celebration-Simplified-Chinese-Promo', 23, '30TH-P 023', 'Scorbunny', 886590, '30th-Celebration-Simplified-Chinese-Promo/Scorbunny-30th-P023'),
  ('30th-Celebration-Simplified-Chinese-Promo', 24, '30TH-P 024', 'Sobble', 886591, '30th-Celebration-Simplified-Chinese-Promo/Sobble-30th-P024'),
  ('30th-Celebration-Simplified-Chinese-Promo', 25, '30TH-P 025', 'Sprigatito', 897855, '30th-Celebration-Simplified-Chinese-Promo/Sprigatito-30th-P025'),
  ('30th-Celebration-Simplified-Chinese-Promo', 26, '30TH-P 026', 'Fuecoco', 897856, '30th-Celebration-Simplified-Chinese-Promo/Fuecoco-30th-P026'),
  ('30th-Celebration-Simplified-Chinese-Promo', 27, '30TH-P 027', 'Quaxly', 897857, '30th-Celebration-Simplified-Chinese-Promo/Quaxly-30th-P027'),
  ('30th-Celebration-Simplified-Chinese-Promo', 28, '30TH-P 028', 'Espeon ex', 910355, '30th-Celebration-Simplified-Chinese-Promo/Espeon-ex-30th-P028'),
  ('30th-Celebration-Simplified-Chinese-Promo', 29, '30TH-P 029', 'Umbreon ex', 910356, '30th-Celebration-Simplified-Chinese-Promo/Umbreon-ex-30th-P029'),
  ('30th-Celebration-Simplified-Chinese-Promo', 30, '30TH-P 030', 'Pikachu ex', 910357, '30th-Celebration-Simplified-Chinese-Promo/Pikachu-ex-30th-P030'),
  ('30th-Celebration-Simplified-Chinese-Promo', 31, '30TH-P 031', 'Pikachu ex', 910358, '30th-Celebration-Simplified-Chinese-Promo/Pikachu-ex-30th-P031'),
  ('30th-Celebration-Simplified-Chinese-Promo', 32, '30TH-P 032', 'Greninja ex', 910359, '30th-Celebration-Simplified-Chinese-Promo/Greninja-ex-30th-P032'),
  ('30th-Celebration-Simplified-Chinese-Promo', 33, '30TH-P 033', 'Sylveon ex', 910360, '30th-Celebration-Simplified-Chinese-Promo/Sylveon-ex-30th-P033'),
  ('30th-Celebration-Simplified-Chinese-Promo', 34, '30TH-P 034', 'Victini', 925191, '30th-Celebration-Simplified-Chinese-Promo/Victini-30th-P'),
  ('30th-Celebration-Simplified-Chinese-Promo', 35, '30TH-P 035', 'Zeraora', 925196, '30th-Celebration-Simplified-Chinese-Promo/Zeraora-30th-P035'),
  ('30th-Celebration-Simplified-Chinese-Promo', 36, '30TH-P 036', 'Exeggutor di Alola', 925200, '30th-Celebration-Simplified-Chinese-Promo/Alolan-Exeggutor-30th-P036'),
  ('30th-Celebration-Simplified-Chinese-Promo', 37, '30TH-P 037', 'Lucario', 925205, '30th-Celebration-Simplified-Chinese-Promo/Lucario-30th-P037');

do $$
begin
    if (select count(*) from _pagine_186) <> 213
       or exists (select 1 from public.set_carte c join _pagine_186 p on p.cardmarket_id = c.cardmarket_id) then
        raise exception 'Pagine diverse da 213 o numero di prodotto già usato in Bindex';
    end if;
end $$;

insert into public.set_espansioni (sigla, tcgdex_id, nome, carte_base, carte_totali, data_uscita, lingua, aggiornato_il)
select s.sigla, null, s.nome, null, s.totale, s.data_uscita, s.lingua, now() from _set_186 s;

insert into public.set_carte (sigla, numero, variante, nome, cardmarket_id, cardmarket_url, codice)
select s.sigla, p.numero, 'normale', p.nome, p.cardmarket_id,
       'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || p.slug, p.codice
from _pagine_186 p join _set_186 s using (esp);

-- le vostre carte di queste espansioni portano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(split_part(c.url, '?', 1), '/', 8) in (select esp from _set_186)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 176 e 37 righe, tutte con numero di prodotto; quante con la foto
select sigla, count(*) as righe, count(cardmarket_id) as con_prodotto, count(immagine) as con_foto
from public.set_carte where sigla in ('30THC@CHN', '30TH-P@CHN') group by sigla order by sigla;
