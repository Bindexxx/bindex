-- ROLLBACK della 217: si toglie la regola sui tre numeri dell'esito di un controllo prezzi. I valori tolti dalla 217 non tornano.
begin;
alter table public.ordini drop constraint ordini_risultato_numeri;
commit;

-- Controllo (non cambia niente). Atteso: 0
select count(*) as regola from pg_constraint where conrelid = 'public.ordini'::regclass and conname = 'ordini_risultato_numeri';
