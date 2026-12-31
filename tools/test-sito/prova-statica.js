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
  const stringhe = [];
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
      if (/\son[a-z]+\s*=/.test(t)) stringhe.push({ script: s.nome, testo: t });
      if (vecchioNome(t)) vecchi.push(`${s.nome}:${n.loc.start.line}`);
    };
    walk.simple(ast, {
      Literal(n) { if (typeof n.value === 'string') testo(n, n.value); },
      TemplateLiteral(n) { testo(n, n.quasis.map(q => q.value.raw).join('${0}')); },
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
}
// Tastiera, zoom e niente da altri siti (30/12/2026).
for (const pagina of [...PAGINE, 'akinator/index.html']) {
  const html = fs.readFileSync(path.join(RADICE, pagina), 'utf8');
  uguale(`${pagina}: nessun link finto (<a onclick> senza href, irraggiungibile da tastiera)`,
    [...html.matchAll(/<a\b[^>]*\sonclick=[^>]*>/g)].map(m => m[0]).filter(x => !/\shref=/.test(x)), []);
  controlla(`${pagina}: si può ingrandire con le dita`, !/user-scalable=no|maximum-scale=1/.test(html));
  uguale(`${pagina}: script, stili e font solo dal sito`, [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(https?:[^"]+)"/g)].map(m => m[1]), []);
  const regole = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  controlla(`${pagina}: la CSP non consente stili o font da altri siti`, !/(?:style|font|script)-src[^;]*https:/.test(regole));
}
// admin.html: niente script dentro l'HTML (la CSP non li eseguirebbe) e ogni data-clic / data-cambia registrato.
{
  const html = fs.readFileSync(path.join(RADICE, 'admin.html'), 'utf8');
  const script = scriptDi('admin.html');
  const suoi = script.filter(s => s.tipo === 'file' && !s.vendor);
  const testi = [html, ...suoi.map(s => s.testo)].join('\n');
  const regola = (html.match(/script-src ([^;"]+)/) || [])[1];
  uguale('admin.html: la CSP esegue solo i file del sito', regola, "'self'");
  uguale('admin.html: nessuno script scritto nella pagina', script.filter(s => s.tipo !== 'file').length, 0);
  uguale('admin.html: nessun attributo on…= nella pagina e nei suoi script', [...gestori(html), ...suoi.filter(s => /admin/.test(s.file)).flatMap(s => gestori(s.testo))], []);
  const usate = new Set([...testi.matchAll(/data-(?:clic|cambia)="(\w+)"/g)].map(m => m[1]));
  usate.delete('nome'); // l'esempio nel commento di utils/admin-azioni.js
  const registrate = new Set();
  for (const s of suoi) {
    walk.simple(acorn.parse(s.testo, opz), { CallExpression(n) {
      if (n.callee.name === 'adminAzioni') for (const p of n.arguments[0].properties) registrate.add(p.key.name);
    } });
  }
  uguale(`admin.html: le ${usate.size} azioni usate sono quelle registrate`, [...usate].sort(), [...registrate].sort());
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
const installata = JSON.parse(fs.readFileSync(path.join(RADICE, 'manifest.webmanifest'), 'utf8'));
uguale('app installata: si chiama Bindex', [installata.name, installata.short_name, vecchioNome(installata.description)], ['Bindex', 'Bindex', false]);

chiudi();
