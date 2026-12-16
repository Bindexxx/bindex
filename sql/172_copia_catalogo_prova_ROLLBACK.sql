-- Rollback di 172_copia_catalogo_prova.sql: toglie solo gli oggetti della prova (set_carte e
-- set_espansioni non sono mai stati toccati).
drop view if exists public.catalogo_copia_differenze;
drop function if exists public.catalogo_copia_confronta(bigint);
drop function if exists public.catalogo_copia_scarica();
drop table if exists public.catalogo_copia_prova_carte;
drop table if exists public.catalogo_copia_prova_set;
drop table if exists public.catalogo_copia_giri;
