// ############################# Dettagli account ############################# //

(() => {
  if (!UI.richiediAccesso()) return;
  const $ = (s) => document.getElementById(s);
  let email = "";

  function mostra(utente) {
    email = utente.email;
    for (const campo of ["nome", "cognome", "email"]) $(`d-${campo}`).value = utente[campo];
    $("d-password").value = "";
    $("conferma-email").hidden = true;
  }

  async function carica() {
    try {
      const utente = await API.me();
      mostra(utente);
      $("iscritto").textContent = `Account creato il ${UI.fmtData(utente.data_registrazione, { weekday: undefined })}`;
    } catch (err) { UI.avviso($("messaggi"), err.message, "errore"); }
  }

  // la password serve se viene cambiata l'email
  $("d-email").addEventListener("input", () => {
    $("conferma-email").hidden = $("d-email").value.trim().toLowerCase() === email;
  });

  $("form-dati").addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.avviso($("esito-dati"), "");
    try {
      const utente = await API.modificaProfilo({ nome: $("d-nome").value, cognome: $("d-cognome").value,
        email: $("d-email").value, password: $("d-password").value });
      API.sessione.salva(API.sessione.token(), utente);
      $("nome-utente").textContent = `${utente.nome} ${utente.cognome}`;
      mostra(utente);
      UI.toast("Dati aggiornati");
    } catch (err) { UI.avviso($("esito-dati"), err.message, "errore"); }
  });

  $("form-password").addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.avviso($("esito-password"), "");
    if ($("p-nuova").value !== $("p-ripeti").value) return UI.avviso($("esito-password"), "Le due nuove password non coincidono", "errore");
    try {
      await API.cambiaPassword({ password_attuale: $("p-attuale").value, password_nuova: $("p-nuova").value });
      e.target.reset();
      UI.avviso($("esito-password"), "Password cambiata con successo. Gli accessi su altri dispositivi sono stati chiusi.", "ok");
      UI.aggiornaNonLette();
    } catch (err) { UI.avviso($("esito-password"), err.message, "errore"); }
  });

  $("scarica-dati").addEventListener("click", async () => {
    try { await API.esportaDati(); } catch (err) { UI.avviso($("messaggi"), err.message, "errore"); }
  });

  $("form-elimina").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await API.eliminaAccount($("pw-elimina").value);
      API.sessione.cancella();
      location.href = "index.html";
    } catch (err) { UI.avviso($("esito-elimina"), err.message, "errore"); }
  });

  carica();
})();
