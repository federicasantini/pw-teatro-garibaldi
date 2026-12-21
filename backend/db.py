####################################################################################################################
#                    Livello di accesso ai dati - connessione SQLite e funzioni di utility                         #
####################################################################################################################

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from flask import current_app, g

SCHEMA_PATH = Path(__file__).with_name("schema.sql")
ATTESA_LOCK_SECONDI = 10  # attesa massima del lock di scrittura in caso di richieste concorrenti


def connetti(percorso: str) -> sqlite3.Connection:
    conn = sqlite3.connect(percorso, isolation_level=None, timeout=ATTESA_LOCK_SECONDI)
    conn.row_factory = sqlite3.Row            # righe accessibili per nome di colonna
    conn.execute("PRAGMA foreign_keys = ON")  # integrità referenziale attiva
    return conn


def get_db() -> sqlite3.Connection:
    # Restituisce la connessione associata alla richiesta HTTP corrente
    # una connessione per richiesta aperta al primo utilizzo e chiusa al termine della richiesta
    if "db" not in g:
        g.db = connetti(current_app.config["DATABASE"])
    return g.db


def close_db(_exc=None):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_db(conn: sqlite3.Connection) -> None:
    # Crea (o ricrea cancellando i dati) tutte le tabelle a partire da schema.sql
    conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))


def aggiorna_schema(percorso: str) -> None:
    # adegua un dB creato con una versione precedente di schema.sql senza perdere i dati
    if not Path(percorso).exists():
        return
    conn = connetti(percorso)
    try:
        tabella = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'spettacoli'").fetchone()
        if tabella is None:
            return  # db vuoto: le tabelle le crea init_db
        colonne = {r["name"] for r in conn.execute("PRAGMA table_info(spettacoli)")}
        vista = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'view' AND name = 'v_occupazione'").fetchone()
        if ({"immagine", "gratuito"} <= colonne and "'incontri'" in tabella["sql"]
                and vista is not None and "gratuito" in vista["sql"]):
            return  # già aggiornato
        # la vista v_occupazione legge la tabella spettacoli: viene tolta durante le modifiche
        # e ricreata alla fine con la definizione attuale di schema.sql
        conn.execute("DROP VIEW IF EXISTS v_occupazione")
        if "immagine" not in colonne:
            conn.execute("ALTER TABLE spettacoli ADD COLUMN immagine TEXT")
        _aggiungi_genere_incontri(conn)
        if "gratuito" not in colonne:  # ingresso gratuito con prenotazione
            conn.execute("ALTER TABLE spettacoli ADD COLUMN gratuito INTEGER NOT NULL DEFAULT 0 "
                         "CHECK (gratuito IN (0, 1))")
        schema = SCHEMA_PATH.read_text(encoding="utf-8")
        inizio = schema.index("CREATE VIEW v_occupazione")
        conn.execute(schema[inizio:schema.index(";", inizio)])
    finally:
        conn.close()


def _aggiungi_genere_incontri(conn: sqlite3.Connection) -> None:
    # SQLite non permette di modificare un vincolo CHECK: la tabella spettacoli viene ricreata con il
    # vincolo aggiornato e gli stessi dati (procedura indicata nella documentazione di SQLite per ALTER TABLE)
    riga = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'spettacoli'").fetchone()
    if "'incontri'" in riga["sql"]:
        return
    nuova = riga["sql"].replace("'ragazzi')", "'ragazzi', 'incontri')", 1)
    nuova = nuova.replace("CREATE TABLE spettacoli", "CREATE TABLE spettacoli_nuova", 1)
    conn.execute("PRAGMA foreign_keys = OFF")  # evita che DROP TABLE cancelli a cascata repliche e feedback
    try:
        conn.execute("BEGIN IMMEDIATE")
        conn.execute(nuova)
        conn.execute("INSERT INTO spettacoli_nuova SELECT * FROM spettacoli")
        conn.execute("DROP TABLE spettacoli")
        conn.execute("ALTER TABLE spettacoli_nuova RENAME TO spettacoli")
        if conn.execute("PRAGMA foreign_key_check").fetchall():
            raise sqlite3.IntegrityError("riferimenti non validi dopo l'aggiornamento di spettacoli")
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


def query_all(sql: str, params=()) -> list[dict]:
    return [dict(r) for r in get_db().execute(sql, params).fetchall()]


def query_one(sql: str, params=()) -> dict | None:
    row = get_db().execute(sql, params).fetchone()
    return dict(row) if row else None


def execute(sql: str, params=()) -> int:
    # esegue comando di scrittura e restituisce l'id dell'ultima riga inserita
    return get_db().execute(sql, params).lastrowid


def modifica(sql: str, params=()) -> int:
    # esegue UPDATE/DELETE e restituisce il numero di righe coinvolte
    # serve per gli aggiornamenti condizionati >>>> se due richieste concorrenti tentano la stessa transizione,
    # solo una modifica la riga e l'altra ottiene 0

    return get_db().execute(sql, params).rowcount


@contextmanager
def transazione():
    # transazione con lock di scrittura immediato (BEGIN IMMEDIATE) >>>> impedito l'overbooking
    conn = get_db()
    gia_accodate = len(g.get("posta", []))
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        del g.get("posta", [])[gia_accodate:]  # no email per operazioni annullate
        raise
    else:
        conn.execute("COMMIT")


def lista_json(valori) -> str:
    # parametro per `IN (SELECT value FROM json_each(?))` >>>> una sola query per N id
    return json.dumps(list(valori))


def euro(centesimi) -> float:
    # gli importi sono memorizzati in centesimi (int) e le API li espongono in euro
    return round((centesimi or 0) / 100, 2)
