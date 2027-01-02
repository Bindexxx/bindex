// Home a widget: il catalogo, le misure delle tessere e la disposizione salvata.

// Ogni widget ci si aggiunge dal suo file. Di ognuno: titolo; icona (nell'elenco «Aggiungi»); emblema, il disegno sulla
// Pokéball (ui/widget-render-condiviso.ui.js); breve, il nome scritto sulla Pokéball se il titolo è lungo; tagliaDefault;
// multiIstanza se se ne può mettere più d'uno; preview(w), anche in attesa, che dà { righe, dati, azioni, stato };
// tab, la pagina che apre (di solito quella col suo nome), oppure azione(anteprima, punto, w).
const CATALOGO_WIDGET = {};

const ORDINE_WIDGET_DEFAULT = ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed'];

// Le misure sono in celle, «colonne x righe». Su un telefono le colonne sono meno di sei, ma un widget largo sei riempie la
// pagina anche lì.
const COLONNE_GRIGLIA_WIDGET = 6;
const COLONNE_MAX_WIDGET = 36;
const RIGHE_MAX_WIDGET = 24;
const TAGLIA_BASE_WIDGET = '3x2';
const VERSIONE_LAYOUT_WIDGET = 2;      // nella prima, fino a settembre 2026, le misure andavano da 1x1 a 2x2

function _leggiTaglia(size) {
    const [, col, row] = /^(\d+)x(\d+)$/.exec(size) || [null, 3, 2];
    return { col: Math.max(1, Math.min(COLONNE_MAX_WIDGET, Number(col))), row: Math.max(1, Math.min(RIGHE_MAX_WIDGET, Number(row))) };
}

// Una tessera più stretta di tre colonne o più bassa di due righe è la sola Pokéball, che sta sempre in 2x2.
const _soloPokeball = ({ col, row }) => col < 3 || row < 2;
const _testoTaglia = (t) => (_soloPokeball(t) ? '2x2' : `${t.col}x${t.row}`);

function _formaWidget({ col, row }) {
    if (col >= 5) return row >= 3 ? 'wf-grande' : 'wf-largo';
    return row >= 3 ? 'wf-alto' : 'wf-piccolo';
}

let _layoutWidget = null;
let _layoutWidgetUserId = null;
let _editModeWidget = false;

function _voceLayout(id, altro) {
    return {
        id, instanceId: 'w_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
        visibile: false, size: TAGLIA_BASE_WIDGET, cartaId: null, pagina: 0, v: VERSIONE_LAYOUT_WIDGET, ...altro,
    };
}

function _aggiungiWidgetCatalogoMancanti(lista) {
    Object.entries(CATALOGO_WIDGET).forEach(([id, def]) => {
        if (!def.multiIstanza && !lista.some(w => w.id === id)) lista.push(_voceLayout(id));
    });
    return lista;
}

function _layoutPredefinito() {
    return _aggiungiWidgetCatalogoMancanti(ORDINE_WIDGET_DEFAULT.map(id => _voceLayout(id, { visibile: true })));
}

// Rimette in forma una disposizione salvata: misure vecchie, widget tolti dal catalogo o aggiunti dopo. null se è vuota.
function _normalizzaLayout(salvato) {
    if (!Array.isArray(salvato) || !salvato.length) return null;
    return _aggiungiWidgetCatalogoMancanti(salvato.filter(w => w && CATALOGO_WIDGET[w.id]).map(w => {
        const t = _leggiTaglia(w.size);
        const attuale = w.v === VERSIONE_LAYOUT_WIDGET ? t : { col: Math.min(2, t.col) * 3, row: Math.min(2, t.row) * 2 };
        return _voceLayout(w.id, {
            ...(w.instanceId && { instanceId: w.instanceId }),
            visibile: !!w.visibile,
            size: w.mini ? '2x2' : _testoTaglia(attuale),      // «mini» era la sola Pokéball, prima che dipendesse dalla misura
            cartaId: w.cartaId ?? null,
            pagina: Math.max(0, parseInt(w.pagina, 10) || 0),
        });
    }));
}

async function _caricaLayoutWidget() {
    const userId = await authGetUserId() || null;
    if (userId !== _layoutWidgetUserId) {      // altro profilo su questo browser: si riparte
        clearTimeout(_layoutServerTimer);
        _layoutServerTimer = null;
        _layoutServerLetto = false;
        _layoutServerUltimo = null;
    }
    _layoutWidgetUserId = userId;
    CSBar.setStorage(userId ? prefNotificheChiave(userId) : null);
    if (!userId) {
        _layoutWidget = _layoutPredefinito();
        return;
    }

    // si parte subito dalla copia di questo browser; poi si allinea col server (sql/168)
    let salvato = null;
    try { salvato = JSON.parse(prefWidgetLayoutGet(userId)); } catch (_) { /* illeggibile: come se non ci fosse */ }
    _layoutWidget = _normalizzaLayout(salvato) || _layoutPredefinito();
    if (_testoLayout(_layoutWidget) !== _testoLayout(salvato)) _salvaLayoutWidget(false);
    _allineaLayoutServer();
}

// ───────── Disposizione per profilo e tipo di dispositivo (sql/168, 30/11/2026) ─────────
// Il profilo ha una disposizione per i PC e una per i telefoni, sul server: uguale su tutti i PC
// (e su tutti i telefoni) in cui entra. La copia nel localStorage serve solo a partire subito.
// Telefono = schermo col lato corto sotto i 600 px: lo schermo, non la finestra, così stringere la
// finestra del PC non cambia disposizione. La prima volta vince il primo dispositivo che entra.

