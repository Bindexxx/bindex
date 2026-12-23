-- 195 ROLLBACK: chiudi_ordini_abbandonati() e le 4 funzioni come prima della 195.
-- Gli ordini tornati in attesa restano in attesa: verrebbero rifatti da capo.
create or replace function public.chiudi_ordini_abbandonati()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_n integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  update ordini
     set stato = 'errore',
         errore_msg = 'Interrotto: nessun PC ci ha lavorato per più di 6 ore.',
         completato_il = now()
   where stato = 'in_corso'
     and greatest(coalesce(preso_in_carico_il, creato_il), coalesce(attivo_il, preso_in_carico_il, creato_il))
         < now() - interval '6 hours';
  get diagnostics v_n = row_count;
  return v_n;
end;
$function$;

do $$
declare
  f text;
  d text;
begin
  foreach f in array array['conta_carte_da_controllare_gruppo', 'reclama_carte_per_controllo_prezzi',
                           'conta_wishlist_da_controllare_gruppo', 'reclama_wishlist_per_controllo_prezzi']
  loop
    d := pg_get_functiondef(('public.' || f)::regproc);
    d := replace(d, 'coalesce(o.iniziato_il, o.preso_in_carico_il, o.creato_il)', 'coalesce(o.preso_in_carico_il, o.creato_il)');
    d := replace(d, ', iniziato_il = coalesce(iniziato_il, v_inizio) where', ' where');
    d := replace(d, ', iniziato_il = coalesce(ordini.iniziato_il, v_inizio) where', ' where');
    execute d;
  end loop;
end $$;

alter table public.ordini drop column if exists iniziato_il;

-- verifica: 5 true (md5 dei corpi letti dal vivo il 23/12, prima della 195)
select p.proname, md5(p.prosrc) = v.impronta as come_prima
  from (values
    ('chiudi_ordini_abbandonati', 'a1d844d8668fa8d45587664b2b9d219e'),
    ('conta_carte_da_controllare_gruppo', 'b5de2b46f70db3b71cee6570aadad94c'),
    ('conta_wishlist_da_controllare_gruppo', '49fb3fff06dfedbf84a62e80dbb99d89'),
    ('reclama_carte_per_controllo_prezzi', '8eb0475b7f41cbe2cd0bc074da5b865b'),
    ('reclama_wishlist_per_controllo_prezzi', 'ac4b3ed9cb61502e11c201c356bb9d57')
  ) as v(nome, impronta)
  join pg_proc p on p.proname = v.nome and p.pronamespace = 'public'::regnamespace;
