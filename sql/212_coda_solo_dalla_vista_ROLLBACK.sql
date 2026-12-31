-- ROLLBACK della 212: si può di nuovo scrivere direttamente in coda_lavoro e il link si ricontrolla a ogni aggiornamento.
begin;

do $do$
declare
  v_def text := pg_get_functiondef('public._coda_carte_view_update()'::regprocedure);
  v_ora text := '-- sql/212: solo se cambia' || chr(10) || '  if new.url_diretto is distinct from old.url_diretto and not (new.url_diretto is null or new.url_diretto in';
begin
  if (length(v_def) - length(replace(v_def, v_ora, ''))) / length(v_ora) <> 1 then
    raise exception 'ROLLBACK 212: la funzione non è quella della 212: non cambia niente';
  end if;
  execute replace(v_def, v_ora, 'if not (new.url_diretto is null or new.url_diretto in');
end
$do$;

grant insert, update, delete, truncate on public.coda_lavoro to anon, authenticated;
create policy "crea proprie richieste" on public.coda_lavoro
  for insert to public with check (creato_da = (select auth.uid()));

commit;

-- Atteso: false · true
select pg_get_functiondef('public._coda_carte_view_update()'::regprocedure) like '%sql/212%' as funzione_aggiornata,
       has_table_privilege('authenticated', 'public.coda_lavoro', 'insert') as tabella_scrivibile;
