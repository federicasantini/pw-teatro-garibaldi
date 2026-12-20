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
