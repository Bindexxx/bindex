-- ROLLBACK della 206: del percorso di una foto si torna a controllare solo il proprietario.
begin;

do $do$
declare
  v_def text := pg_get_functiondef('public._foto_carte_controlla()'::regprocedure);
  v_prima text := $a$if new.storage_path !~ ('^' || new.owner_id::text || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}$') then -- sql/206$a$;
  v_dopo text := $b$if split_part(new.storage_path, '/', 1) <> new.owner_id::text then$b$;
begin
  if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
    raise exception 'ROLLBACK 206: in _foto_carte_controlla la riga da cambiare non c''è una volta sola';
  end if;
  execute replace(v_def, v_prima, v_dopo);
end
$do$;

commit;
