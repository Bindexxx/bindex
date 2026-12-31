// Avvisi e conferme con la grafica del sito, al posto di alert/confirm/prompt.

const _AVVISI_ICONE = { ok: 'fa-circle-check', errore: 'fa-triangle-exclamation', info: 'fa-circle-info' };
// icone a immagine (opz.icona) al posto di quella del tipo: il Caterpie della segnalazione bug
const _AVVISI_IMMAGINI = { caterpie: 'assets/icone/caterpie.png' };

function _avvisoIcona(tipo, immagine) {
    if (immagine && _AVVISI_IMMAGINI[immagine]) {
        const img = document.createElement('img');
        img.className = 'ico-caterpie';
        img.src = _AVVISI_IMMAGINI[immagine];
        img.alt = '';
        img.setAttribute('aria-hidden', 'true');
        return img;
    }
    const i = document.createElement('i');
    i.className = 'fa-solid ' + (_AVVISI_ICONE[tipo] || _AVVISI_ICONE.info);
    i.setAttribute('aria-hidden', 'true');
    return i;
}
let _avvisiFila = Promise.resolve();

function _avvisiPila() {
    let pila = document.getElementById('avvisiPila');
    if (!pila) {
        pila = document.createElement('div');
        pila.id = 'avvisiPila';
        pila.setAttribute('role', 'status');
        pila.setAttribute('aria-live', 'polite');
        document.body.appendChild(pila);
    }
    return pila;
}

function _avvisoTipoDaTesto(testo) {
    const t = String(testo || '').trim();
    if (/^(❌|⚠️|⚠|⛔|🚫)/.test(t) || /^(errore|impossibile|non riesco|non è stato possibile)/i.test(t)) return 'errore';
    if (/^(✓|✔|✅|✅️|🎉|📋)/.test(t)) return 'ok';
    return 'info';
}

function _avvisoPulisci(testo) {
    return String(testo == null ? '' : testo).replace(/^\s*(❌|⚠️|⚠|✅|✓|✔️|✔)\s*/u, '')
        .replace(/new row for relation "\w+" violates check constraint "\w+_limiti\w*"/, 'un testo è troppo lungo o un numero è fuori misura'); // sql/215
}

function _avvisoCreaBolla(testo, opz) {
    const tipo = opz.tipo || _avvisoTipoDaTesto(testo);
    const bolla = document.createElement('div');
    bolla.className = 'avviso-bolla avviso-' + tipo;
    const icona = _avvisoIcona(tipo, opz.icona);
    const corpo = document.createElement('span');
    corpo.className = 'avviso-testo';
    corpo.textContent = _avvisoPulisci(testo);
    bolla.append(icona, corpo);
    if (opz.azione && opz.azione.etichetta && typeof opz.azione.fn === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'avviso-azione';
        btn.textContent = opz.azione.etichetta;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (btn.disabled) return;
            btn.disabled = true;
            if (!opz.fisso) _avvisoChiudiBolla(bolla);
            try { opz.azione.fn(); } catch (err) { console.error('[avvisi] azione:', err); }
            if (opz.fisso) setTimeout(() => { btn.disabled = false; }, 1500);
        });
        bolla.appendChild(btn);
    }
    if (!opz.fisso || opz.chiudibile) {
        const chiudi = document.createElement('button');
        chiudi.type = 'button';
        chiudi.className = 'avviso-chiudi';
        chiudi.setAttribute('aria-label', 'Chiudi');
        chiudi.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
        chiudi.addEventListener('click', (e) => { e.stopPropagation(); _avvisoChiudiBolla(bolla); });
        bolla.appendChild(chiudi);
    }
    return bolla;
}

function _avvisoChiudiBolla(bolla) {
    if (!bolla || bolla._chiusa) return;
    bolla._chiusa = true;
    clearTimeout(bolla._timer);
    bolla.classList.add('avviso-esce');
    setTimeout(() => bolla.remove(), 220);
}

function avvisoBreve(testo, opz) {
    opz = opz || {};
    const pila = _avvisiPila();
    const bolla = _avvisoCreaBolla(testo, opz);
    pila.appendChild(bolla);
    const bolle = [...pila.querySelectorAll('.avviso-bolla:not(.avviso-fisso)')].filter(b => !b._chiusa);
    bolle.slice(0, Math.max(0, bolle.length - 4)).forEach(_avvisoChiudiBolla);
    const tipo = opz.tipo || _avvisoTipoDaTesto(testo);
    const durata = opz.durata || (opz.azione ? 6000 : (tipo === 'errore' ? 6500 : 3800));
    bolla._timer = setTimeout(() => _avvisoChiudiBolla(bolla), durata);
    bolla.addEventListener('pointerenter', () => clearTimeout(bolla._timer));
    bolla.addEventListener('pointerleave', () => { if (!bolla._chiusa) bolla._timer = setTimeout(() => _avvisoChiudiBolla(bolla), 2500); });
    return { chiudi: () => _avvisoChiudiBolla(bolla) };
}

