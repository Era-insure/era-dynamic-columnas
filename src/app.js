// Formulario de Dynamic: primero las dudas por resolver (dudas.js) y después, aparte, las reglas del sistema de operación
// (hoja VAL, con sus propias opciones) y las columnas. Guarda el avance en este navegador y envía lo que se lleve al flujo
// DYN_ColumnasGuardar con el token de Microsoft Entra ID de la persona.
// Vista de prueba sin inicio de sesión: agregar ?demo=1 a la dirección (no envía nada).
import config from "../config/config.js?v=1.4.0";
import { crearAutenticacion } from "./auth.js?v=1.4.0";
import { crearDudas } from "./dudas.js?v=1.4.0";

const $ = id => document.getElementById(id);
const DEMO = new URLSearchParams(location.search).has("demo");
let datos, sesion, auth, dudas;
let estado = {};          // clave -> { decision, comentario, revisada }
let hojaActiva = null;     // la primera hoja del archivo (las reglas del sistema)
let enviando = false;
let enviadas = {};         // clave -> lo último que se envió de ella, para saber qué falta por enviar

const slug = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "-");
const claveAlmacen = () => `dyn-columnas-v1-${sesion?.oid || "demo"}`;
function guardarLocal() {
  try { localStorage.setItem(claveAlmacen(), JSON.stringify({ estado, comentario: $("comentarioGeneral").value, dudas: dudas.estado, enviadas })); } catch { /* sin almacenamiento */ }
}
function leerLocal() {
  try { return JSON.parse(localStorage.getItem(claveAlmacen()) || "null"); } catch { return null; }
}

const todas = () => datos.hojas.flatMap(h => h.grupos.flatMap(g => g.columnas.map(c => ({ ...c, hoja: h.nombre, hojaId: h.id }))));
// Cada hoja puede traer sus propias opciones (la de reglas: De acuerdo, Ajustar, No aplica); si no, usa las generales
const opcionesDe = hojaId => datos.hojas.find(h => h.id === hojaId)?.opciones || datos.opciones;
const todasLasOpciones = () => [...new Map([...datos.hojas.flatMap(h => h.opciones || []), ...datos.opciones].map(o => [o.valor, o])).values()];
const pideComentario = (st) => st.decision === "Ajustar" && !st.comentario?.trim();
const revisadas = lista => lista.filter(c => estado[c.clave]?.revisada).length;

function el(etiqueta, attrs = {}, ...hijos) {
  const n = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const h of hijos.flat()) if (h != null) n.append(h instanceof Node ? h : document.createTextNode(String(h)));
  return n;
}

// La barra espaciadora no avisa sobre una opción que ya está marcada, y la sugerencia lo está: aquí sí cuenta, como el clic
const enLaMarcada = hacer => e => { if (e.key === " " && e.target.checked) { e.preventDefault(); hacer(); } };

function iniciarEstado() {
  for (const c of todas()) estado[c.clave] = { decision: c.sugerencia, comentario: "", revisada: false };
  const previo = leerLocal();
  if (previo?.estado) for (const [k, v] of Object.entries(previo.estado)) if (estado[k]) estado[k] = { ...estado[k], ...v };
  if (previo?.comentario) $("comentarioGeneral").value = previo.comentario;
  dudas.recuperar(previo?.dudas);
  enviadas = previo?.enviadas || {};
}

function decidir(c, valor) {
  const st = estado[c.clave];
  st.decision = valor; st.revisada = true;
  guardarLocal();
  const fila = $("fila-" + c.clave);
  if (fila) {
    const nueva = filaColumna(c);
    fila.replaceWith(nueva);
    if (valor === "Ajustar" && !st.comentario) nueva.querySelector(".comentario textarea")?.focus({ preventScroll: true });
    else nueva.querySelector("input:checked")?.focus({ preventScroll: true });
  }
  actualizarResumen();
}

const conDuda = c => dudas.deColumna(c.clave).some(d => !dudas.resuelta(d));

