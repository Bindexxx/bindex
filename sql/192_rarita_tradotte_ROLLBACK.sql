-- ROLLBACK di 192 (18/12/2026): rimette le rarità come le aveva lasciate il giro 3 della copia
-- (codici del catalogo) e la copia notturna come prima (rarità del catalogo senza traduzione).
-- Contiene DROP: si lancia dall'SQL Editor.

-- 1. rarità di prima, solo dove nessuno le ha cambiate dopo la 192
update public.set_carte s
   set rarita = p.rarita,
       aggiornato_il = now()
  from public.rarita_prima_192 p
 where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante)
   and s.rarita is not distinct from public.catalogo_rarita_bindex(s.sigla, p.rarita, s.nome);

-- 2. copia notturna come prima
do $$
declare
    d text := pg_get_functiondef('public.catalogo_copia_applica(bigint)'::regprocedure);
    a1 text := 'select c.sigla, c.numero, c.variante, c.nome, public.catalogo_rarita_bindex(c.sigla, c.rarita, c.nome), c.immagine';
    b1 text := 'select c.sigla, c.numero, c.variante, c.nome, c.rarita, c.immagine';
    a2 text := 'case when b.rarita is null then public.catalogo_rarita_bindex(c.sigla, c.rarita, b.nome) end as rarita_nuova';
    b2 text := 'case when b.rarita is null then nullif(trim(c.rarita), '''') end as rarita_nuova';
begin
    if (length(d) - length(replace(d, a1, ''))) / length(a1) <> 1 then raise exception 'ROLLBACK 192: riga 1 non trovata una volta sola'; end if;
    if (length(d) - length(replace(d, a2, ''))) / length(a2) <> 1 then raise exception 'ROLLBACK 192: riga 2 non trovata una volta sola'; end if;
    execute replace(replace(d, a1, b1), a2, b2);
end $$;

-- 3. via funzione e tabelle della 192
drop function if exists public.catalogo_rarita_bindex(text, text, text);
drop table if exists public.catalogo_rarita_traduzioni;
drop table if exists public.rarita_prima_192;

-- verifica: deve dare false e 0
select position('catalogo_rarita_bindex' in pg_get_functiondef('public.catalogo_copia_applica(bigint)'::regprocedure)) > 0 as ancora_tradotta,
       (select count(*) from pg_proc where proname = 'catalogo_rarita_bindex') as funzioni_rimaste;
