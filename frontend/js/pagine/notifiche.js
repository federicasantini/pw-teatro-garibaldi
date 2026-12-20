// ############################# Notifiche utente ############################# //

(() => {
  if (!UI.richiediAccesso()) return;
  const $ = (s) => document.getElementById(s);
  const errore = (err) => UI.avviso($("messaggi"), err.message, "errore");

  // oggetto
  const TIPI = [
    ["Prenotazione confermata", "check-circle", "area-personale.html", "Vai al biglietto"],
    ["Prenotazione annullata", "close-circle", "spettacoli.html", "Scopri gli spettacoli"],
    ["Replica annullata", "close-circle", "spettacoli.html#calendario", "Scegli un'altra data"],
    ["Promemoria", "clock", "area-personale.html", "Vai al biglietto"],
    ["Si sono liberati posti", "calendar", "area-personale.html", "Vai alle liste d'attesa"],
    ["Password modificata", "key", "account.html", "Vai ai dettagli account"],
    ["Avviso di sicurezza", "warning-circle", "gestione.html", "Vai all'area gestione"],
  ];

  function voce(n) {
    const [, icona = "mail", href, testo] = TIPI.find(([inizio]) => n.oggetto.startsWith(inizio)) || [];
    return `<div class="accordion-item">
        <h2 class="accordion-header" id="intest-${n.id}">
          <button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#notifica-${n.id}"
            aria-expanded="false" aria-controls="notifica-${n.id}">
            <span class="riga-notifica${n.letta_il ? " letta" : ""}">${UI.icona(icona, "icon icon-sm icon-primary")}
              <span>${UI.esc(n.oggetto)}<span class="d-block small text-secondary fw-normal">${UI.fmtData(n.creata_il, { weekday: undefined })}, ore ${UI.fmtOra(n.creata_il)}</span></span>
              ${n.letta_il ? "" : '<span class="badge bg-primary" data-nuova>Nuova</span>'}</span></button>
        </h2>
        <div id="notifica-${n.id}" data-id="${n.id}" class="accordion-collapse collapse" role="region" aria-labelledby="intest-${n.id}">
          <div class="accordion-body"><p>${UI.esc(n.corpo).replace(/\n/g, "<br>")}</p>
            ${href ? `<a href="${href}">${testo}</a>` : ""}</div>
        </div></div>`;
  }

  async function carica() {
    try {
      const elenco = await API.notifiche();
      $("notifiche").innerHTML = elenco.length ? elenco.map(voce).join("") : '<div class="alert alert-info">Nessuna notifica</div>';
      $("tutte-lette").hidden = !elenco.some((n) => !n.letta_il);
    } catch (err) { errore(err); }
  }

  $("notifiche").addEventListener("show.bs.collapse", async (e) => {
    const riga = e.target.closest(".accordion-item").querySelector(".riga-notifica");
    if (riga.classList.contains("letta")) return;
    try {
      await API.segnaLetta(e.target.dataset.id);
      riga.classList.add("letta");
      riga.querySelector("[data-nuova]")?.remove();
      $("tutte-lette").hidden = !document.querySelector("[data-nuova]");
      UI.aggiornaNonLette();
    } catch (err) { errore(err); }
  });

  $("tutte-lette").addEventListener("click", async () => {
    try { await API.segnaTutteLette(); UI.aggiornaNonLette(); carica(); } catch (err) { errore(err); }
  });

  carica();
})();
