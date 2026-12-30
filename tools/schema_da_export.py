#!/usr/bin/env python3
"""Dal risultato di sql/esporta_schema_live.sql (SQL Editor -> "Copy as JSON", salvato in un file) alla
fotografia dello schema nel repo.   python3 -I tools/schema_da_export.py export.json 2026-12-30
Si ferma se nell'export ci sono email o identificativi di persone: il repo e' pubblico."""
import collections, json, os, re, sys

TITOLI = {
    'TABELLA': 'TABELLE', 'FUNZIONE': 'FUNZIONI', 'VISTA': 'VISTE',
    'VINCOLO': 'VINCOLI (chiavi primarie, esterne, unique, check)', 'INDICE': 'INDICI',
    'RLS': 'ROW LEVEL SECURITY', 'POLICY': 'POLICY RLS (tabelle)', 'TRIGGER': 'TRIGGER',
    'BUCKET': 'BUCKET STORAGE', 'POLICY STORAGE': 'POLICY STORAGE (storage.objects)',
    'PERMESSI FUNZIONE': 'PERMESSI DI ESECUZIONE DELLE FUNZIONI (solo documentazione)',
}
RIGA = '-- ' + '=' * 76

with open(sys.argv[1], encoding='utf-8') as f:
    voci = json.load(f)
data = sys.argv[2]
if not re.fullmatch(r'\d{4}-\d\d-\d\d', data):
    sys.exit('La data va scritta AAAA-MM-GG')
testo = '\n'.join(v['ddl'] for v in voci)
personali = re.findall(r'[\w.+-]+@[\w-]+\.\w+|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b', testo)
if personali:
    sys.exit(f'Dati di persone nell\'export ({len(personali)}): da controllare prima di metterlo nel repo.')
conti = collections.Counter(v['tipo'] for v in voci)
if set(conti) - set(TITOLI) or not {'TABELLA', 'FUNZIONE', 'RLS', 'POLICY', 'PERMESSI FUNZIONE'} <= set(conti):
    sys.exit(f'Export incompleto o con tipi nuovi: {dict(conti)}')

parti = [f"""{RIGA}
-- BINDEX: FOTOGRAFIA DELLO SCHEMA DEL DATABASE LIVE ({data})
-- Scritta da tools/schema_da_export.py col risultato di sql/esporta_schema_live.sql.
-- È il riferimento per sapere com'è fatto il DB: i file numerati di questa cartella sono lo STORICO.
-- Contenuto: {', '.join(f'{conti[t]} {t.lower()}' for t in TITOLI if conti[t])}
-- NON contiene dati e NON va eseguita sul DB (è documentazione, tutto esiste già). Per ricreare lo schema
-- in un progetto vuoto va rivista a mano: mancano ruoli, estensioni, sequenze e il trigger su auth.users
-- (sql/14_schema_trigger.sql), le colonne calcolate sono scritte come default e i vincoli non sono in ordine.
-- Per ripartire da zero serve la copia di tools/copia-database.
{RIGA}
"""]
for tipo, titolo in TITOLI.items():
    suoi = [v['ddl'].replace('\r\n', '\n').rstrip() for v in voci if v['tipo'] == tipo]
    if suoi:
        parti.append(f'\n{RIGA}\n-- {titolo}\n{RIGA}\n\n' + '\n\n'.join(suoi) + '\n')
uscita = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sql', f'schema_live_{data}.sql')
with open(uscita, 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(parti))
print(os.path.normpath(uscita), dict(conti))
