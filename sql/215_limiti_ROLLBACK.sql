-- ROLLBACK della 215: tornano le regole di prima. I limiti sulle cartelle dei file (peso e tipo) si tolgono del tutto.
begin;

alter table public.carte drop constraint if exists carte_limiti;
alter table public.carte drop constraint if exists carte_limiti_immagine;
alter table public.prodotti_sealed drop constraint if exists prodotti_sealed_limiti;
alter table public.prodotti_sealed drop constraint if exists prodotti_sealed_limiti_immagine;
alter table public.wishlist drop constraint if exists wishlist_limiti;
alter table public.wishlist drop constraint if exists wishlist_limiti_immagine;
alter table public.wishlist_sealed drop constraint if exists wishlist_sealed_limiti;
alter table public.wishlist_sealed drop constraint if exists wishlist_sealed_limiti_immagine;
alter table public.binder_carte drop constraint if exists binder_carte_limiti;
alter table public.scaffale_prodotti drop constraint if exists scaffale_prodotti_limiti;
alter table public.location drop constraint if exists location_limiti;
alter table public.binders drop constraint if exists binders_limiti;
alter table public.scaffali drop constraint if exists scaffali_limiti;
alter table public.coda_lavoro drop constraint if exists coda_lavoro_limiti;
alter table public.correzioni_manuali_carte drop constraint if exists correzioni_manuali_carte_limiti;
alter table public.foto_carte drop constraint if exists foto_carte_limiti;
alter table public.user_media drop constraint if exists user_media_limiti;
alter table public.pending_requests drop constraint if exists pending_requests_limiti;
alter table public.segnalazioni_bug drop constraint if exists segnalazioni_bug_limiti;
alter table public.segnalazioni_chat drop constraint if exists segnalazioni_chat_limiti;
alter table public.preferenze_utente drop constraint if exists preferenze_utente_limiti;
alter table public.ordini drop constraint if exists ordini_limiti;
alter table public.activity_log drop constraint if exists activity_log_limiti;
alter table public.movimenti_collezione drop constraint if exists movimenti_collezione_limiti;

drop trigger trg_limite_richieste on public.pending_requests;
drop trigger trg_limite_richieste on public.ordini;
drop trigger trg_limite_richieste on public.segnalazioni_bug;
drop trigger trg_limite_richieste on public.segnalazioni_chat;
drop trigger trg_limite_richieste on public.richieste_scambio;
drop trigger trg_limite_richieste on public.richieste_scambio_righe;
drop function public._limite_richieste();

update storage.buckets set file_size_limit = null, allowed_mime_types = null where id in ('foto-carte', 'user-media', 'immagini-carte', 'sealed-foto');
alter policy "utenti caricano le proprie foto dettaglio" on storage.objects
  with check (((bucket_id = 'foto-carte'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
alter policy "utente carica i propri file" on storage.objects
  with check (((bucket_id = 'user-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
alter policy "utenti autenticati caricano immagini carte" on storage.objects
  with check (((bucket_id = 'immagini-carte'::text) AND (name ~ '^[0-9a-f]{24}\.(jpg|png|webp)$'::text)));
drop function public._file_ancora(text);

CREATE OR REPLACE FUNCTION public.segna_letti_conversazione(p_conversazione_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    update messaggi set letto_il = now()
    where conversazione_id = p_conversazione_id
      and mittente_id <> auth.uid()
      and letto_il is null;
end;
$function$
;

commit;

-- Atteso: 0
select count(*) as limiti_della_215 from pg_constraint where conname like '%\_limiti%' escape '\';
