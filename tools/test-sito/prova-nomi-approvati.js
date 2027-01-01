// I nomi scelti alla creazione gli altri li leggono solo dopo l'approvazione (sql/213, 31/12/2026).
// Coi file veri: cosa legge il proprietario nelle impostazioni del binder, l'avviso quando lo rende pubblico, la riga nel
// pannello Condividi; poi binder-pubblico.html e scaffali-pubblico.html in Chromium quando il DB non dà il nome.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const U = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-0000000000b1';

async function provaProprietario() {
  const elementi = {}, avvisi = [], richieste = [], scritture = [];
  const elemento = (id) => (elementi[id] = elementi[id] || { style: {}, innerHTML: '', textContent: '', value: '', classList: { add() {}, remove() {}, toggle() {} } });
  const c = vm.createContext({
    console, URL, window: { location: { href: 'https://prova.local/index.html' }, addEventListener() {} }, navigator: {},
    document: { getElementById: elemento, addEventListener() {}, querySelectorAll: () => [] },
    authGetUserId: async () => U, mostraAvviso: (t) => avvisi.push(t), avvisoBreve: (t) => avvisi.push(t),
    creaRichiestaPendente: async (u, tipo, dati) => { richieste.push([tipo, dati.nome_proposto]); return { error: null }; },
    richiestePendentiConta: async (u, tipo, dati) => ({ count: richieste.filter(r => r[1] === dati.nome_proposto).length }),
    valoreDi: () => 0, escapeHtml: (t) => String(t).replace(/</g, '&lt;'), escapeJsAttr: (t) => t, CATALOGO_WIDGET: {}, QRCode: function () {}, missioniQrGeneratoRegistra: async () => {},
    supabaseClient: { from: () => { let nuovo; const q = { update: (x) => { nuovo = x; scritture.push(x); return q; }, eq: () => q, select: () => q, then: (ok) => ok({ data: [nuovo], error: null }) }; return q; } },
  });
  for (const f of ['data/binder.repository.js', 'data/scaffali.repository.js', 'state/binder.state.js', 'ui/binder.ui.js', 'ui/binder-design.ui.js', 'ui/widget-condividi.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), c, { filename: f });
  const stato = async (b) => {
    c.b = { id: B, tipo: 'location', nome: 'Album <1>', nome_stato: 'approved', stato_pubblicazione: 'privato', ...b };
    vm.runInContext('_bindersElenco = [b]; _binderAttivo = b.id;', c);
    await c.caricaNomeBinderAttivoStato();
    return elemento('binderNomeStato').innerHTML.replace(/<\/?span[^>]*>/g, '');
  };

  uguale('nome approvato', await stato({}), '✅ Nome attuale approvato');
  uguale('prima dello script (colonna che non c\'è): come sempre', await stato({ nome_da_approvare: undefined }), '✅ Nome attuale approvato');
  controlla('privato e mai approvato: lo vede solo il proprietario', /lo vedi solo tu/.test(await stato({ nome_da_approvare: true })));
  controlla('pubblico e mai approvato: gli altri leggono "Binder"', /attesa di un admin.*legge "Binder"/.test(await stato({ nome_da_approvare: true, stato_pubblicazione: 'pubblico' })));
  controlla('rinomina di un nome approvato: resta visibile quello di prima', /"Nuovo" in revisione.*resta visibile "Album &lt;1>"/.test(await stato({ nome_stato: 'pending', nome_proposto: 'Nuovo' })));
  controlla('rinomina di un nome mai approvato: gli altri leggono "Binder"', /"Nuovo" in revisione.*legge "Binder"/.test(await stato({ nome_da_approvare: true, nome_stato: 'pending', nome_proposto: 'Nuovo' })));
  uguale('un nome in revisione di cui nessun admin sa niente: parte la richiesta, una volta sola', richieste.splice(0), [['binder_nome', 'Nuovo']]);
  controlla('rifiutato: motivo e cosa leggono gli altri', /rifiutata — Non consentito\. Chi apre il link legge "Binder"/.test(await stato({ nome_da_approvare: true, nome_stato: 'rejected', nome_admin_note: 'Non consentito' })));

  await stato({ nome_da_approvare: true });
  await c.impostaPubblicazioneBinderAttivo(true);
  uguale('lo rende pubblico: un avviso solo, con cosa leggono gli altri', avvisi, ['Nome in attesa di un admin: per ora chi apre il link legge "Binder".']);
  controlla('e le impostazioni lo dicono subito', /In attesa di un admin/.test(elemento('binderNomeStato').innerHTML));
  avvisi.length = 0;
  await stato({}); await c.impostaPubblicazioneBinderAttivo(true);
  uguale('nome già approvato: nessun avviso', avvisi, []);

  await stato({ nome_da_approvare: true }); elemento('binderNomeInput').value = 'Album <1>'; await c.proponiNomeBinderAttivo();
  uguale('può chiedere prima l\'approvazione del nome che ha già', richieste, [['binder_nome', 'Album <1>']]);
  await stato({}); elemento('binderNomeInput').value = 'Album <1>'; await c.proponiNomeBinderAttivo();
  uguale('se è già approvato no', richieste.length, 1);

  c._linkCondivisioneWidget = () => 'https://prova.local/x'; c._condividiDisegnaQr = () => {}; c._condividiCoverHtml = () => ''; c._condividiEPC = () => true;
  const pannello = async (extra) => {
    const dest = { innerHTML: '', querySelector: () => ({}) };
    await c._condividiRenderDettaglio({ key: 'k', kind: 'scaffale', id: B, tipo: 'libero', nome: 'X', pubblico: true, nomeNonVisto: c._nomeNonVisto(extra, 'scaffale') }, dest, false, false);
    return dest.innerHTML;
  };
  controlla('Condividi: lo scaffale con un nome mai approvato lo dice', /Nome in attesa di un admin<\/b><span>per ora chi apre il link legge "Scaffale"/.test(await pannello({ nome_da_approvare: true })));
  controlla('Condividi: con un nome approvato no', !/admin/.test(await pannello({})));
  // Lo scambio si chiede solo dal binder e dallo scaffale «Scambio» (31/12/2026): prima lo prometteva per tutti.
  uguale('Condividi: dice cosa può fare chi apre il link', [['binder', 'extra'], ['binder', 'scambio'], ['binder', 'wishlist'], ['scaffale', 'libero'], ['scaffale', 'scambio']].map(([kind, tipo]) => c._condividiCosaVede({ kind, tipo }).replace('chi apre il link ', '')),
    ['lo sfoglia come un libro', 'lo sfoglia come un libro e può chiederti uno scambio', 'vede le carte che cerchi e segna quelle che può procurarti', 'vede i prodotti', 'vede i prodotti e può chiederti uno scambio']);
  controlla('e lo si legge nel pannello', /cd-det-sotto">[^<]* · chi apre il link vede i prodotti<\/div>/.test(await pannello({})));
}

async function provaPagina(browser, pagina, parametro, id) {
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('supabase.co')) {
      const info = /_info$/.test(url.pathname);
      return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(info ? [{ nome: null, tipo: 'location', location_valore: null, layout: '3x3', colore: null, owner_id: U, nickname: 'Ash' }] : []) });
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  await pg.goto(`http://prova.local/${pagina}?${parametro}=${B}`);
  await pg.waitForFunction(() => /Ash/.test(document.body.textContent), null, { timeout: 10000 }).catch(() => {});
  const visto = await pg.evaluate((x) => [document.title, document.getElementById(x).textContent], id);
  await contesto.close();
  return visto;
}

(async () => {
  await provaProprietario();
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  uguale('chi apre il link di un binder con un nome non approvato', await provaPagina(browser, 'binder-pubblico.html', 'binder', 'titoloBinder'), ['Bindex — Binder', 'Binder']);
  uguale('e di uno scaffale', await provaPagina(browser, 'scaffali-pubblico.html', 'scaffale', 'titoloScaffale'), ['Bindex — Scaffale', 'Scaffale']);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });
