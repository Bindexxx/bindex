-- 206 (31/12/2026): il percorso di una foto reale può essere solo quello che scrive il sito.
--
-- foto_carte.storage_path finisce nelle pagine che vedono gli altri, ma si controllava solo che cominciasse con
-- l'identificativo del proprietario: il resto poteva essere un testo qualunque.
-- Ora deve essere <proprietario>/<carta>/<nome del file>, con soli lettere, numeri, punto, trattino e _ nel nome.
-- Il sito scrive già così (ui/widget-foto.ui.js, ui/photos.ui.js): per chi carica foto non cambia niente.
--
-- Cambia una riga di _foto_carte_controlla, partendo dal suo testo sul DB: se la riga non c'è una volta sola si ferma e
-- non cambia niente. Si può lanciare prima o dopo aver pubblicato il sito.
-- Ritorno indietro: 206_percorso_foto_carte_ROLLBACK.sql.

begin;

do $do$
declare
  v_def text := pg_get_functiondef('public._foto_carte_controlla()'::regprocedure);
  v_prima text := $a$if split_part(new.storage_path, '/', 1) <> new.owner_id::text then$a$;
  v_dopo text := $b$if new.storage_path !~ ('^' || new.owner_id::text || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}$') then -- sql/206$b$;
begin
  if v_def like '%sql/206%' then
    raise exception '206: è già stato lanciato: non cambia niente';
  end if;
  if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
    raise exception '206: in _foto_carte_controlla la riga da cambiare non c''è una volta sola';
  end if;
  execute replace(v_def, v_prima, v_dopo);
end
$do$;

commit;

-- Controllo (non cambia niente). Atteso: true · 0
-- La seconda colonna conta le foto già caricate con un percorso diverso: se non è 0 mandami il numero, prima di toccarle.
select pg_get_functiondef('public._foto_carte_controlla()'::regprocedure) like '%sql/206%' as controllo_attivo,
       (select count(*) from public.foto_carte
         where storage_path !~ ('^' || owner_id::text || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}$')) as percorsi_diversi;
