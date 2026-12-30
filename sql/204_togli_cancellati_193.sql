-- 204 (30/12/2026): toglie per sempre public.cancellati_193, la copia dei tre account cancellati con la 193
-- (dati personali, email e dati di accesso compresi). Scelta da Claudio il 30/12/2026.
--
-- NON SI TORNA INDIETRO e non ha un file ROLLBACK: dopo, 193_cancella_tre_profili_ROLLBACK.sql non può più
-- rimettere i tre account. Non tocca nessun'altra tabella e nessun file salvato.
-- Si lancia dall'SQL Editor. Alla fine deve comparire: tolta = true.

begin;
drop table if exists public.cancellati_193; -- senza cascade: se qualcosa la usa si ferma e non cambia niente
commit;

select to_regclass('public.cancellati_193') is null as tolta;
