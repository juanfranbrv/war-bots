// Pantalla de Fronteras: dibuja el mapa, enseña la partida y deja jugar a una persona.
const COLOR = { rojo: "#c62828", azul: "#1f4fbf", negro: "#222", blanco: "#fafafa" };
const TINTA = { rojo: "#fff", azul: "#fff", negro: "#fff", blanco: "#222" };
const SVG = "http://www.w3.org/2000/svg";
const $ = (s) => document.querySelector(s);

let MAPA = null;        // vecinos, continentes, posiciones
let ESTADO = null;      // último /api/estado
let ultimoTurno = null; // para destacar la fila del jugador cuando empieza su turno
let primeraLinea = null; // primera línea del registro, para animar las nuevas
let sel = null;         // lo que la persona va eligiendo: {clave, desde, hasta, reparto, dados, n}

async function api(camino, datos) {
  const op = datos === undefined ? {} :
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) };
  const r = await fetch(camino, op);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

function el(etiqueta, attrs = {}, padre) {
  const e = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (padre) padre.appendChild(e);
  return e;
}

// ---------- mapa ----------

// Tamaño del círculo según los ejércitos: crece con la raíz cuadrada, entre un mínimo y un máximo.
const R_MIN = 13, R_MAX = 34;
function radio(n) { return Math.min(R_MAX, R_MIN + 3.8 * Math.sqrt(Math.max(0, n - 1))); }

function marca(t) { return document.querySelector(`.marca[data-t="${CSS.escape(t)}"]`); }

async function cargarMapa() {
  MAPA = await api("/api/mapa");
  const capa = $("#capa");
  capa.setAttribute("viewBox", `0 0 ${MAPA.pantalla.ancho} ${MAPA.pantalla.alto}`);
  capa.innerHTML = "";
  const defs = el("defs", {}, capa);
  for (const [id, color] of [["punta", "#ffd400"], ["punta-blanca", "#fff"]]) {
    const m = el("marker", { id, viewBox: "0 0 10 10", refX: 5, refY: 5, markerWidth: 3.2, markerHeight: 3.2, orient: "auto" }, defs);
    el("path", { d: "M0,0 L10,5 L0,10 z", fill: color }, m);
  }
  el("g", { id: "flechas" }, capa);
  for (const [t, [x, y]] of Object.entries(MAPA.pantalla.marcas)) {
    const g = el("g", { class: "marca", "data-t": t, transform: `translate(${x} ${y})` }, capa);
    const cuerpo = el("g", { class: "cuerpo" }, g);
    el("circle", { r: R_MIN + 4, fill: "#999" }, cuerpo);
    el("text", {}, cuerpo).textContent = "";
    el("title", {}, g).textContent = t;
    g.addEventListener("click", () => pulsar(t));
    g.addEventListener("contextmenu", (ev) => { ev.preventDefault(); quitar(t); });
  }
  el("g", { id: "extras" }, capa);
  EFECTOS.preparar($("#lienzo"), capa, MAPA.pantalla.ancho, MAPA.pantalla.alto);
  claveEvento = null;
  antes = null;
}

function pintarMapa(p) {
  for (const g of document.querySelectorAll(".marca")) {
    const t = g.dataset.t;
    const info = p ? p.territorios[t] : null;
    const c = info ? info.dueno : null;
    const r = info ? radio(info.ejercitos) : R_MIN + 4;
    const circulo = g.querySelector("circle");
    circulo.setAttribute("r", r);
    circulo.style.r = `${r}px`;          // así el cambio de tamaño se anima con CSS
    circulo.style.fill = c ? COLOR[c] : "#999";
    const texto = g.querySelector("text");
    texto.style.fill = c ? TINTA[c] : "#fff";
    texto.style.fontSize = `${10 + r * 0.55}px`;
    texto.textContent = info ? info.ejercitos : "";
    g.querySelector("title").textContent = info ? `${t}: ${info.ejercitos} ejércitos de ${c}` : t;
  }
}

