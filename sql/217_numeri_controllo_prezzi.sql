-- 217 (31/12/2026): nell'esito di un controllo prezzi salite, scese e invariate sono sempre numeri.
--
-- Quando un controllo finisce, il PC che l'ha fatto scrive in ordini.risultato quanti prezzi sono saliti, scesi e rimasti
-- uguali, e il sito li mostra. Da ora il DB salva l'esito solo se quei tre valori sono numeri (o mancano). Tutte le
-- versioni dell'estensione scrivono già così: nell'uso normale non cambia niente.
--
-- Se oggi c'è già un esito con qualcosa di diverso, quel valore si toglie (il sito al suo posto scrive 0) e il risultato
-- finale dice quanti erano e quali.
--
-- Il sito funziona sia prima sia dopo, e questo script si può lanciare prima o dopo quelli dal 211 al 216.
-- Ritorno indietro: 217_numeri_controllo_prezzi_ROLLBACK.sql (i valori tolti non tornano).

begin;

do $do$
declare
  v_quanti int;
  v_quali text;
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.ordini'::regclass and conname = 'ordini_risultato_numeri') then
    raise exception '217: è già stato lanciato: non cambia niente';
  end if;

  -- L'esito di un ordine annullato di solito resta com'è (trigger di sql/115): si ferma il trigger solo per questa correzione.
  alter table public.ordini disable trigger ordini_annullato_resta_annullato;

  with da_correggere as (
    select o.id, o.risultato as com_era,
           array(select c from unnest(array['salite', 'scese', 'invariate']) c
                  where jsonb_typeof(o.risultato -> c) not in ('number', 'null')) as campi
      from public.ordini o
  ), corretti as (
    update public.ordini o set risultato = o.risultato - d.campi
      from da_correggere d
     where d.id = o.id and d.campi <> '{}'
    returning o.id, o.tipo, o.stato, o.preso_in_carico_da, o.completato_il, d.com_era
  )
  select count(*),
         string_agg(format('ordine %s (%s, %s), scritto da %s il %s: %s', id, tipo, stato, preso_in_carico_da, completato_il, left(com_era::text, 300)), ' | ')
    into v_quanti, v_quali
    from corretti;

  alter table public.ordini enable trigger ordini_annullato_resta_annullato;

  perform set_config('bindex.esiti_corretti', v_quanti::text, false), set_config('bindex.esiti_quali', coalesce(v_quali, ''), false);
end
$do$;

alter table public.ordini add constraint ordini_risultato_numeri check (
      jsonb_typeof(risultato -> 'salite') in ('number', 'null')
  and jsonb_typeof(risultato -> 'scese') in ('number', 'null')
  and jsonb_typeof(risultato -> 'invariate') in ('number', 'null'));

commit;

-- Controllo (non cambia niente). Atteso: 2 · 0 · (vuoto) · false
select (select count(*) from pg_constraint where conrelid = 'public.ordini'::regclass and conname = 'ordini_risultato_numeri' and convalidated)
     + (select count(*) from pg_trigger where tgrelid = 'public.ordini'::regclass and tgname = 'ordini_annullato_resta_annullato' and tgenabled = 'O') as regole_attive,
       current_setting('bindex.esiti_corretti', true) as esiti_corretti,
       current_setting('bindex.esiti_quali', true) as quali,
       has_column_privilege('authenticated', 'public.ordini', 'creato_da', 'update') as richiedente_modificabile;
