-- 212 (31/12/2026): nella coda d'inserimento si scrive solo passando da coda_carte.
--
-- La coda è la tabella coda_lavoro; sito ed estensione usano la vista coda_carte, che controlla ogni riga (proprietario,
-- link di Cardmarket, tipi dei campi). La tabella però accettava anche righe scritte senza passare dalla vista.
--
-- Cosa cambia:
--  1. sito ed estensione possono solo leggere le proprie righe di coda_lavoro. Le scritture passano da coda_carte, come già fanno.
--  2. il controllo del link, quando si aggiorna una riga, vale solo se il link cambia: una riga vecchia con un link non
--     più accettato non ferma chi la prende in carico (dopo i tentativi va fra le "Carte con problemi").
--
-- Il sito non cambia: si può lanciare in qualsiasi momento.
-- Ritorno indietro: 212_coda_solo_dalla_vista_ROLLBACK.sql

begin;

do $do$
declare
  v_def text := pg_get_functiondef('public._coda_carte_view_update()'::regprocedure);
  v_prima text := 'if not (new.url_diretto is null or new.url_diretto in';
begin
  if v_def like '%sql/212%' then
    raise exception '212: è già stato lanciato: non cambia niente';
  end if;
  if (length(v_def) - length(replace(v_def, v_prima, ''))) / length(v_prima) <> 1 then
    raise exception '212: _coda_carte_view_update sul DB non è quella che conosco: mandami il suo testo prima di continuare';
  end if;
  execute replace(v_def, v_prima, '-- sql/212: solo se cambia' || chr(10) || '  if new.url_diretto is distinct from old.url_diretto and not (new.url_diretto is null or new.url_diretto in');
end
$do$;

drop policy "crea proprie richieste" on public.coda_lavoro;
revoke insert, update, delete, truncate on public.coda_lavoro from anon, authenticated;

commit;

-- Controllo (non cambia niente). Atteso: true · false · true · 0
select pg_get_functiondef('public._coda_carte_view_update()'::regprocedure) like '%sql/212%' as funzione_aggiornata,
       has_table_privilege('authenticated', 'public.coda_lavoro', 'insert') as tabella_scrivibile,
       has_table_privilege('authenticated', 'public.coda_carte', 'insert') as vista_scrivibile,
       (select count(*) from public.coda_lavoro where stato in ('pending', 'in_corso')
           and coalesce(payload ->> 'url_diretto', '') not in ('', '#')
           and payload ->> 'url_diretto' !~ '^https://(www\.)?cardmarket\.com/') as righe_col_link_sbagliato;
