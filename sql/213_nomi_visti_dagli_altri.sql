-- 213 (31/12/2026): i nomi che vedono gli altri seguono le stesse regole alla creazione e alla modifica.
--
-- Binder e scaffali: il nome nuovo passava dall'approvazione di un admin solo quando si rinominava.
--  1. Un nome scelto alla creazione lo vede solo il proprietario. Quando il binder o lo scaffale diventa pubblico parte da
--     sola la richiesta agli admin e, finché non è approvata, chi apre il link legge «Binder» o «Scaffale».
--     I nomi fissi (Wishlist, Scambio, Vetrina, Il mio binder) non hanno bisogno di niente. Quello che oggi è già
--     pubblico resta com'è.
--  2. Approvando si applica il nome scritto nella richiesta, cioè quello che l'admin ha letto. Prima si applicava l'ultimo
--     proposto, anche se era arrivato dopo; e la rinomina degli scaffali, una volta approvata, non cambiava niente.
--     Lo script applica anche le rinomine di scaffali già approvate. Le richieste più vecchie sullo stesso oggetto si
--     chiudono da sole.
--  3. Anche per gli scaffali il nome cambia solo con l'approvazione.
-- Nome mostrato in Match e Chat (nickname): al massimo 30 caratteri e diverso da quello degli altri, senza guardare
-- maiuscole, spazi e accenti. Vale da ora in poi: chi ne ha già uno uguale a un altro lo tiene finché non lo cambia.
--
-- Il sito funziona sia prima sia dopo. Ritorno indietro: 213_nomi_visti_dagli_altri_ROLLBACK.sql

begin;

do $do$
declare
  v record;
begin
  if to_regprocedure('public._nome_deciso(uuid, boolean, text)') is not null then
    raise exception '213: è già stato lanciato: non cambia niente';
  end if;
  for v in select * from (values
      ('public.admin_process_pending_request(uuid, text, jsonb)', '413269a5b2f3d4647e76bf0775cdc578'),
      ('public.admin_contesto_richiesta(uuid)', 'd35cabbbd735583bdd2c88d262ba08b3'),
      ('public.leggi_binder_pubblico_info(uuid)', 'ef4fa0430cf76ed913d67072ebef923f'),
      ('public.leggi_scaffale_pubblico_info(uuid)', '452da437f86a40067211ba16ba27a29c'),
      ('public._binders_blocca_rinomina_diretta()', '64f2e67ccd8b3cb9f98b5cbfbf2e98a4')) as x(firma, atteso)
  loop
    if md5(regexp_replace(pg_get_functiondef(to_regprocedure(v.firma)), '\s+', ' ', 'g')) is distinct from v.atteso then
      raise exception '213: % sul DB non è quella che conosco: mandami il suo testo prima di continuare', v.firma;
    end if;
  end loop;
end
$do$;

-- ── Binder e scaffali ─────────────────────────────────────────────────────────

alter table public.binders add column nome_da_approvare boolean not null default false;
alter table public.scaffali add column nome_da_approvare boolean not null default false;
comment on column public.binders.nome_da_approvare is 'Il nome lo ha scelto il proprietario e nessun admin lo ha ancora approvato: gli altri non lo vedono (sql/213). Lo gestisce il DB.';
comment on column public.scaffali.nome_da_approvare is 'Come binders.nome_da_approvare (sql/213).';

-- I nomi che mette il sito da solo.
create function public._nome_fisso(p_tipo text, p_nome text)
 returns boolean
 language sql
 immutable
 set search_path to 'public'
as $function$
  select p_nome is null or (p_tipo, p_nome) in
    (('scambio', 'Scambio'), ('wishlist', 'Wishlist'), ('extra', 'Il mio binder'), ('vetrina', 'Vetrina'), ('location', 'SCAMBIO'));
$function$;

create function public._nome_controlla()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
    if tg_op = 'INSERT' then
        new.nome_da_approvare := not public._nome_fisso(new.tipo, new.nome);
    elsif coalesce(current_setting('cardsync.admin_context', true), '') <> 'true' then
        if new.nome is distinct from old.nome then
            raise exception 'Il nome può cambiare solo con l''approvazione di un admin: proponi quello nuovo dal sito';
        end if;
        new.nome_da_approvare := old.nome_da_approvare;
    end if;
    return new;
end;
$function$;

