####################################################################################################################
#                                           Inizializzazione dei dati                                            #
####################################################################################################################

# python -m backend.seed [--reset] [percorso_db]

# Per sicurezza lo script si rifiuta di sovrascrivere un database esistente:
# per ricrearlo (cancellando tutti i dati) occorre passare --reset

# Le date delle repliche sono calcolate rispetto al giorno di esecuzione, così il
# prototipo mostra sempre una stagione "in corso" con repliche passate e future

import random
import re
import sqlite3
import sys
from datetime import datetime, timedelta
from pathlib import Path

from werkzeug.security import generate_password_hash

from . import tempo
from .db import SCHEMA_PATH

BASE_DIR = Path(__file__).resolve().parent.parent
CARTELLA_IMMAGINI = BASE_DIR / "frontend" / "img" / "spettacoli"

UTENTI_STAFF = [
    ("Giulia", "Ferri", "admin@teatrogaribaldi.it", "Admin2026!", "admin"),
    ("Marco", "Lodi", "biglietteria@teatrogaribaldi.it", "Operatore2026!", "operatore"),
]
SPETTATORE_DEMO = ("Anna", "Rinaldi", "anna.rinaldi@example.com", "Spettatore2026!")

NOMI = ["Luca", "Sara", "Paolo", "Chiara", "Davide", "Elena", "Matteo", "Francesca",
        "Andrea", "Martina", "Stefano", "Laura", "Simone", "Valentina", "Giorgio",
        "Alessia", "Roberto", "Silvia", "Federico", "Irene"]
COGNOMI = ["Bianchi", "Colombo", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "Conti",
           "Costa", "Fontana", "Moretti", "Barbieri", "Lombardi", "Testa", "Serra"]

# Teatro Garibaldi di Mazara del Vallo: 92 posti tra platea, due ordini di palchi e loggione
# La ripartizione per settore e i prezzi sono ipotetici (dati dimostrativi)
SETTORI = [("Platea", 52, 2800), ("Palchi", 28, 2200), ("Loggione", 12, 1500)]  # prezzi in centesimi

# codice, nome, descrizione, sconto %, richiede documento
TARIFFE = [
    ("INTERO", "Intero", None, 0, 0),
    ("UNDER26", "Under 26", "Giovani fino a 26 anni", 30, 1),
    ("OVER65", "Over 65", "Dai 65 anni in su", 20, 1),
    ("RAGAZZI", "Ragazzi under 14", "Bambini e ragazzi fino a 14 anni", 50, 1),
]
NUM_SPETTATORI_FITTIZI = 120
MAX_POSTI_PER_UTENTE_REPLICA = 6