/* ---------- mapa del BDX: una celda por columna, del color de su decisión ---------- */
function pintarMapa() {
  $("mapaHojas").replaceChildren(...datos.hojas.map(h => {
    const cols = h.grupos.flatMap(g => g.columnas);
    return el("div", { class: "mapa-hoja" },
      el("p", { class: "mapa-nombre" }, `${h.nombre} `, el("span", {}, `${revisadas(cols)} de ${cols.length}`)),
      el("div", { class: "celdas" }, cols.map(c => {
        const st = estado[c.clave];
        return el("button", { type: "button", class: `celda d-${slug(st.decision)} ${st.revisada ? "hecha" : ""} ${conDuda(c) ? "con-duda" : ""}`,
          title: `${c.letra} · ${c.titulo}: ${st.decision}${st.revisada ? "" : " (sugerida, por revisar)"}${conDuda(c) ? ". Tiene una duda abierta" : ""}`,
          "aria-label": `${h.id === "VAL" ? "Punto" : "Columna"} ${c.letra}, ${c.titulo}, ${st.decision}${st.revisada ? ", revisada" : ", por revisar"}${conDuda(c) ? ", tiene una duda abierta" : ""}`,
          onclick: () => irA(h.id, c.clave) }, c.letra);
      })));
  }));
  const opciones = todasLasOpciones();
  const conteo = Object.fromEntries(opciones.map(o => [o.valor, 0]));
  for (const c of todas()) if (estado[c.clave].revisada) conteo[estado[c.clave].decision] = (conteo[estado[c.clave].decision] || 0) + 1;
  $("leyenda").replaceChildren(...opciones.map(o =>
    el("li", { title: o.ayuda }, el("i", { class: `punto d-${slug(o.valor)}` }), `${o.valor} `, el("b", {}, conteo[o.valor]))),
    el("li", {}, el("i", { class: "punto punto-duda" }), "Tiene una duda abierta ", el("b", {}, todas().filter(conDuda).length)));
}

function irA(hojaId, clave) {
  hojaActiva = hojaId;
  $("buscar").value = ""; $("soloPendientes").checked = false;
  pintarCuerpo();
  const fila = $("fila-" + clave);
  if (!fila) return;
  llevarA(fila);
}

// Lleva a una columna o a una duda, la señala un momento y deja ahí el teclado
function llevarA(destino) {
  destino.scrollIntoView({ behavior: movimiento(), block: "center" });
  destino.classList.add("resaltada");
  setTimeout(() => destino.classList.remove("resaltada"), 1600);
  destino.querySelector("input:checked")?.focus({ preventScroll: true });
}
const movimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/* ---------- índice lateral y pestañas ---------- */
function pintarPestanas() {
  const tabs = datos.hojas.map(h => el("button", { type: "button", role: "tab", class: "pestana", "aria-selected": String(h.id === hojaActiva),
    onclick: () => { hojaActiva = h.id; pintarCuerpo(); } }, h.nombre));
  for (const p of datos.pendientes) tabs.push(el("button", { type: "button", role: "tab", class: "pestana", "aria-selected": String(hojaActiva === "PEND"),
    onclick: () => { hojaActiva = "PEND"; pintarCuerpo(); } }, p.nombre));
  $("pestanas").replaceChildren(...tabs);
}

function pintarIndice() {
  const hoja = datos.hojas.find(h => h.id === hojaActiva);
  $("indiceGrupos").replaceChildren(...(hoja ? hoja.grupos.map((g, i) => {
    const r = revisadas(g.columnas), t = g.columnas.length;
    return el("li", { class: r === t ? "completo" : "" },
      el("a", { href: "#grupo-" + i, onclick: e => { e.preventDefault(); $("grupo-" + i)?.scrollIntoView({ behavior: movimiento(), block: "start" }); } },
        el("span", {}, g.nombre), el("small", {}, r === t ? "listo" : `${r}/${t}`)));
  }) : []));
}

