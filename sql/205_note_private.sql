-- 205 (30/12/2026): LE NOTE SONO PRIVATE, le vede solo chi le ha scritte (decisione di Claudio).
--
-- Prima una nota arrivava ad altri per tre strade:
--   1. pagine pubbliche: binder, scaffali e wishlist condivise davano anche la colonna note;
--   2. scambi: la copia dell'oggetto salvata nella richiesta conteneva la nota, la potevano leggere tutte e due le
--      parti e a scambio concluso finiva sulla carta di chi la riceveva;
--   3. coda del gruppo: la nota di una carta in attesa si vedeva nell'estensione di tutti.
--
-- Cosa cambia:
--   leggi_binder_pubblico, leggi_scaffale_pubblico, leggi_wishlist_condivisa, leggi_wishlist_sealed_condivisa,
--     leggi_scambio_condiviso, leggi_sealed_condiviso: la colonna note resta (le pagine già aperte funzionano), vuota
--   invia_richiesta_scambio, invia_richiesta_ospite, proponi_scambio: la copia dell'oggetto è senza nota
--   richieste_scambio_righe: la nota si toglie anche dalle richieste già fatte; sulle carte resta dov'è
--   coda_carte: la nota è piena solo sulle proprie righe, come la location (sql/106)
--   completa_riga_coda_carte, sposta_riga_in_correzione_manuale: quando lavora un altro del gruppo la nota la rimette
--     il database dalla richiesta del proprietario, così non si perde
-- Non si tocca: la nota già arrivata su una carta con uno scambio concluso (oggi è di chi ha ricevuto la carta).
--
-- Funzioni e vista si cambiano partendo dal loro testo sul DB: se un pezzo non c'è il numero di volte atteso si ferma
-- tutto e non cambia niente. Si può lanciare prima o dopo aver pubblicato il sito.
-- Ritorno indietro: 205_note_private_ROLLBACK.sql.

begin;

do $do$
declare
  r record;
  v_def text;
  v_n int;
begin
  if pg_get_functiondef('public.leggi_binder_pubblico(uuid)'::regprocedure) like '%null::text as note%' then
    raise exception '205: è già stato lanciato: non cambia niente';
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
    ) as t(firma, volte, prima, dopo)
  loop
    v_def := pg_get_functiondef(r.firma::regprocedure);
    v_n := (length(v_def) - length(replace(v_def, r.prima, ''))) / length(r.prima);
    if v_n <> r.volte then
      raise exception '205: in % il pezzo da cambiare compare % volte invece di %: %', r.firma, v_n, r.volte, r.prima;
    end if;
    execute replace(v_def, r.prima, r.dopo);
  end loop;

  v_def := pg_get_viewdef('public.coda_carte'::regclass, true);
  if (length(v_def) - length(replace(v_def, $a$payload ->> 'nota'::text AS nota$a$, ''))) / length($a$payload ->> 'nota'::text AS nota$a$) <> 1 then
    raise exception '205: nella vista coda_carte la colonna nota non è quella attesa';
  end if;
  execute 'create or replace view public.coda_carte as ' || replace(v_def, $a$payload ->> 'nota'::text AS nota$a$,
    $b$CASE WHEN creato_da = auth.uid() THEN payload ->> 'nota'::text ELSE NULL::text END AS nota$b$);
end
$do$;

update public.richieste_scambio_righe set snapshot = snapshot - 'note' where snapshot ? 'note';

commit;

-- Controllo (non cambia niente). Atteso: 6 · 3 · 2 · true · 0
select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%null::text as note%') as letture_senza_nota,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc not like '%''note'', v_%'
         and proname in ('invia_richiesta_scambio', 'invia_richiesta_ospite', 'proponi_scambio')) as richieste_senza_nota,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%payload ->> ''nota''%'
         and proname in ('completa_riga_coda_carte', 'sposta_riga_in_correzione_manuale')) as coda_la_rimette,
       pg_get_viewdef('public.coda_carte'::regclass, true) ~ 'WHEN creato_da = auth\.uid\(\) THEN payload ->> ''nota''' as coda_nascosta,
       (select count(*) from public.richieste_scambio_righe where snapshot ? 'note') as richieste_con_nota;
