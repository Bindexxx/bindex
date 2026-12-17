-- 185 — Tre espansioni giapponesi nuove: i MEGA Starter Set (sigle MEZ@JP, MEEV@JP, MEM@JP)
-- (17/12/2026, fase 6 roadmap ricerca carte, gruppo B "espansioni che mancano davvero"; deciso con Claudio).
-- Letto il 17/12/2026 col Chrome di Claudio dagli elenchi Cardmarket in ordine di numero di collezione:
--   MEGA Starter Set Zorua & Zoroark ex          20 pagine su 20 (mEZ 001-020)
--   MEGA Starter Set Eevee ex                    20 pagine su 20 (mEEv 001-020)
--   MEGA Starter Set Sprigatito & Meowscarada ex 18 pagine su 18 (mEM 001-018)
-- Uscita 31/07/2026 (pagina dell'espansione su Cardmarket). Stesse regole della 174: una riga per pagina,
-- numero progressivo, codice "MEZ 001" (maiuscolo: il codice di Bindex non accetta minuscole),
-- variante 'normale', nome come lo scrive Cardmarket. Le 63 carte del gruppo usano già queste pagine.
-- Verificato sul DB il 17/12: le tre sigle non esistono; nessuno dei 58 numeri di prodotto è già in Bindex.
-- Rollback: 185_set_mega_starter_giapponesi_ROLLBACK.sql.

begin;

do $$
begin
    if exists (select 1 from public.set_espansioni where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP')) then
        raise exception 'Una delle tre sigle esiste già: niente da fare';
    end if;
end $$;

create temp table _set_185 (sigla text, esp text, nome text, totale integer, data_uscita date, lingua text) on commit drop;
insert into _set_185 values
  ('MEZ@JP', 'MEGA-Starter-Set-Zorua-Zoroark-ex', 'MEGA Starter Set Zorua & Zoroark ex', 20, '2026-07-31', 'JP'),
  ('MEEV@JP', 'MEGA-Starter-Set-Eevee-ex', 'MEGA Starter Set Eevee ex', 20, '2026-07-31', 'JP'),
  ('MEM@JP', 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 'MEGA Starter Set Sprigatito & Meowscarada ex', 18, '2026-07-31', 'JP');

create temp table _pagine_185 (esp text, numero integer, codice text, nome text, cardmarket_id bigint, slug text) on commit drop;
insert into _pagine_185 values
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 1, 'MEZ 001', 'Carvanha', 899179, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Carvanha-mEZ001'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 2, 'MEZ 002', 'Sharpedo', 899180, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Sharpedo-mEZ002'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 3, 'MEZ 003', 'Darkrai', 899181, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Darkrai-mEZ003'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 4, 'MEZ 004', 'Purrloin', 899182, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Purrloin-mEZ004'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 5, 'MEZ 005', 'Liepard', 899183, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Liepard-mEZ005'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 6, 'MEZ 006', 'Zorua', 899184, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Zorua-V1-mEZ006'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 7, 'MEZ 007', 'Zoroark ex', 899185, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Zoroark-ex-mEZ007'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 8, 'MEZ 008', 'Morpeko', 899186, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Morpeko-mEZ008'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 9, 'MEZ 009', 'Zarude', 899187, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Zarude-mEZ009'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 10, 'MEZ 010', 'Delibird', 899188, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Delibird-mEZ010'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 11, 'MEZ 011', 'Martello Dirompente', 899189, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Crushing-Hammer-mEZ011'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 12, 'MEZ 012', 'Ultra Ball', 899190, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Ultra-Ball-mEZ012'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 13, 'MEZ 013', 'Poké Pad', 899191, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Poke-Pad-mEZ013'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 14, 'MEZ 014', 'Palloncino', 899192, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Air-Balloon-mEZ014'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 15, 'MEZ 015', 'Spirito Combattivo di Iris', 899193, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Iriss-Fighting-Spirit-mEZ015'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 16, 'MEZ 016', 'Ryon', 899194, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Urbain-mEZ016'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 17, 'MEZ 017', 'Arbitro', 899195, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Judge-mEZ017'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 18, 'MEZ 018', 'Ordini del Capo - Corvin', 899196, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Bosss-Orders-Corbeau-mEZ018'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 19, 'MEZ 019', 'Determinazione di Lylia', 899197, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Lillies-Determination-mEZ019'),
  ('MEGA-Starter-Set-Zorua-Zoroark-ex', 20, 'MEZ 020', 'Zorua', 899198, 'MEGA-Starter-Set-Zorua-Zoroark-ex/Zorua-V2-mEZ020'),
  ('MEGA-Starter-Set-Eevee-ex', 1, 'MEEV 001', 'Jolteon', 899199, 'MEGA-Starter-Set-Eevee-ex/Jolteon-mEEv001'),
  ('MEGA-Starter-Set-Eevee-ex', 2, 'MEEV 002', 'Rotom', 899201, 'MEGA-Starter-Set-Eevee-ex/Rotom-mEEv002'),
  ('MEGA-Starter-Set-Eevee-ex', 3, 'MEEV 003', 'Pawmi', 899202, 'MEGA-Starter-Set-Eevee-ex/Pawmi-mEEv003'),
  ('MEGA-Starter-Set-Eevee-ex', 4, 'MEEV 004', 'Pawmo', 899203, 'MEGA-Starter-Set-Eevee-ex/Pawmo-mEEv004'),
  ('MEGA-Starter-Set-Eevee-ex', 5, 'MEEV 005', 'Pawmot', 899205, 'MEGA-Starter-Set-Eevee-ex/Pawmot-mEEv005'),
  ('MEGA-Starter-Set-Eevee-ex', 6, 'MEEV 006', 'Miraidon', 899206, 'MEGA-Starter-Set-Eevee-ex/Miraidon-mEEv006'),
  ('MEGA-Starter-Set-Eevee-ex', 7, 'MEEV 007', 'Tauros', 899207, 'MEGA-Starter-Set-Eevee-ex/Tauros-mEEv007'),
  ('MEGA-Starter-Set-Eevee-ex', 8, 'MEEV 008', 'Eevee', 899208, 'MEGA-Starter-Set-Eevee-ex/Eevee-V1-mEEv008'),
  ('MEGA-Starter-Set-Eevee-ex', 9, 'MEEV 009', 'Eevee ex', 899209, 'MEGA-Starter-Set-Eevee-ex/Eevee-ex-mEEv009'),
  ('MEGA-Starter-Set-Eevee-ex', 10, 'MEEV 010', 'Delibird', 899210, 'MEGA-Starter-Set-Eevee-ex/Delibird-mEEv010'),
  ('MEGA-Starter-Set-Eevee-ex', 11, 'MEEV 011', 'Ultra Ball', 899211, 'MEGA-Starter-Set-Eevee-ex/Ultra-Ball-mEEv011'),
  ('MEGA-Starter-Set-Eevee-ex', 12, 'MEEV 012', 'Caramella Rara', 899212, 'MEGA-Starter-Set-Eevee-ex/Rare-Candy-mEEv012'),
  ('MEGA-Starter-Set-Eevee-ex', 13, 'MEEV 013', 'Poké Pad', 899213, 'MEGA-Starter-Set-Eevee-ex/Poke-Pad-mEEv013'),
  ('MEGA-Starter-Set-Eevee-ex', 14, 'MEEV 014', 'Palloncino', 899214, 'MEGA-Starter-Set-Eevee-ex/Air-Balloon-mEEv014'),
  ('MEGA-Starter-Set-Eevee-ex', 15, 'MEEV 015', 'Ryon', 899215, 'MEGA-Starter-Set-Eevee-ex/Urbain-mEEv015'),
  ('MEGA-Starter-Set-Eevee-ex', 16, 'MEEV 016', 'Arbitro', 899216, 'MEGA-Starter-Set-Eevee-ex/Judge-mEEv016'),
  ('MEGA-Starter-Set-Eevee-ex', 17, 'MEEV 017', 'Lucinda', 899218, 'MEGA-Starter-Set-Eevee-ex/Dawn-mEEv017'),
  ('MEGA-Starter-Set-Eevee-ex', 18, 'MEEV 018', 'Ordini del Capo - Corvin', 899219, 'MEGA-Starter-Set-Eevee-ex/Bosss-Orders-Corbeau-mEEv018'),
  ('MEGA-Starter-Set-Eevee-ex', 19, 'MEEV 019', 'Determinazione di Lylia', 899220, 'MEGA-Starter-Set-Eevee-ex/Lillies-Determination-mEEv019'),
  ('MEGA-Starter-Set-Eevee-ex', 20, 'MEEV 020', 'Eevee', 899221, 'MEGA-Starter-Set-Eevee-ex/Eevee-V2-mEEv020'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 1, 'MEM 001', 'Shaymin', 899161, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Shaymin-mEM001'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 2, 'MEM 002', 'Virizion', 899162, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Virizion-mEM002'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 3, 'MEM 003', 'Sprigatito', 899163, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Sprigatito-V1-mEM003'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 4, 'MEM 004', 'Floragato', 899164, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Floragato-mEM004'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 5, 'MEM 005', 'Meowscarada ex', 899165, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Meowscarada-ex-mEM005'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 6, 'MEM 006', 'Smoliv', 899166, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Smoliv-mEM006'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 7, 'MEM 007', 'Dolliv', 899167, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Dolliv-mEM006'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 8, 'MEM 008', 'Arboliva', 899168, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Arboliva-mEM008'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 9, 'MEM 009', 'Delibird', 899169, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Delibird-mEM009'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 10, 'MEM 010', 'Ultra Ball', 899170, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Ultra-Ball-mEM010'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 11, 'MEM 011', 'Caramella Rara', 899171, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Rare-Candy-mEM011'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 12, 'MEM 012', 'Poké Pad', 899172, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Poke-Pad-mEM012'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 13, 'MEM 013', 'Palloncino', 899173, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Air-Balloon-mEM013'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 14, 'MEM 014', 'Ryon', 899174, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Urbain-mEM014'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 15, 'MEM 015', 'Lucinda', 899175, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Dawn-mEM015'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 16, 'MEM 016', 'Ordini del Capo - Corvin', 899176, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Bosss-Orders-Corbeau-mEM016'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 17, 'MEM 017', 'Determinazione di Lylia', 899177, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Lillies-Determination-mEM017'),
  ('MEGA-Starter-Set-Sprigatito-Meowscarada-ex', 18, 'MEM 018', 'Sprigatito', 899178, 'MEGA-Starter-Set-Sprigatito-Meowscarada-ex/Sprigatito-V2-mEM018');

do $$
begin
    if (select count(*) from _pagine_185) <> 58
       or exists (select 1 from public.set_carte c join _pagine_185 p on p.cardmarket_id = c.cardmarket_id) then
        raise exception 'Pagine diverse da 58 o numero di prodotto già usato in Bindex';
    end if;
end $$;

insert into public.set_espansioni (sigla, tcgdex_id, nome, carte_base, carte_totali, data_uscita, lingua, aggiornato_il)
select s.sigla, null, s.nome, null, s.totale, s.data_uscita, s.lingua, now() from _set_185 s;

insert into public.set_carte (sigla, numero, variante, nome, cardmarket_id, cardmarket_url, codice)
select s.sigla, p.numero, 'normale', p.nome, p.cardmarket_id,
       'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || p.slug, p.codice
from _pagine_185 p join _set_185 s using (esp);

-- le vostre carte di queste espansioni portano la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(split_part(c.url, '?', 1), '/', 8) in (select esp from _set_185)
             order by c.ultimo_controllo nulls first, c.id loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): 20 / 20 / 18 righe, tutte con numero di prodotto; quante con la foto
select sigla, count(*) as righe, count(cardmarket_id) as con_prodotto, count(immagine) as con_foto
from public.set_carte where sigla in ('MEZ@JP', 'MEEV@JP', 'MEM@JP') group by sigla order by sigla;
