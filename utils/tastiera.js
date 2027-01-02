// Uso con la tastiera di quello che si clicca ma non è un pulsante vero: righe, riquadri, filtri, tessere.
// Chi ha tabindex="0" e un ruolo (button, checkbox, link) o data-invio si raggiunge con Tab; Invio e la barra
// spaziatrice fanno quello che fa il clic. Se un elenco si ridisegna il cursore resta sulla stessa voce.
// Le finestre aperte dalla tastiera prendono il cursore, lo tengono finché sono aperte, si chiudono con Esc e lo
// ridanno a chi le ha aperte. Con il mouse o con il dito qui non succede niente.
(function () {
    const PREMIBILI = ['[role="button"]', '[role="checkbox"]', '[role="link"]', '[data-invio]'].map(s => s + '[tabindex="0"]').join(', ');
    const NATIVI = 'button, a[href], input, select, textarea';
    const RAGGIUNGIBILI = NATIVI + ', [tabindex="0"]';
    const FINESTRE = '.modal-overlay, #immagineModal, .sh-velo, #ftSessione, #frVisore, #ogVelo, #bustinaCutsceneOverlay';
    const SI_ARRANGIANO = '.avviso-fondo, .csb-backdrop.is-active, .pa-panoramica';      // hanno già tutti i loro tasti
    const ATTESA_MS = 5000;     // quanto si aspetta che torni una voce sparita con un ridisegno

    let daTastiera = false;     // l'ultima cosa usata è la tastiera
    let voce = null;            // dove si è adesso
    let partenza = null;        // dove si era all'ultimo Invio: ci si torna quando si chiude la finestra
    let aperte = [];            // { finestra, da }
    let inCoda = false;

    const visibile = (el) => !!el && el.isConnected && el.getClientRects().length > 0;
    const cursorePerso = () => !document.activeElement || document.activeElement === document.body || !visibile(document.activeElement);
    const finestre = () => [...document.querySelectorAll(FINESTRE)].filter(visibile);
    const raggiungibili = (dove) => [...dove.querySelectorAll(RAGGIUNGIBILI)]
        .filter(el => !el.disabled && el.tabIndex >= 0 && visibile(el) && !el.closest('[inert]'));

    // L'ultima aperta; se si è aperta col mouse, l'ultima nella pagina.
    function inCima() {
        const ora = finestre();
        const mie = aperte.map(v => v.finestra).filter(f => ora.includes(f));
        return mie[mie.length - 1] || ora[ora.length - 1] || null;
    }

    // Dopo un ridisegno la stessa voce è un altro elemento: si riconosce dall'id o da quello che fa il clic.
    const CLICCABILI = '[onclick], [data-clic]';
    const azioneDi = (e) => e.getAttribute('onclick') || `${e.dataset.clic}(${e.dataset.arg || ''}`;
    const conAzione = (prova) => [...document.querySelectorAll(CLICCABILI)].filter(e => prova(azioneDi(e)) && visibile(e));
    // modifica(event, 'id', 'IT') e modifica(event, 'id', 'EN'): il valore è cambiato, il campo è lo stesso. Con un altro
    // id invece è un'altra riga: il cursore non ci va, se no un secondo Invio agirebbe su quella.
    function stessoCampo(a, b) {
        const [x, y] = [a, b].map(t => t.replace(/\((this|event), */, '(').split(','));
        return x.length === y.length && x[0] === y[0] && x.filter((v, i) => v !== y[i]).length === 1;
    }
    function ricorda(el) {
        const riga = el.closest(CLICCABILI);
        const azione = riga && !riga.matches(FINESTRE) ? azioneDi(riga) : null;
        return { el, id: el.id, azione, posto: azione ? conAzione(a => a === azione).indexOf(riga) : 0 };
    }
    function ritrova(v) {
        if (visibile(v.el)) return v.el;
        if (v.id) return document.getElementById(v.id);
        if (!v.azione) return null;
        const uguali = conAzione(a => a === v.azione);
        const simili = uguali.length ? uguali : conAzione(a => stessoCampo(a, v.azione));
        const riga = uguali[v.posto] || uguali[0] || (simili.length === 1 ? simili[0] : null);
        return riga && !riga.matches(RAGGIUNGIBILI) ? riga.querySelector(PREMIBILI) : riga;
    }
    function tornaA(v) {
        const el = v && cursorePerso() ? ritrova(v) : null;
        if (visibile(el)) el.focus();
    }

    function controlla() {
        inCoda = false;
        const ora = finestre();
        const chiuse = aperte.filter(v => !ora.includes(v.finestra));
        aperte = aperte.filter(v => ora.includes(v.finestra));
        chiuse.reverse().forEach(v => tornaA(v.da));
        ora.filter(f => !aperte.some(v => v.finestra === f)).forEach(f => {
            aperte.push({ finestra: f, da: partenza });
            const prima = !f.contains(document.activeElement) && raggiungibili(f)[0];
            if (prima) prima.focus({ preventScroll: true });
        });
        if (!voce || voce.el.isConnected) return;
        voce.persa = voce.persa || performance.now();
        if (performance.now() - voce.persa > ATTESA_MS) voce = null;
        else tornaA(voce);
    }
    new MutationObserver(() => {
        if (!daTastiera || inCoda) return;
        inCoda = true;
        requestAnimationFrame(controlla);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });

    function chiudi(finestra) {
        const x = [...finestra.querySelectorAll('.close-modal-btn, [data-azione="annulla"]')].find(visibile);
        if (x) x.click();
        else if (finestra.matches(CLICCABILI)) finestra.click();
    }

    window.addEventListener('pointerdown', () => { daTastiera = false; voce = null; partenza = null; aperte = []; }, true);

    document.addEventListener('focusin', (e) => {
        if (!daTastiera) return;
        voce = ricorda(e.target);
        // il retro della carta si gira da solo quando Tab arriva sui suoi pulsanti
        const retro = e.target.closest('.flip-card-back');
        if (retro) retro.closest('.flip-card-inner').classList.add('flipped');
    });

    function premi(el) {
        const r = el.getBoundingClientRect();
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    }
    // Tasto premuto nell'istante in cui l'elenco si è ridisegnato da solo e il cursore non è ancora tornato: arriva
    // alla pagina e si perderebbe, invece vale per la voce su cui si era.
    function premiQuellaDiPrima(e) {
        tornaA(voce);
        const el = document.activeElement;
        if (!el || !el.matches(PREMIBILI + ', button, a[href]')) return false;
        e.preventDefault();
        partenza = voce;
        premi(el);
        return true;
    }

    // In cattura: la finestra in cima si guarda prima che qualcun altro la chiuda.
    window.addEventListener('keydown', (e) => {
        if (!e.isTrusted) return;
        if (['Tab', 'Enter', ' ', 'Escape'].includes(e.key)) daTastiera = true;
        if (e.key === 'Enter' || e.key === ' ') {
            if (voce && !voce.el.isConnected && e.target === document.body && !e.repeat && premiQuellaDiPrima(e)) return;
            voce = partenza = ricorda(e.target);
        }
        if ((e.key !== 'Tab' && e.key !== 'Escape') || document.querySelector(SI_ARRANGIANO)) return;
        const finestra = inCima();
        if (!finestra) return;
        if (e.key === 'Escape') {
            if (e.target.matches('textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="range"])')) return;
            setTimeout(() => { if (inCima() === finestra) chiudi(finestra); }, 0);
            return;
        }
        const voci = raggiungibili(finestra);
        if (!voci.length) return;
        const dentro = finestra.contains(document.activeElement);
        if (dentro && voci.indexOf(document.activeElement) !== (e.shiftKey ? 0 : voci.length - 1)) return;
        e.preventDefault();
        voci[e.shiftKey ? voci.length - 1 : 0].focus();
    }, true);

    document.addEventListener('keydown', (e) => {
        const el = e.target;
        if ((e.key !== 'Enter' && e.key !== ' ') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        if (!el.matches || !el.matches(PREMIBILI) || el.matches(NATIVI)) return;
        e.preventDefault();
        if (!e.repeat) premi(el);
    });
})();
