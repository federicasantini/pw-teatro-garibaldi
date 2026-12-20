#################################################
#             Test invio email                  #
#################################################

import smtplib

import pytest

from backend import posta

from .conftest import accedi_come, nuovo_utente, prima_replica_futura

SMTP = {"host": "smtp.prova.test", "porta": 587, "sicurezza": "starttls", "utente": "teatro@prova.test",
        "password": "segreta", "mittente": "teatro@prova.test", "solo_a": ""}


class ServerFinto:
    def __init__(self, *_, **__):
        self.passi = []

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def starttls(self, **_):
        self.passi.append("tls")

    def login(self, *_):
        self.passi.append("login")

    def close(self):
        pass

    def send_message(self, msg):
        if "rifiutato" in str(msg["To"]):
            raise smtplib.SMTPRecipientsRefused({})
        assert self.passi in (["tls", "login"], [])  # password solo dopo l'avvio della cifratura
        self.inviate.append(msg)


class CodaImmediata:
    def submit(self, funzione, *args):
        funzione(*args)


@pytest.fixture
def inviate(app, monkeypatch):
    ServerFinto.inviate = []
    monkeypatch.setattr(posta.smtplib, "SMTP", ServerFinto)
    monkeypatch.setattr(posta, "coda", CodaImmediata())
    app.config["SMTP"] = dict(SMTP)
    return ServerFinto.inviate


def registra(client, email):
    r = client.post("/api/auth/registrazione", json={"nome": "Ada", "cognome": "Neri", "email": email,
                                                     "password": "Sicura123", "consenso_privacy": True})
    assert r.status_code == 201
    return {"Authorization": f"Bearer {r.get_json()['token']}"}


def test_email_di_conferma(client, inviate):
    h = registra(client, "ada@posta.test")
    rep = prima_replica_futura(client)
    r = client.post("/api/prenotazioni", headers=h, json={"replica_id": rep["id"], "settore_id": 1, "num_posti": 1})
    assert [m["To"] for m in inviate] == ["ada@posta.test"] * 2
    assert inviate[1]["Subject"].startswith("Prenotazione confermata")
    assert inviate[1]["Date"] and inviate[1]["Message-ID"].endswith("@prova.test>")
    codice = r.get_json()["codice"]
    assert codice in inviate[1].get_body().get_content()
    allegati = list(inviate[1].iter_attachments())
    assert [a.get_filename() for a in allegati] == [f"{codice}.png"] and allegati[0].get_content().startswith(b"\x89PNG")


def test_account_dimostrativi_esclusi(app, client, inviate):
    nuovo_utente(client)
    assert inviate == []
    app.config["SMTP"]["solo_a"] = "prova@posta.test"
    nuovo_utente(client)
    assert inviate[0]["To"] == "prova@posta.test" and "@example.com" in inviate[0].get_content()


def test_posta_non_disponibile(client, inviate, monkeypatch):
    # se il server di posta non risponde la richiesta va comunque a buon fine 
    def rotto(*_, **__):
        raise ConnectionRefusedError("spento")
    monkeypatch.setattr(posta.smtplib, "SMTP", rotto)
    h = registra(client, "ada@posta.test")
    assert len(client.get("/api/notifiche", headers=h).get_json()) == 1


def test_un_destinatario_rifiutato_non_ferma_gli_altri(app, inviate):
    posta._consegna(SMTP, [("rifiutato@posta.test", "A", "a", ()), ("x,y@posta.test", "B", "b", ()),
                           ("ok@posta.test", "C\nD", "c", ())],
                    app.logger)
    assert [(m["To"], m["Subject"]) for m in inviate] == [("ok@posta.test", "C D")]


def test_nessuna_email_se_l_operazione_viene_annullata(app, client, inviate, monkeypatch):
    # annullamento di una replica interrotto a metà >>>> i dati tornano come prima e non parte nessuna email 
    from backend.api import catalogo
    h = registra(client, "ada@posta.test")
    rep = prima_replica_futura(client)
    client.post("/api/prenotazioni", headers=h, json={"replica_id": rep["id"], "settore_id": 1, "num_posti": 1})
    inviate.clear()
    vera = catalogo.invia

    def invia_e_interrompi(*args):
        vera(*args)
        raise RuntimeError("interruzione")
    monkeypatch.setattr(catalogo, "invia", invia_e_interrompi)
    app.config["PROPAGATE_EXCEPTIONS"] = False
    r = client.patch(f"/api/repliche/{rep['id']}", headers=accedi_come(client, "operatore"), json={"stato": "annullata"})
    assert r.status_code == 500 and inviate == []


def test_lettura_file_env(tmp_path, monkeypatch):
    f = tmp_path / ".env"
    f.write_text("# commento\nTG_SMTP_HOST = smtp.prova.test\nTG_SMTP_PASSWORD='a=b'\n", encoding="utf-8")
    assert posta.leggi_env(f) == {"TG_SMTP_HOST": "smtp.prova.test", "TG_SMTP_PASSWORD": "a=b"}
    monkeypatch.setattr(posta, "leggi_env", dict)
    monkeypatch.delenv("TG_SMTP_HOST", raising=False)
    assert posta.impostazioni() is None
    monkeypatch.setenv("TG_SMTP_HOST", "smtp.prova.test")
    assert (posta.impostazioni()["porta"], posta.impostazioni()["sicurezza"]) == (587, "starttls")


def test_ospite_riceve_i_biglietti_alla_sua_email(client, inviate):
    rep = prima_replica_futura(client)
    r = client.post("/api/prenotazioni", json={
        "replica_id": rep["id"], "settore_id": 1, "biglietti": [{"tariffa_id": 1, "num_posti": 1}],
        "ospite": {"nome": "Ugo", "cognome": "Verdi", "email": "ugo@posta.test", "consenso_privacy": True}})
    assert r.status_code == 201 and r.get_json()["inviata_a"] == "ugo@posta.test"
    assert [m["To"] for m in inviate] == ["ugo@posta.test"]
    pren = r.get_json()["prenotazioni"][0]
    client.post("/api/prenotazioni/ospite/annulla", json={"codice": pren["codice"], "email": "ugo@posta.test"})
    assert inviate[1]["To"] == "ugo@posta.test" and inviate[1]["Subject"].startswith("Prenotazione annullata")
