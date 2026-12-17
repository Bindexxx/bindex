-- ROLLBACK della 182 — toglie le pagine messe dalla 182 (solo se sono ancora quelle).
-- Le foto che le carte del gruppo hanno preso restano (sono quelle vere della pagina).
begin;
update public.set_carte s set cardmarket_url = null, aggiornato_il = now()
  from public.pulizia_pagine_182 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and s.cardmarket_url = p.pagina;
drop table if exists public.pulizia_pagine_182;
commit;
