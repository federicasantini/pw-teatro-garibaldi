// ############################# Dettaglio dello spettacolo ############################# //

(() => {
  const parametri = new URLSearchParams(location.search);
  const id = parametri.get("id");
  const $ = (s) => document.getElementById(s);
  const MAX_POSTI = 6;
  const PASSI = ["Data", "Posti", "Riepilogo"];
  const CHIAVE_BOZZA = "tg_bozza_prenotazione";
  let passo = 1, spettacolo = null, replicaScelta = null, settoriCorrenti = [], tariffe = [];

  async function caricaTariffe(gratuito = false) {
    tariffe = await API.tariffe();
    // ingresso gratuito: le riduzioni non servono, resta solo il numero di posti
    if (gratuito) tariffe = tariffe.filter((t) => t.codice === "INTERO").map((t) => ({ ...t, nome: "Posti" }));
    $("tariffe").innerHTML = tariffe.map((t) => `<div class="riga-tariffa">
        <label for="posti-${t.id}"><strong>${UI.esc(t.nome)}</strong> <span data-prezzo="${t.id}"></span>
          ${t.richiede_documento ? '<span class="small text-secondary d-block">Necessario mostrare un documento all\'ingresso</span>' : ""}</label>
        <select class="form-select" id="posti-${t.id}" data-tariffa="${t.id}">
          ${[...Array(MAX_POSTI + 1).keys()].map((n) => `<option value="${n}">${n}</option>`).join("")}</select></div>`).join("");
  }

  async function carica() {
    try {
      const s = spettacolo = await API.spettacolo(id);
      if (!tariffe.length) await caricaTariffe(Boolean(s.gratuito));
      document.title = `${s.titolo} · Teatro Garibaldi`;
      $("briciola").textContent = s.titolo;
      $("genere").textContent = UI.GENERI[s.genere];
      $("genere").className = `badge rounded-pill genere ${s.genere} mb-2`;
      $("gratuito").hidden = !s.gratuito;
      if (s.gratuito) $("nota-pagamento").textContent = "Ingresso gratuito.";
      $("immagine-spettacolo").innerHTML = s.immagine ? UI.immagineSpettacolo(s, "foto-dettaglio", `Locandina di ${s.titolo}`) : "";
      $("immagine-spettacolo").hidden = !s.immagine;
      $("titolo").textContent = s.titolo;
      $("sottotitolo").textContent = [s.autore, s.compagnia].filter(Boolean).join(" · ");
      $("descrizione").textContent = s.descrizione || "";
      $("durata").textContent = s.durata_minuti ? `Durata: ${s.durata_minuti} minuti circa` : "";
      mostraRepliche(s.repliche, s.attivo);
      $("contenuto").hidden = false;
      caricaRecensioni();
      await riprendi();
    } catch (err) {
      UI.avviso($("messaggi"), err.message, "errore");
    }
  }

  function mostraRepliche(repliche, attivo) {
    vaiA(1, false);
    $("header-passi").hidden = $("titolo-date").hidden = true;
    if (!attivo) { $("repliche").innerHTML = '<li class="text-secondary">Spettacolo ritirato, non è più possibile prenotare</li>'; return; }
    const adesso = new Date();
    const future = repliche.filter((r) => new Date(r.data_ora) > adesso && r.stato !== "conclusa");
    if (!future.length) { $("repliche").innerHTML = '<li class="text-secondary">Nessuna replica prenotabile</li>'; return; }
    $("header-passi").hidden = $("titolo-date").hidden = false;
    $("repliche").innerHTML = future.map((r) => {
      const esaurito = r.posti_disponibili === 0 || r.stato === "annullata";
      const nota = r.stato === "annullata" ? '<span class="badge bg-danger">Annullata</span>'
        : esaurito ? '<span class="badge bg-secondary">Esaurito</span>'
          : `${r.posti_disponibili} posti<br>${spettacolo.gratuito ? "ingresso gratuito" : `da ${UI.fmtEuro(r.prezzo_da)}`}`;
      // pochi posti o esaurito >>> lista di attesa
      const attesa = r.stato === "programmata" && r.posti_disponibili < 6 ? `<div class="attesa">
          <label for="attesa-${r.id}">${esaurito ? "Esaurito:" : "Pochi posti:"} avvisami quando si libera un posto</label>
          <select id="attesa-${r.id}" aria-label="Posti desiderati">${[1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join("")}</select>
          <button type="button" class="btn btn-outline-primary btn-xs" data-attesa="${r.id}">Lista d'attesa</button></div>` : "";
      return `<li><button type="button" class="replica" data-id="${r.id}" aria-pressed="false" ${esaurito ? "disabled" : ""}>
          <span><strong>${UI.fmtData(r.data_ora)}</strong><br><span class="text-secondary small">ore ${UI.fmtOra(r.data_ora)} · ${UI.esc(r.sala)}</span></span>
          <span class="text-secondary nota-replica">${nota}</span></button>${attesa}</li>`;
    }).join("");
  }

  // passaggi della prentotazione 
  function vaiA(n, sposta = true) {
    passo = n;
    const icona = UI.icona("check", "icon steppers-success");
    $("passi").innerHTML = PASSI.map((nome, i) => {
      if (i + 1 < n) return `<li class="confirmed">${nome} ${icona}<span class="visually-hidden">Confermato</span></li>`;
      return i + 1 === n ? `<li class="active">${nome} <span class="visually-hidden">Attivo</span></li>` : `<li>${nome}</li>`;
    }).join("");
    $("indice-passi").textContent = `${n}/${PASSI.length}`;
    document.querySelectorAll("[data-passo]").forEach((p) => { p.hidden = Number(p.dataset.passo) !== n; });
    $("nav-passi").hidden = n === 1;
    $("conferma").textContent = n < 3 ? "Avanti" : "Conferma";
    $("dati-ospite").hidden = Boolean(API.sessione.utente());
    if (n === 3) mostraRiepilogo();
    if (sposta) document.querySelector(`[data-passo="${n}"] h3`).focus();
  }
  $("indietro").addEventListener("click", () => { UI.avviso($("esito"), ""); vaiA(passo - 1); });

  $("repliche").addEventListener("click", async (e) => {
    const attesa = e.target.closest("[data-attesa]");
    if (attesa) return entraInAttesa(Number(attesa.dataset.attesa));
    const b = e.target.closest("button[data-id]"); if (!b) return;
    try { await scegliReplica(Number(b.dataset.id)); vaiA(2); } catch (err) { UI.avviso($("esito"), err.message, "errore"); }
  });

  async function scegliReplica(replicaId) {
    const settorePrima = settoreScelto()?.settore_id;
    const disp = await API.disponibilita(replicaId);
    replicaScelta = replicaId;
    settoriCorrenti = disp.settori;
    UI.avviso($("esito"), "");
    $("repliche").querySelectorAll("button[data-id]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.id) === replicaId));
    $("data-scelta").textContent = `${UI.fmtData(disp.data_ora)}, ore ${UI.fmtOra(disp.data_ora)}`;
    const liberi = settoriCorrenti.filter((s) => s.posti_disponibili > 0);
    const scelto = liberi.find((s) => s.settore_id === settorePrima) || liberi[0];
    $("settori").innerHTML = settoriCorrenti.map((s) => {
      const perc = Math.round(100 * s.posti_occupati / s.posti_totali);
      return `<div class="form-check settore">
          <input type="radio" name="settore" id="settore-${s.settore_id}" value="${s.settore_id}" ${s.posti_disponibili ? "" : "disabled"} ${s === scelto ? "checked" : ""}>
          <label for="settore-${s.settore_id}" class="settore-etichetta">
            <span><strong>${UI.esc(s.settore)}</strong> <span class="text-secondary small">· ${s.posti_disponibili} liberi</span>
              <span class="progress d-flex" aria-hidden="true"><span class="progress-bar bg-primary" style="width:${perc}%"></span></span></span>
            <strong>${UI.fmtPrezzo(s.prezzo)}</strong>
          </label></div>`;
    }).join("");
    aggiornaTotale();
  }

  async function entraInAttesa(replicaId) {
    if (!API.sessione.utente()) { location.href = `accedi.html?torna=${encodeURIComponent("spettacolo.html?id=" + id)}`; return; }
    try {
      const r = await API.entraInAttesa(replicaId, Number($(`attesa-${replicaId}`).value));
      UI.avviso($("esito"), `Sei in lista d'attesa (posizione ${r.posizione}). Ti avviseremo se si liberano dei posti.`, "ok");
    } catch (err) { UI.avviso($("esito"), err.message, "errore"); }
  }

  // posti e totale
  // prezzo in centesimi e sconto arrotondato al centesimo
  const prezzoScontatoCent = (prezzo, sconto) => Math.floor((Math.round(prezzo * 100) * (100 - sconto) + 50) / 100);

  const settoreScelto = () => {
    const sel = $("settori").querySelector("input:checked");
    return sel && settoriCorrenti.find((s) => s.settore_id === Number(sel.value));
  };
  const bigliettiScelti = () => tariffe
    .map((t) => ({ tariffa: t, posti: Number($(`posti-${t.id}`).value) }))
    .filter((b) => b.posti > 0);
  const contaPosti = () => bigliettiScelti().reduce((n, b) => n + b.posti, 0);
  const totaleCent = () => bigliettiScelti()
    .reduce((n, b) => n + prezzoScontatoCent(settoreScelto().prezzo, b.tariffa.sconto_pct) * b.posti, 0);

  function aggiornaTotale() {
    const settore = settoreScelto();
    tariffe.forEach((t) => {
      document.querySelector(`[data-prezzo="${t.id}"]`).textContent =
        settore && !spettacolo?.gratuito ? UI.fmtEuro(prezzoScontatoCent(settore.prezzo, t.sconto_pct) / 100) : "";
    });
    $("totale").textContent = spettacolo?.gratuito ? "Gratuito" : UI.fmtEuro(settore ? totaleCent() / 100 : 0);
  }
  for (const campo of ["settori", "tariffe"]) {
    $(campo).addEventListener("change", () => { UI.avviso($("esito"), ""); aggiornaTotale(); });
  }

  function erroreNeiPosti() {
    const settore = settoreScelto();
    const posti = contaPosti();
    if (!settore) return "Seleziona un settore";
    if (!posti) return "Scegli almeno un biglietto";
    if (posti > MAX_POSTI) return `Puoi prenotare al massimo ${MAX_POSTI} posti: ne hai scelti ${posti}`;
    if (posti > settore.posti_disponibili) return `In ${settore.settore} sono rimasti ${settore.posti_disponibili} posti`;
    return "";
  }

  function mostraRiepilogo() {
    const settore = settoreScelto();
    const righe = bigliettiScelti().map((b) => `<li><span>${b.posti} × ${UI.esc(b.tariffa.nome)}</span>
        <span>${UI.fmtPrezzo(prezzoScontatoCent(settore.prezzo, b.tariffa.sconto_pct) * b.posti / 100)}</span></li>`).join("");
    const ridotte = bigliettiScelti().filter((b) => b.tariffa.richiede_documento).map((b) => UI.esc(b.tariffa.nome));
    $("riepilogo").innerHTML = `<p class="mb-1"><strong>${UI.esc(spettacolo.titolo)}</strong></p>
      <p class="mb-3">${UI.esc($("data-scelta").textContent)}<br>${UI.esc(settore.settore)}</p>
      <ul class="righe-riepilogo">${righe}</ul>
      <div class="totale"><span>Totale</span><span>${UI.fmtPrezzo(totaleCent() / 100)}</span></div>
      ${ridotte.length ? `<p class="small mb-0">${UI.icona("info-circle", "icon icon-xs me-1")}All'ingresso è necessario esibire un documento per ${ridotte.join(", ")}</p>` : ""}`;
  }

  // bozza durante l'accesso
  // chi non ha ancora effettuato l'accesso ritrova le proprie scelte al ritorno dalla pagina di login
  function salvaBozza() {
    const posti = Object.fromEntries(bigliettiScelti().map((b) => [b.tariffa.id, b.posti]));
    try { sessionStorage.setItem(CHIAVE_BOZZA, JSON.stringify({ id, replica: replicaScelta, settore: settoreScelto().settore_id, posti })); } catch { }
  }
  function leggiBozza() {
    try {
      const bozza = JSON.parse(sessionStorage.getItem(CHIAVE_BOZZA));
      sessionStorage.removeItem(CHIAVE_BOZZA);
      return bozza?.id === id ? bozza : null;
    } catch { return null; }
  }

  const prenotabile = (replicaId) => $("repliche").querySelector(`button[data-id="${Number(replicaId)}"]:not(:disabled)`);

  // all'apertura riprende la bozza oppure la data indicata nel link
  async function riprendi() {
    const bozza = leggiBozza();
    const replicaId = bozza?.replica ?? parametri.get("replica");
    if (!replicaId || !prenotabile(replicaId)) return;
    await scegliReplica(Number(replicaId));
    if (!bozza) return vaiA(2, false);
    const radio = $(`settore-${bozza.settore}`);
    if (radio && !radio.disabled) radio.checked = true;
    tariffe.forEach((t) => { $(`posti-${t.id}`).value = bozza.posti[t.id] || 0; });
    aggiornaTotale();
    vaiA(erroreNeiPosti() ? 2 : 3);
  }

  // conferma
  const datiOspite = () => ({ nome: $("o-nome").value.trim(), cognome: $("o-cognome").value.trim(),
    email: $("o-email").value.trim(), consenso_privacy: $("o-privacy").checked });

  $("vai-accesso").addEventListener("click", (e) => {
    e.preventDefault();
    salvaBozza();
    location.href = `accedi.html?torna=${encodeURIComponent("spettacolo.html?id=" + id)}`;
  });

  function mostraConferma(r) {
    if (API.sessione.utente()) UI.aggiornaNonLette();
    const uno = r.prenotazioni.length === 1;
    $("form-prenota").hidden = true;
    $("esito").innerHTML = `<div class="alert alert-success mt-4" role="status">
        <h3 class="h5 alert-heading">Prenotazione confermata!</h3>
        <p class="mb-2">${uno ? "Codice d'ingresso:" : "Un codice d'ingresso per ogni tariffa:"}</p>
        <ul class="list-unstyled mb-2">${r.prenotazioni.map((p) => `<li class="mb-1"><strong class="codice-esito">${UI.esc(p.codice)}</strong><br>
          ${p.num_posti} ${p.num_posti > 1 ? "posti" : "posto"} in ${UI.esc(p.settore)} · ${UI.esc(p.tariffa)} · ${UI.fmtPrezzo(p.importo_totale)}</li>`).join("")}</ul>
        ${uno ? "" : `<p class="mb-2">Totale: <strong>${UI.fmtPrezzo(r.importo_totale)}</strong></p>`}
        ${r.inviata_a ? `<p class="mb-2">Biglietti inviati a <strong>${UI.esc(r.inviata_a)}</strong>.</p>` : ""}
        ${API.sessione.utente() ? '<a href="area-personale.html">Vai ai miei biglietti (con QR code)</a>'
          : '<p class="mb-2">Conserva il codice: la tua email ti serve per rivedere la prenotazione o annullare.</p><a href="prenotazione.html">Apri la prenotazione</a>'}</div>`;
  }

  $("form-prenota").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (passo === 1) return;
    UI.avviso($("esito"), "");
    const problema = erroreNeiPosti();
    if (problema) return UI.avviso($("esito"), problema, "errore");
    if (passo === 2) return vaiA(3);
    const ospite = API.sessione.utente() ? undefined : datiOspite();
    if (ospite && !(ospite.nome && ospite.cognome && ospite.email)) return UI.avviso($("esito"), "Inserisci nome, cognome ed email", "errore");
    $("conferma").disabled = true;
    try {
      mostraConferma(await API.prenota({ ospite, replica_id: replicaScelta, settore_id: settoreScelto().settore_id,
        biglietti: bigliettiScelti().map((b) => ({ tariffa_id: b.tariffa.id, num_posti: b.posti })) }));
    } catch (err) {
      if (err.status === 409) {
        // posti cambiati nel frattempo >>>> torna alla scelta con le disponibilità aggiornate
        await scegliReplica(replicaScelta).catch(() => {});
        vaiA(2);
      } else if (err.status === 401) vaiA(3, false); // sessione scaduta >>>> accedere di nuovo o prenotare senza account
      UI.avviso($("esito"), err.message, "errore");
    } finally {
      $("conferma").disabled = false;
    }
  });

  async function caricaRecensioni() {
    const elenco = await API.feedback(id);
    if (elenco.length) {
      const media = elenco.reduce((a, f) => a + f.voto, 0) / elenco.length;
      $("riepilogo-voti").innerHTML = `${UI.stelle(media.toFixed(1))} ${media.toFixed(1).replace(".", ",")} su 5 · ${elenco.length} recensioni`;
    } else $("riepilogo-voti").textContent = "Ancora nessuna recensione.";
    $("recensioni").innerHTML = elenco.map((f) => `<div class="recensione">${UI.stelle(f.voto)}
        <strong class="ms-1">${UI.esc(f.autore)}</strong> <span class="text-secondary small">· ${UI.fmtData(f.data, { weekday: undefined })}</span>
        ${f.commento ? `<p class="mt-1 mb-0">${UI.esc(f.commento)}</p>` : ""}</div>`).join("");
    mostraFormFeedback();
  }

  // valutazione con il componente "rating" del kit
  function mostraFormFeedback() {
    if (!API.sessione.utente()) { $("form-feedback-wrap").innerHTML = ""; return; }
    const stella = (v) => `<input type="radio" id="voto-${v}" name="voto" value="${v}">
        <label class="full rating-star" for="voto-${v}">${UI.icona("star-full", "icon icon-sm")}<span class="visually-hidden">Valuta ${v} stelle su 5</span></label>`;
    $("form-feedback-wrap").innerHTML = `
      <button class="btn btn-outline-primary btn-sm mb-3" type="button" data-bs-toggle="collapse" data-bs-target="#pannello-feedback"
        aria-expanded="false" aria-controls="pannello-feedback">Hai visto lo spettacolo? Lascia una recensione!</button>
      <div class="collapse" id="pannello-feedback">
        <form id="form-feedback" class="card card-body shadow-sm mb-4">
          <p class="small text-secondary mb-1" aria-hidden="true">Voto</p>
          <fieldset class="rating">
            <legend class="visually-hidden">Il tuo voto da 1 a 5 stelle</legend>
            ${[5, 4, 3, 2, 1].map(stella).join("")}
          </fieldset>
          <div class="form-group mt-4 mb-3">
            <label for="commento" class="active">Commento (facoltativo)</label>
            <textarea id="commento" class="form-control" rows="3" maxlength="1000"></textarea>
          </div>
          <div><button type="submit" class="btn btn-primary btn-sm">Pubblica recensione</button></div>
          <div id="esito-feedback"></div>
        </form>
      </div>`;
    $("form-feedback").addEventListener("submit", async (e) => {
      e.preventDefault();
      const voto = e.target.querySelector("input[name=voto]:checked");
      if (!voto) return UI.avviso($("esito-feedback"), "Seleziona un voto da 1 a 5", "errore");
      try {
        await API.lasciaFeedback({ spettacolo_id: Number(id), voto: Number(voto.value), commento: $("commento").value });
        UI.toast("Grazie per il tuo feedback!");
        caricaRecensioni();
      } catch (err) { UI.avviso($("esito-feedback"), err.message, "errore"); }
    });
  }

  carica();
})();
