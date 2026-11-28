-- 164: le 5 coppie di regole di lettura doppie diventano una per tabella (28/11/2026).
-- Su 5 tabelle c'erano due regole di lettura (PERMISSIVE, SELECT) per lo stesso ruolo: "le proprie
-- righe" e "l'admin vede tutto". Postgres le valuta tutte e due per ogni riga: il controllo di
-- Supabase le segnala come lente. Diventano una sola regola con la stessa condizione:
-- "proprie righe OPPURE admin". Chi vede cosa non cambia.
-- is_admin() va dentro una (select …): calcolata una volta per richiesta e non per riga.
-- Le regole di scrittura non si toccano (user_media UPDATE resta com'è: due regole con
-- WITH CHECK diversi, unirle cambierebbe cosa può scrivere l'admin).
-- In più: il trigger delle carte di sql/162 (_carte_location_secondaria_pulisci, SECURITY DEFINER)
-- risultava chiamabile da anon/authenticated via /rest/v1/rpc. Non fa niente fuori da un trigger,
-- ma si toglie il permesso (i trigger continuano a scattare: il permesso serve solo a crearli).
-- Contiene DROP POLICY e REVOKE: va lanciato nell'SQL Editor.

begin;

-- bustina_carte_possedute
alter policy "propria collezione bustina" on public.bustina_carte_possedute
  using ((owner_id = ( SELECT auth.uid() AS uid)) or (select public.is_admin()));
drop policy "admin vede tutte le carte bustina" on public.bustina_carte_possedute;

-- chat_restrizioni_utente
alter policy "chat_restrizioni_select_proprio" on public.chat_restrizioni_utente
  using ((( SELECT auth.uid() AS uid) = owner_id) or (select public.is_admin()));
drop policy "chat_restrizioni_admin_select" on public.chat_restrizioni_utente;

-- pending_requests
alter policy "utente vede le proprie richieste" on public.pending_requests
  using ((( SELECT auth.uid() AS uid) = user_id) or (select public.is_admin()));
drop policy "admin vede tutte le richieste" on public.pending_requests;

-- profiles
alter policy "utente vede il proprio profilo" on public.profiles
  using ((( SELECT auth.uid() AS uid) = id) or (select public.is_admin()));
drop policy "admin vede tutti i profili" on public.profiles;

-- user_media
alter policy "utente vede i propri media" on public.user_media
  using ((( SELECT auth.uid() AS uid) = user_id) or (select public.is_admin()));
drop policy "admin vede tutti i media" on public.user_media;

-- trigger di sql/162
revoke execute on function public._carte_location_secondaria_pulisci() from public, anon, authenticated;

commit;

-- verifica: deve restituire 0 righe (nessuna tabella con due regole di lettura permissive)
with p as (select tablename, cmd, permissive, unnest(roles) r from pg_policies where schemaname = 'public')
select tablename, r, count(*) from p
 where permissive = 'PERMISSIVE' and cmd in ('SELECT', 'ALL')
 group by 1, 2 having count(*) > 1;
