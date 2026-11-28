-- 163: bucket immagini-carte, niente più sovrascritture delle foto altrui (28/11/2026).
-- Le foto delle carte le carica l'estensione con un nome che dipende solo dall'indirizzo della foto
-- (sha256, 24 caratteri esadecimali + .jpg/.png/.webp: 2.832 file su 2.832 al 28/11, nessuna
-- cartella). Fino a oggi qualunque utente loggato poteva sovrascrivere qualunque file.
-- Dopo:
-- - caricare un file nuovo: sempre, ma solo con un nome di quella forma;
-- - sovrascrivere: solo i propri file (owner_id), sempre con un nome di quella forma.
-- L'estensione (dalla 5.82, minima 5.85) prima controlla se il file c'è e in quel caso lo usa senza
-- ricaricarlo; se il file è di un altro e la sovrascrittura viene rifiutata, la carta tiene la foto
-- di Cardmarket (come già succede per ogni errore di caricamento).
-- Provato in una transazione annullata come utente vero: propria foto sovrascrivibile (1), altrui
-- no (0), file nuovo col nome giusto sì, nome diverso rifiutato.
-- Solo ALTER POLICY: si lancia col connettore.

begin;

alter policy "utenti autenticati caricano immagini carte" on storage.objects
  with check (bucket_id = 'immagini-carte' and name ~ '^[0-9a-f]{24}\.(jpg|png|webp)$');

alter policy "utenti autenticati sovrascrivono immagini carte" on storage.objects
  using (bucket_id = 'immagini-carte' and owner_id = (select auth.uid())::text)
  with check (bucket_id = 'immagini-carte' and owner_id = (select auth.uid())::text and name ~ '^[0-9a-f]{24}\.(jpg|png|webp)$');

commit;

-- verifica
select policyname, cmd, qual, with_check from pg_policies
 where schemaname = 'storage' and tablename = 'objects' and policyname like '%immagini carte%';
