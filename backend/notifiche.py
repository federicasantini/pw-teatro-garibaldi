####################################################################################################################
#                                    Comunicazioni agli utenti                                                     #
####################################################################################################################

# Ogni messaggio è salvato nella tabella `notifiche`, consultabile dall'utente nella pagina Notifiche, e se la posta
# è configurata parte anche via email (vedi posta.py)


from flask import current_app

from . import tempo
from .db import execute, query_one
from .posta import accoda

FIRMA = "\n\nTeatro Garibaldi · Biglietteria: mar–sab 10–13 / 16–19"


def invia(utente_id: int, oggetto: str, corpo: str, codici: tuple | list = ()) -> None:
    # `codici`: biglietti di cui allegare il QR code all'email

    utente = query_one("SELECT email, email_ospite FROM utenti WHERE id = ? AND eliminato_il IS NULL", (utente_id,))
    if not utente:
        return
    destinatario = utente["email_ospite"] or utente["email"]
    if not utente["email_ospite"]:  # chi prenota senza account non ha la pagina Notifiche
        execute(
            "INSERT INTO notifiche (utente_id, destinatario, oggetto, corpo, creata_il) VALUES (?, ?, ?, ?, ?)",
            (utente_id, destinatario, oggetto, corpo + FIRMA, tempo.istante()),
        )
    accoda(destinatario, oggetto, corpo + FIRMA, codici)
    current_app.logger.info("Notifica a %s: %s", destinatario, oggetto)


def data_leggibile(data_ora: str) -> str:
    giorno, ora = data_ora.split("T")
    a, m, g = giorno.split("-")
    return f"{g}/{m}/{a} alle {ora[:5]}"
