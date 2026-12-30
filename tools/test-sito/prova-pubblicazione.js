// Sito pronto da pubblicare (31/12/2026): tools/versiona_file.py vero, poi index.html in Chromium.
//   - ogni pagina elenca in testa tutti i suoi script, con lo stesso ?v=, tranne quelli da caricare dopo;
//   - gli script si scaricano insieme e non uno alla volta: con la CSP in un <meta> Chrome da solo non lo fa;
//   - una scheda rimasta aperta si accorge che è uscita una versione nuova, e "Ricarica" la porta su quella.
// Servono python3 e Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const ATTESA_MS = 20;

(async () => {
  const uscita = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bindex-sito-')), '_site');
  execFileSync('python3', [path.join(__dirname, '..', 'versiona_file.py'), uscita]);

  const versione = /const VERSIONE = '([0-9a-f]+)'/.exec(fs.readFileSync(path.join(uscita, 'sw.js'), 'utf8'))[1];
  for (const nome of fs.readdirSync(uscita).filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(uscita, nome), 'utf8');
    const [testa] = html.split('</head>');
    const elencati = [...testa.matchAll(/<link rel="preload" as="script" href="([^"]+)">/g)].map(m => m[1]);
    const script = [...html.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"/g)].filter(m => !m[1].includes('type="dopo/')).map(m => m[2]);
    uguale(`${nome}: in testa ci sono tutti i suoi ${script.length} script, con la versione`, elencati, script.filter(s => s.includes('?v=')));
    controlla(`${nome}: ogni script del sito ha la versione`, script.every(s => s.includes('?v=')), script.filter(s => !s.includes('?v=')));
    controlla(`${nome}: porta la stessa versione di sw.js`, testa.includes(`<meta name="versione-sito" content="${versione}">`));
  }

  let inCorso = 0, massimo = 0;
  const s = http.createServer((q, r) => {
    const f = path.join(uscita, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(uscita) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    const script = f.endsWith('.js');
    if (script) massimo = Math.max(massimo, ++inCorso);
    setTimeout(() => {
      if (script) inCorso--;
      r.writeHead(200, { 'Content-Type': TIPI[path.extname(f)] || 'application/octet-stream' });
      r.end(fs.readFileSync(f));
    }, ATTESA_MS);
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${s.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  await contesto.route((url) => url.origin !== base, (r) => r.abort());
  const pg = await contesto.newPage();
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
  // 6 = connessioni che Chrome apre verso un server HTTP/1.1; uno alla volta sarebbe 1.
  controlla('index.html: gli script si scaricano insieme', massimo >= 5, `al massimo ${massimo} insieme`);
  uguale('index.html: nessun errore JavaScript', errori, []);

  // Con il service worker, che la pagina accende solo su localhost: la scheda si apre, poi il sito cambia.
  const daPc = await browser.newContext({ serviceWorkers: 'allow' });
  await daPc.route((url) => url.hostname !== 'localhost', (r) => r.abort());
  const scheda = await daPc.newPage();
  await scheda.goto(base.replace('127.0.0.1', 'localhost') + '/index.html', { waitUntil: 'load' });
  await scheda.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await scheda.reload({ waitUntil: 'load' });
  const torna = () => scheda.evaluate(async () => {
    _versioneControllataIl = 0;
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((ok) => setTimeout(ok, 500));
    return { avvisi: document.querySelectorAll('.avviso-fisso[data-id="versione"]').length, seconda: !!window.seconda, sw: !!navigator.serviceWorker.controller };
  });
  uguale('scheda aperta, niente di nuovo: nessun avviso', await torna(), { avvisi: 0, seconda: false, sw: true });
  for (const nome of ['sw.js', 'index.html']) {
    const f = path.join(uscita, nome);
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll(versione, 'aaaaaaaaaaaa').replace('</head>', '<script>window.seconda = true;</script></head>'));
  }
  uguale('…esce una versione nuova: avviso, e la pagina resta com’è', await torna(), { avvisi: 1, seconda: false, sw: true });
  uguale('…l’avviso non si ripete', (await torna()).avvisi, 1);
  // qui non si è entrati: il pannello d'ingresso sta sopra l'avviso, quindi niente clic del mouse
  await Promise.all([scheda.waitForEvent('load'), scheda.evaluate(() => document.querySelector('.avviso-fisso[data-id="versione"] .avviso-azione').click())]);
  uguale('…"Ricarica" porta alla versione nuova', await torna(), { avvisi: 0, seconda: true, sw: true });
  await browser.close();
  s.close();
  fs.rmSync(path.dirname(uscita), { recursive: true });
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });
