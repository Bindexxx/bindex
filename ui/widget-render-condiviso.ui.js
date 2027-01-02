// La Pokéball dei widget: disegno, animazioni e richiami.

const _ballTEMPI = { lancio: 300, scosse: 1500, click: 720 };
const _ballAMPIEZZA = [19, 14, 10];

const _ballVIEWBOX = '16 22 96 96';

const _ballTemaAttivo = () => derivaPaletteBall(prefColorePrincipaleGet(), prefColoreSecondarioGet(), document.body.classList.contains('dark-mode'));

// Gli emblemi, uno per widget (campo «emblema» del catalogo).
function _ballEmbBordo(c) {
    return ` stroke="${_temaScurisci(c, 0.5)}" stroke-width="1.6" stroke-linejoin="round"`;
}
function _ballEmbLinea(c, d, w) {
    return `<path d="${d}" fill="none" stroke="${_temaScurisci(c, 0.5)}" stroke-width="${w + 2.6}" stroke-linecap="round" stroke-linejoin="round"/>` +
           `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const _ballEMBLEMI = {
    carte: (c) => {
        const st = _ballEmbBordo(c);
        return `<rect x="1.8" y="6.5" width="8.5" height="13" rx="1.6" transform="rotate(-26 6.05 13)"${st}/>` +
               `<rect x="13.7" y="6.5" width="8.5" height="13" rx="1.6" transform="rotate(26 17.95 13)"${st}/>` +
               `<rect x="7.75" y="4.5" width="8.5" height="15" rx="1.6"${st}/>`;
    },
    piu: (c) => `<path d="M9.7 2.6h4.6v7.1h7.1v4.6h-7.1v7.1H9.7v-7.1H2.6V9.7h7.1z"${_ballEmbBordo(c)}/>`,
    scambio: (c) => `<path d="M2.5 6.4h11.2V2.4l7.8 5.6-7.8 5.6V9.6H2.5z"${_ballEmbBordo(c)}/>` +
                    `<path d="M21.5 17.6H10.3v4l-7.8-5.6 7.8-5.6v4h11.2z"${_ballEmbBordo(c)}/>`,
    monete: (c) => `<path d="M3 14.4v3.1c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4v-3.1c0 1.9-4 3.4-9 3.4s-9-1.5-9-3.4z"${_ballEmbBordo(c)}/>` +
        `<path d="M3 8.4v3.1c0 1.9 4 3.4 9 3.4s9-1.5 9-3.4V8.4c0 1.9-4 3.4-9 3.4S3 10.3 3 8.4z"${_ballEmbBordo(c)}/>` +
        `<ellipse cx="12" cy="5.6" rx="9" ry="3.4"${_ballEmbBordo(c)}/>` +
        `<ellipse cx="12" cy="5.6" rx="3.4" ry="1.3" fill="${c}"/>`,
    cuore: (c) => `<path d="M12 21.2l-1.7-1.6C4.3 14.1 1 11.1 1 7.6 1 4.5 3.4 2 6.5 2c1.8 0 3.5.9 4.5 2.2C12 2.9 13.7 2 15.5 2 18.6 2 21 4.5 21 7.6c0 3.5-3.3 6.5-9.3 12z"${_ballEmbBordo(c)}/>`,
    album: (c) => `<path d="M2 4.6C4.6 3 8.4 3 11 4.6v15.2C8.4 18.2 4.6 18.2 2 19.8z"${_ballEmbBordo(c)}/>` +
        `<path d="M13 4.6C15.6 3 19.4 3 22 4.6v15.2c-2.6-1.6-6.4-1.6-9 0z"${_ballEmbBordo(c)}/>`,
    bustina: (c) => `<path d="M5.5 7L7.1 4.9 8.8 7l1.6-2.1L12 7l1.6-2.1L15.3 7l1.6-2.1L18.5 7v13.6a1.4 1.4 0 01-1.4 1.4H6.9a1.4 1.4 0 01-1.4-1.4z"${_ballEmbBordo(c)}/>` +
        `<rect x="5.5" y="11.9" width="13" height="2.4" fill="${c}"/>`,
    polvere: (c) => `<path d="M12 0.8l2.6 6.6 6.6 2.6-6.6 2.6L12 19.2 9.4 12.6 2.8 10l6.6-2.6z"${_ballEmbBordo(c)}/>` +
        `<path d="M19.4 14.6l1.1 2.8 2.8 1.1-2.8 1.1-1.1 2.8-1.1-2.8-2.8-1.1 2.8-1.1z"${_ballEmbBordo(c)}/>` +
        `<circle cx="4.4" cy="18.4" r="2.1"${_ballEmbBordo(c)}/>`,
    regalo: (c) => `<rect x="3" y="9.5" width="18" height="11.8" rx="1.8"${_ballEmbBordo(c)}/>` +
        `<path d="M12 6.2C10.2 2.2 5.6 2.6 6.1 5.6c.4 2.1 3.5 1.7 5.9.6z"${_ballEmbBordo(c)}/>` +
        `<path d="M12 6.2c1.8-4 6.4-3.6 5.9-.6-.4 2.1-3.5 1.7-5.9.6z"${_ballEmbBordo(c)}/>` +
        `<rect x="1.8" y="5.6" width="20.4" height="4.6" rx="1.6"${_ballEmbBordo(c)}/>` +
        `<rect x="10.4" y="5.6" width="3.2" height="15.7" fill="${c}"/>`,
    persone: (c) => `<circle cx="17.2" cy="8.6" r="3.4"${_ballEmbBordo(c)}/>` +
        `<path d="M13.4 20.6c0-3.2 1.9-5.4 4.6-5.4 2.6 0 4.4 2 4.4 5.4z"${_ballEmbBordo(c)}/>` +
        `<circle cx="8.6" cy="7.4" r="4.3"${_ballEmbBordo(c)}/>` +
        `<path d="M1.6 20.6c0-3.9 3.1-6.6 7-6.6s7 2.7 7 6.6z"${_ballEmbBordo(c)}/>`,
    pin: (c) => `<path d="M12 1.6c-4.2 0-7.4 3.2-7.4 7.3 0 5.3 6.4 12.6 6.7 12.9a1 1 0 001.4 0c.3-.3 6.7-7.6 6.7-12.9 0-4.1-3.2-7.3-7.4-7.3z"${_ballEmbBordo(c)}/>` +
        `<circle cx="12" cy="8.8" r="3.1" fill="${c}"/>`,
    lampadina: (c) => `<path d="M12 1.8a7 7 0 00-4.1 12.7c.7.5 1.1 1.2 1.1 2v.4h6v-.4c0-.8.4-1.5 1.1-2A7 7 0 0012 1.8z"${_ballEmbBordo(c)}/>` +
        `<rect x="8.8" y="18" width="6.4" height="2.2" rx="1.1"${_ballEmbBordo(c)}/>` +
        `<rect x="9.6" y="21" width="4.8" height="1.8" rx=".9"${_ballEmbBordo(c)}/>`,
    orologio: (c) => `<circle cx="12" cy="12.4" r="9.6"${_ballEmbBordo(c)}/>` +
        `<circle cx="12" cy="12.4" r="6.8" fill="${c}"/>` +
        '<rect x="11.2" y="6.6" width="1.7" height="6.6" rx=".85"/>' +
        '<rect x="11.2" y="11.6" width="5.6" height="1.7" rx=".85"/>' +
        '<circle cx="12" cy="12.4" r="1.4"/>',
    cartaNuova: (c) => `<rect x="2.6" y="4.6" width="12.6" height="17.6" rx="2"${_ballEmbBordo(c)}/>` +
        `<rect x="5.2" y="7.3" width="7.4" height="5.6" rx="1" fill="${c}"/>` +
        `<path d="M18.5 .8l1.5 3.3 3.6.4-2.7 2.4.8 3.5-3.2-1.8-3.2 1.8.8-3.5-2.7-2.4 3.6-.4z"${_ballEmbBordo(c)}/>`,
    cartellino: (c) => `<path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h8.3c.4 0 .8.2 1.1.4l8.7 8.7c.6.6.6 1.5 0 2.1l-8.3 8.3c-.6.6-1.5.6-2.1 0L2.4 12.8c-.3-.3-.4-.7-.4-1.1z"${_ballEmbBordo(c)}/>` +
        `<circle cx="7.3" cy="7.3" r="2.1" fill="${c}"/>`,
    trend: (c) => _ballEmbLinea(c, 'M2.2 18.2l6.4-6.4 4 4 5-5', 3.2) +
        `<path d="M13 3.6h8.4v8.4z"${_ballEmbBordo(c)}/>`,
    corona: (c) => `<rect x="4.2" y="19.2" width="15.6" height="2.8" rx="1"${_ballEmbBordo(c)}/>` +
        `<path d="M2 7l5.2 4.4L12 3l4.8 8.4L22 7l-2.2 11.4H4.2z"${_ballEmbBordo(c)}/>` +
        `<circle cx="12" cy="14.2" r="1.9" fill="${c}"/>`,
    bandiera: (c) => `<rect x="3.2" y="1.8" width="2.8" height="20.6" rx="1.4"${_ballEmbBordo(c)}/>` +
        `<path d="M6 2.8h14.8l-3.7 5.1 3.7 5.1H6z"${_ballEmbBordo(c)}/>`,
    stella: (c) => `<path d="M12 1.4l3.1 6.4 7 1-5.1 5 1.2 7L12 17.5l-6.2 3.3 1.2-7-5.1-5 7-1z"${_ballEmbBordo(c)}/>`,
    doppie: (c) => `<rect x="2.4" y="1.8" width="12.6" height="16.6" rx="2"${_ballEmbBordo(c)}/>` +
        `<rect x="9" y="5.6" width="12.6" height="16.6" rx="2"${_ballEmbBordo(c)}/>` +
        `<path d="M12.3 13.9h6.2M15.4 10.8v6.2" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,
    griglia: (c) => `<rect x="2.2" y="2.2" width="19.6" height="19.6" rx="2.6"${_ballEmbBordo(c)}/>` +
        [[0,0,1],[1,0,1],[2,0,1],[0,1,1],[1,1,1],[2,1,0],[0,2,1],[1,2,0],[2,2,0]].map(([x, y, pieno]) => {
            const X = 4.6 + x * 5.2, Y = 4.6 + y * 5.2;
            return pieno ? `<rect x="${X}" y="${Y}" width="4.2" height="4.2" rx=".8" fill="${c}"/>`
                         : `<rect x="${X + .5}" y="${Y + .5}" width="3.2" height="3.2" rx=".6" fill="none" stroke="${c}" stroke-width="1"/>`;
        }).join(''),
    puzzle: (c) => `<path d="M3.6 7.4h4.2a2.7 2.7 0 1 1 5.4 0h4.2v4.2a2.7 2.7 0 1 1 0 5.4v4.6H3.6v-4.6a2.7 2.7 0 1 0 0-5.4z"${_ballEmbBordo(c)}/>`,
    nodi: (c) => _ballEmbLinea(c, 'M6 12l12.4-6.7M6 12l12.4 6.7', 2.6) +
        `<circle cx="5.3" cy="12" r="3.7"${_ballEmbBordo(c)}/><circle cx="18.6" cy="5.2" r="3.7"${_ballEmbBordo(c)}/><circle cx="18.6" cy="18.8" r="3.7"${_ballEmbBordo(c)}/>`,
    fumetto: (c) => `<path d="M2 5.2C2 4 3 3 4.2 3h15.6C21 3 22 4 22 5.2v10.3c0 1.2-1 2.2-2.2 2.2H10l-5.4 4.4v-4.4h-.4C3 17.7 2 16.7 2 15.5z"${_ballEmbBordo(c)}/>` +
        `<circle cx="7.4" cy="10.4" r="1.7" fill="${c}"/><circle cx="12" cy="10.4" r="1.7" fill="${c}"/><circle cx="16.6" cy="10.4" r="1.7" fill="${c}"/>`,
    vassoio: (c) => `<path d="M5.4 3h13.2l3.4 9.6V20c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2v-7.4z"${_ballEmbBordo(c)}/>` +
        `<path d="M2.6 12.6h5.6l1.4 2.8h4.8l1.4-2.8h5.6" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>`,
    coppa: (c) => _ballEmbLinea(c, 'M6.6 4.4H3.6a3.4 3.4 0 0 0 3.6 5M17.4 4.4h3a3.4 3.4 0 0 1-3.6 5', 2) +
        `<rect x="10.6" y="13.6" width="2.8" height="4.8"${_ballEmbBordo(c)}/><rect x="6.4" y="18.4" width="11.2" height="3.8" rx="1.2"${_ballEmbBordo(c)}/>` +
        `<path d="M6.4 2h11.2v6.9a5.6 5.6 0 0 1-11.2 0z"${_ballEmbBordo(c)}/>` +
        `<path d="M12 4.6l.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3z" fill="${c}"/>`,
    mensole: (c) => `<rect x="2" y="2" width="20" height="20" rx="2"${_ballEmbBordo(c)}/>` +
        `<rect x="2.8" y="9" width="18.4" height="1.9" fill="${c}"/><rect x="2.8" y="15.6" width="18.4" height="1.9" fill="${c}"/>` +
        `<rect x="5" y="3.8" width="3" height="5.2" rx=".5" fill="${c}"/><rect x="9" y="4.9" width="3" height="4.1" rx=".5" fill="${c}"/><rect x="13" y="11" width="4.2" height="4.6" rx=".5" fill="${c}"/>`,
    fotocamera: (c) => `<path d="M8.2 3.6h7.6l1.6 2.6h3a1.8 1.8 0 011.8 1.8v11a1.8 1.8 0 01-1.8 1.8H3.6a1.8 1.8 0 01-1.8-1.8V8a1.8 1.8 0 011.8-1.8h3z"${_ballEmbBordo(c)}/>` +
        `<circle cx="12" cy="13.2" r="4.6" fill="${c}"/><circle cx="12" cy="13.2" r="2.6"/>`
};

// La stessa sfera ha sempre lo stesso disegno, finché non cambiano i colori: una tessera che non cambia non si riscrive.
let _ballCache = new Map(), _ballCacheTema = '';
function _ballSvgCache(emblema, etichetta) {
    const tema = JSON.stringify(_ballTemaAttivo()), chiave = `${emblema}|${etichetta}`;
    if (tema !== _ballCacheTema) {
        _ballCache = new Map();
        _ballCacheTema = tema;
    }
    if (!_ballCache.has(chiave)) _ballCache.set(chiave, _ballSvg(emblema, etichetta));
    return _ballCache.get(chiave);
}

let _ballContatore = 0;      // per dare a ogni disegno id suoi
function _ballSvg(emblema, etichetta) {
    const u = 'b' + (++_ballContatore);
    const { calotta: colore, pancia: p } = _ballTemaAttivo();

    let inciso = '';
    if (etichetta) {
        const testo = etichetta.toUpperCase(), n = testo.length;
        const arcoUtile = 84;
        const corpoBase = n <= 6 ? 15 : (n <= 9 ? 14 : 13);
        const fs = Math.max(6.5, Math.min(corpoBase, arcoUtile / (n * 0.64)));
        const lung = Math.min(n * fs * 0.64, arcoUtile);
        const comune = `font-family="Space Grotesk, sans-serif" font-weight="700" font-size="${fs.toFixed(2)}" letter-spacing="0.35" text-anchor="middle"`;
        const pathAttr = `href="#arc-${u}" startOffset="50%" textLength="${lung.toFixed(1)}" lengthAdjust="spacingAndGlyphs"`;
        inciso =
            `<defs><path id="arc-${u}" d="M 30 70 A 34 34 0 0 0 98 70" fill="none"/></defs>` +
            '<g class="ball-inciso">' +
                `<text ${comune} fill="${p[0]}" opacity="0.8" transform="translate(0 0.9)"><textPath ${pathAttr}>${testo}</textPath></text>` +
                `<text ${comune} fill="#2b2b33" opacity="0.95"><textPath ${pathAttr}>${testo}</textPath></text>` +
            '</g>';
    }

    return `<svg class="ball-svg" viewBox="${_ballVIEWBOX}">` +
      '<defs>' +
        `<linearGradient id="t-${u}" x1="0.2" y1="0" x2="0.8" y2="1">` +
          `<stop offset="0" stop-color="${_temaSchiarisci(colore, .34)}"/>` +
          `<stop offset="0.55" stop-color="${colore}"/>` +
          `<stop offset="1" stop-color="${_temaScurisci(colore, .3)}"/></linearGradient>` +
        `<linearGradient id="f-${u}" x1="0.3" y1="0" x2="0.7" y2="1">` +
          `<stop offset="0" stop-color="${p[0]}"/><stop offset="0.6" stop-color="${p[1]}"/>` +
          `<stop offset="1" stop-color="${p[2]}"/></linearGradient>` +
        `<radialGradient id="s-${u}" cx="0.33" cy="0.27" r="0.78">` +
          '<stop offset="0" stop-color="#fff" stop-opacity="0.34"/>' +
          '<stop offset="0.45" stop-color="#fff" stop-opacity="0"/>' +
          '<stop offset="0.82" stop-color="#000" stop-opacity="0.1"/>' +
          '<stop offset="1" stop-color="#000" stop-opacity="0.42"/></radialGradient>' +
        `<linearGradient id="r-${u}" x1="0.15" y1="0.1" x2="0.85" y2="0.95">` +
          '<stop offset="0.45" stop-color="#fff" stop-opacity="0"/>' +
          '<stop offset="1" stop-color="#fff" stop-opacity="0.55"/></linearGradient>' +
        `<radialGradient id="p-${u}" cx="0.36" cy="0.32" r="0.75">` +
          `<stop offset="0" stop-color="${p[0]}"/><stop offset="0.7" stop-color="${p[1]}"/>` +
          `<stop offset="1" stop-color="${p[2]}"/></radialGradient>` +
        `<clipPath id="c-${u}"><circle cx="64" cy="70" r="48"/></clipPath>` +
      '</defs>' +
      `<g clip-path="url(#c-${u})">` +
        `<rect x="0" y="0" width="128" height="70" fill="url(#t-${u})"/>` +
        `<rect x="0" y="70" width="128" height="54" fill="url(#f-${u})"/>` +
        '<rect x="0" y="64.7" width="128" height="10.6" fill="#17171a"/>' +
        '<rect x="0" y="65.7" width="128" height="2" fill="#fff" opacity="0.13"/>' +
        '<g transform="translate(64 43.5) scale(1.42) translate(-12 -12)" fill="#ffffff" opacity="0.97">' +
          _ballEMBLEMI[emblema](colore) +
        '</g>' +
        `<circle cx="64" cy="70" r="48" fill="url(#s-${u})"/>` +
        '<ellipse cx="42" cy="41" rx="13.5" ry="7.5" transform="rotate(-34 42 41)" fill="#fff" opacity="0.26"/>' +
        '<circle cx="33" cy="53" r="3.2" fill="#fff" opacity="0.22"/>' +
        `<circle cx="64" cy="70" r="44" fill="none" stroke="url(#r-${u})" stroke-width="5"/>` +
      '</g>' +
      '<circle cx="64" cy="70" r="48" fill="none" stroke="#141416" stroke-width="3.6"/>' +
      inciso +
      '<circle cx="64" cy="70" r="13.5" fill="#17171a"/>' +
      `<circle cx="64" cy="70" r="10" fill="url(#p-${u})"/>` +
      '<circle class="btn-flash" cx="64" cy="70" r="10" fill="#ff2d20" opacity="0"/>' +
      '<circle cx="60.7" cy="66.7" r="2.9" fill="#fff" opacity="0.85"/>' +
      '<circle class="ball-flash" cx="64" cy="70" r="48" fill="#fff" opacity="0"/>' +
    '</svg>';
}

const _ballSTELLE = [
    { top: 10, left: 5,  size: 11, color: '#F2C230', dx: -22, dy: -20, ritardo: 0 },
    { top: 6,  left: 77, size: 9,  color: '#ffffff', dx:  22, dy: -18, ritardo: 70 },
    { top: 70, left: 2,  size: 9,  color: '#ffffff', dx: -20, dy:  20, ritardo: 45 },
    { top: 74, left: 79, size: 12, color: '#F2C230', dx:  21, dy:  21, ritardo: 100 }
];
const _ballCORIANDOLI = [
    { size: 4, color: '#D4342C', dx: -26, dy: -22, ritardo: 0 },
    { size: 3, color: '#3B7DD8', dx:  24, dy: -26, ritardo: 40 },
    { size: 5, color: '#F2C230', dx:  30, dy:   6, ritardo: 20 },
    { size: 3, color: '#639922', dx: -30, dy:   8, ritardo: 60 },
    { size: 4, color: '#D6538F', dx:  12, dy:  28, ritardo: 80 },
    { size: 3, color: '#ffffff', dx: -14, dy:  30, ritardo: 30 }
];

const _ballPARTICELLE = [
    ..._ballSTELLE.map(s => `<span class="pkdx-star" style="top:${s.top}%; left:${s.left}%; width:${s.size}px; height:${s.size}px; background:${s.color};"></span>`),
    ..._ballCORIANDOLI.map(s => `<span class="pkdx-conf" style="top:56.25%; left:50%; margin:${-s.size/2}px 0 0 ${-s.size/2}px; width:${s.size}px; height:${s.size}px; background:${s.color};"></span>`),
].join('');

// La sfera di una tessera, col numero delle cose da fare. Ferma: senza i pezzi che servono alle animazioni.
function _ballSfera(svg, badge, ferma) {
    if (ferma) return `<div class="pkdx-icon-wrap"><div class="pkdx-ball"><div class="pkdx-ball-body">${svg}</div></div>${badge}</div>`;
    return `<div class="pkdx-icon-wrap"><div class="pkdx-ball">
            <span class="pkdx-ball-glow"></span>
            <span class="pkdx-dust"></span>
            <span class="ball-shadow"></span>
            <span class="pkdx-avviso"><i class="a1">!</i><i class="a2">!</i><i class="a3">!</i></span>
            <div class="pkdx-ball-body">${svg}</div>
            <div class="ball-glass"><div class="ball-sweep"></div></div>
            <span class="pkdx-lock-ring"></span>
            <span class="pkdx-lock-ring ring-2"></span>
            ${_ballPARTICELLE}
        </div>${badge}</div>`;
}

function _ballFotogrammiScosse() {
    const a = _ballAMPIEZZA;
    const r = (g) => `rotate(${g}deg)`;
    return [
        { transform: r(0), offset: 0 }, { transform: r(0), offset: 0.06 },
        { transform: r(-a[0]), offset: 0.12 }, { transform: r(0), offset: 0.18 },
        { transform: r(a[0]), offset: 0.24 }, { transform: r(0), offset: 0.30 },
        { transform: r(0), offset: 0.38 },
        { transform: r(a[1]), offset: 0.44 }, { transform: r(0), offset: 0.50 },
        { transform: r(-a[1]), offset: 0.56 }, { transform: r(0), offset: 0.62 },
        { transform: r(0), offset: 0.70 },
        { transform: r(-a[2]), offset: 0.76 }, { transform: r(0), offset: 0.82 },
        { transform: r(a[2]), offset: 0.88 }, { transform: r(0), offset: 0.94 },
        { transform: r(0), offset: 1 }
    ];
}

const _ballLAMPEGGI = [
    { opacity: 0, offset: 0 }, { opacity: 0, offset: 0.27 }, { opacity: 1, offset: 0.31 },
    { opacity: 0, offset: 0.37 }, { opacity: 0, offset: 0.59 }, { opacity: 1, offset: 0.63 },
    { opacity: 0, offset: 0.69 }, { opacity: 0, offset: 0.91 }, { opacity: 1, offset: 0.95 },
    { opacity: 0, offset: 1 }
];

function _ballAttendi(ms) { return new Promise(r => setTimeout(r, ms)); }
const _ballAnimaFinito = (el, f, o) => el.animate(f, o).finished;

function _ballAnimazioniAttive() { return prefAnimWidgetGet() && !prefRiduciAnimazioniGet(); }

// Come nel gioco: la sfera cade, si scuote tre volte e si chiude. Quelle ferme, e le tessere con una foto, si aprono subito.
async function _ballGiocaCattura(tile, comunque = _ballAnimazioniAttive() && prefAnimCatturaGet()) {
    const ball = tile.querySelector('.pkdx-ball'), shadow = ball && ball.querySelector('.ball-shadow');
    if (!shadow || !comunque) return;
    const body   = ball.querySelector('.pkdx-ball-body');
    const glow   = ball.querySelector('.pkdx-ball-glow');
    const dust   = ball.querySelector('.pkdx-dust');
    const sweep  = ball.querySelector('.ball-sweep');
    const flash  = ball.querySelector('.ball-flash');
    const btn    = ball.querySelector('.btn-flash');
    const rings  = ball.querySelectorAll('.pkdx-lock-ring');
    const stars  = ball.querySelectorAll('.pkdx-star');
    const confs  = ball.querySelectorAll('.pkdx-conf');

    const lato = ball.offsetWidth;
    const k = lato / 112;
    const spazioSopra = ball.getBoundingClientRect().top - tile.getBoundingClientRect().top;
    const salto = Math.max(4, Math.min(lato * 0.23, spazioSopra - 2));

    shadow.animate([
        { transform: 'scale(.5, .6)', opacity: 0.1 },
        { transform: 'scale(1.3, 1)', opacity: 0.34, offset: 0.55 },
        { transform: 'scale(1, 1)', opacity: 0.26 }
    ], { duration: _ballTEMPI.lancio, easing: 'cubic-bezier(.3,.7,.4,1)' });

    dust.animate([
        { opacity: 0, transform: 'scale(.4)', offset: 0 },
        { opacity: 0, transform: 'scale(.4)', offset: 0.5 },
        { opacity: 0.8, transform: 'scale(.7)', offset: 0.62 },
        { opacity: 0, transform: 'scale(1.5)' }
    ], { duration: _ballTEMPI.lancio + 160, easing: 'ease-out' });

    await _ballAnimaFinito(body, [
        { transform: `translateY(${-salto}px) scale(.94, 1.06)` },
        { transform: 'translateY(0) scale(1.1, .9)', offset: 0.5 },
        { transform: `translateY(${-salto*0.2}px) scale(.97, 1.03)`, offset: 0.74 },
        { transform: 'translateY(0) scale(1, 1)' }
    ], { duration: _ballTEMPI.lancio, easing: 'cubic-bezier(.35,.65,.35,1)' });

    CSBar.vibra([18, 320, 18, 320, 18]);
    glow.animate(_ballLAMPEGGI, { duration: _ballTEMPI.scosse, easing: 'linear' });
    btn.animate(_ballLAMPEGGI, { duration: _ballTEMPI.scosse, easing: 'linear' });

    shadow.animate([
        { transform: 'translateX(0) scaleX(1)' },
        { transform: `translateX(${2.5*k}px) scaleX(.86)`, offset: .12 },
        { transform: 'translateX(0) scaleX(1)', offset: .18 },
        { transform: `translateX(${-2.5*k}px) scaleX(.86)`, offset: .24 },
        { transform: 'translateX(0) scaleX(1)', offset: .30 },
        { transform: `translateX(${-2*k}px) scaleX(.9)`, offset: .44 },
        { transform: 'translateX(0) scaleX(1)', offset: .50 },
        { transform: `translateX(${2*k}px) scaleX(.9)`, offset: .56 },
        { transform: 'translateX(0) scaleX(1)', offset: .62 },
        { transform: `translateX(${1.4*k}px) scaleX(.94)`, offset: .76 },
        { transform: `translateX(${-1.4*k}px) scaleX(.94)`, offset: .88 },
        { transform: 'translateX(0) scaleX(1)' }
    ], { duration: _ballTEMPI.scosse, easing: 'ease-in-out' });

    await _ballAnimaFinito(body, _ballFotogrammiScosse(), { duration: _ballTEMPI.scosse, easing: 'ease-in-out' });

    CSBar.vibra(20);
    flash.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.12 }, { opacity: 0 }],
        { duration: _ballTEMPI.click, easing: 'ease-out' });

    sweep.animate([
        { opacity: 0, transform: 'rotate(18deg) translateX(0px)' },
        { opacity: 1, transform: `rotate(18deg) translateX(${50*k}px)`, offset: 0.4 },
        { opacity: 0, transform: `rotate(18deg) translateX(${130*k}px)` }
    ], { duration: _ballTEMPI.click, delay: 60, easing: 'cubic-bezier(.2,.7,.3,1)' });

    rings.forEach((anello, r) => {
        anello.animate([
            { opacity: 0.95, transform: 'scale(.7)' },
            { opacity: 0, transform: `scale(${1.7 + r*0.35})` }
        ], { duration: _ballTEMPI.click, delay: r*90, easing: 'ease-out' });
    });

    stars.forEach((stella, i) => {
        const s = _ballSTELLE[i], sx = s.dx * k * 2.4, sy = s.dy * k * 2.4;
        stella.animate([
            { opacity: 0, transform: 'scale(.2) rotate(0deg) translate(0px,0px)' },
            { opacity: 1, transform: `scale(1.1) rotate(45deg) translate(${sx*0.35}px,${sy*0.35}px)`, offset: 0.3 },
            { opacity: 0, transform: `scale(.4) rotate(120deg) translate(${sx}px,${sy}px)` }
        ], { duration: _ballTEMPI.click, delay: s.ritardo, easing: 'ease-out' });
    });

    confs.forEach((conf, j) => {
        const c = _ballCORIANDOLI[j], cx = c.dx * k * 2.4, cy = c.dy * k * 2.4;
        conf.animate([
            { opacity: 0, transform: 'scale(.4) translate(0px,0px)' },
            { opacity: 1, transform: `scale(1) translate(${cx*0.4}px,${cy*0.4}px)`, offset: 0.25 },
            { opacity: 0, transform: `scale(.7) translate(${cx}px,${cy+12*k}px)` }
        ], { duration: _ballTEMPI.click + 120, delay: c.ritardo, easing: 'cubic-bezier(.2,.6,.4,1)' });
    });

    await _ballAnimaFinito(ball, [
        { transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.2 },
        { transform: 'scale(.97)', offset: 0.55 }, { transform: 'scale(1)' }
    ], { duration: _ballTEMPI.click, easing: 'cubic-bezier(.2,.8,.3,1)' });

    await _ballAttendi(70);
}

// I richiami: ogni tanto la sfera di chi ha qualcosa da dire si scuote, con dei punti esclamativi e un alone.
function _ballChiedeAttenzione(id, { stato, dati }) {
    if (id === 'match' || id === 'chat') return stato === 'ok' ? 'forte' : null;
    if (id === 'estensione') return dati && !dati.rilevata ? 'normale' : null;
    if (stato !== 'allerta') return null;
    return id === 'inserimento' || id === 'prezzi' ? 'forte' : 'normale';
}

function _ballGiraSemaforo() {
    if (document.hidden || !_ballAnimazioniAttive() || !_homeInVista()) return;
    let ritardo = 0;
    _pagineHome.flat().forEach(w => {
        const livello = _ballChiedeAttenzione(w.id, _anteprimeHome.get(w.instanceId) || _TESSERA_IN_ATTESA);
        if (!livello) return;
        setTimeout(() => {
            const tessera = document.querySelector(`#phoneWidgetPagine [data-widget-id="${w.instanceId}"]`);
            if (tessera) _ballRichiama(tessera, livello === 'forte');
        }, ritardo);
        ritardo += 260;
    });
}

function _ballRichiama(tessera, forte) {
    const a = forte ? 9 : 5, durata = forte ? 900 : 750;
    const anima = (pezzo, fotogrammi, altro) => {
        const el = tessera.querySelector(pezzo);
        if (el) el.animate(fotogrammi, { duration: durata, easing: 'ease-in-out', ...altro });
    };
    Object.entries(forte ? { a1: 90, a2: 0, a3: 150 } : { a2: 0 }).forEach(([segno, delay]) => anima('.pkdx-avviso .' + segno, [
        { opacity: 0, transform: 'translateY(35%) scale(.3)' },
        { opacity: 1, transform: 'translateY(-12%) scale(1.18)', offset: .2 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: .34 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: .68 },
        { opacity: 0, transform: 'translateY(-30%) scale(.8)' }
    ], { duration: durata + 320, delay, easing: 'cubic-bezier(.25,.9,.35,1)' }));
    anima('.ball-shadow', [
        { transform: 'translateX(0) scaleX(1)' },
        { transform: `translateX(${a * 0.22}px) scaleX(.9)`, offset: .25 },
        { transform: `translateX(${-a * 0.2}px) scaleX(.92)`, offset: .55 },
        { transform: 'translateX(0) scaleX(1)' }
    ]);
    anima('.pkdx-ball-body', [
        { transform: 'rotate(0deg)' },
        { transform: `rotate(${-a}deg)`, offset: .25 },
        { transform: `rotate(${a * .9}deg)`, offset: .55 },
        { transform: `rotate(${-a * .4}deg)`, offset: .8 },
        { transform: 'rotate(0deg)' }
    ]);
    anima('.tile-alone', [{ opacity: 0 }, { opacity: forte ? .5 : .3, offset: .3 }, { opacity: 0 }], { duration: forte ? 1100 : 900 });
}

// Le scelte di Impostazioni.
function _ballApplicaClasseAnimazioni() {
    const ridotte = prefRiduciAnimazioniGet();
    document.body.classList.toggle('senza-anim-widget', !prefAnimWidgetGet() || ridotte);
    document.body.classList.toggle('riduci-animazioni', ridotte);
}

function toggleAnimWidget(attive) {
    prefAnimWidgetSet(attive);
    _ballApplicaClasseAnimazioni();
}

function toggleScritteBall(attive) {
    prefScritteBallSet(attive);
    homeRidisegna();
}
