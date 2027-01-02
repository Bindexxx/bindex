// Stato di Collezione e Wishlist: dati, filtri, carta in modifica.

let carteReali = [];
        let prodottiSealedReali = [];
        const carteInCollezione = () => carteReali.filter(c => c.tabella === 'carte');
        // Le carte che fanno il valore della collezione, senza quelle dei binder esclusi.
        const carteNelValore = () => carteInCollezione().filter(c => !c.esclusoValore);
        const valoreCarteESealed = () => valoreDi(carteNelValore()) + valoreDi(prodottiSealedReali);
        let _cartaInModifica = null;
        let _filtriTipo = { carte: true, sealed: true, wishlist: false };
        const SOGLIA_GIORNI_PREZZO_SCADUTO = 7;
        let _elencoPrezziScaduti = [];
        let _graficoPrezzoChart = null;
