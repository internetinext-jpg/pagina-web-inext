/* Animaciones que necesitan saber qué se ve: entradas al bajar, luz por la fibra, encabezado y pasos.
   No depende del orden de las secciones: todo se busca por clase, y lo que no esté se ignora. */
(() => {
  "use strict";
  if (!("IntersectionObserver" in window)) return;
  const quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (quieto.matches) return;

  const observadores = [];
  const observar = (fn, opciones) => {
    const o = new IntersectionObserver(fn, opciones);
    observadores.push(o);
    return o;
  };
  const todos = (sel, raiz) => Array.from((raiz || document).querySelectorAll(sel));

  /* ---------------- Encabezado ---------------- */
  const nav = document.querySelector(".nav");
  if (nav) {
    // Un testigo invisible en lo alto de la página: evita escuchar cada movimiento del scroll.
    const testigo = document.createElement("div");
    testigo.setAttribute("aria-hidden", "true");
    testigo.style.cssText = "position:absolute;top:0;left:0;width:1px;height:24px;pointer-events:none";
    document.body.prepend(testigo);
    observar(([e]) => nav.classList.toggle("an-bajo", !e.isIntersecting)).observe(testigo);
  }

  /* ---------------- Entradas al bajar ---------------- */
  const BLOQUES = "main section .kicker, main section .h2, main section .lead, .zones, .map, .fibra, .oficina, " +
    ".plan, .kit, .caso, .step, .faq-item, .final, .foot__grid > div";
  // La calculadora, el formulario y la portada quedan fuera: se usan, no se presentan.
  const FUERA = "#velocidad, .check__card, .portada";

  function soltar(el) {
    el.classList.remove("an-espera", "an-entrando");
    el.style.removeProperty("--an-demora");
  }
  const entradas = observar((vistos) => {
    let turno = 0;
    vistos.forEach((v) => {
      if (!v.isIntersecting) return;
      const el = v.target;
      entradas.unobserve(el);
      const demora = Math.min(turno++, 5) * 80;
      el.style.setProperty("--an-demora", demora + "ms");
      el.classList.add("an-entrando");
      // Al terminar se quitan las clases, para que el elemento quede como si nada.
      setTimeout(() => soltar(el), demora + 900);
    });
  }, { rootMargin: "0px 0px -8% 0px" });

  const bloques = todos(BLOQUES).filter((el) => !el.closest(FUERA));
  bloques
    .filter((el) => !bloques.some((otro) => otro !== el && otro.contains(el)))
    // Lo que ya está a la vista al cargar no se esconde: parpadearía.
    .filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92)
    .forEach((el) => {
      el.classList.remove("rise");   // .rise anima al cargar, fuera de la vista; aquí anima al llegar
      el.classList.add("an-espera");
      entradas.observe(el);
    });

  /* ---------------- Pasos de instalación ---------------- */
  const pasos = observar((vistos) => {
    let turno = 0;
    vistos.forEach((v) => {
      if (!v.isIntersecting) return;
      pasos.unobserve(v.target);
      v.target.style.setProperty("--an-turno", (0.25 + turno++ * 0.45) + "s");
      v.target.classList.add("an-encendido");
    });
  }, { threshold: 0.6 });
  todos(".steps .step").forEach((p) => { p.classList.add("an-paso"); pasos.observe(p); });

  /* ---------------- Luz por la fibra ---------------- */
  const SVG = "http://www.w3.org/2000/svg";
  const crear = (nombre, atributos) => {
    const n = document.createElementNS(SVG, nombre);
    Object.keys(atributos).forEach((k) => n.setAttribute(k, atributos[k]));
    return n;
  };
  const vivas = observar((vistos) => {
    vistos.forEach((v) => v.target.classList.toggle("an-viva", v.isIntersecting));
  });

  // Estela de tres trazos que terminan juntos: tenue y larga, media, y la punta brillante. Cada patrón suma 1000.
  const ESTELA = [
    { dash: "150 850", ancho: 7, opacidad: 0.12 },
    { dash: "0 80 70 850", ancho: 3.5, opacidad: 0.35 },
    { dash: "0 125 25 850", ancho: 2.2, opacidad: 0.95 },
  ];

  function iluminar(svg, hilos, segundos, pulsos) {
    const capa = crear("svg", {
      viewBox: svg.getAttribute("viewBox"),
      preserveAspectRatio: svg.getAttribute("preserveAspectRatio") || "xMidYMid meet",
      "aria-hidden": "true", focusable: "false",
      class: ((svg.getAttribute("class") || "") + " an-capa").trim(),
    });
    hilos.forEach((hilo, i) => {
      const color = /b48cff|sage/i.test(hilo.getAttribute("stroke")) ? "#d4bdff" : "#cfefff";
      for (let p = 0; p < pulsos; p++) {
        ESTELA.forEach((t) => {
          const luz = crear("path", {
            d: hilo.getAttribute("d"), fill: "none", stroke: color, "stroke-width": t.ancho,
            "stroke-opacity": t.opacidad, "stroke-linecap": "round", pathLength: "1000",
            "stroke-dasharray": t.dash, class: "an-luz",
          });
          luz.style.animationDuration = segundos + "s";
          luz.style.animationDelay = -(i * 1.7 + p * segundos / pulsos) + "s";
          capa.appendChild(luz);
        });
      }
    });
    // Las luces del pueblo de la portada respiran apenas.
    todos("g > circle", svg.closest(".escena") ? svg : capa).forEach((c, i) => {
      const halo = crear("circle", {
        cx: c.getAttribute("cx"), cy: c.getAttribute("cy"), r: 6, fill: "#ffd99a", class: "an-halo",
      });
      halo.style.animationDelay = -(i * 0.9) + "s";
      capa.appendChild(halo);
    });
    svg.after(capa);
    vivas.observe(capa);
  }

  todos(".escena svg").forEach((s) => iluminar(s, todos('path[stroke^="url("]:not([filter])', s), 7, 2));
  todos(".caso__fondo svg").forEach((s) => iluminar(s, todos('path[stroke]', s), 4.5, 1));
  todos("svg.fibra__hilos").forEach((s) => iluminar(s, todos("path[stroke]", s), 6, 1));

  // Si la persona activa «reducir movimiento» con la página abierta, todo vuelve a quieto.
  quieto.addEventListener?.("change", (e) => {
    if (!e.matches) return;
    observadores.forEach((o) => o.disconnect());
    todos(".an-capa").forEach((c) => c.remove());
    todos(".an-espera").forEach(soltar);
    if (nav) nav.classList.remove("an-bajo");
  });
})();
