// ############################# Pagina Spettacoli ############################# //

(() => {
  const $ = (s) => document.getElementById(s);
  const stato = { genere: "", q: "" };
  const calendario = Calendario($("calendario"));
  let repliche = null;

  const disegnaFiltri = () => {
    $("generi").innerHTML = [["", "Tutti"], ...Object.entries(UI.GENERI)].map(([v, t]) =>
      `<button type="button" class="btn btn-sm ${v === stato.genere ? "btn-primary" : "btn-outline-primary"}"
        data-genere="${v}" aria-pressed="${v === stato.genere}">${t}</button>`).join("");
  };
  $("generi").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    stato.genere = b.dataset.genere;
    disegnaFiltri();
    $("generi").querySelector(`[data-genere="${stato.genere}"]`).focus();
    carica();
  });

  let timer;
  $("ricerca").addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { stato.q = e.target.value.trim(); carica(); }, 250);
  });
  $("filtri").addEventListener("submit", (e) => e.preventDefault());

  function mostra(contenitore, elenco, passato, testoVuoto) {
    contenitore.innerHTML = elenco.length ? elenco.map((s) => UI.schedaSpettacolo(s, passato)).join("")
      : `<div class="col-12"><div class="alert alert-info">${testoVuoto}</div></div>`;
  }

  let ultimaRichiesta = 0;
  async function carica() {
    const richiesta = ++ultimaRichiesta;
    try {
      // 1 include gli spettacoli annullati che restano visibili tra i passati
      const [elenco, tutte] = await Promise.all([API.spettacoli({ tutti: 1, genere: stato.genere, q: stato.q }), repliche ?? API.repliche()]);
      repliche = tutte;
      if (richiesta !== ultimaRichiesta) return; // se nel frattempo i filtri sono cambiati
      UI.avviso($("messaggi"), "");
      // in programma: con date future o inseriti senza date
      const inProgramma = (s) => s.attivo && (s.prossima_replica || !s.ultima_replica);
      const passati = elenco.filter((s) => !inProgramma(s) && s.ultima_replica)
        .sort((a, b) => b.ultima_replica.localeCompare(a.ultima_replica));
      const filtrato = stato.genere || stato.q;
      mostra($("elenco-programma"), elenco.filter(inProgramma), false,
        filtrato ? "Nessuno spettacolo in programma corrisponde alla ricerca." : "Nessuno spettacolo in programma.");
      mostra($("elenco-passati"), passati, true,
        filtrato ? "Nessuno spettacolo passato corrisponde alla ricerca." : "Nessuno spettacolo passato.");

      // nel calendario gli spettacoli annullati restano solo per le date passate
      const perId = new Map(elenco.map((s) => [s.id, s]));
      calendario.mostra(repliche, repliche.filter((r) => perId.has(r.spettacolo_id)
        && (perId.get(r.spettacolo_id).attivo || new Date(r.data_ora) <= new Date())));
    } catch (err) { UI.avviso($("messaggi"), err.message, "errore"); }
  }

  // la scheda aperta resta nell'indirizzo così si può condividere il link col calendario
  $("tab-calendario").addEventListener("shown.bs.tab", () => history.replaceState(null, "", "#calendario"));
  $("tab-elenco").addEventListener("shown.bs.tab", () => history.replaceState(null, "", location.pathname));
  if (location.hash === "#calendario") window.bootstrap.Tab.getOrCreateInstance($("tab-calendario")).show();

  disegnaFiltri();
  carica();
})();
