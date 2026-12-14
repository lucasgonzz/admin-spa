/**
 * Pruebas de aceptación de los minutos vistos en el resumen de "Tu recorrido" (misión recursos-minutos-recorrido).
 *
 * Se renderiza el `Index.vue` REAL del recorrido (y con él el `ResumenRecorrido.vue` y las tarjetas reales) con Vue SSR
 * (`renderToString`). Los componentes los compila Vite (`ssrLoadModule` con `@vitejs/plugin-vue`, sin watcher ni HMR,
 * como `estado-recorrido.test.mjs`) en el mismo grafo de módulos que `estado.js`: así cada caso arma el catálogo, la
 * sesión y el progreso en el `estado` real de la página y el componente los lee igual que en el navegador. No se
 * simula ningún componente ni función del centro.
 *
 * Cubre:
 * - CA1: con sesión sigue el contador "n de N videos vistos" con su barra y aparece "X de Y minutos vistos".
 * - CA2: un video terminado (con el criterio actual: marcado o con ≥ 90 %) suma su duración entera; uno a medias suma
 *   la fracción ya registrada de SU duración; se suman los videos de todos los cursos; los segundos se suman antes de
 *   pasar a minutos y los minutos salen en español (es-AR) con hasta un decimal.
 * - CA3: con todo completo se ven las dos cuentas y el mensaje de finalización; sin sesión, el flujo de invitado de
 *   siempre y ninguna métrica personal.
 *
 * Se corren con `node --test tests/recursos/resumen-recorrido.test.mjs`.
 */
