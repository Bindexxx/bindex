-- ROLLBACK della 226: la coda torna a dare le carte a tutti i PC e le copie si sommano di nuovo guardando solo il codice.
-- Le carte salvate nel frattempo restano come sono. Va lanciato prima dell'eventuale ROLLBACK della 225.
begin;

do $do$
declare
  v_def text;
  v_cambio text[];
  v_da text;
begin
  foreach v_cambio slice 1 in array array[
    ['public._coda_carte_view_update()',
$b$  -- sql/226: un PC con l'estensione vecchia legge la carta ma non la può salvare: resta in coda per un PC aggiornato
  if new.stato = 'in_corso' and new.claimed_at is distinct from old.claimed_at and _pc_da_aggiornare(new.dispositivo) then
    perform _versione_pubblicata_chiedi('30 minutes');
    return null;
  end if;
  -- una carta torna indietro senza essere salvata: forse è appena uscita una versione nuova dell'estensione
  if new.tentativi_falliti > old.tentativi_falliti then
    perform _versione_pubblicata_chiedi();
  end if;

$b$, ''],
    ['public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)',
$b$           -- sql/226: il codice può essere lo stesso per carte diverse («MFB», V1 e V2): conta la pagina di Cardmarket
           and case when _pagina_carta(c.url) is not null and _pagina_carta(p_url) is not null then _pagina_carta(c.url) = _pagina_carta(p_url)
                    else p_codice ~ ' \S*[0-9]\S*$' or lower(btrim(coalesce(c.nome, ''))) = lower(btrim(coalesce(p_nome, ''))) end
$b$, ''],
    ['public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)',
     'order by _pagina_carta(c.url) is null, exists (', 'order by exists (']
  ] loop
    v_def := replace(pg_get_functiondef(v_cambio[1]::regprocedure), chr(13), '');
    v_da := replace(v_cambio[2], chr(13), '');
    if (length(v_def) - length(replace(v_def, v_da, ''))) / length(v_da) <> 1 then
      raise exception 'ROLLBACK 226: % non è quella della 226', split_part(v_cambio[1], '(', 1);
    end if;
    execute replace(v_def, v_da, v_cambio[3]);
  end loop;
end
$do$;

-- com'era con la 223
create or replace function public.pc_bill_acceso()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    select exists (select 1 from dispositivi_estensione d
                    where d.owner_id::text = c.valore
                      and d.visto_il > now() - case when string_to_array(d.versione, '.')::int[] >= array[5, 87] then interval '15 minutes' else interval '75 minutes' end)
      from configurazione_app c
     where c.chiave = 'catalogo_sealed_utente' and auth.uid() is not null;
$function$;
revoke all on function public.pc_bill_acceso() from public, anon;
grant execute on function public.pc_bill_acceso() to authenticated;

drop function public._pc_da_aggiornare(text);
drop function public._versione_pubblicata();
drop function public._versione_pubblicata_chiedi(interval);
drop function public._versione_numeri(text);
drop function public._pagina_carta(text);
drop table public.versione_estensione;

commit;

-- Controllo (non cambia niente). Atteso: true
select to_regclass('public.versione_estensione') is null
   and not (select prosrc like '%sql/226%' from pg_proc where oid = 'public._coda_carte_view_update()'::regprocedure)
   and not (select prosrc like '%_pagina_carta%' from pg_proc
             where oid = 'public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)'::regprocedure) as tornato_come_prima;
