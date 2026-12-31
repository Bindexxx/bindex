-- 219 (31/12/2026): toglie 6 funzioni che nessuno chiama più, né il sito, né l'estensione, né le altre funzioni.
--
--  leggi_sealed_condiviso, leggi_scambio_condiviso        i vecchi link di condivisione: dal 25/09/2026 si passa dai binder
--                                                         e dagli scaffali pubblici
--  reclama_lavoro, completa_lavoro, conta_lavoro_pendente  la prima coda dell'estensione, sostituita dalla vista coda_carte
--  aggiorna_url_controllo_gruppo_sealed                   l'estensione non la usa dalla 5.47 (la versione minima è la 5.50)
--
-- Non tocca nessun dato. Si può lanciare quando si vuole, prima o dopo aver pubblicato il sito.
-- Ritorno indietro: 219_funzioni_inutilizzate_ROLLBACK.sql

begin;

do $do$
declare
  v record;
  v_presenti integer := 0;
begin
  for v in select * from (values
      ('public.leggi_sealed_condiviso(uuid)', 'b1d101d84f78656daa62fd4b519c46fc'),
      ('public.leggi_scambio_condiviso(uuid)', '44ebf4e522c54eb0e82e0aa04718eb42'),
      ('public.reclama_lavoro(uuid,text,boolean,integer,text[])', 'bea7c39d388ddb7c571c54cbd0409458'),
      ('public.completa_lavoro(bigint,jsonb,text)', '4996db18f000a2e12d2c3b1c7681437b'),
      ('public.conta_lavoro_pendente(uuid,boolean,text[])', '65db3cf0572cbee8b4af6f957d80ae6a'),
      ('public.aggiorna_url_controllo_gruppo_sealed(uuid,text)', '6b1045e939dbb462248b32d9c0645587')) as x(firma, atteso)
  loop
    continue when to_regprocedure(v.firma) is null;
    v_presenti := v_presenti + 1;
    if md5(regexp_replace(pg_get_functiondef(to_regprocedure(v.firma)), '\s+', ' ', 'g')) is distinct from v.atteso then
      raise exception '219: % sul DB non è quella che conosco: mandami il suo testo prima di continuare', v.firma;
    end if;
  end loop;
  if v_presenti = 0 then
    raise exception '219: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

-- senza cascade: se qualcosa le usasse si fermerebbe qui e non cambierebbe niente
drop function if exists public.leggi_sealed_condiviso(uuid);
drop function if exists public.leggi_scambio_condiviso(uuid);
drop function if exists public.reclama_lavoro(uuid,text,boolean,integer,text[]);
drop function if exists public.completa_lavoro(bigint,jsonb,text);
drop function if exists public.conta_lavoro_pendente(uuid,boolean,text[]);
drop function if exists public.aggiorna_url_controllo_gruppo_sealed(uuid,text);

commit;

-- Controllo (non cambia niente). Atteso: 0
select count(*) as funzioni_rimaste
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('leggi_sealed_condiviso', 'leggi_scambio_condiviso', 'reclama_lavoro', 'completa_lavoro', 'conta_lavoro_pendente', 'aggiorna_url_controllo_gruppo_sealed');