function dibujarFlecha(ev, p) {
  const flechas = $("#flechas");
  flechas.innerHTML = "";
  if (!ev || !ev.desde || !ev.hasta || !MAPA.pantalla.marcas[ev.desde]) return;
  const [x1, y1] = MAPA.pantalla.marcas[ev.desde];
  const [x2, y2] = MAPA.pantalla.marcas[ev.hasta];
  const d = Math.hypot(x2 - x1, y2 - y1) || 1;
  const rr = (t) => (p && p.territorios[t] ? radio(p.territorios[t].ejercitos) : R_MIN) + 6;
  const r1 = rr(ev.desde), r2 = rr(ev.hasta) + 6;
  const maniobra = ev.tipo === "maniobra";
  const linea = el("line", {
    class: "flecha" + (maniobra ? " maniobra" : ""),
    "marker-end": `url(#${maniobra ? "punta-blanca" : "punta"})`,
    x1: x1 + (x2 - x1) * r1 / d, y1: y1 + (y2 - y1) * r1 / d,
    x2: x2 - (x2 - x1) * r2 / d, y2: y2 - (y2 - y1) * r2 / d,
  }, flechas);
  if (!maniobra) {  // la flecha de ataque se dibuja de golpe, como un tajo
    const largo = Math.max(1, d - r1 - r2);
    linea.animate([{ strokeDasharray: largo, strokeDashoffset: largo }, { strokeDasharray: largo, strokeDashoffset: 0 }],
      { duration: 220, easing: "ease-out" });
  }
  const g = marca(ev.hasta);
  if (g) { g.classList.remove("destello"); void g.getBBox(); g.classList.add("destello"); }
}

// ---------- animaciones y sonidos ----------

let claveEvento = null;   // null: aún no hemos visto nada (no se anima lo que pasó antes de abrir la página)
let antes = null;         // territorios en el refresco anterior

function nombreDe(p, color) {
  const j = p && p.jugadores.find((x) => x.color === color);
  return j ? j.nombre : color;
}

function procesarEvento(s, p) {
  const ev = s.evento;
  let clave = ev ? JSON.stringify(ev) : "";
  // Dos combates iguales seguidos tienen el mismo evento: los ejércitos sí cambian.
  if (ev && ev.desde && ev.hasta && p && p.territorios[ev.desde])
    clave += `|${p.territorios[ev.desde].ejercitos}|${p.territorios[ev.hasta].ejercitos}`;
  if (clave === claveEvento) return;
  const primera = claveEvento === null;
  claveEvento = clave;
  dibujarFlecha(ev, p);
  if (primera || !ev || s.velocidad === "sin pantalla") return;
  const fondo = (c) => COLOR[c] || "#8a3b12", tinta = (c) => TINTA[c] || "#fff";
  const S = EFECTOS.sonido;
  switch (ev.tipo) {
    case "combate": {
      const defensor = p ? p.territorios[ev.hasta].dueno : "blanco";
      EFECTOS.combate({
        desde: MAPA.pantalla.marcas[ev.desde], hasta: MAPA.pantalla.marcas[ev.hasta],
        atacante: ev.jugador, defensor: defensor === ev.jugador ? "blanco" : defensor,
        da: ev.dados_atacante, dd: ev.dados_defensor, bajasA: ev.bajas_atacante, bajasD: ev.bajas_defensor,
      });
      break;
    }
    case "conquista": S.tocar("conquista"); break;
    case "colocar": S.tocar("colocar"); break;
    case "maniobra": S.tocar("maniobra"); break;
    case "turno":
      S.tocar("turno");
      if (s.velocidad !== "rápida") EFECTOS.cartel(ev.texto, fondo(ev.jugador), tinta(ev.jugador));
      break;
    case "cartas":
      S.tocar("cartas");
      EFECTOS.cartel(`🃏 ${ev.texto}`, fondo(ev.jugador), tinta(ev.jugador), { duracion: 2000 });
      break;
    case "eliminado":
      S.tocar("eliminado");
      EFECTOS.cartel(`☠ ${nombreDe(p, ev.jugador)} queda eliminado`, "#222", "#fff", { grande: true, duracion: 2400 });
      break;
    case "inicio":
      S.tocar("inicio");
      EFECTOS.cartel("¡Empieza la partida!", "#8a3b12", "#fff", { grande: true, duracion: 1600 });
      break;
    case "fallo":
      S.tocar("fallo");
      EFECTOS.temblor();
      break;
    case "fin": {
      const g = ev.resultado && ev.resultado.ganador;
      S.tocar("fin");
      EFECTOS.cartel(g ? `🏆 Gana ${nombreDe(p, g)}` : "Empate", g ? fondo(g) : "#8a3b12", g ? tinta(g) : "#fff",
        { grande: true, duracion: 4500 });
      if (g) EFECTOS.confeti(COLOR[g]);
      break;
    }
  }
}

