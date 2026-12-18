-- ROLLBACK della 191 — SVI 65 normale torna senza numero di prodotto e senza pagina (com'era il 18/12).
begin;
update public.set_carte
   set cardmarket_id = null, cardmarket_url = null, aggiornato_il = now()
 where sigla = 'SVI' and numero = 65 and variante = 'normale' and cardmarket_id = 702361;
commit;