SPETTACOLI = [
    ("La locandiera", "Carlo Goldoni", "Compagnia Stabile del Garibaldi", "prosa",
     "La commedia goldoniana per eccellenza: Mirandolina, padrona di una locanda fiorentina, "
     "conquista con astuzia il misogino Cavaliere di Ripafratta.", 120),
    ("Sei personaggi in cerca d'autore", "Luigi Pirandello", "Teatro dell'Ascolto", "prosa",
     "Sei personaggi rifiutati dal loro autore irrompono durante una prova chiedendo di vivere "
     "il proprio dramma. Il capolavoro del teatro nel teatro.", 105),
    ("La traviata", "Giuseppe Verdi", "Orchestra e Coro Città Aperta", "lirica",
     "Opera in tre atti su libretto di Francesco Maria Piave. Allestimento in forma "
     "semiscenica con orchestra da camera.", 150),
    ("Lo schiaccianoci", "Pëtr Il'ič Čajkovskij", "Balletto Giovane Italia", "danza",
     "Il balletto natalizio più amato, in una versione pensata per tutta la famiglia.", 95),
    ("Concerto di Capodanno", "AA.VV.", "Ensemble Garibaldi", "musica",
     "Valzer, polke e ouverture dalla tradizione viennese e italiana per salutare il nuovo anno.", 90),
    ("Le avventure di Pinocchio", "da Carlo Collodi", "Teatro Piccolo Mondo", "ragazzi",
     "Burattini, musica dal vivo e narrazione per i più piccoli (età consigliata 5-10 anni).", 60),
    ("Il berretto a sonagli", "Luigi Pirandello", "Teatro dell'Ascolto", "prosa",
     "Lo scrivano Ciampa difende il proprio onore davanti a uno scandalo che tutto il paese "
     "vorrebbe mettere a tacere. Una commedia amara sulle apparenze.", 100),
    ("Pierino e il lupo", "Sergej Prokof'ev", "Ensemble Garibaldi", "ragazzi",
     "Una fiaba musicale in cui ogni personaggio ha la voce di uno strumento dell'orchestra.", 50),
    ("Canti del Mediterraneo", "AA.VV.", "Ensemble Garibaldi", "musica",
     "Un viaggio tra le musiche popolari delle due sponde, con voci, corde e percussioni.", 80),
    ("Il barbiere di Siviglia", "Gioachino Rossini", "Orchestra e Coro Città Aperta", "lirica",
     "Figaro aiuta il Conte d'Almaviva a conquistare Rosina, sotto gli occhi del geloso Don Bartolo.", 155),
    ("Carmen", "Georges Bizet", "Balletto Giovane Italia", "danza",
     "La storia di Carmen e Don José raccontata dalla danza, sulle musiche dell'opera di Bizet.", 85),
    ("L'avaro", "Molière", "Compagnia Stabile del Garibaldi", "prosa",
     "Arpagone ama il denaro più dei propri figli: quando la sua cassetta sparisce, la casa va sottosopra.", 115),
    ("Marenostrum - Festival del giornalismo e della fotografia", "AA.VV.", "Festival Marenostrum", "incontri",
     "Incontri, presentazioni di libri e dibattiti sull'attualità del Mediterraneo, con giornalisti, "
     "fotografi e studenti.", 90),
    ("Mazara il Vallo del Mediterraneo", "AA.VV.", "Forum Mediterraneo 2035", "incontri",
     "Forum con lectio, panel e tavole rotonde sul futuro del Mediterraneo e della città.", 120),
]

# Programmazione di ogni spettacolo: (primo giorno rispetto a oggi, giorni tra una replica e l'altra, numero di repliche)
PROGRAMMAZIONE = [
    (-40, 2, 4), (-24, 2, 4), (-8, 2, 4), (8, 2, 4), (24, 2, 4), (40, 2, 4),
    (4, 7, 3), (9, 7, 2), (13, 7, 2), (19, 7, 2), (22, 7, 2), (35, 7, 3),
    (-15, 1, 2), (16, 1, 3),
]

# recensioni: ogni testo è un inizio + un dettaglio, così si ottengono molte frasi diverse per ogni voto
COMMENTI = {
    5: (["Spettacolo meraviglioso", "Serata indimenticabile", "Bellissimo", "Da non perdere",
         "Emozionante dall'inizio alla fine", "Un piccolo gioiello"],
        ["attori bravissimi", "allestimento curato in ogni dettaglio", "musiche splendide",
         "la sala del Garibaldi lo rende ancora più intimo", "regia elegante e ritmo perfetto",
         "applausi meritatissimi", "tornerò di sicuro"]),
    4: (["Molto bello", "Spettacolo riuscito", "Bella serata", "Ottima regia",
         "Interpretazioni convincenti", "Consigliato"],
        ["qualche lungaggine nel secondo atto", "acustica da migliorare nei palchi",
         "peccato per l'inizio in ritardo", "il primo tempo un po' lento",
         "scenografia forse troppo essenziale", "dal loggione si vede meno bene", "poltrone un po' strette"]),
    3: (["Discreto", "Nel complesso sufficiente", "Così così", "Interpretazioni buone"],
        ["mi aspettavo di più", "ritmo altalenante", "scenografia essenziale", "finale un po' frettoloso",
         "qualche attore poco convincente", "troppo lungo per il tema"]),
    2: (["Poco coinvolgente", "Non mi ha convinto", "Deludente"],
        ["visibilità limitata dal loggione", "recitazione sottotono", "si sentiva poco dalle ultime file",
         "trama difficile da seguire"]),
}


def database_popolato(db_path: str) -> bool:
    if not Path(db_path).exists():
        return False
    with sqlite3.connect(db_path) as conn:
        return conn.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'").fetchone()[0] > 0


