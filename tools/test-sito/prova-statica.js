// Prove senza browser, pagina per pagina, sugli script nell'ordine di caricamento vero:
// 1) ogni <script src> locale esiste e si legge (sintassi);
// 2) nessun nome dichiarato due volte tra script della stessa pagina che bloccherebbe la pagina
//    (let/const/class con qualunque altro nome uguale di primo livello) e nessuna funzione
//    di primo livello ridefinita da un altro script (la seconda vincerebbe in silenzio);
// 3) supabaseClient usato solo in config/ e data/ (regola del progetto);
// 4) le funzioni chiamate negli attributi on…="…" (nell'HTML e nei testi generati dagli script)
//    esistono tra quelle di primo livello della pagina;
// 5) il vecchio nome "CardSync" in nessun testo delle pagine, degli script e dell'app installata
//    (25/12/2026): si chiama Bindex. Resta solo dove si dice di cercare l'estensione in Chrome, che nel
//    manifest ha ancora quel nome.
// 6) un messaggio d'errore dentro l'HTML passa sempre da escapeHtml() (31/12/2026): può contenere testo di altri.
// 7) il testo tra apici dentro un on…="f('…')" passa da escapeJsAttr(), non da escapeHtml() che lascia gli apici.
// 8) niente codice che non serve più (31/12/2026): ogni script del sito è caricato da una pagina, ogni funzione o
//    costante di primo livello è usata da qualche parte, ogni immagine di assets/ è citata.
// 9) i link che si condividono hanno titolo, descrizione e immagine per WhatsApp e simili (31/12/2026), e le pagine
//    che si aprono solo con un link non finiscono nei motori di ricerca.
// 10) tutto quello che si clicca si raggiunge anche dalla tastiera, i pulsanti con la sola icona e i campi hanno
//     un nome per chi usa un lettore di schermo (31/12/2026). Come si comporta lo prova prova-tastiera.js.
// 11) admin.html e le pagine che si aprono con un link non hanno codice nell'HTML: la CSP esegue solo i file del sito
//     (31/12/2026). Al suo posto data-clic, data-cambia e data-scrivi (utils/azioni.js), con un nome che esiste.
// 12) ogni var(--nome) usata in una pagina è definita in quella pagina: se manca non c'è nessun errore, il colore
//     non si vede e basta (1/1/2027).
// 13) ogni nome che uno script usa esiste: è di uno script della stessa pagina, o del browser (2/1/2027). Uno script di
//     più pagine può chiedere prima con typeof, ma il nome deve esserci almeno in una.
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const walk = require('acorn-walk');
const { RADICE, PAGINE, scriptDi } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const opz = { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true };
const BROWSER = new Set(['alert', 'confirm', 'prompt', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'parseInt', 'parseFloat', 'Number', 'String', 'Boolean', 'encodeURIComponent', 'decodeURIComponent', 'fetch', 'open',
  'requestAnimationFrame', 'event', 'history', 'location', 'print', 'scrollTo', 'close']);

function dichiarazioni(ast) {
  const lessicali = [], funzioni = [], variabili = [];
  for (const n of ast.body) {
    if (n.type === 'FunctionDeclaration' && n.id) funzioni.push(n.id.name);
    if (n.type === 'ClassDeclaration' && n.id) lessicali.push(n.id.name);
    if (n.type === 'VariableDeclaration') {
      for (const d of n.declarations) if (d.id.type === 'Identifier') (n.kind === 'var' ? variabili : lessicali).push(d.id.name);
    }
  }
  return { lessicali, funzioni, variabili };
}

// Assegnazioni window.nome = … (funzioni messe a disposizione degli attributi on…).
function suWindow(ast) {
  const nomi = [];
  walk.simple(ast, {
    AssignmentExpression(n) {
      const s = n.left;
      if (s.type === 'MemberExpression' && !s.computed && s.object.type === 'Identifier' && s.object.name === 'window') nomi.push(s.property.name);
    },
  });
  return nomi;
}

