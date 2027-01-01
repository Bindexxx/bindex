// Link di Cardmarket incollati (1/1/2027): index.html vero in Chromium, database finto in memoria.
//   - come si legge un link: in qualunque lingua, coi filtri, in mezzo ad altre parole, col numero di prodotto; non quello di
//     un'espansione, di un prodotto sigillato, di un altro gioco o di un altro sito;
//   - Inserimento: il link di una versione che il catalogo non ha blocca la riga su quella pagina, con nome, versione e codice
//     presi dall'indirizzo; se il catalogo la conosce, col suo nome e la sua foto; "Cambia" ridà il link; un link che non è di
//     una carta non si salva; le righe salvate senza uscire dal campo partono col link anche loro;
//   - una carta che non si trova ("xpal074") dice di cercarla su Cardmarket e incollarne il link;
//   - Carte con problemi: in "Correggi e riprova" si può incollare il link al posto del nome.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const CM = 'https://www.cardmarket.com/it/Pokemon/Products', PAWMI = '/Singles/Paldea-Evolved/Pawmi-V1-PAL074';
const PAL = { nome: 'Evoluzioni a Paldea', lingua: 'INT', data_uscita: '2023-06-09', carte_base: 193 };
const voce = (numero, nome, pagina, altro) => ({ sigla: 'PAL', numero, variante: 'normale', nome, immagine: null, cardmarket_id: 715000 + numero, cardmarket_url: CM + '/Singles/Paldea-Evolved/' + pagina, codice: null, set_espansioni: PAL, ...altro });