// Compara el mapa con el refresco anterior: números que suben o bajan y territorios conquistados.
function animarCambios(s, p) {
  if (!p) { antes = null; return; }
  const ahora = p.territorios;
  if (antes && s.velocidad !== "sin pantalla") {
    const cambios = Object.keys(ahora).filter((t) => antes[t] && antes[t].dueno !== ahora[t].dueno).length;
    if (cambios <= 3) {  // si cambian muchos de golpe es una partida nueva: no se anima
      for (const t of Object.keys(ahora)) {
        const a = antes[t], b = ahora[t];
        if (!a || !MAPA.pantalla.marcas[t]) continue;
        const [x, y] = MAPA.pantalla.marcas[t];
        const cuerpo = marca(t) && marca(t).querySelector(".cuerpo");
        if (a.dueno !== b.dueno) {
          EFECTOS.estallido(x, y, COLOR[b.dueno]);
          EFECTOS.latido(cuerpo, 1.45);
        } else if (a.ejercitos !== b.ejercitos) {
          const d = b.ejercitos - a.ejercitos;
          EFECTOS.flotante(x, y - radio(b.ejercitos) - 6, (d > 0 ? "+" : "−") + Math.abs(d), d > 0 ? "sube" : "baja");
          EFECTOS.latido(cuerpo, d > 0 ? 1.3 : 0.8);
        }
      }
    }
  }
  antes = {};
  for (const [t, v] of Object.entries(ahora)) antes[t] = { dueno: v.dueno, ejercitos: v.ejercitos };
}

// ---------- estado ----------

async function refrescar() {
  try {
    ESTADO = await api("/api/estado");
  } catch (e) {
    $("#estado-texto").textContent = "Sin conexión con el juego.";
    return;
  }
  const s = ESTADO, p = s.partida;
  $("#estado-texto").textContent = s.texto + (s.pausa ? " (en pausa)" : "");
  $("#b-empezar").disabled = s.en_marcha;
  $("#b-pausa").disabled = !s.en_marcha;
  $("#b-parar").disabled = !s.en_marcha;
  $("#b-pausa").textContent = s.pausa ? "Seguir" : "Pausa";
  if (document.activeElement !== $("#velocidad") && s.velocidad !== "sin pantalla") $("#velocidad").value = s.velocidad;
  $("#error").hidden = !s.error;
  $("#error").textContent = s.error || "";

  EFECTOS.velocidad(s.velocidad);
  pintarMapa(p);
  procesarEvento(s, p);
  animarCambios(s, p);
  pintarJugadores(p);
  pintarHumano(p);
  pintarResumen(s);
  pintarRegistro(s.registro);
}

let firmaJugadores = "";

