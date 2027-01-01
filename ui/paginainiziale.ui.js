// Home a widget: motore principale.

const CATALOGO_WIDGET = {};

const ORDINE_WIDGET_DEFAULT = ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed'];
const MAX_WIDGET_VISIBILI = Infinity;

const COLONNE_GRIGLIA_WIDGET = 6;

const COLONNE_MAX_WIDGET = 36;

const RIGHE_MAX_WIDGET = 24;

const CELLE_MIN_PER_SFERA = 3;

function _correggiTagliaZonaIcona(col, row) {
    const zonaIcona = col < CELLE_MIN_PER_SFERA || row < 2;
    if (!zonaIcona) return { col, row };
    return { col: 2, row: 2 };
}

const VERSIONE_LAYOUT_WIDGET = 2;

function _formaWidget(col, row) {
    const largo = col >= 5;
    const alto = row >= 3;
    if (largo && alto) return 'wf-grande';
    if (largo) return 'wf-largo';
    if (alto) return 'wf-alto';
    return 'wf-piccolo';
}

function _tagliaDiNascita(id) {
    const def = CATALOGO_WIDGET[id];
    const t = def && def.tagliaDefault;
    if (!t) return '3x2';
    const letta = _leggiTaglia(t);
    return letta.col + 'x' + letta.row;
}

function _leggiTaglia(size) {
    const m = /^(\d+)x(\d+)$/.exec(String(size || ''));
    if (!m) return { col: 3, row: 2 };
    const col = Math.max(1, Math.min(COLONNE_MAX_WIDGET, parseInt(m[1], 10)));
    const row = Math.max(1, Math.min(RIGHE_MAX_WIDGET, parseInt(m[2], 10)));
    return { col, row };
}

function _migraTagliaWidget(size) {
    const m = /^(\d+)x(\d+)$/.exec(String(size || ''));
    if (!m) return '3x2';
    const col = Math.max(1, Math.min(2, parseInt(m[1], 10))) * 3;
    const row = Math.max(1, Math.min(2, parseInt(m[2], 10))) * 2;
    return col + 'x' + row;
}

let _layoutWidget = null;
let _layoutWidgetUserId = null;
let _editModeWidget = false;
let _menuSpostaWidgetApertoId = null;
let _pollingWidgetInterval = null;
let _pollingWidgetIntervalLento = null;
let _resizeCorniceTimeout = null;
let _primoRenderWidgetFatto = false;

function _nuovoInstanceId() {
    return 'w_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function _aggiungiWidgetCatalogoMancanti(lista) {
    Object.entries(CATALOGO_WIDGET).forEach(([id, def]) => {
        if (def.multiIstanza) return;
        if (!lista.find(w => w.id === id)) lista.push({ id, instanceId: _nuovoInstanceId(), visibile: false, size: '3x2', mini: false, cartaId: null, pagina: 0, v: VERSIONE_LAYOUT_WIDGET });
    });
    return lista;
}

function _layoutPredefinito() {
    return _aggiungiWidgetCatalogoMancanti(ORDINE_WIDGET_DEFAULT.map(id => ({ id, instanceId: _nuovoInstanceId(), visibile: true, size: '3x2', mini: false, cartaId: null, pagina: 0, v: VERSIONE_LAYOUT_WIDGET })));
}

// Rimette in forma una disposizione salvata (taglie vecchie, id mancanti, widget non più esistenti).
// Restituisce { lista, cambiato } oppure null se non c'è niente di usabile.
function _normalizzaLayout(salvato) {
    if (!Array.isArray(salvato) || salvato.length === 0) return null;
    let cambiato = false;
    const validi = salvato
        .filter(w => w && CATALOGO_WIDGET[w.id])
        .map(w => {
            if (!w.instanceId) cambiato = true;
            let size;
            if (w.v === VERSIONE_LAYOUT_WIDGET) {
                const t = _leggiTaglia(w.size);
                const corretta = _correggiTagliaZonaIcona(t.col, t.row);
                if (corretta.col !== t.col || corretta.row !== t.row) cambiato = true;
                size = corretta.col + 'x' + corretta.row;
            } else {
                cambiato = true;
                size = _migraTagliaWidget(w.size);
            }
            return {
                id: w.id,
                instanceId: w.instanceId || _nuovoInstanceId(),
                visibile: !!w.visibile,
                size: size,
                mini: !!w.mini,
                cartaId: w.cartaId != null ? w.cartaId : null,
                pagina: Math.max(0, parseInt(w.pagina, 10) || 0),
                v: VERSIONE_LAYOUT_WIDGET,
            };
        });
    _aggiungiWidgetCatalogoMancanti(validi);
    return { lista: validi, cambiato };
}

