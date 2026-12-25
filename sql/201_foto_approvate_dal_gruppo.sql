-- ============================================================================
-- 201 (25/12/2026) — LE FOTO APPROVATE LE VEDE IL GRUPPO, E LE APPROVA SOLO L'ADMIN
--
-- COSA NON ANDAVA
--   · La foto profilo approvata la vedevano solo chi l'ha caricata e l'admin. La policy dello Storage cerca la riga approvata in
--     user_media, ma con i permessi di chi guarda, e le righe degli altri non si vedono. Provato sul DB il 25/12 con l'account
--     "prova": 0 file leggibili su 2 approvati.
--   · La riga di una foto la scrive il suo proprietario: con una chiamata a mano poteva segnarla approvata da solo, oppure
--     cambiare il file dopo l'approvazione. Non è mai successo: le 2 approvate le ha approvate un admin e i file sono quelli.
--
-- COSA CAMBIA
--   1. _foto_media_approvata: un file di "user-media" è approvato se lo dice la sua riga e se da allora il file non è cambiato.
--      La usa la policy "utenti autenticati leggono i file approvati altrui", che ora vale solo per chi ha fatto l'accesso.
--   2. Un trigger su user_media: approvazione, rifiuto e nota li scrive solo l'admin. Una foto caricata resta "in attesa", anche
--      se chi la carica scrive altro; gli sfondi predefiniti del sito valgono subito, come oggi.
--
-- Il sito e l'estensione non cambiano. Verificato sul DB il 25/12: policy di user_media e di storage.objects, funzioni che scrivono
-- user_media (admin_process_pending_request, admin_hard_delete_user), updated_at dei file che si muove solo quando il file cambia.
-- Ritorno indietro: 201_foto_approvate_dal_gruppo_ROLLBACK.sql.
-- ============================================================================

begin;

do $$
begin
    if to_regprocedure('public._foto_media_approvata(text,timestamptz)') is not null then
        raise exception '201: è già stato lanciato: non cambia niente';
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                     and policyname = 'utenti autenticati leggono i file approvati altrui' and qual like '%user_media m%') then
        raise exception '201: la policy dei file approvati non è quella attesa: non cambia niente';
    end if;
end $$;

-- 1. Chi legge i file approvati
create function public._foto_media_approvata(p_percorso text, p_file_cambiato_il timestamptz) returns boolean
language sql stable security definer set search_path to 'public'
as $function$
    select auth.uid() is not null and exists (
        select 1 from public.user_media m
         where m.storage_path = p_percorso and m.source = 'upload' and m.status = 'approved'
           and m.reviewed_at >= p_file_cambiato_il);
$function$;

alter policy "utenti autenticati leggono i file approvati altrui" on storage.objects
    to authenticated
    using (bucket_id = 'user-media' and public._foto_media_approvata(name, updated_at));

-- 2. Chi approva
create function public._user_media_approva_solo_admin() returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
    -- l'admin, le sue funzioni e l'SQL Editor scrivono quello che vogliono
    if auth.uid() is null or public.is_admin() then
        return new;
    end if;
    -- uno sfondo predefinito del sito vale subito
    if new.source = 'default' and exists (select 1 from storage.objects o
                                           where o.bucket_id = 'default-assets' and o.name = new.storage_path) then
        return new;
    end if;
    -- stessa foto e stesso stato (per esempio le posizioni sul retro della carta): la revisione resta quella dell'admin
    if tg_op = 'UPDATE' and (new.source, new.storage_path, new.status) = (old.source, old.storage_path, old.status) then
        new.admin_note := old.admin_note;
        new.reviewed_at := old.reviewed_at;
        new.reviewed_by := old.reviewed_by;
        return new;
    end if;
    new.status := 'pending';
    new.admin_note := null;
    new.reviewed_at := null;
    new.reviewed_by := null;
    return new;
end;
$function$;

create trigger trg_user_media_approva_solo_admin
    before insert or update on public.user_media
    for each row execute function public._user_media_approva_solo_admin();

commit;

-- Controllo (non cambia niente). Atteso: 1 · 1 · 0. Il primo è chi non è admin e guarda le foto degli altri
select 1 as n, 'policy che usa la funzione nuova' as voce, count(*) as valore from pg_policies
 where schemaname = 'storage' and tablename = 'objects' and policyname = 'utenti autenticati leggono i file approvati altrui'
   and qual like '%_foto_media_approvata%' and roles = '{authenticated}'
union all select 2, 'trigger acceso', count(*) from pg_trigger where tgrelid = 'public.user_media'::regclass and tgname = 'trg_user_media_approva_solo_admin' and tgenabled = 'O'
union all select 3, 'foto approvate col file cambiato dopo', count(*) from public.user_media m
            join storage.objects o on o.bucket_id = 'user-media' and o.name = m.storage_path
           where m.source = 'upload' and m.status = 'approved' and o.updated_at > m.reviewed_at
order by n;