function pintarJugadores(p) {
  const tabla = $("#jugadores");
  // Solo se rehace si algo cambia, para que las animaciones de las filas no se corten.
  const firma = p ? JSON.stringify([p.ronda, p.fase, p.turno_de, p.resultado, p.jugadores]) : "";
  if (firma === firmaJugadores) return;
  firmaJugadores = firma;
  tabla.innerHTML = "";
  $("#ronda").textContent = p ? (p.ronda ? `Ronda ${p.ronda} · fase: ${p.fase}` : "Preparación") : "";
  if (!p) return;
  const cab = tabla.insertRow();
  const cabeceras = ["", "Jugador", "Terr.", "Ejér.", "Fallos"];
  if (p.con_cartas) cabeceras.push("Cartas");
  for (const h of cabeceras) {
    const c = cab.insertCell(); c.textContent = h; c.style.fontWeight = 600; if (h && h !== "Jugador") c.className = "num";
  }
  for (const j of p.jugadores) {
    const f = tabla.insertRow();
    if (j.color === p.turno_de && !p.resultado) f.className = "turno";
    if (j.eliminado) f.className = "fuera";
    const ficha = document.createElement("span");
    ficha.className = "ficha"; ficha.style.background = COLOR[j.color];
    f.insertCell().appendChild(ficha);
    f.insertCell().textContent = `${j.nombre}${j.tipo === "persona" ? " 🙂" : ""}`;
    const valores = [j.territorios, j.ejercitos, j.fallos];
    if (p.con_cartas) valores.push(j.cartas);
    for (const v of valores) { const c = f.insertCell(); c.textContent = v; c.className = "num"; }
    if (j.color === p.turno_de && !p.resultado && ultimoTurno !== p.turno_de) {
      f.animate([{ background: "#ffd400" }, { background: "#fff1c9" }], { duration: 700, easing: "ease-out" });
    }
  }
  ultimoTurno = p.turno_de;
  if (p.resultado) {
    const r = p.resultado;
    const nombre = r.ganador ? p.jugadores.find((j) => j.color === r.ganador).nombre : null;
    $("#ronda").textContent = nombre ? `Gana ${nombre} (${r.ganador}) por ${r.motivo}, ronda ${r.rondas}.` :
      `Empate en la ronda ${r.rondas}.`;
  }
}

function pintarRegistro(lineas) {
  const ol = $("#registro");
  const nuevas = lineas.slice(-60).reverse();
  if (nuevas.length && nuevas[0] === primeraLinea && ol.childElementCount === nuevas.length) return;
  ol.innerHTML = "";
  for (const l of nuevas) { const li = document.createElement("li"); li.textContent = l; ol.appendChild(li); }
  ol.reversed = true;
  if (nuevas[0] !== primeraLinea) {
    if (primeraLinea !== null && ol.firstChild) {
      ol.firstChild.animate([{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }],
        { duration: 300, easing: "ease-out" });
    }
    primeraLinea = nuevas[0];
  }
}

function pintarResumen(s) {
  const caja = $("#resumen");
  caja.hidden = !(s.resumen.length && s.partidas_jugadas > 1);
  if (caja.hidden) return;
  let h = `<h2>Resumen de ${s.partidas_jugadas} partidas</h2><table><tr><th>Jugador</th><th>Vict.</th><th>Emp.</th><th>Fallos</th><th>T. medio</th><th>T. máx</th></tr>`;
  for (const f of s.resumen) {
    h += `<tr><td><span class="ficha" style="background:${COLOR[f.color]}"></span> ${escapar(f.nombre)}</td>` +
      `<td>${f.victorias}</td><td>${f.empates}</td><td>${f.fallos}</td>` +
      `<td>${Math.round(f.tiempo_medio * 1000)} ms</td><td>${Math.round(f.tiempo_maximo * 1000)} ms</td></tr>`;
  }
  caja.innerHTML = h + "</table>";
}

function escapar(t) { const d = document.createElement("div"); d.textContent = t; return d.innerHTML; }

// ---------- la persona juega ----------

function preguntaHumana(p) {
  if (!p) return null;
  return p.jugadores.find((j) => j.pregunta) || null;
}

const NOMBRE_CARTA = { infanteria: "infantería", caballeria: "caballería", artilleria: "artillería", comodin: "comodín" };

// Los tríos que se pueden cambiar: 3 iguales, 3 distintas o con comodín (como en motor.py).
function trios(mano) {
  const m = [...mano].sort(), vistos = new Set(), res = [];
  for (let a = 0; a < m.length; a++) for (let b = a + 1; b < m.length; b++) for (let c = b + 1; c < m.length; c++) {
    const t = [m[a], m[b], m[c]], clave = t.join();
    const ok = t.includes("comodin") || new Set(t).size !== 2;
    if (ok && !vistos.has(clave)) { vistos.add(clave); res.push(t); }
  }
  return res;
}

