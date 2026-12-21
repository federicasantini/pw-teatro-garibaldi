# Teatro Garibaldi

Project Work - CdL INFORMATICA PER LE AZIENDE DIGITALI (L-31)

**Tema**

1 - La digitalizzazione dell'impresa

**Traccia**

22 - Digitalizzazione dei processi aziendali in un’impresa culturale: progettazione di una piattaforma informatica per la gestione di servizi, dati e utenti 

**Titolo dell'elaborato**

La trasformazione digitale del Teatro Garibaldi: progettazione e sviluppo di un'applicazione web per la gestione dei servizi e il coinvolgimento della comunità.

**Descrizione**

Prototipo di piattaforma web per la digitalizzazione dei processi di un teatro: programmazione, prenotazione dei posti, biglietto con QR code, lista d'attesa, area personale con messaggi, check-in all'ingresso, raccolta delle recensioni, gestione del catalogo con repliche, dashboard con indicatori di attività esportabili per gli amministratori.

Il caso di studio è il **Teatro Garibaldi di Mazara del Vallo**, piccolo teatro storico siciliano di proprietà comunale e, ad oggi, gestito direttamente dal Comune. I dati dimostrativi riproducono la sala di **92 posti**, suddivisi in platea (52), palchi (28) e loggione (12). La ripartizione per settore, i prezzi e gli spettacoli sono ipotetici.


## Stack tecnologico

