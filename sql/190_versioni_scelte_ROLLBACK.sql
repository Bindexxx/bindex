-- ROLLBACK della 190 — rimette numero di prodotto, dubbio e pagina di prima sulle 10 righe completate e
-- toglie le 5 promo MEP aggiunte. Le carte del gruppo non vengono toccate.
begin;
update public.set_carte s
   set cardmarket_id = p.id_prima, cardmarket_id_dubbio = p.dubbio_prima, cardmarket_url = p.url_prima,
       aggiornato_il = now()
  from public.pulizia_190 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and p.azione = 'corretta';
delete from public.set_carte s
 using public.pulizia_190 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and p.azione = 'nuova';
drop table if exists public.pulizia_190;
commit;
