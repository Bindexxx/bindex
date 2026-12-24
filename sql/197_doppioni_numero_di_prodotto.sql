-- ============================================================================
-- 197 (24/12/2026) — DOPPIONI NELLA RICERCA: NUMERO DI PRODOTTO ANCHE SULLA VERSIONE NORMALE (già lanciata)
--
-- 736 carte avevano il numero di prodotto di Cardmarket solo su una loro versione e la riga
-- "normale" vuota: la ricerca le mostrava due volte, una senza link ("bcr 1" dava due Oddish).
-- Su Cardmarket la versione normale è lo stesso prodotto. Il numero stava:
--   666  sulla reverse             BCR 130, BUS 113, BLW 112, DRX 112, EP 96, NXD 86, UND 4,
--                                  AR 3, HS 3, TRI 3, RR 2, UL 2
--    30  sull'arcobaleno o sull'oro, l'unica versione che esiste: BUS 148-169, SFA 95-99,
--                                  ASR-TG 29-30, DLR 141
--    29  sulla holo prima edizione JU 1-16 e 13 di RO
--    11  sulla holo                DX 4 e 14, EM 1, 7, 10 e 11, HL 11, UF 4, 9, 13 e 17
--
-- Letto sul DB LIVE il 24/12 e controllato carta per carta: il numero sta nella serie del suo
-- set (numero di prodotto e numero di carta vanno avanti insieme, come nelle altre carte del
-- set) e nessun'altra carta lo usa.
--
-- COSA FA: solo le righe "normale" senza numero e senza pagina di queste 736 carte: prendono il
-- numero della loro gemella. In 30 (JU, RO, HS 123) c'era un numero "dubbio": si toglie, perché
-- ora quello giusto è sicuro. Se le righe non sono esattamente quelle lette il 24/12 si ferma e
-- non cambia niente. Non tocca nomi, foto, pagine, né le carte del gruppo.
-- Ritorno indietro: 197_doppioni_numero_di_prodotto_ROLLBACK.sql.
-- ============================================================================

do $$
declare
    v_righe integer;
    v_impronta text;
begin
    with gemelle as (
        select distinct on (sigla, numero) sigla, numero, cardmarket_id
          from public.set_carte
         where cardmarket_id is not null
           and variante in ('reverse', 'holo', 'holo-rainbow', 'holo-gold', 'holo-1st-edition')
         order by sigla, numero,
                  array_position(array['reverse', 'holo', 'holo-rainbow', 'holo-gold', 'holo-1st-edition'], variante)
    ), cambiate as (
        update public.set_carte n
           set cardmarket_id = g.cardmarket_id, cardmarket_id_dubbio = null, aggiornato_il = now()
          from gemelle g
         where n.sigla = g.sigla and n.numero = g.numero and n.variante = 'normale'
           and n.cardmarket_id is null and n.cardmarket_url is null
        returning n.sigla, n.numero, n.cardmarket_id
    )
    select count(*), md5(string_agg(sigla || '|' || numero || '|' || cardmarket_id, ',' order by sigla collate "C", numero))
      into v_righe, v_impronta
      from cambiate;
    if v_righe <> 736 or v_impronta <> '3f8b74f5df574e5a76d92481e63beeb2' then
        raise exception '197: % righe invece di 736, o diverse da quelle lette il 24/12: non cambia niente', v_righe;
    end if;
end $$;

-- Controllo (non cambia niente): 0 = nessuna riga normale è rimasta senza il numero della gemella
select count(*) as rimaste
  from public.set_carte n
 where n.variante = 'normale' and n.cardmarket_id is null and n.cardmarket_url is null
   and exists (select 1 from public.set_carte g
                where g.sigla = n.sigla and g.numero = n.numero and g.cardmarket_id is not null
                  and g.variante in ('reverse', 'holo', 'holo-rainbow', 'holo-gold', 'holo-1st-edition'));