function mio(p, t, color) { return p.territorios[t].dueno === color; }

function hayCamino(p, color, a, b) {
  const vistos = new Set([a]), cola = [a];
  while (cola.length) {
    const t = cola.shift();
    if (t === b) return true;
    for (const v of MAPA.territorios[t].vecinos) if (!vistos.has(v) && mio(p, v, color)) { vistos.add(v); cola.push(v); }
  }
  return false;
}

function pintarHumano(p) {
  const caja = $("#humano");
  const j = preguntaHumana(p);
  document.querySelectorAll(".marca").forEach((g) => g.classList.remove("sel", "posible"));
  $("#extras").innerHTML = "";
  if (!j) { caja.hidden = true; sel = null; $("#h-cuerpo").dataset.html = ""; return; }
  const q = j.pregunta;
  const clave = `${j.color}|${q.fase}|${q.ronda}|${JSON.stringify(q.ultimo_combate)}`;
  if (!sel || sel.clave !== clave) {
    const desdeAntes = sel && sel.desde;
    sel = { clave, color: j.color, fase: q.fase, reparto: {}, desde: null, hasta: null, dados: null, n: null };
    if (q.fase === "atacar" && desdeAntes && mio(p, desdeAntes, j.color) && p.territorios[desdeAntes].ejercitos > 1) sel.desde = desdeAntes;
    if (q.fase === "ocupar") sel.n = q.maximo;
  }
  caja.hidden = false;
  $("#h-reloj").textContent = j.quedan != null ? `${Math.ceil(j.quedan)} s` : "";
  const marcar = (t, c) => { const g = document.querySelector(`.marca[data-t="${CSS.escape(t)}"]`); if (g) g.classList.add(c); };
  let h = `<p><b>${escapar(j.nombre)}</b>, te toca: <b>${q.fase}</b></p>`;

  if (q.fase === "cartas") {
    const mias = q.cartas.mias;
    h += `<p>Tus cartas: ${mias.map((c) => `<span class="carta">${NOMBRE_CARTA[c] || c}</span>`).join("")}</p>
      <p>Un trío vale ahora <b>${q.cartas.valor_siguiente_cambio}</b> ejércitos.${mias.length >= 5 ? " Tienes 5 cartas o más: si no cambias, el juego cambia un trío por ti." : ""}</p>
      <div class="botones">`;
    trios(mias).forEach((t, i) => { h += `<button class="principal" data-trio="${i}">Cambiar ${t.map((c) => NOMBRE_CARTA[c] || c).join(" + ")}</button>`; });
    h += `<button data-a="no-cambiar">No cambiar</button></div>`;
  } else if (q.fase === "colocar") {
    const puestos = Object.values(sel.reparto).reduce((a, b) => a + b, 0);
    h +=`<p>Coloca ${q.refuerzos_por_colocar} ejércitos. Quedan <b>${q.refuerzos_por_colocar - puestos}</b>.</p>
      <p class="ayuda">Clic en un territorio tuyo: +1. Clic derecho: −1.</p>
      <div class="botones"><button class="principal" data-a="enviar">Confirmar</button><button data-a="borrar">Borrar</button></div>`;
    for (const [t, n] of Object.entries(sel.reparto)) {
      const [x, y] = MAPA.pantalla.marcas[t];
      const r = radio(p.territorios[t].ejercitos);
      el("text", { class: "extra", x: x + r, y: y - r }, $("#extras")).textContent = `+${n}`;
    }
  } else if (q.fase === "atacar") {
    if (!sel.desde) {
      h += `<p>Elige un territorio tuyo con 2 ejércitos o más, o para de atacar.</p>`;
    } else {
      marcar(sel.desde, "sel");
      for (const v of MAPA.territorios[sel.desde].vecinos) if (!mio(p, v, j.color)) marcar(v, sel.hasta === v ? "sel" : "posible");
      const max = Math.min(3, p.territorios[sel.desde].ejercitos - 1);
      if (!sel.dados || sel.dados > max) sel.dados = max;
      h += `<p>Desde <b>${escapar(sel.desde)}</b>${sel.hasta ? ` contra <b>${escapar(sel.hasta)}</b>` : ". Elige a quién atacar"}.</p><p>Dados: `;
      for (let d = 1; d <= max; d++) h += `<button data-dados="${d}" ${d === sel.dados ? 'class="principal"' : ""}>${d}</button> `;
      h += `</p>`;
    }
    h += `<div class="botones"><button class="principal" data-a="enviar" ${sel.desde && sel.hasta ? "" : "disabled"}>Atacar</button>
      <button data-a="parar">Parar de atacar</button></div>`;
  } else if (q.fase === "ocupar") {
    marcar(q.desde, "sel"); marcar(q.hasta, "sel");
    h += `<p>Has conquistado <b>${escapar(q.hasta)}</b>. ¿Cuántos ejércitos entran? (${q.minimo} a ${q.maximo})</p>
      <p><input id="h-n" type="number" min="${q.minimo}" max="${q.maximo}" value="${sel.n}"></p>
      <div class="botones"><button class="principal" data-a="enviar">Mover</button></div>`;
  } else if (q.fase === "maniobra") {
    if (sel.desde) {
      marcar(sel.desde, "sel");
      for (const t of Object.keys(p.territorios))
        if (t !== sel.desde && mio(p, t, j.color) && hayCamino(p, j.color, sel.desde, t)) marcar(t, sel.hasta === t ? "sel" : "posible");
      const max = p.territorios[sel.desde].ejercitos - 1;
      if (!sel.n || sel.n > max) sel.n = max;
      h += `<p>De <b>${escapar(sel.desde)}</b>${sel.hasta ? ` a <b>${escapar(sel.hasta)}</b>` : ". Elige adónde"}.</p>
        <p>Ejércitos: <input id="h-n" type="number" min="1" max="${max}" value="${sel.n}"></p>`;
    } else {
      h += `<p>Puedes mover ejércitos una vez. Elige el territorio de origen, o no muevas.</p>`;
    }
    h += `<div class="botones"><button class="principal" data-a="enviar" ${sel.desde && sel.hasta ? "" : "disabled"}>Mover</button>
      <button data-a="nada">No mover</button></div>`;
  }
  // Rehace el panel solo si cambia, y nunca mientras se escribe un número.
  const cuerpo = $("#h-cuerpo");
  const escribiendo = document.activeElement && document.activeElement.id === "h-n" &&
    cuerpo.dataset.clave === sel.clave + sel.desde + sel.hasta;
  if (escribiendo || cuerpo.dataset.html === h) return;
  cuerpo.dataset.clave = sel.clave + sel.desde + sel.hasta;
  cuerpo.dataset.html = h;
  cuerpo.innerHTML = h;
}

