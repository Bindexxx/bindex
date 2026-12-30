-- 210 (31/12/2026): "Hard delete" nel pannello admin toglie davvero tutto quello che è di quell'utente.
--
-- admin_hard_delete_user (sql/78) si fermava con un errore se l'utente aveva dei contenitori (tabella nata dopo, sql/162).
-- E quando riusciva lasciava indietro: lo storico prezzi, i file nello Storage (foto delle carte, avatar, copertine), i
-- suoi dati anagrafici copiati nel Registro admin e le sue richieste al gruppo degli admin.
--
-- Cosa cambia:
--  1. admin_hard_delete_user toglie anche contenitori, storico prezzi e richieste (nome utente proposto, foto…). Nel
--     Registro restano le azioni, non i dati: quali campi anagrafici sono cambiati e non i valori, il ban senza il motivo.
--     Se domani una tabella nuova ha una chiave verso l'utente, la svuota da sola invece di fermarsi.
--     Se dell'utente ci sono ancora file nello Storage si ferma: prima vanno tolti quelli, e lo fa la pagina admin.
--  2. admin_file_utente(p_target, p_limite): l'elenco di quei file, solo per l'admin.
--  3. Due regole dello Storage: l'admin vede le foto delle carte e può eliminare i file degli utenti (user-media,
--     foto-carte). Le immagini del catalogo caricate dagli utenti restano: sono di tutti.
--  4. Pulisce quello che è rimasto degli utenti già cancellati: storico prezzi e dati copiati nel Registro.
--
-- La funzione si riscrive intera: prima controlla che sul DB ci sia quella della sql/78, altrimenti si ferma e non cambia
-- niente. Si può lanciare prima o dopo aver pubblicato il sito (senza, "Hard delete" si ferma con un messaggio).
-- Ritorno indietro: 210_elimina_utente_completa_ROLLBACK.sql (i dati tolti al punto 4 non tornano).

begin;

do $do$
declare
  v_def text := pg_get_functiondef('public.admin_hard_delete_user(uuid)'::regprocedure);
begin
  if v_def like '%sql/210%' then
    raise exception '210: è già stato lanciato: non cambia niente';
  end if;
  if md5(regexp_replace(v_def, '\s+', ' ', 'g')) <> '77091e8fb79f3d09b489081087ba028c' then
    raise exception '210: admin_hard_delete_user sul DB non è quella che conosco: mandami il suo testo prima di continuare';
  end if;
end
$do$;

create function public.admin_file_utente(p_target uuid, p_limite integer default 500)
 returns table(bucket text, percorso text)
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;
  return query
    select o.bucket_id::text, o.name::text from storage.objects o
     where o.bucket_id in ('user-media', 'foto-carte') and o.name like p_target::text || '/%'
     order by 1, 2 limit greatest(1, least(coalesce(p_limite, 500), 1000));
end;
$function$;
revoke all on function public.admin_file_utente(uuid, integer) from public, anon;
grant execute on function public.admin_file_utente(uuid, integer) to authenticated;

create policy "admin vede le foto dettaglio" on storage.objects
  for select to authenticated using (bucket_id = 'foto-carte' and public.is_admin());
create policy "admin elimina i file degli utenti" on storage.objects
  for delete to authenticated using (bucket_id in ('user-media', 'foto-carte') and public.is_admin());

