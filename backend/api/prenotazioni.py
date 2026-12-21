###################################################################################################################
#                           API di prenotazione, QR code e check-in                                               #
###################################################################################################################

# Creazione, consultazione, annullamento e convalida delle prenotazioni

import io
import secrets
from datetime import datetime, timedelta

import segno
from flask import Blueprint, Response, jsonify, request

from .. import tempo
from ..audit import registra
from ..auth import is_staff, login_richiesto, registra_tentativo_fallito, utente_corrente, verifica_tentativi
from ..db import execute, modifica, query_all, query_one, transazione
from ..errors import ApiError
from ..notifiche import data_leggibile, invia
from ..posta import raggiungibile
from ..validation import corpo_json, email_valida, intero, richiesti, testo
from .lista_attesa import notifica_posti_liberati

bp = Blueprint("prenotazioni", __name__)

MAX_POSTI_PER_PRENOTAZIONE = 6
MAX_POSTI_PER_UTENTE_REPLICA = 6     # tetto complessivo per utente e replica (per bloccare il bagarinaggio)
ORE_LIMITE_ANNULLAMENTO = 24
CHECK_IN_APERTURA = timedelta(hours=2)  # il check-in apre 2h prima dell'inizio
DURATA_PREDEFINITA_MIN = 120            # e chiude a fine spettacolo (durata o 2h se ignota)
STATI = ("confermata", "annullata", "utilizzata")
ALFABETO_CODICE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # senza caratteri ambigui (O/0, I/1)

SELECT_PRENOTAZIONE = """
    SELECT p.id, p.codice, p.utente_id, p.replica_id, p.settore_id, p.tariffa_id, p.num_posti,
           p.prezzo_unitario_cent / 100.0 AS prezzo_unitario,
           p.importo_cent / 100.0 AS importo_totale,
           p.stato, p.data_prenotazione, p.annullata_il, p.check_in_il,
           r.data_ora, r.stato AS stato_replica, r.spettacolo_id, s.titolo, s.durata_minuti,
           se.nome AS settore, t.nome AS tariffa, t.richiede_documento,
           u.nome || ' ' || u.cognome AS intestatario, COALESCE(u.email_ospite, u.email) AS email
    FROM prenotazioni p
    JOIN repliche r   ON r.id = p.replica_id
    JOIN spettacoli s ON s.id = r.spettacolo_id
    JOIN settori se   ON se.id = p.settore_id
    JOIN tariffe t    ON t.id = p.tariffa_id
    JOIN utenti u     ON u.id = p.utente_id
"""


def _nuovo_codice() -> str:
    return "TG-" + "".join(secrets.choice(ALFABETO_CODICE) for _ in range(6))


def prezzo_scontato(prezzo_cent: int, sconto_pct: int) -> int:
    # Prezzo unitario in centesimi dopo lo sconto
    return (prezzo_cent * (100 - sconto_pct) + 50) // 100


def leggi_prenotazione(pid: int) -> dict | None:
    return query_one(SELECT_PRENOTAZIONE + " WHERE p.id = ?", (pid,))


@bp.get("/tariffe")
def tariffe():
    return jsonify(query_all(
        """SELECT id, codice, nome, descrizione, sconto_pct, richiede_documento
           FROM tariffe WHERE attiva = 1 ORDER BY sconto_pct, id"""))


def _leggi_biglietti(dati: dict) -> list[tuple[dict, int]]:
    # Coppie (tariffa, numero di posti) >>>> da biglietti per più tariffe insieme oppure da tariffa_id e num_posti
    if "biglietti" in dati:
        voci = dati["biglietti"]
        if not isinstance(voci, list) or not voci or not all(isinstance(v, dict) for v in voci):
            raise ApiError(422, "Il campo 'biglietti' deve essere un elenco di {tariffa_id, num_posti}")
    else:
        richiesti(dati, "num_posti")
        voci = [dati]

    biglietti = []
    for voce in voci:
        num_posti = intero(voce.get("num_posti"), "num_posti", 1, MAX_POSTI_PER_PRENOTAZIONE)
        if voce.get("tariffa_id") in (None, ""):
            tariffa = query_one("SELECT * FROM tariffe WHERE codice = 'INTERO'")
        else:
            tariffa = query_one("SELECT * FROM tariffe WHERE id = ? AND attiva = 1",
                                (intero(voce["tariffa_id"], "tariffa_id", 1),))
            if not tariffa:
                raise ApiError(422, "Tariffa non valida")
        if any(tariffa["id"] == t["id"] for t, _ in biglietti):
            raise ApiError(422, "Ogni tariffa può comparire una sola volta")
        biglietti.append((tariffa, num_posti))
    if sum(n for _, n in biglietti) > MAX_POSTI_PER_PRENOTAZIONE:
        raise ApiError(422, f"Puoi prenotare al massimo {MAX_POSTI_PER_PRENOTAZIONE} posti alla volta")
    return biglietti


def _leggi_ospite(dati) -> dict:
    # Dati di chi prenota senza accedere >>>> l'email serve per inviare i biglietti
    # può essere anche quella di un account, ma senza login la prenotazione non viene collegata a quell'account
    if not isinstance(dati, dict):
        raise ApiError(422, "Il campo 'ospite' deve contenere nome, cognome ed email")
    richiesti(dati, "nome", "cognome", "email")
    ospite = {"nome": testo(dati["nome"], "nome", 100), "cognome": testo(dati["cognome"], "cognome", 100),
              "email": email_valida(dati["email"])}
    if dati.get("consenso_privacy") is not True:
        raise ApiError(422, "È necessario accettare l'informativa sulla privacy")
    return ospite


def _registra_ospite(ospite: dict) -> int:
    # riga senza credenziali >>>> l'indirizzo in email è fittizio e la password non è valida
    return execute(
        """INSERT INTO utenti (nome, cognome, email, password_hash, consenso_privacy, data_registrazione, email_ospite)
           VALUES (?, ?, ?, '!', 1, ?, ?)""",
        (ospite["nome"], ospite["cognome"], f"ospite-{secrets.token_hex(12)}@anonimo.invalid", tempo.istante(),
         ospite["email"]))


