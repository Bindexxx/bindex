-- ROLLBACK della 181 — TK10A e TK10L tornano come prima: numeri di prodotto, "dubbi" e pagine di prima,
-- e si tolgono le 12 Energie Combattimento aggiunte.
begin;
delete from public.set_carte s using public.pulizia_181 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and p.azione = 'nuova';
update public.set_carte s set cardmarket_id = null, cardmarket_id_dubbio = null
  from public.pulizia_181 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and p.azione = 'corretta';
update public.set_carte s
   set cardmarket_id = p.id_prima, cardmarket_id_dubbio = p.dubbio_prima, cardmarket_url = p.url_prima, aggiornato_il = now()
  from public.pulizia_181 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and p.azione = 'corretta';
drop table if exists public.pulizia_181;
commit;
