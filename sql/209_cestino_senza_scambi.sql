-- 209 (31/12/2026): quello che passa a un altro con uno scambio non resta nel Cestino di chi l'ha dato.
--
-- Quando lo scambio porta via tutte le copie, la carta (o il prodotto sealed) si elimina dalla collezione di chi la dà,
-- e il trigger del Cestino (sql/98) la metteva da parte come una qualsiasi eliminazione: con "Ripristina" tornava, e la
-- stessa carta risultava in due collezioni.
-- Ora le due funzioni che trasferiscono (_scambio_trasferisci_riga per le proposte, concludi_riga_richiesta per le
-- richieste di prima) la tolgono subito anche dal Cestino. Le eliminazioni normali continuano a finirci.
--
-- Toglie anche dal Cestino quello che c'è già arrivato da uno scambio concluso (stesso proprietario e stesso istante):
-- sono carte già consegnate, e non si possono più ripristinare. Non tocca le collezioni.
--
-- Cambia le due funzioni partendo dal loro testo sul DB: se un pezzo non c'è una volta sola si ferma e non cambia
-- niente. Va bene prima o dopo la 208, e il sito non cambia.
-- Ritorno indietro: 209_cestino_senza_scambi_ROLLBACK.sql (le voci tolte dal Cestino non tornano).

begin;

do $do$
declare
  v_nome text;
  v_def text;
  v_coppia text[];
  v_coppie text[] := array[
    ['delete from carte where id = v_carta.id;',
     'delete from carte where id = v_carta.id; delete from cestino where owner_id = v_riga.proprietario_id and tabella = ''carte'' and oggetto_id = v_carta.id; -- sql/209'],
    ['delete from prodotti_sealed where id = v_prodotto.id;',
     'delete from prodotti_sealed where id = v_prodotto.id; delete from cestino where owner_id = v_riga.proprietario_id and tabella = ''prodotti_sealed'' and oggetto_id = v_prodotto.id; -- sql/209']
  ];
begin
  foreach v_nome in array array['_scambio_trasferisci_riga(uuid)', 'concludi_riga_richiesta(uuid,text)'] loop
    v_def := pg_get_functiondef(('public.' || v_nome)::regprocedure);
    if v_def like '%sql/209%' then
      raise exception '209: è già stato lanciato: non cambia niente';
    end if;
    foreach v_coppia slice 1 in array v_coppie loop
      if (length(v_def) - length(replace(v_def, v_coppia[1], ''))) / length(v_coppia[1]) <> 1 then
        raise exception '209: in % "%" non c''è una volta sola', v_nome, v_coppia[1];
      end if;
      v_def := replace(v_def, v_coppia[1], v_coppia[2]);
    end loop;
    execute v_def;
  end loop;
end
$do$;

delete from public.cestino c
 where exists (select 1 from public.richieste_scambio_righe r
                where r.proprietario_id = c.owner_id and r.stato_riga = 'conclusa' and r.aggiornato_il = c.eliminato_il)
    or exists (select 1 from public.movimenti_collezione m
                where m.owner_id = c.owner_id and m.oggetto_id = c.oggetto_id
                  and m.tipo_evento = 'vendita_scambio' and m.avvenuto_il = c.eliminato_il);

commit;

-- Controllo (non cambia niente). Atteso: 2 e 0
select (select count(*) from pg_proc
         where pronamespace = 'public'::regnamespace
           and proname in ('_scambio_trasferisci_riga', 'concludi_riga_richiesta')
           and (length(prosrc) - length(replace(prosrc, '-- sql/209', ''))) / length('-- sql/209') = 2) as funzioni_aggiornate,
       (select count(*) from public.cestino c
         where exists (select 1 from public.richieste_scambio_righe r
                        where r.proprietario_id = c.owner_id and r.stato_riga = 'conclusa' and r.aggiornato_il = c.eliminato_il)) as scambiate_nel_cestino;
