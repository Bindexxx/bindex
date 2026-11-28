-- 165: codici delle Battle Academy rimasti vuoti o sbagliati (28/11/2026).
-- Letti uno per uno sulle pagine di Cardmarket il 28/11 (campo "Numero"): per queste carte
-- Cardmarket dà il numero del mazzo stampato in basso a destra ("C01", "P26") o la sigla del mazzo
-- ("MWT", "EVE"), come già per le altre righe BA20/BA22/BA24 che lo avevano.
-- - BA20 4 e 5 avevano "18" e "120" (letti male dal link "BA2018" / "BA20120"): sono C01 e C28.
-- - BA20 19, 20, 21, 36, 49 e BA22 1-20 (17 carte esclusive delle Battle Academy 2022) erano vuote.
-- Le WCD 2025 rimaste (energie, Munkidori V1, Turum V2, Olim) su Cardmarket non hanno un numero:
-- restano come sono.

begin;

update public.set_carte c
   set codice = v.codice
  from (values
    ('BA20', 4, '18', 'C01'), ('BA20', 5, '120', 'C28'),
    ('BA20', 19, null, 'C02'), ('BA20', 20, null, 'P03'), ('BA20', 21, null, 'MWT'),
    ('BA20', 36, null, 'P26'), ('BA20', 49, null, 'MWT'),
    ('BA22', 1, null, 'EVE'), ('BA22', 3, null, 'EVE'), ('BA22', 4, null, 'EVE'), ('BA22', 6, null, 'EVE'),
    ('BA22', 7, null, 'EVE'), ('BA22', 8, null, 'EVE'), ('BA22', 9, null, 'EVE'), ('BA22', 10, null, 'EVE'),
    ('BA22', 11, null, 'EVE'), ('BA22', 12, null, 'EVE'), ('BA22', 13, null, 'EVE'), ('BA22', 15, null, 'EVE'),
    ('BA22', 16, null, 'EVE'), ('BA22', 17, null, 'EVE'), ('BA22', 18, null, 'EVE'), ('BA22', 19, null, 'EVE'),
    ('BA22', 20, null, 'EVE')
  ) as v(sigla, numero, prima, codice)
 where c.sigla = v.sigla and c.numero = v.numero and c.variante = 'normale'
   and c.codice is not distinct from v.prima;

commit;

-- verifica: 0 righe senza codice in BA20/BA22, BA20 4 e 5 corretti
select sigla, count(*) filter (where codice is null) senza_codice,
       string_agg(numero || '=' || codice, ', ') filter (where sigla = 'BA20' and numero in (4, 5)) ba20_4_5
  from public.set_carte where sigla in ('BA20', 'BA22') group by 1 order by 1;
