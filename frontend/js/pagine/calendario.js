// ############################# Calendario spettacoli e repliche ############################# //

const Calendario = (contenitore) => {
  const GIORNI = [["Lun", "Lunedì"], ["Mar", "Martedì"], ["Mer", "Mercoledì"], ["Gio", "Giovedì"], ["Ven", "Venerdì"], ["Sab", "Sabato"], ["Dom", "Domenica"]];
  const due = (n) => String(n).padStart(2, "0");
  const chiaveMese = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}`;
  const sposta = (mese, n) => { const [a, m] = mese.split("-").map(Number); return chiaveMese(new Date(a, m - 1 + n, 1)); };
  const nomeMese = (mese) => new Date(`${mese}-01T00:00`).toLocaleDateString("it-IT", { month: "long", year: "numeric" });

  let mese = null, primo = null, ultimo = null, eventi = [];

  function evento(r) {
    const ora = `<time datetime="${r.data_ora}">${UI.fmtOra(r.data_ora)}</time>`;
    if (r.stato === "annullata") return `<span class="evento annullato">${ora} <s>${UI.esc(r.titolo)}</s> · annullato</span>`;
    const passato = new Date(r.data_ora) <= new Date();
    const esaurito = !passato && r.posti_occupati >= r.posti_totali;
    const link = `spettacolo.html?id=${r.spettacolo_id}${passato || esaurito ? "" : `&replica=${r.id}`}`;
    return `<a class="evento ${passato ? "passato" : UI.esc(r.genere)}" href="${link}">${ora} ${UI.esc(r.titolo)}${esaurito ? " · esaurito" : ""}</a>`;
  }

  function cella(giorno) {
    if (!giorno) return '<td class="vuoto"></td>';
    const data = `${mese}-${due(giorno)}`;
    const delGiorno = eventi.filter((r) => r.data_ora.startsWith(data));
    const oggi = data === `${chiaveMese(new Date())}-${due(new Date().getDate())}`;
    return `<td class="${delGiorno.length ? "" : "vuoto"}${oggi ? " oggi" : ""}"${oggi ? ' aria-current="date"' : ""}>
        <span class="numero">${giorno}</span><span class="giorno-esteso">${UI.fmtData(`${data}T00:00`, { weekday: "long", year: undefined })}</span>
        ${delGiorno.map(evento).join("")}</td>`;
  }

  function disegna() {
    const [a, m] = mese.split("-").map(Number);
    const vuotiPrima = (new Date(a, m - 1, 1).getDay() + 6) % 7; // la settimana inizia di lunedì
    const giorni = [...Array(vuotiPrima).fill(null), ...Array.from({ length: new Date(a, m, 0).getDate() }, (_, i) => i + 1)];
    while (giorni.length % 7) giorni.push(null);
    const righe = [];
    for (let i = 0; i < giorni.length; i += 7) righe.push(`<tr>${giorni.slice(i, i + 7).map(cella).join("")}</tr>`);
    const vuoto = !eventi.some((r) => r.data_ora.startsWith(mese));

    contenitore.querySelector("[data-titolo]").textContent = nomeMese(mese);
    contenitore.querySelector("[data-mese='-1']").disabled = mese <= primo;
    contenitore.querySelector("[data-mese='1']").disabled = mese >= ultimo;
    contenitore.querySelector("[data-vuoto]").hidden = !vuoto;
    contenitore.querySelector("table").innerHTML = `<caption class="visually-hidden">Spettacoli di ${nomeMese(mese)}</caption>
      <thead><tr>${GIORNI.map(([breve, esteso]) => `<th scope="col"><abbr title="${esteso}">${breve}</abbr></th>`).join("")}</tr></thead>
      <tbody>${righe.join("")}</tbody>`;
  }

  contenitore.innerHTML = `<div class="calendario-header">
      <button type="button" class="btn btn-outline-primary btn-sm" data-mese="-1">${UI.icona("chevron-left", "icon icon-sm icon-primary")}<span class="visually-hidden">Mese precedente</span></button>
      <h2 class="h4 mb-0" data-titolo aria-live="polite"></h2>
      <button type="button" class="btn btn-outline-primary btn-sm" data-mese="1">${UI.icona("chevron-right", "icon icon-sm icon-primary")}<span class="visually-hidden">Mese successivo</span></button>
    </div>
    <div class="alert alert-info" data-vuoto hidden>Nessuno spettacolo in questo mese.</div>
    <table class="calendario"></table>
    <ul class="legenda-generi" aria-label="Colori dei generi">${Object.entries(UI.GENERI).map(([v, t]) =>
      `<li><span class="campione ${v}" aria-hidden="true"></span>${t}</li>`).join("")}</ul>`;
  contenitore.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mese]"); if (!b) return;
    mese = sposta(mese, Number(b.dataset.mese));
    disegna();
  });

  return {
    // tutte le repliche della stagione + visibili (quelle che rispettano i filtri)
    mostra(tutte, visibili) {
      const mesi = tutte.map((r) => r.data_ora.slice(0, 7));
      const corrente = chiaveMese(new Date());
      primo = mesi.reduce((a, b) => (b < a ? b : a), corrente);
      ultimo = mesi.reduce((a, b) => (b > a ? b : a), corrente);
      eventi = visibili;
      // si apre sul mese della replica successiva
      mese ??= tutte.find((r) => r.stato === "programmata" && new Date(r.data_ora) > new Date())?.data_ora.slice(0, 7) ?? corrente;
      disegna();
    },
  };
};
