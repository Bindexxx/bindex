// L'istantanea del valore della collezione, una al giorno: si scrive poco dopo l'apertura e si aggiorna ogni ora.

async function _istantaneaValore() {
    const userId = await authGetUserId();
    const pronta = userId && carteReali.length && !_carteDaCache;       // quelle salvate sul dispositivo possono essere vecchie
    const fatta = pronta && !(await storicoValoreRegistraOggi(userId)).error;
    setTimeout(_istantaneaValore, fatta ? 3600000 : 60000);
}

window.addEventListener('load', () => setTimeout(_istantaneaValore, 25000));
