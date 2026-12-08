/**
 * Pruebas del estado de la página con el recorrido de cursos (misión recursos-roadmap-cursos): `estado.js` REAL,
 * cargado con Vite (`ssrLoadModule`, como `barra-carpetas.test.mjs`), con un `window` de mentira (URL, `history`,
 * `localStorage`) y un `fetch` que contesta el catálogo real reducido (`catalogo-recorrido.json`) y un
 * `recursos/yo` controlado por cada caso.
 *
 * Cubre: todo plegado al entrar (CA1), entrada con y sin `?v=` (CA2), `abrir_curso` (CA7), `volver_al_recorrido`
 * (CA8), subsecciones desplegables y "Siguiente" en el orden del recorrido.
 *
 * Se corren con `node --test tests/recursos` junto con las demás.
 */
import { test, describe, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const RAIZ = fileURLToPath(new URL('../../', import.meta.url))

/** Catálogo que "devuelve el servidor". */
const CATALOGO = JSON.parse(readFileSync(new URL('./catalogo-recorrido.json', import.meta.url), 'utf8'))

/** Origen de mentira de la página: de ahí cuelga la URL. */
const ORIGEN = 'https://recursos.test'

let servidor = null
/** Módulos de la página, cargados con el mismo Vite (comparten estado entre sí). */
let modulo_estado = null
let modulo_api = null

/** URL actual de la página de mentira y lo que hay en su `localStorage`. */
let url_actual = ORIGEN + '/recursos.html'
let almacen = {}
/** Cuántas veces se escribió en `localStorage` (para saber si una acción guarda preferencias). */
let escrituras = 0
/** Cuerpo que contesta `recursos/yo`. */
let cuerpo_de_yo = null

/** Instala el `window` de mentira con la URL y el `localStorage` indicados. */
function instalar_ventana(url, guardado) {
  url_actual = ORIGEN + url
  almacen = Object.assign({}, guardado || {})
  escrituras = 0
  globalThis.window = {
    get location() {
      const u = new URL(url_actual)
      return { href: u.href, search: u.search, pathname: u.pathname, hash: u.hash }
    },
    history: {
      replaceState: function (_estado, _titulo, nueva) {
        url_actual = new URL(nueva, url_actual).href
      },
    },
    localStorage: {
      getItem: function (k) {
        return Object.prototype.hasOwnProperty.call(almacen, k) ? almacen[k] : null
      },
      setItem: function (k, v) {
        escrituras++
        almacen[k] = String(v)
      },
      removeItem: function (k) {
        delete almacen[k]
      },
    },
  }
}

/** Parte de la URL después del origen y la ruta: `?v=...`. */
function busqueda_actual() {
  return new URL(url_actual).search
}

/** Deja el estado compartido como recién cargado, sin sesión, para que los casos no se contagien. */
function reiniciar_estado() {
  const e = modulo_estado.estado
  e.actual = null
  e.abiertas = {}
  e.secciones_abiertas = {}
  e.progreso = {}
  e.usuario = null
  e.toast = ''
  e.aviso = null
  e.cajon = false
  e.vel = 1
  modulo_api.borrar_token()
}

/** Progreso del backend con los códigos dados como terminados y los empezados con ese porcentaje. */
function yo_con_progreso(terminados, empezados) {
  const progreso = {}
  terminados.forEach(function (c) {
    progreso[c] = { porcentaje: 100, posicion: 0, terminado: true }
  })
  Object.keys(empezados || {}).forEach(function (c) {
    progreso[c] = { porcentaje: empezados[c], posicion: 30, terminado: false }
  })
  return { usuario: { nombre: 'Dueña', nombre_pila: 'Dueña', es_dueno: true, negocio: 'Kiosco' }, progreso: progreso, votos: {}, encuestas: [], respuestas_nuevas: [] }
}

/** Entra con sesión: pone un token y deja que `recursos/yo` conteste el progreso dado. */
function con_sesion(yo) {
  modulo_api.guardar_token('token-de-prueba', false)
  cuerpo_de_yo = yo
}

describe('estado: recorrido de cursos', function () {
  const setInterval_original = globalThis.setInterval
  const fetch_original = globalThis.fetch

  before(async function () {
    // El `setInterval` de `iniciar()` (envío de progreso cada 10 s) no tiene que dejar el proceso colgado.
    globalThis.setInterval = function () {
      return 0
    }
    globalThis.fetch = async function (url) {
      const u = String(url)
      let cuerpo = {}
      if (u.endsWith('recursos/catalogo')) {
        cuerpo = CATALOGO
      } else if (u.endsWith('recursos/yo')) {
        cuerpo = cuerpo_de_yo || {}
      }
      const texto = JSON.stringify(cuerpo)
      return { ok: true, status: 200, text: async () => texto }
    }
    instalar_ventana('/recursos.html')
    const { createServer } = await import('vite')
    servidor = await createServer({
      configFile: false,
      root: RAIZ,
      plugins: [],
      // Sin vigilar archivos ni HMR: este servidor sólo compila módulos. `node --test` corre este archivo en paralelo con
      // barra-carpetas.test.mjs (que ya levanta otro Vite) y cada servidor con watcher gasta una instancia de inotify:
      // con la máquina cerca del tope (max_user_instances 128) el segundo ahogaba al primero con EMFILE.
      server: { middlewareMode: true, watch: null, hmr: false },
      appType: 'custom',
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true, include: [] },
    })
    modulo_estado = await servidor.ssrLoadModule('/src/recursos/estado.js')
    modulo_api = await servidor.ssrLoadModule('/src/recursos/api.js')
    await modulo_estado.cargar_catalogo()
  })

  after(async function () {
    if (servidor) {
      await servidor.close()
    }
    globalThis.setInterval = setInterval_original
    globalThis.fetch = fetch_original
    delete globalThis.window
  })

  beforeEach(function () {
    instalar_ventana('/recursos.html')
    reiniciar_estado()
    cuerpo_de_yo = null
  })

  afterEach(function () {
    modulo_api.borrar_token()
  })

  describe('al entrar todo está plegado (CA1)', function () {
    test('sin ?v= no se restauran las carpetas guardadas, no hay video abierto y la velocidad sí se recuerda', async function () {
      instalar_ventana('/recursos.html', { 'cc-recursos-preferencias': '{"vel":1.5,"abiertas":{"0":true,"3":true}}' })
      await modulo_estado.iniciar()
      const e = modulo_estado.estado
      assert.deepEqual(Object.keys(e.abiertas), [], 'ninguna carpeta abierta')
      assert.deepEqual(Object.keys(e.secciones_abiertas), [], 'ninguna subsección abierta')
      assert.equal(e.actual, null)
      assert.equal(e.vel, 1.5)
      assert.equal(busqueda_actual(), '', 'la URL queda sin v')
    })

    test('guardar_preferencias escribe sólo la velocidad, sin las carpetas abiertas', function () {
      modulo_estado.estado.vel = 2
      modulo_estado.estado.abiertas[3] = true
      modulo_estado.guardar_preferencias()
      const guardado = JSON.parse(almacen['cc-recursos-preferencias'])
      assert.deepEqual(guardado, { vel: 2 })
    })

    test('desplegar o plegar una carpeta no escribe en localStorage', function () {
      modulo_estado.alternar_carpeta(5)
      assert.equal(modulo_estado.estado.abiertas[5], true)
      modulo_estado.alternar_carpeta(5)
      assert.equal(!!modulo_estado.estado.abiertas[5], false)
      assert.equal(escrituras, 0)
    })
  })

  describe('entrada con y sin ?v= (CA2)', function () {
    test('con ?v=T9.40 abre ese video y despliega sólo su carpeta y su subsección', async function () {
      instalar_ventana('/recursos.html?v=T9.40', { 'cc-recursos-preferencias': '{"vel":1,"abiertas":{"0":true,"3":true}}' })
      await modulo_estado.iniciar()
      const e = modulo_estado.estado
      assert.equal(e.actual, 'T9.40')
      assert.deepEqual(Object.keys(e.abiertas), ['9'])
      assert.equal(e.abiertas[9], true)
      assert.deepEqual(Object.keys(e.secciones_abiertas), ['9|G · Envíos y pagos'])
      assert.equal(busqueda_actual(), '?v=T9.40')
    })

    test('con ?v= de un video que no existe queda en el recorrido, avisa y quita v de la URL', async function () {
      instalar_ventana('/recursos.html?v=NOEXISTE')
      await modulo_estado.iniciar()
      const e = modulo_estado.estado
      assert.equal(e.actual, null)
      assert.equal(e.toast, 'Ese video ya no está en el centro. Elegí por dónde seguir.')
      assert.equal(busqueda_actual(), '')
    })

    test('con sesión y avance, sin ?v= igual queda en el recorrido (ya no abre el primero sin terminar)', async function () {
      con_sesion(yo_con_progreso(['T0.1'], { 'T0.2': 40 }))
      await modulo_estado.iniciar()
      assert.equal(modulo_estado.estado.actual, null)
      assert.deepEqual(Object.keys(modulo_estado.estado.abiertas), [])
    })

    test('reintentar_carga sin video abierto sigue en el recorrido', async function () {
      await modulo_estado.iniciar()
      await modulo_estado.reintentar_carga()
      assert.equal(modulo_estado.estado.actual, null)
    })
  })

  describe('abrir_curso (CA7)', function () {
    test('con T1.1 terminado, abrir el curso 1 abre T1.2 y despliega la carpeta 1 y su subsección A', async function () {
      con_sesion(yo_con_progreso(['T1.1']))
      await modulo_estado.iniciar()
      modulo_estado.abrir_curso(1)
      const e = modulo_estado.estado
      assert.equal(e.actual, 'T1.2')
      assert.equal(e.abiertas[1], true)
      assert.equal(e.secciones_abiertas['1|A · El Listado y la ficha del artículo'], true)
      assert.equal(busqueda_actual(), '?v=T1.2')
    })

    test('un video a medias gana sobre el primero sin ver', async function () {
      con_sesion(yo_con_progreso(['T1.1'], { 'T1.4': 30 }))
      await modulo_estado.iniciar()
      modulo_estado.abrir_curso(1)
      assert.equal(modulo_estado.estado.actual, 'T1.4')
    })

    test('sin sesión, abrir el curso 9 abre T9.1', async function () {
      await modulo_estado.iniciar()
      modulo_estado.abrir_curso(9)
      const e = modulo_estado.estado
      assert.equal(e.actual, 'T9.1')
      assert.equal(e.abiertas[9], true)
    })

    test('con el curso completo abre su primer video', async function () {
      const todos = CATALOGO.videos
        .filter(function (v) {
          return v.carpeta === 7
        })
        .map(function (v) {
          return v.codigo
        })
      con_sesion(yo_con_progreso(todos))
      await modulo_estado.iniciar()
      modulo_estado.abrir_curso(7)
      assert.equal(modulo_estado.estado.actual, todos[0])
    })

    test('un curso que no existe no hace nada', async function () {
      await modulo_estado.iniciar()
      modulo_estado.abrir_curso(99)
      assert.equal(modulo_estado.estado.actual, null)
    })
  })

  describe('volver al recorrido (CA8)', function () {
    test('quita el video y la v de la URL, y deja la lista como estaba', function () {
      instalar_ventana('/recursos.html?v=T1.2&utm_source=x')
      const e = modulo_estado.estado
      e.actual = 'T1.2'
      e.abiertas = { 1: true }
      e.secciones_abiertas = { '1|A · El Listado y la ficha del artículo': true }
      modulo_estado.volver_al_recorrido()
      assert.equal(e.actual, null)
      assert.deepEqual(Object.keys(e.abiertas), ['1'])
      assert.equal(e.abiertas[1], true)
      assert.deepEqual(Object.keys(e.secciones_abiertas), ['1|A · El Listado y la ficha del artículo'])
      assert.equal(busqueda_actual(), '?utm_source=x')
    })
  })

  describe('subsecciones desplegables', function () {
    test('alternar_seccion despliega y pliega la subsección de una carpeta', function () {
      const e = modulo_estado.estado
      modulo_estado.alternar_seccion(3, 'B · Algo')
      assert.equal(e.secciones_abiertas['3|B · Algo'], true)
      modulo_estado.alternar_seccion(3, 'B · Algo')
      assert.equal(!!e.secciones_abiertas['3|B · Algo'], false)
    })

    test('abrir un video despliega su subsección sin plegar lo que ya estaba abierto', function () {
      const e = modulo_estado.estado
      modulo_estado.abrir_video('T1.1')
      modulo_estado.abrir_video('T9.40')
      assert.equal(e.abiertas[1], true)
      assert.equal(e.abiertas[9], true)
      assert.equal(e.secciones_abiertas['1|A · El Listado y la ficha del artículo'], true)
      assert.equal(e.secciones_abiertas['9|G · Envíos y pagos'], true)
    })
  })

  describe('"Siguiente" sigue el orden del recorrido', function () {
    test('siguiente_de: sigue la lista (T10.14 → T10.15), el último no tiene siguiente y un código raro tampoco', async function () {
      assert.equal(modulo_estado.siguiente_de('T10.14'), 'T10.15')
      assert.equal(modulo_estado.siguiente_de('T10.15'), 'T11.1')
      assert.equal(modulo_estado.siguiente_de('T12.31'), null)
      assert.equal(modulo_estado.siguiente_de('NOEXISTE'), null)
    })
  })
})
