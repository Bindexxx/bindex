-- ROLLBACK della 205 — ATTENZIONE: le note tornano visibili nelle pagine pubbliche, negli scambi nuovi e nella coda del gruppo.
-- Le note tolte dalle richieste già fatte non tornano: restano solo sulle carte di chi le ha scritte.

begin;

do $do$
declare
  r record;
  v_def text;
  v_n int;
begin
  if pg_get_functiondef('public.leggi_binder_pubblico(uuid)'::regprocedure) not like '%null::text as note%' then
    raise exception 'ROLLBACK 205: la 205 non è stata lanciata: non cambia niente';
  end if;

  for r in
    select * from (values
      ('public.leggi_binder_pubblico(uuid)', 3, 'c.note, c.url', 'null::text as note, c.url'),
      ('public.leggi_binder_pubblico(uuid)', 1, 'w.note, w.url', 'null::text as note, w.url'),
      ('public.leggi_scaffale_pubblico(uuid)', 2, 'p.note, p.immagine', 'null::text as note, p.immagine'),
      ('public.leggi_wishlist_condivisa(uuid)', 1, 'w.note, w.url', 'null::text as note, w.url'),
      ('public.leggi_wishlist_sealed_condivisa(uuid)', 1, 'w.note, w.immagine', 'null::text as note, w.immagine'),
      ('public.leggi_scambio_condiviso(uuid)', 1, 'note, url, immagine', 'null::text as note, url, immagine'),
      ('public.leggi_sealed_condiviso(uuid)', 1, 'note, url, immagine', 'null::text as note, url, immagine'),
      ('public.invia_richiesta_scambio(uuid,jsonb)', 1,
       $a$v_carta.sigillata_originale, 'note', v_carta.note,$a$, $b$v_carta.sigillata_originale,$b$),
      ('public.invia_richiesta_scambio(uuid,jsonb)', 1,
       $a$v_prodotto.immagine, 'note', v_prodotto.note,$a$, $b$v_prodotto.immagine,$b$),
      ('public.invia_richiesta_ospite(uuid,jsonb,text,text,text,text,text)', 1,
       $a$v_carta.sigillata_originale, 'note', v_carta.note,$a$, $b$v_carta.sigillata_originale,$b$),
      ('public.invia_richiesta_ospite(uuid,jsonb,text,text,text,text,text)', 1,
       $a$v_prodotto.immagine, 'note', v_prodotto.note,$a$, $b$v_prodotto.immagine,$b$),
      ('public.proponi_scambio(uuid,jsonb,jsonb,numeric,numeric,uuid)', 1,
       $a$v_carta.sigillata_originale, 'note', v_carta.note,$a$, $b$v_carta.sigillata_originale,$b$),
      ('public.proponi_scambio(uuid,jsonb,jsonb,numeric,numeric,uuid)', 1,
       $a$v_prodotto.immagine, 'note', v_prodotto.note,$a$, $b$v_prodotto.immagine,$b$),
      ('public.sposta_riga_in_correzione_manuale(bigint,text,jsonb)', 1,
       $a$v_riga.first_ed, v_riga.nota,$a$,
       $b$v_riga.first_ed, (select l.payload ->> 'nota' from coda_lavoro l where l.id = p_riga_id),$b$),
      ('public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)', 1,
       $a$    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then$a$,
       $b$    -- sql/205: chi aiuta non vede la nota: la mette il DB dalla richiesta, prima di quello che scrive l'estensione (RH, 1ED)
    if v_riga.creato_da is distinct from auth.uid() and btrim(v_riga.payload ->> 'nota') <> ''
       and not starts_with(btrim(coalesce(p_note, '')), btrim(v_riga.payload ->> 'nota')) then
        p_note := concat_ws(' | ', btrim(v_riga.payload ->> 'nota'), nullif(btrim(p_note), ''));
    end if;
    if p_tipo = 'sealed' and p_destinazione = 'wishlist' then$b$)
    ) as t(firma, volte, dopo, prima)
  loop
    v_def := pg_get_functiondef(r.firma::regprocedure);
    v_n := (length(v_def) - length(replace(v_def, r.prima, ''))) / length(r.prima);
    if v_n <> r.volte then
      raise exception 'ROLLBACK 205: in % il pezzo da cambiare compare % volte invece di %: %', r.firma, v_n, r.volte, r.prima;
    end if;
    execute replace(v_def, r.prima, r.dopo);
  end loop;

  v_def := regexp_replace(pg_get_viewdef('public.coda_carte'::regclass, true),
    $a$CASE\s+WHEN creato_da = auth\.uid\(\) THEN payload ->> 'nota'::text\s+ELSE NULL::text\s+END AS nota$a$, $b$payload ->> 'nota'::text AS nota$b$);
  if v_def not like $a$% payload ->> 'nota'::text AS nota,%$a$ then
    raise exception 'ROLLBACK 205: nella vista coda_carte la colonna nota non è quella attesa';
  end if;
  execute 'create or replace view public.coda_carte as ' || v_def;
end
$do$;

commit;
