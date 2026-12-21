// ########################## Homepage ########################## //

(() => {
  const $ = (s) => document.getElementById(s);
  const MAX_SPETTACOLI = 5;   // max slide del carosello "Prossimi spettacoli"

  // slide del carosello
  // s=spettacolo, r=prossima replica
  const slide = (s, r) => {
    const liberi = r ? r.posti_totali - r.posti_occupati : null;
    const link = `spettacolo.html?id=${s.id}${r && liberi > 0 ? `&replica=${r.id}` : ""}`;
    const sfondo = s.immagine
      ? `<img src="img/spettacoli/${encodeURIComponent(s.immagine)}" alt="">`
      : `<div class="locandina ${UI.esc(s.genere)}" aria-hidden="true"></div>`;
    return `<li class="splide__slide">
        <div class="it-hero-wrapper it-overlay it-sfumato">
          <div class="img-responsive-wrapper"><div class="img-responsive"><div class="img-wrapper">${sfondo}</div></div></div>
          <div class="container">
            <div class="row"><div class="col-12">
              <div class="it-hero-text-wrapper bg-dark">
                <span class="it-category"><span class="badge rounded-pill genere ${UI.esc(s.genere)} me-2">${UI.GENERI[s.genere] || ""}</span>
                  <time datetime="${s.prossima_replica}">${UI.fmtData(s.prossima_replica, { year: undefined })}, ore ${UI.fmtOra(s.prossima_replica)}</time></span>
                <h3 class="h1">${UI.esc(s.titolo)}</h3>
                <p class="d-none d-lg-block">${UI.esc([s.autore, s.compagnia].filter(Boolean).join(" · "))}${liberi === null ? ""
                  : `<br>${liberi > 0 ? `${liberi} posti disponibili` : "Esaurito"}`}</p>
                <div class="it-btn-container"><a class="btn btn-sm btn-outline-primary" href="${link}">Info
                    e prenotazioni<span class="visually-hidden">: ${UI.esc(s.titolo)}</span></a></div>
              </div>
            </div></div>
          </div>
        </div>
      </li>`;
  };

  function mostraCarosello(elenco) {
    if (!elenco.length) return;
    $("slide-spettacoli").innerHTML = elenco.map(({ s, r }) => slide(s, r)).join("");
    $("prossimi").hidden = false;
    window.bootstrap.Carousel.getOrCreateInstance($("carosello-spettacoli"));
  }

  async function carica() {
    try {
      const [spettacoli, repliche] = await Promise.all([API.spettacoli(), API.repliche()]);
      const inProgramma = spettacoli.filter((s) => s.prossima_replica); // in ordine di data
      const primaData = (s) => repliche.find((r) => r.spettacolo_id === s.id && r.data_ora === s.prossima_replica);
      mostraCarosello(inProgramma.slice(0, MAX_SPETTACOLI).map((s) => ({ s, r: primaData(s) })));

      if (!inProgramma.length) UI.avviso($("messaggi"), "Non ci sono spettacoli in programma.");
    } catch (err) { UI.avviso($("messaggi"), err.message, "errore"); }
  }
  carica();
})();
