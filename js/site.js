(() => {
  const WA = "593969093580";

  const USOS = {
    hogar: "en mi casa",
    teletrabajo: "teletrabajo o clases",
    negocio: "en mi negocio",
    local: "oficina o varios locales",
  };

  const COBERTURA = {
    si: "Ya llega a la zona",
    cerca: "La red está cerca",
  };

  function waLink(text) {
    return "https://wa.me/" + WA + "?text=" + encodeURIComponent(text);
  }

  // Generic WhatsApp links (header, hero, CTA, footer)
  const genericWa = waLink("Hola INEXT, quiero información sobre sus planes de internet.");
  document.querySelectorAll(".js-wa-generic").forEach((el) => { el.href = genericWa; });

  // Al portal se entra con un enlace personal por contrato, no con usuario y clave,
  // así que "Acceso clientes" pide ese enlace en lugar de abrir un login inexistente.
  const portalWa = waLink("Hola INEXT, soy cliente y quiero el enlace para ver mi cuenta.");
  document.querySelectorAll(".js-wa-portal").forEach((el) => { el.href = portalWa; });


  /* ---------------- Coverage wizard ---------------- */
  (() => {
    const state = {
      step: 1, uso: "", tamano: "", nombre: "",
      lat: null, lng: null, direccion: "", referencia: "", cobertura: null,
    };

    const el = {
      header: document.getElementById("cw-header"),
      stepLabel: document.getElementById("cw-step-label"),
      progress: document.getElementById("cw-progress"),
      step1: document.getElementById("cw-step1"),
      step2: document.getElementById("cw-step2"),
      step3: document.getElementById("cw-step3"),
      done: document.getElementById("cw-done"),
      err1: document.getElementById("cw-err1"),
      err2: document.getElementById("cw-err2"),
      err3: document.getElementById("cw-err3"),
      nombre: document.getElementById("inx-nom"),
      destino: document.getElementById("cw-destino"),
      summary: document.getElementById("cw-summary"),
      waLink: document.getElementById("cw-wa-link"),
    };

    function setError(panelErr, msg) {
      [el.err1, el.err2, el.err3].forEach((p) => { p.hidden = true; p.textContent = ""; });
      if (msg) {
        panelErr.textContent = msg;
        panelErr.hidden = false;
        // El foco va al mensaje, no solo al texto en pantalla: quien usa lector
        // de pantalla o teclado necesita llegar al error sin tener que buscarlo.
        panelErr.focus();
      }
    }

    function validate() {
      if (state.step === 1) {
        if (state.lat === null) return "Marca en el mapa dónde quieres el servicio.";
      }
      if (state.step === 2) {
        if (!state.uso) return "Cuéntanos para qué lo vas a usar.";
        if (!state.tamano) return "Falta cuántas personas se conectan.";
      }
      if (state.step === 3) {
        if (state.nombre.trim().length < 3) return "Escribe tu nombre completo.";
      }
      return "";
    }

    // La cobertura que muestra el mapa es una primera respuesta del panel (por
    // cajas y vecinos conectados): la instalación se confirma igual por WhatsApp.
    function summaryRows() {
      const s = state;
      const filas = [
        ["Ubicación", s.direccion || "Marcada en el mapa"],
        ["Coordenadas", s.lat === null ? "—" : s.lat.toFixed(6) + ", " + s.lng.toFixed(6)],
      ];
      if (s.referencia.trim()) filas.push(["Referencia", s.referencia.trim()]);
      if (COBERTURA[s.cobertura]) filas.push(["Cobertura", COBERTURA[s.cobertura]]);
      filas.push(
        ["Lo necesita", USOS[s.uso] || "—"],
        ["Se conectan", s.tamano + " personas"]
      );
      return filas;
    }

    function render() {
      const s = state;
      el.header.hidden = s.step >= 4;
      el.step1.hidden = s.step !== 1;
      el.step2.hidden = s.step !== 2;
      el.step3.hidden = s.step !== 3;
      el.done.hidden = s.step < 4;

      el.stepLabel.textContent = Math.min(s.step, 3) + "/3";
      el.progress.style.width = (Math.min(s.step, 3) / 3 * 100) + "%";

      document.querySelectorAll("#cw-usos [data-uso]").forEach((btn) => {
        btn.classList.toggle("is-on", btn.dataset.uso === s.uso);
        btn.setAttribute("aria-pressed", String(btn.dataset.uso === s.uso));
      });
      document.querySelectorAll("#cw-tamanos [data-tamano]").forEach((btn) => {
        const on = btn.dataset.tamano === s.tamano;
        btn.setAttribute("aria-pressed", String(on));
        btn.classList.toggle("is-on", on);
      });

      if (s.step >= 4) {
        const nombre = s.nombre.trim().split(" ")[0] || "gracias";
        // El enlace de mapa es lo que de verdad le sirve al técnico: la dirección
        // escrita en la sierra rara vez alcanza para encontrar una casa.
        const mapa = window.INEXT_MAPA ? window.INEXT_MAPA.enlaceMapa() : "";
        const msg = "Hola INEXT, soy " + s.nombre.trim() + ". Quiero internet de fibra aquí:\n" +
          (s.direccion ? s.direccion + "\n" : "") +
          (mapa ? mapa + "\n" : "") +
          (s.referencia.trim() ? "Referencia: " + s.referencia.trim() + "\n" : "") +
          "Lo necesito " + (USOS[s.uso] || "") + " y nos conectamos " + s.tamano + " personas." +
          (COBERTURA[s.cobertura] ? "\nLa página me dice: " + COBERTURA[s.cobertura].toLowerCase() + "." : "") +
          (s.cobertura === "si" ? "\n¿Cuándo pueden venir a instalar?" : "\n¿La red ya llega hasta ahí?");
        el.destino.textContent = nombre;
        el.waLink.href = waLink(msg);

        const rows = summaryRows();
        el.summary.innerHTML = rows.map(() =>
          '<div class="summary__row"><span class="summary__k"></span><span class="summary__v"></span></div>').join("");
        el.summary.querySelectorAll(".summary__row").forEach((row, i) => {
          row.querySelector(".summary__k").textContent = rows[i][0];
          row.querySelector(".summary__v").textContent = rows[i][1];
        });
      }
    }

    if (window.INEXT_MAPA) {
      window.INEXT_MAPA.alElegir((p) => {
        state.lat = p.lat; state.lng = p.lng;
        state.direccion = p.direccion; state.referencia = p.referencia;
        state.cobertura = p.cobertura;
      });
    }
    el.nombre.addEventListener("input", (e) => { state.nombre = e.target.value; });

    document.querySelectorAll("#cw-usos [data-uso]").forEach((btn) => {
      btn.addEventListener("click", () => { state.uso = btn.dataset.uso; render(); });
    });
    document.querySelectorAll("#cw-tamanos [data-tamano]").forEach((btn) => {
      btn.addEventListener("click", () => { state.tamano = btn.dataset.tamano; render(); });
    });

    /*
      Cada paso deja una entrada en el historial del navegador, con el número de paso y nada más: la dirección no cambia y
      ningún dato de la persona va en ella. En el celular «Atrás» es el gesto de siempre, y antes sacaba a la persona de la
      página con el formulario a medio llenar. Las entradas que crean los enlaces internos (#planes…) se marcan con el paso
      en que estaba, para que volver por ellas no la regrese al paso 1.
    */
    let pasoMaximo = 1;
    const marcarEntrada = () => {
      try { history.replaceState(Object.assign({}, history.state, { inxPaso: state.step }), ""); } catch (e) { /* sin historial: sigue igual */ }
    };
    marcarEntrada();
    window.addEventListener("hashchange", marcarEntrada);
    window.addEventListener("popstate", (e) => {
      const paso = (e.state && e.state.inxPaso) || 1;
      if (paso === state.step || paso > pasoMaximo) return;
      setError(el.err1, "");
      state.step = paso;
      render();
      enfocarPaso();
      const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById("form").scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "start" });
    });
    // Los botones «Volver» del formulario hacen lo mismo que «Atrás», así el historial no se desordena.
    function volverA(paso) {
      if (history.state && history.state.inxPaso === state.step && state.step > 1) { history.back(); return; }
      setError(el.err1, "");
      state.step = paso;
      render();
      enfocarPaso();
    }

    function goNext(errEl) {
      const err = validate();
      setError(errEl, err);
      if (err) return;
      state.step += 1;
      pasoMaximo = Math.max(pasoMaximo, state.step);
      try { history.pushState({ inxPaso: state.step }, ""); } catch (e) { /* sin historial: sigue igual */ }
      render();
      enfocarPaso();
    }
    // El paso que se acaba de abrir recibe el foco: el botón que se tocó desaparece, y sin esto el teclado y el lector de
    // pantalla volvían al principio de la página sin decir nada.
    function enfocarPaso() {
      const panel = state.step >= 4 ? el.done : [el.step1, el.step2, el.step3][state.step - 1];
      if (panel) panel.focus({ preventScroll: true });
    }
    document.getElementById("cw-next1").addEventListener("click", () => goNext(el.err1));
    document.getElementById("cw-next2").addEventListener("click", () => goNext(el.err2));
    document.getElementById("cw-next3").addEventListener("click", () => goNext(el.err3));
    // El buscador de la portada lleva lo escrito al buscador del mapa y lo lanza:
    // el visitante escribe su dirección una sola vez, arriba de todo. Si ya había
    // avanzado en el formulario, vuelve al paso del mapa: el buscador vive en el
    // paso 1, y desde el 2 o el 3 la búsqueda salía en una caja escondida.
    const portadaBusca = document.getElementById("portada-busca");
    if (portadaBusca) {
      portadaBusca.addEventListener("submit", (e) => {
        const seccion = document.getElementById("form");
        const campo = document.getElementById("inx-buscar");
        const boton = document.getElementById("inx-buscar-btn");
        if (!seccion || !campo || !boton) return;   // sin el formulario, action="#form" baja solo
        e.preventDefault();
        if (state.step !== 1) { state.step = 1; setError(el.err1, ""); render(); }
        const texto = document.getElementById("portada-direccion").value.trim();
        const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        seccion.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "start" });
        campo.value = texto;
        campo.focus({ preventScroll: true });
        if (texto.length >= 3) boton.click();
      });
    }

    document.getElementById("cw-back2").addEventListener("click", () => volverA(1));
    document.getElementById("cw-back3").addEventListener("click", () => volverA(2));
    document.getElementById("cw-reset").addEventListener("click", () => {
      state.step = 1; state.uso = ""; state.tamano = ""; state.nombre = "";
      pasoMaximo = 1;
      state.lat = null; state.lng = null; state.direccion = ""; state.referencia = "";
      el.nombre.value = "";
      if (window.INEXT_MAPA) window.INEXT_MAPA.limpiar();
      setError(el.err1, "");
      render();
    });

    render();
  })();

  /* ---------------- Calculadora de consumo ---------------- */
  (() => {
    const raiz = document.getElementById("consumo");
    if (!raiz) return;
    const MARGEN = 1.3;   // 30 % sobre lo que se está usando
    const TOPE = 9;       // por actividad

    // Las actividades están escritas en la página (se leen sin JavaScript); aquí solo se les da vida.
    const usos = [...raiz.querySelectorAll(".uso")].map((tarjeta) => ({
      tarjeta,
      id: tarjeta.dataset.id,
      need: Number(tarjeta.dataset.need),
      label: tarjeta.querySelector(".activity-label").textContent,
      n: 0,
    }));

    const el = {
      total: document.getElementById("consumo-total"),
      sugerido: document.getElementById("consumo-sugerido"),
      frase: document.getElementById("consumo-frase"),
      arcoUso: document.getElementById("consumo-uso"),
      cuentas: document.getElementById("consumo-cuentas"),
      arcoMargen: document.getElementById("consumo-margen"),
      wa: document.getElementById("consumo-wa"),
      reiniciar: document.getElementById("consumo-reiniciar"),
    };
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
    const num = (v) => String(Math.round(v * 10) / 10).replace(".", ",");
    const inicial = { frase: el.frase.textContent, wa: el.wa.href };
    let mostrado = 0;
    let cuadro = 0;

    function animarCifra(meta) {
      cancelAnimationFrame(cuadro);
      if (quieto.matches) { mostrado = meta; el.total.textContent = num(meta); return; }
      const desde = mostrado;
      const t0 = performance.now();
      const paso = (t) => {
        const p = Math.max(0, Math.min(1, (t - t0) / 450));
        mostrado = desde + (meta - desde) * (1 - Math.pow(1 - p, 3));
        el.total.textContent = num(p < 1 ? Math.round(mostrado) : meta);
        if (p < 1) cuadro = requestAnimationFrame(paso);
      };
      cuadro = requestAnimationFrame(paso);
    }

    function render() {
      const total = usos.reduce((t, a) => t + a.n * a.need, 0);
      const sugerido = Math.ceil((total * MARGEN) / 10) * 10;

      usos.forEach((a) => {
        a.tarjeta.classList.toggle("is-on", a.n > 0);
        a.tarjeta.querySelector("[data-count]").textContent = String(a.n);
        a.tarjeta.querySelector("[data-dec]").setAttribute("aria-disabled", String(a.n === 0));
        a.tarjeta.querySelector("[data-inc]").setAttribute("aria-disabled", String(a.n === TOPE));
      });

      animarCifra(total);
      // La barra llena son 100 megas; si hace falta más, se ajusta a lo recomendado.
      const fondo = Math.max(100, sugerido);
      el.arcoUso.style.width = (100 * total / fondo) + "%";
      el.arcoMargen.style.width = (100 * (sugerido - total) / fondo) + "%";
      raiz.classList.toggle("is-vacio", !total);
      el.sugerido.textContent = total ? "Te conviene un plan de " + sugerido + " megas o más" : "Toca + en lo que se usa en tu casa";
      el.cuentas.textContent = total ? "Usan " + num(total) + " + reserva " + num(sugerido - total) + " = " + sugerido : "";
      el.frase.textContent = total
        ? "Se están usando " + num(total) + "\u00a0megas. Te conviene un plan de " + sugerido + "\u00a0megas o más."
        : inicial.frase;

      if (total) {
        const lista = usos.filter((a) => a.n).map((a) => "- " + a.label + ": " + a.n).join("\n");
        el.wa.href = waLink("Hola INEXT, usé la calculadora de su página. En mi casa, a la vez:\n" + lista +
          "\nSuman " + num(total) + " Mbps; con margen me conviene un plan de " + sugerido + " Mbps o más. ¿Qué plan me recomiendan?");
      } else {
        el.wa.href = inicial.wa;
      }
    }

    function sumar(a, d) {
      const n = Math.max(0, Math.min(TOPE, a.n + d));
      if (n === a.n) return;
      a.n = n;
      a.tarjeta.classList.remove("is-pulso");
      void a.tarjeta.offsetWidth;   // reinicia la animación si se toca seguido
      a.tarjeta.classList.add("is-pulso");
      render();
    }

    usos.forEach((a) => {
      const menos = a.tarjeta.querySelector("[data-dec]");
      const mas = a.tarjeta.querySelector("[data-inc]");
      // Diez botones iguales no le dicen nada a un lector de pantalla: cada uno nombra su actividad.
      menos.setAttribute("aria-label", "Quitar uno: " + a.label);
      mas.setAttribute("aria-label", "Agregar uno: " + a.label);
      menos.addEventListener("click", () => sumar(a, -1));
      mas.addEventListener("click", () => sumar(a, 1));
      // Con el dedo, toda la tarjeta suma; con teclado se usan los botones.
      a.tarjeta.addEventListener("click", (e) => { if (!e.target.closest("button")) sumar(a, 1); });
    });
    el.reiniciar.addEventListener("click", () => {
      usos.forEach((a) => { a.n = 0; a.tarjeta.classList.remove("is-pulso"); });
      render();
    });

    raiz.classList.add("is-js");
    render();
  })();

  /* ---------------- FAQ accordion ---------------- */
  (() => {
    const list = document.getElementById("faq-list");
    let openIndex = -1;

    function render() {
      list.querySelectorAll(".faq-item").forEach((item, i) => {
        const open = i === openIndex;
        item.classList.toggle("is-open", open);
        item.querySelector(".faq-answer").hidden = !open;
        item.querySelector(".faq-question").setAttribute("aria-expanded", String(open));
      });
    }

    list.querySelectorAll(".faq-item").forEach((item, i) => {
      item.querySelector(".faq-question").addEventListener("click", () => {
        openIndex = openIndex === i ? -1 : i;
        render();
      });
    });

    render();
  })();

  /* El botón flotante de WhatsApp no tapa la calculadora ni el pie. */
  (() => {
    const boton = document.querySelector(".wa-float");
    if (!boton || !window.IntersectionObserver) return;
    const vistas = new Set();
    const ojo = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? vistas.add(e.target) : vistas.delete(e.target)));
      boton.classList.toggle("is-oculto", vistas.size > 0);
    }, { rootMargin: "0px 0px -20% 0px" });
    document.querySelectorAll("#velocidad, .foot").forEach((z) => ojo.observe(z));
  })();
})();
