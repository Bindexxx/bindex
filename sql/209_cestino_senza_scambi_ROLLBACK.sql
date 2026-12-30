-- ROLLBACK della 209: quello che passa con uno scambio torna a finire nel Cestino di chi l'ha dato.
-- Le voci che la 209 ha tolto dal Cestino non tornano.
begin;

do $do$
declare
  v_nome text;
  v_def text;
  v_pezzo text;
  v_pezzi text[] := array[
    ' delete from cestino where owner_id = v_riga.proprietario_id and tabella = ''carte'' and oggetto_id = v_carta.id; -- sql/209',
    ' delete from cestino where owner_id = v_riga.proprietario_id and tabella = ''prodotti_sealed'' and oggetto_id = v_prodotto.id; -- sql/209'
  ];
begin
  foreach v_nome in array array['_scambio_trasferisci_riga(uuid)', 'concludi_riga_richiesta(uuid,text)'] loop
    v_def := pg_get_functiondef(('public.' || v_nome)::regprocedure);
    foreach v_pezzo in array v_pezzi loop
      if (length(v_def) - length(replace(v_def, v_pezzo, ''))) / length(v_pezzo) <> 1 then
        raise exception 'ROLLBACK 209: in % manca un pezzo della 209', v_nome;
      end if;
      v_def := replace(v_def, v_pezzo, '');
    end loop;
    execute v_def;
  end loop;
end
$do$;

commit;
