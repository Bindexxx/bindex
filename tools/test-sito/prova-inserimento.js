// Inserimento (2/1/2027): index.html vero in Chromium, database finto in memoria.
//   - righe: in fondo ce n'è sempre una vuota, e tolta l'ultima la nuova riparte da capo; «Svuota bozza» si può annullare;
//   - bozza: carte e sealed, per account; ricaricando la pagina ci sono ancora, chi entra dopo sullo stesso browser non le
//     vede, e quella salvata fino al 2/1/2027 si legge ancora;
//   - invio: due tocchi mandano una volta sola, quello che scrivi intanto resta, se non parte non si perde niente;
//   - location e contenitori: la scelta «per tutte» resta passando fra Carte e Sealed, quelli nuovi si vedono senza
//     ricaricare, e un elenco non letto si rilegge;
//   - «Ultimo invio» e «Carte con problemi», anche quando non si leggono o ci si arriva dalla notifica;
//   - chiudendo, il browser chiede conferma solo se ci sono righe scritte, e mai dopo «Esci»;
//   - «Trova la carta»: con un menu aperto Esc chiude il menu, poi la finestra;
//   - una segnalazione che non parte non cancella quello che hai scritto.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, carta, lancia, tabella } = require('./lib/sito-finto');
const { apriInserimento } = require('./lib/inserimento-finto');
const { indice, SPECIE, ESPANSIONI } = require('./lib/catalogo-finto');

const PROBLEMA = { id: 'c1', owner_id: IO.id, nome: 'Carta con problemi', lingua: 'IT', condizione: 'NM', qty: 1, reverse: false, first_ed: false, destinazione: 'collezione', url_diretto: null, errore_msg: 'non trovata', opzioni_disambiguazione: null, creato_il: '2026-12-20T09:00:00Z' };

