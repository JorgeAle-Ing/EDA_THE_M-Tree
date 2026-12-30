/* ===== INTERFAZ: dibuja y anima los pasos que registra arbol_m.js ===== */
const $ = id => document.getElementById(id);
const lienzo = $("mapa"), ctx = lienzo.getContext("2d");
const NIVEL = ["#d7263d", "#1b4dff", "#0a8f5b", "#8b2fc9", "#c77700"];
const COLOR = { calc: "#d7263d", visita: "#d7263d", podaPadre: "#c77700", podaRadio: "#8a94a6", resultado: "#0a8f5b" };
let datos = [], arbol, contador;
let foto = [];              // Copia dibujable del árbol
let estado = new Map();     // Entrada -> estado resaltado
let consulta = null, radioQ = 0, nuevo = null;
let pasos = [], alTerminar = null, reloj = null, pausado = false, pendientes = [];

const entero = (id, min) => Math.max(min, Math.floor(Number($(id).value)) || min);
const poda = () => ({ padre: $("podaPadre").checked, radio: $("podaRadio").checked });
const nuevoArbol = c => new ArbolM(entero("M", 2), c);
const tabla = (cab, filas) => `<table><tr>${cab.map(c => `<th>${c}</th>`).join("")}</tr>` +
  filas.map(f => `<tr>${f.map(c => `<td>${c}</td>`).join("")}</tr>`).join("") + "</table>";

/* FOTO: copia la estructura (la inserción la modifica) y rotula regiones a, b, c... */
function fotografiar() {
  const copiar = (n, nivel) => n.entradas.map(e => ({ e, nivel, radio: e.radio, hijos: e.hijo ? copiar(e.hijo, nivel + 1) : null }));
  const f = copiar(arbol.raiz, 0), cola = [...f];
  let i = 0;
  for (let j = 0; j < cola.length; j++) {
    const n = cola[j];
    if (!n.hijos) { n.nombre = String(Number(n.e.id.slice(1)) + 1); continue; }
    let x = i++, t = "";
    do { t = String.fromCharCode(97 + x % 26) + t; x = Math.floor(x / 26) - 1; } while (x >= 0);
    n.nombre = t;
    cola.push(...n.hijos);
  }
  return f;
}
const todos = (f, out = []) => { for (const n of f) { out.push(n); if (n.hijos) todos(n.hijos, out); } return out; };
const nombre = e => { const n = todos(foto).find(x => x.e === e); return n ? (n.hijos ? "región " : "objeto ") + n.nombre : "objeto nuevo"; };

/* MAPA: regiones anidadas, objetos numerados y consulta */
function dibujarMapa() {
  const lista = todos(foto), puntos = datos.map(p => p.objeto);
  let x0 = 0, x1 = 100, y0 = 0, y1 = 100;
  const incluir = (p, r) => { x0 = Math.min(x0, p[0] - r); x1 = Math.max(x1, p[0] + r); y0 = Math.min(y0, p[1] - r); y1 = Math.max(y1, p[1] + r); };
  puntos.forEach(p => incluir(p, 2));
  foto.forEach(n => incluir(n.e.objeto, n.radio));
  const lado = Math.max(x1 - x0, y1 - y0), k = lienzo.width / lado;
  const ox = (x0 + x1 - lado) / 2, oy = (y0 + y1 - lado) / 2;
  lienzo.vista = { ox, oy, lado };
  const px = p => [(p[0] - ox) * k, lienzo.height - (p[1] - oy) * k];
  const forma = (p, r, color, ancho, guion = [], relleno) => {
    const [x, y] = px(p), R = r * k;
    ctx.beginPath();
    if ($("metrica").value === "euclidiana") ctx.arc(x, y, R, 0, 7);
    else { ctx.moveTo(x + R, y); ctx.lineTo(x, y + R); ctx.lineTo(x - R, y); ctx.lineTo(x, y - R); ctx.closePath(); }
    if (relleno) { ctx.fillStyle = relleno; ctx.fill(); }
    ctx.strokeStyle = color; ctx.lineWidth = ancho; ctx.setLineDash(guion); ctx.stroke(); ctx.setLineDash([]);
  };
  const texto = (t, p, color, tam) => { ctx.fillStyle = color; ctx.font = `bold ${tam}px sans-serif`; const [x, y] = px(p); ctx.fillText(t, x + 5, y - 5); };
  ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  const rotular = datos.length <= 80;
  for (const n of lista.filter(n => n.hijos)) {
    const s = estado.get(n.e), color = s ? COLOR[s] : NIVEL[n.nivel % 5];
    const podado = s && s.startsWith("poda");
    forma(n.e.objeto, n.radio, color, s ? 4 : Math.max(1, 3 - n.nivel), podado ? [8, 6] : [], s === "visita" ? "#d7263d14" : null);
    if (rotular) texto(n.nombre, [n.e.objeto[0], n.e.objeto[1] + n.radio * .7], color, 20);
  }
  for (const n of lista.filter(n => !n.hijos)) {
    const s = estado.get(n.e);
    ctx.fillStyle = s ? COLOR[s] : "#14213d";
    ctx.beginPath(); ctx.arc(...px(n.e.objeto), s ? 8 : datos.length > 500 ? 2 : 5, 0, 7); ctx.fill();
    if (rotular) texto(n.nombre, n.e.objeto, ctx.fillStyle, 15);
  }
  if (nuevo) { forma(nuevo, 9 / k, "#d7263d", 4); texto("nuevo", nuevo, "#d7263d", 16); }
  if (consulta) {
    if (radioQ > 0 && Number.isFinite(radioQ)) forma(consulta, radioQ, "#d7263d", 3, [], "#d7263d18");
    forma(consulta, 6 / k, "#d7263d", 2, [], "#d7263d"); texto("q", consulta, "#d7263d", 24);
  }
}

/* ÁRBOL: diagrama al costado; las aristas recorridas se pintan de rojo */
function dibujarArbol() {
  if (!datos.length) { $("arbol").innerHTML = "<p>El árbol está vacío. Agrega objetos o haz clic en el mapa.</p>"; return; }
  // En árboles grandes se recortan los niveles inferiores para que sea legible
  const cuenta = [];
  todos(foto).forEach(n => cuenta[n.nivel] = (cuenta[n.nivel] || 0) + 1);
  let tope = 0;
  while (tope + 1 < cuenta.length && cuenta[tope + 1] <= 120) tope++;
  let hoja = 0, svg = "";
  const ubicar = n => {
    const hijos = n.hijos && n.nivel < tope ? n.hijos : [];
    const xs = hijos.map(ubicar);
    const x = xs.length ? (xs[0].x + xs[xs.length - 1].x) / 2 : 22 + 34 * hoja++;
    const y = 80 + n.nivel * 75;
    xs.forEach(h => svg += arista(x, y, h));
    return { x, y, n, cortado: n.hijos && !xs.length };
  };
  const arista = (x, y, h) => {
    const s = estado.get(h.n.e), c = s ? COLOR[s] : "#aab4c5";
    return `<path d="M${x} ${y + 12}L${h.x} ${h.y - 14}" stroke="${c}" stroke-width="${s ? 5 : 1.5}" ${s && s.startsWith("poda") ? 'stroke-dasharray="6 5"' : ""} fill="none"/>` +
      nodo(h);
  };
  const nodo = h => {
    const s = estado.get(h.n.e), c = s ? COLOR[s] : h.n.hijos ? NIVEL[h.n.nivel % 5] : "#14213d";
    return `<circle cx="${h.x}" cy="${h.y}" r="13" fill="${s ? c : "#fff"}" stroke="${c}" stroke-width="2"/>` +
      `<text x="${h.x}" y="${h.y + 5}" text-anchor="middle" font-size="13" font-weight="bold" fill="${s ? "#fff" : c}">${h.n.nombre}</text>` +
      (s && s.startsWith("poda") ? `<text x="${h.x + 14}" y="${h.y - 8}" fill="${c}" font-size="18">✕</text>` : "") +
      (h.cortado ? `<text x="${h.x}" y="${h.y + 28}" text-anchor="middle">⋮</text>` : "");
  };
  const altos = foto.map(ubicar), w = Math.max(200, hoja * 34 + 10), rx = w / 2;
  altos.forEach(h => svg += arista(rx, 20, h));
  svg += `<circle cx="${rx}" cy="20" r="14" fill="#14213d"/><text x="${rx}" y="25" text-anchor="middle" fill="#fff">R</text>`;
  $("arbol").innerHTML = `<svg width="${w}" height="${110 + tope * 75}">${svg}</svg>`;
}
const dibujar = () => { dibujarMapa(); dibujarArbol(); };

