-- 225 (31/12/2026): le carte reverse e prima edizione non entrano più in collezione come normali.
--
-- Su Cardmarket reverse e prima edizione stanno nel link della carta (isReverseHolo=Y, isFirstEd=Y): da lì li leggono il sito
-- e chi controlla i prezzi. Quando l'app dell'estensione è chiusa, la carta arrivava con il link senza quei due pezzi: sembrava
-- normale, i controlli dopo leggevano il prezzo della normale e, se la normale c'era già, le copie si sommavano a quella.
--  1. completa_riga_coda_carte prende reverse e prima edizione dalla richiesta e completa il link, anche per la wishlist.
--     Somma le copie solo a una carta con la stessa versione. Se la stessa carta è su due righe, una in Scambio e una no
--     (sql/224), la copia nuova va su quella che non è in Scambio.
--  2. Completa i link delle carte che ci sono già: quelle segnate reverse o prima edizione, e quelle arrivate dalla coda
--     come normali. Queste tornano fra le carte da controllare, così il prezzo diventa quello giusto.
--     Quelle già sommate a una carta normale non si toccano: alla fine escono in un elenco, da guardare a mano.
--
-- Non serve una versione nuova dell'estensione né del sito. Si può lanciare quando si vuole.
-- Ritorno indietro: 225_reverse_e_prima_edizione_ROLLBACK.sql (i link completati restano completati).

begin;

do $do$
begin
  if to_regprocedure('public._link_con_versione(text, boolean, boolean)') is not null then
    raise exception '225: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

create function public._link_con_versione(p_url text, p_reverse boolean, p_prima boolean)
 returns text
 language plpgsql
 immutable
 set search_path to 'public'
as $function$
begin
    if p_url is null or p_url !~ '^https://(www\.)?cardmarket\.com/[a-z]{2}/Pokemon/Products/Singles/' then return p_url; end if;
    if p_reverse and p_url !~* '[?&]isReverseHolo=Y(&|$)' then
        p_url := p_url || case when strpos(p_url, '?') > 0 then '&' else '?' end || 'isReverseHolo=Y';
    end if;
    if p_prima and p_url !~* '[?&]isFirstEd=Y(&|$)' then
        p_url := p_url || case when strpos(p_url, '?') > 0 then '&' else '?' end || 'isFirstEd=Y';
    end if;
    return p_url;
end;
$function$;
revoke all on function public._link_con_versione(text, boolean, boolean) from public, anon, authenticated;

-- ── 1. Le carte che arrivano dalla coda ───────────────────────────────────────

do $do$
declare
  -- Copiato da Windows questo file ha gli a capo in due caratteri (CR LF), la funzione sul DB in uno: si confronta senza i CR.
  v_def text := replace(pg_get_functiondef('public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)'::regprocedure), chr(13), '');
  v_cambio text[];
  v_da text;
begin
  foreach v_cambio slice 1 in array array[
    [$a$    v_loc2     text;
begin
$a$, $b$    v_loc2     text;
    v_reverse  boolean := false; -- sql/225
    v_prima    boolean := false;
    v_sigle    constant text := '( \| |^)(✨ RH( · 🅰️ 1ED)?|🅰️ 1ED)$'; -- le aggiunge l'estensione in fondo alla nota
begin
$b$],
    [$a$    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then
$a$, $b$    -- sql/225: con l'app chiusa l'estensione manda il link senza reverse e prima edizione
    if p_tipo is distinct from 'sealed' then
        v_reverse := coalesce((v_riga.payload ->> 'reverse')::boolean, false);
        v_prima   := coalesce((v_riga.payload ->> 'first_ed')::boolean, false);
        p_url     := _link_con_versione(p_url, v_reverse, v_prima);
    end if;
    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then
$b$],
    [$a$           and coalesce(c.note, '') = coalesce(p_note, '')
           and c.variante is null and not c.reverse_holo and not c.first_ed
         order by c.created_at, c.id
$a$, $b$           and regexp_replace(coalesce(c.note, ''), v_sigle, '') = regexp_replace(coalesce(p_note, ''), v_sigle, '')
           and c.variante is null
           and (coalesce(c.reverse_holo, false) or coalesce(c.url, '') ~* '[?&]isReverseHolo=Y(&|$)') = v_reverse
           and (coalesce(c.first_ed, false) or coalesce(c.url, '') ~* '[?&]isFirstEd=Y(&|$)') = v_prima
         order by exists (select 1 from binder_carte bc join binders b on b.id = bc.binder_id where bc.carta_id = c.id and b.tipo = 'scambio'),
                  c.created_at, c.id
$b$]
  ] loop
    v_da := replace(v_cambio[1], chr(13), '');
    if (length(v_def) - length(replace(v_def, v_da, ''))) / length(v_da) <> 1 then
      raise exception '225: in completa_riga_coda_carte una parte da cambiare non è quella che conosco: %', left(btrim(v_da), 60);
    end if;
    v_def := replace(v_def, v_da, replace(v_cambio[2], chr(13), ''));
  end loop;
  execute v_def;
end
$do$;

-- ── 2. Le carte che ci sono già ───────────────────────────────────────────────

do $do$
declare
  v_segnate integer;
  v_coda integer;
  v_wishlist integer;
  v_dubbie text;
