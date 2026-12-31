-- 220 (31/12/2026): gli errori del sito arrivano da soli all'admin.
--
-- Quando qualcosa si rompe (un errore del codice, un file che manca, una risposta del database fuori tempo) il sito pubblicato
-- manda che cosa si è rotto, dove, con quale browser e quale versione del sito. Non manda chi era: la richiesta parte senza
-- accesso (ui/log-diagnostico.ui.js). Lo stesso errore sta in una riga sola, che conta le volte.
--
--   errori_sito               la legge solo l'admin col secondo fattore (admin.html, Segnalazioni), che la segna gestita. Se dopo
--                             "Gestita" l'errore torna con una versione del sito diversa, la riga si riapre e ricomincia a contare
--   segnala_errore            la chiama chiunque, anche un ospite: testi tagliati, al massimo 40 errori nuovi l'ora e 300 righe,
--                             fuori quelli che non si vedono da 90 giorni
--   errori_sito_da_guardare   quanti sono e quando è comparso l'ultimo: la notifica nell'app. Agli altri risponde 0
--
-- Non tocca nessun dato. Si può lanciare quando si vuole; meglio prima di pubblicare il sito che la usa.
-- Ritorno indietro: 220_errori_del_sito_ROLLBACK.sql

begin;

do $$
begin
    if to_regclass('public.errori_sito') is not null then
        raise exception '220: è già stato lanciato: non cambia niente';
    end if;
end $$;

create table public.errori_sito (
    id uuid primary key default gen_random_uuid(),
    impronta text not null unique,
    messaggio text not null,
    dove text not null default '',
    pagina text not null default '',
    browser text not null default '',
    versione text not null default '',
    volte integer not null default 1,
    creato_il timestamptz not null default now(),
    ultima_volta timestamptz not null default now(),
    gestita_il timestamptz
);
comment on table public.errori_sito is 'Errori che il sito manda da solo (sql/220): che cosa, dove e quante volte, mai a chi. Li scrive solo segnala_errore.';
comment on column public.errori_sito.impronta is 'md5 del messaggio e del primo punto del codice, senza numeri: i numeri di riga cambiano a ogni pubblicazione.';
comment on column public.errori_sito.creato_il is 'Quando è comparso, o ricomparso dopo "Gestita".';

alter table public.errori_sito enable row level security;
revoke all on public.errori_sito from anon, authenticated;
grant select, update (gestita_il) on public.errori_sito to authenticated;

create policy "admin legge gli errori del sito" on public.errori_sito
    for select to authenticated using ((select public.is_admin()));
create policy "admin segna gestiti gli errori del sito" on public.errori_sito
    for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.segnala_errore(p_messaggio text, p_dove text default null, p_pagina text default null, p_browser text default null, p_versione text default null)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    v_messaggio text := left(btrim(coalesce(p_messaggio, '')), 300);
    v_dove text := left(coalesce(p_dove, ''), 1000);
    v_impronta text := md5(regexp_replace(v_messaggio || '|' || split_part(v_dove, E'\n', 1), '\d+', '#', 'g'));
begin
    if v_messaggio = '' then return; end if;

    if not exists (select 1 from errori_sito where impronta = v_impronta) then
        if (select count(*) from errori_sito where creato_il > now() - interval '1 hour') >= 40 then return; end if;
        delete from errori_sito
         where ultima_volta < now() - interval '90 days'
            or id in (select id from errori_sito order by ultima_volta desc offset 299);
    end if;

    insert into errori_sito as e (impronta, messaggio, dove, pagina, browser, versione)
    values (v_impronta, v_messaggio, v_dove, left(coalesce(p_pagina, ''), 60), left(coalesce(p_browser, ''), 300), left(coalesce(p_versione, ''), 40))
    on conflict (impronta) do update
       set volte        = case when e.gestita_il is not null and e.versione <> excluded.versione then 1 else least(e.volte, 999999) + 1 end,
           creato_il    = case when e.gestita_il is not null and e.versione <> excluded.versione then now() else e.creato_il end,
           gestita_il   = case when e.versione <> excluded.versione then null else e.gestita_il end,
           ultima_volta = now(),
           messaggio = excluded.messaggio, dove = excluded.dove, pagina = excluded.pagina, browser = excluded.browser, versione = excluded.versione;
end;
$function$;
revoke all on function public.segnala_errore(text, text, text, text, text) from public;
grant execute on function public.segnala_errore(text, text, text, text, text) to anon, authenticated;

-- Solo un numero e una data, quindi basta il ruolo: l'app dell'admin di solito non ha il secondo fattore.
create function public.errori_sito_da_guardare()
 returns table (quanti integer, ultimo timestamptz)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    select count(*)::integer, max(e.creato_il)
      from errori_sito e
     where e.gestita_il is null
       and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin' and p.deleted_at is null);
$function$;
revoke all on function public.errori_sito_da_guardare() from public, anon;
grant execute on function public.errori_sito_da_guardare() to authenticated;

commit;

-- Controllo (non cambia niente). Atteso: true · 2 · 2 · 0
select (select relrowsecurity from pg_class where oid = 'public.errori_sito'::regclass) as protetta,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'errori_sito') as regole,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('segnala_errore', 'errori_sito_da_guardare')) as funzioni,
       (select count(*) from public.errori_sito) as errori;
