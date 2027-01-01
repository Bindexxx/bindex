-- ROLLBACK della 227: le carte divise tornano su una riga sola, com'erano, con la copia in backup_227.
-- Le copie cambiate dopo restano contate: la riga unita prende quelle che ci sono adesso sulle righe divise. Le altre modifiche
-- fatte alle righe nuove (posto, prezzo, note) si perdono.
begin;

do $do$
begin
  if to_regclass('backup_227.nuove') is null then
    raise exception 'ROLLBACK 227: la 227 non è stata lanciata, o è già stata annullata';
  end if;
end
$do$;

-- foto, posti nei binder e movimenti tornano alla riga di prima
update public.foto_carte f set carta_id = b.carta_id from backup_227.foto_carte b where f.id = b.id and f.carta_id <> b.carta_id;
update public.binder_carte k set carta_id = b.carta_id from backup_227.binder_carte b where k.id = b.id and k.carta_id <> b.carta_id;
update public.movimenti_collezione m set oggetto_id = b.oggetto_id from backup_227.movimenti b where m.id = b.id;

-- le copie: quelle delle righe nuove, e quelle sommate a una riga che c'era già (lì ne resta almeno una)
create temp table copie_227 on commit drop as
select n.carta, n.sommata_a, sum(case when n.sommata_a is null then coalesce(c.qty, 1) else least(n.copie, greatest(coalesce(c.qty, 1) - 1, 0)) end)::integer as copie
  from backup_227.nuove n
  join public.carte c on c.id = n.id and c.stato = 'collezione'
 group by 1, 2;
create temp table nuove_227 on commit drop as
select c.id from backup_227.nuove n join public.carte c on c.id = n.id and c.stato = 'collezione' where n.sommata_a is null;
delete from public.carte where id in (select id from nuove_227);
delete from public.cestino where tabella = 'carte' and oggetto_id in (select id from nuove_227);
update public.carte c set qty = coalesce(c.qty, 1) - x.copie from (select sommata_a, sum(copie) as copie from copie_227 where sommata_a is not null group by 1) x where c.id = x.sommata_a;
update public.carte c set qty = coalesce(c.qty, 1) + x.copie from (select carta, sum(copie) as copie from copie_227 group by 1) x where c.id = x.carta;
update public.binder_carte k set quantita_offerta = b.quantita_offerta from backup_227.binder_carte b where k.id = b.id and k.quantita_offerta <> b.quantita_offerta;

drop schema backup_227 cascade;

commit;
