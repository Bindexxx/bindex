-- ROLLBACK della 175 — rimette il link di ricerca alle 6 carte, solo se nel frattempo il link non è
-- cambiato di nuovo (per esempio sostituito dall'estensione col link vero).
begin;
update public.carte c set url = p.url_prima
  from public.pulizia_carte_175 p
 where c.id = p.carta and c.url = p.url_dopo;
drop table if exists public.pulizia_carte_175;
commit;