begin
  update public.carte
     set url = public._link_con_versione(url, reverse_holo, first_ed), ultimo_controllo = null
   where stato = 'collezione' and (reverse_holo or first_ed)
     and url is distinct from public._link_con_versione(url, reverse_holo, first_ed);
  get diagnostics v_segnate = row_count;

  -- Le carte arrivate dalla coda. Di ogni aggiunta si cercano le richieste da cui può venire: stesso proprietario, stessa
  -- carta, lingua, condizione e copie, finite in quel momento. Una carta si cambia solo se tutte le sue copie vengono da
  -- richieste della stessa versione: se nello stesso momento c'era anche la normale, non si tocca.
  create temp table richieste_225 on commit drop as
  select q.tipo, q.creato_da, q.completato_il,
         coalesce((q.payload ->> 'reverse')::boolean, false) as reverse,
         coalesce((q.payload ->> 'first_ed')::boolean, false) as prima,
         coalesce((q.payload ->> 'qty')::integer, 1) as copie,
         coalesce(q.payload ->> 'lingua', 'IT') as lingua,
         coalesce(q.payload ->> 'condizione', 'NM') as condizione,
         upper(regexp_replace(q.payload ->> 'nome', '[^[:alnum:]]', '', 'g')) as codice,
         nullif(split_part(split_part(q.payload ->> 'url_diretto', '?', 1), '/Products/', 2), '') as pagina
    from public.coda_lavoro q
   where q.tipo in ('aggiungi_carta', 'aggiungi_wishlist') and q.stato = 'completato'
     and coalesce(q.payload ->> 'tipo_prodotto', 'carta') <> 'sealed';

  create temp table carte_225 on commit drop as
  select a.carta, bool_or(a.reverse) as reverse, bool_or(a.prima) as prima,
         min(a.versioni) = 1 and max(a.versioni) = 1 and count(distinct (a.reverse, a.prima)) = 1
           and bool_or(a.nata_qui) and sum(a.quantita_delta) = max(a.qty) as tutta
    from (select c.id as carta, c.qty, m.id, m.quantita_delta, c.created_at = m.avvenuto_il as nata_qui,
                 count(distinct (r.reverse, r.prima)) as versioni, bool_or(r.reverse) as reverse, bool_or(r.prima) as prima
            from public.carte c
            join public.movimenti_collezione m on m.owner_id = c.owner_id and m.oggetto_id = c.id and m.oggetto_tipo = 'carta' and m.tipo_evento = 'aggiunta'
            left join richieste_225 r on m.fonte = 'rpc' and r.tipo = 'aggiungi_carta' and r.creato_da = c.owner_id and r.copie = m.quantita_delta
                 and r.lingua = c.lingua and r.condizione = c.condizione
                 and (r.codice = upper(regexp_replace(c.codice, '[^[:alnum:]]', '', 'g')) or r.pagina = split_part(split_part(c.url, '?', 1), '/Products/', 2))
                 and m.avvenuto_il between r.completato_il - interval '2 minutes' and r.completato_il + interval '2 minutes'
           where c.stato = 'collezione'
             and exists (select 1 from richieste_225 v where v.creato_da = c.owner_id and (v.reverse or v.prima))
           group by c.id, m.id) a
   group by a.carta
  having bool_or(a.reverse) or bool_or(a.prima);

  update public.carte c
     set url = public._link_con_versione(c.url, k.reverse, k.prima), ultimo_controllo = null
    from carte_225 k
   where k.carta = c.id and k.tutta and c.url is distinct from public._link_con_versione(c.url, k.reverse, k.prima);
  get diagnostics v_coda = row_count;

  select count(*) || coalesce(': ' || string_agg(c.codice || ' x' || c.qty, ', ' order by c.codice), '') into v_dubbie
    from carte_225 k join public.carte c on c.id = k.carta
   where not k.tutta and c.url is distinct from public._link_con_versione(c.url, k.reverse, k.prima);

  update public.wishlist w
     set url = public._link_con_versione(w.url, k.reverse, k.prima), ultimo_controllo = null
    from (select v.id, bool_or(r.reverse) as reverse, bool_or(r.prima) as prima
            from public.wishlist v
            join richieste_225 r on r.tipo = 'aggiungi_wishlist' and r.creato_da = v.owner_id and r.lingua = v.lingua and r.condizione = v.condizione
                 and (r.codice = upper(regexp_replace(v.codice, '[^[:alnum:]]', '', 'g')) or r.pagina = split_part(split_part(v.url, '?', 1), '/Products/', 2))
                 and v.created_at between r.completato_il - interval '2 minutes' and r.completato_il + interval '2 minutes'
           group by v.id
          having count(distinct (r.reverse, r.prima)) = 1 and (bool_or(r.reverse) or bool_or(r.prima))) k
   where k.id = w.id and w.url is distinct from public._link_con_versione(w.url, k.reverse, k.prima);
  get diagnostics v_wishlist = row_count;

  perform set_config('bindex.versioni_225', format('%s già segnate, %s dalla coda, %s in wishlist', v_segnate, v_coda, v_wishlist), false);
  perform set_config('bindex.dubbie_225', v_dubbie, false);
end
$do$;

commit;

-- Controllo (non cambia niente). Atteso: true · 0 · (quanti link ha completato) · (le carte da guardare a mano: una reverse si è
-- sommata a una normale, o sono arrivate nello stesso momento)
select (select prosrc like '%_link_con_versione%' from pg_proc where oid = 'public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)'::regprocedure) as funzione_aggiornata,
       (select count(*) from public.carte where stato = 'collezione' and (reverse_holo or first_ed)
           and url is distinct from public._link_con_versione(url, reverse_holo, first_ed)) as link_da_completare,
       current_setting('bindex.versioni_225', true) as link_completati,
       current_setting('bindex.dubbie_225', true) as da_guardare_a_mano;