-- Diventa pubblico con un nome mai approvato: la richiesta agli admin parte da sola, una volta per nome.
create function public._nome_chiedi_approvazione()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    v_tipo text := case tg_table_name when 'binders' then 'binder_nome' else 'scaffale_nome' end;
    v_chiave text := case tg_table_name when 'binders' then 'binder_id' else 'scaffale_id' end;
begin
    insert into public.pending_requests (user_id, type, status, payload)
    select new.owner_id, v_tipo, 'pending', jsonb_build_object(v_chiave, new.id, 'nome_proposto', new.nome)
     where not exists (select 1 from public.pending_requests r
                        where r.user_id = new.owner_id and r.type = v_tipo and r.payload ->> v_chiave = new.id::text
                          and (r.status = 'pending' or r.payload ->> 'nome_proposto' = new.nome));
    return null;
end;
$function$;

drop trigger trg_binders_blocca_rinomina_diretta on public.binders;
drop function public._binders_blocca_rinomina_diretta();
create trigger trg_binders_nome before insert or update on public.binders for each row execute function public._nome_controlla();
create trigger trg_scaffali_nome before insert or update on public.scaffali for each row execute function public._nome_controlla();
create trigger trg_binders_nome_richiesta after insert or update of stato_pubblicazione on public.binders
    for each row when (new.nome_da_approvare and new.stato_pubblicazione = 'pubblico') execute function public._nome_chiedi_approvazione();
create trigger trg_scaffali_nome_richiesta after insert or update of stato_pubblicazione on public.scaffali
    for each row when (new.nome_da_approvare and new.stato_pubblicazione = 'pubblico') execute function public._nome_chiedi_approvazione();