/* ---------- filas ---------- */
function filaColumna(c) {
  const st = estado[c.clave];
  const nombre = "d-" + c.clave;
  const coincide = st.decision === c.sugerencia;
  const control = el("div", { class: "segmentado", role: "radiogroup", "aria-label": `Decisión para ${c.titulo}` },
    opcionesDe(c.hojaId).map(o => {
      const id = `${nombre}-${slug(o.valor)}`;
      return el("label", { for: id, class: `seg d-${slug(o.valor)}`, title: o.ayuda },
        el("input", { type: "radio", name: nombre, id, value: o.valor, checked: st.decision === o.valor, onclick: () => decidir(c, o.valor), onkeydown: enLaMarcada(() => decidir(c, o.valor)) }),
        el("span", {}, o.valor));
    }));
  const esRegla = c.hojaId === "VAL";
  const comentario = el("textarea", { rows: 2, maxlength: 1000, placeholder: st.decision === "Ajustar" ? "¿Cómo es en realidad? Por ejemplo, otro plazo, otra área o cuándo aplica" : `Tu comentario sobre ${esRegla ? "este punto" : "esta columna"}`,
    "aria-label": `Comentario sobre ${c.titulo}`,
    oninput: e => { st.comentario = e.target.value; guardarLocal(); pintarPie(); aviso.hidden = !pideComentario(st); } });
  comentario.value = st.comentario || "";
  const caja = el("div", { class: "comentario", hidden: !st.comentario && st.decision !== "Ajustar" }, comentario);
  const aviso = el("p", { class: "pide-comentario", hidden: !pideComentario(st) }, "Escribe qué cambia para que el ajuste se pueda aplicar.");
  const abiertas = dudas.deColumna(c.clave).map(d => el("p", { class: `duda-de-columna ${dudas.resuelta(d) ? "resuelta" : ""}` },
    dudas.resuelta(d) ? "Duda contestada: " : "Tiene una duda abierta: ",
    el("button", { type: "button", class: "btn-enlace", onclick: () => dudas.ir(d.clave) }, d.pregunta)));
  const acciones = el("div", { class: "fila-acciones" },
    st.revisada ? null : el("button", { type: "button", class: "btn-confirmar", onclick: () => decidir(c, st.decision) }, "Confirmar sugerencia"),
    el("button", { type: "button", class: "btn-enlace", onclick: e => { caja.hidden = !caja.hidden; if (!caja.hidden) comentario.focus(); e.target.textContent = caja.hidden ? "Agregar comentario" : "Ocultar comentario"; } },
      !caja.hidden ? "Ocultar comentario" : st.comentario ? "Ver comentario" : "Agregar comentario"));
  const estadoTxt = !st.revisada ? "Por revisar" : coincide ? "Revisada" : "Cambiaste la sugerencia";
  return el("article", { class: `fila ${st.revisada ? "revisada" : ""} ${st.revisada && !coincide ? "cambiada" : ""}`, id: "fila-" + c.clave },
    el("div", { class: "letra", "aria-hidden": "true" }, c.letra),
    el("div", { class: "fila-cuerpo" },
      el("div", { class: "fila-cabeza" },
        el("h3", {}, c.titulo),
        el("span", { class: "estado" }, estadoTxt)),
      el("p", { class: "explicacion" }, c.explicacion),
      control,
      el("p", { class: "fuente" }, `Sugerencia: ${c.sugerencia}. `, c.fuente || "Sin evidencia en las sesiones; decide tú."),
      abiertas, acciones, caja, aviso));
}

const textoAceptar = n => n === 1 ? "Aceptar la sugerencia" : `Aceptar las ${n} sugerencias`;
function aceptar(lista, nombre) {
  for (const c of lista) estado[c.clave].revisada = true;
  guardarLocal(); pintarCuerpo();
  mensaje(`${lista.length === 1 ? "Aceptaste 1 sugerencia" : `Aceptaste ${lista.length} sugerencias`} de «${nombre}». `, "ok");
  const deshacer = el("button", { type: "button", class: "btn-enlace", onclick: () => {
    for (const c of lista) estado[c.clave].revisada = false;
    guardarLocal(); pintarCuerpo(); mensaje("Quedaron otra vez por revisar.");
    $("btnAceptarHoja")?.focus({ preventScroll: true });
  } }, "Deshacer");
  $("mensaje").append(deshacer);
  deshacer.focus({ preventScroll: true });   // el botón que se pulsó ya no está
}

