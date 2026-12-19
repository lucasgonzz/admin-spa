/** Cursos del inicio y Bitácora. Usamos los componentes reales con el catálogo publicado, sin red. */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'

/** Catálogo reducido de los 379 videos y sus duraciones originales. */
const catalog = JSON.parse(readFileSync(new URL('./catalogo-recorrido.json', import.meta.url)))
const original = { fetch: globalThis.fetch, window: globalThis.window, setInterval: globalThis.setInterval }
let server, resources, Home, Detail, Library, location, response

/** Instala una ventana con URL real y simula sólo el servidor. */
before(async () => {
  globalThis.window = {
    get location() { return location },
    history: { replaceState(_state, _title, href) { location = new URL(href, location) } },
    localStorage: { getItem: () => null, removeItem() {} },
  }
  globalThis.fetch = async (url) => ({
    ok: true, status: 200,
    text: async () => JSON.stringify(url.endsWith('recursos/catalogo') ? response : {}),
  })
  // El temporizador de envío no hace falta en SSR.
  globalThis.setInterval = () => 0
  server = await createServer({
    configFile: false, plugins: [vue()], appType: 'custom',
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  resources = await server.ssrLoadModule('/src/recursos/estado.js')
  Home = (await server.ssrLoadModule('/src/recursos/components/recorrido/Index.vue')).default
  Detail = (await server.ssrLoadModule('/src/recursos/components/DetalleVideo.vue')).default
  Library = (await server.ssrLoadModule('/src/recursos/components/BarraCarpetas.vue')).default
})

after(async () => {
  if (server) await server.close()
  Object.assign(globalThis, original)
})

beforeEach(async () => {
  location = new URL('https://recursos.test/?utm_source=demo')
  response = catalog
  Object.assign(resources.estado, { usuario: null, progreso: {}, abiertas: {}, secciones_abiertas: {} })
  await resources.iniciar()
})

/** Renderiza la vista o el detalle actual y devuelve sólo su contenido legible. */
async function content(component) {
  const props = component === Detail ? { video: resources.video_por_codigo(resources.estado.actual) } : {}
  return (await renderToString(createSSRApp(component, props))).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Invoca la misma acción que recibe el número desde la tarjeta de la portada. */
function openCourse(number) {
  Home.methods.abrir_curso(number)
}

test('CA1 · la Bitácora conserva todas las carpetas, los 379 videos y la navegación individual', async () => {
  const library = await content(Library)
  for (const folder of catalog.carpetas) assert.ok(library.includes(folder.nombre))
  assert.equal(resources.estado.videos.length, 379)
  assert.ok(resources.estado.buscador)
  assert.equal(resources.siguiente_de('T1.1'), 'T1.2')
  assert.match(library, /Bitácora/)
})

test('CA2 · la portada diferencia Cursos y Bitácora y suma solo 68 lecciones en 13 cursos', async () => {
  resources.estado.usuario = { nombre: 'Ana' }
  resources.estado.progreso = { 'T1.4': { terminado: true }, 'T1.1': { terminado: true } }
  const home = await content(Home)
  assert.match(home, /1 de 68 videos vistos/)
  assert.match(home, /de 122 minutos vistos/)
  assert.equal((home.match(/Curso \d+/g) || []).length, 13)
  assert.match(home, /Bitácora/)
  assert.match(home, /Prepará tu Listado/)
})

test('CA2 · Listado incluye columnas y tamaño, artículos, precios, listas, imágenes, depósitos y actualizaciones', async () => {
  openCourse(1)
  assert.equal(resources.estado.actual, 'T1.1')
  assert.equal(resources.siguiente_de('T1.1'), 'T0.14')
  const text = await content(Detail)
  for (const topic of [/columnas/i, /tamaño/i, /categoría/i, /imagen/i, /listas de precios/i, /stock/i, /depósitos/i, /actualizar/i]) {
    assert.match(text, topic)
  }
  assert.match(text, /1 de 11/)
})

test('CA2 · Vender explica el diseño desde ABM y la activación real con Soporte', async () => {
  openCourse(2)
  const text = await content(Detail)
  for (const topic of [/diseño/i, /ABM/, /delegación/i, /certificados/i, /Soporte/, /ARCA/, /punto de venta/i]) {
    assert.match(text, topic)
  }
  assert.equal(resources.siguiente_de('T2.49'), 'T11.28')
})

test('CA2 · en Ventas, de la impresión se pasa a personalizar el PDF', async () => {
  openCourse(3)
  assert.equal(resources.siguiente_de('T3.1'), 'T3.7')
  assert.equal(resources.siguiente_de('T3.7'), 'T3.20')
  assert.equal(resources.siguiente_de('T3.20'), 'T11.39')
  assert.equal(resources.siguiente_de('T11.39'), 'T11.40')
  assert.match(await content(Detail), /PDF/)
})

test('CA2 · Continuar prioriza una lección a medias de otro módulo, sin contar un tutorial ajeno', async () => {
  resources.estado.usuario = { nombre: 'Ana' }
  resources.estado.progreso = { 'T1.4': { porcentaje: 50 }, 'T11.19': { porcentaje: 25 } }
  assert.match(await content(Home), /Continuar Prepará tu Listado/)
  openCourse(1)
  assert.equal(resources.estado.actual, 'T11.19')
  assert.equal(location.searchParams.get('curso'), '1')
  assert.equal(resources.siguiente_de('T11.19'), 'T1.2')
})

test('CA1 y CA2 · las URLs del curso conservan el orden al recargar y la Bitácora sale del curso aun en el mismo video', async () => {
  location.search = '?v=T0.14&curso=1&utm_source=demo'
  await resources.iniciar()
  assert.equal(resources.siguiente_de('T0.14'), 'T11.19')
  resources.abrir_video('T0.14')
  assert.equal(resources.siguiente_de('T0.14'), 'T0.15')
  assert.equal(location.search, '?v=T0.14&utm_source=demo')
  openCourse(0)
  assert.equal(location.searchParams.get('curso'), '0')
  resources.volver_al_recorrido()
  assert.equal(location.search, '?utm_source=demo')
})

test('CA1 · un identificador de curso incompatible no rompe ni altera el enlace individual', async () => {
  location.search = '?v=T1.4&curso=3'
  await resources.iniciar()
  assert.equal(resources.estado.actual, 'T1.4')
  assert.equal(resources.siguiente_de('T1.4'), 'T1.5')
  assert.equal(location.search, '?v=T1.4')
})

test('CA2 · si falta un video publicado el curso salta la lección sin inventar enlaces ni mezclar tutoriales', async () => {
  response = { ...catalog, videos: catalog.videos.filter(v => v.codigo !== 'T0.14') }
  await resources.cargar_catalogo()
  openCourse(1)
  assert.equal(resources.siguiente_de('T1.1'), 'T11.19')
  assert.match(await content(Detail), /1 de 10/)
  assert.equal(resources.estado.videos.length, 378)
})
