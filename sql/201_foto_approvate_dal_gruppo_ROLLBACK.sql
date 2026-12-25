-- ROLLBACK della 201 — la policy dei file approvati com'era, senza trigger e senza le due funzioni.
begin;
do $$
begin
    if to_regprocedure('public._foto_media_approvata(text,timestamptz)') is null then
        raise exception '201 rollback: la 201 non è stata lanciata: non cambia niente';
    end if;
end $$;

alter policy "utenti autenticati leggono i file approvati altrui" on storage.objects
    to public
    using (bucket_id = 'user-media' and exists (select 1 from public.user_media m
                                                 where m.storage_path = objects.name and m.status = 'approved'));

drop trigger trg_user_media_approva_solo_admin on public.user_media;
drop function public._user_media_approva_solo_admin();
drop function public._foto_media_approvata(text, timestamptz);
commit;

-- Controllo (non cambia niente): 1 policy com'era, nessuna delle due funzioni
select (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
          and policyname = 'utenti autenticati leggono i file approvati altrui' and qual like '%user_media m%') as policy_di_prima,
       (select count(*) from pg_proc where proname in ('_foto_media_approvata', '_user_media_approva_solo_admin')) as funzioni_rimaste;
