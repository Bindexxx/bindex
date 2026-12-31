-- Annulla sql/221: la pulizia notturna non parte più. Quello che ha già cancellato non torna.
begin;
select cron.unschedule('dati-scaduti') where exists (select 1 from cron.job where jobname = 'dati-scaduti');
commit;
select count(*) as pulizie_rimaste from cron.job where jobname = 'dati-scaduti';