(async () => {
  const browser = await lancia();
  const esiti = [], tutti = [];

  async function apri(nome, { dati = {}, finti = '', ...opzioni } = {}) {
    const db = { location: [{ owner_id: IO.id, nome: 'Album', tipo: 'carta' }, { owner_id: IO.id, nome: 'Scatola', tipo: 'carta' }], contenitori: [{ owner_id: IO.id, nome: 'Toploader' }], carte: [], coda_carte: [], correzioni_manuali_carte: [], ...dati };
    const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
    const guaste = new Set(opzioni.guaste);
    const s = await apriInserimento(browser, finti, { ...opzioni, guaste, risposte: { ...risposte, ...opzioni.risposte } });
    tutti.push(s);
    const { pg } = s;
    pg.setDefaultTimeout(8000);
    const ok = (cosa, bene, dettaglio) => esiti.push([`${nome}: ${cosa}`, bene, dettaglio]);
    const uguali = (cosa, avuto, atteso) => ok(cosa, JSON.stringify(avuto) === JSON.stringify(atteso), avuto);
    // le righe come le legge il sito, coi soli campi chiesti
    const righe = (campi = ['name'], sealed) => pg.evaluate(([c, se]) => insRighe(se).map(insLeggiRiga).map(r => c.length === 1 ? r[c[0]] : c.map(k => r[k])), [campi, sealed]);
    const avvisi = () => pg.evaluate(() => window.__avvisi);
    const coda = () => pg.evaluate(() => window.__coda);
    const bolla = (testo) => pg.waitForFunction((t) => [...document.querySelectorAll('.avviso-bolla')].some(b => b.innerText.includes(t)), testo).then(() => true, () => false);
    const vede = (sel) => pg.evaluate((q) => [...document.querySelectorAll(q)].some(e => e.getClientRects().length > 0), sel);
    return { ...s, db, guaste, ok, uguali, righe, avvisi, coda, bolla, vede };
  }

  const PROVE = {
    async righe() {
      const p = await apri('righe'), { pg } = p;
      const tr = p.riga();
      await p.campo().fill('Pikachu');
      await tr.locator('td:nth-child(2) select').selectOption('JP');
      await tr.locator('td:nth-child(3) select').selectOption('GD');
      await tr.getByText('Reverse').click();
      await tr.getByText('Sigillata').click();
      await tr.getByLabel('Una copia in più').click();
      await tr.getByLabel('Una copia in più').click();
      await tr.getByLabel('Una copia in meno').click();
      await tr.locator('td.ins-td-loc:not(.ins-td-loc2) select').selectOption('Album');
      await tr.locator('td.ins-td-loc2 select').selectOption('Toploader');
      await tr.getByLabel('Nota').fill('dal box');
      const campi = ['name', 'lang', 'cond', 'rev', 'first', 'sig', 'qty', 'loc', 'loc2', 'notes'];
      p.uguali('si legge quello che hai messo, e sotto c\'è una riga vuota', await p.righe(campi), [['Pikachu', 'JP', 'GD', true, false, true, 2, 'Album', 'Toploader', 'dal box'], ['', 'IT', 'NM', false, false, false, 1, '?', '', '']]);
      await p.riga(1).getByTitle('Togli riga').click();
      p.uguali('tolta la vuota ne ricompare una', await p.righe(['name', 'lang']), [['Pikachu', 'JP'], ['', 'IT']]);
      await p.riga(1).getByTitle('Togli riga').click();
      await tr.getByTitle('Togli riga').click();
      p.uguali('tolta l\'ultima riga scritta si riparte da capo: lingua, condizione e spunte comprese', await p.righe(campi), [['', 'IT', 'NM', false, false, false, 1, '?', '', '']]);

      await p.campo(0).fill('Mew');
      await p.campo(1).fill('Ditto');
      await p.riga(1).locator('td:nth-child(3) select').selectOption('EX');
      await pg.evaluate(() => insSvuotaBozza());
      p.uguali('«Svuota bozza»: una riga vuota, e niente più bozza', [await p.righe(), await pg.evaluate(() => prefEntryDraftGet(_insUtente))], [[''], null]);
      await p.bolla('Bozza svuotata.');
      await pg.getByRole('button', { name: 'Annulla' }).click();
      p.uguali('«Annulla» le rimette com\'erano, anche nella bozza', [await p.righe(['name', 'cond']), await pg.evaluate(() => JSON.parse(prefEntryDraftGet(_insUtente)).carte.map(r => r.name))], [[['Mew', 'NM'], ['Ditto', 'EX'], ['', 'NM']], ['Mew', 'Ditto']]);
      await p.riga(0).getByTitle('Togli riga').click();
      await p.riga(0).getByTitle('Togli riga').click();
      const avvisi = () => pg.evaluate(() => document.querySelectorAll('.avviso-bolla').length);
      const prima = await avvisi();
      await pg.evaluate(() => insSvuotaBozza());
      p.uguali('svuotando una tabella già vuota non dice niente', await avvisi(), prima);
    },

    async bozza() {
      const altro = '11111111-0000-4000-8000-0000000000bb';
      const p = await apri('bozza', { prepara: (cx) => cx.addInitScript((id) => {
        if (!sessionStorage.getItem('preparata')) localStorage.setItem('cardsync_entry_draft', JSON.stringify([{ name: '', lang: 'IT', qty: 1, notes: '' }, { name: 'Vecchia bozza', lang: 'EN', cond: 'GD', qty: 3, loc: 'Album', notes: '' }]));
        sessionStorage.setItem('preparata', 'si');
      }, altro) }), { pg } = p;
      p.uguali('quella salvata fino al 2/1/2027 si legge ancora, senza le righe vuote', await p.righe(['name', 'lang', 'cond', 'qty', 'loc']), [['Vecchia bozza', 'EN', 'GD', 3, 'Album'], ['', 'IT', 'NM', 1, '?']]);
      await p.campo(1).fill('Nuova');
      await pg.evaluate(() => { impostaTipoInserimento('sealed'); impostaDestinazioneInserimento('wishlist'); });
      const prodotto = pg.locator('#entryTableBodySealed tr').first();
      await prodotto.getByLabel('Nome del prodotto').fill('ETB Prismatiche');
      await prodotto.getByLabel('Integrità').selectOption('sigillo_danneggiato');
      await prodotto.getByLabel('Prezzo obiettivo in euro').fill('45.5');
      await prodotto.getByLabel('Note').fill('regalo');
      await pg.reload({ waitUntil: 'load' });
      await pg.evaluate(async () => { await caricaInserimento(); await apriDettaglioWidget('inserimento', null); });
      await pg.waitForSelector('#entryTableBody input');
      p.uguali('ricaricando la pagina ci sono carte e sealed', [await p.righe(['name'], false), await p.righe(['name', 'integrita', 'prezzo', 'notes'], true)],
        [['Vecchia bozza', 'Nuova', ''], [['ETB Prismatiche', 'sigillo_danneggiato', '45.5', 'regalo'], ['', 'sigillato_integro', '', '']]]);
      const diUnAltro = await pg.evaluate(async (id) => {
        const vera = authGetUserId;
        window.authGetUserId = async () => id;
        await insApriPagina();
        const sue = [...insRighe(false), ...insRighe(true)].map(insLeggiRiga).map(r => r.name);
        insLeggiRiga(addNewEntryRow({ name: 'Carta di un altro' }));
        saveEntryDraft();
        window.authGetUserId = vera;
        await insApriPagina();
        return sue;
      }, altro);
      p.uguali('un altro account sullo stesso browser non le vede, e non le tocca', [diUnAltro, await p.righe(['name'], false)], [['', ''], ['Vecchia bozza', 'Nuova', '']]);
      await pg.evaluate(() => { prefEntryDraftSet(_insUtente, '{rovinata'); restoreEntryDraft(); });
      p.uguali('una bozza rovinata non blocca la pagina', [await p.righe(['name'], false), await p.righe(['name'], true)], [[''], ['']]);
    },

    async invio() {
      const p = await apri('invio', { finti: `
        window.__via = null; window.__guasto = null;
        window.__invii = 0;
        async function queueInsertRighe(righe) { window.__invii++; await new Promise(ok => { window.__via = ok; }); if (window.__guasto) return { error: { message: window.__guasto } }; window.__coda.push(...righe); return { error: null }; }
      ` }), { pg } = p;
      const salva = pg.locator('#btnSalvaCarte');
      await salva.click();
      p.uguali('senza niente di scritto lo dice', await p.avvisi(), ['Non ci sono carte da salvare: scrivi almeno un nome o un codice.']);
      await p.campo(0).fill('Mew');
      await p.campo(1).fill('Ditto');
      await p.riga(1).getByLabel('Nota').fill('promo');
      p.uguali('il pulsante dice quante', (await salva.innerText()).trim(), 'Salva 2 carte');
      await pg.evaluate(() => {
        __avvisi.length = 0;
        insRighe()[1].querySelector('input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
        document.getElementById('btnSalvaCarte').click();
      });
      await pg.waitForFunction(() => window.__via);
      p.uguali('mentre partono non si toccano', await pg.evaluate(() => insRighe().map(tr => tr.inert)), [true, true, false]);
      // intanto si scrive la prossima
      await p.campo(2).click();
      await pg.keyboard.type('Snorlax');
      await pg.evaluate(() => __via());
      await pg.waitForFunction(() => __avvisi.length);
      await pg.waitForTimeout(200);
      p.uguali('Ctrl+Invio e il pulsante insieme mandano una volta sola', [await pg.evaluate(() => __invii), (await p.coda()).map(r => [r.nome, r.nota, r.owner_id === IO.id])], [1, [['Mew', null, true], ['Ditto', 'promo', true]]]);
      p.uguali('quello che hai scritto intanto resta, col cursore dove stava', [await p.righe(), await pg.evaluate(() => insRighe().findIndex(tr => tr.contains(document.activeElement)))], [['Snorlax', ''], 0]);
      p.uguali('lo dice, e la bozza ha solo quella', [await p.avvisi(), await pg.evaluate(() => JSON.parse(prefEntryDraftGet(_insUtente)).carte.map(r => r.name)), (await salva.innerText()).trim()], [['✅ 2 carte inviate in coda'], ['Snorlax'], 'Salva 1 carta']);

      await pg.evaluate(() => { __avvisi.length = 0; __via = null; window.__guasto = 'giù'; });
      await p.campo(0).press('Control+Enter');
      await pg.waitForFunction(() => window.__via);
      await pg.evaluate(() => __via());
      await pg.waitForFunction(() => __avvisi.length);
      p.uguali('se non parte si legge perché, e la riga resta pronta', [await p.avvisi(), await p.righe(), await pg.evaluate(() => insRighe().some(tr => tr.inert) || document.getElementById('btnSalvaCarte').disabled), (await p.coda()).length], [['❌ Invio non riuscito: controlla la connessione'], ['Snorlax', ''], false, 2]);

      await pg.evaluate(() => { __avvisi.length = 0; __via = null; window.__guasto = null; window.__coda = []; impostaTipoInserimento('sealed'); impostaDestinazioneInserimento('wishlist'); });
      const prodotto = pg.locator('#entryTableBodySealed tr').first();
      await prodotto.getByLabel('Nome del prodotto').fill('ETB inventato');
      await prodotto.getByLabel('Prezzo obiettivo in euro').fill('45.5');
      p.uguali('il pulsante per i sealed in Wishlist', (await salva.innerText()).trim(), 'Salva 1 prodotto in Wishlist');
      await salva.click();
      await pg.waitForFunction(() => window.__via);
      await pg.evaluate(() => __via());
      await pg.waitForFunction(() => __avvisi.length);
      p.uguali('un sealed in Wishlist parte col suo prezzo obiettivo', (await p.coda()).map(r => [r.nome, r.tipo, r.destinazione, r.prezzo_obiettivo, r.integrita_packaging]), [['ETB inventato', 'sealed', 'wishlist', 45.5, 'sigillato_integro']]);
      p.uguali('le carte scritte nell\'altra tabella restano', await p.righe(['name'], false), ['Snorlax', '']);
    },

    async posti() {
      const p = await apri('location e contenitori', { guaste: ['location'] }), { pg } = p;
      const voci = (id) => pg.evaluate((i) => [...document.getElementById(i).options].map(o => o.value), id);
      await pg.waitForFunction(() => document.getElementById('selectLocation2Comune').options.length > 1);
      p.uguali('elenco delle location non letto', await voci('selectLocationComune'), ['']);
      p.guaste.delete('location');
      await pg.evaluate(async () => { chiudiDettaglioWidget(); await apriDettaglioWidget('inserimento', null); });
      await pg.waitForFunction(() => document.getElementById('selectLocationComune').options.length > 1).catch(() => {});
      p.uguali('riaprendo la pagina si rilegge', [await voci('selectLocationComune'), await voci('selectLocation2Comune')], [['', 'Album', 'Scatola'], ['', 'Toploader']]);

      await p.campo(0).fill('Mew');
      await p.riga(0).locator('td.ins-td-loc:not(.ins-td-loc2) select').selectOption('Album');
      await pg.selectOption('#selectLocationComune', 'Scatola');
      await pg.selectOption('#selectLocation2Comune', 'Toploader');
      p.uguali('la scelta «per tutte» si legge sotto il nome', await p.riga(0).locator('.ins-sommario').textContent(), 'IT · NM · Scatola · 📦 Toploader');
      const scelte = () => pg.evaluate(() => ['selectLocationComune', 'selectLocation2Comune'].map(id => [document.getElementById(id).value, document.getElementById(id).getClientRects().length > 0]));
      const giro = [];
      for (const f of ["impostaTipoInserimento('sealed')", "impostaTipoInserimento('carta')", "impostaDestinazioneInserimento('wishlist')", "impostaDestinazioneInserimento('collezione')"]) { await pg.evaluate(f); giro.push(await scelte()); }
      const via = [['Scatola', false], ['Toploader', false]], resta = [['Scatola', true], ['Toploader', true]];
      p.uguali('passando a Sealed o in Wishlist e tornando la scelta resta', giro, [via, resta, via, resta]);

      // una location e un contenitore creati da un'altra pagina
      await pg.evaluate(async () => { await locationCrea('Binder nuovo'); });
      p.db.contenitori.push({ owner_id: IO.id, nome: 'Dal telefono' });
      await pg.evaluate(async () => { _contenitoriInvalida(); await insApriPagina(); });
      p.uguali('quelli creati altrove ci sono, e le scelte restano', [await voci('selectLocationComune'), await voci('selectLocation2Comune'), await scelte()], [['', 'Album', 'Binder nuovo', 'Scatola'], ['', 'Dal telefono', 'Toploader'], resta]);
      p.uguali('anche nelle tendine delle righe', await p.riga(0).locator('td.ins-td-loc:not(.ins-td-loc2) select').evaluate(s => [s.value, [...s.options].map(o => o.value)]), ['Album', ['?', 'Album', 'Binder nuovo', 'Scatola']]);

      // il «+»
      await pg.evaluate(() => { insNuovaLocation(); });
      await pg.locator('.avviso-campo').fill('Dal più');
      await pg.locator('.avviso-campo').press('Enter');
      await pg.locator('.avviso-campo').waitFor({ state: 'detached' });
      await pg.waitForFunction(() => document.getElementById('selectLocationComune').value === 'Dal più').catch(() => {});
      p.uguali('«+» la crea e la sceglie per tutte', [(await scelte())[0], p.db.location.map(l => l.nome).pop(), await p.riga(0).locator('.ins-sommario').textContent()], [['Dal più', true], 'Dal più', 'IT · NM · Dal più · 📦 Toploader']);
      await pg.evaluate(() => { insNuovaLocation(); });
      await pg.locator('.avviso-campo').waitFor();
      await pg.keyboard.press('Escape');
      await pg.locator('.avviso-campo').waitFor({ state: 'detached' });
      p.uguali('lasciando perdere, la scelta di prima resta', (await scelte())[0], ['Dal più', true]);
    },

    async avvisi() {
      const ora = Date.parse('2026-12-20T10:00:00Z'), fa = (minuti) => new Date(ora - minuti * 60000).toISOString();
      const riga = (nome, stato, minuti, altro) => ({ owner_id: IO.id, nome, stato, creato_il: fa(minuti), location: 'Album', destinazione: 'collezione', ...altro });
      const p = await apri('ultimo invio', { prepara: (cx) => cx.clock.setFixedTime(new Date(ora)), dati: {
        carte: [carta(1, { nome: 'Mew', qty: 2 }), carta(2, { nome: 'Mew', qty: 1, location: 'Scatola' })],
        coda_carte: [riga('Uno', 'completato', 0), riga('Due', 'completato', 1, { destinazione: 'wishlist' }), riga('Tre', 'pending', 1), riga('Quattro', 'errore', 2), riga('Di prima', 'completato', 30)],
      } }), { pg } = p;
      await pg.waitForSelector('#insUltimoPc .ins-ultimo-testa', { state: 'attached' });
      const ultimo = () => pg.evaluate(() => ({ testa: document.querySelector('#insUltimoPc .ins-ultimo-testa').textContent, sotto: document.querySelector('#insUltimoPc .ins-ultimo-sotto span').textContent, righe: [...document.querySelectorAll('#insUltimoPc .ins-ultimo-riga')].map(r => r.querySelector('b') ? r.querySelector('b').textContent + ': ' + r.querySelector('.ins-pill').textContent : r.textContent) }));
      p.uguali('le carte di quel giro, come stanno', await ultimo(), { testa: 'Ultimo invio' + await pg.evaluate((q) => `oggi ${new Date(q).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`, fa(0)) + ' · 4 carte', sotto: '2 fatte · 1 in cerca · 1 da correggere', righe: ['Uno: In collezione', 'Due: In wishlist', 'Tre: In cerca…', 'Quattro: non riuscita'] });
      p.uguali('con poche carte si contano qui, senza altre domande al database', p.chiamate.filter(([c]) => c === 'HEAD coda_carte').length, 0);

      await pg.waitForFunction(() => carteReali.length === 2);
      await p.campo(0).fill('mew');
      p.uguali('dice quante ne hai già, e dove', (await p.riga(0).locator('.ins-gia').textContent()).trim(), 'hai già ×3 in Album, Scatola');
      await p.campo(0).fill('');

      // carte con problemi: non lette, poi lette
      p.uguali('nessuna carta con problemi: niente elenco', [await p.vede('#pannelloCarteProblemi'), await p.vede('#insAvvisoCorrezioni')], [false, false]);
      p.db.correzioni_manuali_carte.push({ ...PROBLEMA, creato_il: fa(1) });
      p.guaste.add('correzioni_manuali_carte');
      await pg.evaluate(() => _correzioniRileggi());
      p.ok('se non si leggono lo dice', /Non riesco a leggere le carte con problemi/.test(await pg.locator('#listaCarteProblemi').innerText()), await pg.locator('#listaCarteProblemi').innerText());
      p.guaste.delete('correzioni_manuali_carte');
      await pg.locator('#listaCarteProblemi button').click();
      await pg.waitForSelector('#listaCarteProblemi [data-correzione="c1"]');
      await pg.waitForFunction(() => document.querySelector('#insUltimoPc .ins-ultimo-testa').textContent.includes('5 carte')).catch(() => {});
      p.uguali('«Riprova» le mostra, e contano nell\'ultimo invio e nell\'avviso in cima', [(await ultimo()).sotto, await pg.locator('#insAvvisoTesto').textContent()], ['2 fatte · 1 in cerca · 2 da correggere', '1 carta da correggere']);

      // più carte di quelle che si leggono: le conta il database
      const conta = {};
      for (let i = 0; i < 70; i++) p.db.coda_carte.push(riga('Tante ' + i, 'completato', -1));
      pg.on('request', r => { const u = new URL(r.url()); if (r.method() === 'HEAD' && u.pathname.endsWith('/coda_carte')) conta[u.searchParams.get('stato') || 'tutte'] = u.searchParams.get('creato_il'); });
      await pg.route(/\/rest\/v1\/coda_carte/, (r) => {
        const u = new URL(r.request().url()), stato = u.searchParams.get('stato');
        if (r.request().method() === 'HEAD') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'content-range': `*/${stato ? (/completato/.test(stato) ? 71 : 2) : 75}` }, body: '' });
        return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(p.db.coda_carte.filter(x => /^Tante/.test(x.nome)).slice(0, 60)) });
      });
      p.db.correzioni_manuali_carte.length = 0;
      await pg.evaluate(() => _correzioniRileggi());
      await pg.waitForFunction(() => document.querySelector('#insUltimoPc .ins-ultimo-testa').textContent.includes('75 carte')).catch(() => {});
      const tante = await ultimo();
      p.uguali('un invio grande si conta nel database', [tante.testa.replace(/.* · /, ''), tante.sotto, tante.righe.length, tante.righe[60]], ['75 carte', '71 fatte · 2 in cerca · 2 da correggere', 61, '… e altre 15 carte di questo invio']);
      p.uguali('…contando da tre minuti prima dell\'ultima', Object.values(conta), Array(3).fill('gte.' + new Date(ora + 60000 - 180000).toISOString()));
    },

    async telefono() {
      const p = await apri('telefono', { contesto: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, dati: { coda_carte: [{ owner_id: IO.id, nome: 'Uno', stato: 'completato', creato_il: new Date().toISOString(), destinazione: 'collezione' }] } }), { pg } = p;
      await p.campo(0).fill('Mew');
      await p.campo(1).click();
      const aperte = () => pg.evaluate(() => insRighe().map(tr => tr.classList.contains('aperta')));
      p.uguali('si vede aperta solo la riga in cui lavori', await aperte(), [false, true]);
      await p.riga(0).getByLabel('Apri o chiudi la riga').click();
      const toccata = await aperte();
      await p.riga(0).getByLabel('Apri o chiudi la riga').click();
      p.uguali('la freccia la apre e la chiude', [toccata, await aperte()], [[true, false], [false, false]]);
      await pg.waitForSelector('#insUltimoTel button');
      const lista = () => p.vede('#insUltimoTel .ins-ultimo-lista');
      const stati = [[await pg.locator('#insUltimoTel button').innerText(), await lista()]];
      await pg.locator('#insUltimoTel button').click();
      stati.push([await pg.locator('#insUltimoTel button').innerText(), await lista()]);
      await pg.evaluate(() => insAggiornaPagina());
      stati.push([await pg.locator('#insUltimoTel button').innerText(), await lista()]);
      p.uguali('«Ultimo invio» si apre, e dopo un aggiornamento resta aperto e lo dice', stati, [['Mostra ▾', false], ['Nascondi ▴', true], ['Nascondi ▴', true]]);
    },

    async notifica() {
      const p = await apri('dalla notifica', { dati: { correzioni_manuali_carte: [PROBLEMA] }, risposte: { correzioni_manuali_carte: async () => { await new Promise(ok => setTimeout(ok, 700)); return [PROBLEMA]; } }, contesto: { viewport: { width: 1100, height: 520 } } }), { pg } = p;
      // intanto finisce la lettura dell'apertura di prima, con la pagina chiusa
      await pg.evaluate(async () => {
        chiudiDettaglioWidget();
        document.activeElement.blur();
        const apri = apriDettaglioWidget;
        apriDettaglioWidget = async (...a) => { await _correzioniRileggi(); apriDettaglioWidget = apri; document.getElementById('pannelloCarteProblemi').style.display = 'none'; return apri(...a); };
        await apriCarteDaSistemare();
      });
      const inVista = await pg.waitForFunction(() => { const r = document.getElementById('pannelloCarteProblemi').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.top < innerHeight - 60; }).then(() => true, () => false);
      p.ok('con la rete lenta si arriva lo stesso all\'elenco', inVista, await pg.evaluate(() => document.getElementById('pannelloCarteProblemi').getBoundingClientRect().top));
      p.uguali('e il cursore non lo riporta in cima', await pg.evaluate(() => document.activeElement.closest('#entryTableBody') === null), true);
      await pg.evaluate(async () => { chiudiDettaglioWidget(); await apriDettaglioWidget('inserimento', null); });
      p.uguali('la volta dopo si parte di nuovo dal primo campo', await pg.waitForFunction(() => document.activeElement.closest('#entryTableBody')).then(() => true, () => false), true);
    },

    async chiusura() {
      const p = await apri('chiudendo'), { pg } = p;
      const chiede = () => pg.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
      const risposte = [await chiede()];
      await p.campo(0).fill('Mew');
      risposte.push(await chiede());
      await pg.evaluate(() => chiudiDettaglioWidget());
      risposte.push(await chiede());
      await p.pg.evaluate(() => { paginaInPartenza = true; });
      risposte.push(await chiede());
      p.uguali('la conferma c\'è solo con una riga scritta, e mai quando è il sito a ricaricarsi', risposte, [false, true, true, false]);
    },

    async trova() {
      const file = { 'indice.bin.gz': indice().dati, 'specie.json': JSON.stringify(SPECIE), 'espansioni.json': JSON.stringify(ESPANSIONI) };
      const p = await apri('trova la carta', { prepara: (cx) => cx.route('**/ricerca/*', (r) => {
        const corpo = file[new URL(r.request().url()).pathname.split('/').pop()];
        return corpo ? r.fulfill({ body: corpo }) : r.fulfill({ status: 404 });
      }) }), { pg } = p;
      await pg.evaluate(() => selApriIndovino({ testo: 'mew', lingua: 'IT' }));
      const pagina = await (await pg.waitForSelector('#selAkPagina', { state: 'attached' })).contentFrame();
      await pagina.waitForFunction(() => AK.state === 'ready' && SETS.length);
      const aperta = () => pg.evaluate(() => !!document.getElementById('selAkPagina'));
      for (const [cosa, pulsante, menu] of [['dei simboli', '.spot', '#stampmenu'], ['delle espansioni', '#setpick', '#setmenu']]) {
        await pagina.evaluate((s) => document.querySelector(s).click(), pulsante);
        await pagina.waitForSelector(menu, { state: 'visible' });
        await pg.keyboard.press('Escape');
        p.uguali(`Esc chiude il menu ${cosa}, non la finestra`, [await pagina.evaluate((m) => document.querySelector(m).hidden, menu).catch(() => 'finestra chiusa'), await aperta()], [true, true]);
      }
      await pg.keyboard.press('Escape');
      p.uguali('poi Esc chiude la finestra', await pg.waitForFunction(() => !document.getElementById('selAkPagina')).then(() => true, () => false), true);
    },

    async segnalazione() {
      const p = await apri('segnalazione', { guaste: ['segnalazioni_bug'], finti: "Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copiato = t; } } });" }), { pg } = p;
      await pg.evaluate(() => apriDettaglioWidget('impostazioni', null));
      const scrivi = () => pg.evaluate(async () => { document.getElementById('bugDescrizione').value = 'non va'; __avvisi.length = 0; await segnalaCaterpie(); return [document.getElementById('bugDescrizione').value, __avvisi[0]?.split('.')[0], /non va/.test(window.__copiato || '')]; });
      p.uguali('se non parte il testo resta, e si trova anche copiato', await scrivi(), ['non va', 'Segnalazione non salvata: controlla la connessione', true]);
      p.guaste.delete('segnalazioni_bug');
      p.uguali('se parte si svuota', (await scrivi()).slice(0, 2), ['', 'Caterpie catturato! Grazie della segnalazione, l\'admin la vedrà a breve']);
    },
  };
  const scelte = process.argv.slice(2);
  await Promise.all(Object.entries(PROVE).filter(([n]) => !scelte.length || scelte.includes(n))
    .map(([nome, fai]) => fai().catch((e) => esiti.push([`${nome}: la prova arriva in fondo`, false, String(e.stack || e).split('\n').slice(0, 4)]))));
  esiti.forEach((e) => controlla(...e));
  uguale('nessun errore nella pagina', tutti.flatMap(s => s.errori), []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });
