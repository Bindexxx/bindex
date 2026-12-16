#!/usr/bin/env python3
"""File per la ricerca delle carte nell'Inserimento (fase 2B, 16/12/2026).

Li usa .github/workflows/pubblica-sito.yml prima di pubblicare il sito. Prende i file di ricerca
preparati dal catalogo (release "ricerca-dati" di claudio-git-poke/pokemon-catalog, già estratta in
<cartella_catalogo>) e scrive in <cartella_uscita> (di solito _site/ricerca) solo quello che serve
a Bindex:

  indice.bin.gz   indice di tutte le carte del catalogo (copia di akinator.bin.gz, formato AKN2)
  terne.json      per ogni voce dell'indice che il catalogo ha collegato a una carta di Bindex,
                  le sue terne "SIGLA|NUMERO|VARIANTE"
  specie.json     nomi dei Pokémon in tutte le lingue (copia di ricerca/specie.json del catalogo)
  espansioni.json espansioni con sigle e codici (copia di ricerca/espansioni.json del catalogo)
  versione.json   data del catalogo e conteggi; il sito la usa per riscaricare solo se è cambiato
  dettagli/       (dal 16/12, finestra akinator) foto, link e terne delle carte, un file per espansione;
                  la finestra scarica solo quelli delle carte che mostra
  simboli-catalogo.json  simboli dei menu della finestra akinator
  bindex-copia.json (fase 5) set_espansioni e set_carte del catalogo: le legge il database di Bindex
                  (sql/172, pg_net) per confrontarle e, più avanti, copiarle

Nessuna lettura su Turso né su Supabase: solo file. Uso:
  python3 tools/prepara_ricerca_bindex.py <cartella_catalogo> <specie.json> <espansioni.json> <cartella_uscita>
"""
import array
import gzip
import re
import json
import os
import shutil
import struct
import sys


def leggi_indice(percorso):
    """Intestazione e colonne idStart/idVals/set dell'indice AKN2."""
    dati = gzip.open(percorso).read()
    if dati[:4] != b"AKN2":
        sys.exit("indice non valido: " + percorso)
    lung = struct.unpack("<I", dati[4:8])[0]
    testa = json.loads(dati[8:8 + lung])
    base = 8 + lung
    colonne = {}
    for nome in ("idStart", "idVals", "set"):
        tipo, inizio, n = testa["cols"][nome]
        a = array.array({"u8": "B", "u16": "H", "u32": "I"}[tipo])
        a.frombytes(dati[base + inizio: base + inizio + n * a.itemsize])
        if sys.byteorder != "little":
            a.byteswap()
        colonne[nome] = a
    return testa, colonne


SPECIALE = re.compile(r"^(family|stamp|pattern|deck|event):")
UNA_VOLTA = ("name", "set_code", "set_name", "collector_number", "denominator", "rarity", "cardmarket_url", "cardmarket_id", "cards")


def compatta(righe):
    """Come compact() di ricerca/strumenti/prepara-ricerca.py del catalogo (copia voluta: i file del
    catalogo pubblicati prima del 17/12 non sono ancora alleggeriti). Toglie quello che la finestra
    non usa o legge solo dalla prima voce di una carta."""
    uscita, visti = [], set()
    for r in righe:
        r = dict(r)
        r.pop("release_code", None)
        tag = [t for t in r.pop("tags", []) if SPECIALE.search(t)]
        if tag:
            r["tags"] = tag
        if r.get("verification") == "catalog":
            r.pop("label", None)
        r.pop("verification", None)
        for k in UNA_VOLTA:
            if k in r:
                if k in visti:
                    del r[k]
                else:
                    visti.add(k)
        uscita.append(r)
    return uscita


def main():
    if len(sys.argv) != 5:
        sys.exit("uso: prepara_ricerca_bindex.py <cartella_catalogo> <specie.json> <espansioni.json> <cartella_uscita>")
    catalogo, specie, espansioni, uscita = sys.argv[1:]
    testa, col = leggi_indice(os.path.join(catalogo, "akinator.bin.gz"))
    gruppo_di = {}
    starts, ids = col["idStart"], col["idVals"]
    for g in range(testa["groups"]):
        for k in range(starts[g], starts[g + 1]):
            gruppo_di[ids[k]] = g
    terne = {}
    cartella = os.path.join(catalogo, "dettagli")
    os.makedirs(uscita, exist_ok=True)
    os.makedirs(os.path.join(uscita, "dettagli"), exist_ok=True)
    for nome in os.listdir(cartella):
        with open(os.path.join(cartella, nome), encoding="utf-8") as f:
            pezzo = json.load(f)
        with open(os.path.join(uscita, "dettagli", nome), "w", encoding="utf-8") as f:
            json.dump({cid: compatta(righe) for cid, righe in pezzo.items()}, f, ensure_ascii=False, separators=(",", ":"))
        for cid, righe in pezzo.items():
            g = gruppo_di.get(int(cid))
            if g is None:
                continue
            for r in righe:
                t = r.get("bx")
                if t:
                    lista = terne.setdefault(g, [])
                    if t not in lista:
                        lista.append(t)
    shutil.copyfile(os.path.join(catalogo, "akinator.bin.gz"), os.path.join(uscita, "indice.bin.gz"))
    with open(os.path.join(uscita, "terne.json"), "w", encoding="utf-8") as f:
        json.dump({str(g): ";".join(t) for g, t in sorted(terne.items())}, f, ensure_ascii=False, separators=(",", ":"))
    shutil.copyfile(specie, os.path.join(uscita, "specie.json"))
    copia = os.path.join(catalogo, "bindex-copia.json")       # fase 5: la legge il database (sql/172)
    if os.path.exists(copia):
        shutil.copyfile(copia, os.path.join(uscita, "bindex-copia.json"))
    simboli = os.path.join(catalogo, "simboli-catalogo.json")
    if os.path.exists(simboli):
        shutil.copyfile(simboli, os.path.join(uscita, "simboli-catalogo.json"))
    shutil.copyfile(espansioni, os.path.join(uscita, "espansioni.json"))
    info = {"generated": testa["generated"], "voci": testa["groups"], "carte": testa["cards"],
            "voci_con_terna": len(terne), "terne": sum(len(t) for t in terne.values())}
    with open(os.path.join(uscita, "versione.json"), "w", encoding="utf-8") as f:
        json.dump(info, f)
    print(json.dumps(info))
    for nome in sorted(os.listdir(uscita)):
        x = os.path.join(uscita, nome)
        if os.path.isfile(x):
            print(nome, os.path.getsize(x) // 1024, "KB")
    print("dettagli:", len(os.listdir(os.path.join(uscita, "dettagli"))), "file")


if __name__ == "__main__":
    main()