(async () => {
  const browser = await lancia();
  const db = {
    coda_carte: [], correzioni_manuali_carte: [], carte: [], location: [],
    set_espansioni: [{ sigla: 'PAL', ...PAL, carte_totali: 279 }, { sigla: 'SV9@JP', nome: 'Battle Partners', lingua: 'JP', carte_totali: 131 }],
    set_carte: [voce(74, 'Pawmi', 'Pawmi-V2-PAL074'), voce(75, 'Pawmo', 'Pawmo-V2-PAL075'), voce(61, 'Chien-Pao ex', 'Chien-Pao-ex-V1-PAL061', { immagine: 'https://assets.tcgdex.net/it/sv/sv02/061' })],
  };
  const cerca = (url, req) => {
    const p = req.postDataJSON(), righe = db.set_carte.filter(r => (!p.p_sigle || p.p_sigle.includes(r.sigla)) && (p.p_numero == null || r.numero === p.p_numero) && (!p.p_nome || r.nome.toLowerCase().startsWith(p.p_nome)));
    return righe.map(r => ({ ...r, set_nome: PAL.nome, lingua: 'INT', data_uscita: PAL.data_uscita, carte_base: PAL.carte_base, base: true, versioni: 1, trovate: righe.length }));
  };
  const risposte = { ...Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)])), catalogo_cerca: cerca };
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte });
  await pg.evaluate(async () => { await caricaInserimento(); await apriDettaglioWidget('inserimento', null); });
  await pg.waitForSelector('#entryTableBody tr .ins-td-nome input', { state: 'visible' });

  // ── Come si legge ──
  const letti = await pg.evaluate((testi) => testi.map(t => { const l = selLinkLeggi(t); return l && (l.url ? l.url.replace('https://www.cardmarket.com/it/Pokemon/Products', '') + (l.reverse ? ' RH' : '') + (l.primaEdizione ? ' 1ª' : '') : 'no'); }), [
    CM + PAWMI, 'https://www.cardmarket.com/en/Pokemon/Products' + PAWMI + '?language=5&minCondition=3#offerte', 'cardmarket.com/de/Pokemon/Products' + PAWMI, 'http://www.cardmarket.com/Pokemon/Products' + PAWMI + '/',
    `Guarda questa: ${CM + PAWMI}.`, 'xpal074' + CM + PAWMI, CM + PAWMI + '?isReverseHolo=Y&isFirstEd=Y', CM + '?idProduct=715549',
    CM + '/Singles/Paldea-Evolved', CM + '/Booster-Boxes/Paldea-Evolved-Booster-Box', CM + '/Search?searchString=pawmi', 'https://www.cardmarket.com/it/Magic/Products/Singles/Alpha/Forest', 'https://www.cardtrader.com/en/cards/291076',
    'pawmi pal 74', 'xpal074', 'www']);
  uguale('si legge in ogni lingua, coi filtri e in mezzo ad altre parole; non è di una carta: altre pagine, altri giochi, altri siti', letti,
    [PAWMI, PAWMI, PAWMI, PAWMI, PAWMI, PAWMI, PAWMI + ' RH 1ª', '?idProduct=715549', 'no', 'no', 'no', 'no', 'no', null, null, null]);
  uguale('nome, versione e codice dall\'indirizzo', await pg.evaluate((l) => l.map(x => Object.values(_selLinkParti(x)).join('|')), ['Pawmi-V1-PAL074', 'Chien-Pao-ex-V1-PAL061', 'Gastly-MEW092', 'Zekrom-s8a011', 'Ducklett-TK9S-24', 'Pikachu-XY-P283', 'Charizard-GX-HIF9',
    'Unown-V-V3-s12103', 'Cofagrigus-V2', 'Porygon2', 'Bidoof-Lv10', 'Snover-Lv17-STF74', 'Hakamo-o', 'Alolan-Raichu-V2-BA20P56', 'Charizard-BOOOBF-125']),
    ['Pawmi|V1|PAL074', 'Chien Pao ex|V1|PAL061', 'Gastly||MEW092', 'Zekrom||s8a011', 'Ducklett||TK9S 24', 'Pikachu||XY P283', 'Charizard GX||HIF9', 'Unown V|V3|s12103', 'Cofagrigus|V2|', 'Porygon2||', 'Bidoof Lv10||',
      'Snover Lv17||STF74', 'Hakamo o||', 'Alolan Raichu|V2|BA20P56', 'Charizard||BOOOBF 125']);

  // ── Inserimento ──
  const campo = (i) => pg.locator('#entryTableBody tr:not(.ins-sugg-riga)').nth(i).locator('.ins-td-nome input');
  const scrivi = async (i, testo) => { await campo(i).click(); await campo(i).fill(testo); };
  const pannello = () => pg.evaluate(() => (document.querySelector('.ins-sugg-riga')?.innerText || '').replace(/\s+/g, ' ').trim());
  const aperto = (re) => pg.waitForFunction((r) => new RegExp(r).test(document.querySelector('.ins-sugg-riga')?.innerText || ''), re, { timeout: 8000 });
  const bloccata = (i) => pg.waitForFunction((n) => { const tr = document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')[n]; return tr?.dataset.blocco && JSON.parse(tr.dataset.blocco); }, i, { timeout: 8000 }).then(x => x.jsonValue());
  const riga = (i) => pg.evaluate((n) => { const tr = document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')[n]; return { testo: tr.querySelector('.ins-blocco')?.innerText.replace(/\s+/g, ' ').trim() || null, lingua: tr.querySelector('td:nth-child(2) select').value, rev: tr.querySelector('td:nth-child(4) input').checked, prima: tr.querySelector('td:nth-child(5) input').checked }; }, i);

  await scrivi(0, CM.replace('/it/', '/en/') + PAWMI + '?language=5');
  await aperto('È la carta del link');
  const visto = await pannello();
  controlla('sotto la riga c\'è la carta del link, senza altre proposte', /Pawmi PAL074 Paldea Evolved versione V1/.test(visto) && !/Non la trovo/.test(visto) && await pg.locator('.sel-prop').count() === 0, visto);
  await campo(0).press('Enter');
  const b = await bloccata(0);
  uguale('Invio: la riga si blocca su quella pagina', [b.link, b.testoCoda, b.versione], [CM + PAWMI, 'Pawmi PAL074', 'V1']);
  uguale('…e si vede da dove viene', await riga(0), { testo: 'Pawmi PAL074 Paldea Evolved · versione V1 dal link che hai incollato Cambia', lingua: 'IT', rev: false, prima: false });
  await pg.locator('.ins-blocco-cambia').click();
  uguale('"Cambia" ridà il link', await campo(0).inputValue(), CM.replace('/it/', '/en/') + PAWMI + '?language=5');
  await campo(1).click();
  uguale('…e lasciandolo com\'è la riga si blocca di nuovo', (await bloccata(0)).link, CM + PAWMI);

  await scrivi(1, CM + '/Singles/Paldea-Evolved/Chien-Pao-ex-V1-PAL061?isReverseHolo=Y');
  await campo(2).click();
  const nota = await bloccata(1);
  uguale('una carta che il catalogo conosce: il suo nome, la sua foto, il suo codice', [nota.nome, nota.immagine, nota.codice, nota.testoCoda], ['Chien-Pao ex', 'https://assets.tcgdex.net/it/sv/sv02/061', 'PAL · 061/193', 'Chien-Pao ex PAL 061']);
  uguale('il filtro Reverse Holo del link è la spunta della riga', (await riga(1)).rev, true);
  await scrivi(2, CM + '/Singles/Battle-Partners/Accelgor-sv9009');
  await campo(3).click();
  await bloccata(2);
  uguale('una carta giapponese porta la lingua della riga', (await riga(2)).lingua, 'JP');
  await scrivi(3, CM + '?idProduct=715061');
  await campo(4).click();
  uguale('il numero di prodotto di una carta del catalogo: vale la sua pagina', (await bloccata(3)).link, CM + '/Singles/Paldea-Evolved/Chien-Pao-ex-V1-PAL061');

  // ── Un link che non è di una carta ──
  const avviso = () => pg.evaluate(() => [...document.querySelectorAll('.avviso-breve, .avviso, [role="status"], [role="alert"], dialog')].map(x => x.innerText).join(' '));
  await scrivi(4, CM + '/Singles/Paldea-Evolved');
  await aperto('non è il link di una carta');
  await pg.evaluate(() => salvaCarteReali());
  controlla('il link di un\'espansione: lo dice, e Salva non manda niente', db.coda_carte.length === 0 && /guarda sotto la riga/.test(await avviso()) && /non è il link di una carta/.test(await pannello()), [db.coda_carte.length, await avviso()]);

  // ── Salvataggio ──
  await scrivi(4, CM + '?idProduct=999999');      // salvata senza uscire dal campo
  await pg.evaluate(() => salvaCarteReali());
  uguale('partono tutte col loro link, anche quella ancora da bloccare', db.coda_carte.map(r => [r.nome, r.url_diretto.replace(CM, ''), r.lingua, r.reverse, r.owner_id === IO.id]), [
    ['Pawmi PAL074', PAWMI, 'IT', false, true], ['Chien-Pao ex PAL 061', '/Singles/Paldea-Evolved/Chien-Pao-ex-V1-PAL061', 'IT', true, true], ['Accelgor sv9009', '/Singles/Battle-Partners/Accelgor-sv9009', 'JP', false, true],
    ['Chien-Pao ex PAL 061', '/Singles/Paldea-Evolved/Chien-Pao-ex-V1-PAL061', 'IT', false, true], ['Carta del link di Cardmarket', '?idProduct=999999', 'IT', false, true]]);
  controlla('nell\'avviso non sono "codici trovati nel catalogo"', /5 carte inviate in coda/.test(await avviso()) && !/codic/.test(await avviso()), await avviso());

  // ── Carte che non si trovano ──
  const invito = () => pg.evaluate(() => document.querySelector('.ins-sugg-testa a')?.href || null);
  await scrivi(0, 'xpal074');
  await aperto('versione speciale');
  controlla('"xpal074": cercala su Cardmarket e incolla il suo link', /versione speciale di Pawmi \(PAL · 074\/193\) che Bindex non ha ancora\. Cercala su Cardmarket, apri quella giusta e incolla qui il suo link\./.test(await pannello()), await pannello());
  uguale('…con il codice della carta già nella ricerca', await invito(), CM + '/Search?searchMode=v2&searchString=PAL074');
  await scrivi(0, 'pal 999');
  await aperto('Nessuna carta');
  controlla('"pal 999": lo stesso, e si può sempre salvare così', /Cercala su Cardmarket.*Puoi anche salvarla così/.test(await pannello()) && /searchString=pal%20999$/.test(await invito()), [await pannello(), await invito()]);
  await scrivi(0, 'xpal074' + CM + PAWMI);
  await aperto('È la carta del link');
  controlla('il link incollato dopo quello che avevi scritto vale lo stesso', /Pawmi PAL074/.test(await pannello()), await pannello());
  await scrivi(0, '');

  // ── Carte con problemi ──
  db.coda_carte.length = 0;
  const problema = (id, altro) => ({ id, owner_id: IO.id, nome: 'xpal074', lingua: 'IT', condizione: 'NM', qty: 2, reverse: false, first_ed: false, destinazione: 'collezione', url_diretto: null, errore_msg: 'non trovata su Cardmarket', opzioni_disambiguazione: null, creato_il: new Date().toISOString(), ...altro });
  db.correzioni_manuali_carte.push(problema('c1'), problema('c2', { nome: 'Box Pawmi', tipo: 'sealed' }));
  await pg.evaluate(() => caricaCarteConProblemi());
  const correggi = async (id, testo) => {
    await pg.locator(`[data-correzione="${id}"] button`, { hasText: 'Correggi e riprova' }).click();
    const campo = pg.locator('.avviso-campo');
    await campo.waitFor();
    const domanda = await campo.evaluate(x => x.parentElement.innerText);
    await campo.fill(testo);
    await pg.getByRole('button', { name: 'Riprova con questo nome' }).click();
    await campo.waitFor({ state: 'detached' });
    await pg.waitForFunction(() => !_lavoriInCorso.size);
    return domanda;
  };
  controlla('"Correggi e riprova" dice che si può incollare il link', /o il link della sua pagina su Cardmarket/.test(await correggi('c1', CM + '/Singles/Paldea-Evolved')));
  const finestra = pg.locator('.avviso-fondo');
  controlla('il link di un\'altra pagina non riparte, e lo dice', /non è il link di una carta/.test(await finestra.innerText()) && db.coda_carte.length === 0, db.coda_carte);
  await finestra.getByRole('button').click();
  await finestra.waitFor({ state: 'detached' });
  await correggi('c1', CM + PAWMI);
  await pg.waitForFunction(() => !document.querySelector('[data-correzione="c1"]'));
  uguale('quello di una carta riparte con quella pagina', db.coda_carte.map(r => [r.nome, r.url_diretto, r.qty]), [['Pawmi PAL074', CM + PAWMI, 2]]);
  controlla('per il sealed resta com\'era', !/link/.test(await correggi('c2', 'Box Pawmi due')) && db.coda_carte[1]?.nome === 'Box Pawmi due' && db.coda_carte[1].url_diretto === null, db.coda_carte[1]);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });
