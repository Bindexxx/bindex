-- Rollback di 173_copia_catalogo.sql: ferma la copia notturna e annulla TUTTE le modifiche registrate
-- (carte nuove tolte, campi riempiti rimessi vuoti). Le tabelle di 172 restano.
-- Nessuna tabella ha chiavi esterne verso set_carte (verificato il 17/12); masterset e carte ignorate
-- puntano alla terna per valore: una carta nuova già segnata da qualcuno perderebbe quel segno.
select cron.unschedule('catalogo-copia-applica');
select cron.unschedule('catalogo-copia-scarica');

-- campi riempiti dalla copia: di nuovo vuoti
update public.set_carte b
   set cardmarket_id = case when r.prima ? 'cardmarket_id' then null else b.cardmarket_id end,
       cardmarket_url = case when r.prima ? 'cardmarket_url' then null else b.cardmarket_url end,
       rarita = case when r.prima ? 'rarita' then null else b.rarita end
  from public.catalogo_copia_registro r
 where r.azione = 'riempie' and (b.sigla, b.numero, b.variante) = (r.sigla, r.numero, r.variante);

-- carte nuove: tolte
delete from public.set_carte b
 using public.catalogo_copia_registro r
 where r.azione = 'nuova' and (b.sigla, b.numero, b.variante) = (r.sigla, r.numero, r.variante);

drop function if exists public.catalogo_copia_applica(bigint);
drop table if exists public.catalogo_copia_registro;
alter table public.catalogo_copia_giri drop column if exists esito_copia;
alter table public.catalogo_copia_giri drop column if exists applicato_il;