create or replace function public.admin_hard_delete_user(p_target uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_chiave record;
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;
  if p_target = auth.uid() then
    raise exception 'Non puoi eliminare il tuo stesso account';
  end if;
  -- sql/210: i file si tolgono solo dalla pagina admin, e prima dell'account (dopo non si saprebbe più di chi sono)
  if exists (select 1 from storage.objects where bucket_id in ('user-media', 'foto-carte') and name like p_target::text || '/%') then
    raise exception 'Restano dei file di questo utente: ricarica la pagina admin e riprova';
  end if;
  perform public.log_admin_action('hard_delete', p_target, null);

  -- 1. Scambi (le righe cadono in cascata dalla richiesta; poi gli avanzi)
  delete from public.richieste_scambio where proprietario_id = p_target or richiedente_id = p_target;
  delete from public.richieste_scambio_righe where proprietario_id = p_target or richiedente_id = p_target;

  -- 2. Dati propri — figli prima dei padri
  delete from public.binder_carte where owner_id = p_target;
  delete from public.scaffale_prodotti where owner_id = p_target;
  delete from public.foto_carte where owner_id = p_target;
  delete from public.user_media where user_id = p_target;
  delete from public.carte where owner_id = p_target;
  delete from public.prodotti_sealed where owner_id = p_target;
  delete from public.wishlist where owner_id = p_target;
  delete from public.wishlist_sealed where owner_id = p_target;
  delete from public.location where owner_id = p_target;
  delete from public.contenitori where owner_id = p_target;
  delete from public.storico_prezzi where owner_id = p_target;
  delete from public.preferenze_utente where owner_id = p_target;
  delete from public.missioni_completate where owner_id = p_target;
  delete from public.traguardi_riscossi where owner_id = p_target;
  delete from public.inventario_ricompense where owner_id = p_target;
  delete from public.bustina_carte_possedute where owner_id = p_target;
  delete from public.achievement_sbloccati where owner_id = p_target;
  delete from public.segnalazioni_bug where owner_id = p_target;
  delete from public.pending_requests where user_id = p_target;
  delete from public.activity_log where user_id = p_target;
  delete from public.worker_presenza where user_id = p_target;
  delete from public.coda_lavoro where creato_da = p_target;

  -- 3. Tracce su righe altrui (colonne nullable) — la riga resta
  update public.admin_audit_log set admin_id = null where admin_id = p_target;
  update public.chat_restrizioni_utente set impostato_da = null where impostato_da = p_target;
  update public.coda_lavoro set claimed_by = null where claimed_by = p_target;
  update public.ordini set creato_da = null where creato_da = p_target;
  update public.ordini set preso_in_carico_da = null where preso_in_carico_da = p_target;
  update public.pending_requests set reviewed_by = null where reviewed_by = p_target;
  update public.user_media set reviewed_by = null where reviewed_by = p_target;
  update public.work_in_progress set attivato_da = null where attivato_da = p_target;

  -- 4. Registro admin: restano le azioni, non i dati personali
  update public.admin_audit_log
     set details = case action when 'ban' then details - 'reason'
                               else jsonb_build_object('campi', (select jsonb_agg(k order by k) from jsonb_object_keys(details) k)) end
   where target_user_id = p_target and (action = 'ban' or (action = 'anagrafica_update' and not details ? 'campi'));

  -- 5. Tabelle nate dopo questa funzione: chi ha una chiave verso l'utente che non si chiude da sola
  for v_chiave in
    select c.conrelid::regclass::text as tabella, a.attname as colonna, a.attnotnull as obbligatoria
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype in ('a', 'r')
       and n.nspname in ('public', 'storage') and t.relname <> 'profiles'
  loop
    if v_chiave.obbligatoria then
      execute format('delete from %s where %I = $1', v_chiave.tabella, v_chiave.colonna) using p_target;
    else
      execute format('update %s set %I = null where %I = $1', v_chiave.tabella, v_chiave.colonna, v_chiave.colonna) using p_target;
    end if;
  end loop;

  -- 6. Profilo e utente (il resto va in cascata)
  delete from public.profiles where id = p_target;
  delete from auth.users where id = p_target;
end;
$function$;

-- Quello che è rimasto degli utenti già cancellati
delete from public.storico_prezzi s where not exists (select 1 from auth.users u where u.id = s.owner_id);
update public.admin_audit_log l
   set details = case l.action when 'ban' then l.details - 'reason'
                               else jsonb_build_object('campi', (select jsonb_agg(k order by k) from jsonb_object_keys(l.details) k)) end
 where (l.action = 'ban' or (l.action = 'anagrafica_update' and not l.details ? 'campi'))
   and l.target_user_id is not null and not exists (select 1 from auth.users u where u.id = l.target_user_id);

commit;

-- Controllo (non cambia niente). Atteso: true · 2 · 0 · nessuna
-- Se nell'ultima colonna ci sono dei nomi sono cartelle di file di utenti già cancellati: mandameli, non toccarle.
select pg_get_functiondef('public.admin_hard_delete_user(uuid)'::regprocedure) like '%sql/210%' as funzione_aggiornata,
       (select count(*) from pg_policies where schemaname = 'storage'
           and policyname in ('admin vede le foto dettaglio', 'admin elimina i file degli utenti')) as regole_storage,
       (select count(*) from public.storico_prezzi s where not exists (select 1 from auth.users u where u.id = s.owner_id)) as prezzi_di_nessuno,
       (select coalesce(string_agg(distinct o.bucket_id || '/' || split_part(o.name, '/', 1), ', '), 'nessuna') from storage.objects o
         where o.bucket_id in ('user-media', 'foto-carte')
           and not exists (select 1 from auth.users u where u.id::text = split_part(o.name, '/', 1))) as cartelle_di_utenti_cancellati;
