// ############################# Pagina "Il Teatro" ############################# //

(() => {
  const pulsante = document.getElementById("mostra-mappa");
  if (!pulsante) return;

  pulsante.addEventListener("click", () => {
    const mappa = document.createElement("iframe");
    mappa.src = "https://maps.google.com/maps?q=Teatro%20Garibaldi%2C%20Mazara%20del%20Vallo&z=17&output=embed";
    mappa.title = "Mappa: posizione del Teatro Garibaldi";
    mappa.className = "w-100 border-0 mt-3";
    mappa.height = 400;
    mappa.loading = "lazy";
    mappa.referrerPolicy = "no-referrer";

    pulsante.replaceWith(mappa);
    mappa.focus();
  });
})();

(() => {
  const modale = document.getElementById("modale-foto");
  if (!modale) return;
  const grande = document.getElementById("foto-grande");
  const titolo = document.getElementById("titolo-foto");
  const contatore = document.getElementById("contatore-foto");
  const finestra = window.bootstrap.Modal.getOrCreateInstance(modale);
  const miniature = [...document.querySelectorAll(".galleria-teatro .thumb-nav a")];
  let corrente = 0;

  function mostra(indice) {
    corrente = (indice + miniature.length) % miniature.length;
    const link = miniature[corrente];
    const { larghezza, altezza, alt, didascalia, fonte, autore } = link.dataset;
    grande.src = link.href;
    grande.width = larghezza;
    grande.height = altezza;
    grande.alt = alt;

    contatore.textContent = `${corrente + 1} di ${miniature.length}`;
    titolo.textContent = didascalia;
    if (fonte) {
      const credito = document.createElement("a");
      credito.href = fonte;
      credito.target = "_blank";
      credito.rel = "noopener";
      credito.textContent = autore;
      const nota = document.createElement("span");
      nota.className = "visually-hidden";
      nota.textContent = " (si apre in una nuova scheda)";
      credito.append(nota);
      titolo.append(" - Foto ", credito);
    }
  }

  miniature.forEach((link, indice) => {
    link.addEventListener("click", (evento) => {
      evento.preventDefault();
      mostra(indice);
      finestra.show(link);
    });
  });

  modale.querySelector(".precedente").addEventListener("click", () => mostra(corrente - 1));
  modale.querySelector(".successiva").addEventListener("click", () => mostra(corrente + 1));
  modale.addEventListener("keydown", (evento) => {
    if (evento.key === "ArrowLeft") mostra(corrente - 1);
    if (evento.key === "ArrowRight") mostra(corrente + 1);
  });

  modale.addEventListener("hidden.bs.modal", () => miniature[corrente].focus({ preventScroll: true }));
})();
