-- ROLLBACK della 208: le cinque funzioni tornano a leggere la riga senza bloccarla.
begin;

do $do$
declare
  v_nome text;
  v_def text;
  v_prima text := 'select * into v_riga from richieste_scambio_righe where id = p_riga_id for update; -- sql/208';
  v_dopo text := 'select * into v_riga from richieste_scambio_righe where id = p_riga_id;';
begin
  foreach v_nome in array array['accetta_riga_richiesta(uuid)', 'rifiuta_riga_richiesta(uuid)', 'annulla_riga_richiesta(uuid,text)',
                                'sblocca_riga_richiesta(uuid,text)', 'concludi_riga_richiesta(uuid,text)'] loop
    v_def := pg_get_functiondef(('public.' || v_nome)::regprocedure);
    if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
      raise exception 'ROLLBACK 208: in % la riga da cambiare non c''è una volta sola', v_nome;
    end if;
    execute replace(v_def, v_prima, v_dopo);
  end loop;
end
$do$;

commit;