function pulsar(t) {
  const p = ESTADO && ESTADO.partida;
  const j = preguntaHumana(p);
  if (!j || !sel) return;
  const q = j.pregunta;
  if (q.fase === "colocar") {
    const puestos = Object.values(sel.reparto).reduce((a, b) => a + b, 0);
    if (mio(p, t, j.color) && puestos < q.refuerzos_por_colocar) {
      sel.reparto[t] = (sel.reparto[t] || 0) + 1;
      EFECTOS.sonido.tocar("colocar");
      EFECTOS.latido(marca(t).querySelector(".cuerpo"), 1.2);
    }
  } else if (q.fase === "atacar") {
    if (mio(p, t, j.color)) {
      if (p.territorios[t].ejercitos > 1) { sel.desde = t; sel.hasta = null; sel.dados = null; }
    } else if (sel.desde && MAPA.territorios[sel.desde].vecinos.includes(t)) {
      sel.hasta = t;
    }
  } else if (q.fase === "maniobra") {
    if (!mio(p, t, j.color)) return;
    if (sel.desde && t !== sel.desde && hayCamino(p, j.color, sel.desde, t)) sel.hasta = t;
    else if (p.territorios[t].ejercitos > 1) { sel.desde = t; sel.hasta = null; sel.n = null; }
  }
  pintarHumano(p);
}