import { test, describe, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

const RAIZ = fileURLToPath(new URL('../../', import.meta.url))

/** Servidor de Vite que sólo compila módulos. */
let servidor = null
/** `estado.js` real de la página (el mismo que importa el componente). */
let modulo_estado = null
/** Componente `Index.vue` del recorrido. */
let Recorrido = null
/** Componente `ResumenRecorrido.vue`. */
let ResumenRecorrido = null

/** Usuario con sesión, como lo deja `recursos/yo`. */
const USUARIO = { nombre: 'Dueña', nombre_pila: 'Dueña', es_dueno: true, negocio: 'Kiosco' }

/**
 * Catálogo chico de dos cursos con duraciones conocidas (en segundos, con decimales como el catálogo real).
 * Total: 120 + 90 + 300 + 30 = 540 s = 9 min.
 */
const CARPETAS = [
  { nro: 0, nombre: 'Empezá por acá' },
  { nro: 1, nombre: 'Tus artículos' },
]
const VIDEOS = [
  { codigo: 'T0.1', titulo: 'Bienvenida', carpeta: 0, seccion: 'A · Empezar', orden: 1, duracion: 120 },
  { codigo: 'T0.2', titulo: 'El menú', carpeta: 0, seccion: 'A · Empezar', orden: 2, duracion: 90 },
  { codigo: 'T1.1', titulo: 'Cargar un artículo', carpeta: 1, seccion: 'A · Listado', orden: 1, duracion: 300 },
  { codigo: 'T1.2', titulo: 'Buscar un artículo', carpeta: 1, seccion: 'A · Listado', orden: 2, duracion: 30 },
]

/**
 * Progreso terminado (marcado por el servidor).
 * @returns {Object}
 */
function hecho() {
  return { porcentaje: 100, posicion: 0, terminado: true }
}

/**
 * Progreso a medias con el porcentaje que ya registró el servidor.
 * @param {number} porcentaje 0–100.
 * @returns {Object}
 */
function a_medias(porcentaje) {
  return { porcentaje: porcentaje, posicion: 10, terminado: false }
}

/**
 * Deja el estado de la página con el catálogo, la sesión y el progreso dados.
 * @param {Object} opciones `{ carpetas, videos, usuario, progreso }`.
 * @returns {void}
 */
function preparar(opciones) {
  const e = modulo_estado.estado
  e.carpetas = opciones.carpetas || CARPETAS
  e.videos = (opciones.videos || VIDEOS).map(function (v, i) {
    return Object.assign({ i: i }, v)
  })
  e.usuario = opciones.usuario === undefined ? USUARIO : opciones.usuario
  e.progreso = opciones.progreso || {}
}

/**
 * Pasa el HTML renderizado a texto plano: sin etiquetas ni comentarios y con los espacios colapsados.
 * @param {string} html
 * @returns {string}
 */
function a_texto(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Renderiza el recorrido real con el estado actual.
 * @returns {Promise<{ html: string, texto: string }>}
 */
async function renderizar_recorrido() {
  const html = await renderToString(createSSRApp(Recorrido))
  return { html: html, texto: a_texto(html) }
}

describe('resumen del recorrido: minutos vistos', function () {
  before(async function () {
    const { createServer } = await import('vite')
    const vue = (await import('@vitejs/plugin-vue')).default
    servidor = await createServer({
      configFile: false,
      root: RAIZ,
      plugins: [vue()],
      // Sin vigilar archivos ni HMR (ver estado-recorrido.test.mjs: cada watcher gasta una instancia de inotify).
      server: { middlewareMode: true, watch: null, hmr: false },
      appType: 'custom',
      logLevel: 'error',
      optimizeDeps: { noDiscovery: true, include: [] },
    })
    modulo_estado = await servidor.ssrLoadModule('/src/recursos/estado.js')
    Recorrido = (await servidor.ssrLoadModule('/src/recursos/components/recorrido/Index.vue')).default
    ResumenRecorrido = (await servidor.ssrLoadModule('/src/recursos/components/recorrido/ResumenRecorrido.vue')).default
  })

  after(async function () {
    if (servidor) {
      await servidor.close()
    }
  })

  beforeEach(function () {
    preparar({})
  })

  test('CA1: con sesión conserva "n de N videos vistos" con su barra y suma "X de Y minutos vistos"', async function () {
    preparar({ progreso: { 'T0.1': hecho() } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /1 de 4 videos vistos/)
    assert.match(r.html, /rr-barra/, 'la barra de videos sigue estando')
    assert.match(r.texto, /2 de 9 minutos vistos/)
  })

  test('CA1: con sesión y nada visto muestra "0 de Y minutos vistos"', async function () {
    preparar({ progreso: {} })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /0 de 4 videos vistos/)
    assert.match(r.texto, /0 de 9 minutos vistos/)
  })

  test('CA2: un video completo cuenta su duración entera', async function () {
    // T1.1 dura 300 s: 5 minutos.
    preparar({ progreso: { 'T1.1': hecho() } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /5 de 9 minutos vistos/)
  })

  test('CA2: un video con ≥ 90 % (terminado con el criterio actual) cuenta entero, no su fracción', async function () {
    // T1.1 al 95 %: con el criterio actual está terminado, así que suma los 300 s (5 min) y no 285 s (4,8 min).
    preparar({ progreso: { 'T1.1': a_medias(95) } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /1 de 4 videos vistos/)
    assert.match(r.texto, /5 de 9 minutos vistos/)
  })

  test('CA2: un video a medias suma la fracción registrada de SU duración', async function () {
    // T1.1 (300 s) al 50 % = 150 s = 2,5 min. No cuenta como video visto.
    preparar({ progreso: { 'T1.1': a_medias(50) } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /0 de 4 videos vistos/)
    assert.match(r.texto, /2,5 de 9 minutos vistos/)
  })

  test('CA2: la fracción se pondera por la duración de cada video, no por cantidad de videos', async function () {
    // T1.1 (300 s) al 20 % = 60 s y T1.2 (30 s) al 20 % = 6 s: 66 s = 1,1 min.
    preparar({ progreso: { 'T1.1': a_medias(20), 'T1.2': a_medias(20) } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /1,1 de 9 minutos vistos/)
  })

  test('CA2: suma los videos de cursos distintos', async function () {
    // Curso 0: T0.1 terminado (120 s) + T0.2 al 40 % (36 s). Curso 1: T1.2 terminado (30 s) + T1.1 al 10 % (30 s).
    // 120 + 36 + 30 + 30 = 216 s = 3,6 min.
    preparar({ progreso: { 'T0.1': hecho(), 'T0.2': a_medias(40), 'T1.1': a_medias(10), 'T1.2': hecho() } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /2 de 4 videos vistos/)
    assert.match(r.texto, /3,6 de 9 minutos vistos/)
  })

  test('CA2: suma los segundos antes de pasar a minutos y redondea a un decimal', async function () {
    // Tres videos de 40 s terminados: 120 s = 2 min. Convertidos uno por uno a un decimal darían 0,7 × 3 = 2,1.
    // Total: 40 × 3 + 20 = 140 s = 2,333… → 2,3 min.
    const videos = [
      { codigo: 'A.1', titulo: 'Uno', carpeta: 0, seccion: 'A', orden: 1, duracion: 40 },
      { codigo: 'A.2', titulo: 'Dos', carpeta: 0, seccion: 'A', orden: 2, duracion: 40 },
      { codigo: 'B.1', titulo: 'Tres', carpeta: 1, seccion: 'A', orden: 1, duracion: 40 },
      { codigo: 'B.2', titulo: 'Cuatro', carpeta: 1, seccion: 'A', orden: 2, duracion: 20 },
    ]
    preparar({ videos: videos, progreso: { 'A.1': hecho(), 'A.2': hecho(), 'B.1': hecho() } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /3 de 4 videos vistos/)
    assert.match(r.texto, /(^|[^\d,])2 de 2,3 minutos vistos/)
  })

  test('CA2: con duraciones con decimales muestra hasta un decimal en es-AR (coma decimal, sin ceros de más)', async function () {
    // Total: 136,3 + 136,9 + 116,7 = 389,9 s = 6,498… → 6,5 min. Visto: T0.1 entero = 136,3 s = 2,27… → 2,3 min.
    const videos = [
      { codigo: 'T0.1', titulo: 'Bienvenida', carpeta: 0, seccion: 'A', orden: 1, duracion: 136.3 },
      { codigo: 'T0.2', titulo: 'El menú', carpeta: 0, seccion: 'A', orden: 2, duracion: 136.9 },
      { codigo: 'T1.1', titulo: 'Artículos', carpeta: 1, seccion: 'A', orden: 1, duracion: 116.7 },
    ]
    preparar({ videos: videos, progreso: { 'T0.1': hecho() } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /2,3 de 6,5 minutos vistos/)
    assert.doesNotMatch(r.texto, /\d\.\d+ minutos|,\d\d+ (de|minutos)/, 'nada de punto decimal ni más de un decimal')
  })

  test('CA3: con todo completo se ven las dos cuentas y el mensaje de finalización', async function () {
    preparar({ progreso: { 'T0.1': hecho(), 'T0.2': hecho(), 'T1.1': hecho(), 'T1.2': hecho() } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /4 de 4 videos vistos/)
    assert.match(r.texto, /9 de 9 minutos vistos/)
    assert.match(r.texto, /Completaste todos los cursos/)
  })

  test('CA3: sin sesión sigue el flujo de invitado y no muestra métricas personales', async function () {
    // Aunque quedara progreso en el estado, sin usuario no hay avance que mostrar.
    preparar({ usuario: null, progreso: { 'T0.1': hecho(), 'T1.1': a_medias(50) } })
    const r = await renderizar_recorrido()
    assert.match(r.texto, /Empezar por el curso 0/)
    assert.match(r.texto, /para guardar tu avance/)
    assert.doesNotMatch(r.texto, /minutos vistos/)
    assert.doesNotMatch(r.texto, /videos? vistos?/)
  })

  test('ResumenRecorrido: con segundos_vistos y segundos_totales escribe "X de Y minutos vistos" en es-AR', async function () {
    // 5430 s = 90,5 min; 22710 s = 378,5 min.
    const app = createSSRApp({
      render: function () {
        return h(ResumenRecorrido, {
          con_sesion: true,
          vistos: 40,
          total: 379,
          segundos_vistos: 5430,
          segundos_totales: 22710,
          curso: { nro: 1, nombre: 'Tus artículos' },
          siguiente: { codigo: 'T1.1', titulo: 'Cargar un artículo' },
          hay_avance: true,
        })
      },
    })
    const texto = a_texto(await renderToString(app))
    assert.match(texto, /40 de 379 videos vistos/)
    assert.match(texto, /90,5 de 378,5 minutos vistos/)
  })
})
