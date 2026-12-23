(() => {
  const WA = "593969093580";

  const USOS = {
    hogar: "en mi casa",
    teletrabajo: "teletrabajo o clases",
    negocio: "en mi negocio",
    local: "oficina o varios locales",
  };

  const ACTIVIDADES = [
    { id: "k4", label: "Pantallas en 4K", need: 25, color: "#21b5ea" },
    { id: "juego", label: "Jugando en línea", need: 15, color: "#4cc6f0" },
    { id: "hd", label: "Netflix o YouTube en HD", need: 6, color: "#7fd4f4" },
    { id: "clase", label: "Clases en línea con cámara", need: 3.5, color: "#b48cff" },
    { id: "video", label: "Videollamadas de trabajo", need: 2.5, color: "#d4bdff" },
  ];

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

  /* ---------------- Speed test / load calculator ---------------- */
  (() => {
    const state = { mbps: 100, carga: { k4: 1, juego: 1, hd: 2, clase: 1, video: 1 } };

    const el = {
      gaugeArc: document.getElementById("gauge-arc"),
      gaugeNeedle: document.getElementById("gauge-needle"),
      shown: document.getElementById("mbps-shown"),
      shown2: document.getElementById("mbps-shown-2"),
      subida: document.getElementById("stat-subida"),
      ping: document.getElementById("stat-ping"),
      perdida: document.getElementById("stat-perdida"),
      range: document.getElementById("mbps-range"),
      presets: document.getElementById("mbps-presets"),
      veredicto: document.getElementById("veredicto"),
      estadoTexto: document.getElementById("estado-texto"),
      segmentsBar: document.getElementById("segments-bar"),
      marker: document.getElementById("speed-marker"),
      markerLabel: document.getElementById("speed-marker-label"),
      activitiesList: document.getElementById("activities-list"),
    };

    // Build activity rows once.
    ACTIVIDADES.forEach((a) => {
      const row = document.createElement("div");
      row.className = "activity-row";
      row.innerHTML =
        '<span class="activity-dot" style="background:' + a.color + '"></span>' +
        '<div><div class="activity-label"></div><div class="activity-detail" data-detail></div></div>' +
        '<span class="activity-subtotal" data-subtotal></span>' +
        '<div class="activity-controls">' +
        '<button type="button" class="icon-btn" data-dec aria-label="Quitar uno">−</button>' +
        '<span class="activity-count" data-count></span>' +
        '<button type="button" class="icon-btn" data-inc aria-label="Agregar uno">+</button>' +
        "</div>";
      row.querySelector(".activity-label").textContent = a.label;
      // Diez botones iguales («Agregar uno») no le dicen nada a un lector de pantalla: cada uno nombra su actividad.
      row.querySelector("[data-dec]").setAttribute("aria-label", "Quitar uno: " + a.label);
      row.querySelector("[data-inc]").setAttribute("aria-label", "Agregar uno: " + a.label);
      row.querySelector("[data-detail]").textContent = a.need + " Mbps cada una";
      row.querySelector("[data-dec]").addEventListener("click", () => bump(a.id, -1));
      row.querySelector("[data-inc]").addEventListener("click", () => bump(a.id, 1));
      row.dataset.id = a.id;
      el.activitiesList.appendChild(row);
    });

    function bump(id, d) {
      state.carga[id] = Math.max(0, Math.min(9, (state.carga[id] || 0) + d));
      render();
    }

    function totalCarga() {
      return ACTIVIDADES.reduce((t, a) => t + (state.carga[a.id] || 0) * a.need, 0);
    }

    function veredicto(total, libre) {
      const m = state.mbps;
      if (libre < 0) return "Con esta velocidad no alcanza: alguien se va a quedar pegado. Sube el plan o quita actividades.";
      if (libre < m * 0.2) return "Justo, justo. Funciona hoy, pero el día que alguien más se conecte vas a sentirlo.";
      if (m <= 120) return "Le sobra espacio a lo que tienes puesto. Es un rango cómodo para una casa que no exige todo al mismo tiempo.";
      return "Aquí ya nadie nota que hay otros conectados, y todavía te queda margen para lo que venga.";
    }

    function render() {
      const s = state;
      const shown = s.mbps;
      const total = totalCarga();
      const libre = s.mbps - total;
      const base = Math.max(s.mbps, total, 1);

      el.shown.textContent = shown;
      el.shown2.textContent = shown;
      el.gaugeArc.style.strokeDashoffset = String(494.8 * (1 - Math.min(1, shown / 250)));
      el.gaugeNeedle.setAttribute("transform", "rotate(" + (135 + 270 * Math.min(1, shown / 250)).toFixed(1) + " 150 150)");
      el.subida.textContent = Math.max(2, Math.round(shown * 0.11));
      el.ping.textContent = shown <= 15 ? 120 : shown <= 60 ? 55 : 27;
      el.perdida.textContent = shown <= 15 ? "3.4" : shown <= 60 ? "1.1" : "0.2";

      el.veredicto.textContent = veredicto(total, libre);
      el.estadoTexto.textContent = libre < 0
        ? "Te faltan " + Number((-libre).toFixed(1)) + " Mbps"
        : "Te sobran " + Number(libre.toFixed(1)) + " Mbps";
      el.estadoTexto.style.color = libre < 0 ? "#ffa79b" : "#7fd4f4";

      el.segmentsBar.innerHTML = "";
      ACTIVIDADES.filter((a) => (s.carga[a.id] || 0) > 0).forEach((a) => {
        const seg = document.createElement("div");
        seg.style.height = "100%";
        seg.style.background = a.color;
        seg.style.transition = "width .3s ease";
        seg.style.width = ((s.carga[a.id] * a.need) / base * 100) + "%";
        el.segmentsBar.appendChild(seg);
      });

      const speedPct = (s.mbps / base * 100) + "%";
      el.marker.style.left = speedPct;
      el.markerLabel.style.left = speedPct;
      el.markerLabel.classList.toggle("is-end", s.mbps / base > 0.85);
      el.markerLabel.classList.toggle("is-start", s.mbps / base < 0.1);

      el.activitiesList.querySelectorAll(".activity-row").forEach((row) => {
        const id = row.dataset.id;
        const a = ACTIVIDADES.find((x) => x.id === id);
        const n = s.carga[id] || 0;
        row.querySelector("[data-count]").textContent = String(n);
        row.querySelector("[data-subtotal]").textContent = Number((n * a.need).toFixed(1)) + " Mbps";
      });

      el.range.value = String(s.mbps);
      el.range.setAttribute("aria-valuetext", s.mbps + " Mbps");
      el.presets.querySelectorAll("[data-preset]").forEach((btn) => {
        btn.classList.toggle("is-on", Number(btn.dataset.preset) === s.mbps);
      });
    }

    el.range.addEventListener("input", (e) => {
      state.mbps = Number(e.target.value);
      render();
    });
    el.presets.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => { state.mbps = Number(btn.dataset.preset); render(); });
    });

    render();
  })();

  /* ---------------- FAQ accordion ---------------- */
  (() => {
    const list = document.getElementById("faq-list");
    let openIndex = 0;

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
})();