function _tipoDispositivoHome() {
    const lato = Math.min(screen.width || 0, screen.height || 0) || Math.min(window.innerWidth, window.innerHeight);
    return lato < 600 ? 'telefono' : 'pc';
}

// Il database rimette i campi in un ordine suo: per confrontare due disposizioni si scrivono sempre in questo.
const _testoLayout = (lista) => JSON.stringify(lista, ['id', 'instanceId', 'visibile', 'size', 'cartaId', 'pagina', 'v']);

let _layoutServerUltimo = null;        // testo dell'ultima disposizione letta dal server o mandata
let _layoutServerLetto = false;        // il server ha risposto almeno una volta per questo profilo
let _layoutServerTimer = null;
let _layoutLocaleGiro = 0;             // cresce a ogni salvataggio: una lettura partita prima non vince
let _layoutServerUltimaLettura = 0;

// La disposizione sul server: null se non ce n'è, undefined se non si è letta.
async function _leggiLayoutServer(userId) {
    try {
        const tipo = _tipoDispositivoHome();
        const tempo = new Promise(r => setTimeout(r, 4000, { error: true }));
        const { data, error } = await Promise.race([userSettingsLayoutHomeGet(userId, tipo), tempo]);
        if (error) return undefined;
        const v = data && data[tipo === 'telefono' ? 'layout_home_telefono' : 'layout_home_pc'];
        return Array.isArray(v) && v.length ? v : null;
    } catch (_) {
        return undefined;
    }
}

async function _allineaLayoutServer() {
    const userId = _layoutWidgetUserId;
    if (!userId) return;
    const giro = _layoutLocaleGiro;
    _layoutServerUltimaLettura = Date.now();
    const server = await _leggiLayoutServer(userId);
    if (userId !== _layoutWidgetUserId || server === undefined) return;
    _layoutServerLetto = true;
    if (server) _layoutServerUltimo = _testoLayout(server);
    // il server non ce l'ha ancora (questo dispositivo è il primo), o hai cambiato la home mentre si leggeva: vale la tua
    if (!server || giro !== _layoutLocaleGiro) { _mandaLayoutServer(); return; }
    if (_layoutServerUltimo === _testoLayout(_layoutWidget) || _editModeWidget) return;      // in modifica ci pensa la prossima lettura
    _layoutWidget = _normalizzaLayout(server);
    prefWidgetLayoutSet(userId, JSON.stringify(_layoutWidget));
    renderWidgetHome();
    _mandaLayoutServer();      // se è cambiata nel rimetterla in forma
}

async function _mandaLayoutServer() {
    clearTimeout(_layoutServerTimer);
    _layoutServerTimer = null;
    const testo = _testoLayout(_layoutWidget);
    if (!_layoutWidgetUserId || testo === _layoutServerUltimo) return;
    try {
        const { error } = await userSettingsUpsertLayoutHome(_layoutWidgetUserId, _tipoDispositivoHome(), _layoutWidget);
        if (error) throw error;
        _layoutServerUltimo = testo;
    } catch (e) {
        console.warn('[home] disposizione non salvata sul server:', e.message || e);
    }
}

// "Ripristina" in Impostazioni: torna la home di base su tutti i dispositivi di questo tipo.
async function _ripristinaLayoutWidgetPredefinito() {
    _layoutWidget = _layoutPredefinito();
    _salvaLayoutWidget(false);
    await _mandaLayoutServer();
}

// Tornando sulla scheda si guarda se un altro dispositivo dello stesso tipo ha cambiato la home.
document.addEventListener('visibilitychange', () => {
    if (document.hidden || !_layoutWidgetUserId || !_layoutWidget) return;
    if (_editModeWidget || _layoutServerTimer) return;
    if (Date.now() - _layoutServerUltimaLettura < 30000) return;
    _allineaLayoutServer();
});

function _salvaLayoutWidget(daAzioneUtente = true) {
    if (!_layoutWidgetUserId) return;
    _layoutLocaleGiro++;
    prefWidgetLayoutSet(_layoutWidgetUserId, JSON.stringify(_layoutWidget));
    // al server solo se l'ha già letto (altrimenti una copia vecchia di questo browser coprirebbe
    // quella buona) o se l'hai cambiata tu
    if (_layoutServerLetto || daAzioneUtente) {
        clearTimeout(_layoutServerTimer);
        _layoutServerTimer = setTimeout(_mandaLayoutServer, 800);
    }
    if (daAzioneUtente) _missioneAggancioPersonalizzaLayout();
}

// Missione "Personalizza" e traguardo "Il tuo telefono": basta un evento al giorno, poi li controlla il giro delle missioni.
let _layoutRegistratoIl = null;

async function _missioneAggancioPersonalizzaLayout() {
    const oggi = MOTORE_MISSIONI.giornoDiRoma();
    if (_layoutRegistratoIl === oggi) return;
    _layoutRegistratoIl = oggi;
    try {
        const userId = await authGetUserId();
        const { error } = userId ? await missioniLayoutModificatoRegistra(userId) : { error: true };
        if (error) { _layoutRegistratoIl = null; return; }
        await _watcherMissioniGiro();
    } catch (e) {
        _layoutRegistratoIl = null;
        console.error('[missioni] registrazione layout modificato:', e);
    }
}