function pintarGrupos() {
  const cont = $("grupos");
  if (hojaActiva === "PEND") {
    cont.replaceChildren(el("section", { class: "vacio" }, el("h2", {}, datos.pendientes[0].nombre), el("p", {}, datos.pendientes[0].descripcion)));
    return;
  }
  const hoja = datos.hojas.find(h => h.id === hojaActiva);
  const texto = $("buscar").value.trim().toLowerCase();
  const soloPend = $("soloPendientes").checked;
  const deLaHoja = hoja.grupos.flatMap(g => g.columnas).filter(c => !estado[c.clave].revisada);
  const bloques = [el("div", { class: "hoja-cabeza" }, el("p", { class: "hoja-desc" }, hoja.descripcion),
    deLaHoja.length ? el("button", { type: "button", class: "btn-grupo", id: "btnAceptarHoja", onclick: () => aceptar(deLaHoja, hoja.nombre) },
      `${textoAceptar(deLaHoja.length)} de «${hoja.nombre}»`) : el("span", { class: "grupo-listo" }, "Todo revisado"))];
  hoja.grupos.forEach((g, i) => {
    const cols = g.columnas.filter(c => !texto || `${c.letra} ${c.titulo} ${c.explicacion}`.toLowerCase().includes(texto))
      .filter(c => !soloPend || !estado[c.clave].revisada);
    if (!cols.length) return;
    const pendientes = g.columnas.filter(c => !estado[c.clave].revisada);
    const aceptar = pendientes.length
      ? el("button", { type: "button", class: "btn-grupo", onclick: () => aceptar(pendientes, g.nombre) },
        textoAceptar(pendientes.length))
      : el("span", { class: "grupo-listo" }, "Grupo revisado");
    bloques.push(el("section", { class: "grupo", id: "grupo-" + i },
      el("header", { class: "grupo-cabeza" }, el("h2", {}, g.nombre), aceptar),
      cols.map(c => filaColumna({ ...c, hoja: hoja.nombre, hojaId: hoja.id }))));
  });
  if (bloques.length === 1) bloques.push(el("section", { class: "vacio" }, el("p", {}, "Nada coincide. Borra la búsqueda o desmarca «Sólo por revisar».")));
  cont.replaceChildren(...bloques);
}

function actualizarResumen() {
  const lista = todas();
  const r = revisadas(lista);
  const pct = Math.round(100 * r / lista.length);
  $("cuentaRevisadas").textContent = r;
  $("cuentaTotal").textContent = lista.length;
  $("barra").setAttribute("aria-valuenow", pct);
  $("barraRelleno").style.transform = `scaleX(${pct / 100})`;
  pintarPie();
  pintarMapa();
  pintarIndice();
}

function pintarPie() {
  const d = dudas.conteo(), n = porEnviar().length;
  $("pieTexto").textContent = !d.faltan ? "Dudas contestadas" : `${d.faltan === 1 ? "Falta 1 duda" : `Faltan ${d.faltan} dudas`}${d.faltanPrimero ? `; ${d.faltanPrimero} ${d.faltanPrimero === 1 ? "cambia" : "cambian"} cifras` : ""}`;
  $("pieSinEnviar").textContent = !n ? (Object.keys(enviadas).length ? "Todo enviado" : "") : n === 1 ? "1 respuesta sin enviar" : `${n} respuestas sin enviar`;
}

/* ---------- envío: lo que se lleve ---------- */
// Lo contestado y lo comentado. Lo que no se ha contestado no se manda: una sugerencia sin aceptar no es una respuesta.
// Si algo ya enviado se quitó, se manda como no contestado para que la anterior deje de valer.
function respuestas() {
  const columnas = todas().map(c => {
    const st = estado[c.clave];
    return { clave: c.clave, hoja: c.hoja, letra: c.letra, titulo: c.titulo, decision: st.decision, sugerencia: c.sugerencia,
      coincideConSugerencia: st.decision === c.sugerencia, revisada: st.revisada, comentario: st.comentario || "" };
  });
  return [...dudas.respuestas(), ...columnas].filter(r => r.revisada || r.comentario || enviadas[r.clave]);
}
const porEnviar = () => {
  const lista = respuestas().filter(r => enviadas[r.clave] !== JSON.stringify(r));
  const general = $("comentarioGeneral").value.trim();
  return general === (enviadas.comentarioGeneral || "") ? lista : [...lista, general];
};

function pintarCuerpo() { pintarPestanas(); pintarGrupos(); actualizarResumen(); }

function mensaje(texto, tipo = "") { const m = $("mensaje"); m.textContent = texto; m.className = "mensaje " + tipo; }