// Testi degli attributi on…="…" trovati in una stringa (HTML o template di uno script).
function gestori(testo) {
  return [...testo.matchAll(/\son[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)'|\\"([^"\\]*)\\")/g)].map(m => m[1] ?? m[2] ?? m[3]);
}

// Funzioni chiamate per nome in un gestore (le chiamate su oggetti, a.b(), non contano).
function chiamate(codice) {
  const pulito = codice.replace(/\$\{[^}]*\}/g, '0'); // pezzi ${…} dei template
  let ast;
  try { ast = acorn.parse(pulito, opz); } catch (_) { return null; }
  const nomi = [];
  walk.simple(ast, { CallExpression(n) { if (n.callee.type === 'Identifier') nomi.push(n.callee.name); } });
  return nomi;
}

// "CardSync" e "CARDSYNC" da soli; non i nomi interni (CARDSYNC_GET_VERSION, cardsyncTema, .cardsync-motivo-tema)
const VECCHIO_NOME = /CardSync|CARDSYNC(?![A-Z_])/;
const vecchioNome = (testo) => VECCHIO_NOME.test(testo.replace('Trova "CardSync Pro"', ''));

// Righe dove un .message finisce così com'è in un testo che contiene HTML.
function messaggiNudi(ast) {
  const righe = new Set();
  const nudo = (n) => !!n && (n.type === 'MemberExpression' ? !n.computed && n.property.name === 'message'
    : n.type === 'LogicalExpression' ? nudo(n.left) || nudo(n.right)
    : n.type === 'ConditionalExpression' ? nudo(n.consequent) || nudo(n.alternate) : false);
  const pezzi = (n) => n.type === 'BinaryExpression' && n.operator === '+' ? [...pezzi(n.left), ...pezzi(n.right)] : [n];
  const guarda = (testo, parti) => { if (/<[a-z/]/i.test(testo)) parti.filter(nudo).forEach(p => righe.add(p.loc.start.line)); };
  walk.simple(ast, {
    TemplateLiteral(n) { guarda(n.quasis.map(q => q.value.raw).join(' '), n.expressions); },
    BinaryExpression(n) { const p = pezzi(n); guarda(p.map(x => typeof x.value === 'string' ? x.value : '').join(' '), p); },
  });
  return [...righe];
}

// I nomi che uno script dichiara, a qualunque livello, quelli che usa e quelli di cui chiede il typeof, con la riga.
function nomiDi(ast) {
  const dichiarati = new Set(), usati = new Map(), chiesti = new Map();
  const legati = (m) => !m ? [] : m.type === 'Identifier' ? [m.name] : m.type === 'ObjectPattern' ? m.properties.flatMap(p => legati(p.value || p.argument))
    : m.type === 'ArrayPattern' ? m.elements.flatMap(legati) : legati(m.left || m.argument);
  walk.full(ast, (n) => {
    const nuovi = n.type === 'VariableDeclarator' ? legati(n.id) : n.type === 'CatchClause' ? legati(n.param) : /Function|^Class/.test(n.type) ? [...legati(n.id), ...(n.params || []).flatMap(legati)] : [];
    nuovi.forEach(x => dichiarati.add(x));
  });
  suWindow(ast).forEach(x => dichiarati.add(x));
  walk.fullAncestor(ast, (n, _, sopra) => {
    if (n.type !== 'Identifier') return;
    const dove = sopra[sopra.length - 2].operator === 'typeof' ? chiesti : usati;
    if (!dove.has(n.name)) dove.set(n.name, n.loc.start.line);
  });
  return { dichiarati, usati, chiesti };
}
// Oltre a quelli che conosce anche Node; gli ultimi tre sono delle librerie in vendor/.
const DEL_BROWSER = new Set(`Audio CSS HTMLCanvasElement HTMLImageElement Image KeyboardEvent MouseEvent MutationObserver Option ResizeObserver alert caches
  cancelAnimationFrame chrome createImageBitmap document getComputedStyle history innerHeight localStorage location matchMedia navigator requestAnimationFrame
  requestIdleCallback screen sessionStorage window Chart QRCode supabase`.split(/\s+/));

const SENZA_CODICE = ['admin.html', 'binder-pubblico.html', 'scaffali-pubblico.html', 'wishlist.html', 'sealed.html'];
const azioniUsate = new Set(), azioniRegistrate = new Set();     // in tutto il sito

// Le var(--nome) usate in questi testi e mai definite: né nello stile né da uno script con setProperty.
function variabiliIgnote(testi) {
  const nomi = (segno) => testi.flatMap(t => [...t.matchAll(segno)].map(m => m[1]));
  const definite = new Set([...nomi(/(--[\w-]+)['"`]?\s*:/g), ...nomi(/setProperty\(\s*['"`](--[\w-]+)/g)]);
  return [...new Set(nomi(/var\(\s*(--[\w-]+)/g))].filter(v => !definite.has(v));
}

// Argomenti tra apici protetti solo con escapeHtml(): on…="f('${escapeHtml(x)}')".
const APICI_NUDI = /\son[a-z]+="[^"\n]*'\$\{\s*escapeHtml\(/;

for (const pagina of PAGINE) {
  const script = scriptDi(pagina);
  const mancanti = script.filter(s => s.tipo === 'file' && !s.esiste).map(s => s.nome);
  uguale(`${pagina}: tutti gli script esistono`, mancanti, []);

  const errori = [];
  const perNome = new Map(); // nome → [{ script, tipo }]
  const globali = new Set();
  const usiClient = [];
  const stringhe = [], tutte = [];
  const registrate = new Set(['niente']);     // l'unica già pronta in utils/azioni.js
  const vecchi = [];
  const nudi = [], apici = [];
  for (const s of script) {
    if (!s.esiste && s.tipo === 'file') continue;
    let ast;
    try { ast = acorn.parse(s.testo, { ...opz, locations: true }); } catch (e) { errori.push(`${s.nome}: ${e.message}`); continue; }
    if (s.vendor) continue;
    messaggiNudi(ast).forEach(r => nudi.push(`${s.nome}:${r}`));
    s.testo.split('\n').forEach((r, i) => { if (APICI_NUDI.test(r)) apici.push(`${s.nome}:${i + 1}`); });
    const d = dichiarazioni(ast);
    for (const [tipo, lista] of [['lessicale', d.lessicali], ['funzione', d.funzioni], ['var', d.variabili]]) {
      for (const nome of lista) {
        if (!perNome.has(nome)) perNome.set(nome, []);
        perNome.get(nome).push({ script: s.nome, tipo });
        globali.add(nome);
      }
    }
    suWindow(ast).forEach(n => globali.add(n));
    const ammesso = s.tipo === 'file' && (s.file.startsWith('data/') || s.file.startsWith('config/'));
    if (!ammesso) {
      walk.full(ast, (n) => { if (n.type === 'Identifier' && n.name === 'supabaseClient') usiClient.push(`${s.nome}:${n.loc.start.line}`); });
    }
    const testo = (n, t) => {
      tutte.push(t);
      if (/\son[a-z]+\s*=/.test(t)) stringhe.push({ script: s.nome, testo: t });
      if (vecchioNome(t)) vecchi.push(`${s.nome}:${n.loc.start.line}`);
    };
    walk.simple(ast, {
      Literal(n) { if (typeof n.value === 'string') testo(n, n.value); },
      TemplateLiteral(n) { testo(n, n.quasis.map(q => q.value.raw).join('${0}')); },
      CallExpression(n) { if (n.callee.name === 'registraAzioni') for (const p of n.arguments[0].properties) registrate.add(p.key.name); },
      // elemento.dataset.clic = 'nome'
      AssignmentExpression(n) { if (n.left.object?.property?.name === 'dataset' && /^(clic|cambia|scrivi)$/.test(n.left.property.name)) tutte.push(`data-clic="${n.right.value}"`); },
    });
  }
  uguale(`${pagina}: tutti gli script si leggono (sintassi)`, errori, []);

  const doppi = [];
  for (const [nome, dove] of perNome) {
    if (dove.length < 2) continue;
    const script = new Set(dove.map(d => d.script));
    if (script.size < 2) continue; // dentro lo stesso file ci pensa il controllo di sintassi
    if (dove.some(d => d.tipo === 'lessicale')) doppi.push(`${nome} (blocca la pagina): ${[...script].join(', ')}`);
    else if (dove.filter(d => d.tipo === 'funzione').length > 1) doppi.push(`${nome} (funzione ridefinita): ${[...script].join(', ')}`);
  }
  uguale(`${pagina}: nessun nome di primo livello dichiarato in due script`, doppi, []);
  uguale(`${pagina}: supabaseClient solo in config/ e data/`, usiClient, []);
  uguale(`${pagina}: i messaggi d'errore dentro l'HTML passano da escapeHtml()`, nudi, []);
  uguale(`${pagina}: gli argomenti tra apici negli on…= passano da escapeJsAttr()`, apici, []);

  const html = fs.readFileSync(path.join(RADICE, pagina), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  if (vecchioNome(html.replace(/<!--[\s\S]*?-->/g, ''))) vecchi.push(pagina);
  uguale(`${pagina}: nessun testo col vecchio nome`, vecchi, []);
  const fonti = [{ script: pagina, testi: gestori(html) }, ...stringhe.map(s => ({ script: s.script, testi: gestori(s.testo) }))];
  const sconosciute = new Set();
  let contati = 0;
  for (const f of fonti) {
    for (const g of f.testi) {
      const nomi = chiamate(g);
      if (!nomi) continue;
      contati++;
      for (const n of nomi) if (!globali.has(n) && !BROWSER.has(n)) sconosciute.add(`${n} (${f.script})`);
    }
  }
  controlla(`${pagina}: le funzioni dei ${contati} attributi on…= esistono`, sconosciute.size === 0, [...sconosciute]);

  const usate = new Set([html, ...tutte].flatMap(t => [...t.matchAll(/data-(?:clic|cambia|scrivi)="([^"]*)"/g)].map(m => m[1])));
  uguale(`${pagina}: le ${usate.size} azioni usate sono registrate`, [...usate].filter(n => !registrate.has(n)), []);
  usate.forEach(n => azioniUsate.add(n)); registrate.forEach(n => azioniRegistrate.add(n));
  if (SENZA_CODICE.includes(pagina)) {
    const regola = (html.match(/script-src ([^;"]+)/) || [])[1];
    uguale(`${pagina}: la CSP esegue solo i file del sito`, regola, "'self'");
    uguale(`${pagina}: nessuno script scritto nella pagina`, script.filter(s => s.tipo !== 'file').length, 0);
    uguale(`${pagina}: nessun attributo on…= nella pagina e nei suoi script`, fonti.flatMap(f => f.testi.map(t => `${f.script}: ${t}`)), []);
  }
}
{
  const letti = new Map();       // script → i suoi nomi
  const pagine = PAGINE.map(pagina => [pagina, scriptDi(pagina).filter(s => s.testo && !s.vendor).map(s => {
    if (!letti.has(s.nome)) letti.set(s.nome, { nome: s.nome, ...nomiDi(acorn.parse(s.testo, { ...opz, locations: true })) });
    return letti.get(s.nome);
  })]);
  const ovunque = new Set([...letti.values()].flatMap(s => [...s.dichiarati]));
  const delBrowser = (n) => n in globalThis || DEL_BROWSER.has(n);
  for (const [pagina, script] of pagine) {
    const qui = new Set(script.flatMap(s => [...s.dichiarati]));
    const spariti = script.flatMap(s => [
      ...[...s.usati].filter(([n]) => !qui.has(n) && !delBrowser(n) && !(s.chiesti.has(n) && ovunque.has(n))),
      ...[...s.chiesti].filter(([n]) => !ovunque.has(n) && !delBrowser(n)),
    ].map(([n, riga]) => `${n} (${s.nome}:${riga})`));
    uguale(`${pagina}: i nomi usati dagli script esistono`, spariti, []);
  }
}
uguale('ogni azione registrata serve a qualcosa', [...azioniRegistrate].filter(n => !azioniUsate.has(n)), []);
// Tastiera, zoom e niente da altri siti (30/12/2026).
for (const pagina of [...PAGINE, 'akinator/index.html']) {
  const html = fs.readFileSync(path.join(RADICE, pagina), 'utf8');
  uguale(`${pagina}: nessun link finto (<a onclick> senza href, irraggiungibile da tastiera)`,
    [...html.matchAll(/<a\b[^>]*\sonclick=[^>]*>/g)].map(m => m[0]).filter(x => !/\shref=/.test(x)), []);
  controlla(`${pagina}: si può ingrandire con le dita`, !/user-scalable=no|maximum-scale=1/.test(html));
  uguale(`${pagina}: script, stili e font solo dal sito`, [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1]), []);
  const regole = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  controlla(`${pagina}: la CSP non consente stili o font da altri siti`, !/(?:style|font|script)-src[^;]*https:/.test(regole));
  const fogli = [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]).filter(f => !/vendor\//.test(f)).map(f => fs.readFileSync(path.join(RADICE, path.dirname(pagina), f), 'utf8'));
  uguale(`${pagina}: i colori e le misure con un nome sono definiti`, variabiliIgnote([html, ...fogli, ...scriptDi(pagina).filter(s => s.tipo === 'file' && !s.vendor).map(s => s.testo)]), []);
}
{
  // Le funzioni server (supabase/functions) scaricano le librerie quando si pubblicano: versione esatta, supabase-js come quella del sito
  const delSito = fs.readdirSync(path.join(RADICE, 'vendor')).map(f => /^supabase-js-(.+)\.js$/.exec(f)).filter(Boolean).map(m => m[1]);
  const vaghe = [], diverse = [];
  for (const cartella of fs.readdirSync(path.join(RADICE, 'supabase/functions'))) {
    const testo = fs.readFileSync(path.join(RADICE, 'supabase/functions', cartella, 'index.ts'), 'utf8');
    for (const [, da] of testo.matchAll(/^\s*(?:import|export)\b[^'"]*['"]([^'"]+)['"]/gm)) {
      if (/^\.{1,2}\//.test(da)) continue;
      const versione = /^(?:npm|jsr):(?:@[^/@]+\/)?[^/@]+@(\d+\.\d+\.\d+)(?:\/|$)/.exec(da);
      if (!versione) vaghe.push(`${cartella}: ${da}`);
      else if (da.includes('@supabase/supabase-js@') && !delSito.includes(versione[1])) diverse.push(`${cartella}: ${da}`);
    }
  }
  uguale('funzioni server: librerie a versione esatta', vaghe, []);
  uguale(`funzioni server: supabase-js uguale a quella del sito (${delSito})`, diverse, []);
}
for (const foglio of ['vendor/font/sito.css', 'vendor/font/ricerca.css']) {
  const css = fs.readFileSync(path.join(RADICE, foglio), 'utf8');
  const file = [...css.matchAll(/url\('([^']+)'\)/g)].map(m => m[1]);
  uguale(`${foglio}: i ${file.length} font ci sono tutti`, file.filter(f => !fs.existsSync(path.join(RADICE, 'vendor/font', f))), []);
}
{
  const caricati = new Map(); // file → testo senza commenti
  let testi = fs.readFileSync(path.join(RADICE, 'akinator/index.html'), 'utf8'); // chiama le funzioni selRicerca… di chi la apre
  for (const pagina of PAGINE) {
    testi += fs.readFileSync(path.join(RADICE, pagina), 'utf8').replace(/<!--[\s\S]*?-->/g, '') + '\n';
    for (const s of scriptDi(pagina)) if (s.tipo === 'file' && s.esiste && !s.vendor) caricati.set(s.file, s.testo);
  }
  const altri = ['data', 'state', 'ui', 'utils', 'config'].flatMap(c => fs.readdirSync(path.join(RADICE, c)).filter(f => f.endsWith('.js')).map(f => `${c}/${f}`)).filter(f => !caricati.has(f));
  uguale('ogni script del sito è caricato da una pagina', altri, []);

  const dichiarati = [];
  for (const [file, testo] of caricati) {
    const commenti = [];
    const ast = acorn.parse(testo, { ...opz, onComment: commenti });
    const pulito = commenti.reduceRight((t, c) => t.slice(0, c.start) + ' '.repeat(c.end - c.start) + t.slice(c.end), testo);
    testi += pulito + '\n';
    for (const n of ast.body) {
      const nomi = n.type === 'FunctionDeclaration' ? [n.id.name] : n.type === 'VariableDeclaration' ? n.declarations.map(d => d.id.name).filter(Boolean) : [];
      for (const nome of nomi) dichiarati.push({ file, nome, suo: pulito.slice(n.start, n.end) });
    }
  }
  const quante = (testo) => { const c = new Map(); for (const [p] of testo.matchAll(/[A-Za-z_$][\w$]*/g)) c.set(p, (c.get(p) || 0) + 1); return c; };
  const tutte = quante(testi);
  // usata solo dentro se stessa (o da nessuno) = non serve
  uguale(`delle ${dichiarati.length} funzioni e costanti di primo livello nessuna è inutilizzata`, dichiarati.filter(d => tutte.get(d.nome) === quante(d.suo).get(d.nome)).map(d => `${d.nome} (${d.file})`), []);

  const stili = fs.readdirSync(RADICE).filter(f => /\.(css|webmanifest)$/.test(f)).map(f => fs.readFileSync(path.join(RADICE, f), 'utf8')).join('\n');
  const immagini = fs.readdirSync(path.join(RADICE, 'assets'), { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => /\.\w+$/.test(f));
  uguale(`le ${immagini.length} immagini di assets/ sono usate`, immagini.filter(f => !(testi + stili).includes('assets/' + f)), []);
}
// Larghezza e altezza di un JPEG, dal primo blocco SOF.
function misureJpeg(dati) {
  for (let i = 2; i < dati.length;) {
    const blocco = dati[i + 1];
    if (blocco >= 0xc0 && blocco <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(blocco)) return [dati.readUInt16BE(i + 7), dati.readUInt16BE(i + 5)];
    i += 2 + dati.readUInt16BE(i + 2);
  }
  return null;
}
for (const pagina of ['index.html', 'binder-pubblico.html', 'scaffali-pubblico.html', 'wishlist.html']) {
  const html = fs.readFileSync(path.join(RADICE, pagina), 'utf8');
  const dato = (nome) => (html.match(new RegExp(`<meta (?:property|name)="${nome}" content="([^"]*)">`)) || [])[1] || '';
  controlla(`${pagina}: anteprima del link con titolo e descrizione`, dato('og:title') && dato('og:description') && dato('twitter:card') === 'summary_large_image');
  // l'indirizzo dell'immagine deve essere intero; WhatsApp scarta quelle pesanti
  const file = path.join(RADICE, dato('og:image').replace('https://bindexxx.github.io/bindex/', ''));
  const c_e = fs.existsSync(file) && fs.statSync(file).isFile();
  uguale(`${pagina}: l'immagine dell'anteprima c'è, è leggera e ha le misure scritte`,
    [c_e, c_e && fs.statSync(file).size < 300 * 1024, c_e && misureJpeg(fs.readFileSync(file))], [true, true, [Number(dato('og:image:width')), Number(dato('og:image:height'))]]);
}
for (const pagina of ['binder-pubblico.html', 'scaffali-pubblico.html', 'wishlist.html', 'sealed.html', 'admin.html']) {
  controlla(`${pagina}: i motori di ricerca non la elencano`, /<meta name="robots" content="noindex">/.test(fs.readFileSync(path.join(RADICE, pagina), 'utf8')));
}
// 10) tastiera ed etichette
{
  // Il tag aperto che comincia in i, intero: le virgolette e i pezzi ${…} dei template possono contenere dei ">".
  const tagAperto = (t, i) => {
    let apice = null, livello = 0;
    for (let j = i + 1; j < t.length; j++) {
      const c = t[j];
      if (c === '$' && t[j + 1] === '{') { livello++; j++; continue; }
      if (livello) { livello += c === '{' ? 1 : c === '}' ? -1 : 0; continue; }
      if (apice) { if (c === apice) apice = null; continue; }
      if ((c === '"' || c === "'") && t[j - 1] === '=') { apice = c; continue; }
      if (c === '>') return t.slice(i, j + 1);
    }
    return '';
  };
  const CON_TASTIERA = PAGINE.filter(p => !/admin|sealed/.test(p));
  for (const pagina of CON_TASTIERA) controlla(`${pagina}: carica utils/tastiera.js`, scriptDi(pagina).some(s => s.file === 'utils/tastiera.js'));
  const testi = new Map();
  for (const pagina of PAGINE) {
    testi.set(pagina, fs.readFileSync(path.join(RADICE, pagina), 'utf8').replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' ')));
    for (const s of scriptDi(pagina)) if (s.tipo === 'file' && !s.vendor && !/admin/.test(s.file)) testi.set(s.file, s.testo);
  }
  // Lo sfondo di una finestra: si chiude con Esc, l'elenco è quello di utils/tastiera.js.
  const finestre = testi.get('utils/tastiera.js').match(/FINESTRE = '([^']+)'/)[1].split(', ');
  const sfondo = (tag) => finestre.some(f => (f[0] === '#' ? tag.includes(`id="${f.slice(1)}"`) : new RegExp(`class="[^"]*${f.slice(1)}[" ]`).test(tag)));
  // Il pulsante è dentro il riquadro (data-apre-riga, o uno vero): il clic arriva al riquadro.
  const PULSANTE_DENTRO = ['collToccaRiga', 'collOrdinaColonna', '_wishlistSeleziona', '_wishlistOrdinaPer', '_doppioniSpostaDa'];
  // Ruolo e tabindex li mette _impostazioniVociPremibili(), solo quando la voce si apre davvero.
  const MESSI_DOPO = ['_impostazioniEspandi'];
  // C'è ancora ma non si vede mai.
  const NON_SI_VEDE = ['_apriPickerAggiungiWidget'];
  // Lo sfondo del pannello nell'admin, che non carica utils/tastiera.js: si chiude con la sua X.
  const CON_LA_X = ['admShopSfondo'];
  const NATIVI = ['a', 'button', 'input', 'label', 'option', 'select', 'summary', 'textarea'];
  const muti = [], senzaNome = [];
  let cliccabili = 0;
  for (const [file, testo] of testi) {
    const dove = (i) => `${file}:${testo.slice(0, i).split('\n').length}`;
    for (const m of testo.matchAll(/<([a-zA-Z][\w-]*)(?=[\s$])/g)) {
      const tag = tagAperto(testo, m.index), nome = m[1].toLowerCase();
      if (nome === 'button' && !/\s(?:aria-label|title)=/.test(tag)) {
        const da = m.index + tag.length, dentro = testo.slice(da, testo.indexOf('</button>', da));
        if (/<(?:i|img|svg)\b/.test(dentro) && !dentro.replace(/<[^>]*>/g, '').trim()) senzaNome.push(dove(m.index));   // vuoto = lo scrive il codice
      }
      const azione = (tag.match(/(?<![\w-])(?:onclick|data-clic)=(["'])([\s\S]*?)\1/) || [])[2];
      if (azione === undefined || azione === 'niente' || /^\s*event\.stopPropagation\(\);?\s*$/.test(azione)) continue;
      cliccabili++;
      if (NATIVI.includes(nome) && !(nome === 'a' && !/\shref=/.test(tag))) continue;
      if (/\b(?:role|data-invio)\b/.test(tag) && /\btabindex=/.test(tag)) continue;
      const fa = (chiamate(azione) || []).concat((azione.match(/^\s*(\w+)/) || []).slice(1));
      if (sfondo(tag) || [...PULSANTE_DENTRO, ...MESSI_DOPO, ...NON_SI_VEDE, ...CON_LA_X].some(f => fa.includes(f))) continue;
      muti.push(`${dove(m.index)} ${tag.replace(/\s+/g, ' ').slice(0, 90)}`);
    }
  }
  uguale(`i ${cliccabili} elementi che si cliccano si raggiungono con Tab`, muti, []);
  uguale('i pulsanti con la sola icona hanno un nome', senzaNome, []);

  for (const pagina of PAGINE) {
    const html = testi.get(pagina).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
    const legati = new Set([...html.matchAll(/<label\b[^>]*\sfor="([^"]+)"/g)].map(m => m[1]));
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
    const nudi = [];
    for (const m of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
      const id = (m[0].match(/\sid="([^"]+)"/) || [])[1];
      if (/type="(?:hidden|file)"|display:\s*none/.test(m[0]) || /\s(?:aria-label|aria-labelledby|placeholder)=/.test(m[0]) || legati.has(id)) continue;
      if (html.lastIndexOf('<label', m.index) > html.lastIndexOf('</label>', m.index)) continue;
      if (/^filter(Location|Contenitore|Lang)$/.test(id)) continue;     // i filtri della tabella di prima
      nudi.push(id || m[0].slice(0, 80));
    }
    uguale(`${pagina}: ogni campo ha un'etichetta e ogni etichetta il suo campo`, [nudi, [...legati].filter(f => !ids.has(f))], [[], []]);
  }
}
const installata = JSON.parse(fs.readFileSync(path.join(RADICE, 'manifest.webmanifest'), 'utf8'));
uguale('app installata: si chiama Bindex', [installata.name, installata.short_name, vecchioNome(installata.description)], ['Bindex', 'Bindex', false]);

chiudi();
