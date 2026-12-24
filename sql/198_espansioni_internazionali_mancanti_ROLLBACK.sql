-- ROLLBACK della 198 — toglie le 1415 carte e le 22 espansioni, rimette SMA e i numeri di prodotto di prima.
-- Le carte del gruppo non vengono toccate (vivono in "carte").
begin;
delete from public.set_carte where sigla in ('GH', 'GC', 'SI', 'TRR', 'PK', 'P6', 'P8', 'SV', 'RM', 'LTR', 'DCR', 'BWP', 'XYP', 'HIF-SV', 'AQ-H', 'SK-H', 'SF-SH', 'PL-SH', 'RR-RT', 'SV-SH', 'AR-SH', 'AR-AR', 'COL-SL', 'LTR-RC', 'GEN-RC');
delete from public.set_soglie_notificate where sigla in ('GH', 'GC', 'SI', 'TRR', 'PK', 'P6', 'P8', 'SV', 'RM', 'LTR', 'DCR', 'AQ-H', 'SK-H', 'SF-SH', 'PL-SH', 'RR-RT', 'SV-SH', 'AR-SH', 'AR-AR', 'COL-SL', 'LTR-RC', 'GEN-RC');
delete from public.set_nascosti where sigla in ('GH', 'GC', 'SI', 'TRR', 'PK', 'P6', 'P8', 'SV', 'RM', 'LTR', 'DCR', 'AQ-H', 'SK-H', 'SF-SH', 'PL-SH', 'RR-RT', 'SV-SH', 'AR-SH', 'AR-AR', 'COL-SL', 'LTR-RC', 'GEN-RC');
delete from public.set_carte_ignorate where sigla in ('GH', 'GC', 'SI', 'TRR', 'PK', 'P6', 'P8', 'SV', 'RM', 'LTR', 'DCR', 'BWP', 'XYP', 'HIF-SV', 'AQ-H', 'SK-H', 'SF-SH', 'PL-SH', 'RR-RT', 'SV-SH', 'AR-SH', 'AR-AR', 'COL-SL', 'LTR-RC', 'GEN-RC');
delete from public.set_espansioni where sigla in ('GH', 'GC', 'SI', 'TRR', 'PK', 'P6', 'P8', 'SV', 'RM', 'LTR', 'DCR', 'AQ-H', 'SK-H', 'SF-SH', 'PL-SH', 'RR-RT', 'SV-SH', 'AR-SH', 'AR-AR', 'COL-SL', 'LTR-RC', 'GEN-RC');
update public.set_espansioni set sigla = 'SMA' where sigla = 'HIF-SV';
delete from public.set_soglie_notificate h where h.sigla = 'HIF-SV'
   and exists (select 1 from public.set_soglie_notificate v where v.sigla = 'SMA' and v.owner_id = h.owner_id and v.soglia = h.soglia);
update public.set_soglie_notificate set sigla = 'SMA' where sigla = 'HIF-SV';
delete from public.set_nascosti h where h.sigla = 'HIF-SV'
   and exists (select 1 from public.set_nascosti v where v.sigla = 'SMA' and v.owner_id = h.owner_id);
update public.set_nascosti set sigla = 'SMA' where sigla = 'HIF-SV';