-- La decisione dell'admin: vale il nome scritto nella richiesta.
create function public._nome_deciso(p_richiesta uuid, p_ok boolean, p_nota text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    r public.pending_requests%rowtype;
    v_binder boolean;
    v_id uuid;
    v_nome text;
begin
    select * into r from public.pending_requests where id = p_richiesta;
    v_binder := r.type = 'binder_nome';
    v_id := (r.payload ->> case when v_binder then 'binder_id' else 'scaffale_id' end)::uuid;
    v_nome := btrim(coalesce(r.payload ->> 'nome_proposto', ''));
    if p_ok and (v_id is null or v_nome = '' or char_length(v_nome) > 60) then
        raise exception 'Nella richiesta il nome manca o supera i 60 caratteri: rifiutala';
    end if;
    perform set_config('cardsync.admin_context', 'true', true);
    -- nome_stato resta "pending" se intanto è arrivata una proposta diversa.
    execute format(case when p_ok then
        'update public.%I set nome = $1, nome_da_approvare = false, nome_admin_note = null,
                nome_stato = case when nome_stato = ''pending'' and nome_proposto is distinct from $1 then ''pending'' else ''approved'' end
          where id = $2 and owner_id = $3'
        else
        'update public.%I set nome_stato = ''rejected'', nome_admin_note = $4
          where id = $2 and owner_id = $3 and case when nome_stato = ''pending'' then nome_proposto = $1 else nome_da_approvare and nome = $1 end'
        end, case when v_binder then 'binders' else 'scaffali' end) using v_nome, v_id, r.user_id, p_nota;
    perform set_config('cardsync.admin_context', '', true);
    if p_ok then
        update public.pending_requests p
           set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(), admin_note = 'Sostituita da una proposta più recente'
         where p.status = 'pending' and p.type = r.type and p.user_id = r.user_id and p.id <> r.id and p.created_at <= r.created_at
           and p.payload ->> case when v_binder then 'binder_id' else 'scaffale_id' end = v_id::text;
    end if;
end;
$function$;
revoke all on function public._nome_deciso(uuid, boolean, text) from public, anon, authenticated;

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
    elsif v_req.type in ('binder_nome', 'scaffale_nome') then
      perform public._nome_deciso(p_request_id, true, null);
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
    elsif v_req.type in ('binder_nome', 'scaffale_nome') then
      perform public._nome_deciso(p_request_id, false, p_payload->>'nota');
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
        return query select case when b.nome_da_approvare then null else b.nome end, v_req.payload->>'nome_proposto' from public.binders b
                     where b.id = (v_req.payload->>'binder_id')::uuid;
    elsif v_req.type = 'scaffale_nome' then
        return query select case when s.nome_da_approvare then null else s.nome end, v_req.payload->>'nome_proposto' from public.scaffali s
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
    select case when b.nome_da_approvare then null else b.nome end, b.tipo,
           case when b.location_valore = 'SCAMBIO' then b.location_valore end, b.owner_id, b.layout, b.colore, p.nickname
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
    select case when s.nome_da_approvare then null else s.nome end, s.tipo, s.owner_id, p.nickname
    from public.scaffali s
    left join public.preferenze_utente p on p.owner_id = s.owner_id
    where s.id = p_scaffale_id and s.stato_pubblicazione = 'pubblico';
$function$
;

-- I nomi mai approvati di quello che oggi è privato; le rinomine di scaffali approvate e mai applicate.
set local cardsync.admin_context = 'true';
update public.binders b set nome_da_approvare = true
 where b.stato_pubblicazione <> 'pubblico' and not public._nome_fisso(b.tipo, b.nome)
   and not exists (select 1 from public.pending_requests r
                    where r.type = 'binder_nome' and r.status = 'approved' and r.payload ->> 'binder_id' = b.id::text);
update public.scaffali s set nome_da_approvare = true
 where s.stato_pubblicazione <> 'pubblico' and not public._nome_fisso(s.tipo, s.nome);
update public.scaffali s set nome = r.nome, nome_da_approvare = false
  from (select distinct on (payload ->> 'scaffale_id') payload ->> 'scaffale_id' as scaffale, user_id, btrim(payload ->> 'nome_proposto') as nome
          from public.pending_requests where type = 'scaffale_nome' and status = 'approved' and btrim(payload ->> 'nome_proposto') <> ''
         order by payload ->> 'scaffale_id', created_at desc) r
 where s.id::text = r.scaffale and s.owner_id = r.user_id;
set local cardsync.admin_context = '';

-- ── Nome mostrato in Match e Chat ─────────────────────────────────────────────

-- Due nomi sono uguali se lo sono senza maiuscole, spazi, accenti e segni.
create function public._nickname_chiave(p_nome text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
  select coalesce(nullif(regexp_replace(normalize(lower(p_nome), NFKD), '[^[:alnum:]]', '', 'g'), ''), lower(btrim(p_nome)));
$function$;

create function public._nickname_controlla()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
    if tg_op = 'UPDATE' and new.nickname is not distinct from old.nickname then
        return new;
    end if;
    -- Via i caratteri invisibili (non quello che unisce le emoji).
    new.nickname := regexp_replace(new.nickname, '[\u0001-\u001f\u007f-\u009f\u00ad\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]', '', 'g');
    new.nickname := nullif(btrim(regexp_replace(new.nickname, '\s+', ' ', 'g')), '');
    if new.nickname is null then
        return new;
    end if;
    if char_length(new.nickname) > 30 then
        raise exception 'Nome troppo lungo (al massimo 30 caratteri)';
    end if;
    -- Uno alla volta: due persone che scelgono lo stesso nome nello stesso istante.
    perform pg_advisory_xact_lock(hashtext('bindex.nickname'));
    if exists (select 1 from public.preferenze_utente p
                where p.owner_id <> new.owner_id and p.nickname is not null
                  and public._nickname_chiave(p.nickname) = public._nickname_chiave(new.nickname)) then
        raise exception 'Questo nome è già di un''altra persona: scegline uno diverso';
    end if;
    return new;
end;
$function$;

create trigger trg_preferenze_nickname before insert or update of nickname on public.preferenze_utente
    for each row execute function public._nickname_controlla();

commit;

-- Controllo (non cambia niente). Atteso: 5 · 0 · 0; gli ultimi due numeri possono essere qualsiasi.
select (select count(*) from pg_trigger where tgname in ('trg_binders_nome', 'trg_scaffali_nome', 'trg_binders_nome_richiesta',
                                                         'trg_scaffali_nome_richiesta', 'trg_preferenze_nickname')) as controlli_attivi,
       (select count(*) from public.scaffali where nome_da_approvare and stato_pubblicazione = 'pubblico')
         + (select count(*) from public.binders where nome_da_approvare and stato_pubblicazione = 'pubblico') as pubblici_da_approvare,
       (select count(*) from (select 1 from public.preferenze_utente where nickname is not null
                               group by public._nickname_chiave(nickname) having count(*) > 1) x) as nickname_doppi,
       (select count(*) from public.binders where nome_da_approvare) + (select count(*) from public.scaffali where nome_da_approvare) as privati_mai_approvati,
       (select count(*) from public.pending_requests where type in ('binder_nome', 'scaffale_nome') and status = 'pending') as richieste_in_attesa;
