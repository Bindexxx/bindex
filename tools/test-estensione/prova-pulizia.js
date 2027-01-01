// Pulizia (dalla 5.47, Fase 9 del piano):
// 1) nessuna funzione o costante di primo livello mai usata (stessa analisi di codice-morto.js);
// 2) niente codice per pagine e ordini che non esistono più: azioni dell'adapter delle vecchie
//    pagine, APRI_URL_WORKER_TAB, ordini 'aggiungi_carte'/'aggiungi_wishlist', audio keep-alive,
//    prova "a secco", bulkSessione, User-Agent finto;
// 3) un solo modo di leggere le pagine di Cardmarket (dalla 5.89: _leggiInScheda e leggiPaginaShared), nessun nome
//    dichiarato in due file che girano insieme, e le frasi dell'errore 1015 da RATE_LIMIT_MARKERS (shared.js);
// 4) il riconoscimento della verifica di Cloudflare gira davvero in una pagina: sì/no.
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const walk = require('acorn-walk');
const vm = require('vm');
const { JSDOM } = require('jsdom');
const { caricaBackground } = require('./lib/carica-background');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const EXT = cartellaEstensione();
const leggi = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');

(async () => {
  const manifest = JSON.parse(leggi('manifest.json'));
  const [maj, min] = manifest.version.split('.').map(Number);
  if (maj < 5 || (maj === 5 && min < 47)) { console.log(`Versione ${manifest.version}: prove dalla 5.47, saltate.`); process.exit(0); }

  // ── 1) codice mai usato ──
  const files = fs.readdirSync(EXT).filter(f => f.endsWith('.js') && !['supabase.bundle.js', 'avviso_audio.js'].includes(f));
  const html = fs.readdirSync(EXT).filter(f => f.endsWith('.html')).map(leggi).join('\n');
  const dichiarate = []; const usi = {};
  for (const f of files) {
    const ast = acorn.parse(leggi(f), { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowHashBang: true });
    for (const n of ast.body) {
      if (n.type === 'FunctionDeclaration') dichiarate.push(`${f}:${n.id.name}`);
      if (n.type === 'VariableDeclaration') n.declarations.forEach(d => d.id.type === 'Identifier' && dichiarate.push(`${f}:${d.id.name}`));
    }
    walk.full(ast, (n) => {
      if (n.type === 'Identifier') usi[n.name] = (usi[n.name] || 0) + 1;
      if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') usi[n.property.name] = (usi[n.property.name] || 0) + 1;
    });
  }
  const morti = dichiarate.filter(d => { const nome = d.split(':')[1]; return (usi[nome] || 0) <= 1 && !html.includes(nome); });
  uguale('nessuna funzione o costante mai usata', morti, []);

  // ── 2) niente codice per cose che non esistono più ──
  const bg = leggi('background.js');
  const adapter = leggi('supabase_adapter.js');
  const tutto = files.map(leggi).join('\n');
  const azioniMorte = ['leggiWishlist', 'eliminaWishlistRiga', 'aggiornaPrezzoWishlistRiga', 'spostaWishlistInCollezione', 'svuotaRiga',
    'leggiAnteprima', 'aggiornaLocationRiga', 'aggiornaQty', 'cerca', 'cercaBulk', 'rinominaLocationTab', 'eliminaLocationTab', 'aggiornaUrlRigaSealed'];
  const { ctx } = caricaBackground({ version: manifest.version });
  const azioni = vm.runInContext("['aggiungi', ...Object.keys(LETTURE_SUPABASE), ...Object.keys(SCRITTURE_SUPABASE)]", ctx);
  uguale('adapter: tolte le azioni delle vecchie pagine', azioniMorte.filter(a => azioni.includes(a)), []);
  // Ogni azione rimasta ha almeno una chiamata fuori dall'adapter.
  const altri = files.filter(f => f !== 'supabase_adapter.js').map(leggi).join('\n');
  uguale('adapter: ogni azione rimasta è chiamata', azioni.filter(a => !new RegExp(`['"\`]${a}['"\`]`).test(altri)), []);
  controlla('niente APRI_URL_WORKER_TAB', !bg.includes("message.type === 'APRI_URL_WORKER_TAB'"));
  controlla("niente rami per gli ordini 'aggiungi_carte'/'aggiungi_wishlist'", !/ordine\.tipo === 'aggiungi_(carte|wishlist)'/.test(bg));
  controlla('niente audio keep-alive', !/AudioKeepAlive\s*\(/.test(tutto));
  controlla('niente prova "a secco" nel controllo prezzi', !/isDry/.test(leggi('popup.js')));
  controlla('niente bulkSessione scritta e mai letta', !/['"]bulkSessione['"]|bulkSessione:/.test(tutto));
  controlla('niente User-Agent finto nelle letture senza scheda', !/'User-Agent'/.test(bg));

  // ── 3) una sola copia ──
  // la scheda nascosta dell'elenco sealed e quella dell'accesso fanno altro: tutte le letture di carte e prodotti passano da _leggiInScheda
  const leggonoOfferte = files.filter(f => /querySelector(?:All)?\('\.article-row'\)/.test(leggi(f)));
  uguale('offerte della pagina: si leggono in un posto solo', leggonoOfferte, ['shared.js']);
  uguale('letture in una scheda: una sola funzione', (bg.match(/=> leggiPaginaShared\(/g) || []).length, 1);
  // due funzioni con lo stesso nome in due file della stessa pagina: vale l'ultima, e correggere l'altra non serve a niente
  const scriptDi = (f) => [...leggi(f).matchAll(/<script[^>]*src="([^"]+\.js)"/g)].map(m => m[1]);
  const insieme = { 'service worker': ['shared.js', 'supabase_adapter.js', 'background.js'], 'scheda di Cardmarket': ['shared.js', 'content.js'] };
  fs.readdirSync(EXT).filter(f => f.endsWith('.html')).forEach(f => { insieme[f] = scriptDi(f); });
  const doppie = Object.entries(insieme).flatMap(([dove, qui]) => {
    const nomi = dichiarate.filter(d => qui.includes(d.split(':')[0])).map(d => d.split(':')[1]);
    return nomi.filter((n, i) => nomi.indexOf(n) !== i).map(n => `${dove}: ${n}`);
  });
  uguale('nessun nome dichiarato due volte nella stessa pagina', doppie, []);
  controlla("errore 1015: frasi da RATE_LIMIT_MARKERS, mai scritte a mano", files.filter(f => /includes\('error 1015'\)/.test(leggi(f))).length === 0);

  // ── 4) che cosa impedisce di leggere la pagina, in una pagina vera ──
  const blocco = (htmlPagina) => {
    const { window: w } = new JSDOM(htmlPagina, { runScripts: 'outside-only' });
    Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
    w.eval(leggi('shared.js'));
    return w.bloccoPaginaShared();
  };
  uguale('pagina della verifica di Cloudflare', blocco('<html><head><title>Just a moment...</title></head><body><div id="challenge-running"></div></body></html>'), 'cloudflare');
  uguale('solo il riquadro di Cloudflare, senza carta né offerte: verifica', blocco('<html><head><title>Cardmarket</title></head><body><div class="cf-turnstile"></div></body></html>'), 'cloudflare');
  uguale('pagina della carta con offerte: niente', blocco('<html><head><title>Pikachu | Cardmarket</title></head><body><h1>Pikachu (PAF 85)</h1><div class="article-row"></div></body></html>'), null);
  uguale('riquadro di Cloudflare sulla pagina della carta (h1 con il codice): niente', blocco('<html><head><title>Carta | Cardmarket</title></head><body><h1>Pikachu (PAF 85)</h1><div class="cf-turnstile"></div></body></html>'), null);
  uguale('Error 1015', blocco('<html><head><title>Access denied</title></head><body><h1>Error 1015</h1><p>You are being rate limited</p></body></html>'), 'rate-limit');

  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });
