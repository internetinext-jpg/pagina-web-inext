// Revisiones del sitio público de INEXT. Sin dependencias: `node --test`.
// Cada prueba nace de un problema real que ya pasó o que se descubrió en una auditoría.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");
const existe = (f) => existsSync(join(RAIZ, f));

const PAGINAS = ["index.html", "prueba-de-velocidad.html", "informacion-regulatoria.html", "404.html"];
const INDEXABLES = PAGINAS.filter((p) => p !== "404.html");
const DOMINIO = "https://internet.somosinext.com";

function idsDe(html) {
  return new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
}
function scriptsLocales(html) {
  return [...html.matchAll(/<script src="(js\/[^"?]+)/g)].map((m) => m[1]);
}

test("todas las páginas existen", () => {
  for (const p of PAGINAS) assert.ok(existe(p), `falta ${p}`);
});

test("nada público menciona Starlink, antenas ni satélite", () => {
  // El negocio es fibra óptica. El diseño original era de un revendedor
  // de Starlink y el cliente pidió explícitamente no usar nada de eso.
  const archivos = [...PAGINAS, "js/site.js", "js/mapa.js", "js/speedtest.js", "js/legal.js"];
  for (const f of archivos) {
    const t = leer(f).toLowerCase();
    for (const palabra of ["starlink", "satelital", "antena", "spacex"]) {
      assert.ok(!t.includes(palabra), `${f} menciona "${palabra}"`);
    }
  }
});

test("los archivos del diseño original no se publican", () => {
  // Se encontró INEXT Landing v3.dc.html sirviendo contenido de Starlink en producción.
  assert.ok(existe(".vercelignore"), "falta .vercelignore");
  const ignorados = leer(".vercelignore");
  for (const f of ["INEXT Landing v3.dc.html", "support.js", "image-slot.js", "_ds"]) {
    assert.ok(ignorados.includes(f), `.vercelignore no excluye ${f}`);
  }
});

test("cada página tiene lo necesario para buscadores y para compartir por WhatsApp", () => {
  for (const p of PAGINAS) {
    const h = leer(p);
    for (const [nombre, patron] of [
      ["title", /<title>[^<]{10,}<\/title>/],
      ["description", /<meta name="description" content="[^"]{40,}"/],
      ["theme-color", /<meta name="theme-color"/],
      ["og:title", /<meta property="og:title"/],
      ["og:description", /<meta property="og:description"/],
      ["og:image", /<meta property="og:image" content="https:\/\//],
      ["twitter:card", /<meta name="twitter:card"/],
    ]) {
      assert.match(h, patron, `${p}: falta ${nombre}`);
    }
  }
  for (const p of INDEXABLES) {
    assert.match(leer(p), /<link rel="canonical" href="https:\/\//, `${p}: falta canonical`);
  }
});

test("la imagen de vista previa existe y tiene el tamaño que pide WhatsApp/Facebook", () => {
  const img = leer("index.html").match(/og:image" content="https:\/\/[^/]+\/([^"]+)"/);
  assert.ok(img, "no hay og:image en la portada");
  assert.ok(existe(img[1]), `no existe ${img[1]}`);
  const png = readFileSync(join(RAIZ, img[1]));
  assert.equal(png.readUInt32BE(16), 1200, "og:image debe medir 1200 de ancho");
  assert.equal(png.readUInt32BE(20), 630, "og:image debe medir 630 de alto");
});

test("la portada declara el negocio con datos estructurados", () => {
  const m = leer("index.html").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, "falta JSON-LD");
  const datos = JSON.parse(m[1]);
  assert.equal(datos.telephone, "+593969093580");
  assert.ok(datos.address && datos.address.addressLocality === "Otavalo");
});

test("robots.txt y sitemap.xml existen y el sitemap lista cada página", () => {
  assert.match(leer("robots.txt"), new RegExp(`Sitemap: ${DOMINIO}/sitemap.xml`));
  const mapa = leer("sitemap.xml");
  for (const p of INDEXABLES) {
    const url = p === "index.html" ? `${DOMINIO}/` : `${DOMINIO}/${p}`;
    assert.ok(mapa.includes(`<loc>${url}</loc>`), `sitemap no lista ${url}`);
  }
});

test("los enlaces internos llevan a algo que existe", () => {
  for (const p of PAGINAS) {
    const h = leer(p);
    for (const [, href] of h.matchAll(/href="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:|#$)/.test(href)) continue;
      const [ruta, ancla] = href.split("#");
      const archivo = ruta.split("?")[0].replace(/^\//, "");
      const destino = archivo || (ruta.startsWith("/") ? "index.html" : p);
      assert.ok(existe(destino), `${p}: enlace roto a ${href}`);
      if (ancla && destino.endsWith(".html")) {
        assert.ok(idsDe(leer(destino)).has(ancla), `${p}: el ancla #${ancla} no existe en ${destino}`);
      }
    }
  }
});

test("todo id que buscan los scripts existe en la página que los carga", () => {
  for (const p of PAGINAS) {
    const h = leer(p);
    const ids = idsDe(h);
    for (const js of scriptsLocales(h)) {
      const codigo = leer(js);
      const buscados = [
        ...codigo.matchAll(/getElementById\("([^"]+)"\)/g),
        ...codigo.matchAll(/\$\("([^"]+)"\)/g),
      ].map((m) => m[1]);
      for (const id of buscados) assert.ok(ids.has(id), `${p} carga ${js}, que busca #${id}, y no existe`);
    }
  }
});

test("los encabezados no se saltan niveles", () => {
  for (const p of PAGINAS) {
    const niveles = [...leer(p).matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    for (let i = 1; i < niveles.length; i++) {
      assert.ok(niveles[i] <= niveles[i - 1] + 1,
        `${p}: pasa de h${niveles[i - 1]} a h${niveles[i]} (encabezado número ${i + 1})`);
    }
  }
});

test("las imágenes tienen alt, ancho y alto", () => {
  for (const p of PAGINAS) {
    for (const [tag] of leer(p).matchAll(/<img\b[^>]*>/g)) {
      for (const attr of ["alt=", "width=", "height="]) assert.ok(tag.includes(attr), `${p}: ${tag} sin ${attr}`);
    }
  }
});

test("en celular hay un menú para llegar a las secciones", () => {
  // Por debajo de 1080px los enlaces del encabezado se ocultan; sin botón de menú
  // la única forma de llegar a las secciones era bajar hasta el pie de página.
  for (const p of INDEXABLES) {
    const h = leer(p);
    const boton = h.match(/<button[^>]*class="nav__toggle"[^>]*>/);
    assert.ok(boton, `${p}: falta el botón de menú`);
    assert.match(boton[0], /aria-expanded="false"/, `${p}: el botón de menú necesita aria-expanded`);
    const controla = boton[0].match(/aria-controls="([^"]+)"/);
    assert.ok(controla && idsDe(h).has(controla[1]), `${p}: aria-controls del menú apunta a nada`);
  }
});

function politicaDeContenido() {
  const cabeceras = JSON.parse(leer("vercel.json")).headers.find((h) => h.source === "/(.*)").headers;
  const csp = cabeceras.find((h) => h.key === "Content-Security-Policy");
  assert.ok(csp, "vercel.json no envía Content-Security-Policy");
  return Object.fromEntries(csp.value.split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0])
    .map(([nombre, ...fuentes]) => [nombre, fuentes]));
}

test("la política de seguridad bloquea código ajeno y no rompe nada de lo que usa el sitio", () => {
  // Sin esta política, cualquier script que lograra colarse en la página (una
  // librería comprometida, una extensión, un error nuestro) correría sin límites.
  const csp = politicaDeContenido();
  assert.deepEqual(csp["script-src"].filter((f) => f.startsWith("'unsafe")), [], "script-src no puede permitir código en línea");
  for (const d of ["object-src", "frame-ancestors"]) assert.deepEqual(csp[d], ["'none'"], `${d} debe ser 'none'`);
  assert.ok(csp["base-uri"], "falta base-uri");
  assert.ok(csp["form-action"], "falta form-action");

  const origen = (u) => new URL(u).origin;
  const permitido = (directiva, url) => {
    const fuentes = csp[directiva] || csp["default-src"];
    return fuentes.includes(origen(url));
  };
  // Lo que cada archivo trae de afuera, según cómo lo usa.
  for (const p of PAGINAS) {
    const h = leer(p);
    for (const [, u] of h.matchAll(/<script[^>]+src="(https:[^"]+)"/g)) assert.ok(permitido("script-src", u), `${p}: script ${u} bloqueado`);
    for (const [, u] of h.matchAll(/<link rel="stylesheet" href="(https:[^"]+)"/g)) assert.ok(permitido("style-src", u), `${p}: estilo ${u} bloqueado`);
    for (const [, u] of h.matchAll(/<link rel="preconnect" href="(https:[^"]+)"/g)) {
      assert.ok(Object.values(csp).some((f) => f.includes(origen(u))), `${p}: se preconecta a ${u} pero la política no lo permite en nada`);
    }
  }
  for (const [js, usos] of Object.entries({
    "js/mapa.js": [["img-src", /tileLayer\("(https:\/\/[^/{"]+)/g], ["connect-src", /(?:NOMINATIM|COBERTURA) = "(https:[^"]+)"/g]],
    "js/speedtest.js": [["connect-src", /(?:DOWN|UP) = "(https:[^"]+)"/g], ["connect-src", /fetch\("(https:[^"]+)"/g]],
  })) {
    for (const [directiva, patron] of usos) {
      const urls = [...leer(js).matchAll(patron)].map((m) => m[1]);
      assert.ok(urls.length, `${js}: el patrón ${patron} ya no encuentra nada; actualiza esta prueba`);
      for (const u of urls) assert.ok(permitido(directiva, u), `${js}: ${directiva} bloquearía ${u}`);
    }
  }
  assert.deepEqual(csp["font-src"], ["'self'"], "las tipografías se sirven desde el propio sitio");
  assert.deepEqual(csp["script-src"], ["'self'"], "ningún script viene de afuera");
});

test("tipografías y mapa se sirven desde el propio sitio", () => {
  // Google Fonts frenaba la primera carga (otra conexión antes de mostrar texto)
  // y le avisaba a Google de cada visita; unpkg era un punto de falla del mapa.
  for (const f of [...PAGINAS, "js/mapa.js"]) {
    for (const ajeno of ["fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com"]) {
      assert.ok(!leer(f).includes(ajeno), `${f} todavía usa ${ajeno}`);
    }
  }
  for (const p of PAGINAS) assert.match(leer(p), /href="\/?css\/fuentes\.css\?v=/, `${p} no carga css/fuentes.css`);
  const caras = [...leer("css/fuentes.css").matchAll(/url\(\.\.\/([^)]+)\)/g)].map((m) => m[1]);
  assert.equal(caras.length, 4);
  for (const archivo of caras) {
    assert.ok(existe(archivo), `falta ${archivo}`);
    assert.equal(readFileSync(join(RAIZ, archivo)).subarray(0, 4).toString(), "wOF2", `${archivo} no es woff2`);
  }
  // El mapa local tiene que ser exactamente la versión oficial: la misma huella que se declara.
  const mapa = leer("js/mapa.js");
  for (const [clave, sri] of [["js", "jsSri"], ["css", "cssSri"]]) {
    const ruta = mapa.match(new RegExp(`\\b${clave}: "/([^"?]+)`))[1];
    const declarada = mapa.match(new RegExp(`${sri}: "([^"]+)"`))[1];
    const real = "sha256-" + createHash("sha256").update(readFileSync(join(RAIZ, ruta))).digest("base64");
    assert.equal(real, declarada, `${ruta} no coincide con su huella`);
  }
});

test("los textos grises se leen: contraste mínimo 4,5 sobre negro y sobre las tarjetas", () => {
  // Las etiquetas del formulario, las notas y el pie usaban blanco al 40 %:
  // contraste 3,7, por debajo del mínimo WCAG AA para texto chico.
  const luz = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const luminancia = ([r, g, b]) => 0.2126 * luz(r) + 0.7152 * luz(g) + 0.0722 * luz(b);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  for (const css of ["css/site.css", "css/speedtest.css"]) {
    const t = leer(css);
    const fondos = ["--bg", "--surface-2", "--panel-2"].map((v) => t.match(new RegExp(`${v}:(#[0-9a-f]{6})`, "i"))?.[1]).filter(Boolean);
    for (const token of ["--ink-2", "--ink-3"]) {
      const alfa = Number(t.match(new RegExp(`${token}:rgba\\(255,255,255,([.\\d]+)\\)`))?.[1]);
      assert.ok(alfa > 0, `${css}: no encuentro ${token}`);
      for (const f of fondos) {
        const fondo = hex(f);
        const texto = fondo.map((c) => 255 * alfa + c * (1 - alfa));
        const ratio = (luminancia(texto) + 0.05) / (luminancia(fondo) + 0.05);
        assert.ok(ratio >= 4.5, `${css}: ${token} sobre ${f} tiene contraste ${ratio.toFixed(2)} (mínimo 4,5)`);
      }
    }
  }
});

test("los botones de WhatsApp funcionan aunque el JavaScript no cargue", () => {
  // Todos tenían href="#" y la dirección la ponía el JavaScript: con una
  // conexión mala o un error de script, el canal principal de ventas no abría.
  for (const p of PAGINAS) {
    const h = leer(p);
    assert.ok(!/href="#"/.test(h), `${p} tiene enlaces que no llevan a ningún lado sin JavaScript`);
    for (const [, url] of h.matchAll(/href="(https:\/\/wa\.me\/[^"]*)"/g)) {
      assert.match(url, /^https:\/\/wa\.me\/593969093580\?text=[^ ]+$/, `${p}: enlace de WhatsApp mal armado: ${url}`);
    }
  }
});