/* NARRACIÓN de cada paso del algoritmo */
function contar(p) {
  const n = nombre(p.e), d = p.d === undefined ? "" : p.d.toFixed(2);
  return {
    calc: `Calcula la distancia a ${n}: ${d}`,
    elige: `Inserción: baja por la ${n}`,
    expande: `Expande el radio de la ${n} a ${(p.radio || 0).toFixed(2)}`,
    agrega: "Inserta el objeto en la hoja",
    divide: "Nodo lleno: se divide y promueve dos centros",
    entra: `Recorre la ${n}: su zona puede tener resultados`,
    resultado: `${n} es resultado (distancia ${d})`,
    sale: `${n} sale: hay otro más cercano`,
    podaPadre: `PODA por distancia al padre: se descarta la ${n} sin calcular su distancia`,
    podaRadio: `PODA por radio: la ${n} no puede tener resultados`
  }[p.t].replace("la objeto", "el objeto");
}
function decir(t) {
  $("narra").textContent = t;
  const li = document.createElement("li"); li.textContent = t;
  $("bitacora").append(li); $("bitacora").scrollTop = $("bitacora").scrollHeight;
}

/* REPRODUCTOR: aplica un paso, redibuja y programa el siguiente */
function avanzar() {
  clearTimeout(reloj);
  const p = pasos.shift();
  if (!p) { const f = alTerminar; alTerminar = null; if (f) f(); return; }
  decir(contar(p));
  if (p.t === "calc" && !estado.has(p.e)) estado.set(p.e, "calc");
  if (p.t === "elige" || p.t === "entra") estado.set(p.e, "visita");
  if (p.t === "resultado" || p.t.startsWith("poda")) estado.set(p.e, p.t);
  if (p.t === "sale") estado.delete(p.e);
  if (p.t === "expande") { const n = todos(foto).find(x => x.e === p.e); if (n) n.radio = p.radio; }
  dibujar();
  if (!pausado) reloj = setTimeout(avanzar, 1300 - 120 * $("velocidad").value);
}
function reproducir(lista, fin) {
  pasos = lista; alTerminar = fin;
  if ($("animar").checked) avanzar(); else saltar();
}
function saltar() {
  clearTimeout(reloj);
  for (const p of pasos) if (p.t === "resultado" || p.t.startsWith("poda") || p.t === "entra") estado.set(p.e, p.t === "entra" ? "visita" : p.t);
  pasos = [];
  const f = alTerminar; alTerminar = null; if (f) f();
}
function detener() { clearTimeout(reloj); pasos = []; pendientes = []; alTerminar = null; estado = new Map(); consulta = nuevo = null; }

