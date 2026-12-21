// #####################################################################
// #  Componenti di interfaccia costruiti con il kit Bootstrap Italia  #                                   
// #####################################################################

const UI = (() => {
  const GENERI = { prosa: "Prosa", lirica: "Lirica", danza: "Danza", musica: "Musica", ragazzi: "Ragazzi", incontri: "Incontri" };
  const SPRITE = "vendor/bootstrap-italia/svg/sprites.svg";

  //Icona del kit
  const icona = (nome, classi = "icon icon-sm") =>
    `<svg class="${classi}" aria-hidden="true" focusable="false"><use href="${SPRITE}#it-${nome}"></use></svg>`;

  // Escape dell'HTML >>>> impedisce l'iniezione di codice (XSS) nei dati mostrati
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const fmtData = (iso, opzioni = {}) => new Date(iso).toLocaleDateString("it-IT", {
    weekday: "short", day: "numeric", month: "long", year: "numeric", ...opzioni });
  const fmtOra = (iso) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  // in italiano il separatore delle migliaia per default compare solo da 10.000: "always" lo mette anche a 1.000
  const fmtEuro = (n) => Number(n || 0).toLocaleString("it-IT", { style: "currency", currency: "EUR", useGrouping: "always" });
  // prezzo da mostrare: per gli eventi a ingresso gratuito "Gratuito" invece di 0,00 €
  const fmtPrezzo = (n) => (Number(n || 0) === 0 ? "Gratuito" : fmtEuro(n));
  const fmtNum = (n) => Number(n || 0).toLocaleString("it-IT", { useGrouping: "always" });
  const stelle = (voto) => {
    if (voto == null) return "";
    const pieno = Math.round(voto);
    const s = [1, 2, 3, 4, 5].map((i) => icona(i <= pieno ? "star-full" : "star-outline", "icon icon-xs icon-primary")).join("");
    return `<span class="stelle" role="img" aria-label="Voto ${esc(voto)} su 5">${s}</span>`;
  };

  // pittogramma del teatro
  const LOGO = `<img class="icon logo-teatro" src="img/teatro-garibaldi-negativo.svg" alt="" width="48" height="48">`;

  // HEADER
  function testata() {
    const utente = API.sessione.utente();
    const qui = location.pathname.split("/").pop() || "index.html";
    const voce = (href, testo, nomeIcona) => `<li class="nav-item">
        <a class="nav-link${qui === href ? " active" : ""}" href="${href}"${qui === href ? ' aria-current="page"' : ""}>
          ${icona(nomeIcona, "icon icon-sm me-1 d-lg-none")}<span>${testo}</span></a></li>`;
    let menu = voce("index.html", "Home", "pa");
    menu += voce("il-teatro.html", "Il Teatro", "info-circle");
    menu += voce("spettacoli.html", "Spettacoli", "calendar");
    menu += voce("biglietteria.html", "Biglietteria", "clock");
    if (utente) {
      menu += voce("area-personale.html", "I miei biglietti", "card");
      if (utente.ruolo !== "spettatore") menu += voce("gestione.html", "Gestione", "settings");
    }

    const zonaUtente = utente
      ? `<div class="nav-item dropdown" id="zona-utente">
          <button class="btn btn-primary btn-icon btn-full dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false" id="menu-utente">
            <span class="icona-utente"><i class="fa-solid fa-circle-user" aria-hidden="true"></i><span class="badge bg-danger contatore" data-non-lette hidden></span></span>
            <span class="visually-hidden">Menu utente</span>
            <span class="d-none d-lg-block" id="nome-utente">${esc(utente.nome)} ${esc(utente.cognome || "")}</span>
            ${icona("expand", "icon icon-white d-none d-lg-block")}
          </button>
          <div class="dropdown-menu dropdown-menu-end" aria-labelledby="menu-utente">
            <div class="link-list-wrapper"><ul class="link-list">
              <li><a class="dropdown-item list-item" href="area-personale.html">${icona("card", "icon icon-sm icon-primary me-1")}<span>I miei biglietti</span></a></li>
              <li><a class="dropdown-item list-item" href="notifiche.html">${icona("mail", "icon icon-sm icon-primary me-1")}<span>Notifiche</span> <span class="badge bg-danger mx-1" data-non-lette hidden></span></a></li>
              <li><a class="dropdown-item list-item" href="account.html">${icona("user", "icon icon-sm icon-primary me-1")}<span>Dettagli account</span></a></li>
              ${utente.ruolo !== "spettatore" ? `<li><a class="dropdown-item list-item" href="gestione.html">${icona("settings", "icon icon-sm icon-primary me-1")}<span>Area gestione</span></a></li>` : ""}
              <li><span class="divider"></span></li>
              <li><button type="button" class="dropdown-item list-item btn-link" id="esci">${icona("logout", "icon icon-sm icon-primary me-1")}<span>Esci</span></button></li>
            </ul></div>
          </div>
        </div>`
      : `<a class="btn btn-primary btn-icon btn-full" href="accedi.html">
          <i class="fa-solid fa-circle-user" aria-hidden="true"></i>
          <span class="d-none d-lg-block" style="font-size: 0.825rem; padding-left: 5px;">Area personale</span>
          <span class="visually-hidden d-lg-none">Area personale</span></a>`;

    const el = document.createElement("div");
    el.innerHTML = `
      <div class="skiplinks">
        <a class="visually-hidden-focusable" href="#principale">Vai al contenuto principale</a>
        <a class="visually-hidden-focusable" href="#pie-di-pagina">Vai al piè di pagina</a>
      </div>
      <header class="it-header-wrapper">
        <div class="it-header-slim-wrapper">
          <div class="container"><div class="row"><div class="col-12">
            <div class="it-header-slim-wrapper-content">
              <a class="d-lg-block navbar-brand" href="https://www.comune.mazaradelvallo.tp.it/it">
                <img src="img/logo-Comune-Mazara.jpg" alt="Stemma Comune Mazara" height="30px" style="padding-right: 5px;" />Comune di Mazara del Vallo</a>
              <div class="it-header-slim-right-zone">${zonaUtente}</div>
            </div>
          </div></div></div>
        </div>
        <div class="it-nav-wrapper">
          <div class="it-header-center-wrapper">
            <div class="container">
              <div class="row">
                <div class="col-12">
                  <div class="it-header-center-content-wrapper">
                    <div class="it-brand-wrapper">
                      <a href="index.html">${LOGO}
                        <div class="it-brand-text">
                          <div class="it-brand-title py-2">Teatro Garibaldi</div>
                          <div class="it-brand-tagline">Mazara del Vallo</div>
                        </div>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="it-header-navbar-wrapper">
            <div class="container">
              <div class="row">
                <div class="col-12">
                  <nav class="navbar navbar-expand-lg has-megamenu" aria-label="Menu di navigazione principale">
                    <button class="custom-navbar-toggler" type="button" aria-controls="menu-principale" aria-expanded="false"
                      aria-label="Mostra/nascondi menu" data-bs-toggle="navbarcollapsible" data-bs-target="#menu-principale">
                      ${icona("burger", "icon")}
                    </button>
                    <div class="navbar-collapsable" id="menu-principale" style="display: none;">
                      <div class="overlay" style="display: none;"></div>
                      <div class="close-div">
                        <button class="btn close-menu" type="button"><span class="visually-hidden">Nascondi la navigazione</span>${icona("close-big", "icon")}</button>
                      </div>
                      <div class="menu-wrapper"><ul class="navbar-nav">${menu}</ul></div>
                    </div>
                  </nav>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>`;
    document.body.prepend(...el.children);
    document.getElementById("esci")?.addEventListener("click", async () => {
      try { await API.logout(); } catch {}
      API.sessione.cancella();
      location.href = "index.html";
    });
    if (utente) { apriAlPassaggio(); aggiornaNonLette(); }
  }

  // con il mouse il menu utente si apre al passaggio del cursore, tastiera e touch usano il click
  function apriAlPassaggio() {
    const zona = document.getElementById("zona-utente");
    const bottone = document.getElementById("menu-utente");
    const tendina = () => window.bootstrap.Dropdown.getOrCreateInstance(bottone);
    let sopra = false, chiusura;
    zona.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(chiusura);
      sopra = true;
      tendina().show();
    });
    zona.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "mouse") return;
      sopra = false;
      chiusura = setTimeout(() => tendina().hide(), 250);
    });
    // il click sul pulsante non chiude il menu appena aperto, esc invece lo chiude sempre
    bottone.addEventListener("hide.bs.dropdown", (e) => { if (sopra) e.preventDefault(); });
    window.addEventListener("keydown", () => { sopra = false; }, true);
  }

  async function aggiornaNonLette() {
    let n = 0;
    try { n = (await API.nonLette()).non_lette; } catch { }
    document.querySelectorAll("[data-non-lette]").forEach((el) => {
      el.hidden = !n;
      el.innerHTML = `${n > 9 ? "9+" : n}<span class="visually-hidden"> notifiche non lette</span>`;
    });
  }

  // FOOTER
  function piede() {
    const el = document.createElement("div");
    el.innerHTML = `
      <footer class="it-footer" id="pie-di-pagina">
        <div class="it-footer-main">
          <div class="container">
            <section>
              <div class="row clearfix"><div class="col-sm-12">
                <div class="it-brand-wrapper">
                  <a href="index.html">${LOGO}
                    <div class="it-brand-text">
                      <h2 class="no_toc pt-2">Teatro Garibaldi</h2>
                      <p class="it-brand-tagline mb-0">Mazara del Vallo</p>
                    </div>
                  </a>
                </div>
              </div></div>
            </section>
            <section class="py-4 border-white border-top">
              <div class="row">
                <div class="col-lg-4 col-md-4 pb-2">
                  <div class="d-flex align-items-center mb-3">
                    <a class="d-lg-block fw-bold" href="https://www.comune.mazaradelvallo.tp.it/it">
                    <img src="img/logo-Comune-Mazara.jpg" alt="Stemma Comune Mazara" height="28px" style="padding-right: 5px;" /></a>
                    <span class="fw-bold">Comune di Mazara del Vallo</span>
                  </div>
                  <p>Via Carmine, 15 <br/>
                    91026 Mazara del Vallo (TP) <br/>
                    Telefono: <a href="tel:+390923998033">0923 998033</a> <br/>
                    Email: <a href="mailto:info@teatrogaribaldi.mazara.it">info@teatrogaribaldi.mazara.it</a>
                  </p>
                </div>
                <div class="col-lg-4 col-md-4 pb-2">
                  <h4><span class="text-white">Servizi online</span></h4>
                  <div class="link-list-wrapper"><ul class="footer-list link-list clearfix">
                    <li><a class="list-item" href="spettacoli.html">Spettacoli e prenotazioni</a></li>
                    <li><a class="list-item" href="area-personale.html">I miei biglietti</a></li>                    
                    <li><a class="list-item" href="accedi.html">Accedi o registrati</a></li>
                  </ul></div>
                </div>
                <div class="col-lg-4 col-md-4 pb-2">
                  <h4><span class="text-white">Informazioni</span></h4>
                  <div class="link-list-wrapper"><ul class="footer-list link-list clearfix">
                    <li><a class="list-item" href="il-teatro.html">Il Teatro</a></li>
                    <li><a class="list-item" href="biglietteria.html">Biglietteria</a></li>
                    <li><a class="list-item" href="https://mazaradelvallo.trasparenza-valutazione-merito.it/web/trasparenza/trasparenza">Amministrazione trasparente</a></li>
                  </ul></div>
                </div>
              </div>
            </section>
          </div>
        </div>
        <div class="it-footer-small-prints clearfix">
          <div class="container d-flex align-items-center justify-content-between">
            <h3 class="visually-hidden" style="color: #fff;">Collegamenti utili</h3>
            <ul class="it-footer-small-prints-list list-inline mb-0 d-flex flex-column flex-md-row">
              <li class="list-inline-item"><a href="privacy.html">Privacy policy</a></li>
              <li class="list-inline-item"><a href="accessibilita.html">Dichiarazione di accessibilità</a></li>
              <li class="list-inline-item"></li>
            </ul>          
          <span class="text-white fst-italic" style="font-family: 'Lora';font-size: x-small;">Prototipo didattico: tutti i dati presenti sono simulati</span>
        </div>
        </div>
      </footer>
      <a href="#" aria-hidden="true" tabindex="-1" data-bs-toggle="backtotop" class="back-to-top shadow">
        ${icona("arrow-up", "icon icon-light")}<span class="visually-hidden">Torna su</span></a>`;
    document.body.append(...el.children);
  }

  // ALERT
  const TIPO_ALERT = { ok: "success", errore: "danger", info: "info", attenzione: "warning" };
  // se testo vuoto rimuove l'avviso
  function avviso(contenitore, testo, tipo = "info") {
    contenitore.innerHTML = testo
      ? `<div class="alert alert-${TIPO_ALERT[tipo] || tipo} mt-3" role="${tipo === "errore" ? "alert" : "status"}">${esc(testo)}</div>`
      : "";
  }

  // toast
  function toast(testo, tipo = "success") {
    let el = document.getElementById("notifica");
    if (!el) {
      el = document.createElement("div");
      el.id = "notifica";
      el.setAttribute("role", "status");
      el.setAttribute("aria-labelledby", "notifica-titolo");
      document.body.append(el);
    }
    const nomeIcona = tipo === "error" ? "close-circle" : "check-circle";
    el.className = `notification with-icon bottom-fix ${tipo}`;
    el.innerHTML = `<h2 class="h5" id="notifica-titolo">${icona(nomeIcona, "icon")}${esc(testo)}</h2>`;
    window.bootstrap.Notification.getOrCreateInstance(el).show(3500);
  }

  // immagine dello spettacolo
  function immagineSpettacolo(s, classe = "", alt = "") {
    if (s.immagine) {
      // l'immagine si vede intera (anche una locandina verticale o quadrata) su uno sfondo del colore del genere
      return `<div class="cornice-foto ${esc(s.genere)} ${classe}">
          <img src="img/spettacoli/${encodeURIComponent(s.immagine)}" alt="${esc(alt)}" loading="lazy"></div>`;
    }
    return `<div class="locandina ${esc(s.genere)} ${classe}" aria-hidden="true">${GENERI[s.genere] || ""}</div>`;
  }

  // card dello spettacolo
  function schedaSpettacolo(s, passato = false) {
    const prenotabile = !passato && s.prossima_replica;
    let quando = "Nessuna replica in programma";
    if (passato) { // passato=true mostra l'ultima data andata in scena
      quando = `${icona("calendar", "icon icon-xs me-1")}Ultima replica: ${fmtData(s.ultima_replica, { weekday: undefined })}`;
    } else if (s.prossima_replica) {
      quando = `${icona("calendar", "icon icon-xs me-1")}${fmtData(s.prossima_replica, { year: undefined })} · ore ${fmtOra(s.prossima_replica)}`;
    }
    const voto = s.voto_medio
      ? `${stelle(s.voto_medio)} <span class="small text-secondary">${String(s.voto_medio).replace(".", ",")} (${s.num_recensioni})</span>`
      : '<span class="small text-secondary">Nessuna recensione</span>';
    return `<div class="col-12 col-md-6 col-lg-4">
        <div class="card-wrapper card-space">
          <article class="card card-bg shadow-sm rounded scheda-spettacolo">
            ${immagineSpettacolo(s, "foto-spettacolo")}
            <div class="card-body">
              <div class="category-top">
                <span class="badge rounded-pill genere ${esc(s.genere)}">${GENERI[s.genere] || ""}</span>
                <span class="data">${s.durata_minuti ? `${s.durata_minuti} min` : ""}</span>
              </div>
              <h3 class="card-title h5">${esc(s.titolo)}</h3>
              <p class="card-text font-sans-serif">${esc(s.autore || "")}${s.compagnia ? " · " + esc(s.compagnia) : ""}</p>
              <p class="card-text font-sans-serif small mb-2">${quando}</p>
              ${s.gratuito ? `<p class="card-text font-sans-serif small fw-semibold mb-2">${icona("check-circle", "icon icon-xs icon-success me-1")}Ingresso gratuito su prenotazione</p>` : ""}
              <div class="mb-4">${voto}</div>
              <a class="read-more" href="spettacolo.html?id=${s.id}">
                <span class="text">${prenotabile ? "Prenota" : "Dettagli"}</span>
                <span class="visually-hidden">${esc(s.titolo)}</span>
                ${icona("arrow-right", "icon")}
              </a>
            </div>
          </article>
        </div>
      </div>`;
  }

  //Finestra modale di conferma del kit
  function conferma(testo, { titolo = "Conferma", ok = "Conferma", pericolo = false } = {}) {
    let el = document.getElementById("modale-conferma");
    if (!el) {
      el = document.createElement("div");
      el.className = "modal fade";
      el.id = "modale-conferma";
      el.tabIndex = -1;
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-labelledby", "modale-conferma-titolo");
      el.innerHTML = `<div class="modal-dialog modal-dialog-centered" role="document"><div class="modal-content">
          <div class="modal-header"><h2 class="modal-title h5" id="modale-conferma-titolo"></h2></div>
          <div class="modal-body"><p></p></div>
          <div class="modal-footer">
            <button class="btn btn-outline-primary btn-sm" type="button" data-bs-dismiss="modal">Annulla</button>
            <button class="btn btn-primary btn-sm" type="button" data-conferma>Conferma</button>
          </div></div></div>`;
      document.body.append(el);
    }
    el.querySelector(".modal-title").textContent = titolo;
    el.querySelector(".modal-body p").textContent = testo;
    const bottone = el.querySelector("[data-conferma]");
    bottone.textContent = ok;
    bottone.className = `btn btn-${pericolo ? "danger" : "primary"} btn-sm`;
    const modale = window.bootstrap.Modal.getOrCreateInstance(el);
    return new Promise((risolvi) => {
      let esito = false;
      bottone.onclick = () => { esito = true; modale.hide(); };
      el.addEventListener("hidden.bs.modal", () => risolvi(esito), { once: true });
      modale.show();
    });
  }

  //Reindirizzamento alla login
  function richiediAccesso(ruoli) {
    const utente = API.sessione.utente();
    if (!utente) { location.href = `accedi.html?torna=${encodeURIComponent(location.pathname.split("/").pop() + location.search)}`; return null; }
    if (ruoli && !ruoli.includes(utente.ruolo)) { location.href = "index.html"; return null; }
    return utente;
  }

  testata();
  piede();

  return { GENERI, icona, esc, fmtData, fmtOra, fmtEuro, fmtPrezzo, fmtNum, stelle, immagineSpettacolo, schedaSpettacolo, avviso, toast, conferma, richiediAccesso, aggiornaNonLette };
})();
