-- Rollback di sql/171: rimette le carte doppie com'erano prima dell'unione, dalla copia in backup_171.
-- Da lanciare nell'SQL Editor (contiene DELETE). Solo se serve davvero: le carte aggiunte DOPO sql/171
-- non si toccano, ma le modifiche fatte dopo alle carte unite (copie, prezzo, location…) si perdono.

begin;

-- 1. le righe cancellate tornano (stessi id)
insert into public.carte
select b.* from backup_171.carte b
 where b.id in (select id from backup_171.gruppi)
   and not exists (select 1 from public.carte c where c.id = b.id);

-- 2. la riga che è rimasta torna com'era (copie, prezzi, controllo, link, foto)
update public.carte c
   set qty = b.qty, prezzo = b.prezzo, prezzo_precedente = b.prezzo_precedente,
       ultimo_controllo = b.ultimo_controllo, esito_controllo = b.esito_controllo,
       esito_controllo_il = b.esito_controllo_il, prezzo_minimo_cm = b.prezzo_minimo_cm,
       url = b.url, immagine = b.immagine
  from backup_171.carte b
 where c.id = b.id and b.id in (select tiene from backup_171.gruppi);

-- 3. binder come prima, per tutte le carte del gruppo
delete from public.binder_carte
 where carta_id in (select id from backup_171.gruppi) or carta_id in (select tiene from backup_171.gruppi);
insert into public.binder_carte select * from backup_171.binder_carte;

-- 4. richieste di scambio, foto, movimenti tornano alle loro righe
update public.richieste_scambio_righe r set carta_id = b.carta_id from backup_171.richieste_scambio_righe b where r.id = b.id;
update public.foto_carte f set carta_id = b.carta_id from backup_171.foto_carte b where f.id = b.id;
update public.movimenti_collezione v set oggetto_id = b.oggetto_id from backup_171.movimenti b where v.id = b.id;

commit;

-- Quando non serve più la copia:  drop schema backup_171 cascade;
