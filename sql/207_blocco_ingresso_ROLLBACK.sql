-- ROLLBACK della 207: ban e disattivazione tornano a stare solo in profiles.
begin;

drop trigger if exists trg_profiles_blocco_ingresso on public.profiles;
drop function if exists public._profiles_blocco_ingresso();

do $do$
declare
  v_def text := pg_get_functiondef('public.is_admin()'::regprocedure);
  v_prima text := ' and (banned_until is null or banned_until <= now())';
begin
  if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
    raise exception 'ROLLBACK 207: is_admin non è come previsto: non cambia niente';
  end if;
  execute replace(v_def, v_prima, '');
end
$do$;

-- Toglie il blocco d'ingresso solo a chi l'aveva avuto da profiles.
update auth.users u set banned_until = null
  from public.profiles p
 where p.id = u.id and u.banned_until is not null and (p.deleted_at is not null or p.banned_until is not null);

commit;
