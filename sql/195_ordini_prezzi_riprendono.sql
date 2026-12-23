-- ============================================================================
-- 195 (23/12/2026) — GLI ORDINI DI CONTROLLO PREZZI INTERROTTI RIPRENDONO (già lanciata)
--
-- Letto sul DB LIVE il 23/12: 6 ordini su 7 in errore dicono "Interrotto: nessun PC
-- ci ha lavorato per più di 6 ore". Gli ultimi due erano davvero a metà (54 carte su
-- 390, 580 su 899): app chiusa durante il giro, alla riapertura l'ordine riprendeva
-- solo con "aiuta il gruppo" acceso ed entro 6 ore, poi si chiudeva come errore.
--
-- COSA FA (solo DB, l'estensione 5.86 resta com'è: chiama già
-- chiudi_ordini_abbandonati() ogni 10 minuti e prende già gli ordini in attesa)
-- 1. ordini.iniziato_il = inizio vero del giro, scritto al primo lotto. Prima si usava
--    preso_in_carico_il, che si azzera quando l'ordine torna in attesa: chi lo
--    riprendeva rifaceva tutto. Vale anche per gli ordini rimessi in attesa
--    dall'estensione quando si esce da Cardmarket.
-- 2. chiudi_ordini_abbandonati():
--    - carte e wishlist, "in corso" senza attività da più di 2 ore → tornano in attesa
--      (2 ore e non meno: le pause per troppe richieste a Cardmarket arrivano a 90
--      minuti senza lotti nuovi);
--    - dopo 3 giorni dalla creazione, se fermi → errore, anche se erano tornati in
--      attesa e nessuno li ha ripresi. Un ordine nuovo mai iniziato resta in attesa
--      come oggi;
--    - sealed e altri tipi: come prima, errore dopo 6 ore (non segnano attivo_il).
-- 3. conta_/reclama_ di carte e wishlist: "già controllata in questo ordine" si misura
--    da iniziato_il. Il resto delle funzioni è identico alla versione live.
--
-- Nessun permesso cambia: iniziato_il non è scrivibile dai client (su ordini
-- authenticated ha UPDATE solo su colonne scelte).
-- Ritorno indietro: 195_ordini_prezzi_riprendono_ROLLBACK.sql.
-- ============================================================================

alter table public.ordini add column if not exists iniziato_il timestamptz;
comment on column public.ordini.iniziato_il is
  'sql/195: inizio vero del controllo (primo lotto). Resta quando l''ordine torna in attesa, così chi lo riprende fa solo le carte mancanti.';

create or replace function public.chiudi_ordini_abbandonati()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_chiusi integer;
  v_scaduti integer;
  v_ripresi integer;
begin
  if auth.uid() is null then
    return 0;
  end if;

  -- sealed e altri tipi: come prima (sql/120)
  update ordini
     set stato = 'errore',
         errore_msg = 'Interrotto: nessun PC ci ha lavorato per più di 6 ore.',
         completato_il = now()
   where stato = 'in_corso'
     and tipo not in ('controlla_prezzi', 'controlla_prezzi_wishlist')
     and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
         < now() - interval '6 hours';
  get diagnostics v_chiusi = row_count;

  -- sql/195: carte e wishlist fermi, creati da più di 3 giorni → errore
  update ordini
     set stato = 'errore',
         errore_msg = 'Interrotto: non finito in 3 giorni. Premi Riprova per rifarlo.',
         completato_il = now()
   where tipo in ('controlla_prezzi', 'controlla_prezzi_wishlist')
     and creato_il < now() - interval '3 days'
     and ((stato = 'in_corso'
           and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
               < now() - interval '2 hours')
          or (stato = 'pending' and iniziato_il is not null));
  get diagnostics v_scaduti = row_count;

  -- sql/195: carte e wishlist fermi da più di 2 ore → di nuovo in attesa, l'inizio resta
  update ordini
     set stato = 'pending',
         iniziato_il = coalesce(iniziato_il, preso_in_carico_il),
         preso_in_carico_da = null,
         preso_in_carico_il = null
   where stato = 'in_corso'
     and tipo in ('controlla_prezzi', 'controlla_prezzi_wishlist')
     and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
         < now() - interval '2 hours';
  get diagnostics v_ripresi = row_count;

  return v_chiusi + v_scaduti + v_ripresi;
end;
$function$;

-- Le altre 4: si cambia solo la riga dell'inizio (e quella dell'attività) sul corpo live.
do $$
declare
  r record;
  d text;
begin
  for r in
    select * from (values
      ('conta_carte_da_controllare_gruppo',
       'coalesce(o.preso_in_carico_il, o.creato_il) as inizio',
       'coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) as inizio'),
      ('reclama_carte_per_controllo_prezzi',
       'coalesce(o.preso_in_carico_il, o.creato_il) as inizio',
       'coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) as inizio'),
      ('reclama_carte_per_controllo_prezzi',
       'update ordini set attivo_il = now() where id = p_ordine_id;',
       'update ordini set attivo_il = now(), iniziato_il = coalesce(iniziato_il, v_inizio) where id = p_ordine_id;'),
      ('conta_wishlist_da_controllare_gruppo',
       'coalesce(o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio',
       'coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio'),
      ('reclama_wishlist_per_controllo_prezzi',
       'coalesce(o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio',
       'coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il) into v_owner, v_inizio'),
      ('reclama_wishlist_per_controllo_prezzi',
       'update ordini set attivo_il = now() where ordini.id = p_ordine_id;',
       'update ordini set attivo_il = now(), iniziato_il = coalesce(ordini.iniziato_il, v_inizio) where ordini.id = p_ordine_id;')
    ) as t(funzione, prima, dopo)
  loop
    d := pg_get_functiondef(('public.' || r.funzione)::regproc);
    if (length(d) - length(replace(d, r.prima, ''))) / length(r.prima) <> 1 then
      raise exception '195: riga non trovata una volta sola in %', r.funzione;
    end if;
    execute replace(d, r.prima, r.dopo);
  end loop;
end $$;

-- verifica: 4 funzioni con l'inizio nuovo, 2 che lo scrivono, colonna presente
select
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.prosrc like '%coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il)%') = 4 as inizio_ok,
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.prosrc like '%set attivo_il = now(), iniziato_il = coalesce(%') = 2 as attivita_ok,
  exists (select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'ordini' and column_name = 'iniziato_il') as colonna_ok;
