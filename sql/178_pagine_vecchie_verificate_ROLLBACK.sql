-- ROLLBACK della 178 — toglie le pagine messe dalla 178 (solo se sono ancora quelle).
begin;
update public.set_carte s set cardmarket_url = null, aggiornato_il = now()
  from public.pulizia_pagine_178 p
 where (s.sigla, s.numero, s.variante) = (p.sigla, p.numero, p.variante) and s.cardmarket_url = p.pagina;
drop table if exists public.pulizia_pagine_178;
commit;