function mostraAvviso(testo, opz) {
    const t = String(testo == null ? '' : testo);
    if (t.length > 110 || t.includes('\n')) return mostraMessaggio({ testo: _avvisoPulisci(t), tipo: (opz && opz.tipo) || _avvisoTipoDaTesto(t), icona: opz && opz.icona });
    avvisoBreve(t, opz);
    return Promise.resolve();
}

function avvisoFisso(id, testo, opz) {
    opz = Object.assign({}, opz || {}, { fisso: true });
    const pila = _avvisiPila();
    const vecchia = pila.querySelector('.avviso-fisso[data-id="' + String(id).replace(/[^a-z0-9_-]/gi, '') + '"]');
    const bolla = _avvisoCreaBolla(testo, opz);
    bolla.classList.add('avviso-fisso');
    bolla.dataset.id = String(id).replace(/[^a-z0-9_-]/gi, '');
    if (vecchia) vecchia.replaceWith(bolla);
    else pila.insertBefore(bolla, pila.firstChild);
}

function avvisoFissoTogli(id) {
    const pila = document.getElementById('avvisiPila');
    if (!pila) return;
    const bolla = pila.querySelector('.avviso-fisso[data-id="' + String(id).replace(/[^a-z0-9_-]/gi, '') + '"]');
    if (bolla) _avvisoChiudiBolla(bolla);
}

function _avvisoFinestra(costruisci) {
    const turno = _avvisiFila.then(() => new Promise(resolve => {
        const fondo = document.createElement('div');
        fondo.className = 'avviso-fondo';
        const box = document.createElement('div');
        box.className = 'avviso-finestra';
        box.setAttribute('role', 'alertdialog');
        box.setAttribute('aria-modal', 'true');
        fondo.appendChild(box);
        const giaAttivo = document.activeElement;
        let chiusa = false;
        const chiudi = (valore) => {
            if (chiusa) return;
            chiusa = true;
            document.removeEventListener('keydown', tasti, true);
            fondo.classList.add('avviso-esce');
            setTimeout(() => fondo.remove(), 180);
            try { if (giaAttivo && giaAttivo.focus) giaAttivo.focus({ preventScroll: true }); } catch (_) {   }
            resolve(valore);
        };
        const ctl = costruisci(box, chiudi);
        const tasti = (e) => {
            if (e.key === 'Tab') {
                const voci = [...box.querySelectorAll('button, input, select, textarea')].filter(el => !el.disabled);
                if (!voci.length) return;
                const i = voci.indexOf(document.activeElement);
                const prossimo = e.shiftKey ? (i <= 0 ? voci.length - 1 : i - 1) : (i === voci.length - 1 ? 0 : i + 1);
                e.preventDefault();
                voci[prossimo].focus();
                return;
            }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); chiudi(ctl.annulla()); }
            else if (e.key === 'Enter' && !e.shiftKey && !(e.target && e.target.tagName === 'TEXTAREA')) {
                if (e.target && e.target.classList && e.target.classList.contains('avviso-annulla')) return;
                e.preventDefault(); e.stopPropagation(); chiudi(ctl.conferma());
            }
        };
        document.addEventListener('keydown', tasti, true);
        fondo.addEventListener('click', (e) => { if (e.target === fondo) chiudi(ctl.annulla()); });
        document.body.appendChild(fondo);
        setTimeout(() => { try { (ctl.fuoco || box).focus({ preventScroll: true }); } catch (_) {   } }, 0);
    }));
    _avvisiFila = turno.catch(() => {});
    return turno;
}

function _avvisoTitolo(box, testoTitolo, tipo, immagine) {
    if (!testoTitolo && !tipo && !immagine) return;
    const h = document.createElement('h3');
    h.className = 'avviso-titolo';
    if (tipo || immagine) h.appendChild(_avvisoIcona(tipo, immagine));
    const s = document.createElement('span');
    s.textContent = testoTitolo || (tipo === 'errore' ? 'Attenzione' : (tipo === 'ok' ? 'Fatto' : 'Avviso'));
    h.appendChild(s);
    box.appendChild(h);
}

function _avvisoParagrafo(box, testo) {
    if (testo == null || testo === '') return;
    const p = document.createElement('p');
    p.className = 'avviso-corpo';
    p.textContent = String(testo);
    box.appendChild(p);
}

function _avvisoBottoni(box, voci) {
    const riga = document.createElement('div');
    riga.className = 'avviso-bottoni';
    const creati = voci.map(v => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = v.classe;
        b.textContent = v.etichetta;
        b.addEventListener('click', v.fn);
        riga.appendChild(b);
        return b;
    });
    box.appendChild(riga);
    return creati;
}

