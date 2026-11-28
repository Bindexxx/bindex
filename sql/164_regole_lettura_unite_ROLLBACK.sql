-- ROLLBACK di 164: di nuovo due regole di lettura per tabella.
-- Si può lanciare anche col connettore (solo ALTER e CREATE POLICY).

begin;

alter policy "propria collezione bustina" on public.bustina_carte_possedute
  using (owner_id = ( SELECT auth.uid() AS uid));
create policy "admin vede tutte le carte bustina" on public.bustina_carte_possedute for select to public using (is_admin());

alter policy "chat_restrizioni_select_proprio" on public.chat_restrizioni_utente
  using (( SELECT auth.uid() AS uid) = owner_id);
create policy "chat_restrizioni_admin_select" on public.chat_restrizioni_utente for select to public using (is_admin());

alter policy "utente vede le proprie richieste" on public.pending_requests
  using (( SELECT auth.uid() AS uid) = user_id);
create policy "admin vede tutte le richieste" on public.pending_requests for select to public using (is_admin());

alter policy "utente vede il proprio profilo" on public.profiles
  using (( SELECT auth.uid() AS uid) = id);
create policy "admin vede tutti i profili" on public.profiles for select to public using (is_admin());

alter policy "utente vede i propri media" on public.user_media
  using (( SELECT auth.uid() AS uid) = user_id);
create policy "admin vede tutti i media" on public.user_media for select to public using (is_admin());

grant execute on function public._carte_location_secondaria_pulisci() to public, anon, authenticated;

commit;
