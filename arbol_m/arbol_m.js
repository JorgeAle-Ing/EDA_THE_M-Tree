/* ===== ÁRBOL M (M-tree) implementado desde cero, sin librerías =====
   Traducción del programa en Python: inserción, división, búsquedas, poda y fuerza bruta. */

/* MÉTRICAS: cumplen no negatividad, identidad, simetría y desigualdad triangular. */
const METRICAS = {
  euclidiana: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  manhattan:  (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
};
const EPS = 1e-9; // Tolerancia para errores de redondeo al podar

/* CONTADOR: envuelve la métrica y cuenta cada cálculo real de distancia. */
class ContadorDistancia {
  constructor(metrica) { this.metrica = metrica; this.total = 0; }
  d(a, b) { this.total++; return this.metrica(a, b); }
  reiniciar() { this.total = 0; }
}

/* ENTRADA: objeto en una hoja, o pivote enrutador en un nodo interno. */
class Entrada {
  constructor(id, objeto, radio = 0, hijo = null) {
    this.id = id;            // Identificador (P00000)
    this.objeto = objeto;    // Punto [x, y]
    this.distPadre = 0;      // Distancia precalculada al pivote padre (permite podar)
    this.radio = radio;      // Radio de cobertura (0 en hojas)
    this.hijo = hijo;        // Subárbol (null en hojas)
  }
}

/* NODO: hoja (guarda objetos) o interno (guarda pivotes). */
class Nodo {
  constructor(esHoja, entradas = []) {
    this.esHoja = esHoja;
    this.entradas = entradas;
    this.entradaPadre = null; // Entrada del padre que apunta a este nodo
  }
}

class ArbolM {
  /* CONSTRUCCIÓN: M = capacidad máxima de entradas por nodo. */
  constructor(M, contador) {
    if (M < 2) throw new Error("La capacidad M debe ser >= 2");
    this.M = M;
    this.dist = contador;
    this.traza = null; // Si es un arreglo, registra cada paso para animarlo
    this.raiz = new Nodo(true); // Árbol vacío: la raíz es una hoja
  }

  /* TRAZA: anota un paso del algoritmo (no altera el resultado). */
  _ev(t, e, extra = {}) { if (this.traza) this.traza.push({ t, e, ...extra }); }

  /* INSERCIÓN: punto de entrada. */
  insertar(id, objeto) { this._insertar(this.raiz, new Entrada(id, objeto)); }

  /* INSERCIÓN RECURSIVA: baja hasta una hoja y propaga las divisiones hacia arriba. */
  _insertar(nodo, entrada) {
    if (nodo.esHoja) {
      // Guarda la distancia al pivote padre
      if (nodo.entradaPadre) entrada.distPadre = this.dist.d(entrada.objeto, nodo.entradaPadre.objeto);
      nodo.entradas.push(entrada);
      this._ev("agrega", entrada);
      return nodo.entradas.length <= this.M ? null : this._dividir(nodo); // Desborde
    }
    const [elegida, d] = this._elegirSubarbol(nodo, entrada.objeto);
    this._ev("elige", elegida, { d });
    if (d > elegida.radio) { elegida.radio = d; this._ev("expande", elegida, { radio: d }); } // Expande el radio de cobertura
    const par = this._insertar(elegida.hijo, entrada);
    if (!par) return null;
    // El hijo se dividió: se reemplaza su pivote por los dos promovidos
    nodo.entradas.splice(nodo.entradas.indexOf(elegida), 1);
    nodo.entradas.push(...par);
    this._actualizarDistancias(nodo);
    return nodo.entradas.length <= this.M ? null : this._dividir(nodo);
  }

  /* ELECCIÓN DE SUBÁRBOL: el pivote cubridor más cercano; si ninguno cubre,
     el que necesite ampliar menos su radio. */
  _elegirSubarbol(nodo, objeto) {
    let cubre = null, otro = null;
    for (const e of nodo.entradas) {
      const d = this.dist.d(e.objeto, objeto);
      this._ev("calc", e, { d });
      if (d <= e.radio && (!cubre || d < cubre[1])) cubre = [e, d];
      if (!otro || d - e.radio < otro[1] - otro[0].radio) otro = [e, d];
    }
    return cubre || otro;
  }

  /* DIVISIÓN DE NODO: promoción de 2 pivotes + partición de las entradas. */
  _dividir(nodo) {
    const es = nodo.entradas;
    const [p1, p2] = this._promover(es);
    const g1 = [], g2 = [];
    const medidas = es.map(e => ({ e, d1: this.dist.d(p1.objeto, e.objeto), d2: this.dist.d(p2.objeto, e.objeto) }));
    // HIPERPLANO GENERALIZADO: cada entrada va con el centro más cercano
    for (const m of medidas) (m.d1 <= m.d2 && g1.length < es.length - 1 ? g1 : g2).push(m.e);
    if (!g1.length) g1.push(g2.pop()); // Evita grupos vacíos
    if (!g2.length) g2.push(g1.pop());

    const n1 = new Nodo(nodo.esHoja, g1), n2 = new Nodo(nodo.esHoja, g2);
    const e1 = this._enrutamiento(p1, n1), e2 = this._enrutamiento(p2, n2);
    this._actualizarDistancias(n1);
    this._actualizarDistancias(n2);
    this._ev("divide", e1, { otro: e2 });
    if (nodo === this.raiz) { // Nueva raíz: la altura crece en 1
      this.raiz = new Nodo(false, [e1, e2]);
      return null;
    }
    return [e1, e2];
  }

  /* PROMOCIÓN: los dos objetos más lejanos entre sí serán los nuevos centros. */
  _promover(es) {
    // Los más lejanos entre sí
    let par = [es[0], es[es.length - 1]], mayor = -1;
    for (let i = 0; i < es.length; i++)
      for (let j = i + 1; j < es.length; j++) {
        const d = this.dist.d(es[i].objeto, es[j].objeto);
        if (d > mayor) { mayor = d; par = [es[i], es[j]]; }
      }
    return par;
  }

  /* RADIO DE COBERTURA: máximo de (distancia al hijo + radio del hijo). */
  _enrutamiento(pivote, nodoHijo) {
    let radio = 0;
    for (const e of nodoHijo.entradas) radio = Math.max(radio, this.dist.d(pivote.objeto, e.objeto) + e.radio);
    const entrada = new Entrada(pivote.id, pivote.objeto, radio, nodoHijo);
    nodoHijo.entradaPadre = entrada;
    return entrada;
  }

  /* DISTANCIAS AL PADRE: se recalculan después de una división. */
  _actualizarDistancias(nodo) {
    const p = nodo.entradaPadre;
    for (const e of nodo.entradas) e.distPadre = p ? this.dist.d(e.objeto, p.objeto) : 0;
  }

  /* BÚSQUEDA POR RANGO con PODA configurable.
     poda.padre: descarta usando |d(q,padre) - d(e,padre)| sin calcular d(q,e).
     poda.radio: descarta subárboles cuya esfera no toca la consulta. */
  consultaRango(q, r, poda = { padre: true, radio: true }) {
    const res = [], podas = { padre: 0, radio: 0 };
    const visitar = (nodo, dqp) => {
      for (const e of nodo.entradas) {
        // PODA 1: por distancia al padre (desigualdad triangular)
        if (poda.padre && dqp !== null && Math.abs(dqp - e.distPadre) - e.radio > r + EPS) { podas.padre++; this._ev("podaPadre", e); continue; }
        const d = this.dist.d(q, e.objeto);
        this._ev("calc", e, { d });
        if (nodo.esHoja) { if (d <= r) { res.push({ id: e.id, objeto: e.objeto, d }); this._ev("resultado", e, { d }); } continue; }
        // PODA 2: por radio de cobertura (regiones disjuntas)
        if (poda.radio && d > r + e.radio + EPS) { podas.radio++; this._ev("podaRadio", e); continue; }
        this._ev("entra", e);
        visitar(e.hijo, d);
      }
    };
    visitar(this.raiz, null);
    res.sort((a, b) => a.d - b.d);
    return { res, podas };
  }

  /* BÚSQUEDA k-NN exacta: cola de prioridad por cota inferior y radio dinámico. */
  consultaKNN(q, k, poda = { padre: true, radio: true }) {
    const cola = new Monticulo((a, b) => a.cota - b.cota);      // Subárboles pendientes
    const mejores = new Monticulo((a, b) => b.d - a.d);         // Los k mejores (el peor arriba)
    const podas = { padre: 0, radio: 0 };
    const rk = () => mejores.tam === k ? mejores.cima.d : Infinity;
    const visitar = (nodo, dqp) => {
      for (const e of nodo.entradas) {
        // PODA 1: por distancia al padre
        if (poda.padre && dqp !== null && Math.abs(dqp - e.distPadre) - e.radio > rk() + EPS) { podas.padre++; this._ev("podaPadre", e); continue; }
        const d = this.dist.d(q, e.objeto);
        this._ev("calc", e, { d });
        if (nodo.esHoja) {
          if (mejores.tam < k || d < rk()) {
            mejores.meter({ id: e.id, objeto: e.objeto, d, e });
            this._ev("resultado", e, { d });
            if (mejores.tam > k) this._ev("sale", mejores.sacar().e);
          }
          continue;
        }
        const cota = Math.max(0, d - e.radio); // Distancia mínima posible al subárbol
        // PODA 2: por radio de cobertura
        if (poda.radio && cota > rk() + EPS) { podas.radio++; this._ev("podaRadio", e); continue; }
        cola.meter({ cota, nodo: e.hijo, d, e });
      }
    };
    if (k > 0) visitar(this.raiz, null);
    while (cola.tam) {
      const s = cola.sacar();
      if (poda.radio && s.cota > rk() + EPS) { // Parada óptima: todo lo pendiente se poda
        podas.radio += cola.tam + 1;
        [s, ...cola.datos].forEach(x => this._ev("podaRadio", x.e));
        break;
      }
      this._ev("entra", s.e);
      visitar(s.nodo, s.d);
    }
    return { res: mejores.datos.sort((a, b) => a.d - b.d), podas };
  }

  /* ESTADÍSTICAS: altura, nodos internos y hojas. */
  estadisticas() {
    const s = { altura: 0, internos: 0, hojas: 0 };
    const recorrer = (n, p) => {
      s.altura = Math.max(s.altura, p);
      if (n.esHoja) { s.hojas++; return; }
      s.internos++;
      n.entradas.forEach(e => recorrer(e.hijo, p + 1));
    };
    recorrer(this.raiz, 1);
    return s;
  }
}

/* MONTÍCULO BINARIO (reemplaza a heapq de Python). */
class Monticulo {
  constructor(cmp) { this.cmp = cmp; this.datos = []; }
  get tam() { return this.datos.length; }
  get cima() { return this.datos[0]; }
  meter(x) {
    const a = this.datos;
    let i = a.push(x) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(a[i], a[p]) >= 0) break;
      [a[i], a[p]] = [a[p], a[i]]; i = p;
    }
  }
  sacar() {
    const a = this.datos, cima = a[0], ultimo = a.pop();
    if (a.length) {
      a[0] = ultimo;
      for (let i = 0; ;) {
        let m = i;
        for (const h of [2 * i + 1, 2 * i + 2]) if (h < a.length && this.cmp(a[h], a[m]) < 0) m = h;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return cima;
  }
}

/* FUERZA BRUTA: búsqueda lineal exhaustiva para verificar resultados. */
function brutaRango(datos, q, r, c) {
  return datos.map(p => ({ id: p.id, objeto: p.objeto, d: c.d(q, p.objeto) }))
    .filter(x => x.d <= r).sort((a, b) => a.d - b.d);
}
function brutaKNN(datos, q, k, c) {
  return datos.map(p => ({ id: p.id, objeto: p.objeto, d: c.d(q, p.objeto) }))
    .sort((a, b) => a.d - b.d).slice(0, k);
}
/* VERIFICACIÓN: mismas distancias (tolera empates entre objetos). */
function coinciden(a, b) {
  return a.length === b.length && a.every((x, i) => Math.abs(x.d - b[i].d) < 1e-9);
}

/* DATOS DE PRUEBA: en grupos (5 centros gaussianos) o uniformes. */
function generarPuntos(n, tipo) {
  const centros = [[10, 10], [50, 50], [90, 20], [25, 85], [75, 80]];
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  return Array.from({ length: n }, () => {
    if (tipo === "uniforme") return [Math.random() * 100, Math.random() * 100];
    const c = centros[Math.floor(Math.random() * 5)];
    return [c[0] + gauss() * 5, c[1] + gauss() * 5];
  });
}
