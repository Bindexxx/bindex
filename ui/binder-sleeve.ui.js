// Binder: l'editor della sleeve, cioè dove stanno le scritte sul retro delle carte. Caricarla o sceglierla è in ui/binder-design.ui.js.

function applyCardBackFieldState(fieldKey) {
    const el = document.getElementById('cardBackField-' + fieldKey);
    const s = _cardBackFieldState[fieldKey];
    if (!el || !s) return;
    el.style.left = s.left + '%';
    el.style.top = s.top + '%';
    el.querySelector('.cardback-field-content').style.transform = `scale(${s.scale})`;
}

function _cardBackCurrentStageScale() {
    const stage = document.getElementById('cardBackStage');
    return stage.getBoundingClientRect().width / CARD_BACK_W;
}

function _cardBackClampIntoStage(fieldKey) {
    const el = document.getElementById('cardBackField-' + fieldKey);
    const s = _cardBackFieldState[fieldKey];
    const content = el.querySelector('.cardback-field-content');
    const naturalW = content.scrollWidth;
    const naturalH = content.scrollHeight;
    const scaledW = naturalW * s.scale;
    const scaledH = naturalH * s.scale;
    let leftPx = (s.left / 100) * CARD_BACK_W;
    let topPx = (s.top / 100) * CARD_BACK_H;
    leftPx = Math.max(0, Math.min(leftPx, CARD_BACK_W - scaledW));
    topPx = Math.max(0, Math.min(topPx, CARD_BACK_H - scaledH));
    s.left = (leftPx / CARD_BACK_W) * 100;
    s.top = (topPx / CARD_BACK_H) * 100;
    applyCardBackFieldState(fieldKey);
}

function _cardBackRescale() {
    const stageWrap = document.getElementById('cardBackStageWrap');
    const stage = document.getElementById('cardBackStage');
    if (!stageWrap || !stage) return;

    const contenitoreLarghezza = stageWrap.parentElement ? stageWrap.parentElement.clientWidth : stageWrap.clientWidth;
    if (!contenitoreLarghezza) return;
    const scaleW = contenitoreLarghezza / CARD_BACK_W;

    let scaleH = scaleW;
    const modalContent = stageWrap.closest('.modal-content');
    if (modalContent) {
        const rectContent = modalContent.getBoundingClientRect();
        const rectWrap = stageWrap.getBoundingClientRect();
        const RISERVA_SOTTO_CANVAS_PX = 90;
        const MARGINE_FONDO_PX = 16;
        const disponibileVerticale = rectContent.bottom - rectWrap.top - RISERVA_SOTTO_CANVAS_PX - MARGINE_FONDO_PX;
        if (disponibileVerticale > 0) scaleH = disponibileVerticale / CARD_BACK_H;
    }

    const scale = Math.max(0.1, Math.min(scaleW, scaleH));
    stage.style.transform = `scale(${scale})`;
    stageWrap.style.width = (CARD_BACK_W * scale) + 'px';
    stageWrap.style.height = (CARD_BACK_H * scale) + 'px';
}
window.addEventListener('resize', _cardBackRescale);

function _initCardBackDragHandlers() {
    if (_cardBackDragInitDone) return;
    _cardBackDragInitDone = true;

    document.querySelectorAll('.cardback-field').forEach(field => {
        const fieldKey = field.dataset.field;
        let dragging = false;
        let startX = 0, startY = 0, startLeftPx = 0, startTopPx = 0;

        function onDragStart(e) {
            if (e.target.closest('.cardback-resize-handle')) return;
            dragging = true;
            field.classList.add('dragging');
            field.setPointerCapture(e.pointerId);
            startX = e.clientX;
            startY = e.clientY;
            startLeftPx = (_cardBackFieldState[fieldKey].left / 100) * CARD_BACK_W;
            startTopPx = (_cardBackFieldState[fieldKey].top / 100) * CARD_BACK_H;
            e.preventDefault();
        }
        function onDragMove(e) {
            if (!dragging) return;
            const scale = _cardBackCurrentStageScale();
            const dx = (e.clientX - startX) / scale;
            const dy = (e.clientY - startY) / scale;
            _cardBackFieldState[fieldKey].left = ((startLeftPx + dx) / CARD_BACK_W) * 100;
            _cardBackFieldState[fieldKey].top = ((startTopPx + dy) / CARD_BACK_H) * 100;
            _cardBackClampIntoStage(fieldKey);
        }
        function onDragEnd() {
            if (!dragging) return;
            dragging = false;
            field.classList.remove('dragging');
        }
        field.addEventListener('pointerdown', onDragStart);
        field.addEventListener('pointermove', onDragMove);
        field.addEventListener('pointerup', onDragEnd);
        field.addEventListener('pointercancel', onDragEnd);

        const resizeHandle = field.querySelector('.cardback-resize-handle');
        let resizing = false;
        let startScale = 1;

        function onResizeStart(e) {
            e.stopPropagation();
            resizing = true;
            field.classList.add('resizing');
            resizeHandle.setPointerCapture(e.pointerId);
            startScale = _cardBackFieldState[fieldKey].scale;
            startX = e.clientX;
            startY = e.clientY;
            e.preventDefault();
        }
        function onResizeMove(e) {
            if (!resizing) return;
            const scale = _cardBackCurrentStageScale();
            const dx = (e.clientX - startX) / scale;
            const delta = dx / 150;
            let newScale = startScale + delta;
            newScale = Math.max(0.4, Math.min(2.5, newScale));
            _cardBackFieldState[fieldKey].scale = newScale;
            _cardBackClampIntoStage(fieldKey);
        }
        function onResizeEnd() {
            if (!resizing) return;
            resizing = false;
            field.classList.remove('resizing');
        }
        resizeHandle.addEventListener('pointerdown', onResizeStart);
        resizeHandle.addEventListener('pointermove', onResizeMove);
        resizeHandle.addEventListener('pointerup', onResizeEnd);
        resizeHandle.addEventListener('pointercancel', onResizeEnd);
    });
}

// L'editor delle posizioni, con la sleeve di adesso; senza sleeve non si vede.
function _sleeveEditorMostra(media, indirizzo) {
    _cardBackFieldState = media ? JSON.parse(JSON.stringify(media.metadata || DEFAULT_STATE_CARD_BACK)) : null;
    document.getElementById('cardBackEditorWrap').style.display = media ? 'block' : 'none';
    if (!media) return;
    if (indirizzo) document.getElementById('cardBackBgImg').src = indirizzo;
    Object.keys(DEFAULT_STATE_CARD_BACK).forEach(applyCardBackFieldState);
    _initCardBackDragHandlers();
    _cardBackRescale();
    document.getElementById('cardBackPosStato').textContent = '';
}

async function salvaPosizioniSleeveBinderAttivo() {
    const statoEl = document.getElementById('cardBackPosStato');
    const binderId = _binderAttivo, posizioni = _cardBackFieldState;
    if (!posizioni || !binderId) return;

    const userId = await authGetUserId();
    if (!userId) { statoEl.textContent = 'Sessione non valida.'; return; }

    statoEl.textContent = 'Salvataggio…';
    const { error } = await userMediaUpdateMetadata(userId, binderId, 'card_back', posizioni);
    if (!error) _fotoBinder = null;
    statoEl.textContent = error ? ('❌ Errore: ' + error.message) : '✅ Posizioni salvate.';
}

function ripristinaPosizioniSleeveBinderAttivoDefault() {
    if (!_cardBackFieldState) return;
    _cardBackFieldState = JSON.parse(JSON.stringify(DEFAULT_STATE_CARD_BACK));
    Object.keys(DEFAULT_STATE_CARD_BACK).forEach(applyCardBackFieldState);
    document.getElementById('cardBackPosStato').textContent = 'Posizioni ripristinate ai valori di default. Ricordati di premere "Salva posizioni".';
}
