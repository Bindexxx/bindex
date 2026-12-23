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

Carte asiatiche (23/12/2026). Nei set "a pagine" Bindex numera con la posizione nell'elenco Cardmarket e
scrive il numero stampato nel codice: Cofagrigus è BTV@JP n. 12, stampato 011/021. Il catalogo ha preso la
posizione per il numero stampato: "Cofagrigus n. 12" era collegata anche a Elgyem (stampato 012), con la
sua foto e il suo link. Qui, prima di pubblicare (vedi sistema_asiatiche):
  - il numero nell'indice e nei dettagli diventa quello stampato;
  - ogni carta resta collegata solo a se stessa; foto e link ufficiali tornano alla carta giusta;
  - le stampe giapponesi/coreane/cinesi senza collegamento prendono tutte le carte di Bindex con quel
    numero stampato (stessa espansione e lingua, stesso Pokémon): più versioni = si sceglie.

Carte europee (23/12/2026). In Bindex il numero è quello stampato e la riga vale per tutte le lingue: la
carta si riconosce da espansione e numero. collega_europee mette quel collegamento anche dove il catalogo
non ce l'ha (promo SMP e SWSHP, gallerie TG/GG, tesori SV...) o ha solo quello di una ristampa.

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
import unicodedata

# Cambia quando cambia il modo di preparare i file a parità di catalogo: finisce in versione.json e nel
# ?v= dei file, così i browser non tengono quelli preparati prima.
PREPARAZIONE = 2


INTERNE = ("idStart", "idVals", "set", "name", "sp", "lang", "num", "den", "kind")


def leggi_indice(percorso):
    """Intestazione e colonne dell'indice AKN2 che servono qui, più i byte per riscriverlo."""
    dati = gzip.open(percorso).read()
    if dati[:4] != b"AKN2":
        sys.exit("indice non valido: " + percorso)
    lung = struct.unpack("<I", dati[4:8])[0]
    testa = json.loads(dati[8:8 + lung])
    base = 8 + lung
    colonne = {}
    for nome in INTERNE:
        tipo, inizio, n = testa["cols"][nome]
        a = array.array({"u8": "B", "u16": "H", "u32": "I"}[tipo])
        a.frombytes(dati[base + inizio: base + inizio + n * a.itemsize])
        if sys.byteorder != "little":
            a.byteswap()
        colonne[nome] = a
    return testa, colonne, dati[base:]


def scrivi_indice(percorso, testa, colonne, corpo):
    """Riscrive l'indice con le colonne num e den cambiate (stessa lunghezza, stesse posizioni)."""
    corpo = bytearray(corpo)
    for nome in ("num", "den"):
        tipo, inizio, n = testa["cols"][nome]
        a = array.array({"u8": "B", "u16": "H", "u32": "I"}[tipo], colonne[nome])
        if sys.byteorder != "little":
            a.byteswap()
        corpo[inizio:inizio + n * a.itemsize] = a.tobytes()
    intestazione = json.dumps(testa, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    intestazione += b" " * (-(8 + len(intestazione)) % 4)          # le colonne partono allineate a 4 byte
    with open(percorso, "wb") as f:
        with gzip.GzipFile(filename="", mode="wb", fileobj=f, compresslevel=9, mtime=0) as z:
            z.write(b"AKN2" + struct.pack("<I", len(intestazione)) + intestazione + bytes(corpo))


# ── carte asiatiche ──────────────────────────────────────────────────────────

ASIATICHE = {"JP", "KOR", "CHN", "CHN-T"}
# totale stampato dei set che il catalogo non conosce, letto da carte vere (foto del 21/12/2026)
TOTALI_LETTI = {"CS4AC@CHN": "132"}


def piatto(nome):
    """Nome senza maiuscole, accenti, spazi e segni: "Mr. Mime" → "mrmime"."""
    t = unicodedata.normalize("NFD", unicodedata.normalize("NFKC", str(nome or "")).lower())
    return "".join(c for c in t if c.isalnum())


def cifre(numero):
    """"013", "11a", "13/XY-P" → "13", "11", "13"; "" se la carta non ha un numero stampato."""
    m = re.match(r"^0*(\d+)[a-z]?(?:/.*)?$", str(numero or "").strip().lower())
    return m.group(1) if m else ""


def stampato(riga):
    """Numero stampato di una riga asiatica di Bindex: è in fondo al codice ("BTV 011" → "11").
    Le energie dei mazzi hanno solo la sigla ("BTV", "S8A"): nessun numero."""
    m = re.search(r"\s0*(\d+)[A-Za-z]?$", str(riga.get("codice") or ""))
    return m.group(1) if m else ""


def terna(riga):
    return "%s|%s|%s" % (riga["sigla"], riga["numero"], riga["variante"])


def sigla_finale(nome):
    """"Eevee VMAX", "伊布VMAX" → "VMAX"; "Mew ex" → "EX"; "Calyrex" → "". Nei Gem Pack cinesi Eevee, Eevee V
    e Eevee VMAX hanno lo stesso numero stampato."""
    m = re.search(r"(?<![A-Za-z])(VMAX|VSTAR|V[ -]ASTRO|V|EX|GX)$", str(nome or "").strip(), re.I)
    return re.sub(r"V[ -]ASTRO", "VSTAR", m.group(1).upper()) if m else ""


def alias_espansioni(espansioni):
    """Sigle diverse della stessa espansione."""
    alias = {}
    for e in espansioni:
        codici = {str(c).upper() for c in [e.get("code"), e.get("abbr")] + list(e.get("codes") or []) if c}
        for c in codici:
            alias.setdefault(c, set()).update(codici)
    return alias


def sistema_asiatiche(testa, col, copia, espansioni):
    """Collegamenti, numeri e totali giusti delle voci asiatiche dell'indice.

    Restituisce (terne, ammesse, proprie, numeri): terne[g] = collegamenti giusti della voce g;
    ammesse[g] = collegamenti che, se il catalogo li ha già, restano (stesso numero stampato: non si
    riesce a dire se il Pokémon è lo stesso, oppure è anche la posizione e non c'è da confondersi);
    proprie[g] = la carta di Bindex da cui viene la voce; numeri[g] = il numero stampato delle voci che
    erano numerate con la posizione. col["num"] e col["den"] sono già cambiate.
    """
    diz, n_voci = testa["dict"], testa["groups"]
    per_posizione, per_stampato = {}, {}
    for r in copia.get("set_carte") or []:
        if "@" not in str(r.get("sigla")) or r.get("eliminata"):
            continue
        sigla = str(r["sigla"]).upper()
        per_posizione.setdefault(sigla, {}).setdefault(r["numero"], r)
        per_stampato.setdefault(sigla, {}).setdefault(stampato(r), []).append(r)
    alias = alias_espansioni(espansioni)
    piatti = [piatto(x) for x in diz["name"]]
    specie_del_nome = {}
    for g in range(n_voci):
        if col["sp"][g]:
            specie_del_nome.setdefault(piatti[col["name"][g]], col["sp"][g])
    pos_num = {x: i for i, x in enumerate(diz["num"])}
    pos_den = {x: i for i, x in enumerate(diz["den"])}
    terne, ammesse, proprie, numeri, totali, sigle_di = {}, {}, {}, {}, {}, {}
    cache = {}
    for g in range(n_voci):
        lingua = diz["lang"][col["lang"][g]]
        if lingua not in ASIATICHE:
            continue
        chiave = (col["set"][g], lingua)
        if chiave not in cache:
            codice = str(diz["set"][col["set"][g]]).upper()
            codici = {codice} | alias.get(codice, set())
            if not codice.endswith("-P") and codice.endswith("P"):
                codici.add(codice[:-1] + "-P")                     # XYP giapponese = XY-P
            cache[chiave] = [c + "@" + lingua for c in sorted(codici) if c + "@" + lingua in per_posizione]
        sigle = cache[chiave]
        if not sigle:
            continue
        sigle_di[g] = sigle
        scritto = str(diz["num"][col["num"][g]])
        n = cifre(scritto)
        nome, specie = piatti[col["name"][g]], col["sp"][g]

        def stessa_carta(r):
            """True, False o None (non si sa: manca la specie di una delle due)."""
            altra = specie_del_nome.get(piatto(r["nome"]), 0)
            if specie and altra:
                return specie == altra
            return None if (specie or altra) else True

        # voce presa da Bindex: ha il nome di Bindex e per numero la posizione
        propria = None
        if scritto.isdigit():
            for s in sigle:
                r = per_posizione[s].get(int(scritto))
                if r and piatto(r["nome"]) == nome:
                    propria = r
                    break
        if propria is not None:
            proprie[g] = terna(propria)
            stessa_sigla, vero = per_stampato[str(propria["sigla"]).upper()], stampato(propria)
            # prima lei, poi le altre versioni con lo stesso numero (V1, V2: prezzi diversi, si sceglie)
            giuste = [propria] + [r for r in (stessa_sigla.get(vero, []) if vero else []) if r is not propria and piatto(r["nome"]) == nome]
            if vero != n and (vero or len(stessa_sigla) > 1):
                numeri[g] = vero
        else:
            con_quel_numero = [r for s in sigle for r in (per_stampato[s].get(n, []) if n else [])]
            giuste = [r for r in con_quel_numero if stessa_carta(r)]
            finale = sigla_finale(diz["name"][col["name"][g]])
            giuste = [r for r in giuste if sigla_finale(r["nome"]) == finale] or giuste
            ammesse[g] = {terna(r) for r in con_quel_numero if stessa_carta(r) is None or str(r["numero"]) == n}
        terne[g] = [terna(r) for r in giuste]
        totale = cifre(diz["den"][col["den"][g]])
        if totale not in ("", "0") and not sigle[0].split("@")[0].endswith("-P"):      # le promo non hanno totale
            for s in sigle:
                totali.setdefault(s, {}).setdefault(totale, []).append(g)

    # La colonna del totale tiene al massimo 256 valori diversi (oggi 248): quello che non ci sta resta
    # "non si sa". Mai fermarsi per questo: il sito uscirebbe senza i file della ricerca.
    limite = {nome: {"u8": 256, "u16": 65536, "u32": 1 << 32}[testa["cols"][nome][0]] for nome in ("num", "den")}
    # numero stampato al posto della posizione
    for g, vero in numeri.items():
        if vero not in pos_num and len(diz["num"]) < limite["num"]:
            pos_num[vero] = len(diz["num"])
            diz["num"].append(vero)
        col["num"][g] = pos_num.get(vero, 0)
    # totale stampato: quello più scritto tra le carte del set, anche per le voci che non ce l'hanno
    for g, sigle in sigle_di.items():
        if diz["den"][col["den"][g]]:
            continue
        conta = totali.get(sigle[0]) or {}
        totale = TOTALI_LETTI.get(sigle[0]) or (max(conta, key=lambda t: len(conta[t])) if conta else "")
        if not totale:
            continue
        if totale not in pos_den and len(diz["den"]) < limite["den"]:
            pos_den[totale] = len(diz["den"])
            diz["den"].append(totale)
        col["den"][g] = pos_den.get(totale, 0)
    return terne, ammesse, proprie, numeri


# ── carte europee ────────────────────────────────────────────────────────────

EUROPEE = {"INT", "IT", "FR", "DE", "ES", "PT", "NL", "ES-LA"}
# sigla attaccata al numero delle promo ("SWSH090", "SM126"): è quella dell'espansione, non una serie
SIGLE_PROMO = {"swsh", "sm", "xy", "bw", "hgss", "dp", "svp", "mep"}
# dal nome non si distinguono: Nidoran femmina e maschio, Porygon / Porygon2 / Porygon-Z
CONFUSE = ({29, 32}, {137, 233, 474})


def serie_e_numero(numero):
    """"tg10" → ("TG", "10"), "SWSH090" → ("", "90"), "054" → ("", "54"); None se non è un numero di Bindex
    ("85a", "nan1")."""
    m = re.match(r"^([a-z]*)0*(\d+)$", re.sub(r"[^a-z0-9:]", "", str(numero or "").lower()))
    if not m or m.group(1) == "nan":
        return None
    return ("" if m.group(1) in SIGLE_PROMO else m.group(1).upper()), m.group(2)


def serie_diverse(testa, col, copia):
    """Funzione (voce, terna) → True se la voce è di una serie speciale (Houndoom H11, Swablu SH5) e la carta
    di Bindex è quella normale della stessa espansione (Houndoom n. 15, Swablu n. 97): è un'altra carta."""
    diz = testa["dict"]
    codice_di = {}
    for r in copia.get("set_carte") or []:
        codice_di.setdefault("%s|%s" % (r["sigla"], r["numero"]), str(r.get("codice") or ""))

    def diversa(g, t):
        if diz["lang"][col["lang"][g]] not in EUROPEE:
            return False
        numero = serie_e_numero(diz["num"][col["num"][g]])
        if not numero or not numero[0]:
            return False
        sigla, posizione, _ = t.split("|", 2)
        m = re.search(r"(\d+)[A-Za-z]?$", codice_di.get(sigla + "|" + posizione, ""))
        return not (sigla.endswith("-" + numero[0]) and m and m.group(1).lstrip("0") == numero[1])
    return diversa


def stampe_europee(testa, col, espansioni):
    """{voce: chiave della stampa} per le voci europee. Con la stessa chiave la ricerca del sito passa da
    sola il collegamento da una lingua all'altra: è la stessa regola di _riChiaveStampa in
    utils/ricerca-indice.js (espansione con le sue sigle, galleria riportata alla sua espansione, numero)."""
    diz = testa["dict"]
    posizioni = {}
    for i, x in enumerate(diz["set"]):
        posizioni.setdefault(str(x).upper(), []).append(i)
    noti = {e.get("code") for e in espansioni}
    base_di, serie_di = {}, {}
    for e in espansioni:
        galleria = re.match(r"^(.+?)(TG|GG|SV)$", str(e.get("code") or ""))
        for c in [e.get("code"), e.get("abbr")] + list(e.get("codes") or []):
            for p in posizioni.get(str(c or "").upper(), []):
                base_di.setdefault(p, e.get("code"))
                if galleria and galleria.group(1) in noti:
                    serie_di.setdefault(p, galleria.groups())
    uscita = {}
    for g in range(testa["groups"]):
        if diz["lang"][col["lang"][g]] not in EUROPEE:
            continue
        numero, p = serie_e_numero(diz["num"][col["num"][g]]), col["set"][g]
        if numero:
            base, serie = serie_di.get(p, (base_di.get(p, p), ""))
            uscita[g] = (base, numero[0] or serie, numero[1])
    return uscita


def collega_europee(testa, col, copia, espansioni):
    """{voce: [terne]}: la carta di Bindex con la stessa espansione e lo stesso numero stampato.

    Il collegamento vale solo tra espansioni che si corrispondono davvero: se nel confronto i Pokémon non
    coincidono (il codice "G1" è sia Generazioni sia Gym Heroes) quella coppia si scarta tutta.
    """
    diz, n_voci = testa["dict"], testa["groups"]
    righe = {}
    for r in copia.get("set_carte") or []:
        if "@" in str(r.get("sigla")) or r.get("eliminata"):
            continue
        m = re.search(r"(\d+)[A-Za-z]?$", str(r.get("codice") or ""))
        if m and int(m.group(1)) == int(r["numero"]):       # non i set numerati con la posizione (BOO24, WCD, PPS...)
            righe.setdefault((str(r["sigla"]).upper(), m.group(1).lstrip("0")), []).append(r)
    sigle = {s for s, _ in righe}
    totali = {str(e.get("sigla")).upper(): {str(e.get("carte_base")), str(e.get("carte_totali"))} for e in copia.get("set_espansioni") or []}
    alias = alias_espansioni(espansioni)
    specie_del_nome, genere_del_nome = {}, {}
    for g in range(n_voci):
        nome = piatto(diz["name"][col["name"][g]]) if col["sp"][g] or col["kind"][g] else ""
        if col["sp"][g]:
            specie_del_nome.setdefault(nome, col["sp"][g])
        if col["kind"][g]:
            genere_del_nome.setdefault(nome, col["kind"][g])

    def stessa_carta(g, r):
        """True, False o None (non si sa: Allenatori ed Energie hanno un nome diverso in ogni lingua)."""
        nome = piatto(r["nome"])
        a, b = col["sp"][g], specie_del_nome.get(nome, 0)
        if a and b:
            return a == b or any(a in c and b in c for c in CONFUSE)
        genere, altro = 1 if a else col["kind"][g], 1 if b else genere_del_nome.get(nome, 0)
        if genere and altro and genere != altro:
            return False
        totale = cifre(diz["den"][col["den"][g]])
        noti = totali.get(str(r["sigla"]).upper()) or set()
        return None if not totale or totale in noti or str(r["sigla"]).endswith("P") else False

    trovate, coppie, sigle_di = {}, {}, {}
    for g in range(n_voci):
        if diz["lang"][col["lang"][g]] not in EUROPEE:
            continue
        numero = serie_e_numero(diz["num"][col["num"][g]])
        if not numero:
            continue
        serie, n = numero
        chiave = (col["set"][g], serie)
        if chiave not in sigle_di:
            codice = str(diz["set"][col["set"][g]]).upper()
            codici = {c.replace(":", "-") for c in {codice} | alias.get(codice, set())}
            # "BRS" + TG10 = BRS-TG; "BRS:TG" + TG10 = BRS-TG; "BRS" + 10 = BRS (mai la galleria)
            cercate = {c + "-" + serie for c in codici} | {c for c in codici if c.endswith("-" + serie)} if serie else codici
            sigle_di[chiave] = sorted(cercate & sigle)
        for s in sigle_di[chiave]:
            uguali = righe.get((s, n))
            if not uguali:
                continue
            esiti = [stessa_carta(g, r) for r in uguali]
            esito = True if True in esiti else None if None in esiti else False
            conta = coppie.setdefault((chiave, s), [0, 0])
            if col["sp"][g] and esito is not None:
                conta[0 if esito else 1] += 1
            if esito is not False:
                buona = min((r for r, e in zip(uguali, esiti) if e is esito), key=lambda r: (r["variante"] != "normale", r["variante"]))
                trovate.setdefault(g, []).append((chiave, s, terna(buona)))
    buone = {k for k, (si, no) in coppie.items() if no <= 0.03 * (si + no)}
    uscita = {g: [t for chiave, s, t in lista if (chiave, s) in buone] for g, lista in trovate.items()}
    return {g: lista for g, lista in uscita.items() if lista}


def aggiungi_europee(terne, europee, stampe, testa, col):
    """Aggiunge a terne i collegamenti di collega_europee che il sito non ricava già da solo. Restituisce
    quante voci sono cambiate. Il sito dà a una voce senza collegamenti quelli delle altre lingue della
    stessa stampa (ricercaIndiceTerne): basta scriverli su una."""
    def senza_variante(lista):
        return {t.rsplit("|", 1)[0] for t in lista}

    def compatibili(a, b):
        x, y = cifre(testa["dict"]["den"][col["den"][a]]), cifre(testa["dict"]["den"][col["den"][b]])
        return not x or not y or x == y

    gruppi, cambiate = {}, set()
    for g, chiave in stampe.items():
        gruppi.setdefault(chiave, []).append(g)
    for voci in gruppi.values():
        # prima le voci che hanno già un collegamento, poi le altre se nessuna sorella glielo dà
        for g in sorted(voci, key=lambda g: (g not in terne, testa["dict"]["lang"][col["lang"][g]] != "INT", g)):
            if g not in europee:
                continue
            avute = terne[g] if g in terne else [t for x in voci if x in terne and compatibili(g, x) for t in terne[x]]
            nuove = [t for t in europee[g] if t.rsplit("|", 1)[0] not in senza_variante(avute)]
            if nuove:
                # prima la carta con quell'espansione e quel numero, poi le ristampe che il catalogo ha collegato
                terne[g] = nuove + [t for t in avute if t not in nuove]
                cambiate.add(g)
    return len(cambiate)


def foto_ufficiale(riga):
    """Foto della carta (non della stampa) presa da un catalogo ufficiale, o None."""
    c = riga.get("cards") or {}
    return c if c.get("image_url") and str(c.get("image_source") or "").startswith("atlas-official") else None


def correggi_dettagli(righe, propria, numero, spostate):
    """Voci di una carta numerata con la posizione: numero stampato e via i dati di un'altra carta.
    La foto ufficiale tolta va in spostate[terna della carta giusta]. Restituisce (voci, quante tolte)."""
    uscita, tolte = [], 0
    for r in righe:
        r = dict(r)
        if "collector_number" in r:
            r["collector_number"] = numero
        altra = r.get("bx")
        if altra and altra != propria:
            tolte += 1
            foto = foto_ufficiale(r)
            if foto:
                spostate.setdefault(altra, {k: foto[k] for k in ("image_url", "image_source", "image_status") if k in foto})
                r["cards"] = {k: v for k, v in foto.items() if k not in ("image_url", "image_source", "image_status")}
            for k in ("bx", "cardmarket_url", "cardmarket_id", "source_url", "image_url"):
                r.pop(k, None)
        uscita.append(r)
    return uscita, tolte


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
    testa, col, corpo = leggi_indice(os.path.join(catalogo, "akinator.bin.gz"))
    copia = os.path.join(catalogo, "bindex-copia.json")       # fase 5: la legge il database (sql/172)
    asiatiche, ammesse, proprie, numeri, europee, stampe = {}, {}, {}, {}, {}, {}
    altra_serie = lambda g, t: False
    if os.path.exists(copia):
        with open(copia, encoding="utf-8") as f, open(espansioni, encoding="utf-8") as e:
            carte_bindex, elenco = json.load(f), json.load(e)
        asiatiche, ammesse, proprie, numeri = sistema_asiatiche(testa, col, carte_bindex, elenco)
        europee, stampe = collega_europee(testa, col, carte_bindex, elenco), stampe_europee(testa, col, elenco)
        altra_serie = serie_diverse(testa, col, carte_bindex)
    gruppo_di = {}
    starts, ids = col["idStart"], col["idVals"]
    for g in range(testa["groups"]):
        for k in range(starts[g], starts[g + 1]):
            gruppo_di[ids[k]] = g
    terne = {}
    cartella = os.path.join(catalogo, "dettagli")
    os.makedirs(uscita, exist_ok=True)
    os.makedirs(os.path.join(uscita, "dettagli"), exist_ok=True)
    tolti = 0
    for nome in os.listdir(cartella):
        with open(os.path.join(cartella, nome), encoding="utf-8") as f:
            pezzo = json.load(f)
        spostate, propria_di = {}, {}
        for cid in pezzo:
            g = gruppo_di.get(int(cid))
            if g in proprie:
                propria_di[cid] = proprie[g]
            if g in numeri:
                pezzo[cid], n = correggi_dettagli(pezzo[cid], proprie[g], numeri[g], spostate)
                tolti += n
            for r in pezzo[cid]:
                t = r.get("bx")
                if not t or g is None:
                    continue
                if g in asiatiche:
                    # il collegamento lo decide sistema_asiatiche: qui si toglie quello che non torna
                    if t not in asiatiche[g]:
                        if t in ammesse.get(g, ()):
                            asiatiche[g].append(t)
                        else:
                            r.pop("bx")
                            tolti += 1
                    continue
                if altra_serie(g, t):
                    r.pop("bx")
                    tolti += 1
                    continue
                lista = terne.setdefault(g, [])
                if t not in lista:
                    lista.append(t)
        # le foto ufficiali tolte alle carte sbagliate, a quelle giuste (se non ne hanno una loro)
        for cid, righe in pezzo.items():
            g = gruppo_di.get(int(cid))
            propria = propria_di.get(cid) or (asiatiche[g][0] if g in asiatiche and len(asiatiche[g]) == 1 else None)
            foto = spostate.get(propria)
            if foto and righe and not any(r.get("image_url") or (r.get("cards") or {}).get("image_url") for r in righe):
                righe[0] = dict(righe[0], cards=dict(righe[0].get("cards") or {}, **foto))
        with open(os.path.join(uscita, "dettagli", nome), "w", encoding="utf-8") as f:
            json.dump({cid: compatta(righe) for cid, righe in pezzo.items()}, f, ensure_ascii=False, separators=(",", ":"))
    terne.update({g: t for g, t in asiatiche.items() if t})
    aggiunte = aggiungi_europee(terne, europee, stampe, testa, col)
    if asiatiche:
        scrivi_indice(os.path.join(uscita, "indice.bin.gz"), testa, col, corpo)
    else:
        shutil.copyfile(os.path.join(catalogo, "akinator.bin.gz"), os.path.join(uscita, "indice.bin.gz"))
    with open(os.path.join(uscita, "terne.json"), "w", encoding="utf-8") as f:
        json.dump({str(g): ";".join(t) for g, t in sorted(terne.items())}, f, ensure_ascii=False, separators=(",", ":"))
    shutil.copyfile(specie, os.path.join(uscita, "specie.json"))
    if os.path.exists(copia):
        shutil.copyfile(copia, os.path.join(uscita, "bindex-copia.json"))
    simboli = os.path.join(catalogo, "simboli-catalogo.json")
    if os.path.exists(simboli):
        shutil.copyfile(simboli, os.path.join(uscita, "simboli-catalogo.json"))
    shutil.copyfile(espansioni, os.path.join(uscita, "espansioni.json"))
    info = {"generated": testa["generated"], "voci": testa["groups"], "carte": testa["cards"],
            "voci_con_terna": len(terne), "terne": sum(len(t) for t in terne.values()),
            "preparazione": PREPARAZIONE, "asiatiche_con_terna": sum(1 for t in asiatiche.values() if t),
            "numeri_stampati_corretti": len(numeri), "collegamenti_sbagliati_tolti": tolti,
            "europee_collegate": aggiunte}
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
