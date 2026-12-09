// Formulario de columnas de Dynamic: carga las columnas, guarda el avance en este navegador y envía las
// respuestas al flujo DYN_ColumnasGuardar con el token de Microsoft Entra ID de la persona.
// Vista de prueba sin inicio de sesión: agregar ?demo=1 a la dirección (no envía nada).
import config from "../config/config.js";
import { crearAutenticacion } from "./auth.js";

const $ = id => document.getElementById(id);
const DEMO = new URLSearchParams(location.search).has("demo");
let datos, sesion, auth;
let estado = {};          // clave -> { decision, comentario, revisada }
let hojaActiva = "SIN";
let enviando = false;

const claveAlmacen = () => `dyn-columnas-${config.version}-${sesion?.oid || "demo"}`;
function guardarLocal() {
  try { localStorage.setItem(claveAlmacen(), JSON.stringify({ estado, comentario: $("comentarioGeneral").value })); } catch { /* sin almacenamiento */ }
}
function leerLocal() {
  try { return JSON.parse(localStorage.getItem(claveAlmacen()) || "null"); } catch { return null; }
}

const todas = () => datos.hojas.flatMap(h => h.grupos.flatMap(g => g.columnas.map(c => ({ ...c, hoja: h.nombre, hojaId: h.id }))));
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

function iniciarEstado() {
  for (const c of todas()) estado[c.clave] = { decision: c.sugerencia, comentario: "", revisada: false };
  const previo = leerLocal();
  if (previo?.estado) for (const [k, v] of Object.entries(previo.estado)) if (estado[k]) estado[k] = { ...estado[k], ...v };
  if (previo?.comentario) $("comentarioGeneral").value = previo.comentario;
}

function pintarLeyenda() {
  const dl = $("leyenda");
  dl.replaceChildren(...datos.opciones.flatMap(o => [el("dt", { class: "op-" + slug(o.valor) }, o.valor), el("dd", {}, o.ayuda)]));
}
const slug = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "-");

function pintarPestanas() {
  const tabs = datos.hojas.map(h => {
    const cols = h.grupos.flatMap(g => g.columnas);
    return el("button", { type: "button", role: "tab", "aria-selected": String(h.id === hojaActiva), class: "pestana",
      onclick: () => { hojaActiva = h.id; pintarTodo(); } }, `${h.nombre} `, el("span", { class: "chip" }, `${revisadas(cols)}/${cols.length}`));
  });
  for (const p of datos.pendientes) tabs.push(el("button", { type: "button", role: "tab", "aria-selected": String(hojaActiva === "PEND"), class: "pestana pendiente",
    onclick: () => { hojaActiva = "PEND"; pintarTodo(); } }, p.nombre, el("span", { class: "chip gris" }, "pronto")));
  $("pestanas").replaceChildren(...tabs);
}

function filaColumna(c) {
  const st = estado[c.clave];
  const nombre = "d-" + c.clave;
  const opciones = el("div", { class: "opciones", role: "radiogroup", "aria-label": `Decisión para ${c.titulo}` },
    datos.opciones.map(o => {
      const id = `${nombre}-${slug(o.valor)}`;
      const input = el("input", { type: "radio", name: nombre, id, value: o.valor, checked: st.decision === o.valor,
        onchange: () => { st.decision = o.valor; st.revisada = true; guardarLocal(); refrescarFila(c); actualizarConteos(); } });
      return el("label", { for: id, class: "opcion op-" + slug(o.valor), title: o.ayuda }, input, el("span", {}, o.valor));
    }));
  const coincide = st.decision === c.sugerencia;
  const sugerencia = el("p", { class: "sugerencia" }, "Sugerencia: ", el("strong", {}, c.sugerencia),
    c.fuente ? ` · ${c.fuente}` : " · sin evidencia en las sesiones; decide tú");
  const comentario = el("textarea", { rows: 2, maxlength: 1000, placeholder: "Tu comentario sobre esta columna", "aria-label": `Comentario sobre ${c.titulo}`,
    oninput: e => { st.comentario = e.target.value; guardarLocal(); } });
  comentario.value = st.comentario || "";
  const cajaComentario = el("div", { class: "comentario", hidden: !st.comentario }, comentario);
  const btnComentario = el("button", { type: "button", class: "btn-texto", onclick: () => { cajaComentario.hidden = !cajaComentario.hidden; if (!cajaComentario.hidden) comentario.focus(); } },
    st.comentario ? "Ver comentario" : "Agregar comentario");
  const estadoTxt = st.revisada ? (coincide ? "Revisada · igual a la sugerencia" : "Revisada · cambiaste la sugerencia") : "Por revisar";
  return el("article", { class: `columna ${st.revisada ? "revisada" : ""} ${st.revisada && !coincide ? "cambiada" : ""}`, id: "fila-" + c.clave },
    el("div", { class: "columna-cabeza" },
      el("span", { class: "letra", title: `Columna ${c.letra} del BDX` }, c.letra),
      el("div", { class: "columna-titulo" }, el("h4", {}, c.titulo), el("p", {}, c.explicacion)),
      el("span", { class: "estado" }, estadoTxt)),
    opciones, sugerencia, el("div", { class: "columna-pie" }, btnComentario), cajaComentario);
}

function refrescarFila(c) {
  const vieja = $("fila-" + c.clave);
  if (vieja) vieja.replaceWith(filaColumna(c));
}

