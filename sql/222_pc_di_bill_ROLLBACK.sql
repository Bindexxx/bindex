-- ROLLBACK di 222: toglie la funzione. Il sito continua a funzionare: non scrive più quando il PC di Bill è spento.

begin;
drop function if exists public.pc_bill_acceso();
commit;