function mostraMessaggio(opz) {
    opz = opz || {};
    return _avvisoFinestra((box, chiudi) => {
        _avvisoTitolo(box, opz.titolo, opz.tipo || 'info', opz.icona);
        _avvisoParagrafo(box, opz.testo);
        const [ok] = _avvisoBottoni(box, [{ etichetta: opz.conferma || 'OK', classe: 'btn-main', fn: () => chiudi(undefined) }]);
        return { conferma: () => undefined, annulla: () => undefined, fuoco: ok };
    });
}

function chiediConferma(opz) {
    opz = typeof opz === 'string' ? { testo: opz } : (opz || {});
    return _avvisoFinestra((box, chiudi) => {
        _avvisoTitolo(box, opz.titolo || 'Confermi?', null);
        _avvisoParagrafo(box, opz.testo);
        const [, ok] = _avvisoBottoni(box, [
            { etichetta: opz.annulla || 'Annulla', classe: 'btn-secondary avviso-annulla', fn: () => chiudi(false) },
            { etichetta: opz.conferma || 'Conferma', classe: opz.pericolo ? 'btn-main avviso-pericolo' : 'btn-main', fn: () => chiudi(true) },
        ]);
        return { conferma: () => true, annulla: () => false, fuoco: ok };
    });
}

function _avvisoSuggerimenti(box, campo, valori) {
    if (!Array.isArray(valori) || !valori.length) return;
    const lista = document.createElement('datalist');
    lista.id = 'avvisoSuggerimenti' + Date.now();
    valori.forEach(v => lista.appendChild(new Option('', String(v))));
    campo.setAttribute('list', lista.id);
    box.appendChild(lista);
}

function chiediTesto(opz) {
    opz = typeof opz === 'string' ? { testo: opz } : (opz || {});
    return _avvisoFinestra((box, chiudi) => {
        _avvisoTitolo(box, opz.titolo || 'Scrivi', null, opz.icona);
        _avvisoParagrafo(box, opz.testo);
        const campo = document.createElement(opz.multiriga ? 'textarea' : 'input');
        if (opz.multiriga) campo.rows = 7; else campo.type = opz.tipo || 'text';
        campo.className = 'avviso-campo';
        campo.value = opz.valore == null ? '' : String(opz.valore);
        if (opz.segnaposto) campo.placeholder = opz.segnaposto;
        if (opz.maxLength) campo.maxLength = opz.maxLength;
        if (opz.tipo === 'number' || opz.numerico) campo.inputMode = 'decimal';
        campo.autocomplete = 'off';
        _avvisoSuggerimenti(box, campo, opz.opzioni);
        box.appendChild(campo);
        _avvisoBottoni(box, [
            { etichetta: opz.annulla || 'Annulla', classe: 'btn-secondary avviso-annulla', fn: () => chiudi(null) },
            { etichetta: opz.conferma || 'OK', classe: 'btn-main', fn: () => chiudi(campo.value) },
        ]);
        setTimeout(() => { try { campo.select(); } catch (_) {   } }, 0);
        return { conferma: () => campo.value, annulla: () => null, fuoco: campo };
    });
}

// Una domanda con più campi: { nome, etichetta, valore, segnaposto, opzioni }, con tendina: true per scegliere solo fra le
// opzioni. Il primo prende tutta la riga, gli altri vanno a due a due. Restituisce { nome: valore } o null.
function chiediCampi(opz) {
    return _avvisoFinestra((box, chiudi) => {
        _avvisoTitolo(box, opz.titolo, null);
        _avvisoParagrafo(box, opz.testo);
        const griglia = document.createElement('div');
        griglia.className = 'avviso-campi';
        box.appendChild(griglia);
        const campi = opz.campi.map(c => {
            const etichetta = document.createElement('label');
            etichetta.textContent = c.etichetta;
            const campo = document.createElement(c.tendina ? 'select' : 'input');
            campo.className = 'avviso-campo';
            campo.autocomplete = 'off';
            if (c.tendina) c.opzioni.forEach(v => campo.add(new Option(v, v)));
            else { _avvisoSuggerimenti(box, campo, c.opzioni); campo.placeholder = c.segnaposto || ''; }
            campo.value = c.valore || '';
            etichetta.appendChild(campo);
            griglia.appendChild(etichetta);
            return campo;
        });
        const valori = () => Object.fromEntries(opz.campi.map((c, i) => [c.nome, campi[i].value.trim()]));
        _avvisoBottoni(box, [
            { etichetta: 'Annulla', classe: 'btn-secondary avviso-annulla', fn: () => chiudi(null) },
            { etichetta: opz.conferma || 'OK', classe: 'btn-main', fn: () => chiudi(valori()) },
        ]);
        return { conferma: valori, annulla: () => null, fuoco: campi[0] };
    });
}
