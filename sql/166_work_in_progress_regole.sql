-- 166: work_in_progress, una sola regola di lettura (28/11/2026).
-- La regola "solo admin scrive i work in progress" era FOR ALL: valeva anche come seconda regola di
-- lettura accanto a "chiunque autenticato legge" (l'ultimo avviso di regole doppie dopo sql/164).
-- Diventa tre regole solo di scrittura (inserisce, modifica, cancella), sempre solo per l'admin.
-- Chi legge e chi scrive non cambia: l'admin è anche autenticato, quindi legge con l'altra regola.
-- Contiene DROP POLICY: va lanciato nell'SQL Editor.

begin;

drop policy "solo admin scrive i work in progress" on public.work_in_progress;
create policy "solo admin inserisce i work in progress" on public.work_in_progress
  for insert to public with check ((select public.is_admin()));
create policy "solo admin modifica i work in progress" on public.work_in_progress
  for update to public using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "solo admin cancella i work in progress" on public.work_in_progress
  for delete to public using ((select public.is_admin()));

commit;

-- verifica: 0 righe (nessuna tabella con due regole di lettura permissive)
with p as (select tablename, cmd, permissive, unnest(roles) r from pg_policies where schemaname = 'public')
select tablename, r, count(*) from p
 where permissive = 'PERMISSIVE' and cmd in ('SELECT', 'ALL')
 group by 1, 2 having count(*) > 1;
