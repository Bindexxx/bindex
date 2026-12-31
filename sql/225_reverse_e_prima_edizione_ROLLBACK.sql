-- ROLLBACK della 225: completa_riga_coda_carte torna come prima. I link già completati restano completati: sono giusti.
begin;

do $do$
declare
  -- senza i CR degli a capo di Windows, come nella 225
  v_def text := replace(pg_get_functiondef('public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)'::regprocedure), chr(13), '');
  v_cambio text[];
  v_da text;
begin
  foreach v_cambio slice 1 in array array[
    [$b$    v_loc2     text;
    v_reverse  boolean := false; -- sql/225
    v_prima    boolean := false;
    v_sigle    constant text := '( \| |^)(✨ RH( · 🅰️ 1ED)?|🅰️ 1ED)$'; -- le aggiunge l'estensione in fondo alla nota
begin
$b$, $a$    v_loc2     text;
begin
$a$],
    [$b$    -- sql/225: con l'app chiusa l'estensione manda il link senza reverse e prima edizione
    if p_tipo is distinct from 'sealed' then
        v_reverse := coalesce((v_riga.payload ->> 'reverse')::boolean, false);
        v_prima   := coalesce((v_riga.payload ->> 'first_ed')::boolean, false);
        p_url     := _link_con_versione(p_url, v_reverse, v_prima);
    end if;
    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then
$b$, $a$    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then
$a$],
    [$b$           and regexp_replace(coalesce(c.note, ''), v_sigle, '') = regexp_replace(coalesce(p_note, ''), v_sigle, '')
           and c.variante is null
           and (coalesce(c.reverse_holo, false) or coalesce(c.url, '') ~* '[?&]isReverseHolo=Y(&|$)') = v_reverse
           and (coalesce(c.first_ed, false) or coalesce(c.url, '') ~* '[?&]isFirstEd=Y(&|$)') = v_prima
         order by exists (select 1 from binder_carte bc join binders b on b.id = bc.binder_id where bc.carta_id = c.id and b.tipo = 'scambio'),
                  c.created_at, c.id
$b$, $a$           and coalesce(c.note, '') = coalesce(p_note, '')
           and c.variante is null and not c.reverse_holo and not c.first_ed
         order by c.created_at, c.id
$a$]
  ] loop
    v_da := replace(v_cambio[1], chr(13), '');
    if (length(v_def) - length(replace(v_def, v_da, ''))) / length(v_da) <> 1 then
      raise exception 'ROLLBACK 225: completa_riga_coda_carte non è quella della 225';
    end if;
    v_def := replace(v_def, v_da, replace(v_cambio[2], chr(13), ''));
  end loop;
  execute v_def;
end
$do$;

drop function public._link_con_versione(text, boolean, boolean);

commit;

-- Controllo (non cambia niente). Atteso: false
select prosrc like '%_link_con_versione%' as funzione_aggiornata
  from pg_proc where oid = 'public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)'::regprocedure;
