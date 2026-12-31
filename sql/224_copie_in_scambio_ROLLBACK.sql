-- ROLLBACK della 224: tornano come prima le tre funzioni cambiate e spariscono funzioni e controlli nuovi.
-- Prima va rimesso online il sito di prima: quello nuovo usa dividi_copie e scambio_offri_carta.
-- Le offerte che la 224 ha abbassato restano abbassate.
begin;

drop trigger trg_binder_carte_offerta_entro_copie on public.binder_carte;
drop trigger trg_scaffale_prodotti_offerta_entro_copie on public.scaffale_prodotti;
drop trigger trg_carte_abbassano_offerta on public.carte;
drop trigger trg_sealed_abbassano_offerta on public.prodotti_sealed;
drop function public._offerta_entro_copie();
drop function public._copie_abbassano_offerta();
drop function public.scambio_offri_carta(uuid, integer, integer);
drop function public.dividi_copie(text, uuid, integer, integer);

do $do$
declare
  v_nome text;
  v_def text;
  v_coppia text := '(update (?:binder_carte|scaffale_prodotti) set quantita_offerta = greatest\(0, quantita_offerta - v_riga\.quantita_richiesta\)[^;]*;)(\s*)'
                || '(update (?:carte|prodotti_sealed) set qty = qty - v_riga\.quantita_richiesta[^;]*;) -- sql/224';
begin
  foreach v_nome in array array['concludi_riga_richiesta(uuid,text)', '_scambio_trasferisci_riga(uuid)'] loop
    v_def := pg_get_functiondef(('public.' || v_nome)::regprocedure);
    if (select count(*) from regexp_matches(v_def, v_coppia, 'g')) <> 2 then
      raise exception 'ROLLBACK 224: in % le righe da scambiare non sono quelle che conosco', v_nome;
    end if;
    execute regexp_replace(v_def, v_coppia, '\3\2\1', 'g');
  end loop;

  v_def := pg_get_functiondef('public._limite_richieste()'::regprocedure);
  if v_def not like '%-- sql/224%' then raise exception 'ROLLBACK 224: _limite_richieste non è quella della 224'; end if;
  execute replace(v_def,
    $b$if v_n >= (case when pg_trigger_depth() > 1 then 200 else 50 end) then raise exception 'Hai già % richieste in attesa di un admin: aspetta la risposta prima di mandarne altre', v_n; end if; -- sql/224$b$,
    $a$if v_n >= 50 then raise exception 'Hai già 50 richieste in attesa di un admin: aspetta la risposta prima di mandarne altre'; end if;$a$);
end
$do$;

commit;

-- Controllo (non cambia niente). Atteso: 0 · 0
select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
           and proname in ('dividi_copie', 'scambio_offri_carta', '_offerta_entro_copie', '_copie_abbassano_offerta')) as funzioni_nuove,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%-- sql/224%') as funzioni_aggiornate;
