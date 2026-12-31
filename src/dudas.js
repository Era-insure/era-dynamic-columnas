// «Dudas por resolver»: lo que el sistema hace con una regla provisional mientras el equipo no conteste. Sale de
// datos/preguntas.json, que genera herramientas/generar_preguntas.py. La sugerencia viene elegida, pero sólo cuenta
// como respuesta cuando la persona la acepta o elige otra.
const OTRA = "De otra forma", NO_SE = "No lo sé";
const GRUPOS = [
  ["alta", "Cambian cifras o conteos"],
  ["media", "Cambian el trabajo diario"],
  ["baja", "Catálogos y captura"]
];

export function crearDudas({ $, el, enLaMarcada, preguntas, columnas, irA, llevarA, avisar, alCambiar, alContestar }) {
  const lista = preguntas?.preguntas || [];
  const estado = Object.fromEntries(lista.map(p => [p.clave, { decision: "", preguntarA: "", comentario: "", revisada: false }]));
  const numero = p => p.clave.split("-")[1];   // DUDA-05 se enseña como «Duda 05»
  const idDe = clave => clave.toLowerCase();
  const sugerida = p => p.opciones.find(o => o.sugerida).texto;
  const contestada = p => estado[p.clave].revisada;
  // «De otra forma» y las opciones que dicen «abajo escribo…» no se pueden aplicar sin el comentario. La respuesta se guarda y se puede enviar, pero se reclama
  const llevaDetalle = (p, valor) => valor === OTRA || !!p.opciones.find(o => o.texto === valor)?.pideComentario;
  const pideDetalle = p => contestada(p) && llevaDetalle(p, estado[p.clave].decision) && !estado[p.clave].comentario.trim();
  const resuelta = p => contestada(p) && estado[p.clave].decision !== NO_SE && !pideDetalle(p);   // «No lo sé» es una respuesta, pero la duda sigue abierta
  const primero = lista.filter(p => p.importancia === "alta");   // con éstas basta para una sesión; las demás esperan cerradas
  const faltan = de => de.filter(p => !contestada(p)).length;
  const conteo = () => ({ total: lista.length, contestadas: lista.length - faltan(lista), faltan: faltan(lista), faltanPrimero: faltan(primero) });

  function recuperar(previo) {
    for (const p of lista) {
      const antes = previo?.[p.clave];
      if (!antes) continue;
      estado[p.clave] = { ...estado[p.clave], ...antes };
      // Si la opción ya no existe, porque la pregunta cambió, hay que volver a contestarla; el comentario se queda
      if (antes.decision && ![...p.opciones.map(o => o.texto), OTRA, NO_SE].includes(antes.decision)) Object.assign(estado[p.clave], { decision: "", revisada: false });
    }
  }

  const respuestas = () => lista.map(p => {
    const st = estado[p.clave];
    return { clave: p.clave, hoja: "Dudas por resolver", letra: numero(p), titulo: p.pregunta, decision: st.decision, sugerencia: sugerida(p),
      coincideConSugerencia: st.decision === sugerida(p), revisada: st.revisada, preguntarA: st.decision === NO_SE ? st.preguntarA.trim() : "", comentario: st.comentario.trim() };
  });

  /* ---------- una duda ---------- */
  function tarjeta(p) {
    const st = estado[p.clave], id = idDe(p.clave);
    const opcion = (valor, texto, notas = [], dentro = null) => el("label", { class: "opcion" },
      el("input", { type: "radio", name: id, value: valor, onclick: () => contestar(valor), onkeydown: enLaMarcada(() => contestar(valor)) }),
      el("span", {}, texto), notas.map(n => el("small", {}, n)), dentro);
    const quien = el("input", { type: "text", class: "a-quien", maxlength: 120, "aria-label": `A quién preguntarle: ${p.pregunta}`, placeholder: "Nombre o área",
      oninput: e => { st.preguntarA = e.target.value; alCambiar(); } });
    const comentario = el("textarea", { rows: 2, maxlength: 1000, id: id + "-comentario", "aria-label": `Comentario: ${p.pregunta}`,
      "aria-describedby": id + "-falta", oninput: e => { const pedia = pideDetalle(p); st.comentario = e.target.value; alCambiar(); if (pedia !== pideDetalle(p)) { refrescar(); alContestar(); } } });
    const aviso = el("p", { class: "pide-comentario", id: id + "-falta" });
    const cajaComentario = el("div", { class: "comentario" }, aviso, comentario);
    const estadoTexto = el("span", { class: "estado", id: id + "-estado" });
    const btnAceptar = el("button", { type: "button", class: "btn-confirmar", onclick: () => contestar(sugerida(p)) }, "Aceptar sugerencia");
    const btnComentar = el("button", { type: "button", class: "btn-enlace", "aria-expanded": "false", "aria-controls": id + "-comentario",
      onclick: () => { cajaComentario.hidden = !cajaComentario.hidden; btnComentar.setAttribute("aria-expanded", String(!cajaComentario.hidden)); if (!cajaComentario.hidden) comentario.focus(); } }, "Comentario");
    const btnQuitar = el("button", { type: "button", class: "btn-enlace quitar", "aria-label": "Quitar mi respuesta", onclick: () => { Object.assign(st, { decision: "", revisada: false }); cambio(); marcado().focus({ preventScroll: true }); } }, "Quitar");
    const radios = el("div", { class: "opciones", role: "radiogroup", "aria-label": p.pregunta, "aria-describedby": id + "-estado" },
      p.opciones.map(o => opcion(o.texto, o.texto, [o.sugerida && "Sugerida", o.hoy && "Así está hoy"].filter(Boolean))),
      opcion(OTRA, OTRA), opcion(NO_SE, "No lo sé, pregúntale a…", [], quien));
    const marcado = () => radios.querySelector("input:checked");
    comentario.value = st.comentario; quien.value = st.preguntarA;

    // Cambia lo que ya está en la página en lugar de volver a dibujarlo: nada se mueve debajo del cursor ni se pierde el teclado
    function refrescar() {
      for (const r of radios.querySelectorAll("input[type=radio]")) r.checked = r.value === (st.decision || sugerida(p));
      articulo.classList.toggle("contestada", st.revisada);
      estadoTexto.textContent = !st.revisada ? "Por contestar" : st.decision === NO_SE ? "Falta preguntar" : pideDetalle(p) ? "Falta tu comentario" : "Contestada";
      btnAceptar.classList.toggle("invisible", st.revisada);
      btnQuitar.classList.toggle("invisible", !st.revisada);
      quien.classList.toggle("invisible", st.decision !== NO_SE);
      estadoTexto.classList.toggle("invisible", !st.revisada);
      estadoTexto.classList.toggle("falta", st.revisada && !resuelta(p));
      aviso.textContent = st.decision === OTRA ? "Escribe cómo es, para que se pueda aplicar." : "Escribe aquí lo que dice la opción que elegiste. Sin eso no se puede aplicar.";
      aviso.hidden = !pideDetalle(p);
      comentario.setAttribute("aria-invalid", String(pideDetalle(p)));
    }
    function cambio() { refrescar(); pintarAvance(); alCambiar(); alContestar(); }
    function contestar(valor) {
      const antes = st.decision, faltaban = faltan(primero);
      Object.assign(st, { decision: valor, revisada: true });
      if (llevaDetalle(p, valor)) { cajaComentario.hidden = false; btnComentar.setAttribute("aria-expanded", "true"); }
      cambio();
      if (faltaban && !faltan(primero)) avisar(`Contestaste las ${primero.length} que cambian cifras o conteos. Puedes enviarlas ya y seguir otro día con las demás.`);
      if (valor === antes) return;
      // Con el ratón se pasa a escribir; con el teclado, el foco se queda en la opción para poder seguir con las flechas
      if (!marcado().matches(":focus-visible") && valor === NO_SE) quien.focus();
      else if (!marcado().matches(":focus-visible") && llevaDetalle(p, valor)) comentario.focus();
      else marcado().focus({ preventScroll: true });
    }

    const articulo = el("article", { class: "duda", id },
      el("div", { class: "letra" }, el("span", {}, "Duda "), numero(p)),
      el("div", { class: "duda-que" },
        el("h4", {}, p.pregunta),
        el("dl", {},
          el("dt", {}, "Por qué importa"), el("dd", {}, p.porQue + "."),
          el("dt", {}, "Afecta"), el("dd", {}, p.afecta + "."),
          el("dt", {}, "Mientras no contestes"), el("dd", {}, p.hoy + "."),
          p.columnas.length ? [el("dt", {}, p.columnas.length === 1 ? "Columna" : "Columnas"), el("dd", {}, p.columnas.map(c =>
            el("button", { type: "button", class: "btn-enlace", onclick: () => irA(columnas[c].hojaId, c) }, `${columnas[c].titulo} (${columnas[c].hoja}, ${columnas[c].letra})`)))] : null)),
      el("div", { class: "duda-respuesta" }, radios,
        el("div", { class: "fila-acciones" }, el("div", { class: "aceptar" }, btnAceptar, estadoTexto), btnComentar, btnQuitar), cajaComentario));
    cajaComentario.hidden = !st.comentario && !llevaDetalle(p, st.decision);
    btnComentar.setAttribute("aria-expanded", String(!cajaComentario.hidden));
    refrescar();
    return articulo;
  }

  function pintarAvance() {
    const c = conteo();
    $("avanceDudas").textContent = `${c.contestadas} de ${c.total}`;
    for (const chip of document.querySelectorAll("[data-duda]")) {
      const p = lista.find(x => x.clave === chip.dataset.duda);
      chip.classList.toggle("hecha", contestada(p));
      chip.setAttribute("aria-label", `Duda ${numero(p)}, ${contestada(p) ? "contestada" : "por contestar"}: ${p.pregunta}`);
    }
    for (const [importancia] of GRUPOS) {
      const suyas = lista.filter(p => p.importancia === importancia), n = document.querySelector(`[data-grupo=${importancia}]`);
      if (n) n.textContent = faltan(suyas) ? `Faltan ${faltan(suyas)} de ${suyas.length}` : `Las ${suyas.length} contestadas`;
    }
  }

  function pintar() {
    if (!preguntas) { $("listaDudas").replaceChildren(el("p", { class: "vacio" }, "No se pudieron abrir las dudas. Vuelve a cargar la página; lo que ya contestaste sigue guardado.")); $("avanceDudas").textContent = ""; return; }
    if (!lista.length) { $("listaDudas").replaceChildren(el("p", { class: "vacio" }, "No hay dudas abiertas.")); $("avanceDudas").textContent = ""; return; }
    $("listaDudas").replaceChildren(...GRUPOS.map(([importancia, titulo]) => {
      const suyas = lista.filter(p => p.importancia === importancia);
      return suyas.length ? el("details", { class: "grupo grupo-dudas", open: importancia === "alta" || !faltan(primero) || suyas.some(contestada) },
        el("summary", { class: "grupo-cabeza" }, el("h3", {}, titulo), el("span", { class: "nota", "data-grupo": importancia })),
        el("div", { class: "celdas" }, suyas.map(p => el("button", { type: "button", class: "celda celda-duda", title: p.pregunta, "data-duda": p.clave, onclick: () => ir(p.clave) }, numero(p)))),
        suyas.map(tarjeta)) : null;
    }).filter(Boolean));
    pintarAvance();
  }

  const ir = clave => { const n = $(idDe(clave)); n.closest("details").open = true; llevarA(n); };

  return { estado, recuperar, respuestas, conteo, resuelta, pintar, ir, deColumna: c => lista.filter(p => p.columnas.includes(c)), sinDetalle: () => lista.filter(pideDetalle).map(p => p.pregunta) };
}
