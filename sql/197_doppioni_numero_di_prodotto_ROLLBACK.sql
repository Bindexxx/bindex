-- ============================================================================
-- ROLLBACK della 197 — le 736 righe "normale" tornano senza numero di prodotto; JU, RO e HS 123
-- riprendono il numero "dubbio" che avevano il 24/12/2026.
-- Cambia solo le righe ancora come le ha scritte la 197 (stesso numero della gemella); se non
-- sono 736 si ferma e non cambia niente.
-- ============================================================================

do $$
declare
    v_righe integer;
begin
    update public.set_carte n
       set cardmarket_id = null,
           cardmarket_id_dubbio = case when n.sigla in ('JU', 'RO') then n.cardmarket_id
                                       when n.sigla = 'HS' and n.numero = 123 then 278976 end,
           aggiornato_il = now()
      from (values
        -- set, dalla carta n., alla carta n.
        ('AR', 5, 5), ('AR', 9, 10),
        ('ASR-TG', 29, 30),
        ('BCR', 1, 8), ('BCR', 10, 48), ('BCR', 50, 66), ('BCR', 68, 88), ('BCR', 90, 100), ('BCR', 102, 102),
        ('BCR', 104, 136),
        ('BLW', 1, 112),
        ('BUS', 1, 16), ('BUS', 18, 19), ('BUS', 22, 24), ('BUS', 26, 38), ('BUS', 40, 40), ('BUS', 42, 62),
        ('BUS', 65, 66), ('BUS', 68, 79), ('BUS', 81, 83), ('BUS', 85, 86), ('BUS', 89, 92), ('BUS', 94, 98),
        ('BUS', 100, 128), ('BUS', 148, 169),
        ('DLR', 141, 141),
        ('DRX', 1, 21), ('DRX', 23, 45), ('DRX', 47, 70), ('DRX', 72, 80), ('DRX', 82, 84), ('DRX', 86, 91),
        ('DRX', 93, 118),
        ('DX', 4, 4), ('DX', 14, 14),
        ('EM', 1, 1), ('EM', 7, 7), ('EM', 10, 11),
        ('EP', 1, 96),
        ('HL', 11, 11),
        ('HS', 1, 1), ('HS', 8, 8), ('HS', 123, 123),
        ('JU', 1, 16),
        ('NXD', 1, 4), ('NXD', 6, 21), ('NXD', 23, 37), ('NXD', 39, 50), ('NXD', 52, 53), ('NXD', 55, 81),
        ('NXD', 83, 89), ('NXD', 91, 93),
        ('RO', 1, 3), ('RO', 6, 12), ('RO', 15, 17),
        ('RR', 5, 5), ('RR', 8, 8),
        ('SFA', 95, 99),
        ('TRI', 5, 6), ('TRI', 11, 11),
        ('UF', 4, 4), ('UF', 9, 9), ('UF', 13, 13), ('UF', 17, 17),
        ('UL', 4, 5),
        ('UND', 1, 2), ('UND', 9, 10)
      ) as t(sigla, da, a)
     where n.sigla = t.sigla and n.numero between t.da and t.a and n.variante = 'normale'
       and n.cardmarket_url is null and n.cardmarket_id_dubbio is null
       and n.cardmarket_id in (select g.cardmarket_id from public.set_carte g
                                where g.sigla = n.sigla and g.numero = n.numero
                                  and g.variante in ('reverse', 'holo', 'holo-rainbow', 'holo-gold', 'holo-1st-edition'));
    get diagnostics v_righe = row_count;
    if v_righe <> 736 then
        raise exception 'ROLLBACK 197: % righe invece di 736, non cambia niente', v_righe;
    end if;
end $$;
