# Copia di sicurezza del database

`copia-database.yml` salva ogni notte ruoli, struttura e dati del database, controlla che dentro ci siano
utenti, profili e carte, e tiene le copie di 14 giorni. Se qualcosa manca il giro fallisce e GitHub avvisa.

**Va in un repository privato, mai in questo.** La copia contiene email e password cifrate degli utenti.
Se il repository è pubblico il file si ferma da solo.

## Montarla

1. Un repository **privato** (es. `bindex-copie`), con questo file in `.github/workflows/copia-database.yml`.
2. In Supabase: **Connect** → **Session pooler** → copia l'indirizzo e metti la password del database al posto
   di `[YOUR-PASSWORD]`. L'indirizzo diretto (`db.….supabase.co`) da GitHub non funziona. Se la password ha
   caratteri come `@`, `/`, `#` o `%`, vanno scritti in codice (`@` → `%40`, `/` → `%2F`, `#` → `%23`, `%` → `%25`).
3. Nel repository privato: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, nome
   `SUPABASE_DB_URL`, valore l'indirizzo. Non va scritto in nessun file, chat o PR.
4. **Actions** → **Copia del database** → **Run workflow**: il primo giro deve diventare verde.

## Cosa non c'è dentro

- I file salvati in Storage (foto delle carte, foto profilo, immagini dello Shop): c'è solo il loro elenco.
- Le regole di accesso di Storage e il trigger su `auth.users` (`sql/14_schema_trigger.sql`): per Storage c'è
  `sql/esporta_schema_live.sql`.

## Rimetterla

Mai sopra il database vero: prima in un progetto Supabase nuovo e vuoto, per controllare.

    tar -xzf bindex-AAAA-MM-GG.tar.gz
    psql --single-transaction -v ON_ERROR_STOP=1 -f ruoli.sql -f struttura.sql \
      -c 'SET session_replication_role = replica' -f dati.sql -d "INDIRIZZO_DEL_PROGETTO_NUOVO"

Una copia vale quando si è provato a rimetterla almeno una volta: conviene farlo dopo il primo giro.
