-- 221 (31/12/2026): ogni notte si cancellano da soli i dati che il sito promette di cancellare.
--
--  · Nome, contatto e messaggio di chi manda una richiesta senza profilo: quando la richiesta si chiude, o dopo 7 giorni se
--    nessuno risponde. Finora il controllo dei 7 giorni partiva solo quando qualcuno apriva la pagina Scambi.
--  · Quello che si elimina resta nel cestino 30 giorni. Finora i vecchi sparivano solo eliminando qualcos'altro: il sito non
--    li mostrava più, ma nel database restavano.
--
-- Ora lo fa il database, alle 3:10 di notte (ora di Greenwich). Usa _scadi_richieste_ospite, la stessa funzione del sito, e
-- non cambia nessuna funzione. Si può lanciare quando si vuole.
-- Ritorno indietro: 221_pulizia_notturna_ROLLBACK.sql (quello che è già stato cancellato non torna).

begin;

do $do$
begin
  if exists (select 1 from cron.job where jobname = 'dati-scaduti') then
    raise exception '221: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

do $do$
begin
  perform cron.schedule('dati-scaduti', '10 3 * * *', $c$
    select public._scadi_richieste_ospite();
    delete from public.cestino where eliminato_il < now() - interval '30 days';
  $c$);
end
$do$;

commit;

-- Atteso: 10 3 * * * · true. Il terzo e il quarto numero dicono quanto c'è da togliere la prima notte.
select j.schedule as orario, j.active as attivo,
       (select count(*) from public.richieste_scambio rs
         where rs.codice_rq is not null and rs.ospite_nome is not null and rs.creato_il < now() - interval '7 days'
           and not exists (select 1 from public.richieste_scambio_righe r where r.richiesta_id = rs.id and r.stato_riga = 'accettata')) as richieste_da_pulire,
       (select count(*) from public.cestino where eliminato_il < now() - interval '30 days') as cestino_da_svuotare
  from cron.job j where j.jobname = 'dati-scaduti';
