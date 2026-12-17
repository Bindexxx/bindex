-- ROLLBACK della 176 — rimette pagina e miniatura che il catalogo aveva prima della 176.
-- Tocca solo le righe che la 176 (o qualcosa dopo) ha cambiato. Le carte del gruppo non cambiano.
begin;
update public.set_carte s
   set cardmarket_url = p.cardmarket_url, immagine = p.immagine, aggiornato_il = now()
  from public.set_carte_prima_176 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante)
   and (s.cardmarket_url is distinct from p.cardmarket_url or s.immagine is distinct from p.immagine);
drop table if exists public.set_carte_prima_176;
commit;
