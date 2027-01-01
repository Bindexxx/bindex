// Tutto quello che il codice chiede al database esiste davvero: funzioni (coi nomi dei parametri),
// tabelle, colonne e bucket. Guarda il sito, l'estensione (lo zip di releases/) e supabase/functions.
// Il confronto è con la fotografia dello schema, sql/schema_live_<data>.sql, più gli script numerati
// venuti dopo (il primo è scritto nella sua testata: "Dopo la fotografia: sql/NNN …").
// Senza browser e senza rete, meno di un secondo.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const acorn = require('acorn');
const walk = require('acorn-walk');
const { execFileSync, execSync } = require('child_process');
const { controlla, chiudi } = require('./lib/verifica');

const RADICE = path.resolve(__dirname, '../..');
const leggi = (f) => fs.readFileSync(path.join(RADICE, f), 'utf8');

// ── Lo schema ───────────────────────────────────────────────────────────────────────────────────────
const funzioni = new Map(); // nome → [[{ nome, facoltativo }, …], …] (una voce per ogni versione)
const colonne = new Map();  // tabella → Set di colonne, o null per le viste (non si leggono)

// pezzi separati da virgole fuori dalle parentesi
function pezzi(testo) {
  const out = ['']; let prof = 0;
  for (const c of testo) {
    if (c === '(' || c === '[') prof++;
    if (c === ')' || c === ']') prof--;
    if (c === ',' && prof === 0) out.push(''); else out[out.length - 1] += c;
  }
  return out.map(p => p.trim()).filter(Boolean);
}
function parentesi(testo, da) { // contenuto della parentesi aperta in posizione "da"
  let prof = 0;
  for (let i = da; i < testo.length; i++) {
    if (testo[i] === '(') prof++;
    if (testo[i] === ')' && --prof === 0) return testo.slice(da + 1, i);
  }
  return '';
}
const comeParametro = (p) => ({ nome: p.replace(/^(in|inout|variadic)\s+/i, '').split(/\s+/)[0].toLowerCase(), facoltativo: /\sdefault\s|\s=\s/i.test(p) });

function applica(sql) {
  const testo = sql.replace(/--[^\n]*/g, '');
  const re = /\b(create(?:\s+or\s+replace)?|drop)\s+(function|table|view)\s+(?:if\s+(?:not\s+)?exists\s+)?public\.([a-z0-9_]+)|\balter\s+table\s+(?:only\s+)?public\.([a-z0-9_]+)\s+(add|drop)\s+column\s+(?:if\s+(?:not\s+)?exists\s+)?([a-z0-9_]+)/gi;
  for (let m; (m = re.exec(testo));) {
    if (m[4]) { // colonna aggiunta o tolta
      const c = colonne.get(m[4].toLowerCase());
      if (c) c[m[5].toLowerCase() === 'add' ? 'add' : 'delete'](m[6].toLowerCase());
      continue;
    }
    const crea = /^create/i.test(m[1]), cosa = m[2].toLowerCase(), nome = m[3].toLowerCase();
    const aperta = testo.indexOf('(', re.lastIndex);
    if (cosa === 'function') {
      const par = pezzi(parentesi(testo, aperta)).filter(p => !/^out\s/i.test(p));
      const altre = (funzioni.get(nome) || []).filter(v => v.length !== par.length);
      if (crea) altre.push(par.map(comeParametro));
      if (altre.length) funzioni.set(nome, altre); else funzioni.delete(nome);
    } else if (!crea) colonne.delete(nome);
    else if (cosa === 'view') colonne.set(nome, null);
    else colonne.set(nome, new Set(pezzi(parentesi(testo, aperta)).map(r => r.split(/\s+/)[0].toLowerCase()).filter(r => !/^(constraint|primary|unique|foreign|check|like)$/.test(r))));
  }
}

