-- 208 (31/12/2026): una richiesta di scambio si gestisce una volta sola, anche se due clic arrivano insieme.
--
-- accetta, rifiuta, annulla, sblocca e concludi_riga_richiesta leggevano lo stato della riga senza bloccarla. Con due
-- clic quasi insieme (doppio tocco, due schede aperte, le due persone nello stesso momento) passavano tutti e due il
-- controllo: "Concludi" poteva trasferire due volte la stessa richiesta, se di quella carta c'erano più copie, e una
-- richiesta annullata poteva tornare riservata.
-- Ora la riga si blocca mentre la si legge: il secondo aspetta il primo e poi trova la riga già chiusa. Le proposte a
-- due vie (sql/154) lo facevano già.
--
-- Cambia una riga in ognuna delle cinque funzioni, partendo dal loro testo sul DB: se in una non c'è una volta sola si
-- ferma e non cambia niente. Si può lanciare prima o dopo aver pubblicato il sito.
-- Ritorno indietro: 208_scambio_una_volta_ROLLBACK.sql.

begin;

do $do$
declare
  v_nome text;
  v_def text;
  v_prima text := 'select * into v_riga from richieste_scambio_righe where id = p_riga_id;';
  v_dopo text := 'select * into v_riga from richieste_scambio_righe where id = p_riga_id for update; -- sql/208';
begin
  foreach v_nome in array array['accetta_riga_richiesta(uuid)', 'rifiuta_riga_richiesta(uuid)', 'annulla_riga_richiesta(uuid,text)',
                                'sblocca_riga_richiesta(uuid,text)', 'concludi_riga_richiesta(uuid,text)'] loop
    v_def := pg_get_functiondef(('public.' || v_nome)::regprocedure);
    if v_def like '%sql/208%' then
      raise exception '208: è già stato lanciato: non cambia niente';
    end if;
    if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
      raise exception '208: in % la riga da cambiare non c''è una volta sola', v_nome;
    end if;
    execute replace(v_def, v_prima, v_dopo);
  end loop;
end
$do$;

commit;

-- Controllo (non cambia niente). Atteso: 5
select count(*) as funzioni_aggiornate
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('accetta_riga_richiesta', 'rifiuta_riga_richiesta', 'annulla_riga_richiesta', 'sblocca_riga_richiesta', 'concludi_riga_richiesta')
   and prosrc like '%for update; -- sql/208%';
