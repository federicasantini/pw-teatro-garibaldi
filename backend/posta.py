####################################################################################################################
#                                          Spedizione delle email (SMTP)                                           #
####################################################################################################################

# Le credenziali stanno nel file .env (escluso da git, vedi .env.example) o nelle variabili d'ambiente
# Senza TG_SMTP_HOST non parte nessuna email e i messaggi restano solo nella pagina Notifiche

# Prova della configurazione: python -m backend.posta indirizzo@esempio.it

import io
import os
import smtplib
import ssl
import sys
from concurrent.futures import ThreadPoolExecutor
from email.headerregistry import Address
from email.message import EmailMessage
from email.utils import localtime, make_msgid
from pathlib import Path

import segno
from flask import current_app, g

FILE_ENV = Path(__file__).resolve().parent.parent / ".env"
ATTESA_SECONDI = 15
DOMINI_DIMOSTRATIVI = ("example.com", "teatrogaribaldi.it", ".invalid")  # account di prova: caselle inesistenti o altrui

# un solo thread: le richieste HTTP non aspettano il server di posta
coda = ThreadPoolExecutor(max_workers=1, thread_name_prefix="posta")


def leggi_env(percorso: Path = FILE_ENV) -> dict:
    valori = {}
    if percorso.exists():
        for riga in percorso.read_text(encoding="utf-8-sig").splitlines():
            chiave, uguale, valore = riga.partition("=")
            if uguale and not chiave.lstrip().startswith("#"):
                valori[chiave.strip()] = valore.strip().strip("\"'")
    return valori


def impostazioni() -> dict | None:
    env = {**leggi_env(), **os.environ}
    if not env.get("TG_SMTP_HOST"):
        return None
    sicurezza = env.get("TG_SMTP_SICUREZZA") or "starttls"
    if sicurezza not in ("starttls", "ssl", "nessuna"):
        raise ValueError("TG_SMTP_SICUREZZA deve essere starttls, ssl o nessuna")
    utente = env.get("TG_SMTP_UTENTE", "")
    return {
        "host": env["TG_SMTP_HOST"],
        "porta": int(env.get("TG_SMTP_PORTA") or {"starttls": 587, "ssl": 465, "nessuna": 25}[sicurezza]),
        "sicurezza": sicurezza,
        "utente": utente,
        "password": env.get("TG_SMTP_PASSWORD", ""),
        "mittente": env.get("TG_SMTP_MITTENTE") or utente,
        "solo_a": env.get("TG_SMTP_SOLO_A", ""),
    }


def raggiungibile(destinatario: str) -> bool:
    smtp = current_app.config["SMTP"]
    return bool(smtp) and (bool(smtp["solo_a"]) or not destinatario.endswith(DOMINI_DIMOSTRATIVI))


def accoda(destinatario: str, oggetto: str, corpo: str, codici: tuple | list = ()) -> None:
    # I messaggi partono a fine richiesta: se la transazione viene annullata (db.transazione) vengono scartati
    if raggiungibile(destinatario):
        g.setdefault("posta", []).append((destinatario, oggetto, corpo, codici))


def spedisci_accodate(_exc=None) -> None:
    messaggi = g.pop("posta", None)
    if messaggi:
        coda.submit(_consegna, current_app.config["SMTP"], messaggi, current_app.logger)


def _componi(smtp: dict, destinatario: str, oggetto: str, corpo: str, codici: tuple | list = ()) -> EmailMessage:
    if smtp["solo_a"]:
        corpo = f"[Messaggio di prova destinato a {destinatario}]\n\n{corpo}"
        destinatario = smtp["solo_a"]
    msg = EmailMessage()
    msg["Subject"] = " ".join(oggetto.split())
    msg["From"] = Address("Teatro Garibaldi", addr_spec=smtp["mittente"])
    msg["To"] = Address(addr_spec=destinatario)
    msg["Date"] = localtime()  # senza data e identificativo è più facile finire nello spam
    msg["Message-ID"] = make_msgid(domain=smtp["mittente"].partition("@")[2])
    msg.set_content(corpo)
    for codice in codici:
        png = io.BytesIO()
        segno.make(codice, error="m").save(png, kind="png", scale=8, border=3)
        msg.add_attachment(png.getvalue(), maintype="image", subtype="png", filename=f"{codice}.png")
    return msg


def _connetti(smtp: dict) -> smtplib.SMTP:
    if smtp["sicurezza"] == "ssl":
        server = smtplib.SMTP_SSL(smtp["host"], smtp["porta"], timeout=ATTESA_SECONDI, context=ssl.create_default_context())
    else:
        server = smtplib.SMTP(smtp["host"], smtp["porta"], timeout=ATTESA_SECONDI)
    try:
        if smtp["sicurezza"] == "starttls":
            server.starttls(context=ssl.create_default_context())
        if smtp["utente"] and smtp["sicurezza"] != "nessuna":  # mai la password su una connessione in chiaro
            server.login(smtp["utente"], smtp["password"])
    except BaseException:
        server.close()
        raise
    return server


def _consegna(smtp: dict, messaggi: list[tuple], log) -> None:
    # Un problema con la posta non deve fermare il sito: si annota nel log e il messaggio resta nelle Notifiche
    try:
        with _connetti(smtp) as server:
            for destinatario, oggetto, corpo, codici in messaggi:
                try:
                    server.send_message(_componi(smtp, destinatario, oggetto, corpo, codici))
                    log.info("Email inviata: %s", oggetto)
                except (smtplib.SMTPResponseException, smtplib.SMTPRecipientsRefused, ValueError) as e:
                    log.error("Email non inviata (%s): %s", oggetto, e)
    except (OSError, smtplib.SMTPException) as e:
        log.error("Server di posta non disponibile: %s", e)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Uso: python -m backend.posta indirizzo@esempio.it")
    configurazione = impostazioni()
    if not configurazione:
        sys.exit("Posta non configurata: copia .env.example in .env e compila i valori")
    try:
        with _connetti(configurazione) as connessione:
            connessione.send_message(_componi(configurazione, sys.argv[1], "Prova di invio",
                                              "Se leggi questo messaggio, l'invio delle email funziona."))
    except (OSError, smtplib.SMTPException, ValueError) as errore:
        sys.exit(f"Invio non riuscito: {errore}")
    print("Email di prova inviata")
