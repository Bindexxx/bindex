// Stato di Collezione e Wishlist: dati, filtri, carta in modifica.

let carteReali = [];
        let prodottiSealedReali = [];
        let _cartaInModifica = null;
        let _filtriTipo = { carte: true, sealed: true, wishlist: false };
        const SOGLIA_GIORNI_PREZZO_SCADUTO = 7;
        let _elencoPrezziScaduti = [];
        let _graficoPrezzoChart = null;
