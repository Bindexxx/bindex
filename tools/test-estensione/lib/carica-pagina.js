// Carica una pagina dell'estensione in jsdom, con i suoi script nello stesso ordine della pagina vera.
// env è quello di creaAmbiente o di caricaBackground (Chrome e Supabase finti). Opzioni:
//   url      → indirizzo della pagina (di solito quello che ha dentro l'app: ?modo=tab)
//   accelera → N: timer, intervalli e orologio della pagina vanno N volte più in fretta
//   fetch    → risponde lei alle richieste di rete della pagina (di solito la versione "0.0")
//   prima(w) → chiamata prima di caricare gli script
//   ancheConsole → true: anche i console.error della pagina finiscono tra gli errori
// Restituisce { w, errori }: la finestra e gli errori usciti fin lì e dopo.
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { cartellaEstensione } = require('./cartella-estensione');

const SCRIPT = /<script[^>]*src="([^"]*)"[^>]*><\/script>/g;

function caricaPagina(file, env, { url, accelera = 1, fetch, prima, ancheConsole = false } = {}) {
  const EXT = cartellaEstensione();
  const html = fs.readFileSync(path.join(EXT, file), 'utf8');
  const errori = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errori.push('jsdom: ' + String(e.message || e).slice(0, 200)));
  if (ancheConsole) vc.on('error', (...a) => errori.push('console.error: ' + a.map(String).join(' ').slice(0, 200)));
  const w = new JSDOM(html.replace(SCRIPT, ''), {
    url: url || `chrome-extension://fake/${file}?modo=tab`, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true,
  }).window;
  w.chrome = env.chrome; w.supabase = env.supabase;
  w.fetch = fetch || (async () => ({ ok: true, status: 200, text: async () => '0.0', json: async () => ({}), headers: { get: () => null } }));
  w.confirm = () => false; w.alert = () => {};
  w.addEventListener('error', (e) => errori.push('error: ' + e.message));
  w.addEventListener('unhandledrejection', (e) => errori.push('promise: ' + (e.reason && e.reason.message)));
  if (accelera > 1) {
    const [timeout, intervallo] = [w.setTimeout.bind(w), w.setInterval.bind(w)];
    w.setTimeout = (f, ms, ...a) => timeout(f, (ms || 0) / accelera, ...a);
    w.setInterval = (f, ms, ...a) => intervallo(f, (ms || 0) / accelera, ...a);
    w.eval(`{ const ora = Date.now.bind(Date), inizio = ora(); Date.now = () => inizio + (ora() - inizio) * ${accelera}; }`);
  }
  if (prima) prima(w);
  for (const [, s] of html.matchAll(SCRIPT)) {
    if (s === 'supabase.bundle.js' || /^https?:/.test(s)) continue;    // al suo posto c'è il Supabase finto
    const el = w.document.createElement('script');
    el.textContent = fs.readFileSync(path.join(EXT, s), 'utf8') + '\n//# sourceURL=' + s;
    try { w.document.body.appendChild(el); } catch (e) { errori.push(`${s}: ${e.message}`); }
  }
  return { w, errori };
}

module.exports = { caricaPagina };
