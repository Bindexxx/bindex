-- ROLLBACK della 200 — rimette le foto di prima, da archivio.pulizia_200, e la funzione _catalogo_impara com'era.
-- Le righe che dopo la 200 hanno preso la foto del gruppo restano come sono. Se si torna indietro anche dalla 199, questo va
-- lanciato prima.
begin;
do $$
begin
    if to_regclass('archivio.pulizia_200') is null then
        raise exception '200 rollback: archivio.pulizia_200 non c''è, la 200 non è stata lanciata: non cambia niente';
    end if;
end $$;

update public.set_carte s
   set immagine = p.prima, aggiornato_il = now()
  from archivio.pulizia_200 p
 where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante) and s.immagine = p.dopo;

do $$
declare
    v_def   text := replace(pg_get_functiondef('public._catalogo_impara(text,text,text,text)'::regprocedure), chr(13), '');
    v_prima text := '~ ''^https://(assets\.tcgdex\.net|images\.pokemontcg\.io|images\.scrydex\.com)/''';
    v_dopo  text := 'like ''https://assets.tcgdex.net/%''';
begin
    if length(v_def) - length(replace(v_def, v_prima, '')) <> 3 * length(v_prima) then
        raise exception '200 rollback: _catalogo_impara non è quella della 200: non cambia niente';
    end if;
    execute replace(v_def, v_prima, v_dopo);
end $$;

drop table archivio.pulizia_200;
commit;

-- Controllo (non cambia niente): le carte europee senza foto tornano 2591
select count(*) as carte_europee_senza_foto from (
    select 1 from public.set_carte c join public.set_espansioni e using (sigla)
     where e.lingua = 'INT' group by c.sigla, c.numero having bool_and(c.immagine is null)) x;