async function _caricaLayoutWidget() {
    const userId = await authGetUserId();
    if ((userId || null) !== _layoutWidgetUserId) {      // altro profilo su questo browser: si riparte
        clearTimeout(_layoutServerTimer);
        _layoutServerTimer = null;
        _layoutServerLetto = false;
        _layoutServerUltimo = null;
    }
    _layoutWidgetUserId = userId || null;
    if (typeof CSBar !== 'undefined') CSBar.setStorage(userId ? prefNotificheChiave(userId) : null);
    if (!_layoutWidgetUserId) {
        _layoutWidget = _layoutPredefinito();
        return;
    }

    // si parte subito dalla copia di questo browser; poi si allinea col server (sql/168)
    let salvato = null;
    try { salvato = JSON.parse(prefWidgetLayoutGet(_layoutWidgetUserId) || 'null'); } catch (_) { salvato = null; }
    const n = _normalizzaLayout(salvato);
    if (!n) {
        _layoutWidget = _layoutPredefinito();
        _salvaLayoutWidget(false);
    } else {
        _layoutWidget = n.lista;
        if (n.cambiato) _salvaLayoutWidget(false);
    }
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
const _testoLayout = (lista) => JSON.stringify(lista, ['id', 'instanceId', 'visibile', 'size', 'mini', 'cartaId', 'pagina', 'v']);

let _layoutServerUltimo = null;        // testo dell'ultima disposizione letta dal server o mandata
let _layoutServerLetto = false;        // il server ha risposto almeno una volta per questo profilo
let _layoutServerTimer = null;
let _layoutLocaleGiro = 0;             // cresce a ogni salvataggio: una lettura partita prima non vince
let _layoutServerUltimaLettura = 0;

async function _leggiLayoutServer(userId) {
    try {
        const tipo = _tipoDispositivoHome();
        const tempo = new Promise(r => setTimeout(() => r({ data: null, error: { message: 'tempo scaduto' } }), 4000));
        const { data, error } = await Promise.race([userSettingsLayoutHomeGet(userId, tipo), tempo]);
        if (error) return { ok: false };
        const v = data ? data[tipo === 'telefono' ? 'layout_home_telefono' : 'layout_home_pc'] : null;
        return { ok: true, layout: Array.isArray(v) && v.length ? v : null };
    } catch (_) {
        return { ok: false };
    }
}

async function _allineaLayoutServer() {
    const userId = _layoutWidgetUserId;
    if (!userId || typeof userSettingsLayoutHomeGet !== 'function') return;
    const giro = _layoutLocaleGiro;
    _layoutServerUltimaLettura = Date.now();
    const server = await _leggiLayoutServer(userId);
    if (userId !== _layoutWidgetUserId || !server.ok) return;
    if (!_layoutServerLetto) _layoutServerLetto = true;
    if (!server.layout) {                       // il server non ce l'ha ancora: questo dispositivo è il primo
        _mandaLayoutServer();
        return;
    }
    const testo = _testoLayout(server.layout);
    _layoutServerUltimo = testo;
    if (giro !== _layoutLocaleGiro) {           // hai cambiato la home mentre si leggeva: vince la tua
        _mandaLayoutServer();
        return;
    }
    if (testo === _testoLayout(_layoutWidget)) return;
    const n = _normalizzaLayout(server.layout);
    if (!n) return;
    if (_editModeWidget) return;                // non si cambia sotto le mani; ci pensa la prossima lettura
    _layoutWidget = n.lista;
    prefWidgetLayoutSet(userId, JSON.stringify(_layoutWidget));
    if (typeof _paginaWidgetCorrente !== 'undefined') {
        const ultima = Math.max(0, ..._layoutWidget.filter(w => w.visibile).map(w => w.pagina || 0));
        if (_paginaWidgetCorrente > ultima) _paginaWidgetCorrente = 0;
    }
    if (typeof renderWidgetHome === 'function') renderWidgetHome();
    // rimessa in forma (taglie vecchie, widget nuovi del catalogo): il server si allinea
    if (_testoLayout(_layoutWidget) !== testo) _mandaLayoutServer();
}

function _programmaInvioLayoutServer() {
    clearTimeout(_layoutServerTimer);
    _layoutServerTimer = setTimeout(_mandaLayoutServer, 800);
}

async function _mandaLayoutServer() {
    clearTimeout(_layoutServerTimer);
    _layoutServerTimer = null;
    const userId = _layoutWidgetUserId;
    if (!userId || !Array.isArray(_layoutWidget) || typeof userSettingsUpsertLayoutHome !== 'function') return;
    const testo = _testoLayout(_layoutWidget);
    if (testo === _layoutServerUltimo) return;
    try {
        const { error } = await userSettingsUpsertLayoutHome(userId, _tipoDispositivoHome(), _layoutWidget);
        if (error) { console.warn('[home] disposizione non salvata sul server:', error.message); return; }
        _layoutServerUltimo = testo;
    } catch (e) {
        console.warn('[home] disposizione non salvata sul server:', e);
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
    if (document.visibilityState !== 'visible' || !_layoutWidgetUserId || !_layoutWidget) return;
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
    if (_layoutServerLetto || daAzioneUtente) _programmaInvioLayoutServer();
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

function _vibraSeSupportato(ms) {
    if (typeof CSBar !== 'undefined') CSBar.vibra(ms);      // se non l'hai spenta in Impostazioni
}