def immagine_caricata(cartella: Path, sid: int) -> str | None:
    # le immagini caricate dalla gestione restano nella cartella anche dopo il reset del database:
    # si ricollega allo spettacolo il file più recente con il suo id (nome generato dal server)
    validi = [f for f in cartella.glob(f"spettacolo-{sid}-*")
              if re.fullmatch(rf"spettacolo-{sid}-[0-9a-f]{{8}}\.(jpg|png|webp)", f.name)]
    return max(validi, key=lambda f: f.stat().st_mtime).name if validi else None


def seed(db_path: str, oggi: datetime | None = None, rng_seed: int = 42, sovrascrivi: bool = False,
         cartella_immagini: Path = CARTELLA_IMMAGINI) -> None:
    if database_popolato(db_path) and not sovrascrivi:
        raise FileExistsError(f"Il database {db_path} esiste già: usare --reset per ricrearlo (i dati andranno persi)")
    rnd = random.Random(rng_seed)
    oggi = (oggi or tempo.adesso()).replace(second=0, microsecond=0)
    ts = tempo.istante
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")  # letture concorrenti alle scritture (impostazione persistente)
    conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
    cur = conn.cursor()

    # utenti
    for nome, cognome, email, pw, ruolo in UTENTI_STAFF:
        cur.execute("INSERT INTO utenti (nome, cognome, email, password_hash, ruolo, consenso_privacy, data_registrazione) "
                    "VALUES (?, ?, ?, ?, ?, 1, ?)",
                    (nome, cognome, email, generate_password_hash(pw), ruolo, ts(oggi - timedelta(days=120))))
    nome, cognome, email, pw = SPETTATORE_DEMO
    cur.execute("INSERT INTO utenti (nome, cognome, email, password_hash, ruolo, consenso_privacy, data_registrazione) "
                "VALUES (?, ?, ?, ?, 'spettatore', 1, ?)",
                (nome, cognome, email, generate_password_hash(pw), ts(oggi - timedelta(days=60))))
    demo_id = cur.lastrowid
    hash_comune = generate_password_hash("Password2026!")  # password unica per gli utenti fittizi
    spettatori = []
    # coppie nome-cognome estratte senza ripetizioni >>>> nessun omonimo tra gli utenti fittizi
    coppie = rnd.sample([(n, c) for n in NOMI for c in COGNOMI], NUM_SPETTATORI_FITTIZI)
    for n, c in coppie:
        cur.execute("INSERT INTO utenti (nome, cognome, email, password_hash, ruolo, consenso_privacy, data_registrazione) "
                    "VALUES (?, ?, ?, ?, 'spettatore', 1, ?)",
                    (n, c, f"{n}.{c}@example.com".lower(), hash_comune,
                     ts(oggi - timedelta(days=rnd.randint(1, 90), minutes=rnd.randint(0, 1440)))))
        spettatori.append(cur.lastrowid)

    # tariffe
    tariffe = {}
    for codice, nome_t, descr, sconto, doc in TARIFFE:
        cur.execute("INSERT INTO tariffe (codice, nome, descrizione, sconto_pct, richiede_documento) VALUES (?, ?, ?, ?, ?)",
                    (codice, nome_t, descr, sconto, doc))
        tariffe[codice] = (cur.lastrowid, sconto)

    def scegli_tariffa(genere):
        if genere == "incontri":  # ingresso gratuito >>>> nessuna riduzione
            return "INTERO"
        if genere == "ragazzi":
            return rnd.choices(["INTERO", "RAGAZZI"], weights=[45, 55])[0]
        return rnd.choices(["INTERO", "UNDER26", "OVER65"], weights=[68, 14, 18])[0]

    # --- sala e settori
    cur.execute("INSERT INTO sale (nome, capienza) VALUES ('Sala del teatro', ?)", (sum(s[1] for s in SETTORI),))
    sala_id = cur.lastrowid
    settori = []
    for nome_s, posti, prezzo in SETTORI:
        cur.execute("INSERT INTO settori (sala_id, nome, posti_totali, prezzo_cent) VALUES (?, ?, ?, ?)",
                    (sala_id, nome_s, posti, prezzo))
        settori.append((cur.lastrowid, posti, prezzo))

    # --- spettacoli e repliche (stagione: da -40 a +60 giorni rispetto a oggi)
    giorni_occupati = set()
    repliche = []  # (id, spettacolo_id, data, stato, genere)
    listino = {}   # prezzi specifici per replica
    for idx, (titolo, autore, comp, genere, descr, durata) in enumerate(SPETTACOLI):
        gratuito = 1 if genere == "incontri" else 0  # negli esempi gli incontri sono a ingresso gratuito con prenotazione
        cur.execute("INSERT INTO spettacoli (titolo, autore, compagnia, genere, descrizione, durata_minuti, gratuito, creato_il) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (titolo, autore, comp, genere, descr, durata, gratuito, ts(oggi - timedelta(days=90))))
        sid = cur.lastrowid
        cur.execute("UPDATE spettacoli SET immagine = ? WHERE id = ?", (immagine_caricata(cartella_immagini, sid), sid))
        inizio, passo, num_repliche = PROGRAMMAZIONE[idx]
        for k in range(num_repliche):
            giorno = inizio + k * passo
            while giorno in giorni_occupati:
                giorno += 1
            giorni_occupati.add(giorno)
            ora = 16 if genere == "ragazzi" else 18 if genere == "incontri" else 21
            quando = (oggi + timedelta(days=giorno)).replace(hour=ora, minute=0)
            stato = "conclusa" if quando < oggi else "programmata"
            cur.execute("INSERT INTO repliche (spettacolo_id, sala_id, data_ora, stato) VALUES (?, ?, ?, ?)",
                        (sid, sala_id, quando.strftime("%Y-%m-%dT%H:%M"), stato))
            rid = cur.lastrowid
            repliche.append((rid, sid, quando, stato, genere))
            if titolo == "Concerto di Capodanno" and k == 0:
                # serata speciale (Capodanno) con listino maggiorato
                for sett_id, _, prezzo in settori:
                    listino[(rid, sett_id)] = prezzo + 700
                    cur.execute("INSERT INTO prezzi_replica (replica_id, settore_id, prezzo_cent) VALUES (?, ?, ?)",
                                (rid, sett_id, prezzo + 700))

    # prenotazioni simulate (rispettando il limite di posti per utente e replica)
    codici = set()
    visti = set()

    def inserisci(codice, uid, rid, sett_id, tariffa_cod, n, prezzo, st, data_pren, quando):
        tid, sconto = tariffe[tariffa_cod]
        unitario = (prezzo * (100 - sconto) + 50) // 100
        cur.execute(
            "INSERT INTO prenotazioni (codice, utente_id, replica_id, settore_id, tariffa_id, num_posti, "
            "prezzo_unitario_cent, importo_cent, stato, data_prenotazione, annullata_il, check_in_il) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (codice, uid, rid, sett_id, tid, n, unitario, unitario * n, st, ts(data_pren),
             ts(min(data_pren + timedelta(days=2), oggi)) if st == "annullata" else None,
             ts(quando - timedelta(minutes=rnd.randint(5, 50))) if st == "utilizzata" else None))

    for rid, sid, quando, stato, genere in repliche:
        posti_utente = {}
        # le repliche passate sono più piene di quelle lontane nel futuro
        giorni_mancanti = (quando - oggi).days
        riempimento = 0.85 if giorni_mancanti < 0 else max(0.15, 0.7 - giorni_mancanti * 0.01)
        for sett_id, posti, prezzo_base in settori:
            prezzo = 0 if genere == "incontri" else listino.get((rid, sett_id), prezzo_base)
            obiettivo = int(posti * riempimento * rnd.uniform(0.8, 1.05))
            venduti = 0
            while venduti < obiettivo:
                n = min(rnd.choice([1, 2, 2, 2, 3, 4]), obiettivo - venduti)
                uid = rnd.choice(spettatori)  # lo spettatore demo ha uno storico dedicato
                if posti_utente.get(uid, 0) + n > MAX_POSTI_PER_UTENTE_REPLICA:
                    continue
                codice = "TG-" + "".join(rnd.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
                if codice in codici:
                    continue
                codici.add(codice)
                anticipo = rnd.randint(1, 30)
                data_pren = quando - timedelta(days=anticipo, minutes=rnd.randint(0, 600))
                if data_pren >= oggi:  # repliche future: prenotazioni distribuite nell'ultimo mese
                    data_pren = oggi - timedelta(days=rnd.randint(0, 29), hours=rnd.randint(1, 12))
                if stato == "conclusa":
                    st = "utilizzata" if rnd.random() < 0.93 else "annullata"
                else:
                    st = "confermata" if rnd.random() < 0.95 else "annullata"
                inserisci(codice, uid, rid, sett_id, scegli_tariffa(genere), n, prezzo, st, data_pren, quando)
                if st != "annullata":
                    venduti += n
                    posti_utente[uid] = posti_utente.get(uid, 0) + n
                if st == "utilizzata":
                    visti.add((uid, sid, quando))

    #     storico dello spettatore demo: due spettacoli visti (uno già recensito)
    #     e una prenotazione futura confermata
    passate = [r for r in repliche if r[3] == "conclusa"]
    future = [r for r in repliche if r[3] == "programmata"]
    demo_pren = [(passate[0], "utilizzata", 2, 0), (passate[4], "utilizzata", 1, 1), (future[1], "confermata", 2, 1)]
    for i, ((rid, _, quando, _, _), st, n, sett) in enumerate(demo_pren):
        sett_id, _, prezzo = settori[sett]
        data_pren = min(quando, oggi - timedelta(days=1)) - timedelta(days=7)
        inserisci(f"TG-DEMO0{i + 1}", demo_id, rid, sett_id, "INTERO", n, listino.get((rid, sett_id), prezzo),
                  st, data_pren, quando)
    pid_recensito = passate[0][1]
    cur.execute("INSERT INTO feedback (utente_id, spettacolo_id, voto, commento, data) VALUES (?, ?, 5, ?, ?)",
                (demo_id, pid_recensito, "Mirandolina straordinaria, regia elegante",
                 ts(passate[0][2] + timedelta(days=1))))
    cur.execute("INSERT INTO notifiche (utente_id, destinatario, oggetto, corpo, creata_il) VALUES (?, ?, ?, ?, ?)",
                (demo_id, SPETTATORE_DEMO[2], "Benvenuto al Teatro Garibaldi",
                 "Ciao Anna,\nil tuo account è attivo. Dal cartellone puoi prenotare i posti e nella tua area "
                 "personale trovi biglietti, QR code e messaggi.", ts(oggi - timedelta(days=60))))

    # feedback per una parte degli spettacoli visti
    # le frasi di ogni voto vengono mescolate e usate una sola volta >>>> nessuna recensione ripetuta
    frasi = {v: rnd.sample([f"{a}, {d}" for a in inizi for d in dettagli], len(inizi) * len(dettagli))
             for v, (inizi, dettagli) in COMMENTI.items()}
    recensiti = set()
    for uid, sid, quando in sorted(visti, key=lambda v: (v[0], v[1], v[2])):
        if (uid, sid) in recensiti or rnd.random() > 0.35:
            continue
        recensiti.add((uid, sid))
        voto = rnd.choices([5, 4, 3, 2], weights=[45, 35, 15, 5])[0]
        commento = frasi[voto].pop() if frasi[voto] and rnd.random() < 0.7 else None
        cur.execute("INSERT INTO feedback (utente_id, spettacolo_id, voto, commento, data) VALUES (?, ?, ?, ?, ?)",
                    (uid, sid, voto, commento, ts(quando + timedelta(days=1, hours=rnd.randint(-12, 12)))))

    conn.commit()
    conn.close()


if __name__ == "__main__":
    argomenti = [a for a in sys.argv[1:] if a != "--reset"]
    destinazione = argomenti[0] if argomenti else str(BASE_DIR / "data" / "teatro.db")
    Path(destinazione).parent.mkdir(parents=True, exist_ok=True)
    try:
        seed(destinazione, sovrascrivi="--reset" in sys.argv)
    except FileExistsError as e:
        sys.exit(f"Operazione annullata. {e}")
    print(f"Database inizializzato con dati dimostrativi: {destinazione}")
