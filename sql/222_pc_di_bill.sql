-- 222 (31/12/2026): il sito può dire se il PC di Bill è acceso.
--
-- Il PC di Bill lavora la coda e i prezzi del gruppo. La sua estensione si fa viva col database una volta all'ora
-- (dispositivi_estensione.visto_il), ma quella tabella la leggono solo il proprietario e l'admin.
--
--   pc_bill_acceso   vero se un PC dell'account di Bill (configurazione_app.catalogo_sealed_utente, sql/151) si è fatto
--                    vivo negli ultimi 75 minuti. Dà solo sì o no: né l'ora, né il nome del PC, né la versione.
--                    Vuoto se l'account non è indicato o non si è entrati: il sito allora non scrive niente.
--
-- Non tocca nessun dato. Si può lanciare quando si vuole; meglio prima di pubblicare il sito che la usa.
-- Ritorno indietro: 222_pc_di_bill_ROLLBACK.sql

begin;

create or replace function public.pc_bill_acceso()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    select exists (select 1 from dispositivi_estensione d
                    where d.owner_id::text = c.valore and d.visto_il > now() - interval '75 minutes')
      from configurazione_app c
     where c.chiave = 'catalogo_sealed_utente' and auth.uid() is not null;
$function$;
revoke all on function public.pc_bill_acceso() from public, anon;
grant execute on function public.pc_bill_acceso() to authenticated;

commit;

-- Controllo (non cambia niente). Atteso: true · false · true
select has_function_privilege('authenticated', 'public.pc_bill_acceso()', 'execute') as la_usa_chi_entra,
       has_function_privilege('anon', 'public.pc_bill_acceso()', 'execute') as la_usa_un_ospite,
       exists (select 1 from public.configurazione_app where chiave = 'catalogo_sealed_utente') as account_indicato;
