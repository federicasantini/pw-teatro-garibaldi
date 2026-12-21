// ############################# Prenotazione ############################# //

(() => {
  const $ = (s) => document.getElementById(s);
  const COLORE_STATO = { confermata: "success", annullata: "danger", utilizzata: "secondary" };
  const errore = (err) => UI.avviso($("messaggi"), err.message, "errore");
  let cercata = null;

  function mostra(p) {
    const attiva = p.stato === "confermata" && new Date(p.data_ora) > new Date();
    $("biglietto").innerHTML = `<article class="card card-bg no-after shadow-sm rounded biglietto ${p.stato}">
      <div class="card-body d-sm-flex justify-content-between gap-4">
        <div>
          <span class="badge bg-${COLORE_STATO[p.stato]}">${p.stato}</span>
          <h2 class="card-title h5 mt-2 mb-1">${UI.esc(p.titolo)}</h2>
          <p class="mb-1">${UI.icona("calendar", "icon icon-xs me-1")}${UI.fmtData(p.data_ora)} · ore ${UI.fmtOra(p.data_ora)}</p>
          <p class="text-secondary mb-1">${p.num_posti} ${p.num_posti > 1 ? "posti" : "posto"} in ${UI.esc(p.settore)} · ${UI.esc(p.tariffa)} · ${UI.fmtPrezzo(p.importo_totale)}</p>
        </div>
        <div class="azioni mt-3 mt-sm-0">
          ${attiva ? `<img class="qr" src="${UI.esc(p.qr)}" alt="QR code del biglietto ${UI.esc(p.codice)}" width="132" height="132">` : ""}
          <span class="codice">${UI.esc(p.codice)}</span>
          ${attiva ? '<button type="button" class="btn btn-outline-danger btn-xs" id="annulla">Annulla prenotazione</button>' : ""}
        </div>
      </div></article>`;
  }

  async function cerca() {
    UI.avviso($("messaggi"), "");
    $("biglietto").innerHTML = "";
    try { mostra(await API.prenotazioneOspite(cercata)); } catch (err) { errore(err); }
  }

  $("form-cerca").addEventListener("submit", (e) => {
    e.preventDefault();
    cercata = { codice: $("c-codice").value.trim(), email: $("c-email").value.trim() };
    cerca();
  });

  $("biglietto").addEventListener("click", async (e) => {
    if (!e.target.closest("#annulla")) return;
    const ok = await UI.conferma("La prenotazione verrà annullata e i posti torneranno disponibili.",
      { titolo: "Annullare la prenotazione?", ok: "Annulla prenotazione", pericolo: true });
    if (!ok) return;
    try { await API.annullaOspite(cercata); UI.toast("Prenotazione annullata"); cerca(); } catch (err) { errore(err); }
  });
})();
