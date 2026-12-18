-- 194 (18/12/2026): gli account approvati dall'admin nascono come nome@bindex.it invece di
-- nome@test.local. Il login col solo nome prova prima @bindex.it e poi @test.local
-- (ui/auth.ui.js, ui/admin-shell.ui.js, utils/shared-public.js, estensione 5.86).
-- Cambia una riga di admin_process_pending_request (sql/110).
do $$
declare
    d text := pg_get_functiondef('public.admin_process_pending_request'::regproc);
    a text := 'v_nuova_email := lower(v_nuovo_username) || ''@test.local'';';
    b text := 'v_nuova_email := lower(v_nuovo_username) || ''@bindex.it'';';
begin
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
        raise exception '194: riga non trovata una volta sola';
    end if;
    execute replace(d, a, b);
end $$;

-- verifica: true
select position('@bindex.it' in pg_get_functiondef('public.admin_process_pending_request'::regproc)) > 0 as nuovi_su_bindex_it;
