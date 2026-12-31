// Missioni e traguardi: quali missioni escono, e la valutazione.
// Cosa è uscito e cosa è completato lo decide il database, che dà anche i premi: missioni_valuta (sql/211 e 218).

const MOTORE_MISSIONI = {

    NUMERO_MISSIONI_GIORNO: 4,
    NUMERO_MISSIONI_SETTIMANA: 2,

    _hashSemplice(str) {
        let h = 0;
        for (let i = 0; i < str.length; i++) {
            h = ((h << 5) - h + str.charCodeAt(i)) | 0;
        }
        return Math.abs(h);
    },

    // Serve alla tessera della home finché il database non ha risposto. La stessa estrazione la fa lui (_missioni_pool,
    // sql/218): se cambia qui, cambia anche là (prova-missioni.js).
    _estraiDaPool(ownerId, periodo, finestra, numero) {
        const copia = CATALOGO_MISSIONI.filter(m => m.finestra === finestra);
        let s = this._hashSemplice(ownerId + '|' + periodo);
        for (let i = copia.length - 1; i > 0; i--) {
            s = (s * 1103515245 + 12345) & 0x7fffffff;
            const j = s % (i + 1);
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }
        // Alcune chiedono la stessa cosa con un altro nome: ne esce una sola.
        const chiedeUguale = (a, b) => a.metrica === b.metrica && a.valore === b.valore;
        return copia.filter((m, i) => copia.findIndex(x => chiedeUguale(x, m)) === i).slice(0, numero);
    },

    missioniDelGiorno(ownerId, giorno) {
        return this._estraiDaPool(ownerId, giorno, 'giornaliera', this.NUMERO_MISSIONI_GIORNO);
    },

    missioniDellaSettimana(ownerId, settimana) {
        return this._estraiDaPool(ownerId, settimana, 'settimanale', this.NUMERO_MISSIONI_SETTIMANA);
    },

    _oggiDalDatabase: null,   // { giorno, voci }

    missioniDiOggi(ownerId) {
        const oggi = this.giornoDiRoma(), dette = this._oggiDalDatabase;
        return dette && dette.giorno === oggi ? dette.voci : this.missioniDelGiorno(ownerId, oggi);
    },

    // I periodi come li scrive il database: il giorno di Roma ("2026-12-31") e la sua settimana ("2026-W53").
    giornoDiRoma(giorniFa = 0) {
        const p = {};
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
        return new Date(Date.UTC(p.year, p.month - 1, p.day - giorniFa)).toISOString().slice(0, 10);
    },

    settimanaDi(giorno) {
        const giovedi = new Date(giorno + 'T00:00:00Z');   // l'anno della settimana è quello del suo giovedì
        giovedi.setUTCDate(giovedi.getUTCDate() + 3 - (giovedi.getUTCDay() + 6) % 7);
        const anno = giovedi.getUTCFullYear();
        return `${anno}-W${String(1 + Math.floor((giovedi - Date.UTC(anno, 0, 1)) / 604800000)).padStart(2, '0')}`;
    },

    async valutaEAssegna() {
        // Quanti widget diversi ha la home, per "Panoramica completa" (null = non ancora letta).
        const quantiWidget = _layoutWidget && new Set(_layoutWidget.filter(w => w.visibile && CATALOGO_WIDGET[w.id] && !CATALOGO_WIDGET[w.id].bloccato).map(w => w.id)).size;
        const giorno = this.giornoDiRoma();
        const { data, error } = await missioniValuta(quantiWidget);
        if (error) throw error;
        const voci = (catalogo, ids) => (ids || []).map(id => catalogo.find(v => v.id === id)).filter(Boolean);
        this._oggiDalDatabase = { giorno, voci: voci(CATALOGO_MISSIONI, data.missioni.oggi) };
        return {
            dati: data.dati,
            completate: new Set(data.completate),
            traguardiRiscossi: new Set(data.traguardi),
            missioni: {
                oggi: this._oggiDalDatabase.voci,
                settimana: voci(CATALOGO_MISSIONI, data.missioni.settimana),
                mese: voci(CATALOGO_MISSIONI, data.missioni.mese),
            },
            nuoveMissioni: voci(CATALOGO_MISSIONI, data.nuove_missioni),
            nuoviTraguardi: voci(CATALOGO_TRAGUARDI, data.nuovi_traguardi),
        };
    },
};

async function _missioniNotificaCompletamenti(nuoveMissioni, nuoviTraguardi) {
    if (!(nuoveMissioni && nuoveMissioni.length) && !(nuoviTraguardi && nuoviTraguardi.length)) return;
    if (typeof homeRileggi === 'function') homeRileggi();   // le tessere Missioni, Achievement e Polvere

    if (typeof CSBar !== 'undefined') {
        const elenco = (voci) => {
            const t = voci.map(v => v.titolo).filter(Boolean);
            return t.length <= 2 ? t.join(' e ') : t.slice(0, 2).join(', ') + ` e ${t.length - 2 === 1 ? 'un\'altra' : 'altre ' + (t.length - 2)}`;
        };
        const missioni = nuoveMissioni || [], traguardi = nuoviTraguardi || [];
        if (missioni.length >= 3) CSBar.avvisa('missione-completata', { text: `${missioni.length} missioni completate: ${elenco(missioni)}` });
        else missioni.forEach(m => CSBar.avvisa('missione-completata', { text: m.titolo }));
        if (traguardi.length >= 3) CSBar.avvisa('traguardo-sbloccato', { text: `${traguardi.length} traguardi sbloccati: ${elenco(traguardi)}` });
        else traguardi.forEach(t => CSBar.avvisa('traguardo-sbloccato', { text: t.titolo }));
    }

    if (typeof _beep === 'function') _beep(1200, 90);

    if (typeof CSBar !== 'undefined' && typeof CSBar.setCurrency === 'function' && typeof polvereSaldoLeggi === 'function') {
        try {
            const { data: saldo, error } = await polvereSaldoLeggi();
            if (!error) CSBar.setCurrency({ value: saldo || 0 });
        } catch (e) { console.error('[missioni] aggiornamento saldo polvere:', e); }
    }

    if (nuoviTraguardi && nuoviTraguardi.length && typeof _achievementNotificaSblocco === 'function') {
        nuoviTraguardi.forEach((t, i) => {
            setTimeout(() => _achievementNotificaSblocco(t), i * 3500);
        });
    }
}
