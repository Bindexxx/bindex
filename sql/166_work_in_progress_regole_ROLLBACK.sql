-- ROLLBACK di 166: di nuovo una regola FOR ALL per l'admin. Contiene DROP POLICY: SQL Editor.
begin;
drop policy if exists "solo admin inserisce i work in progress" on public.work_in_progress;
drop policy if exists "solo admin modifica i work in progress" on public.work_in_progress;
drop policy if exists "solo admin cancella i work in progress" on public.work_in_progress;
create policy "solo admin scrive i work in progress" on public.work_in_progress
  for all to public using (is_admin()) with check (is_admin());
commit;
