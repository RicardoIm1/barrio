/* Atmósfera horaria compartida para el encabezado de El Barrio. */
(function () {
  function obtenerCielo(fecha) {
    const partes = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Bahia_Banderas",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(fecha);
    const valores = Object.fromEntries(partes.map(parte => [parte.type, parte.value]));
    const hora = Number(valores.hour) + Number(valores.minute) / 60;
    if (hora >= 6 && hora < 9) return "amanecer";
    if (hora >= 9 && hora < 17) return "dia";
    if (hora >= 17 && hora < 20) return "atardecer";
    return "noche";
  }

  window.inicializarAtmosferaHeader = function (raiz) {
    const contexto = raiz || document;
    const header = contexto.querySelector(".header");
    if (!header) return;

    const actualizar = function () {
      const cielo = obtenerCielo(new Date());
      if (header.dataset.cielo !== cielo) header.dataset.cielo = cielo;
      header.setAttribute("aria-label", "Encabezado de El Barrio");
    };

    actualizar();
    if (header.dataset.atmosferaActiva === "true") return;
    header.dataset.atmosferaActiva = "true";

    // Revisa el reloj una vez por minuto; el CSS se encarga de la transición.
    const intervalo = window.setInterval(function () {
      if (!header.isConnected) {
        window.clearInterval(intervalo);
        return;
      }
      actualizar();
    }, 60000);
  };
})();