test("el formulario avisa cómo se usan los datos antes de enviarlos", () => {
  // Ley Orgánica de Protección de Datos Personales: hay que informar al recoger los datos.
  const paso3 = leer("index.html").match(/<div id="cw-step3"[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.match(paso3, /href="informacion-regulatoria\.html#datos"/, "el paso 3 no enlaza a cómo tratamos los datos");
  const datos = leer("informacion-regulatoria.html");
  for (const [derecho, patron] of [["portabilidad", /portabilidad/], ["suspensión", /suspender/],
    ["autoridad", /Superintendencia de Protección de Datos Personales/], ["base legal", /Con qué permiso/]]) {
    assert.match(datos, patron, `la sección de datos no menciona ${derecho}`);
  }
});

test("la portada no muestra textos de muestra ni precios en blanco", () => {
  // "Foto ancha: …" y "$—" a la vista le decían al visitante que la página no estaba terminada.
  const visible = leer("index.html").replace(/<!--[\s\S]*?-->/g, "");
  for (const muestra of ["Foto ancha", "Foto:", "$—", "por confirmar", "photo__inner"]) {
    assert.ok(!visible.includes(muestra), `la portada todavía muestra "${muestra}"`);
  }
  assert.ok(!/id="inx-tel"/.test(visible), "el formulario no debe volver a pedir el número de WhatsApp");
});

test("el mapa dice si llega la fibra sin mandar el nombre ni la ubicación exacta", () => {
  // La respuesta viene del panel (cajas NAP y vecinos conectados). Lo que viaja
  // es solo el punto redondeado a once metros: ni el nombre ni la cookie.
  const mapa = leer("js/mapa.js").replace(/\r\n/g, "\n");
  assert.match(mapa, /COBERTURA = "https:\/\/[^"]+\/api\/cobertura"/);
  assert.match(mapa, /toFixed\(4\)/, "la ubicación tiene que salir redondeada");
  assert.match(mapa, /credentials: "omit"/);
  const consulta = mapa.match(/function consultarCobertura\(\)[\s\S]*?\n  }\n/)[0];
  assert.ok(!/nombre|referencia/.test(consulta), "la consulta de cobertura no debe llevar datos de la persona");
  // Ni una respuesta rara, ni un panel caído, ni un "no" (puede ser falta de
  // datos: en Otavalo centro llegó a decir "no") espantan a quien escribe.
  assert.match(consulta, /c === "si" \|\| c === "cerca" \? c : null/);
  assert.ok(!/Todavía no llegamos/.test(mapa), "el mapa no debe decirle a nadie que no llegamos");
  assert.match(leer("index.html"), /id="inx-cobertura" role="status"/, "el resultado tiene que anunciarse a lectores de pantalla");
  assert.match(leer("informacion-regulatoria.html"), /se consulta en el sistema de INEXT/, "la página de datos tiene que contar esta consulta");
});

test("la prueba de velocidad no le echa a la red la culpa del propio navegador", () => {
  // Con la descarga ocupando las seis conexiones, el ping hacía fila dentro del
  // navegador: daba 585 ms y nota F en un gigabit. Y los reenvíos de TCP, normales
  // a velocidad máxima, se mostraban como 12 % de pérdida.
  const js = leer("js/speedtest.js").replace(/\r\n/g, "\n");
  const ping = js.match(/async function pingOnce\(signal\) \{[\s\S]*?\n  \}\n/)[0];
  assert.match(ping, /getEntriesByName\(url\)/, "el ping tiene que medir desde que la petición sale a la red");
  assert.match(ping, /responseStart - e\.requestStart/);
  assert.match(js, /setResourceTimingBufferSize\(/, "sin agrandar el registro, los pings de una segunda prueba no tienen tiempos");
  const resumen = js.match(/function tcpSummary\(\) \{[\s\S]*?\n  \}\n/)[0];
  assert.match(resumen, /loss: \(lost \/ sent\) \* 100/);
  assert.ok(!/Math\.max\(lost, retrans\)/.test(resumen), "los reenvíos no son pérdida");
});

test("el sitio vive en internet.somosinext.com y la dirección vieja de Vercel redirige", () => {
  // Ninguna dirección absoluta (canonical, vista previa, sitemap, security.txt) debe seguir
  // apuntando al sitio viejo: Google indexaría el sitio equivocado.
  for (const f of [...PAGINAS, "robots.txt", "sitemap.xml", ".well-known/security.txt"]) {
    assert.ok(!leer(f).includes("pagina-web-inext.vercel.app"), `${f} todavía apunta al sitio viejo`);
  }
  assert.equal(DOMINIO, "https://internet.somosinext.com");
  const v = JSON.parse(leer("vercel.json"));
  const r = (v.redirects || []).find((x) => x.has?.some((h) => h.type === "host" && h.value === "pagina-web-inext.vercel.app"));
  assert.ok(r, "falta redirigir la dirección vieja");
  assert.equal(r.destination, `${DOMINIO}/$1`, "tiene que conservar la ruta (prueba-de-velocidad.html, etc.)");
  // Confirmado en producción el 21-nov: el dominio nuevo responde, así que la mudanza es definitiva para Google.
  assert.equal(r.permanent, true, "la redirección tiene que ser permanente para que Google pase todo al dominio nuevo");
  // El pie presenta los demás servicios de INEXT para empresas; esos sistemas no se construyen aquí.
  assert.match(leer("index.html"), /Soluciones para empresas[\s\S]*?href="https:\/\/somosinext\.com"[^>]*rel="noopener"/);
});

test("la portada pide la dirección arriba y el menú habla por tipo de cliente", () => {
  // Como las páginas de servicio grandes: lo primero que se ve es "escribe tu dirección".
  const h = leer("index.html");
  const busca = h.match(/<form class="busca" id="portada-busca"[\s\S]*?<\/form>/);
  assert.ok(busca, "falta el buscador de la portada");
  assert.match(busca[0], /action="#form"/, "sin JavaScript tiene que bajar al mapa");
  assert.ok(!/\sname="/.test(busca[0]), "el campo no lleva name: la dirección nunca viaja en la URL");
  assert.match(busca[0], /<label for="portada-direccion">/, "el campo necesita su etiqueta para lectores de pantalla");
  const menu = h.match(/<nav class="nav__links"[\s\S]*?<\/nav>/)[0];
  for (const t of ["Hogar", "Negocios", "Cobertura", "Velocidad"]) assert.match(menu, new RegExp(`>${t}<`), `el menú no tiene ${t}`);
  assert.match(h, /id="negocio"/, "el menú y el panel Negocios llevan al plan Negocio");
  const js = leer("js/site.js").replace(/\r\n/g, "\n");
  const manejo = js.match(/portadaBusca\.addEventListener\("submit"[\s\S]*?\n      \}\);/)[0];
  assert.match(manejo, /boton\.click\(\)/, "la portada tiene que lanzar la búsqueda del mapa");
  // El buscador del mapa vive en el paso 1: desde otro paso la búsqueda quedaba escondida.
  assert.match(manejo, /state\.step = 1;[^\n]*render\(\)/, "tiene que volver al paso del mapa antes de buscar");
});

test("la empresa se identifica con su razón social y un RUC válido", () => {
  // ARCOTEL y la ley de datos piden decir quién presta el servicio. La marca es INEXT;
  // la empresa detrás es Continentv Cia. Ltda.
  const RAZON = "Continentv Cia. Ltda.", RUC = "1091708163001";
  for (const p of PAGINAS) {
    const h = leer(p);
    assert.ok(h.includes(RAZON) && h.includes(RUC), `${p} no muestra la razón social y el RUC`);
  }
  const reg = leer("informacion-regulatoria.html");
  assert.match(reg, /<dt>Razón social<\/dt><dd>Continentv Cia\. Ltda\.<\/dd>/);
  assert.match(reg, /<dt>RUC<\/dt><dd>1091708163001<\/dd>/);
  assert.match(reg, /<dt>Responsable del tratamiento<\/dt><dd>Continentv/);
  assert.match(leer("prueba-de-velocidad.html"), /id="print-sheet"[\s\S]*?1091708163001/, "el comprobante imprimible tiene que nombrar al prestador");
  const ld = JSON.parse(leer("index.html").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.legalName, RAZON);
  assert.equal(ld.taxID, RUC);
  // Dígito verificador del SRI para sociedades privadas (tercer dígito 9): coeficientes 4,3,2,7,6,5,4,3,2.
  const d = RUC.split("").map(Number);
  const suma = [4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((t, c, i) => t + c * d[i], 0);
  const verificador = (11 - (suma % 11)) % 11;
  assert.equal(d[2], 9, "una compañía limitada es sociedad privada: tercer dígito 9");
  assert.equal(verificador, d[9], "el RUC no pasa el dígito verificador: revisa que esté bien copiado");
  assert.ok(RUC.endsWith("001"));
});

test("los clientes llegan al club de beneficios desde el menú y el pie", () => {
  // Somos+ vive en su propio subdominio: aquí solo se enlaza, no se construye.
  const h = leer("index.html");
  const menu = h.match(/<nav class="nav__links"[\s\S]*?<\/nav>/)[0];
  assert.match(menu, /href="https:\/\/beneficios\.somosinext\.com">Beneficios</);
  assert.match(h.match(/<nav class="menu-movil"[\s\S]*?<\/nav>/)[0], /beneficios\.somosinext\.com/);
  assert.match(h.match(/<p class="foot__k">Clientes<\/p>[\s\S]*?<\/div>/)[0], /beneficios\.somosinext\.com/);
});

test("«Atrás» del navegador vuelve al paso anterior del formulario, sin datos en la dirección", () => {
  // En el celular, «Atrás» sacaba a la persona de la página con el formulario a medio llenar.
  const js = leer("js/site.js").replace(/\r\n/g, "\n");
  const avanzar = js.match(/function goNext\(errEl\) \{[\s\S]*?\n    \}/)[0];
  assert.match(avanzar, /history\.pushState\(\{ inxPaso: state\.step \}, ""\)/, "cada paso tiene que dejar una entrada en el historial");
  assert.ok(!/pushState\([^)]*,\s*""\s*,/.test(js), "pushState no debe cambiar la dirección: ningún dato de la persona va en la URL");
  assert.match(js, /addEventListener\("popstate"/, "falta volver de paso con «Atrás»");
  assert.match(js, /addEventListener\("hashchange", marcarEntrada\)/, "los enlaces internos tienen que recordar el paso en que estaba");
  assert.match(js, /getElementById\("cw-back2"\)\.addEventListener\("click", \(\) => volverA\(1\)\)/);
});

test("lo básico de SEO local: títulos con «internet», descripciones que no se cortan, una sola dirección de portada", () => {
  for (const p of INDEXABLES) {
    const h = leer(p);
    const titulo = h.match(/<title>([^<]+)<\/title>/)[1];
    assert.match(titulo, /internet/i, `${p}: el título no dice «internet», que es lo que la gente busca`);
    const desc = h.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(desc.length <= 160, `${p}: la descripción tiene ${desc.length} letras y Google la corta pasando las ~160`);
    assert.ok(!/href="index\.html/.test(h), `${p}: enlaza a index.html; la portada es «/» (dos direcciones reparten la fuerza en Google)`);
    assert.match(h, /<html lang="es-EC">/);
  }
  const mapa = leer("sitemap.xml");
  assert.equal((mapa.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length, INDEXABLES.length, "cada página del sitemap lleva su fecha");
  assert.ok(!/<priority>/.test(mapa), "Google ignora priority");
  const bloques = [...leer("index.html").matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const negocio = bloques.find((b) => b["@type"] === "LocalBusiness");
  assert.equal(negocio.alternateName, "INEXT");
  assert.equal(negocio.contactPoint.telephone, "+593969093580");
  assert.ok(negocio.areaServed.every((a) => a["@type"] && a.name), "las zonas van como lugares, no como texto suelto");
  // Vive bajo somosinext.com (otro producto): el nombre del sitio se declara para que Google no muestre otro.
  assert.ok(bloques.some((b) => b["@type"] === "WebSite" && b.name === "INEXT" && b.url === `${DOMINIO}/`));
});

test("las preguntas frecuentes están escritas en la página, no solo en el JavaScript", () => {
  // Google y quien navega sin JavaScript veían una sección vacía.
  const h = leer("index.html");
  const faq = h.match(/<div class="faq" id="faq-list">([\s\S]*?)\n      <\/div>/)[1];
  assert.equal((faq.match(/class="faq-item"/g) || []).length, 7);
  assert.match(faq, /¿Tengo que firmar contrato de permanencia\?/);
  assert.match(faq, /aria-controls="faq-r1"/);
  assert.ok(!/const FAQS/.test(leer("js/site.js")), "los textos no deben quedar repetidos en el script");
});

test("teclado y lectores de pantalla: el foco sigue al paso y cada control dice qué hace", () => {
  const js = leer("js/site.js").replace(/\r\n/g, "\n");
  assert.match(js.match(/function goNext\(errEl\) \{[\s\S]*?\n    \}/)[0], /enfocarPaso\(\)/, "al avanzar, el foco tiene que ir al paso nuevo");
  for (const id of ["cw-step1", "cw-step2", "cw-step3", "cw-done"]) assert.match(leer("index.html"), new RegExp(`id="${id}" tabindex="-1"`));
  assert.match(js, /"Agregar uno: " \+ a\.label/, "los botones + tienen que nombrar su actividad");
  assert.match(js, /btn\.setAttribute\("aria-pressed", String\(btn\.dataset\.uso === s\.uso\)\)/);
  assert.match(leer("index.html"), /id="inx-mapa"[^>]*aria-label="Mapa:/);
  for (const p of PAGINAS) assert.match(leer(p), /<a class="skip-link" href="#contenido">/, `${p} no tiene enlace para saltar al contenido`);
  assert.match(leer("prueba-de-velocidad.html"), /id="reading" aria-live="polite"/, "el resultado de la prueba tiene que anunciarse");
  for (const css of ["css/site.css", "css/speedtest.css"]) {
    assert.match(leer(css), /prefers-reduced-motion:reduce\)\{[^\n]*html\{scroll-behavior:auto\}/, `${css}: sin movimiento suave para quien lo pidió`);
  }
});

test("«Reportar una avería» abre un mensaje de avería, no de ventas", () => {
  const enlace = leer("index.html").match(/<a ([^>]*)>Reportar una avería<\/a>/)[1];
  assert.match(decodeURIComponent(enlace), /reportar una avería en mi servicio/);
  assert.ok(!/js-wa-/.test(enlace), "con esa clase, el script le vuelve a poner el mensaje de planes");
  // Parecía un botón y era solo texto: tocarlo no hacía nada.
  assert.match(leer("index.html"), /<a class="zone zone--all" href="https:\/\/wa\.me\//);
});

test("ninguna página muestra notas internas ni promete lo que la red no hace", () => {
  for (const p of PAGINAS) {
    const visible = leer(p).replace(/<!--[\s\S]*?-->/g, "");
    assert.ok(!/antes de publicar|por definir|tu asesor jurídico|Debe coincidir con/i.test(visible), `${p} muestra una nota interna`);
    // La fibra al hogar sí se reparte (por eso existe el índice de compartición de la página regulatoria).
    // El simulador mostraba ping y pérdida inventados según el plan: no dependen de los megas.
    assert.ok(!/id="stat-(ping|perdida|subida)"/.test(visible), `${p} muestra cifras inventadas`);
    assert.ok(!/cable dedicado|ni se reparte entre los vecinos/i.test(visible), `${p} afirma que la fibra no se comparte`);
  }
});

test("security.txt dice a quién avisar de una falla y no está vencido", () => {
  const t = leer(".well-known/security.txt");
  assert.match(t, /^Contact: https:\/\//m);
  const vence = Date.parse(t.match(/^Expires: (.+)$/m)[1]);
  assert.ok(vence > Date.now(), "security.txt está vencido: renueva la fecha Expires");
});

test("cada css y js local lleva como versión la huella de su contenido", () => {
  // Tres veces en este proyecto el navegador sirvió un CSS o JS viejo porque
  // se editó el archivo y no se subió el ?v=. La versión ahora es el hash del
  // contenido: si cambias el archivo y no corres `npm run versionar`, esto falla.
  for (const p of PAGINAS) {
    for (const [, archivo, version] of leer(p).matchAll(/"\/?((?:css|js)\/[\w.-]+\.(?:css|js))\?v=([\w]+)"/g)) {
      const contenido = readFileSync(join(RAIZ, archivo), "utf8").replace(/\r\n/g, "\n");
      const hash = createHash("sha256").update(contenido).digest("hex").slice(0, 8);
      assert.equal(version, hash, `${p}: ${archivo}?v=${version} está desactualizado; corre npm run versionar`);
    }
  }
});

test("las animaciones nunca esconden contenido sin script y se apagan con «reducir movimiento»", () => {
  const h = leer("index.html");
  assert.match(h, /href="css\/anim\.css\?v=/);
  assert.match(h, /<script src="js\/anim\.js\?v=/);
  assert.ok(!/an-espera/.test(h), "el estado oculto lo pone solo el script: en el HTML dejaría la página en blanco si falla");
  const css = leer("css/anim.css").replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.ok(css.startsWith("@media screen and (prefers-reduced-motion:no-preference){"), "todo el movimiento va dentro de la condición");
  assert.match(leer("js/anim.js"), /if \(quieto\.matches\) return;/);
});
