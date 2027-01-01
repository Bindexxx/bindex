// Stato di Collezione e Wishlist: dati, filtri, carta in modifica.

let carteReali = [];
        let prodottiSealedReali = [];
        // Le carte che fanno il valore della collezione, senza quelle dei binder esclusi.
        const carteNelValore = () => carteReali.filter(c => c.tabella === 'carte' && !c.esclusoValore);
        const valoreCarteESealed = () => valoreDi(carteNelValore()) + valoreDi(prodottiSealedReali);
        let _cartaInModifica = null;
        let _filtriTipo = { carte: true, sealed: true, wishlist: false };
        const SOGLIA_GIORNI_PREZZO_SCADUTO = 7;
        let _elencoPrezziScaduti = [];
        let _graficoPrezzoChart = null;
