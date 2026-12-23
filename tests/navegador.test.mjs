// Abre las páginas en un Chrome o Edge de verdad y mide lo que el HTML solo no dice.
// Nace de un error publicado: un botón nuevo empujó el menú de la prueba de velocidad
// fuera de la pantalla del celular, y ninguna prueba de texto podía verlo.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const NAVEGADOR = [
  process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((r) => r && existsSync(r));
const saltar = NAVEGADOR ? false : "no hay Chrome ni Edge en este equipo";
const PUERTO = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://localhost:${PUERTO}`;
const PAGINAS = ["/", "/prueba-de-velocidad.html", "/informacion-regulatoria.html", "/no-existe"];

let servidor, nav, ws, perfil, turno = 0;
const espera = new Map();
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const cdp = (method, params = {}) => new Promise((ok) => {
  const id = ++turno; espera.set(id, ok); ws.send(JSON.stringify({ id, method, params }));
});
async function evaluar(expression) {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description);
  return r.result.value;
}
async function abrir(ruta, ancho) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: ancho, height: 812, deviceScaleFactor: 1, mobile: ancho < 700 });
  await cdp("Page.navigate", { url: "about:blank" });
  await cdp("Page.navigate", { url: BASE + ruta });
  for (let i = 0; i < 60; i++) {
    if (await evaluar(`location.href.startsWith("${BASE}") && document.readyState === "complete"`)) break;
    await pausa(50);
  }
  await evaluar("document.fonts.ready.then(() => true)");
}

test("en CI siempre hay navegador: estas pruebas no se pueden saltar en silencio", () => {
  if (process.env.CI) assert.ok(NAVEGADOR, "instala Chrome en el flujo de GitHub");
});

before(async () => {
  if (saltar) return;
  servidor = spawn(process.execPath, [join(RAIZ, "scripts/servir.mjs")], { env: { ...process.env, PUERTO }, stdio: "ignore" });
  perfil = mkdtempSync(join(tmpdir(), "inext-nav-"));
  nav = spawn(NAVEGADOR, ["--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${perfil}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const puertoCdp = await new Promise((ok, mal) => {
    let t = ""; const tope = setTimeout(() => mal(new Error("el navegador no arrancó")), 30000);
    nav.stderr.on("data", (d) => { t += d; const m = t.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(tope); ok(m[1]); } });
  });
  let hoja;
  for (let i = 0; i < 50 && !hoja; i++) {
    hoja = (await (await fetch(`http://127.0.0.1:${puertoCdp}/json`)).json()).find((x) => x.type === "page");
    if (!hoja) await pausa(100);
  }
  ws = new WebSocket(hoja.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (espera.has(d.id)) { espera.get(d.id)(d.result ?? {}); espera.delete(d.id); } };
  await cdp("Page.enable");
  for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await pausa(100); } }
});
after(async () => {
  ws?.close(); servidor?.kill();
  if (nav) { const fin = new Promise((r) => nav.once("exit", r)); nav.kill(); await fin; }
  if (perfil) try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows suelta los archivos tarde */ }
});

test("ninguna página se sale de la pantalla y todo el encabezado se puede tocar", { skip: saltar }, async () => {
  const fallas = [];
  for (const ancho of [320, 375, 768, 1024, 1440]) for (const ruta of PAGINAS) {
    await abrir(ruta, ancho);
    const m = await evaluar(`({
      real: Math.max(innerWidth, document.documentElement.scrollWidth),
      fuera: [...document.querySelectorAll(".nav__inner a, .nav__inner button")].filter((e) => e.offsetParent && e.getBoundingClientRect().right > ${ancho}).map((e) => e.textContent.trim() || e.getAttribute("aria-label")),
      enlaces: !!document.querySelector(".nav__links")?.offsetParent, boton: !!document.querySelector(".nav__toggle")?.offsetParent,
    })`);
    if (m.real > ancho) fallas.push(`${ruta} a ${ancho}px mide ${m.real}px`);
    if (m.fuera.length) fallas.push(`${ruta} a ${ancho}px deja fuera: ${m.fuera.join(", ")}`);
    if (ruta !== "/no-existe" && m.enlaces === m.boton) fallas.push(`${ruta} a ${ancho}px: tiene que verse el menú o su botón, uno de los dos`);
  }
  assert.deepEqual(fallas, []);
});

test("en celular los textos no se aplastan ni se parten en columnas", { skip: saltar }, async () => {
  await abrir("/", 375);
  const altos = await evaluar(`[...document.querySelectorAll(".activity-label")].map((e) => e.getBoundingClientRect().height)`);
  assert.equal(altos.length, 6);
  assert.ok(Math.max(...altos) <= 60, `un nombre del simulador ocupa ${Math.max(...altos)}px: más de dos líneas`);
  await abrir("/informacion-regulatoria.html", 375);
  assert.ok(await evaluar(`[...document.querySelectorAll(".legal__list li")].every((e) => !getComputedStyle(e).display.includes("flex"))`),
    "con flex, cada <b> de la frase se vuelve una columna");
});

test("ningún texto mide menos de 12 px (salvo la etiqueta del logo)", { skip: saltar }, async () => {
  const chicos = [];
  for (const ruta of PAGINAS) {
    await abrir(ruta, 375);
    chicos.push(...await evaluar(`[...document.querySelectorAll("body *")].filter((e) => e.offsetParent && !e.closest("svg,.foot__tag")
      && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12)
      .map((e) => "${ruta} " + (e.className || e.tagName) + " " + getComputedStyle(e).fontSize)`));
  }
  assert.deepEqual([...new Set(chicos)], []);
});

test("la calculadora de consumo suma lo que se toca, lo manda por WhatsApp y se reinicia", { skip: saltar }, async () => {
  await abrir("/", 320);
  const r = await evaluar(`(() => {
    const q = (s) => document.querySelector(s);
    const leer = () => ({ frase: q("#consumo-frase").textContent, wa: decodeURIComponent(q("#consumo-wa").href) });
    q('.uso[data-id="k4"] [data-inc]').click();
    q('.uso[data-id="video"]').click();
    const lleno = leer();
    const chicos = [...document.querySelectorAll("#velocidad button, #velocidad .btn")].filter((b) => Math.min(b.offsetWidth, b.offsetHeight) < 44).length;
    const afuera = [...document.querySelectorAll("#velocidad *")].filter((e) => e.getBoundingClientRect().right > 320.5).length;
    q("#consumo-reiniciar").click();
    return { lleno, chicos, afuera, vacio: leer() };
  })()`);
  // 25 + 2,5 = 27,5; con 30 % son 35,75 y se redondea a 40.
  assert.match(r.lleno.frase, /27,5\smegas.*40\smegas/);
  assert.match(r.lleno.wa, /Videollamadas de trabajo: 1[\s\S]*TV en 4K \(la más nítida\): 1[\s\S]*40 Mbps/);
  assert.equal(r.chicos, 0, "hay botones de menos de 44 px");
  assert.equal(r.afuera, 0, "algo se sale de la pantalla de 320 px");
  assert.ok(!/Mbps/.test(r.vacio.wa), "al reiniciar, el mensaje vuelve al genérico");
});
