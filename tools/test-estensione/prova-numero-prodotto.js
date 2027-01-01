// Link col numero di prodotto (dalla 5.66). Le righe scelte dal catalogo del sito, quando il catalogo
// non ha la pagina della carta, arrivano come …/Products?idProduct=N. Il numero viene da TCGdex e a
// volte è di un'altra carta: il 12/11/2026 "Blissey PGO 052" (669498) ha aperto Snorlax PGO 055, che
// è stata aggiunta al suo posto. Ora la pagina letta deve avere il numero di carta chiesto, altrimenti
// si cerca per nome come per un link non più valido. Casi presi dalle righe vere del 12/11.
// Dalla 5.88 un numero diverso non basta a scartare il link: in qualche set Cardmarket ha saltato un numero (Luxray, che
// sulla carta è la 51 di Astri Lucenti, da loro è la 50) e la carta giusta finiva sempre tra le Carte con problemi.
const fs = require('fs');
const path = require('path');
const { caricaBackground, rispostaFinta } = require('./lib/carica-background');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const CM = 'https://www.cardmarket.com';
const B = CM + '/it/Pokemon/Products/Singles/';
const prodotto = (id) => CM + '/it/Pokemon/Products?idProduct=' + id;
const slug = (u) => String(u || '').split('?')[0].split('/').pop();
const prezzoRiga = `<div class="article-row"><div class="product-attributes"><span aria-label="Italiano"></span></div><div class="price-container"><span class="fw-bold">1,00 €</span></div><a class="btn btn-sm btn-primary" role="button"><span class="fonticon-cart"></span></a></div>`;
const paginaCarta = (nome, codice, url) => `<html><head><meta property="og:url" content="${url}">
  <meta property="og:image" content="https://product-images.s3.cardmarket.com/51/X/1/1.jpg">
  <title>${nome} | Cardmarket</title></head><body><h1>${nome}  (${codice})<span class="h4 text-muted"> Espansione - Singles</span></h1>
  ${prezzoRiga}<a id="account-dropdown">u</a></body></html>`;
const lista = (links) => `<html><head><meta property="og:url" content="${CM}/it/Pokemon/Products/Search"><title>Risultati</title></head><body><h1>Risultati Di Ricerca</h1>${links.map(x => `<a href="${x.replace(CM, '')}">x</a>`).join('')}</body></html>`;

