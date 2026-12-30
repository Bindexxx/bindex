// Navigazione principale: schede e menu.

function handleChangelogClick() {
            changelogClicks++;
            if (changelogClicks >= 3) {
                document.getElementById('bulbasaurModal').style.display = 'flex';
                changelogClicks = 0;
            }
        }

        function closeBulbasaurModal() {
            document.getElementById('bulbasaurModal').style.display = 'none';
        }

        function openDrawer() {
            document.getElementById('drawerOverlay').classList.add('open');
            document.getElementById('sidebar').classList.add('open');
        }

        function closeDrawer() {
            document.getElementById('drawerOverlay').classList.remove('open');
            document.getElementById('sidebar').classList.remove('open');
        }

        function _applicaStatoSidebarCompressa(compressa) {
            document.body.classList.toggle('sidebar-collapsed', compressa);
            const icona = document.getElementById('sidebarCollapseIcon');
            if (icona) icona.className = compressa ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left';
        }

        function toggleSidebarCollapse() {
            const compressa = !document.body.classList.contains('sidebar-collapsed');
            _applicaStatoSidebarCompressa(compressa);
            prefSidebarCompressaSet(compressa);
        }
        _applicaStatoSidebarCompressa(prefSidebarCompressaGet());

        function switchTab(tabId, element) {
            currentMode = tabId;
            highlightedRowId = null;

            prefActiveTabSet(tabId);

            document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
            document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
            document.querySelectorAll('.drawer-item').forEach(item => item.classList.remove('active'));

            document.getElementById('visualizzazione').classList.add('active');

            if (typeof caricaProdottiSealedReali === 'function') {
                caricaProdottiSealedReali().then(() => { if (currentMode === tabId) filterTable(); }).catch(() => {});
            }

            if (element) element.classList.add('active');
            const mobileBtn = document.getElementById(`mNav-${tabId}`);
            if (mobileBtn) mobileBtn.classList.add('active');
            closeDrawer();

            document.getElementById('rigaToggleTipo').style.display = tabId === 'visualizzazione' ? 'flex' : 'none';

            const pannelloMatch = document.getElementById('pannelloMatch');
            if (tabId === 'scambio' || tabId === 'wishlist') {
                pannelloMatch.style.display = 'block';
                caricaMatch(tabId);
            } else {
                pannelloMatch.style.display = 'none';
            }

            const qrBtn = document.getElementById('btnShowQrCode');
            const locFilter = document.getElementById('filterLocation');
            const contFilter = document.getElementById('filterContenitore');   // sql/162
            if (contFilter) contFilter.value = '';

            if (tabId === 'scambio') {
                qrBtn.style.display = 'inline-flex';
                locFilter.value = '';
                locFilter.disabled = true;
                document.getElementById('statLabelCount').innerText = 'In Scambio';
            } else if (tabId === 'wishlist') {
                qrBtn.style.display = 'inline-flex';
                locFilter.value = '';
                locFilter.disabled = true;
                document.getElementById('statLabelCount').innerText = 'In Wishlist';
            } else if (tabId === 'sealed') {
                qrBtn.style.display = 'none';
                locFilter.value = '';
                locFilter.disabled = false;
                document.getElementById('statLabelCount').innerText = 'Sealed';
            } else {
                qrBtn.style.display = 'none';
                locFilter.value = '';
                locFilter.disabled = false;
                document.getElementById('statLabelCount').innerText = 'Carte Totali';
            }

            if (tabId === 'inserimento' || tabId === 'prezzi' || tabId === 'impostazioni' || tabId === 'binder' || tabId === 'home') {
                document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
                document.getElementById(tabId).classList.add('active');
                if (tabId === 'prezzi' && !_locationCaricate) caricaListaLocationCheckbox();
                if (tabId === 'prezzi' && typeof prezziCaricaControlli === 'function') prezziCaricaControlli();
                if (tabId === 'prezzi' && !_scaffaliSealedCaricati) caricaListaScaffaliCheckboxSealed();
                if (tabId === 'inserimento') caricaInserimento().then(ok => {
                    if (!ok) return;
                    if (!_locationComuneCaricata) caricaSelectLocationComune();
                    caricaCarteConProblemi();
                });
                if (tabId === 'binder') {   }
                if (tabId === 'home') { caricaAvvisiHome(); caricaUltimaSincronizzazioneHome(); caricaAttivitaRecentiHome(); renderBinderInPrimoPianoHome(); }
            } else {
                filterTable();
            }
        }

// Zoom con le dita permesso ovunque. Su iPhone e iPad Safari ingrandisce da solo la pagina quando
// si tocca un campo piccolo: lì maximum-scale=1 toglie solo quello, le dita funzionano lo stesso.
(function () {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const meta = document.querySelector('meta[name="viewport"]');
    if (ios && meta && !/maximum-scale/.test(meta.content)) meta.content += ', maximum-scale=1.0';
})();
