-- 207 (31/12/2026): sospensione e disattivazione di un account valgono anche per l'ingresso.
--
-- Ban e disattivazione stanno in profiles. Ora si copiano in auth.users.banned_until, che il server di accesso di
-- Supabase guarda da solo a ogni ingresso, a ogni rinnovo della sessione e nel passaggio sito/estensione, con ogni
-- piano (il controllo handle_password_verification_attempt lo chiama solo coi piani Team ed Enterprise).
-- Le tiene allineate un trigger su profiles: vale per ban, sban, "Elimina account (soft)" e "Ripristina" senza toccare
-- quelle funzioni, e un ban a giorni scade da solo.
--
-- In più: un admin sospeso perde subito i poteri (is_admin) e nessuno può bloccare il proprio account per sbaglio.
-- Chi è già bloccato quando lanci questo script viene allineato e le sue sessioni si chiudono.
-- Chi viene bloccato con il sito già aperto resta dentro finché non scade il suo accesso, un'ora al massimo.
-- Si può lanciare prima o dopo aver pubblicato il sito. Ritorno indietro: 207_blocco_ingresso_ROLLBACK.sql.

begin;

do $do$
begin
  if exists (select 1 from pg_trigger where tgname = 'trg_profiles_blocco_ingresso') then
    raise exception '207: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

create function public._profiles_blocco_ingresso()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  -- "infinity" il server di accesso non sa leggerlo: per sempre = 31/12/2999.
  v_per_sempre constant timestamptz := '2999-12-31 00:00:00+00';
  v_fino timestamptz := case
    when new.deleted_at is not null then v_per_sempre
    when new.banned_until > now() then least(new.banned_until, v_per_sempre)
  end;
begin
  if v_fino is not null and new.id = auth.uid() then
    raise exception 'Non puoi bloccare il tuo stesso account';
  end if;
  update auth.users set banned_until = v_fino where id = new.id and banned_until is distinct from v_fino;
  return null;
end;
$function$;

revoke execute on function public._profiles_blocco_ingresso() from public, anon, authenticated;

create trigger trg_profiles_blocco_ingresso
  after update of banned_until, deleted_at on public.profiles
  for each row execute function public._profiles_blocco_ingresso();

-- Un admin sospeso non è più admin (prima si guardava solo se era disattivato).
do $do$
declare
  v_def text := pg_get_functiondef('public.is_admin()'::regprocedure);
  v_prima text := $a$role = 'admin' and deleted_at is null$a$;
begin
  if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 or v_def like '%banned_until%' then
    raise exception '207: is_admin non è come previsto: non cambia niente';
  end if;
  execute replace(v_def, v_prima, v_prima || ' and (banned_until is null or banned_until <= now())');
end
$do$;

-- Chi è già bloccato: il trigger lo allinea, le sessioni aperte si chiudono.
update public.profiles set banned_until = banned_until, deleted_at = deleted_at
 where deleted_at is not null or banned_until > now();
delete from auth.refresh_tokens where user_id in (select id::text from public.profiles where deleted_at is not null or banned_until > now());
delete from auth.sessions where user_id in (select id from public.profiles where deleted_at is not null or banned_until > now());

commit;

-- Controllo (non cambia niente). Atteso: i primi due numeri uguali (0 e 0 se non hai bloccato nessuno), poi true · true
select count(*) as profili_bloccati,
       count(*) filter (where u.banned_until > now()) as ingressi_bloccati,
       exists (select 1 from pg_trigger where tgname = 'trg_profiles_blocco_ingresso' and tgenabled = 'O') as controllo_attivo,
       pg_get_functiondef('public.is_admin()'::regprocedure) like '%banned_until%' as admin_sospesi_esclusi
  from public.profiles p join auth.users u on u.id = p.id
 where p.deleted_at is not null or p.banned_until > now();
