-- ROLLBACK della 213: torna tutto com'era. I nomi di scaffali cambiati dallo script (rinomine già approvate) restano.
begin;

drop trigger trg_preferenze_nickname on public.preferenze_utente;
drop function public._nickname_controlla();
drop function public._nickname_chiave(text);

drop trigger trg_binders_nome on public.binders;
drop trigger trg_scaffali_nome on public.scaffali;
drop trigger trg_binders_nome_richiesta on public.binders;
drop trigger trg_scaffali_nome_richiesta on public.scaffali;
drop function public._nome_controlla();
drop function public._nome_chiedi_approvazione();

CREATE OR REPLACE FUNCTION public.admin_process_pending_request(p_request_id uuid, p_decisione text, p_payload jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_req record;
  v_nuovo_username text;
  v_nuova_email text;
  v_media_id uuid;
  v_conflitti int;
  v_binder_id uuid; -- 21_binder_nome_con_approvazione.sql
  v_scaffale_id uuid; -- 41_fase1_3_scaffali.sql
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato';
  end if;
  if p_decisione not in ('approved', 'rejected') then
    raise exception 'Decisione non valida';
  end if;
  select * into v_req from public.pending_requests where id = p_request_id;
  if v_req is null then
    raise exception 'Richiesta non trovata';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Richiesta già gestita in precedenza';
  end if;
  if p_decisione = 'approved' then
    if v_req.type = 'password_reset' then
      if p_payload is null or length(coalesce(p_payload->>'new_password', '')) < 6 then
        raise exception 'Password mancante o troppo corta';
      end if;
      update auth.users
      set encrypted_password = extensions.crypt(p_payload->>'new_password', extensions.gen_salt('bf')),
          updated_at = now()
      where id = v_req.user_id;
      delete from auth.refresh_tokens where user_id = v_req.user_id::text;
      delete from auth.sessions where user_id = v_req.user_id;
    elsif v_req.type = 'username_change' then
      v_nuovo_username := trim(v_req.payload->>'nuovo_username');
      if v_nuovo_username is null or length(v_nuovo_username) < 3 then
        raise exception 'Nuovo username mancante o troppo corto nella richiesta';
      end if;
      -- AMBIENTE DI TEST (sql/110, 2026-10-15): account @test.local, come il
      -- completamento del nome in sito ed estensione. In produzione:
      -- '@cardsyncpro.local' (sql/110_..._ROLLBACK.sql).
      v_nuova_email := lower(v_nuovo_username) || '@bindex.it';
      select count(*) into v_conflitti
      from public.profiles
      where lower(username) = lower(v_nuovo_username) and id <> v_req.user_id;
      if v_conflitti > 0 then
        raise exception 'Username già in uso da un altro account';
      end if;
      select count(*) into v_conflitti
      from auth.users
      where email = v_nuova_email and id <> v_req.user_id;
      if v_conflitti > 0 then
        raise exception 'Username già in uso da un altro account (conflitto email interna)';
      end if;
      update public.profiles set username = v_nuovo_username where id = v_req.user_id;
      update auth.users set email = v_nuova_email, updated_at = now() where id = v_req.user_id;
      delete from auth.refresh_tokens where user_id = v_req.user_id::text;
      delete from auth.sessions where user_id = v_req.user_id;
    elsif v_req.type = 'photo_upload' then
      v_media_id := (v_req.payload->>'media_id')::uuid;
      if v_media_id is null then
        raise exception 'Riferimento foto mancante nella richiesta';
      end if;
      update public.user_media
      set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid()
      where id = v_media_id;
    elsif v_req.type = 'binder_nome' then
      v_binder_id := (v_req.payload->>'binder_id')::uuid;
      if v_binder_id is null then
        raise exception 'Riferimento binder mancante nella richiesta';
      end if;
      -- 65b_admin_process_binder_nome_context.sql: flag locale alla
      -- transazione che autorizza QUESTO update di binders.nome (trigger
      -- trg_binders_blocca_rinomina_diretta, sql/26). Era andato perso
      -- quando la funzione è stata ripubblicata da sql/41.
      perform set_config('cardsync.admin_context', 'true', true);
      update public.binders
      set nome = nome_proposto, nome_stato = 'approved', nome_admin_note = null
      where id = v_binder_id and nome_stato = 'pending';
    elsif v_req.type = 'scaffale_nome' then
      -- 41_fase1_3_scaffali.sql: stessa identica logica di 'binder_nome'
      -- sopra, solo tabella diversa.
      v_scaffale_id := (v_req.payload->>'scaffale_id')::uuid;
      if v_scaffale_id is null then
        raise exception 'Riferimento scaffale mancante nella richiesta';
      end if;
      update public.scaffali
      set nome = nome_proposto, nome_stato = 'approved', nome_admin_note = null
      where id = v_scaffale_id and nome_stato = 'pending';
    else
      null;
    end if;
  else
    if v_req.type = 'photo_upload' then
      v_media_id := (v_req.payload->>'media_id')::uuid;
      if v_media_id is not null then
        update public.user_media
        set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(),
            admin_note = p_payload->>'nota'
        where id = v_media_id;
      end if;
    elsif v_req.type = 'binder_nome' then
      v_binder_id := (v_req.payload->>'binder_id')::uuid;
      if v_binder_id is not null then
        update public.binders
        set nome_stato = 'rejected', nome_admin_note = p_payload->>'nota'
        where id = v_binder_id and nome_stato = 'pending';
      end if;
    elsif v_req.type = 'scaffale_nome' then
      -- 41_fase1_3_scaffali.sql: mirror del ramo binder_nome sopra.
      v_scaffale_id := (v_req.payload->>'scaffale_id')::uuid;
      if v_scaffale_id is not null then
        update public.scaffali
        set nome_stato = 'rejected', nome_admin_note = p_payload->>'nota'
        where id = v_scaffale_id and nome_stato = 'pending';
      end if;
    end if;
  end if;
  update public.pending_requests
  set status = p_decisione, reviewed_at = now(), reviewed_by = auth.uid(),
      admin_note = coalesce(p_payload->>'nota', admin_note)
  where id = p_request_id;
  perform public.log_admin_action(
    case when p_decisione = 'approved' then 'request_approved' else 'request_rejected' end,
    v_req.user_id,
    jsonb_build_object('request_id', p_request_id, 'type', v_req.type)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_contesto_richiesta(p_request_id uuid)
 RETURNS TABLE(prima text, dopo text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_req record;
begin
    if not public.is_admin() then
        raise exception 'Non autorizzato';
    end if;
    select * into v_req from public.pending_requests where id = p_request_id;
    if v_req is null then return; end if;
    if v_req.type = 'binder_nome' then
        return query select b.nome, b.nome_proposto from public.binders b
                     where b.id = (v_req.payload->>'binder_id')::uuid;
    elsif v_req.type = 'scaffale_nome' then
        return query select s.nome, s.nome_proposto from public.scaffali s
                     where s.id = (v_req.payload->>'scaffale_id')::uuid;
    end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_binder_pubblico_info(p_binder_id uuid)
 RETURNS TABLE(nome text, tipo text, location_valore text, owner_id uuid, layout text, colore text, nickname text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select b.nome, b.tipo, b.location_valore, b.owner_id, b.layout, b.colore, p.nickname
    from public.binders b
    left join public.preferenze_utente p on p.owner_id = b.owner_id
    where b.id = p_binder_id and b.stato_pubblicazione = 'pubblico';
$function$
;

CREATE OR REPLACE FUNCTION public.leggi_scaffale_pubblico_info(p_scaffale_id uuid)
 RETURNS TABLE(nome text, tipo text, owner_id uuid, nickname text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select s.nome, s.tipo, s.owner_id, p.nickname
    from public.scaffali s
    left join public.preferenze_utente p on p.owner_id = s.owner_id
    where s.id = p_scaffale_id and s.stato_pubblicazione = 'pubblico';
$function$
;

CREATE OR REPLACE FUNCTION public._binders_blocca_rinomina_diretta()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if new.nome is distinct from old.nome
       and coalesce(current_setting('cardsync.admin_context', true), '') <> 'true' then
        raise exception 'Il nome del binder può cambiare solo tramite approvazione admin (proponi un nuovo nome dal pannello Design)';
    end if;
    return new;
end;
$function$
;
create trigger trg_binders_blocca_rinomina_diretta before update on public.binders
    for each row execute function public._binders_blocca_rinomina_diretta();

drop function public._nome_deciso(uuid, boolean, text);
drop function public._nome_fisso(text, text);
alter table public.binders drop column nome_da_approvare;
alter table public.scaffali drop column nome_da_approvare;

commit;

-- Atteso: 0
select count(*) as controlli_della_213 from pg_trigger
 where tgname in ('trg_binders_nome', 'trg_scaffali_nome', 'trg_binders_nome_richiesta', 'trg_scaffali_nome_richiesta', 'trg_preferenze_nickname');