const foto = fs.readdirSync(path.join(RADICE, 'sql')).filter(f => /^schema_live_.*\.sql$/.test(f)).sort().pop();
const schema = leggi('sql/' + foto);
applica(schema);
const contate = [funzioni.size, colonne.size];
const primo = Number((schema.match(/Dopo la fotografia:\s*sql\/(\d+)/) || [])[1]) || Infinity;
const dopo = fs.readdirSync(path.join(RADICE, 'sql')).filter(f => parseInt(f, 10) >= primo && f.endsWith('.sql') && !f.includes('ROLLBACK')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
dopo.forEach(f => applica(leggi('sql/' + f)));
const bucket = new Set([...schema.matchAll(/insert into storage\.buckets \(id[^)]*\) values \('([^']+)'/g)].map(m => m[1]));
console.log(`Schema: ${foto} (${contate[0]} funzioni, ${contate[1]} tabelle e viste, ${bucket.size} bucket) e ${dopo.length} script dopo\n`);

// ── Il codice ───────────────────────────────────────────────────────────────────────────────────────
const errori = { funzioni: [], parametri: [], tabelle: [], colonne: [], bucket: [] };
const viste = { funzioni: new Set(), tabelle: new Set(), colonne: new Set(), bucket: new Set() };
const FILTRI = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'not', 'contains', 'overlaps', 'filter', 'order']);
// Codici da riscattare: sql/102 non è ancora attivo, per scelta (la pagina lo dice).
const NON_ATTIVI = new Set(['riscatta_codice', 'codici_riscattati']);
const testoDi = (n) => (n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null);

function guardaColonna(dove, tabella, nome) {
  const c = nome.replace(/->.*$/, '').replace(/::.*$/, '').trim().toLowerCase();
  const presenti = colonne.get(tabella);
  if (!presenti || !/^[a-z0-9_]+$/.test(c)) return;
  viste.colonne.add(tabella + '.' + c);
  if (!presenti.has(c)) errori.colonne.push(`${tabella}.${c} (${dove})`);
}
const chiavi = (n) => (n.type === 'ObjectExpression' ? n.properties.filter(p => p.type === 'Property' && !p.computed).map(p => p.key.name || p.key.value) : []);

// passati: i nomi dei parametri, o null se non si leggono; intero: sono tutti
function guardaFunzione(dove, nome, passati, intero) {
  viste.funzioni.add(nome);
  const versioni = funzioni.get(nome);
  if (!versioni) { errori.funzioni.push(`${nome} (${dove})`); return; }
  if (!passati) return;
  const va = versioni.some(v => passati.every(p => v.some(x => x.nome === p)) && (!intero || v.every(x => x.facoltativo || passati.includes(x.nome))));
  if (!va) errori.parametri.push(`${nome}(${passati.join(', ')}) (${dove})`);
}

function guardaChiamata(dove, n) {
  const metodo = n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name;
  if (!metodo) return;
  if (metodo === 'rpc') {
    const nome = testoDi(n.arguments[0]);
    if (!nome || NON_ATTIVI.has(nome)) return; // nome calcolato, o non ancora attivo
    const arg = n.arguments[1];
    guardaFunzione(dove, nome, !arg ? [] : arg.type === 'ObjectExpression' ? chiavi(arg) : null, !arg || (arg.properties || []).every(p => p.type === 'Property' && !p.computed));
    return;
  }
  // si risale la catena supabaseClient.from('x').select(…).eq(…) fino a from
  let x = n;
  while (x && x.type === 'CallExpression' && x.callee.type === 'MemberExpression' && x.callee.property.name !== 'from' && x.callee.property.name !== 'rpc') x = x.callee.object;
  if (!x || x.type !== 'CallExpression' || x.callee.type !== 'MemberExpression' || x.callee.property.name !== 'from') return;
  const nome = testoDi(x.arguments[0]);
  if (!nome || NON_ATTIVI.has(nome) || (x.callee.object.type === 'Identifier' && ['Array', 'Buffer', 'Object'].includes(x.callee.object.name))) return;
  if (x.callee.object.type === 'MemberExpression' && x.callee.object.property.name === 'storage') {
    if (n === x) { viste.bucket.add(nome); if (!bucket.has(nome)) errori.bucket.push(`${nome} (${dove})`); }
    return;
  }
  if (n === x) { viste.tabelle.add(nome); if (!colonne.has(nome)) errori.tabelle.push(`${nome} (${dove})`); return; }
  const primoArg = n.arguments[0];
  if (FILTRI.has(metodo) && testoDi(primoArg)) guardaColonna(dove, nome, testoDi(primoArg));
  if (metodo === 'select' && testoDi(primoArg)) pezzi(testoDi(primoArg)).filter(p => !p.includes('(') && p !== '*').forEach(p => guardaColonna(dove, nome, p.replace(/^[^:]*:(?!:)/, '')));
  if (['insert', 'update', 'upsert'].includes(metodo) && primoArg) {
    (primoArg.type === 'ArrayExpression' ? primoArg.elements : [primoArg]).filter(Boolean).forEach(o => chiavi(o).forEach(c => guardaColonna(dove, nome, String(c))));
    const conflitto = n.arguments[1] && n.arguments[1].type === 'ObjectExpression' && n.arguments[1].properties.find(p => p.key && p.key.name === 'onConflict');
    if (conflitto && testoDi(conflitto.value)) testoDi(conflitto.value).split(',').forEach(c => guardaColonna(dove, nome, c));
  }
}

