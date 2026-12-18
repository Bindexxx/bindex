-- 191 — Magnezone ex SVI 65 (18/12/2026, deciso con Claudio): su Cardmarket c'è una sola versione con il
-- numero SVI 065 (Magnezone-ex-V1-SVI065, prodotto 702361; la V2 è la SVI 226), letta il 18/12 col Chrome
-- di Claudio, ed è quella che usa la carta di Ire. La riga normale di Bindex, senza numero di prodotto,
-- prende numero e pagina. Rollback: 191_magnezone_svi65_ROLLBACK.sql.

begin;

do $$
begin
    if (select count(*) from public.set_carte
         where sigla = 'SVI' and numero = 65 and variante = 'normale' and nome = 'Magnezone-ex'
           and cardmarket_id is null and cardmarket_id_dubbio is null and cardmarket_url is null) <> 1
       or exists (select 1 from public.set_carte where cardmarket_id = 702361) then
        raise exception 'SVI 65 non è più come il 18/12: niente da fare';
    end if;
end $$;

update public.set_carte
   set cardmarket_id = 702361,
       cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Scarlet-Violet/Magnezone-ex-V1-SVI065',
       aggiornato_il = now()
 where sigla = 'SVI' and numero = 65 and variante = 'normale';

-- la carta del gruppo con questa pagina insegna la foto vera (regola B della 137)
do $$
declare
    r record;
begin
    for r in select c.codice, c.lingua, c.url, c.immagine from public.carte c
             where split_part(c.url, '?', 1) = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Scarlet-Violet/Magnezone-ex-V1-SVI065' loop
        perform public._catalogo_impara(r.codice, r.lingua, r.url, r.immagine);
    end loop;
end $$;

commit;

-- Controllo (non cambia niente): numero di prodotto 702361, pagina e foto
select sigla, numero, variante, cardmarket_id, cardmarket_url is not null as con_pagina, immagine is not null as con_foto
from public.set_carte where sigla = 'SVI' and numero = 65;
