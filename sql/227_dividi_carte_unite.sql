-- 227 (1/1/2027): le copie di carte diverse finite sulla stessa riga tornano ognuna sulla sua.
--
-- Fino a sql/226 le copie nuove si sommavano alla carta con lo stesso codice, anche quando era un'altra carta: le My First
-- Battle hanno tutte «MFB», e le versioni V1 e V2 hanno lo stesso numero. Lo stesso aveva fatto sql/171 con le righe doppie.
--  1. Di ogni riga si ricostruisce che cosa c'è dentro, dalle aggiunte registrate (ognuna con la richiesta da cui è partita) e
--     dalla copia di sql/171.
--  2. Si divide solo quando torna tutto: ogni copia ha la sua pagina di Cardmarket (quella del catalogo o, se il catalogo non la
--     conosce, quella del link scelto), le pagine sono di carte diverse e le copie aggiunte sono quante quelle di adesso. La riga
--     di prima tiene le copie della carta che mostra; le altre vanno su una riga nuova, con nome, link, foto e prezzo giusti e
--     nello stesso posto. Se la foto non si conosce la mette il primo controllo prezzi. Chi ha già quella carta su una riga uguale
--     se le trova sommate lì. Le righe unite da sql/171 tornano con il loro id, le loro foto e il loro posto nel binder.
--  3. Una riga offerta tutta in Scambio resta offerta tutta, anche dopo divisa.
--  4. Le altre non si toccano: escono nell'elenco finale, da guardare a mano.
--
-- Il totale delle copie di ognuno non cambia. Prima di lanciarlo: 227_anteprima.sql, che fa vedere l'elenco senza cambiare niente.
-- Ritorno indietro: 227_dividi_carte_unite_ROLLBACK.sql (usa la copia in backup_227)

begin;

do $do$
begin
  if to_regclass('backup_227.nuove') is not null then
    raise exception '227: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

-- ── 1. Che cosa c'è dentro ────────────────────────────────────────────────────