function pintarGrupos() {
  const cont = $("grupos");
  if (hojaActiva === "PEND") {
    cont.replaceChildren(el("section", { class: "tarjeta centro" }, el("h3", {}, datos.pendientes[0].nombre), el("p", {}, datos.pendientes[0].descripcion)));
    return;
  }
  const hoja = datos.hojas.find(h => h.id === hojaActiva);
  const texto = $("buscar").value.trim().toLowerCase();
  const soloPend = $("soloPendientes").checked;
  const bloques = [el("p", { class: "nota hoja-desc" }, hoja.descripcion)];
  for (const g of hoja.grupos) {
    const cols = g.columnas.map(c => ({ ...c, hoja: hoja.nombre }))
      .filter(c => !texto || `${c.letra} ${c.titulo} ${c.explicacion}`.toLowerCase().includes(texto))
      .filter(c => !soloPend || !estado[c.clave].revisada);
    if (!cols.length) continue;
    const pendientes = g.columnas.filter(c => !estado[c.clave].revisada);
    const btnAceptar = el("button", { type: "button", class: "btn-secundario", disabled: !pendientes.length,
      onclick: () => { for (const c of pendientes) { estado[c.clave].decision = c.sugerencia; estado[c.clave].revisada = true; } guardarLocal(); pintarTodo(); } },
      pendientes.length ? `Aceptar sugerencias (${pendientes.length})` : "Grupo revisado");
    bloques.push(el("section", { class: "tarjeta grupo" },
      el("div", { class: "grupo-cabeza" },
        el("div", {}, el("h3", {}, g.nombre), el("p", { class: "nota" }, `${revisadas(g.columnas)} de ${g.columnas.length} revisadas`)),
        btnAceptar),
      cols.map(filaColumna)));
  }
  if (bloques.length === 1) bloques.push(el("section", { class: "tarjeta centro" }, el("p", {}, "No hay columnas con ese filtro.")));
  cont.replaceChildren(...bloques);
}

function actualizarConteos() {
  const lista = todas();
  const r = revisadas(lista);
  const pct = Math.round(100 * r / lista.length);
  $("cuentaRevisadas").textContent = r;
  $("cuentaTotal").textContent = lista.length;
  $("barra").setAttribute("aria-valuenow", pct);
  $("barraRelleno").style.width = pct + "%";
  $("pieTexto").textContent = `${r} de ${lista.length} revisadas (${pct} %)`;
  pintarPestanas();
}

function pintarTodo() { pintarGrupos(); actualizarConteos(); }

function mensaje(texto, tipo = "") { const m = $("mensaje"); m.textContent = texto; m.className = "mensaje " + tipo; }

async function enviar() {
  if (enviando) return;
  const lista = todas();
  const faltan = lista.length - revisadas(lista);
  if (faltan && !confirm(`Faltan ${faltan} columnas por revisar. Las que no revisaste se envían con la sugerencia marcada como «por revisar». ¿Enviar de todos modos?`)) return;
  const cuerpo = {
    formulario: config.formulario,
    versionApp: config.version,
    comentarioGeneral: $("comentarioGeneral").value.trim(),
    avance: { revisadas: lista.length - faltan, total: lista.length },
    respuestas: lista.map(c => {
      const st = estado[c.clave];
      return { hoja: c.hoja, letra: c.letra, titulo: c.titulo, decision: st.decision, sugerencia: c.sugerencia,
        coincideConSugerencia: st.decision === c.sugerencia, revisada: st.revisada, comentario: st.comentario || "" };
    })
  };
  if (DEMO) { mensaje("Vista de prueba: no se envió nada.", "ok"); return; }
  enviando = true; $("btnEnviar").disabled = true; mensaje("Enviando…");
  try {
    const token = await auth.obtenerToken();
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), config.flujo.tiempoLimiteMs);
    const r = await fetch(config.flujo.guardar, { method: "POST", signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(cuerpo) });
    clearTimeout(t);
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) mensaje(`¡Listo! Tus respuestas se guardaron (${j.recibido}). Puedes volver a enviar si cambias algo.`, "ok");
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
  datos = await (await fetch("datos/columnas.json", { cache: "no-store" })).json();
  if (DEMO) {
    sesion = { nombre: "Vista de prueba", oid: "demo" };
    $("aviso-demo").hidden = false;
  } else {
    auth = crearAutenticacion(config);
    sesion = await auth.iniciar();
    if (!sesion) {
      $("cargando").hidden = true; $("entrar").hidden = false;
      $("btnEntrar").addEventListener("click", () => auth.iniciarSesion());
      return;
    }
    $("sesion").hidden = false;
    $("usuario").textContent = sesion.nombre;
    $("btnSalir").addEventListener("click", () => auth.cerrarSesion());
  }
  const corto = (sesion.nombre || "").split(" ")[0];
  $("nombreCorto").textContent = corto && !DEMO ? `, ${corto}` : "";
  iniciarEstado();
  pintarLeyenda();
  $("buscar").addEventListener("input", pintarGrupos);
  $("soloPendientes").addEventListener("change", pintarGrupos);
  $("comentarioGeneral").addEventListener("input", guardarLocal);
  $("btnEnviar").addEventListener("click", enviar);
  $("cargando").hidden = true; $("formulario").hidden = false; $("pie").hidden = false;
  pintarTodo();
}

iniciar().catch(e => {
  $("cargando").replaceChildren(el("p", {}, "No se pudo abrir el formulario. Vuelve a cargar la página."));
  console.error(e);
});