function quitar(t) {
  if (!sel || sel.fase !== "colocar" || !sel.reparto[t]) return;
  sel.reparto[t] -= 1;
  if (!sel.reparto[t]) delete sel.reparto[t];
  EFECTOS.sonido.tocar("quitar");
  pintarHumano(ESTADO.partida);
}

$("#humano").addEventListener("click", async (ev) => {
  const b = ev.target.closest("button");
  if (!b || !sel) return;
  if (b.dataset.dados) { sel.dados = +b.dataset.dados; pintarHumano(ESTADO.partida); return; }
  const a = b.dataset.a;
  const q = preguntaHumana(ESTADO.partida).pregunta;
  let r = null;
  if (b.dataset.trio) r = { cambiar: trios(q.cartas.mias)[+b.dataset.trio] };
  if (a === "no-cambiar") r = {};
  if (a === "borrar") { sel.reparto = {}; pintarHumano(ESTADO.partida); return; }
  if (a === "parar") r = { parar: true };
  if (a === "nada") r = { nada: true };
  if (a === "enviar") {
    const n = $("#h-n") ? parseInt($("#h-n").value, 10) : null;
    if (q.fase === "colocar") r = sel.reparto;
    if (q.fase === "atacar") r = { desde: sel.desde, hasta: sel.hasta, dados: sel.dados };
    if (q.fase === "ocupar") r = { ejercitos: n };
    if (q.fase === "maniobra") r = { desde: sel.desde, hasta: sel.hasta, ejercitos: n };
  }
  if (!r) return;
  b.disabled = true;
  try { await api("/api/responder", { color: sel.color, respuesta: r }); } catch (e) { alert(e.message); }
  setTimeout(refrescar, 80);
});
$("#humano").addEventListener("input", (ev) => { if (ev.target.id === "h-n" && sel) sel.n = parseInt(ev.target.value, 10); });

// ---------- botones y ajustes ----------

$("#b-empezar").onclick = () => api("/api/empezar", {}).then(refrescar).catch((e) => alert(e.message));
$("#b-pausa").onclick = () => api("/api/pausa", {}).then(refrescar);
$("#b-parar").onclick = () => api("/api/parar", {}).then(refrescar);
$("#velocidad").onchange = (ev) => api("/api/velocidad", { velocidad: ev.target.value });

const COLORES = ["rojo", "azul", "negro", "blanco"];

async function abrirAjustes() {
  const a = await api("/api/ajustes");
  const f = $("#f-ajustes");
  const filas = $("#filas-jugadores");
  filas.innerHTML = "";
  COLORES.forEach((c, i) => {
    const j = a.jugadores[i] || { tipo: "nadie", destino: "", nombre: "" };
    const div = document.createElement("div");
    div.className = "fila-jugador";
    div.innerHTML = `<span class="ficha" style="background:${COLOR[c]}"></span>
      <select name="tipo${i}"><option value="bot">bot</option><option value="persona">persona</option><option value="nadie">nadie</option></select>
      <input name="destino${i}" placeholder="bots/mi-bot">
      <input name="nombre${i}" placeholder="nombre (opcional)">`;
    filas.appendChild(div);
    div.querySelector("select").value = j.tipo;
    div.querySelector(`[name=destino${i}]`).value = j.destino || "";
    div.querySelector(`[name=nombre${i}]`).value = j.nombre || "";
    const sincronizar = () => { div.querySelector(`[name=destino${i}]`).disabled = div.querySelector("select").value !== "bot"; };
    div.querySelector("select").onchange = sincronizar;
    sincronizar();
  });
  for (const k of ["tiempo_bot", "tiempo_persona", "limite_rondas", "mapa", "velocidad", "partidas", "incremento_cartas"]) f.elements[k].value = a[k];
  f.elements.cartas.checked = !!a.cartas;
  f.elements.valores_cartas.value = (a.valores_cartas || []).join(", ");
  f.elements.semilla.value = a.semilla ?? "";
  for (const n of [2, 3, 4]) f.elements[`ej${n}`].value = a.ejercitos_iniciales[n];
  const bonus = $("#bonus");
  bonus.querySelectorAll("label").forEach((l) => l.remove());
  for (const [c, info] of Object.entries(MAPA.continentes)) {
    const l = document.createElement("label");
    l.innerHTML = `${info.nombre} (mapa: +${MAPA.bonus_del_mapa[c]}) <input name="bonus_${c}" type="number" min="0">`;
    l.querySelector("input").value = (a.bonus && a.bonus[c] != null) ? a.bonus[c] : MAPA.bonus_del_mapa[c];
    bonus.appendChild(l);
  }
  $("#d-ajustes").showModal();
}