/* INSERCIÓN: un punto, registrando sus pasos */
function crear(objeto) { const p = { id: "P" + String(datos.length).padStart(5, "0"), objeto }; datos.push(p); return p; }
function insertarSiguiente() {
  estado = new Map(); consulta = null; nuevo = null;
  if (!pendientes.length) return dibujar();
  foto = fotografiar();
  const p = crear(pendientes.shift());
  arbol.traza = []; contador.reiniciar();
  arbol.insertar(p.id, p.objeto);
  const traza = arbol.traza; arbol.traza = null; nuevo = p.objeto;
  $("resumen").textContent = `Objetos: ${datos.length}. Esta inserción calculó ${contador.total} distancias.`;
  reproducir(traza, () => {
    foto = fotografiar(); estado = new Map(); dibujar();
    if (pendientes.length) reloj = setTimeout(insertarSiguiente, $("animar").checked ? 400 : 0);
  });
}
/* Cualquier cantidad: hasta 20 se animan una a una; más se insertan de golpe */
function agregar(puntos) {
  detener();
  if ($("animar").checked && puntos.length <= 20) { pendientes = puntos; return insertarSiguiente(); }
  contador.reiniciar();
  const t = performance.now();
  for (const o of puntos) { const p = crear(o); arbol.insertar(p.id, p.objeto); }
  const msg = `Objetos: ${datos.length}. Insertados ${puntos.length} en ${(performance.now() - t).toFixed(1)} ms con ${contador.total} distancias.`;
  foto = fotografiar(); dibujar(); $("resumen").textContent = msg; decir(msg);
}

/* BÚSQUEDA: se anima y se verifica contra fuerza bruta */
function buscar(q) {
  detener();
  if (!datos.length) { $("narra").textContent = "El árbol está vacío: agrega objetos primero."; return dibujar(); }
  consulta = q || [50, 50]; foto = fotografiar();
  const rango = $("busqueda").value === "rango";
  const param = rango ? Math.max(0, Number($("radio").value) || 0) : entero("k", 1);
  contador.reiniciar();
  let t = performance.now();
  arbol[rango ? "consultaRango" : "consultaKNN"](consulta, param, poda()); // Medición sin traza
  const tArbol = performance.now() - t, dArbol = contador.total;
  arbol.traza = [];
  const { res, podas } = arbol[rango ? "consultaRango" : "consultaKNN"](consulta, param, poda());
  const traza = arbol.traza; arbol.traza = null;
  contador.reiniciar(); t = performance.now();
  const fb = (rango ? brutaRango : brutaKNN)(datos, consulta, param, contador);
  const tFb = performance.now() - t;
  radioQ = rango ? param : res.length ? res[res.length - 1].d : 0;
  $("bitacora").innerHTML = ""; $("resumen").textContent = "Buscando…"; dibujar();
  reproducir(traza, () => {
    dibujar();
    const msg = `${res.length} resultados. Árbol: ${dArbol} distancias, ${tArbol.toFixed(2)} ms. Lineal: ${contador.total} distancias, ${tFb.toFixed(2)} ms. ` +
      `Podas: ${podas.padre} por padre, ${podas.radio} por radio. ${coinciden(res, fb) ? "✔ Coincide" : "✘ No coincide"} con fuerza bruta.`;
    $("resumen").textContent = msg; decir("Búsqueda terminada.");
  });
}

function reconstruir() {
  detener();
  contador = new ContadorDistancia(METRICAS[$("metrica").value]);
  arbol = nuevoArbol(contador);
  datos.forEach(p => arbol.insertar(p.id, p.objeto));
  foto = fotografiar(); dibujar();
}

