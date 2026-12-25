-- ROLLBACK della 199 — rimette i numeri di prodotto, le pagine e le foto di prima, da pulizia_199.
-- Le pagine imparate dopo la 199 restano. Se si torna indietro anche dalla 198, questo va lanciato prima.
begin;
do $$
begin
    if to_regclass('public.pulizia_199') is null then
        raise exception '199 rollback: pulizia_199 non c''è, la 199 non è stata lanciata: non cambia niente';
    end if;
end $$;

update public.set_carte s
   set cardmarket_id = p.id_prima, cardmarket_id_dubbio = p.dubbio_prima, aggiornato_il = now()
  from public.pulizia_199 p
 where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante);

update public.set_carte s
   set cardmarket_url = p.pagina_prima, immagine = p.foto_prima
  from public.pulizia_199 p
 where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante)
   and p.pagina_prima is not null and s.cardmarket_url = regexp_replace(p.pagina_prima, '-V[0-9]+-', '-V1-');

drop table public.pulizia_199;
commit;

-- Controllo (non cambia niente): le carte europee senza link tornano 7333
select count(*) as carte_europee_senza_link from (
    select 1 from public.set_carte c join public.set_espansioni e using (sigla)
     where e.lingua = 'INT' group by c.sigla, c.numero
    having bool_and(c.cardmarket_id is null and c.cardmarket_url is null)) x;
