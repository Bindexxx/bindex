-- sql/171 — Unisce le carte già doppie (05/12/2026, dopo sql/170). DA LANCIARE NELL'SQL EDITOR
-- (contiene DELETE). Tutto in una transazione: se qualcosa va storto non cambia niente.
--
-- Doppie = righe in collezione dello stesso proprietario con stesso codice (o nome se il codice
-- manca), location, location 2 (maiuscole ignorate), lingua, condizione, variante, reverse,
-- 1ª edizione, sigillata, tipo e NOTA (la stessa regola di sql/170). Al 05/12: 157 gruppi, 248 righe
-- in più, 4 utenti.
-- Per ogni gruppo:
--   - resta la riga più vecchia, con la somma delle quantità;
--   - prezzo, prezzo precedente, ultimo controllo ed esito vengono dalla riga del gruppo controllata
--     più di recente (se più recente di quella che resta); link e foto riempiti se mancano;
--   - posti nei binder: se la riga che resta è già nello stesso binder si sommano le copie offerte,
--     se no il posto passa a lei; richieste di scambio, foto (se non ne ha già una di quel tipo) e
--     movimenti di "Variazione valore" passano a lei;
--   - le altre righe si cancellano e NON finiscono nel cestino (non sono carte buttate via).
-- Copia di sicurezza in backup_171.* (schema non esposto all'API): la usa il ROLLBACK.
-- Lo storico prezzi delle righe cancellate resta com'è (righe senza carta, non mostrate).

begin;

create schema if not exists backup_171;
revoke all on schema backup_171 from public, anon, authenticated;

-- 1. gruppi
create temp table m171 on commit drop as
with c as (
  select id, owner_id,
         first_value(id) over w as tiene,
         row_number() over w as n
    from public.carte
   where stato = 'collezione'
  window w as (partition by owner_id, coalesce(codice, '§' || coalesce(nome, '')), coalesce(location, ''),
               lower(coalesce(location_secondaria, '')), lingua, condizione, coalesce(variante, ''),
               reverse_holo, first_ed, sigillata_originale, coalesce(tipo, 'carta'), coalesce(note, '')
               order by created_at, id)
)
select id, tiene, owner_id from c where n > 1;

-- 2. copia di sicurezza
create table backup_171.carte as
  select * from public.carte where id in (select id from m171) or id in (select tiene from m171);
create table backup_171.binder_carte as
  select * from public.binder_carte where carta_id in (select id from m171) or carta_id in (select tiene from m171);
create table backup_171.richieste_scambio_righe as
  select id, carta_id from public.richieste_scambio_righe where carta_id in (select id from m171);
create table backup_171.foto_carte as
  select id, carta_id from public.foto_carte where tabella = 'carte' and carta_id in (select id from m171);
create table backup_171.movimenti as
  select id, oggetto_id from public.movimenti_collezione where oggetto_tipo = 'carta' and oggetto_id in (select id from m171);
create table backup_171.gruppi as select * from m171;

-- 3. la riga che resta: somma delle copie e prezzo più recente
with tot as (
  select tiene, sum(coalesce(c.qty, 1)) as altre
    from m171 join public.carte c on c.id = m171.id group by tiene
), recente as (
  select distinct on (g.tiene) g.tiene, c.prezzo, c.prezzo_precedente, c.ultimo_controllo, c.esito_controllo,
         c.esito_controllo_il, c.prezzo_minimo_cm, c.url, c.immagine
    from (select tiene, id from m171 union select distinct tiene, tiene from m171) g
    join public.carte c on c.id = g.id
   order by g.tiene, c.ultimo_controllo desc nulls last, c.created_at desc
)
update public.carte k
   set qty = coalesce(k.qty, 1) + tot.altre,
       prezzo            = case when r.ultimo_controllo > coalesce(k.ultimo_controllo, '-infinity') then r.prezzo else k.prezzo end,
       prezzo_precedente = case when r.ultimo_controllo > coalesce(k.ultimo_controllo, '-infinity') then r.prezzo_precedente else k.prezzo_precedente end,
       esito_controllo   = case when r.ultimo_controllo > coalesce(k.ultimo_controllo, '-infinity') then r.esito_controllo else k.esito_controllo end,
       esito_controllo_il= case when r.ultimo_controllo > coalesce(k.ultimo_controllo, '-infinity') then r.esito_controllo_il else k.esito_controllo_il end,
       prezzo_minimo_cm  = case when r.ultimo_controllo > coalesce(k.ultimo_controllo, '-infinity') then r.prezzo_minimo_cm else k.prezzo_minimo_cm end,
       ultimo_controllo  = greatest(k.ultimo_controllo, r.ultimo_controllo),
       url      = coalesce(k.url, r.url),
       immagine = coalesce(k.immagine, r.immagine)
  from tot join recente r on r.tiene = tot.tiene
 where k.id = tot.tiene;

-- 4. binder: stesso binder → si sommano le copie offerte (al massimo le copie della carta);
--    binder dove la riga che resta non c'è → il posto passa a lei (uno per binder)
update public.binder_carte k
   set quantita_offerta = case when k.quantita_offerta is null or s.offerte is null then k.quantita_offerta
                               else least(k.quantita_offerta + s.offerte, (select qty from public.carte where id = k.carta_id)) end
  from (select m.tiene, b.binder_id, sum(b.quantita_offerta) as offerte
          from public.binder_carte b join m171 m on m.id = b.carta_id
         group by 1, 2) s
 where k.carta_id = s.tiene and k.binder_id = s.binder_id;

update public.binder_carte b
   set carta_id = m.tiene
  from m171 m
 where b.carta_id = m.id
   and not exists (select 1 from public.binder_carte k where k.carta_id = m.tiene and k.binder_id = b.binder_id)
   and b.id = (select b2.id from public.binder_carte b2 join m171 m2 on m2.id = b2.carta_id
                where m2.tiene = m.tiene and b2.binder_id = b.binder_id
                order by b2.aggiunta_il, b2.id limit 1);

-- 5. richieste di scambio, foto, movimenti
update public.richieste_scambio_righe r set carta_id = m.tiene from m171 m where r.carta_id = m.id;

update public.foto_carte f set carta_id = m.tiene
  from m171 m
 where f.tabella = 'carte' and f.carta_id = m.id
   and not (f.tipo in ('fronte', 'retro') and exists (
         select 1 from public.foto_carte k where k.tabella = 'carte' and k.carta_id = m.tiene and k.tipo = f.tipo));

update public.movimenti_collezione v set oggetto_id = m.tiene
  from m171 m
 where v.oggetto_tipo = 'carta' and v.oggetto_id = m.id;

-- 6. via le righe doppie, e dal cestino (le mette il trigger trg_carte_cestino)
delete from public.carte where id in (select id from m171);
delete from public.cestino where tabella = 'carte' and oggetto_id in (select id from m171);

-- 7. controllo: nessun gruppo doppio rimasto, copie totali uguali a prima
do $c$
declare v_doppie int; v_prima bigint; v_dopo bigint;
begin
  select count(*) into v_doppie from (
    select 1 from public.carte where stato = 'collezione'
     group by owner_id, coalesce(codice, '§' || coalesce(nome, '')), coalesce(location, ''),
              lower(coalesce(location_secondaria, '')), lingua, condizione, coalesce(variante, ''),
              reverse_holo, first_ed, sigillata_originale, coalesce(tipo, 'carta'), coalesce(note, '')
    having count(*) > 1) x;
  select sum(coalesce(qty, 1)) into v_prima from backup_171.carte;
  select sum(coalesce(qty, 1)) into v_dopo from public.carte where id in (select distinct tiene from backup_171.gruppi);
  if v_doppie <> 0 or v_prima is distinct from v_dopo then
    raise exception 'sql/171: qualcosa non torna (gruppi doppi rimasti %, copie prima % dopo %): niente cambiato', v_doppie, v_prima, v_dopo;
  end if;
  raise notice 'sql/171: unite % righe in % carte, copie totali % uguali a prima',
    (select count(*) from backup_171.gruppi), (select count(distinct tiene) from backup_171.gruppi), v_dopo;
end $c$;

commit;