update public.set_carte s set cardmarket_id = c.prima, aggiornato_il = now()
  from (values
  ('AQ', 1, 275052::bigint, 275073::bigint), ('AQ', 2, 275041::bigint, 275074::bigint), ('AQ', 3, 275072::bigint, 275075::bigint), ('AQ', 4, 275060::bigint, 275076::bigint),
  ('AQ', 5, 275059::bigint, 275077::bigint), ('AQ', 6, 275062::bigint, 275078::bigint), ('AQ', 8, 275063::bigint, 275080::bigint), ('AQ', 10, 275065::bigint, 275082::bigint),
  ('AQ', 11, 275064::bigint, 275083::bigint), ('AQ', 12, 275051::bigint, 275084::bigint), ('AQ', 13, 275084::bigint, 275085::bigint), ('AQ', 14, 275050::bigint, 275086::bigint),
  ('AQ', 15, 275086::bigint, 275087::bigint), ('AQ', 16, 275053::bigint, 275088::bigint), ('AQ', 17, 275054::bigint, 275089::bigint), ('AQ', 19, 275056::bigint, 275091::bigint),
  ('AQ', 20, 275055::bigint, 275092::bigint), ('AQ', 21, 275092::bigint, 275093::bigint), ('AQ', 22, 275049::bigint, 275094::bigint), ('AQ', 23, 275048::bigint, 275095::bigint),
  ('AQ', 24, 275043::bigint, 275096::bigint), ('AQ', 25, 275042::bigint, 275097::bigint), ('AQ', 26, 275044::bigint, 275098::bigint), ('AQ', 32, 275045::bigint, 275104::bigint),
  ('AQ', 34, 275047::bigint, 275106::bigint), ('AQ', 35, 275058::bigint, 275107::bigint), ('AQ', 36, 275046::bigint, 275108::bigint), ('AQ', 37, 275057::bigint, 275109::bigint),
  ('AQ', 38, 275061::bigint, 275110::bigint), ('AQ', 39, 275069::bigint, 275111::bigint), ('AQ', 40, 275071::bigint, 275112::bigint), ('AQ', 41, 275070::bigint, 275113::bigint),
  ('AQ', 42, 275068::bigint, 275114::bigint), ('AQ', 43, 275066::bigint, 275115::bigint), ('AQ', 44, 275067::bigint, 275116::bigint), ('AQ', 148, 275091::bigint, 275224::bigint),
  ('AQ', 150, 275096::bigint, 275226::bigint), ('SK', 2, 275238::bigint, 275260::bigint), ('SK', 3, 275227::bigint, 275261::bigint), ('SK', 4, 275258::bigint, 275262::bigint),
  ('SK', 5, 275246::bigint, 275263::bigint), ('SK', 6, 275245::bigint, 275264::bigint), ('SK', 7, 275248::bigint, 275265::bigint), ('SK', 8, 275249::bigint, 275266::bigint),
  ('SK', 9, 275251::bigint, 275267::bigint), ('SK', 10, 275250::bigint, 275268::bigint), ('SK', 11, 275237::bigint, 275269::bigint), ('SK', 12, 275236::bigint, 275270::bigint),
  ('SK', 13, 275239::bigint, 275271::bigint), ('SK', 14, 275240::bigint, 275272::bigint), ('SK', 15, 275242::bigint, 275273::bigint), ('SK', 16, 275241::bigint, 275274::bigint),
  ('SK', 17, 275234::bigint, 275275::bigint), ('SK', 19, 275228::bigint, 275277::bigint), ('SK', 20, 275277::bigint, 275278::bigint), ('SK', 21, 275230::bigint, 275279::bigint),
  ('SK', 22, 275231::bigint, 275280::bigint), ('SK', 24, 275233::bigint, 275282::bigint), ('SK', 25, 275244::bigint, 275283::bigint), ('SK', 26, 275232::bigint, 275284::bigint),
  ('SK', 27, 275243::bigint, 275285::bigint), ('SK', 28, 275247::bigint, 275286::bigint), ('SK', 29, 275257::bigint, 275287::bigint), ('SK', 30, 275254::bigint, 275288::bigint),
  ('SK', 31, 275256::bigint, 275289::bigint), ('SK', 32, 275255::bigint, 275290::bigint), ('SK', 33, 275252::bigint, 275291::bigint), ('SK', 35, 275253::bigint, 275293::bigint),
  ('SK', 44, 275288::bigint, 275302::bigint), ('SK', 56, 275267::bigint, 275314::bigint), ('SK', 147, 275264::bigint, 275405::bigint), ('SK', 150, 275272::bigint, 275408::bigint),
  ('COL', 2, 279639::bigint, 279645::bigint), ('COL', 3, 279640::bigint, 279646::bigint), ('COL', 6, 279643::bigint, 279649::bigint), ('COL', 9, 279642::bigint, 279652::bigint),
  ('COL', 12, 279638::bigint, 279655::bigint), ('COL', 15, 279637::bigint, 279658::bigint), ('COL', 19, 279633::bigint, 279662::bigint), ('COL', 20, 279635::bigint, 279663::bigint),
  ('RR', 1, 278570::bigint, 278575::bigint), ('RR', 2, 278569::bigint, 278576::bigint), ('RR', 3, 278572::bigint, 278577::bigint), ('RR', 4, 278571::bigint, 278578::bigint),
  ('RR', 6, 278574::bigint, 278580::bigint), ('PL', 81, 278419::bigint, 278502::bigint), ('PL', 97, 278421::bigint, 278518::bigint), ('PL', 102, 278420::bigint, 278523::bigint),
  ('AR', 52, 278870::bigint, 278924::bigint)
) as c(sigla, numero, prima, giusta)
 where s.sigla = c.sigla and s.numero = c.numero and s.cardmarket_id = c.giusta;
update public.set_carte set cardmarket_id = null, cardmarket_id_dubbio = 278869, aggiornato_il = now()
 where sigla = 'AR' and numero = 46 and variante in ('normale', 'reverse') and cardmarket_id = 278918;
update public.set_carte set cardmarket_id = null, cardmarket_id_dubbio = 278869, aggiornato_il = now()
 where sigla = 'AR' and numero = 72 and variante in ('normale', 'reverse') and cardmarket_id = 278944;
update public.catalogo_tcgdex set stato = 'ignorato', nota = 'su TCGdex il 13/11/2026, non nel catalogo: vecchio o TCG Pocket'
 where tcgdex_id in ('gym1', 'gym2', 'si1', 'ex7', 'ex16', 'pop6', 'pop8', 'pl3', 'ru1', 'bw11', 'dc1');
commit;