| Livello | Tecnologia |
|--------------|-------------------------------------------------|
| Front-end | HTML5, JavaScript, [Bootstrap Italia](https://italia.github.io/bootstrap-italia/) 2.18 e [Design Tokens Italia](https://github.com/italia/design-tokens-italia) 1.3.3 – design system di Designers Italia |
| Back-end | Python 3.10+, Flask 3, segno (QR code) |
| Base dati | SQLite 3 (db relazionale, file `data/teatro.db`) |
| Comunicazione| API REST, formato JSON, autenticazione Bearer token |
| Qualità | pytest (test funzionali, inclusi test di concorrenza e di sicurezza), ruff, Wave, axe DevTools |

## Struttura del repository

```
teatro-garibaldi/
├── backend/
│ ├── app.py # application factory Flask, blueprint, intestazioni di sicurezza, file statici
│ ├── db.py # connessione SQLite, transazioni e funzioni di accesso ai dati
│ ├── schema.sql # schema relazionale (tabelle, vincoli, indici, vista)
│ ├── seed.py # dati dimostrativi della stagione
│ ├── auth.py # sessioni a token, limite tentativi di accesso, RBAC
│ ├── audit.py # registro di audit e log di sicurezza
│ ├── rilevamento.py # regole di rilevamento e avvisi di sicurezza
│ ├── backup.py # backup verificati (SHA-256), rotazione e ripristino
│ ├── tempo.py # data/ora uniformi nel fuso del teatro
│ ├── notifiche.py # messaggi agli utenti (pagina notifiche ed email)
│ ├── posta.py # spedizione delle email via SMTP
│ ├── manutenzione.py # attività periodiche: promemoria, chiusura repliche, pulizia
│ ├── validation.py # validazione dell'input
│ ├── errors.py # errori
│ └── api/ # endpoint REST: utenti, spettacoli, prenotazioni, lista_attesa, feedback, dashboard
├── frontend/
│ ├── index.html # homepage
│ ├── spettacoli.html # spettacoli in programma e passati, calendario, ricerca e filtri
│ ├── spettacolo.html # dettaglio, prenotazione, recensioni
│ ├── prenotazione.html # biglietto di chi ha prenotato senza account
│ ├── accedi.html # login e registrazione
│ ├── area-personale.html # biglietti con QR code e liste d'attesa
│ ├── notifiche.html # notifiche lette e non lette
│ ├── account.html # dati personali, cambio password, esportazione ed eliminazione utente
│ ├── gestione.html # back-office: dashboard, check-in, spettacoli, repliche, utenti
│ ├── privacy.html # informativa sul trattamento dei dati
│ ├── accessibilita.html # bozza della dichiarazione di accessibilità
│ ├── vendor/design-tokens-italia/ # variables.css token di Designers Italia
│ ├── vendor/bootstrap-italia/ # kit Designers Italia (CSS, JS, icone, font)
│ ├── css/fonts.css # font del kit (Titillium Web, Roboto Mono, Lora)
│ ├── css/style.css # customizzazioni
│ └── js/ # api.js, ui.js e pagine/ uno script per pagina
├── test/ # conftest.py, test_api.py, test_miglioramenti.py, test_posta.py, test_sicurezza.py + screenshot in docs/screenshot/test
├── docs/nis2.md # la piattaforma e la direttiva NIS2 (sezione della relazione)
├── docs/diagrammi/ # architettura, ER, casi d'uso, sequenza, stati
├── docs/screenshot/ # schermate del prototipo
├── scripts/screenshot.py # rigenera le schermate
└── requirements.txt
```

## Esecuzione

```bash
# 1. ambiente virtuale e dipendenze (dalla cartella del progetto)
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
  # per Windows usare: .venv\Scripts\activate

# 2. creazione del database con dati dimostrativi
python -m backend.seed # rifiuta di sovrascrivere un database esistente
python -m backend.seed --reset # ricrea il database CANCELLANDO tutti i dati

# 3. avvio del server
python -m backend.app
```

Aprire il browser su **http://localhost:5000**

Il database `data/teatro.db` è incluso volutamente nel repository: contiene gli spettacoli, le immagini e i dati dimostrativi usati durante lo sviluppo, così il prototipo si apre già popolato. Gli utenti sono fittizi. Per ripartire da un database nuovo: `python -m backend.seed --reset`.

Variabili d'ambiente (facoltative)

| Variabile | Predefinito | Significato |
|---|---|---|
| `TG_DATABASE` | `data/teatro.db` | Percorso del database |
| `TG_DEBUG` | – | `1` attiva il debugger di Flask |
| `TG_HOST` / `TG_PORT` | `127.0.0.1` / `5000` | Indirizzo e porta di ascolto |
| `TG_FUSO_ORARIO` | `Europe/Rome` | Fuso orario del teatro, usato per tutte le date |

### Invio delle email

Conferme, annullamenti, promemoria e avvisi vengono salvati nella pagina *Notifiche* e, se la posta è configurata, inviati anche via email: all'indirizzo dell'account o, per chi prenota senza account, a quello indicato prima della conferma. La conferma ha in allegato il QR code di ogni biglietto.

Per attivare l'invio:

1. copiare `.env.example` in `.env` e compilare server, utente e password (con Gmail serve una [password per le app](https://myaccount.google.com/apppasswords));
2. provare la configurazione con `python -m backend.posta indirizzo@esempio.it`;
3. riavviare il server.

Il file `.env` è escluso da git. Con `TG_SMTP_SOLO_A` tutte le email arrivano a una sola casella di prova.
Gli account dimostrativi (`example.com`, `teatrogaribaldi.it`) sono esclusi dall'invio perché le caselle non esistono.
Se il server di posta non risponde, il sito continua a funzionare e l'errore viene scritto nel log.


Attività periodiche (promemoria il giorno prima dell'evento prenotato, chiusura automatica delle repliche
terminate, pulizia di sessioni e gestione tentativi di accesso), da pianificare ad esempio ogni ora con `cron` o con:

```bash
python -m backend.manutenzione
```

Backup del database e ripristino (a server fermo):

```bash
python -m backend.backup crea
```

```bash
python -m backend.backup elenco
```

```bash
python -m backend.backup ripristina data/backup/teatro-AAAAMMGG-HHMMSS.db --conferma
```

Il log di sicurezza (una riga JSON per evento) è in `data/log/sicurezza.log`; la cartella si cambia con `TG_LOG_DIR`, quella dei backup con `TG_BACKUP_DIR`.

Account dimostrativi:

| Ruolo | Email | Password |
|-------------|------------------------------------|------------------|
| Spettatore | anna.rinaldi@example.com | Spettatore2026! |
| Operatore | biglietteria@teatrogaribaldi.it | Operatore2026! |
| Admin | admin@teatrogaribaldi.it | Admin2026! |

Test automatici e controllo dello stile:
```bash
pip install -r requirements-dev.txt
python -m ruff check .
python -m pytest -v
```

## Documentazione delle API

- Le risposte sono in JSON (tranne QR code in SVG e le esportazioni in CSV);
- Gli errori hanno la forma `{"errore": "...", "dettagli": {...}}`;
- Gli importi sono espressi in euro nelle API e memorizzati in centesimi nel database;
- Le chiamate protette richiedono l'header `Authorization: Bearer <token>` ottenuto dalla login.

| Metodo | Percorso | Ruolo minimo | Descrizione |
|---|---|---|---|
| POST | `/api/auth/registrazione` | – | Crea un account e restituisce il token |
| POST | `/api/auth/login` | – | Autentica e restituisce `{token, utente}` |
| POST | `/api/auth/logout` | – | Invalida il token |
| GET | `/api/auth/me` | spettatore | Profilo dell'utente autenticato |
| PATCH | `/api/auth/me` | spettatore | Modifica nome, cognome ed email (per l'email serve `password`) |
| PUT | `/api/auth/me/password` | spettatore | Cambia la password (`password_attuale`, `password_nuova`) e chiude le altre sessioni |
| GET | `/api/auth/me/dati` | spettatore | Esporta tutti i propri dati personali in JSON |
| DELETE | `/api/auth/me` | spettatore | Elimina e anonimizza l'account, con conferma della password |
| GET | `/api/notifiche` | spettatore | Notifiche ricevute |
| GET | `/api/notifiche/non-lette` | spettatore | Numero di notifiche non lette |
| PATCH | `/api/notifiche/{id}` | spettatore | Segna una notifica come letta |
| POST | `/api/notifiche/lette` | spettatore | Segna tutte le notifiche come lette |
| GET | `/api/spettacoli?genere=&q=` | – | Spettacoli con prossima data e voto medio |
| GET | `/api/spettacoli/{id}` | – | Dettaglio con elenco repliche e disponibilità |
| POST | `/api/spettacoli` | operatore | Crea uno spettacolo |
| PUT | `/api/spettacoli/{id}` | operatore | Modifica uno spettacolo |
| DELETE | `/api/spettacoli/{id}` | admin | Elimina dal calendario (eliminazione logica) |
| GET | `/api/repliche?da=&a=` | – | Calendario repliche con occupazione |
| GET | `/api/repliche/{id}/disponibilita` | – | Posti liberi e prezzo per settore |
| POST | `/api/repliche` | operatore | Programma una replica; facoltativo `prezzi: {settore_id: euro}`. Rifiuta sovrapposizioni in sala (durata + 60 min di cambio scena) |
| PATCH | `/api/repliche/{id}` | operatore | Cambia stato: `programmata → annullata` o `programmata → conclusa`|
| POST / DELETE | `/api/repliche/{id}/lista-attesa` | spettatore | Iscrizione/uscita dalla lista d'attesa di una replica esaurita |
| GET | `/api/lista-attesa` | spettatore | Proprie iscrizioni in lista d'attesa |
| GET | `/api/sale` | – | Sale e settori |
| GET | `/api/tariffe` | – | Tariffe (intero e riduzioni) |
| POST | `/api/prenotazioni` | – | Con il token oppure senza account indicando `ospite: {nome, cognome, email, consenso_privacy}`. Prenotazione da 1 a 6 posti con una tariffa (`num_posti`, `tariffa_id`) o più tariffe insieme (`biglietti: [{tariffa_id, num_posti}]`, un codice per tariffa); max 6 posti per utente ed evento (anti-overbooking) |
| GET | `/api/prenotazioni?mie=1&stato=&replica_id=` | spettatore | Proprie prenotazioni (per operatore e admin: tutte) |
| POST | `/api/prenotazioni/ospite` | – | Prenotazione senza account e QR code, dati `codice` ed `email` |
| POST | `/api/prenotazioni/ospite/annulla` | – | Annulla una prenotazione senza account, dati `codice` ed `email` |
| DELETE | `/api/prenotazioni/{id}` | spettatore | Annulla fino a 24h prima e avvisa la lista d'attesa |
| GET | `/api/prenotazioni/{id}/qr` | spettatore | QR code del biglietto (SVG) |
| POST | `/api/prenotazioni/check-in` | operatore | Convalida il codice all'ingresso (da 2h prima a fine spettacolo, una sola volta anche con richieste simultanee) |
| GET | `/api/spettacoli/{id}/feedback` | – | Recensioni di uno spettacolo |
| POST | `/api/feedback` | spettatore | Recensioni (solo per spettacoli visti e una per spettacolo) |
| GET | `/api/dashboard` | operatore | KPI: biglietti, incasso, riempimento delle repliche concluse, voti, tariffe, andamento |
| GET | `/api/dashboard/export?dati=spettacoli\|prenotazioni` | operatore | Esportazione CSV (senza dati personali) |
| GET | `/api/utenti` | admin | Elenco utenti |
| PATCH | `/api/utenti/{id}` | admin | Modifica il ruolo |
| GET | `/api/audit?categoria=&esito=&email=&da=&limite=` | admin | Registro di audit |
| GET | `/api/avvisi?stato=aperti\|tutti` | admin | Avvisi di sicurezza |
| PATCH | `/api/avvisi/{id}` | admin | Segna un avviso come gestito con nota obbligatoria |

Esempio di prenotazione:

```http
POST /api/prenotazioni
Authorization: Bearer 3bS0k...
Content-Type: application/json

{"replica_id": 14, "settore_id": 3, "num_posti": 2, "tariffa_id": 2}
```

```json
201 Created
{"id": 2604, "codice": "TG-48BQ4B", "num_posti": 2, "settore": "Loggione", "tariffa": "Under 26",
 "prezzo_unitario": 10.5, "importo_totale": 21.0, "stato": "confermata", "titolo": "Lo schiaccianoci", ...}
```

Codici di stato usati: 200, 201, 204, 400 (JSON non valido), 401 (non autenticato), 403 (non autorizzato), 404, 409 (conflitto: posti esauriti, limite per utente, duplicati, sala occupata, transizione di stato non consentita, biglietto per un'altra data), 422 (dati non validi), 429 (troppi tentativi di accesso).

## Interfaccia e design system

L'interfaccia è costruita con **Bootstrap Italia 2.18**, il kit di sviluppo di [Designers Italia](https://designers.italia.it/) basato su Bootstrap 5, che applica le linee guida di design per i servizi digitali della PA.

| Elemento | Componente del kit |
|---|---|
| Header | Header *slim* + centrale + navbar con menu laterale su mobile, menu utente a tendina (biglietti, notifiche con *badge* delle non lette, dettagli account) |
| Navigazione | Skiplink, breadcrumb, schede (*nav-tabs*), torna su |
| Home | *Hero* con testo, *carousel* con i prossimi spettacoli |
| Spettacoli | Card con categoria, filtri, campo di ricerca, schede *nav-tabs* Elenco/Calendario |
| Prenotazione | *Stepper* in tre passaggi (data, posti, riepilogo), radio con barre *progress*, *select* del kit, alert di esito |
| Recensioni | Componente *rating* a stelle, *collapse* |
| I miei biglietti | Card dei biglietti con QR code |
| Notifiche | *Accordion* con icona per tipo e *badge* "Nuova" |
| Dettagli account | Form dei dati e della password, *callout* privacy, finestra *modal* per la cancellazione |
| Area gestione | Card KPI, grafici con *progress*, tabelle, form, *notification* di conferma |
| Accesso | Campo password con mostra/nascondi, *checkbox*, *callout* |
| Footer | *Footer* con colonne di link e *small prints* |

Le personalizzazioni (`css/style.css`) usano **le variabili dei Design Tokens Italia 1.3.3** (`frontend/vendor/design-tokens-italia/variables.css`) per colori, tipografia, spaziature, bordi, raggi e dimensioni delle icone. Anche le locandine dei generi usano famiglie di colore dei token.

### Accessibilità

- Contrasti WCAG 2.1 AA: testo ≥ 4,5:1, contorni dei controlli e indicatori grafici ≥ 3:1;
- Verifica con axe DevTools e Wave (WCAG 2.0/2.1 A e AA): nessuna violazione rilevata;
- Nessuno scorrimento orizzontale a 320 pixel di larghezza e prenotazione completabile da tastiera;
- Bozza della **dichiarazione di accessibilità** in `frontend/accessibilita.html`, raggiungibile tramite link nel footer, con le non conformità note (grafico giornaliero senza testo alternativo e scadenza della sessione senza preavviso) e i dati che può fornire solo il Comune.

Il kit (CSS, bundle JS con Popper, sprite delle icone, font) è incluso in `frontend/vendor/` e servito dallo stesso server: non è presente alcuna richiesta a CDN, coerente con la Content Security Policy. Le conferme usano la finestra modale del kit al posto di `confirm()`.

## Sicurezza

- Password con hash (Werkzeug); token di sessione casuali a 256 bit, salvati nel database **solo come hash SHA-256**, con scadenza a 8 ore;
- Dopo 5 accessi falliti in 15 minuti per lo stesso account (o 20 dallo stesso IP) la login risponde `429` con `Retry-After`;
- Cambio password, cambio email ed eliminazione dell'account richiedono la password attuale, con lo stesso limite di tentativi della login;
- Controllo degli accessi per ruolo; validazione del tipo e della lunghezza di ogni campo in ingresso; SQL parametrico;
- Intestazioni `Content-Security-Policy` (niente script inline o esterni, solo risorse dello stesso sito, con la sola eccezione della mappa di Google Maps caricata su richiesta), `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; `Cache-Control: no-store`
 sulle API;
- Operazioni concorrenti sicure: prenotazione in transazione `BEGIN IMMEDIATE`; check-in e annullamenti con aggiornamenti condizionati (`... WHERE stato = 'confermata'`), verificati da test con richieste parallele;
- Debugger disattivato di default.

## Registro di audit, avvisi e backup (NIS2)

A supporto delle misure di gestione del rischio previste dalla direttiva NIS2 (D.Lgs. 138/2024, art. 24) la piattaforma offre:
- **Registro di audit** a sola aggiunta (accessi, ruoli, catalogo, check-in, esportazioni, backup), conservato 365 giorni e consultabile dagli amministratori nella scheda *Sicurezza*;
- **Log di sicurezza** in formato JSON (`data/log/sicurezza.log`);
- **Regole di rilevamento** (forza bruta, password spraying, nuovo amministratore, accessi negati, esportazioni ripetute, check-in sospetti) che generano avvisi e avvisano gli amministratori;
- **Backup verificati** con impronta SHA-256, rotazione e ripristino con copia di sicurezza.

L'analisi di applicabilità della NIS2 al teatro, la corrispondenza con le misure dell'art. 24 e la procedura dall'avviso di notifica degli incidenti sono in [`docs/nis2.md`](docs/nis2.md).

## Protezione dei dati (GDPR)

- Consenso esplicito in registrazione;
- Accesso e portabilità: l'utente scarica in JSON tutti i propri dati dalla pagina *Dettagli account*;
- Rettifica: nome, cognome ed email si modificano dalla stessa pagina;
- Cancellazione: quando l'account viene eliminato, viene anonimizzato in modo irreversibile; le prenotazioni future sono annullate, le sessioni, i messaggi e i commenti sono eliminati; restano, senza dati identificativi, i movimenti utili alla contabilità e i voti per le statistiche;
- Prenotazione senza account: nome, cognome ed email vengono resi anonimi 30 giorni dopo lo spettacolo (`backend.manutenzione`);
- Minimizzazione: le esportazioni CSV per la direzione non contengono dati personali.

## Note sul prototipo
I dati sono simulati: il Teatro Garibaldi è trattato come caso di studio e utenti, spettacoli e date della stagione sono ipotetici.

Senza un server di posta configurato le email non partono: i messaggi rimangono consultabili solo nella pagina *Notifiche*.

La lettura del QR code da fotocamera usa l'API nativa `BarcodeDetector` (per Chrome, Edge, Android); sugli altri browser resta disponibile l'inserimento manuale del codice.
