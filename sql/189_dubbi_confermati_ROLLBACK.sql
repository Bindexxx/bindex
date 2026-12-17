-- ROLLBACK della 189 — rimette numero di prodotto, "dubbio" e pagina di prima sulle righe cambiate.
-- Le foto prese restano (sono quelle vere della pagina).
begin;
update public.set_carte s
   set cardmarket_id = p.id_prima, cardmarket_id_dubbio = p.dubbio_prima, cardmarket_url = p.url_prima,
       aggiornato_il = now()
  from public.pulizia_189 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante);
drop table if exists public.pulizia_189;
commit;
