# Prove del sito Bindex

Strumenti per provare il sito **prima di ogni PR**, fuori dal browser di tutti i giorni: nessun
dato vero, nessun accesso. Supabase, font e immagini esterne sono finti o bloccati. Non vengono
pubblicati (`tools/` è escluso da `versiona_file.py`).

## Uso

```
cd tools/test-sito
npm install
npm test                       # prova-statica.js + prova-selettore.js + prova-salva-codici.js + prova-pagine.js + prova-set-pagine.js + prova-accesso-unico.js + prova-scambi.js + prova-sealed.js + prova-contenitori.js + prova-home-dispositivo.js + prova-meno-click.js
node prova-statica.js          # solo le prove senza browser
```

`BINDEX_SITO=/percorso/copia` prova un'altra copia del sito (per esempio un ramo estratto a parte).
`prova-pagine.js` usa Playwright con il suo Chromium: `PLAYWRIGHT_MODULE` = percorso del modulo se
non è installato qui, `CHROME_PATH` = un altro Chrome.

## Cosa c'è

| File | Cosa prova |
|---|---|
| `prova-statica.js` | Per ognuna delle 6 pagine, sugli script nell'ordine di caricamento vero: ogni `<script src>` locale esiste e si legge; nessun nome di primo livello dichiarato in due script (`let`/`const`/`class` doppi bloccano tutta la pagina, una funzione ridefinita vince in silenzio); `supabaseClient` usato solo in `config/` e `data/`; le funzioni chiamate negli attributi `on…="…"`, sia nell'HTML sia nei testi generati dagli script, esistono. |
| `prova-selettore.js` | Il selettore carte dell'Inserimento (`ui/selettore-carte.ui.js`) senza browser: come legge quello che scrivi ("jigglypuff 8", "svi 054", "PAL054", "zubat trainer kit 11", "mew 8"), che ricerca manda al catalogo, i testi e i link delle carte, quando una riga si blocca da sola. La funzione SQL `catalogo_cerca` (sql/132) si prova a parte in PGlite. |
| `prova-salva-codici.js` | Inserimento, salvataggio (19/11/2026): pagina di prova in Chromium con i file veri `ui/entry.ui.js` e `ui/selettore-carte.ui.js` e catalogo/coda finti. Le righe scritte a codice e mai uscite dal campo si collegano al catalogo al salvataggio: codice preciso con una sola carta → link della pagina (o `?idProduct=`) e testo del catalogo; due carte possibili, solo un nome, "Non è questa" → restano testo; riga già scelta → resta la sua scelta; avviso con quanti codici sono stati collegati. Sulla versione di prima fallisce. |
| `prova-pagine.js` | Le 6 pagine aperte in Chromium da un server locale con Supabase finto (nessuna sessione, tabelle vuote): nessun errore JavaScript, nessun `console.error` (a parte le risorse di rete bloccate apposta), la pagina mostra qualcosa. |
| `prova-accesso-unico.js` | Un solo accesso con l'estensione (estensione 5.83, 19/11/2026): `index.html` vero in Chromium con Supabase finto (Auth e funzione `biglietto-accesso`) ed estensione finta che risponde come `background.js`. Estensione dentro e sito fuori → il sito entra con il biglietto dell'estensione (`verify` con `token_hash`), "Continua come …" ed entra da solo, senza password; sito dentro (anche dopo un accesso a mano) ed estensione fuori → biglietto dalla funzione con la sessione del sito, passato all'estensione; "Esci" nell'estensione dopo l'accesso al sito → esce anche il sito (prima dell'accesso, o di un altro account → no); "Esci" sul sito → esce prima l'estensione (stesso account), e niente rientra da solo; due account diversi, interruttore spento, estensione vecchia → come prima; PC usato da più persone → una parte entra da sola solo con l'ultimo account entrato lì; la scheda che torna in vista segue l'estensione (entrata o uscita nel frattempo). Ingresso (30/11/2026): la schermata "Continua come …" si vede la prima volta su un browser, poi chi è già dentro entra subito; fuori resta il modulo; "Disinstallare l'estensione" da Impostazioni apre le istruzioni e "Fatto" chiude senza rifare l'ingresso. Sulla versione di prima fallisce. |
| `prova-scambi.js` | Scambi tra utenti (proposte a due vie, sql/154, 26/11/2026). Prima i conti di `utils/scambi.js` in Node (centesimi, saldo, pareggio con gli euro da una parte sola, scambio suggerito entro max(1 €, 10%)), poi `index.html` vero in Chromium con Supabase finto (tabelle e RPC dello scambio): widget Scambi che conta richieste e proposte da gestire; pagina Scambi con Da fare / In corso / Storico, richieste di prima ancora gestite riga per riga e righe delle proposte tolte da lì, saldo e passi, Accetta / Rifiuta / Fatto / Annulla col motivo che chiamano le RPC giuste; finestra della proposta (oggetti già scelti, oggetto non più libero tolto, quantità fino alle copie libere, euro da una parte sola, Pareggia, errore del DB mostrato, invio con i dati giusti, Cambia con `p_sostituisce`); Match con la scheda Scambi che apre la proposta suggerita; chat con striscia dello scambio aperto, etichetta cliccabile, proposta allegata togliibile; telefono (una parte alla volta, testata della chat e X non coperte dalla barra di stato). `SCATTI=cartella` salva le schermate. |
| `prova-sealed.js` | Sealed fase C (26/11/2026): scelta del prodotto sealed dal catalogo (sql/151). In Node: come si legge quello che scrivi (`utils/sealed-cerca.js`: accenti, parole inutili, ETB/busta/tin/mazzo… come testo o tipo, singolare/plurale, parole delle espansioni, ordine con il prodotto base prima, nomi del CSV uguali al catalogo, link con la lingua) e la richiesta a Supabase di `data/sealed-catalogo.repository.js` (un `or` con dentro l'`and` dei gruppi, caratteri strani tolti, foto dal bucket `sealed-foto`). Poi in Chromium coi file veri e un catalogo finto che filtra come il DB: Inserimento (pannello sotto la riga, filtri Tipo/Espansione, scelta → riga bloccata, "Cambia", salvataggio con `url_diretto` e nome del catalogo, nome libero senza link, nome scritto proprio come nel catalogo collegato da solo); Carte con problemi (riga sealed → finestra del catalogo, scelta rimessa in coda col link, "Riprova con il nome scritto"); Modifica sealed ("Cambia" → url con la lingua, foto, nome, espansione; senza scelta non si tocca niente); Import CSV sealed (nomi del catalogo col link). `SCATTI=cartella` salva le schermate (PC e telefono). |
| `prova-contenitori.js` | Location secondaria (sql/158, 28/11/2026), coi file veri in Chromium e DB finto: Inserimento ("Loc. 2" per riga e "Location 2 per tutte" che vince, uguale alla principale o "?" → niente, Wishlist → niente, bozza che la ricorda, Note lette dalla loro colonna); filtro Location della Collezione che trova principale o secondaria; selezione multipla (solo carte, una scrittura, "Annulla"); Import CSV (intestazione riconosciuta, uguale alla principale → niente, sealed e wishlist → niente). |
| `prova-home-dispositivo.js` | Disposizione della home per profilo e tipo di dispositivo (sql/168, 30/11/2026): `index.html` vero in Chromium con Supabase finto e `preferenze_utente` in memoria condivisa tra più "dispositivi" (schermo da PC o da telefono). Il primo PC manda la sua disposizione, un altro PC dello stesso profilo la riceve (anche con una copia sua) e la ridisegna; il telefono ha la sua a parte; un altro profilo sullo stesso PC trova la propria; una modifica arriva al server e un PC aperto la prende tornando sulla scheda; "Ripristina" vale per tutti i PC del profilo; senza le colonne sul DB tutto come prima. |
| `prova-meno-click.js` | Meno click (30/11/2026), coi file veri `ui/entry.ui.js`, `ui/selettore-carte.ui.js`, `ui/selettore-sealed.ui.js` e le funzioni "Scambio" di `ui/binder.ui.js` / `ui/scaffali.ui.js` in Chromium: aprendo Inserimento il cursore è nel primo campo nome vuoto (non con una finestra aperta); ↓/↑ evidenziano le tessere suggerite (carte e sealed) e Invio sceglie quella evidenziata passando alla riga dopo, senza evidenziata Invio fa come prima; Ctrl+Invio salva (non con una finestra aperta); Scambio: una copia → un click la offre/toglie senza finestra, più copie → finestra già a 1 col cursore e Invio salva. Sulla versione di prima fallisce. |
| `lib/pagine.js` | Elenco delle pagine e dei loro script in ordine (`vendor/` e script esterni esclusi dalle prove sui nomi). |
| `lib/verifica.js` | Registro OK / FALLITO (copia di quello delle prove dell'estensione). |

Provate anche al contrario (04/11/2026): su una copia rotta apposta (un `let` doppio tra due file,
una funzione ridefinita, `supabaseClient` in `ui/`, un `onclick` verso una funzione che non c'è)
ogni controllo fallisce come deve.

## Limiti

- Le pagine si aprono senza accesso: le parti dell'app che partono solo dopo il login (home a
  widget, collezione, admin) sono provate solo da `prova-statica.js`, non eseguite.
- Gli `on…="…"` costruiti a pezzi con variabili (nome della funzione dentro `${…}`) non si leggono.