function guarda(nomeFile, testo) {
  const ast = acorn.parse(testo, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true });
  walk.simple(ast, { CallExpression: (n) => guardaChiamata(`${nomeFile}:${n.callee.loc.end.line}`, n) });
}

const delSito = execSync('git ls-files "*.js"', { cwd: RADICE, encoding: 'utf8' }).split('\n').filter(f => f && !/^(tools|vendor|supabase)\//.test(f) && fs.existsSync(path.join(RADICE, f)));
delSito.forEach(f => guarda(f, leggi(f)));
const conta = () => `${viste.funzioni.size} funzioni, ${viste.tabelle.size} tabelle, ${viste.colonne.size} colonne, ${viste.bucket.size} bucket`;
console.log('Sito:', delSito.length, 'file,', conta());

const zip = path.join(RADICE, 'releases/cardsync-extension.zip');
const daZip = (...a) => execFileSync('unzip', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
daZip('-Z1', zip).split('\n').filter(f => f.endsWith('.js') && !f.includes('bundle')).forEach(f => guarda('estensione/' + f, daZip('-p', zip, f)));

// supabase_adapter.js tiene le chiamate dei controlli prezzi in due tabelle, coi parametri calcolati: nel testo i nomi non si
// vedono. Si fanno tutte, con un database finto che segna solo quale funzione è stata chiamata e con quali parametri.
async function guardaTabelleEstensione() {
  const fatte = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'io' } } } }) },
    rpc: async (nome, p) => { fatte.push([nome, Object.keys(p || {})]); return { data: nome.startsWith('reclama_') ? [{ id: 1 }] : 0, error: null }; },
  };
  const ctx = vm.createContext({
    supabase: { createClient: () => client }, versioneMaggioreShared: () => false, fetch: async () => ({ ok: false }),
    chrome: { runtime: { getManifest: () => ({ version: '0' }) }, storage: { local: {}, onChanged: { addListener() {} } } },
  });
  vm.runInContext(daZip('-p', zip, 'supabase_adapter.js'), ctx);
  const [letture, scritture] = vm.runInContext('[Object.keys(LETTURE_SUPABASE), Object.keys(SCRITTURE_SUPABASE)]', ctx);
  const dati = { riga: 1, ordineId: 1, nomeDispositivo: 'PC' };
  for (const azione of letture) await ctx.chiamaSupabase(azione, { ...dati, soloConta: true });
  for (const azione of [...letture, ...scritture]) await ctx.chiamaSupabase(azione, dati);
  fatte.forEach(([nome, passati]) => guardaFunzione('estensione/supabase_adapter.js', nome, passati, true));
  return fatte.length;
}

(async () => {
  const daTabelle = await guardaTabelleEstensione();
  console.log('Con l\'estensione:', conta(), `(${daTabelle} chiamate dalle tabelle di supabase_adapter.js)`);

  // supabase/functions è in TypeScript: qui bastano i nomi
  for (const f of execSync('git ls-files "supabase/functions/*.ts"', { cwd: RADICE, encoding: 'utf8' }).split('\n').filter(Boolean)) {
    for (const [, cosa, nome] of leggi(f).matchAll(/\.(rpc|from)\("([a-z0-9_]+)"/g)) {
      if (cosa === 'rpc') { viste.funzioni.add(nome); if (!funzioni.has(nome)) errori.funzioni.push(`${nome} (${f})`); }
      else { viste.tabelle.add(nome); if (!colonne.has(nome)) errori.tabelle.push(`${nome} (${f})`); }
    }
  }
  console.log('Con supabase/functions:', conta(), '\n');

  controlla('lo schema si legge (più di 150 funzioni e 80 tabelle)', contate[0] > 150 && contate[1] > 80, contate);
  controlla('il codice si legge (più di 100 funzioni chiamate e 50 tabelle)', viste.funzioni.size > 100 && viste.tabelle.size > 50, conta());
  controlla('le funzioni chiamate esistono', !errori.funzioni.length, errori.funzioni);
  controlla('coi parametri giusti', !errori.parametri.length, errori.parametri);
  controlla('le tabelle usate esistono', !errori.tabelle.length, errori.tabelle);
  controlla('le colonne usate esistono', !errori.colonne.length, errori.colonne);
  controlla('i bucket usati esistono', !errori.bucket.length, errori.bucket);

  chiudi();
})();