(async () => {
  const EXT = cartellaEstensione();
  const versione = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
  const [maj, min] = versione.split('.').map(Number);
  if (!(maj > 5 || (maj === 5 && min >= 66))) { console.log(`Versione ${versione}: prova dalla 5.66, saltata`); chiudi(); return; }
  const sharedJs = fs.readFileSync(path.join(EXT, 'shared.js'), 'utf8');
  const { ctx } = caricaBackground({ version: versione });

  // --- la regola da sola: testo della riga (come lo scrive il sito) e codice letto sulla pagina ---
  const CASI = [
    // [testo della riga, codice sulla pagina, porta altrove?]
    ['Blissey PGO 052', 'PGO 055', true],                 // il caso del 12/11: Snorlax al posto di Blissey
    ['Blissey PGO 052', 'PGO 052', false],
    ['Gengar AR 17', 'AR 16', true],                      // 278888 nel catalogo era AR 17, su Cardmarket è AR 16
    ['Jolteon JU 20', 'JU 4', true],                      // non olografica col numero dell'olografica
    // righe vere aggiunte bene il 12/11: la sigla di Cardmarket non è sempre quella del catalogo
    ['Zamazenta V BRS 163', 'BRS 163', false],
    ['Zekrom-ex BLK 034', 'XBLK 034', false],
    ['Applin PRE 009', 'XPRE 009', false],
    ['Dubwool di Hop JTG 136', 'XJTG 136', false],
    ['Bulbasaur RG 55', 'FL 55', false],
    ['Charmeleon TK2M 3', 'TK2 M3', false],
    ['Cyclizar-ex SVP 018', 'SVP 018', false],
    ['Calyrex Cavaliere Spettrale VMAX CRE 075', 'CRE 075', false],
    ['Blissey HS 36', 'HS 36', false],
    ['Mega Clefable-ex POR 031', 'POR 031', false],
    ['Porygon2 DRI 100', 'DRI 100', false],
    // senza numero da una delle due parti non si decide
    ['Appletun V FST 026', null, false],
    ['Appletun V FST 026', '', false],
    ['Pikachu', 'PGO 028', false],
  ];
  for (const [testo, codice, atteso] of CASI)
    uguale(`"${testo}" → pagina (${codice}): ${atteso ? 'altra carta' : 'va bene'}`, ctx._linkProdottoPortaAltrove(prodotto(1), ctx._urlRicercaAutonoma(testo), codice), atteso);
  // l'indirizzo di ricerca come lo scrive la pagina "Aggiungi carte" (spazi come +)
  uguale('ricerca scritta dalla pagina Aggiungi carte: stesso controllo',
    [ctx._linkProdottoPortaAltrove(prodotto(669498), CM + '/it/Pokemon/Products/Search?searchMode=v2&searchString=Blissey+PGO+052', 'PGO 055'),
     ctx._linkProdottoPortaAltrove(prodotto(669498), CM + '/it/Pokemon/Products/Search?searchMode=v2&searchString=Blissey+PGO+052', 'PGO 052')], [true, false]);
  uguale('link alla pagina della carta (non col numero di prodotto): mai controllato (i masterset promo hanno un numero progressivo)',
    ctx._linkProdottoPortaAltrove(B + 'Battle-Academy-2020/Switch-V3-SUM132', ctx._urlRicercaAutonoma('Switch BA20 48'), 'SUM 132'), false);
  uguale('senza ricerca di riserva: niente controllo', ctx._linkProdottoPortaAltrove(prodotto(669498), null, 'PGO 055'), false);

  // --- giro completo, il caso del 12/11: il numero di prodotto apre Snorlax, si cerca "Blissey PGO 052" ---
  {
    const SNORLAX = B + 'Pokemon-GO/Snorlax-V2-PGO055';
    const ricerca = ctx._urlRicercaAutonoma('Blissey PGO 052');
    const mappa = {
      [prodotto(669498)]: paginaCarta('Snorlax', 'PGO 055', SNORLAX),
      [ricerca]: lista([B + 'Pokemon-GO/Blissey-V1-PGO052', B + 'Pokemon-GO/Blissey-V2-PGO052']),
    };
    const chiesti = [];
    const { ctx: c, env } = caricaBackground({ version: versione, accelera: 20, sharedJs, pagine: { [SNORLAX]: paginaCarta('Snorlax', 'PGO 055', SNORLAX) },
      fetch: async (url) => { chiesti.push(url); return mappa[url] ? rispostaFinta(mappa[url]) : null; } });
    const r = await c._leggiNomeDaCardmarket(prodotto(669498), 'IT', 'NM', '', false, 0, null, null, ricerca);
    controlla('Blissey chiesta, Snorlax aperta: Snorlax non viene data come carta trovata', !r.urlSingles && r.nome == null, r);
    uguale('…si cerca per nome e si fa scegliere tra le due Blissey', [r.linkNonValido, r.disambiguation, (r.opzioni || []).map(o => slug(o.urlSingles || o))], [true, true, ['Blissey-V1-PGO052', 'Blissey-V2-PGO052']]);
    uguale('…su Cardmarket una lettura del numero di prodotto e una ricerca, niente altro',
      chiesti.filter(u => u.startsWith(CM)).map(u => u.includes('idProduct') ? 'prodotto' : u.includes('/Search?') ? 'ricerca' : u), ['prodotto', 'ricerca']);
    controlla('…nessun errore nel service worker', env.log.errori.length === 0, env.log.errori);
  }

  // --- il numero di prodotto giusto: la carta viene letta come prima, senza ricerche ---
  {
    const BLISSEY = B + 'Pokemon-GO/Blissey-V2-PGO052';
    const ricerca = ctx._urlRicercaAutonoma('Blissey PGO 052');
    const chiesti = [];
    const { ctx: c } = caricaBackground({ version: versione, accelera: 20, sharedJs, pagine: { [BLISSEY]: paginaCarta('Blissey', 'PGO 052', BLISSEY) },
      fetch: async (url) => { chiesti.push(url); return url === prodotto(669497) ? rispostaFinta(paginaCarta('Blissey', 'PGO 052', BLISSEY)) : null; } });
    const r = await c._leggiNomeDaCardmarket(prodotto(669497), 'IT', 'NM', '', false, 0, null, null, ricerca);
    uguale('numero di prodotto giusto: carta, codice e prezzo dalla sua pagina', [slug(r.urlSingles), r.nome, r.codice, r.prezzo, !!r.linkNonValido], ['Blissey-V2-PGO052', 'Blissey', 'PGO 052', 1, false]);
    uguale('…nessuna ricerca per nome', chiesti.filter(u => u.includes('/Search?')).length, 0);
  }

  // --- la ricerca per nome trova una carta sola: viene presa quella (link sostituito) ---
  {
    const AR16 = B + 'Arceus/Gengar-Lv44-AR16', AR17 = B + 'Arceus/Gengar-Lv46-AR17';
    const ricerca = ctx._urlRicercaAutonoma('Gengar AR 17');
    const mappa = { [prodotto(278888)]: paginaCarta('Gengar Lv.44', 'AR 16', AR16), [ricerca]: lista([AR17, AR16]), [AR17]: paginaCarta('Gengar Lv.46', 'AR 17', AR17) };
    const { ctx: c } = caricaBackground({ version: versione, accelera: 20, sharedJs,
      pagine: { [AR16]: paginaCarta('Gengar Lv.44', 'AR 16', AR16), [AR17]: paginaCarta('Gengar Lv.46', 'AR 17', AR17) },
      fetch: async (url) => (mappa[url] ? rispostaFinta(mappa[url]) : null) });
    const r = await c._leggiNomeDaCardmarket(prodotto(278888), 'IT', 'NM', '', false, 0, null, null, ricerca);
    uguale('"Gengar AR 17" col numero di AR 16: presa la AR 17 trovata per nome', [slug(r.urlSingles), r.codice, !!r.linkSostituito], ['Gengar-Lv46-AR17', 'AR 17', true]);
  }
  if (maj > 5 || (maj === 5 && min >= 88)) await numeroDiverso(versione, sharedJs, ctx);
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

// ── dalla 5.88: la pagina del link ha un altro numero, ma può essere lei ──
async function numeroDiverso(versione, sharedJs, ctx) {
  const ricerca = (testo) => ctx._urlRicercaConSiglaCardmarket(ctx._urlRicercaAutonoma(testo));
  const perCodice = (codice) => CM + '/it/Pokemon/Products/Search?searchMode=v2&searchString=' + codice;
  const VUOTA = lista([]);
  // pagine: link della carta → [nome, codice]; risposte: indirizzo → link (Cardmarket porta dritto lì), elenco di link, '' (nessun risultato);
  // soloScheda: Cardmarket respinge la lettura diretta (è quello che fa quasi sempre) e si legge tutto in una scheda
  async function giro({ testo, lingua = 'IT', id = 1, link = null, pagine, risposte, rimandi = {}, soloScheda = false }) {
    const html = {};
    for (const [u, [nome, codice]] of Object.entries(pagine)) html[u] = paginaCarta(nome, codice, u);
    if (soloScheda) for (const [u, r] of Object.entries(risposte)) { if (r === '' || Array.isArray(r)) html[u] = lista(r || []); else rimandi = { ...rimandi, [u]: r }; }
    const chiesti = [];
    const { ctx: c, env } = caricaBackground({ version: versione, acceleraTutto: 10, sharedJs, pagine: html, rimandi,
      fetch: async (url) => {
        if (!url.startsWith(CM)) return null;
        if (soloScheda) return rispostaFinta('', 403);
        chiesti.push(url.includes('idProduct') ? 'prodotto' : url === ricerca(testo) ? 'nome' : url.includes('/Search?') ? decodeURIComponent(url.split('searchString=')[1]) : slug(url));
        const r = risposte[url];
        if (r === undefined) return rispostaFinta('', 500);
        return rispostaFinta(Array.isArray(r) ? lista(r) : r === '' ? VUOTA : html[r]);
      } });
    const r = await c._leggiNomeDaCardmarket(link || prodotto(id), lingua, 'NM', '', false, 0, null, null, ricerca(testo));
    return { r, chiesti, errori: env.log.errori, opzioni: (r.opzioni || []).map(o => slug(o.urlSingles || o)) };
  }
  const in_breve = (x) => [slug(x.r.urlSingles), x.r.codice, x.r.prezzo, !!x.r.linkNonValido];

  const ASTRI = B + 'Brilliant-Stars/', NERO = B + 'Black-Bolt/', NERO_X = B + 'Black-Bolt-Additionals/', GO = B + 'Pokemon-GO/';
  {
    const x = await giro({ testo: 'Luxray BRS 051', pagine: { [ASTRI + 'Luxray-BRS050']: ['Luxray', 'BRS 050'], [ASTRI + 'Pachirisu-BRS051']: ['Pachirisu', 'BRS 051'] },
      risposte: { [prodotto(1)]: ASTRI + 'Luxray-BRS050', [ricerca('Luxray BRS 051')]: '', [perCodice('BRS051')]: ASTRI + 'Pachirisu-BRS051' } });
    uguale('Luxray BRS 051, che su Cardmarket è la 050 (la 051 è Pachirisu): presa la pagina del link', in_breve(x), ['Luxray-BRS050', 'BRS 050', 1, false]);
    uguale('…dopo aver guardato la ricerca per nome e quella per codice', x.chiesti, ['prodotto', 'nome', 'BRS051']);
    controlla('…nessun errore nel service worker', x.errori.length === 0, x.errori);
  }
  {
    const scheda = (testo, altre = {}) => giro({ testo, soloScheda: true, pagine: { [ASTRI + 'Luxray-BRS050']: ['Luxray', 'BRS 050'], [ASTRI + 'Pachirisu-BRS051']: ['Pachirisu', 'BRS 051'] },
      risposte: { [prodotto(1)]: ASTRI + 'Luxray-BRS050', [ricerca(testo)]: '', ...altre } });
    const [x, y] = await Promise.all([
      scheda('Luxray BRS 051', { [perCodice('BRS051')]: ASTRI + 'Pachirisu-BRS051' }),
      scheda('Luxio BRS 051'),
    ]);
    uguale('lo stesso quando Cardmarket si legge solo in una scheda (le due ricerche senza risultati si riconoscono)', in_breve(x), ['Luxray-BRS050', 'BRS 050', 1, false]);
    uguale('…e con un altro nome si sceglie a mano', [y.r.urlSingles, y.r.disambiguation, y.opzioni], [null, true, ['Luxray-BRS050']]);
  }
  {
    // la versione Poké Ball (xBLK 033) ha il nome e il numero giusti, ma non è la carta chiesta
    const x = await giro({ testo: 'Thundurus BLK 033', pagine: { [NERO + 'Thundurus-BLK032']: ['Thundurus', 'BLK 032'], [NERO + 'Zekrom-ex-V1-BLK033']: ['Zekrom ex', 'BLK 033'] },
      risposte: { [prodotto(1)]: NERO + 'Thundurus-BLK032', [ricerca('Thundurus BLK 033')]: [NERO + 'Thundurus-BLK032', NERO_X + 'Thundurus-V1-xBLK033', NERO_X + 'Thundurus-V2-xBLK033'],
        [perCodice('BLK033')]: NERO + 'Zekrom-ex-V1-BLK033' } });
    uguale('Thundurus BLK 033 (su Cardmarket 032): non si fa scegliere tra le due Poké Ball xBLK 033, e mai Zekrom-ex', in_breve(x), ['Thundurus-BLK032', 'BLK 032', 1, false]);
  }
  {
    const x = await giro({ testo: 'Squirtle PGO 015', pagine: { [GO + 'Squirtle-PGO017']: ['Squirtle', 'PGO 017'], [GO + 'Blastoise-PGO015']: ['Blastoise', 'PGO 015'] },
      risposte: { [prodotto(1)]: GO + 'Squirtle-PGO017', [ricerca('Squirtle PGO 015')]: GO + 'Squirtle-PGO017', [perCodice('PGO015')]: GO + 'Blastoise-PGO015' } });
    uguale('Squirtle PGO 015: anche se la ricerca per nome riporta alla stessa pagina', in_breve(x), ['Squirtle-PGO017', 'PGO 017', 1, false]);
  }
  {
    const x = await giro({ testo: "Professoressa Magnolia SSH 178", pagine: { [B + 'Sword-Shield/Professors-Research-Professor-Magnolia-V1-SSH179']: ["Ricerca Accademica - Professoressa Magnolia", 'SSH 179'] },
      risposte: { [prodotto(1)]: B + 'Sword-Shield/Professors-Research-Professor-Magnolia-V1-SSH179', [ricerca('Professoressa Magnolia SSH 178')]: '', [perCodice('SSH178')]: '' } });
    uguale('nome diverso da quello della pagina: si sceglie a mano, con la pagina del link tra le proposte', [x.r.urlSingles, x.r.disambiguation, x.opzioni], [null, true, ['Professors-Research-Professor-Magnolia-V1-SSH179']]);
  }
  {
    // la carta col numero chiesto c'è: vale lei, anche se la trova solo la ricerca per codice
    const J = B + 'Jungle/', pagine = { [J + 'Jolteon-V1-JU4']: ['Jolteon Lv.29', 'JU 4'], [J + 'Jolteon-V2-JU20']: ['Jolteon Lv.29', 'JU 20'] };
    const x = await giro({ testo: 'Jolteon JU 20', pagine, risposte: { [prodotto(1)]: J + 'Jolteon-V1-JU4', [ricerca('Jolteon JU 20')]: '', [perCodice('JU20')]: J + 'Jolteon-V2-JU20' } });
    uguale('Jolteon JU 20 aperta come JU 4: trovata la 20 col codice', [...in_breve(x), !!x.r.linkSostituito], ['Jolteon-V2-JU20', 'JU 20', 1, false, true]);
    const y = await giro({ testo: 'Jolteon JU 20', pagine, risposte: { [prodotto(1)]: J + 'Jolteon-V1-JU4', [ricerca('Jolteon JU 20')]: '', [perCodice('JU20')]: '' } });
    uguale('…se Cardmarket non la trova, un numero così lontano non si prende da solo: si sceglie, con la pagina del link tra le proposte', [y.r.urlSingles, y.r.linkNonValido, y.r.disambiguation, y.opzioni], [null, true, true, ['Jolteon-V1-JU4']]);
  }
  {
    // il nome è un altro: tra le proposte italiane c'è solo la pagina del link, e non va presa da sola
    const JP = B + 'Pokemon-Card-151-Gem-Pack/';
    const x = await giro({ testo: 'Blissey PGO 052', pagine: { [GO + 'Snorlax-V2-PGO055']: ['Snorlax', 'PGO 055'] },
      risposte: { [prodotto(1)]: GO + 'Snorlax-V2-PGO055', [ricerca('Blissey PGO 052')]: [JP + 'Blissey-V1-sv2a113', JP + 'Blissey-V2-sv2a113'] } });
    uguale('Blissey chiesta, Snorlax aperta, in elenco solo Blissey giapponesi: Snorlax resta una proposta da confermare', [x.r.urlSingles, x.r.disambiguation, x.opzioni], [null, true, ['Snorlax-V2-PGO055']]);
  }
  {
    const pagine = { [ASTRI + 'Luxray-BRS050']: ['Luxray', 'BRS 050'] };
    const x = await giro({ testo: 'Luxray BRS 051', pagine, risposte: { [prodotto(1)]: ASTRI + 'Luxray-BRS050' } });
    uguale('ricerca che Cardmarket non fa leggere: non si decide, la carta si riprova', [x.r.urlSingles, !!x.r.linkNonValido, !!x.r.disambiguation], [null, false, false]);
  }
  {
    // riga scritta dal sito prima del 31/12/2026: il posto nell'elenco, non il numero stampato
    const CEL = B + 'Celebrations/', pagine = { [CEL + 'Imposter-Professor-Oak-CELBS73']: ['Imposter Professor Oak', 'CEL BS 73'], [CEL + 'Mew-CEL011']: ['Mew', 'CEL 011'] };
    const x = await giro({ testo: 'CEL-CC 004', id: 576774, pagine, risposte: { [prodotto(576774)]: CEL + 'Imposter-Professor-Oak-CELBS73' } });
    uguale('"CEL-CC 004" col suo numero di prodotto: presa, senza ricerche', [...in_breve(x), x.chiesti], ['Imposter-Professor-Oak-CELBS73', 'CEL BS 73', 1, false, ['prodotto']]);
    uguale('…ma non una carta fuori dalla collezione', [ctx._linkProdottoPortaAltrove(prodotto(1), ricerca('CEL-CC 004'), 'CEL 011'), ctx._linkProdottoPortaAltrove(prodotto(1), ricerca('Metagross δ 30C-CC 3'), '30C DS 11')], [true, false]);
  }
  {
    // link della pagina di una carta che Cardmarket rimanda a un'altra
    const P = B + '30th-Celebration/', pagine = { [P + 'Pikachu-V1-30C033']: ['Pikachu', '30C 033'], [P + 'Pikachu-30C027']: ['Pikachu', '30C 027'] };
    const x = await giro({ testo: 'Pikachu 30C 033', link: P + 'Pikachu-30C033', pagine, rimandi: { [P + 'Pikachu-30C033']: P + 'Pikachu-V1-30C033' }, risposte: {} });
    uguale('indirizzo cambiato da Cardmarket, stessa carta: si salva quello nuovo', in_breve(x), ['Pikachu-V1-30C033', '30C 033', 1, false]);
    const y = await giro({ testo: 'Pikachu 30C 033', link: P + 'Pikachu-30C033', pagine, rimandi: { [P + 'Pikachu-30C033']: P + 'Pikachu-30C027' },
      risposte: { [ricerca('Pikachu 30C 033')]: P + 'Pikachu-V1-30C033' } });
    uguale('link rimandato a un\'altra carta: non si salva quella, si cerca la 033', [...in_breve(y), !!y.r.linkSostituito], ['Pikachu-V1-30C033', '30C 033', 1, false, true]);
  }

  // il nome della riga e quello della pagina (in italiano nel titolo, in inglese nell'indirizzo)
  const NOMI = [
    ['Luxray BRS 051', 'Luxray', 'Luxray-BRS050', true], ['Electivire BRS 047', 'Electivire', 'Electivire-BRS046', true],
    ['Absol-ex OBF 214', 'Absol ex', 'Absol-ex-V2-OBF213', true], ['Absol-ex OBF 214', 'Absol', 'Absol-OBF135', false],
    ['Charizard V ASTRO BRS 018', 'Charizard V ASTRO', 'Charizard-VSTAR-V1-BRS018', true], ['Charizard V BRS 017', 'Charizard V ASTRO', 'Charizard-VSTAR-V1-BRS018', false],
    ['Raichu V BRS 045', 'Raichu V', 'Raichu-V-BRS045', true], ['Mewtwo VMAX PGO 031', 'Mewtwo V', 'Mewtwo-V-V1-PGO030', false],
    ['Electrode di Hisui ASR 003', 'Electrode di Hisui', 'Hisuian-Electrode-ASR003', true], ["Farfetch'd TEU 127", "Farfetch'd", 'Farfetchd-TEU127', true],
    ['Kissara PAL 185', 'Kissara', 'Iono-V1-PAL185', true], ['Iono PAL 185', 'Kissara', 'Iono-V1-PAL185', true],
    ['Imposter Professor Oak CEL BS 73', 'Imposter Professor Oak', 'Imposter-Professor-Oak-CELBS73', true], ['Cetitan BOO24 PAL 054', 'Cetitan', 'Cetitan-BOO24PAL-054', true],
    ['Metagross 30C DS 11', 'Metagross δ Delta Species', 'Metagross-Delta-Species-30CDS-11', true], ['Gengar AR 17', 'Gengar Lv.44', 'Gengar-Lv44-AR16', true],
    ['Pikachu ★V3 CBB2C04', 'Pikachu', 'Pikachu-V5-CBB2C04', true], ['N NVI 92', 'N', 'N-V1-NVI92', true], ['CEL-CC 004', 'Imposter Professor Oak', 'Imposter-Professor-Oak-CELBS73', false],
  ];
  const sbagliati = NOMI.filter(([testo, nome, s, atteso]) => ctx._siChiamaCosi(testo, nome, B + 'Set/' + s) !== atteso);
  uguale(`nome della riga e nome della pagina: ${NOMI.length} casi`, sbagliati, []);
  uguale('codice da cercare delle Collezioni Classiche', ['metagross 30c ds 11', 'oak cel bs 73'].map(t => ctx._codiceRicercaCompatto(t)), ['30CDS11', 'CELBS73']);
}