/* EVALUACIÓN EXPERIMENTAL: distancias y tiempo, árbol vs. búsqueda lineal */
async function evaluar() {
  const tamanos = $("tamanos").value.split(",").map(Number).filter(n => Number.isInteger(n) && n > 0);
  const nq = 50, k = entero("k", 1), r = Math.max(0, Number($("radio").value) || 0), filas = [];
  $("evaluar").disabled = true;
  try { // Si algo falla se muestra el error en vez de quedarse en "Evaluando"
  for (const n of tamanos) {
    $("evaluacion").textContent = `Evaluando N=${n}…`;
    await new Promise(ok => setTimeout(ok, 30));
    const c = new ContadorDistancia(METRICAS[$("metrica").value]), a = nuevoArbol(c), cfg = poda();
    const d = generarPuntos(n, "grupos").map((objeto, i) => ({ id: "E" + i, objeto }));
    let t = performance.now();
    d.forEach(p => a.insertar(p.id, p.objeto));
    const tCons = performance.now() - t, qs = generarPuntos(nq, "uniforme"), s = a.estadisticas();
    for (const [nombre, idx, lineal, p] of [["k-NN (k=" + k + ")", "consultaKNN", brutaKNN, k], ["Rango (r=" + r + ")", "consultaRango", brutaRango, r]]) {
      c.reiniciar(); t = performance.now();
      const ra = qs.map(q => a[idx](q, p, cfg).res);
      const ta = performance.now() - t, da = c.total;
      c.reiniciar(); t = performance.now();
      const rf = qs.map(q => lineal(d, q, p, c));
      const tf = performance.now() - t;
      filas.push([n, nombre, `${s.altura}/${s.internos}/${s.hojas}`, tCons.toFixed(0), da, c.total,
        ((1 - da / c.total) * 100).toFixed(1) + "%", ta.toFixed(1), tf.toFixed(1),
        ra.every((x, i) => coinciden(x, rf[i])) ? "✔" : "✘"]);
    }
  }
  $("evaluacion").innerHTML = filas.length ? tabla(["N", "Consulta", "Alt/Int/Hoj", "Construcción ms", "Dist. árbol",
    "Dist. lineal", "Ahorro", "Árbol ms", "Lineal ms", "Exacto"], filas) : "Escribe tamaños separados por comas.";
  } catch (err) {
    $("evaluacion").textContent = "Error en la evaluación: " + err.message;
  } finally {
    $("evaluar").disabled = false;
  }
}

/* EVENTOS */
$("generar").onclick = () => agregar(generarPuntos(entero("cantidad", 1), "uniforme"));
$("buscar").onclick = () => buscar(consulta);
$("evaluar").onclick = evaluar;
lienzo.onclick = ev => {
  const c = lienzo.getBoundingClientRect(), v = lienzo.vista;
  const p = [v.ox + (ev.clientX - c.left) / c.width * v.lado, v.oy + (1 - (ev.clientY - c.top) / c.height) * v.lado];
  if (document.querySelector("[name=clic]:checked").value === "insertar") agregar([p]); else buscar(p);
};
$("pausa").onclick = () => { pausado = !pausado; $("pausa").textContent = pausado ? "Continuar" : "Pausar"; if (!pausado) avanzar(); else clearTimeout(reloj); };
$("paso").onclick = () => { pausado = true; $("pausa").textContent = "Continuar"; avanzar(); };
$("fin").onclick = () => { saltar(); dibujar(); };
["M", "metrica"].forEach(id => $(id).onchange = reconstruir);
$("limpiar").onclick = () => {
  datos = []; $("bitacora").innerHTML = $("evaluacion").innerHTML = "";
  $("narra").textContent = $("resumen").textContent = "";
  reconstruir();
};
reconstruir(); // Comienza sin ningún objeto

/* EJEMPLO DEL MANUAL: 11 puntos fijos, M=3, para obtener siempre el mismo árbol */
const EJEMPLO = [[8,72],[20,66],[27,44],[39,43],[58,55],[64,66],[63,52],[67,40],[82,82],[85,62],[95,72]];
$("ejemplo").onclick = () => {
  datos = []; $("M").value = 3; $("metrica").value = "euclidiana";
  $("radio").value = 15; $("k").value = 3; $("busqueda").value = "rango";
  $("podaPadre").checked = $("podaRadio").checked = true;
  $("bitacora").innerHTML = "";
  reconstruir();
  EJEMPLO.forEach(o => { const p = crear(o); arbol.insertar(p.id, p.objeto); });
  foto = fotografiar(); dibujar();
  $("resumen").textContent = "Ejemplo cargado: 11 objetos.";
  decir("Ejemplo cargado. Pulsa Buscar.");
};