-- Che cosa c'è dentro le carte che contengono copie di carte diverse: una riga per ogni carta vera (e una finale, senza carta).
-- Si ricostruisce dalle aggiunte registrate (movimenti_collezione), ognuna con la richiesta da cui è partita (coda_lavoro: lì
-- c'è il link scelto dalla persona), e per le carte unite il 5/12 dalla copia che ne aveva fatto sql/171.
create or replace function pg_temp.carte_unite()
 returns table (carta uuid, resta boolean, vecchie uuid[], pagina text, reverse boolean, prima boolean, copie integer, nome text, prezzo numeric,
                immagine text, dal timestamptz, movimenti bigint[], aggiunte integer, motivo text)
 language plpgsql
as $function$
begin
  -- le pagine del catalogo: «pagina» come la dà _pagina_carta (sql/226), «scritta» con le maiuscole di Cardmarket.
  -- Il numero della carta si legge in fondo all'indirizzo, senza la versione («Bulbasaur-V2-MFB» non ha numero).
  -- Una carta è un numero di prodotto; senza, la sua pagina
  create temp table pagine_227 on commit drop as
  select p.*, lower(regexp_replace(p.nome, '[^[:alnum:]]', '', 'g')) as lettere
    from (select _pagina_carta(s.cardmarket_url) as pagina, min(s.cardmarket_id) as prodotto, min(s.nome) as nome, min(s.immagine) as immagine,
                 min(split_part(split_part(s.cardmarket_url, '?', 1), '/Products/Singles/', 2)) as scritta
            from public.set_carte s where s.cardmarket_url is not null group by 1) p
   where p.pagina is not null;
  -- di Heatran Master Ball il catalogo ha il prodotto ma non la pagina: in quell'espansione la V2 (Master Ball) è sempre il numero
  -- dopo la V1 (Poké Ball), e la V1 è il prodotto 806504
  insert into pagine_227
  select 'prismatic-evolutions-additionals/heatran-v2-xpre068', 806505, 'Heatran', (select min(s.immagine) from public.set_carte s where s.cardmarket_id = 806505),
         'Prismatic-Evolutions-Additionals/Heatran-V2-xPRE068', 'heatran'
   where not exists (select 1 from pagine_227 g where g.prodotto = 806505 or g.pagina = 'prismatic-evolutions-additionals/heatran-v2-xpre068');
  create index on pagine_227 (pagina);
  create index on pagine_227 (prodotto);

  create temp table mie_227 on commit drop as
  select c.id, c.qty, c.nome, c.codice, c.lingua, c.variante, k.pagina, k.prodotto, substring(c.url from '/Products/Singles/([^/?#]+/[^/?#]+)') as scritta,
         coalesce(c.reverse_holo, false) or coalesce(c.url, '') ~* '[?&]isReverseHolo=Y(&|$)' as reverse,
         coalesce(c.first_ed, false) or coalesce(c.url, '') ~* '[?&]isFirstEd=Y(&|$)' as prima
    from public.carte c
    left join lateral (select x.pagina, (select g.prodotto from pagine_227 g where g.pagina = x.pagina) as prodotto from (select _pagina_carta(c.url) as pagina) x) k on true
   where c.stato = 'collezione' and coalesce(c.tipo, 'carta') = 'carta';
  create index on mie_227 (id);

  create temp table aggiunte_227 on commit drop as
  select m.id, m.owner_id, m.oggetto_id as carta, m.avvenuto_il, m.fonte, m.nome_snapshot as nome, m.quantita_delta as copie, m.prezzo_unitario as prezzo,
         lower(regexp_replace(m.nome_snapshot, '[^[:alnum:]]', '', 'g')) as lettere
    from public.movimenti_collezione m
   where m.oggetto_tipo = 'carta' and m.tipo_evento = 'aggiunta' and m.quantita_delta > 0;
  create index on aggiunte_227 (owner_id, avvenuto_il);
  create index on aggiunte_227 (carta);

  create temp table pezzi_227 (carta uuid, vecchia uuid, pagina text, scritta text, prodotto bigint, reverse boolean, prima boolean, copie integer, nome text, prezzo numeric,
                               immagine text, dal timestamptz, fino_a timestamptz, movimenti bigint[]) on commit drop;
  if to_regclass('backup_171.gruppi') is not null then
    -- fino_a: le aggiunte registrate fino a lì sono già dentro queste righe
    execute $q$
      insert into pg_temp.pezzi_227
      select g.tiene, b.id, public._pagina_carta(b.url), substring(b.url from '/Products/Singles/([^/?#]+/[^/?#]+)'), (select k.prodotto from pg_temp.pagine_227 k where k.pagina = public._pagina_carta(b.url)), coalesce(b.reverse_holo, false) or coalesce(b.url, '') ~* '[?&]isReverseHolo=Y(&|$)',
             coalesce(b.first_ed, false) or coalesce(b.url, '') ~* '[?&]isFirstEd=Y(&|$)', coalesce(b.qty, 1), b.nome, b.prezzo, b.immagine, b.created_at,
             max(greatest(b.created_at, b.updated_at)) over (partition by g.tiene), (select array_agg(v.id) from backup_171.movimenti v where v.oggetto_id = b.id)
        from (select tiene, id from backup_171.gruppi union select tiene, tiene from backup_171.gruppi) g
        join backup_171.carte b on b.id = g.id
    $q$;
  end if;

  -- la carta chiesta: dalla pagina del link (anche se il catalogo non la conosce), o dal numero di prodotto
  create temp table richieste_227 on commit drop as
  select q.richiesta, q.creato_da, q.completato_il, q.pc, q.lingua, q.copie, q.reverse, q.prima, coalesce(q.pagina, k.pagina) as pagina, q.scritta,
         coalesce((select g.prodotto from pagine_227 g where g.pagina = q.pagina), q.prodotto) as prodotto
    from (select l.id as richiesta, l.creato_da, l.completato_il, coalesce(l.dispositivo, '') as pc, coalesce(l.payload ->> 'lingua', 'IT') as lingua,
                 coalesce((l.payload ->> 'qty')::integer, 1) as copie, coalesce((l.payload ->> 'reverse')::boolean, false) or coalesce(l.payload ->> 'url_diretto', '') ~* '[?&]isReverseHolo=Y(&|$)' as reverse,
                 coalesce((l.payload ->> 'first_ed')::boolean, false) or coalesce(l.payload ->> 'url_diretto', '') ~* '[?&]isFirstEd=Y(&|$)' as prima,
                 _pagina_carta(l.payload ->> 'url_diretto') as pagina, substring(l.payload ->> 'url_diretto' from '/Products/Singles/([^/?#]+/[^/?#]+)') as scritta,
                 substring(l.payload ->> 'url_diretto' from '[?&]idProduct=([0-9]{1,12})')::bigint as prodotto
            from public.coda_lavoro l
           where l.tipo = 'aggiungi_carta' and l.stato = 'completato' and l.completato_il is not null
             and coalesce(l.payload ->> 'tipo_prodotto', 'carta') <> 'sealed') q
    left join (select g.prodotto, min(g.pagina) as pagina from pagine_227 g group by 1) k on k.prodotto = q.prodotto;

  analyze pagine_227; analyze mie_227; analyze aggiunte_227; analyze richieste_227;

  -- L'ora in cui una richiesta è finita la scrive il PC, quella dell'aggiunta il database. Di quanto è avanti l'orologio di ogni PC
  -- si vede dalle carte finite sulla pagina chiesta, giorno per giorno (se quel giorno sono poche, da tutte).
  create temp table orologi_227 on commit drop as
  select x.pc, x.giorno, percentile_cont(0.5) within group (order by x.scarto) as scarto, count(*) as carte
    from (select distinct on (r.richiesta) r.pc, r.completato_il::date as giorno, extract(epoch from r.completato_il - a.avvenuto_il) as scarto
            from richieste_227 r
            join pagine_227 k on k.pagina = r.pagina
            join aggiunte_227 a on a.owner_id = r.creato_da and a.copie = r.copie and a.fonte = 'rpc' and a.lettere = k.lettere
            join mie_227 c on c.id = a.carta and c.pagina = r.pagina and c.lingua = r.lingua
           where a.avvenuto_il between r.completato_il - interval '15 minutes' and r.completato_il + interval '15 minutes'
           order by r.richiesta, abs(extract(epoch from r.completato_il - a.avvenuto_il))) x
   group by grouping sets ((x.pc, x.giorno), (x.pc));

  -- Ogni aggiunta con la sua richiesta: la più vicina nel tempo. Un nome, un numero o una lingua diversi da quelli salvati valgono
  -- come qualche secondo di distanza in più.
  create temp table coppie_227 on commit drop as
  select r.richiesta, a.id as movimento, abs(extract(epoch from r.ora - a.avvenuto_il))
           + case when k.lettere = a.lettere or regexp_replace(split_part(r.pagina, '/', 2), '[^a-z0-9]', '', 'g') like a.lettere || '%' then 0 else 20 end
           + case when c.lingua = r.lingua then 0 else 20 end
           + case when substring(regexp_replace(r.pagina, '-v[0-9]+(-|$)', '\1') from '([0-9]+)[^0-9/]*$')::numeric
                       is not distinct from substring(c.codice from '([0-9]+)[^0-9]*$')::numeric then 0 else 5 end as distanza
    from (select q.*, q.completato_il - make_interval(secs => coalesce(
                   (select o.scarto from orologi_227 o where o.pc = q.pc and o.giorno = q.completato_il::date and o.carte >= 5),
                   (select o.scarto from orologi_227 o where o.pc = q.pc and o.giorno is null), 1)) as ora
            from richieste_227 q) r
    join aggiunte_227 a on a.owner_id = r.creato_da and a.copie = r.copie and a.fonte = 'rpc'
         and a.avvenuto_il between r.ora - interval '2 minutes' and r.ora + interval '2 minutes'
    left join mie_227 c on c.id = a.carta
    left join pagine_227 k on k.pagina = r.pagina;
  create temp table scelte_227 (richiesta bigint primary key, movimento bigint unique) on commit drop;
  loop -- prima le coppie in cui ognuno è il più vicino dell'altro, poi quelle che restano
    insert into scelte_227
    select x.richiesta, x.movimento
      from (select p.*, row_number() over (partition by p.richiesta order by p.distanza, p.movimento) as a,
                        row_number() over (partition by p.movimento order by p.distanza, p.richiesta) as b
              from coppie_227 p
             where not exists (select 1 from scelte_227 s where s.richiesta = p.richiesta)
               and not exists (select 1 from scelte_227 s where s.movimento = p.movimento)) x
     where x.a = 1 and x.b = 1;
    exit when not found;
  end loop;

  insert into pezzi_227
  select a.carta, null, r.pagina, r.scritta, r.prodotto, coalesce(r.reverse, false), coalesce(r.prima, false), a.copie, a.nome, a.prezzo, null, a.avvenuto_il, null, array[a.id]
    from aggiunte_227 a
    left join scelte_227 s on s.movimento = a.id
    left join richieste_227 r on r.richiesta = s.richiesta
   where not exists (select 1 from pezzi_227 v where v.carta = a.carta and v.fino_a >= a.avvenuto_il);

  -- Senza link: con lo stesso nome è la carta mostrata, con un altro nome si cerca l'unica con quel nome nella stessa espansione.
  -- Col solo numero di prodotto: è la carta mostrata se il catalogo non conosce nemmeno la sua pagina e nessun'altra copia è di un
  -- prodotto diverso.
  update pezzi_227 p
     set pagina = c.pagina, scritta = c.scritta, prodotto = c.prodotto
    from mie_227 c
   where c.id = p.carta and p.pagina is null and lower(btrim(p.nome)) = lower(btrim(c.nome))
     and (p.prodotto is null or (c.prodotto is null and not exists (select 1 from pezzi_227 q where q.carta = p.carta and q.prodotto <> p.prodotto)));
  update pezzi_227 p
     set pagina = k.pagina, scritta = k.scritta, prodotto = k.prodotto
    from mie_227 c, pagine_227 k
   where c.id = p.carta and p.pagina is null and p.prodotto is null
     and split_part(k.pagina, '/', 1) = split_part(c.pagina, '/', 1) and k.lettere = lower(regexp_replace(p.nome, '[^[:alnum:]]', '', 'g'))
     and not exists (select 1 from pagine_227 z where z.pagina <> k.pagina and z.lettere = k.lettere and split_part(z.pagina, '/', 1) = split_part(k.pagina, '/', 1));

  return query
  with viste as (
    select p.carta, p.vecchia, p.pagina, coalesce(k.scritta, p.scritta) as scritta, p.prodotto, p.reverse, p.prima, p.copie, p.nome, p.prezzo, p.immagine, p.dal,
           coalesce(p.prodotto::text, p.pagina) as chiave, c.qty, c.variante, c.nome as nome_mio, c.prodotto as prodotto_mio, k.immagine as foto,
           p.reverse = c.reverse and p.prima = c.prima as stessa_versione,
           coalesce(p.prodotto = c.prodotto, p.pagina = c.pagina, false) as stessa_carta,
           coalesce(p.prodotto = c.prodotto, p.pagina = c.pagina, false) and p.reverse = c.reverse and p.prima = c.prima as e_la_mia,
           substring(regexp_replace(p.pagina, '-v[0-9]+(-|$)', '\1') from '([0-9]+)[^0-9/]*$')::numeric
             is not distinct from substring(regexp_replace(c.pagina, '-v[0-9]+(-|$)', '\1') from '([0-9]+)[^0-9/]*$')::numeric as stesso_numero
      from pezzi_227 p
      join mie_227 c on c.id = p.carta
      left join pagine_227 k on k.pagina = p.pagina
  ), diverse as ( -- le carte con dentro almeno una carta diversa da quella mostrata
    select v.carta, sum(v.copie)::integer as aggiunte,
           case when bool_or(v.chiave is null) then 'di una copia non si sa che carta era'
                when bool_or(v.scritta is null) then 'di una copia si sa solo il numero di prodotto'
                when not bool_or(v.e_la_mia) then 'la carta mostrata non è tra quelle chieste'
                -- «Snom-CBB4C26» e «Snom-V1-CBB4C26»: senza i numeri di prodotto può essere la stessa carta, col link di prima e quello di adesso
                when exists (select 1 from viste a join viste b on b.carta = a.carta and b.chiave <> a.chiave
                              where a.carta = v.carta and a.prodotto is null and b.pagina !~ '-v[0-9]+(-|$)' is distinct from (a.pagina !~ '-v[0-9]+(-|$)')
                                and regexp_replace(a.pagina, '-v[0-9]+(-|$)', '\1') = regexp_replace(b.pagina, '-v[0-9]+(-|$)', '\1')) then 'due link che potrebbero essere della stessa carta'
                when not bool_and(v.stessa_versione) then 'una copia è reverse o prima edizione e le altre no'
                when not bool_and(v.stesso_numero) then 'chiesta una carta con un altro numero'
                when sum(v.copie) <> max(v.qty) then 'le copie sono cambiate dopo: aggiunte ' || sum(v.copie) || ', ora ' || max(v.qty)
                when max(v.variante) is not null then 'ha una variante scelta a mano'
                when exists (select 1 from public.richieste_scambio_righe r where r.carta_id = v.carta and r.stato_riga in ('in_attesa', 'accettata')) then 'ha uno scambio in corso'
           end as motivo
      from viste v
     group by v.carta
    having not bool_and(v.e_la_mia)
       -- chiesta sempre col solo numero di un prodotto che il catalogo non conosce, come la carta mostrata: non c'è niente da dividere
       and not (max(v.prodotto_mio) is null and bool_and(v.pagina is null and v.prodotto is not null) and count(distinct v.prodotto) = 1)
       -- una carta sola, che dopo è stata segnata reverse o prima edizione (o il contrario): nemmeno qui
       and not (bool_and(v.stessa_carta) and count(distinct (v.reverse, v.prima)) = 1 and sum(v.copie) >= max(v.qty))
       -- una carta sola, che dopo è stata corretta a mano in un'altra (il nome lo cambiano solo le persone): idem
       and not (bool_and(not v.stessa_carta) and count(distinct coalesce(v.chiave, lower(btrim(v.nome)))) = 1 and bool_and(lower(btrim(v.nome)) <> lower(btrim(v.nome_mio))))
  )
  select v.carta, v.e_la_mia, array_agg(v.vecchia order by v.dal) filter (where v.vecchia is not null), coalesce(min(v.scritta), min(v.pagina), 'prodotto ' || v.chiave), v.reverse, v.prima,
         sum(v.copie)::integer, (array_agg(v.nome order by v.dal desc))[1], (array_agg(v.prezzo order by v.dal desc) filter (where v.prezzo is not null))[1],
         coalesce((array_agg(v.immagine order by v.dal) filter (where v.immagine is not null))[1], min(v.foto)), min(v.dal),
         (select array_agg(x.id order by x.id) from pezzi_227 q cross join unnest(q.movimenti) as x(id)
           where q.carta = v.carta and coalesce(q.prodotto::text, q.pagina) is not distinct from v.chiave and q.reverse = v.reverse and q.prima = v.prima),
         count(*)::integer, min(d.motivo)
    from viste v
    join diverse d on d.carta = v.carta
   group by v.carta, v.chiave, v.reverse, v.prima, v.e_la_mia;

  -- un'ultima riga senza carta: con che cosa è stata fatta la ricostruzione
  return query select null::uuid, null::boolean, null::uuid[], null::text, null::boolean, null::boolean, null::integer, null::text, null::numeric, null::text, null::timestamptz, null::bigint[], null::integer,
    'richieste ' || (select count(*) from richieste_227) || ', aggiunte ' || (select count(*) from aggiunte_227 a where a.fonte = 'rpc') || ' di cui senza richiesta '
      || (select count(*) from aggiunte_227 a where a.fonte = 'rpc' and not exists (select 1 from scelte_227 s where s.movimento = a.id))
      || ', copia del 5/12 ' || case when to_regclass('backup_171.gruppi') is null then 'non trovata' else 'trovata' end
      || ', orologi: ' || coalesce((select string_agg(o.pc || ' ' || round(o.scarto::numeric, 1) || ' s', ', ' order by o.carte desc) from orologi_227 o where o.giorno is null), 'nessuno');
end;
$function$;

create schema backup_227;
revoke all on schema backup_227 from public, anon, authenticated;

create table backup_227.unite as select * from pg_temp.carte_unite() where carta is not null;

do $do$
begin
  perform 1 from public.carte where id in (select u.carta from backup_227.unite u where u.motivo is null) order by id for update;
  if exists (select 1 from (select u.carta, sum(u.copie) as copie from backup_227.unite u where u.motivo is null group by 1) x
               left join public.carte c on c.id = x.carta where c.qty is distinct from x.copie) then
    raise exception '227: una carta è cambiata mentre lo script lavorava. Non è cambiato niente: rilancialo';
  end if;
end
$do$;

-- Dove vanno le copie delle altre carte: su una riga uguale che c'è già (sommata_a), che può essere una di quelle che si dividono,
-- o su una nuova. Le righe da guardare a mano non ricevono niente
create table backup_227.nuove as
select u.carta, u.pagina, u.copie, u.nome, u.prezzo, u.immagine, u.dal, u.movimenti, a.id as sommata_a,
       coalesce(a.id, (select v.id from unnest(u.vecchie) with ordinality as v(id, n) where not exists (select 1 from public.carte x where x.id = v.id) order by v.n limit 1),
                gen_random_uuid()) as id
  from backup_227.unite u
  join public.carte c on c.id = u.carta
  left join lateral (
       select x.id
         from public.carte x
        where x.owner_id = c.owner_id and x.stato = 'collezione' and x.codice is not distinct from c.codice and public._pagina_carta(x.url) = lower(u.pagina)
          and x.location is not distinct from c.location and lower(coalesce(x.location_secondaria, '')) = lower(coalesce(c.location_secondaria, ''))
          and x.lingua is not distinct from c.lingua and x.condizione is not distinct from c.condizione and coalesce(x.tipo, 'carta') = coalesce(c.tipo, 'carta')
          and x.sigillata_originale = c.sigillata_originale and coalesce(x.note, '') = coalesce(c.note, '') and x.variante is null
          and (coalesce(x.reverse_holo, false) or coalesce(x.url, '') ~* '[?&]isReverseHolo=Y(&|$)') = u.reverse
          and (coalesce(x.first_ed, false) or coalesce(x.url, '') ~* '[?&]isFirstEd=Y(&|$)') = u.prima
          and exists (select 1 from public.binder_carte k join public.binders b on b.id = k.binder_id where k.carta_id = x.id and b.tipo = 'scambio')
            = exists (select 1 from public.binder_carte k join public.binders b on b.id = k.binder_id where k.carta_id = c.id and b.tipo = 'scambio')
          and not exists (select 1 from backup_227.unite h where h.carta = x.id and h.motivo is not null)
        order by x.created_at, x.id
        limit 1) a on true
 where u.motivo is null and not u.resta;

do $do$
begin
  perform 1 from public.carte where id in (select n.sommata_a from backup_227.nuove n) order by id for update;
end
$do$;

-- ── 2. Copia di sicurezza ─────────────────────────────────────────────────────

create table backup_227.carte as
  select * from public.carte where id in (select n.carta from backup_227.nuove n union select n.sommata_a from backup_227.nuove n);
create table backup_227.binder_carte as
  select * from public.binder_carte where carta_id in (select c.id from backup_227.carte c);
create table backup_227.movimenti as
  select m.id, m.oggetto_id from public.movimenti_collezione m where m.id in (select unnest(n.movimenti) from backup_227.nuove n);
create table backup_227.foto_carte as
  select f.id, f.carta_id from public.foto_carte f where f.tabella = 'carte' and f.carta_id in (select n.carta from backup_227.nuove n);

-- ── 3. La divisione ───────────────────────────────────────────────────────────

insert into public.carte (id, owner_id, tipo, nome, codice, location, location_secondaria, qty, lingua, condizione, reverse_holo, first_ed,
                          url, prezzo, note, stato, immagine, sigillata_originale, created_at)
select n.id, c.owner_id, c.tipo, n.nome, c.codice, c.location, c.location_secondaria, n.copie, c.lingua, c.condizione, c.reverse_holo, c.first_ed,
       regexp_replace(c.url, '/Products/Singles/[^/?#]+/[^/?#]+', '/Products/Singles/' || n.pagina), n.prezzo, c.note, c.stato, n.immagine, c.sigillata_originale, n.dal
  from backup_227.nuove n
  join public.carte c on c.id = n.carta
 where n.sommata_a is null;

-- Le righe unite da sql/171 riprendono il posto nel binder e le foto che erano loro
do $do$
begin
  if to_regclass('backup_171.gruppi') is not null then
    update public.binder_carte k
       set carta_id = n.id, quantita_offerta = least(k.quantita_offerta, n.copie)
      from backup_171.binder_carte b
      join backup_227.nuove n on n.id = b.carta_id and n.sommata_a is null
      join backup_227.carte c on c.id = n.carta
     where k.id = b.id and k.carta_id = n.carta and k.quantita_offerta < coalesce(c.qty, 1)
       and not exists (select 1 from public.binder_carte z where z.binder_id = k.binder_id and z.carta_id = n.id);
    update public.foto_carte f
       set carta_id = n.id
      from backup_171.foto_carte b
      join backup_227.nuove n on n.id = b.carta_id and n.sommata_a is null
     where f.id = b.id and f.tabella = 'carte' and f.carta_id = n.carta;
  end if;
end
$do$;

-- Prima le copie delle altre carte escono da ogni riga (e le offerte che le superano si abbassano da sole), poi arrivano dove
-- quella carta c'era già: può essere una riga che si è appena divisa anche lei
update public.carte c
   set qty = coalesce(c.qty, 1) - x.copie
  from (select n.carta, sum(n.copie) as copie from backup_227.nuove n group by 1) x
 where c.id = x.carta;

update public.carte c
   set qty = coalesce(c.qty, 1) + x.copie
  from (select n.sommata_a, sum(n.copie) as copie from backup_227.nuove n where n.sommata_a is not null group by 1) x
 where c.id = x.sommata_a;

-- Offerta tutta in Scambio prima, offerta tutta anche adesso (le location con lo scambio automatico lo hanno già fatto da sole)
create temp table offerte_227 on commit drop as
select k.owner_id, k.binder_id, n.id, n.sommata_a, sum(n.copie)::integer as copie
  from backup_227.nuove n
  join backup_227.carte c on c.id = n.carta
  join backup_227.binder_carte k on k.carta_id = n.carta and k.quantita_offerta >= coalesce(c.qty, 1)
  join public.binders b on b.id = k.binder_id and b.tipo = 'scambio'
 group by k.owner_id, k.binder_id, n.id, n.sommata_a;
insert into public.binder_carte (owner_id, binder_id, carta_id, quantita_offerta)
select o.owner_id, o.binder_id, o.id, o.copie from offerte_227 o where o.sommata_a is null
on conflict (owner_id, binder_id, carta_id) do nothing;
update public.binder_carte k
   set quantita_offerta = k.quantita_offerta + o.copie -- mai più delle copie: ci pensa il trigger della tabella
  from offerte_227 o
 where k.carta_id = o.sommata_a and k.binder_id = o.binder_id;

update public.movimenti_collezione m
   set oggetto_id = n.id
  from backup_227.nuove n
 where m.id = any (n.movimenti);

-- Per ogni persona, codice e pagina di Cardmarket: le copie che ci devono essere e quelle che ci sono
do $do$
declare
  v_diverse text;
begin
  with attese as (
    select x.owner_id, x.codice, x.pagina, sum(x.copie) as copie
      from (select c.owner_id, coalesce(c.codice, '') as codice, coalesce(case when u.resta then public._pagina_carta(c.url) else lower(u.pagina) end, '') as pagina, u.copie
              from backup_227.unite u join backup_227.carte c on c.id = u.carta
             where u.motivo is null
            union all
            select c.owner_id, coalesce(c.codice, ''), coalesce(public._pagina_carta(c.url), ''), coalesce(c.qty, 1)
              from backup_227.carte c
             where not exists (select 1 from backup_227.unite u where u.carta = c.id and u.motivo is null)) x
     group by 1, 2, 3
  ), trovate as (
    select c.owner_id, coalesce(c.codice, '') as codice, coalesce(public._pagina_carta(c.url), '') as pagina, sum(coalesce(c.qty, 1)) as copie
      from public.carte c
     where c.id in (select k.id from backup_227.carte k union select n.id from backup_227.nuove n)
     group by 1, 2, 3
  )
  select string_agg(codice || ' ' || split_part(pagina, '/', 2) || ' attese ' || coalesce(a.copie, 0) || ' e trovate ' || coalesce(t.copie, 0), ', ')
    into v_diverse
    from attese a full join trovate t using (owner_id, codice, pagina)
   where a.copie is distinct from t.copie;
  if v_diverse is not null then
    raise exception '227: le copie non tornano (%). Non è cambiato niente', left(v_diverse, 900);
  end if;
end
$do$;

commit;

-- Controllo (non cambia niente). Nella prima riga quante carte sono state divise; poi una riga per ognuna, e alla fine quelle da
-- guardare a mano. «aggiunta 2 volte»: forse la seconda volta era perché non si vedeva, conviene contare le copie vere.
select 'TOTALE' as esito, null as chi, (select count(distinct n.carta) from backup_227.nuove n) || ' carte divise, ' || (select count(distinct u.carta) from backup_227.unite u where u.motivo is not null) || ' da guardare a mano' as carta,
       null as location, null as dentro_c_erano, 'righe nuove ' || (select count(*) from backup_227.nuove n where n.sommata_a is null) || ', sommate a una riga che c''era già ' || (select count(*) from backup_227.nuove n where n.sommata_a is not null) as nota
union all
(select case when u.motivo is null then 'divisa' else 'a mano' end as esito, coalesce(nullif(btrim(p.nickname), ''), left(a.email, 3) || '…') as chi,
       concat_ws(' ', c.codice, c.lingua) as carta, c.location,
       string_agg(u.nome || coalesce(' V' || substring(u.pagina from '-[Vv]([0-9]+)(?:-|$)'), '')
                  || case when u.motivo like 'chiesta%' or u.motivo like 'la carta mostrata%' or u.pagina like 'prodotto %' then ' (' || substring(u.pagina from '[^-/]*$') || ')' else '' end
                  || ' x' || u.copie || case when u.aggiunte > 1 then ' (aggiunta ' || u.aggiunte || ' volte)' else '' end, ' + ' order by u.resta desc, u.dal) as dentro_c_erano,
       coalesce(min(u.motivo) || case when min(u.motivo) like 'la carta mostrata%' then ' (mostra ' || coalesce(substring(c.url from '/Products/Singles/[^/?#]+/([^/?#]+)'), 'una pagina senza carta') || ')' else '' end,
                case count(*) when 2 then 'divisa in due' else 'divisa in ' || count(*) end) as nota
  from backup_227.unite u
  join public.carte c on c.id = u.carta
  join auth.users a on a.id = c.owner_id
  left join public.preferenze_utente p on p.owner_id = c.owner_id
 group by u.motivo is null, 2, c.id
 order by 1 desc, 2, 3 limit 400);
