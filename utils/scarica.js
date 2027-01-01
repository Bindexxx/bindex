// I file che si scaricano: l'esportazione dei dati, il modello per l'importazione, gli elenchi dell'Admin.

// Il giorno di una data, nell'ora di chi guarda: «2027-01-31».
function giornoISO(data = new Date()) {
    return [data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0')].join('-');
}

function scaricaFile(nome, contenuto, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenuto], { type: tipo + ';charset=utf-8' }));
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Una tabella come la apre Excel in italiano: punto e virgola fra le colonne, virgola nei decimali, e in testa il segno che
// fa leggere bene le lettere accentate. Un testo che comincia come una formula prende un apostrofo davanti, o Excel la esegue.
function scaricaCsv(nome, righe) {
    const cella = (v) => {
        let s = v == null ? '' : String(v);
        if (typeof v === 'number') s = s.replace('.', ',');
        else if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    scaricaFile(nome, '\uFEFF' + righe.map(r => r.map(cella).join(';')).join('\r\n'), 'text/csv');
}
