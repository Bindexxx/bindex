-- ROLLBACK di 163: di nuovo qualunque utente loggato carica e sovrascrive qualunque file.
begin;
alter policy "utenti autenticati caricano immagini carte" on storage.objects
  with check (bucket_id = 'immagini-carte');
alter policy "utenti autenticati sovrascrivono immagini carte" on storage.objects
  using (bucket_id = 'immagini-carte')
  with check (bucket_id = 'immagini-carte');
commit;