@bp.post("/prenotazioni")
def crea_prenotazione():
    # prenota un utente autenticato oppure chi senza account indica i propri dati nel campo ospite
    # con più tariffe viene creato un biglietto per tariffa, ognuno con il proprio codice
    # la riduzione si verifica solo su chi ne ha diritto e ogni biglietto si può annullare da solo
    utente = utente_corrente()
    dati = corpo_json() if utente or request.is_json else {}
    if utente is None and "ospite" not in dati:
        raise ApiError(401, "Autenticazione richiesta")
    richiesti(dati, "replica_id", "settore_id")
    replica_id = intero(dati["replica_id"], "replica_id", 1)
    settore_id = intero(dati["settore_id"], "settore_id", 1)
    biglietti = _leggi_biglietti(dati)
    num_posti = sum(n for _, n in biglietti)
    ospite = None if utente else _leggi_ospite(dati["ospite"])

    # la transazione con lock immediato rende atomiche la verifica della disponibilità
    # e l'inserimento >>>> due richieste concorrenti non possono vendere gli stessi posti
    with transazione():
        replica = query_one("""SELECT r.*, s.attivo, s.gratuito FROM repliche r JOIN spettacoli s ON s.id = r.spettacolo_id
                               WHERE r.id = ?""", (replica_id,))
        if not replica:
            raise ApiError(404, "Replica non trovata")
        if not replica["attivo"]:
            raise ApiError(409, "Lo spettacolo è stato ritirato e non è più prenotabile")
        if replica["stato"] != "programmata":
            raise ApiError(409, "La replica non è prenotabile")
        if replica["data_ora"] <= tempo.minuti():
            raise ApiError(409, "La replica è già iniziata o conclusa")
        if replica["gratuito"] and any(t["codice"] != "INTERO" for t, _ in biglietti):
            raise ApiError(422, "L'ingresso è gratuito: le riduzioni non si applicano")

        occ = query_one("SELECT * FROM v_occupazione WHERE replica_id = ? AND settore_id = ?",
                        (replica_id, settore_id))
        if not occ:
            raise ApiError(422, "Il settore indicato non appartiene alla sala della replica")

        gia_prenotati = query_one(
            f"""SELECT COALESCE(SUM(p.num_posti), 0) AS n FROM prenotazioni p JOIN utenti u ON u.id = p.utente_id
                WHERE {'u.email_ospite' if ospite else 'u.id'} = ? AND p.replica_id = ? AND p.stato <> 'annullata'""",
            (ospite["email"] if ospite else utente["id"], replica_id))["n"]
        residui = MAX_POSTI_PER_UTENTE_REPLICA - gia_prenotati
        if num_posti > residui:
            raise ApiError(409, f"Puoi prenotare al massimo {MAX_POSTI_PER_UTENTE_REPLICA} posti "
                                f"(te ne restano {max(residui, 0)})",
                           {"posti_ancora_prenotabili": max(residui, 0)})

        liberi = occ["posti_totali"] - occ["posti_occupati"]
        if num_posti > liberi:
            raise ApiError(409, f"Posti insufficienti nel settore {occ['settore']}",
                           {"posti_disponibili": liberi})

        uid = _registra_ospite(ospite) if ospite else utente["id"]
        creati = []
        for tariffa, posti in biglietti:
            codice = _nuovo_codice()
            while query_one("SELECT 1 FROM prenotazioni WHERE codice = ?", (codice,)):
                codice = _nuovo_codice()
            unitario = prezzo_scontato(occ["prezzo_cent"], tariffa["sconto_pct"])
            creati.append(execute(
                """INSERT INTO prenotazioni (codice, utente_id, replica_id, settore_id, tariffa_id, num_posti,
                                             prezzo_unitario_cent, importo_cent, data_prenotazione)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (codice, uid, replica_id, settore_id, tariffa["id"], posti,
                 unitario, unitario * posti, tempo.istante()),
            ))
        # chi prenota esce dalla lista d'attesa di quella replica
        modifica("DELETE FROM lista_attesa WHERE utente_id = ? AND replica_id = ?", (uid, replica_id))

    prenotazioni = [leggi_prenotazione(pid) for pid in creati]
    _avvisa_conferma((ospite or utente)["nome"], prenotazioni, bool(ospite))
    if "biglietti" not in dati:
        return jsonify(prenotazioni[0]), 201
    email = prenotazioni[0]["email"]
    return jsonify({"prenotazioni": prenotazioni, "num_posti": num_posti, "inviata_a": email if raggiungibile(email) else None,
                    "importo_totale": round(sum(p["importo_totale"] for p in prenotazioni), 2)}), 201


def _avvisa_conferma(nome: str, prenotazioni: list[dict], ospite: bool) -> None:
    # un solo messaggio anche quando i biglietti sono più di uno
    prima = prenotazioni[0]
    totale = sum(p["importo_totale"] for p in prenotazioni)  # 0 per gli eventi a ingresso gratuito
    righe = "\n".join(f"- {p['num_posti']} x {p['tariffa']}: "
                      + (f"€ {p['importo_totale']:.2f}" if totale else "ingresso gratuito")
                      + f", codice d'ingresso {p['codice']}"
                      for p in prenotazioni)
    ridotte = [p["tariffa"] for p in prenotazioni if p["richiede_documento"]]
    nota_doc = (f"\nAll'ingresso porta un documento per aver diritto alla riduzione: {', '.join(ridotte)}"
                if ridotte else "")
    dove = ("Per rivedere i biglietti o annullarli apri «Prenotazione senza account» sul sito e inserisci codice ed email."
            if ospite else "Il QR code di ogni biglietto è anche nella tua area personale.")
    invia(prima["utente_id"], f"Prenotazione confermata: {prima['titolo']}",
          f"Ciao {nome},\nla tua prenotazione è confermata!\n\n"
          f"Spettacolo: {prima['titolo']}\nData: {data_leggibile(prima['data_ora'])}\n"
          f"Settore: {prima['settore']}\n{righe}\n"
          + (f"Totale: € {totale:.2f} (da pagare in biglietteria)" if totale else "Ingresso gratuito, posto riservato")
          + f"{nota_doc}\n\n"
          f"{dove}", codici=[p["codice"] for p in prenotazioni])


@bp.get("/prenotazioni")
@login_richiesto()
def elenco_prenotazioni():
    # lo spettatore vede le proprie prenotazioni, operatore e admin le vedono tutte
    utente = utente_corrente()
    condizioni, params = [], []
    if not is_staff(utente) or request.args.get("mie") == "1":
        condizioni.append("p.utente_id = ?")
        params.append(utente["id"])
    if rid := request.args.get("replica_id"):
        condizioni.append("p.replica_id = ?")
        params.append(intero(rid, "replica_id"))
    if stato := request.args.get("stato"):
        if stato not in STATI:
            raise ApiError(422, "Stato non valido")
        condizioni.append("p.stato = ?")
        params.append(stato)
    where = ("WHERE " + " AND ".join(condizioni)) if condizioni else ""
    return jsonify(query_all(f"{SELECT_PRENOTAZIONE} {where} ORDER BY r.data_ora DESC, p.id DESC", params))


def annulla(pren: dict, motivo: str | None = None) -> bool:
    # annulla una prenotazione confermata
    if not modifica("UPDATE prenotazioni SET stato = 'annullata', annullata_il = ? WHERE id = ? AND stato = 'confermata'",
                    (tempo.istante(), pren["id"])):
        return False
    invia(pren["utente_id"], f"Prenotazione annullata: {pren['titolo']}",
          f"La prenotazione {pren['codice']} per «{pren['titolo']}» del {data_leggibile(pren['data_ora'])} "
          f"è stata annullata.{(' ' + motivo) if motivo else ''}")
    notifica_posti_liberati(pren["replica_id"])
    return True


def _verifica_annullabile(pren: dict, staff: bool = False) -> None:
    if pren["stato"] != "confermata":
        raise ApiError(409, "La prenotazione non è annullabile")
    limite = datetime.fromisoformat(pren["data_ora"]) - timedelta(hours=ORE_LIMITE_ANNULLAMENTO)
    if tempo.adesso() > limite and not staff:
        raise ApiError(409, f"L'annullamento è possibile fino a {ORE_LIMITE_ANNULLAMENTO} ore prima dello spettacolo")


@bp.delete("/prenotazioni/<int:pid>")
@login_richiesto()
def annulla_prenotazione(pid):
    utente = utente_corrente()
    pren = leggi_prenotazione(pid)
    if not pren:
        raise ApiError(404, "Prenotazione non trovata")
    staff = is_staff(utente)
    if pren["utente_id"] != utente["id"] and not staff:
        raise ApiError(403, "Non puoi annullare prenotazioni di altri utenti")
    _verifica_annullabile(pren, staff)
    da_staff = pren["utente_id"] != utente["id"]
    if not annulla(pren, "Annullamento effettuato dalla biglietteria" if da_staff else None):
        raise ApiError(409, "La prenotazione non è annullabile")
    if da_staff:
        registra("prenotazioni.annullata_da_staff", oggetto=f"prenotazione:{pid}", dettagli={"codice": pren["codice"]})
    return "", 204


# Prenotazioni come ospite
def _prenotazione_ospite() -> dict:
    # codice ed email insieme fanno da credenziale
    # stesso limite di tentativi del login
    dati = corpo_json()
    richiesti(dati, "codice", "email")
    codice, email = testo(dati["codice"], "codice", 20).upper(), email_valida(dati["email"])
    verifica_tentativi(email)
    pren = query_one(SELECT_PRENOTAZIONE + " WHERE p.codice = ? AND u.email_ospite = ?", (codice, email))
    if not pren:
        registra_tentativo_fallito(email)
        raise ApiError(404, "Nessuna prenotazione senza account con questo codice e questa email")
    return pren


@bp.post("/prenotazioni/ospite")
def leggi_ospite():
    pren = _prenotazione_ospite()
    qr = segno.make(pren["codice"], error="m").svg_data_uri(scale=6, border=2, dark="#241a17")
    return jsonify({**pren, "qr": qr})


@bp.post("/prenotazioni/ospite/annulla")
def annulla_ospite():
    pren = _prenotazione_ospite()
    _verifica_annullabile(pren)
    if not annulla(pren):
        raise ApiError(409, "La prenotazione non è annullabile")
    return "", 204


@bp.get("/prenotazioni/<int:pid>/qr")
@login_richiesto()
def qr_code(pid):
    # QR code del codice della prenotazione da mostrare all'ingresso
    utente = utente_corrente()
    pren = query_one("SELECT codice, utente_id FROM prenotazioni WHERE id = ?", (pid,))
    if not pren:
        raise ApiError(404, "Prenotazione non trovata")
    if pren["utente_id"] != utente["id"] and not is_staff(utente):
        raise ApiError(403, "Non puoi visualizzare prenotazioni di altri utenti")
    buf = io.BytesIO()
    segno.make(pren["codice"], error="m").save(buf, kind="svg", scale=6, border=2, dark="#241a17",
                                               xmldecl=False, title=pren["codice"])
    return Response(buf.getvalue(), mimetype="image/svg+xml",
                    headers={"Cache-Control": "private, max-age=86400"})


@bp.post("/prenotazioni/check-in")
@login_richiesto("operatore")
def check_in():
    # convalida all'ingresso del codice prenotazione (digitato o letto dal QR code)
    dati = corpo_json()
    richiesti(dati, "codice")
    codice = testo(dati["codice"], "codice", 20).upper()

    def rifiuta(status: int, messaggio: str, prenotazione: dict | None = None):
        # ogni ingresso rifiutato finisce nel registro >>>> molti rifiuti ravvicinati
        # possono indicare biglietti falsi o copiati (rif. regola check_in_sospetti)
        registra("prenotazioni.check_in", esito="negato", oggetto=f"codice:{codice}", dettagli={"motivo": messaggio})
        raise ApiError(status, messaggio, {"prenotazione": prenotazione} if prenotazione else None)

    pren = query_one(SELECT_PRENOTAZIONE + " WHERE p.codice = ?", (codice,))
    if not pren:
        rifiuta(404, "Codice prenotazione inesistente")
    if pren["stato"] == "utilizzata":
        rifiuta(409, "Prenotazione già utilizzata", pren)
    if pren["stato"] == "annullata":
        rifiuta(409, "Prenotazione annullata", pren)

    # Il biglietto vale solo per la propria replica
    # check-in aperto da 2 ore prima dell'inizio fino al termine dello spettacolo
    inizio = datetime.fromisoformat(pren["data_ora"])
    fine = inizio + timedelta(minutes=pren["durata_minuti"] or DURATA_PREDEFINITA_MIN)
    ora = tempo.adesso()
    if pren["stato_replica"] != "programmata" and not (pren["stato_replica"] == "conclusa" and ora <= fine):
        rifiuta(409, "La replica non è valida", pren)
    if ora < inizio - CHECK_IN_APERTURA:
        rifiuta(409, f"Il biglietto è per un'altra data: {data_leggibile(pren['data_ora'])}", pren)
    if ora > fine:
        rifiuta(409, f"Biglietto scaduto: lo spettacolo era il {data_leggibile(pren['data_ora'])}", pren)

    # Aggiornamento condizionato >>>> se due varchi leggono lo stesso codice nello stesso istante solo uno convalida l'ingresso
    if not modifica("UPDATE prenotazioni SET stato = 'utilizzata', check_in_il = ? WHERE id = ? AND stato = 'confermata'",
                    (tempo.istante(ora), pren["id"])):
        rifiuta(409, "Prenotazione già utilizzata", leggi_prenotazione(pren["id"]))
    registra("prenotazioni.check_in", oggetto=f"prenotazione:{pren['id']}", dettagli={"codice": codice})
    return jsonify(leggi_prenotazione(pren["id"]))