$("#b-ajustes").onclick = abrirAjustes;
$("#f-ajustes").addEventListener("submit", async (ev) => {
  if (ev.submitter && ev.submitter.value !== "guardar") return;
  const f = ev.target.elements;
  const jugadores = COLORES.map((_, i) => ({ tipo: f[`tipo${i}`].value, destino: f[`destino${i}`].value.trim(), nombre: f[`nombre${i}`].value.trim() }));
  const activos = jugadores.filter((j) => j.tipo !== "nadie").length;
  if (activos < 2) { ev.preventDefault(); alert("Hacen falta 2 jugadores como mínimo."); return; }
  const bonus = {};
  for (const c of Object.keys(MAPA.continentes)) {
    const v = parseInt(f[`bonus_${c}`].value, 10);
    if (v !== MAPA.bonus_del_mapa[c]) bonus[c] = v;
  }
  const datos = {
    jugadores, bonus,
    tiempo_bot: parseFloat(f.tiempo_bot.value), tiempo_persona: parseFloat(f.tiempo_persona.value),
    ejercitos_iniciales: { 2: +f.ej2.value, 3: +f.ej3.value, 4: +f.ej4.value },
    limite_rondas: +f.limite_rondas.value, mapa: f.mapa.value.trim() || "mapa.json",
    cartas: f.cartas.checked, incremento_cartas: +f.incremento_cartas.value,
    valores_cartas: f.valores_cartas.value.split(/[ ,;]+/).map(Number).filter((n) => n > 0),
    velocidad: f.velocidad.value, partidas: +f.partidas.value,
    semilla: f.semilla.value === "" ? null : +f.semilla.value,
  };
  await api("/api/ajustes", datos);
  await cargarMapa();
  refrescar();
});

function pintarSonido() {
  const activo = EFECTOS.sonido.activo;
  const b = $("#b-sonido");
  b.textContent = activo ? "🔊 Sonido" : "🔇 Silencio";
  b.title = activo ? "Silenciar el sonido" : "Activar el sonido";
  b.classList.toggle("apagado", !activo);
  $("#volumen").disabled = !activo;
  $("#volumen").value = Math.round(EFECTOS.sonido.volumen * 100);
}
$("#b-sonido").onclick = () => { EFECTOS.sonido.alternar(); pintarSonido(); };
$("#volumen").oninput = (ev) => EFECTOS.sonido.ponerVolumen(ev.target.value / 100);
$("#volumen").onchange = () => EFECTOS.sonido.tocar("colocar");  // un golpe de prueba al soltar
pintarSonido();

function pintarDados() {
  const activo = EFECTOS.dados.activo;
  const b = $("#b-dados");
  b.textContent = activo ? "🎲 Dados" : "🎲 Sin dados";
  b.title = activo ? "Ocultar los dados" : "Mostrar los dados";
  b.classList.toggle("apagado", !activo);
}
$("#b-dados").onclick = () => { EFECTOS.dados.alternar(); pintarDados(); };
pintarDados();

cargarMapa().then(() => { refrescar(); setInterval(refrescar, 150); });