async function enviar() {
  if (enviando) return;
  if (!porEnviar().length) { mensaje(Object.keys(enviadas).length ? "No hay nada nuevo que enviar." : "Todavía no hay respuestas que enviar."); return; }
  const lista = todas();
  const sinDetalle = [...lista.filter(c => pideComentario(estado[c.clave])).map(c => c.titulo), ...dudas.sinDetalle()];
  if (sinDetalle.length && !confirm(`Falta tu comentario en ${sinDetalle.length === 1 ? "una respuesta" : `${sinDetalle.length} respuestas`}: ${sinDetalle.slice(0, 3).join(", ")}${sinDetalle.length > 3 ? " y otras" : ""}. ¿Enviar de todos modos?`)) return;
  const van = respuestas(), d = dudas.conteo();
  const comentarioGeneral = $("comentarioGeneral").value.trim();
  const cuerpo = {
    formulario: config.formulario,
    versionApp: config.version,
    comentarioGeneral,
    avance: { revisadas: revisadas(lista), total: lista.length, dudasContestadas: d.contestadas, dudasTotal: d.total },
    respuestas: van
  };
  const cuantas = van.filter(v => v.revisada).length;
  const texto = cuantas === 1 ? "1 respuesta" : `${cuantas} respuestas`;
  if (DEMO) { mensaje(`Vista de prueba: no se envió nada. Se habrían enviado ${texto}.`, "ok"); return; }
  enviando = true; $("btnEnviar").disabled = true; mensaje("Enviando…");
  try {
    const token = await auth.obtenerToken();
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), config.flujo.tiempoLimiteMs);
    const r = await fetch(config.flujo.guardar, { method: "POST", signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(cuerpo) });
    clearTimeout(t);
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) {
      enviadas = Object.fromEntries(van.map(v => [v.clave, JSON.stringify(v)]));
      if (comentarioGeneral) enviadas.comentarioGeneral = comentarioGeneral;
      guardarLocal(); pintarPie();
      mensaje(`Se guardó tu envío con ${texto}. Puedes seguir y volver a enviar.`, "ok");
    }
    else if (r.status === 401) mensaje("Tu sesión venció. Vuelve a iniciar sesión; tus respuestas siguen aquí.", "error");
    else if (r.status === 403) mensaje("Tu cuenta no está autorizada para este formulario.", "error");
    else mensaje(j.mensaje || `No se pudo enviar (error ${r.status}). Tus respuestas siguen aquí; intenta de nuevo.`, "error");
  } catch (e) {
    mensaje(e?.name === "AbortError" ? "El envío tardó demasiado. Revisa tu conexión e intenta de nuevo." : "No se pudo enviar. Tus respuestas siguen aquí; intenta de nuevo.", "error");
  } finally {
    enviando = false; $("btnEnviar").disabled = false;
  }
}

async function iniciar() {
  const leer = async archivo => { const r = await fetch(`datos/${archivo}?v=${config.version}`, { cache: "no-store" }); if (!r.ok) throw new Error(archivo); return r.json(); };
  // Sin el archivo de dudas, lo demás se puede contestar
  const [columnas, preguntas] = await Promise.all([leer("columnas.json"), leer("preguntas.json").catch(e => { console.error(e); return null; })]);
  datos = columnas;
  dudas = crearDudas({ $, el, enLaMarcada, preguntas, columnas: Object.fromEntries(todas().map(c => [c.clave, c])), irA, llevarA, avisar: texto => mensaje(texto, "ok"),
    alCambiar: () => { guardarLocal(); pintarPie(); pintarMapa(); }, alContestar: pintarGrupos });
  if (DEMO) {
    sesion = { nombre: "", oid: "demo" };
    $("aviso-demo").hidden = false;
  } else {
    auth = crearAutenticacion(config);
    sesion = await auth.iniciar();
    if (!sesion) {
      document.body.classList.add("en-acceso");
      $("cargando").hidden = true; $("entrar").hidden = false;
      $("btnEntrar").addEventListener("click", () => auth.iniciarSesion());
      return;
    }
    $("sesion").hidden = false;
    $("usuario").textContent = sesion.nombre;
    $("btnSalir").addEventListener("click", () => auth.cerrarSesion());
  }
  const corto = (sesion.nombre || "").split(" ")[0];
  $("nombreCorto").textContent = corto ? `, ${corto}` : "";
  hojaActiva = datos.hojas[0].id;
  iniciarEstado();
  $("buscar").addEventListener("input", pintarGrupos);
  $("soloPendientes").addEventListener("change", pintarGrupos);
  $("comentarioGeneral").addEventListener("input", () => { guardarLocal(); pintarPie(); });
  for (const a of document.querySelectorAll("[data-ir]")) a.addEventListener("click", e => {
    e.preventDefault(); $(a.dataset.ir).scrollIntoView({ behavior: movimiento(), block: "start" }); $(a.dataset.ir).focus({ preventScroll: true });
  });
  $("btnEnviar").addEventListener("click", enviar);
  $("cargando").hidden = true; $("formulario").hidden = false; $("pie").hidden = false;
  dudas.pintar();
  pintarCuerpo();
}

iniciar().catch(e => {
  $("cargando").replaceChildren(el("p", {}, "No se pudo abrir el formulario. Vuelve a cargar la página."));
  console.error(e);
});
