import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA15 y CA20 de la misión videollamada-grabar-video (23/12/2026): los videos y las transcripciones de las videollamadas en el admin.
 *
 * Fija las funciones puras de `src/utils/videos_de_videollamada.js`, el comportamiento de `VideosDeLaVideollamada.vue` (se ejecuta su `<script>` con un
 * cliente HTTP de mentira, sin navegador), su montaje en los cuatro lugares y el panel de la llamada cuando sólo hay transcripción.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')
const RUTA_DEL_COMPONENTE = 'src/components/lead/VideosDeLaVideollamada.vue'

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga las utilidades recién cuando el test las necesita. */
async function cargar_util() {
	return import('../../src/utils/videos_de_videollamada.js')
}

/** Deja correr las promesas pendientes. */
function esperar() {
	return new Promise(function (listo) { setImmediate(listo) })
}

/**
 * Arma una instancia del componente sin Vue: ejecuta su `<script>` reemplazando los imports y le cuelga data, computed y methods a un objeto.
 *
 * @param {Object} props Props del componente.
 * @param {Object} responder `{get(url, opciones), post(url)}` que devuelven promesas.
 */
async function montar(props, responder) {
	const fuente = leer(RUTA_DEL_COMPONENTE)
	const script = fuente.split('<script>')[1].split('</script>')[0]
	const cuerpo = script.replace(/^import\s[\s\S]*?from\s+'[^']+'\s*$/gm, '').replace('export default', 'return')
	const util = await cargar_util()
	const pedidos = []
	const api = {
		get(url, opciones) {
			pedidos.push({ metodo: 'get', url: url, opciones: opciones || {} })
			return responder.get(url, opciones)
		},
		post(url, datos, opciones) {
			pedidos.push({ metodo: 'post', url: url, opciones: opciones || {} })
			return responder.post(url)
		},
	}
	const inyectados = Object.assign({ api: api, resolve_error_message: function () { return 'falló' }, CallSummaryPanel: {} }, util)
	const definicion = new Function(...Object.keys(inyectados), cuerpo)(...Object.values(inyectados))
	const vm = { emitidos: [] }
	Object.entries(definicion.props).forEach(function ([nombre, prop]) {
		vm[nombre] = nombre in props ? props[nombre] : prop.default
	})
	vm.$emit = function (nombre, valor) { vm.emitidos.push([nombre, valor]) }
	Object.entries(definicion.methods).forEach(function ([nombre, metodo]) { vm[nombre] = metodo.bind(vm) })
	Object.entries(definicion.computed || {}).forEach(function ([nombre, calculo]) {
		Object.defineProperty(vm, nombre, { get: calculo.bind(vm) })
	})
	Object.assign(vm, definicion.data.call(vm))
	const desmontar = function () { definicion.beforeUnmount.call(vm) }
	definicion.mounted.call(vm)
	await esperar()
	return { vm: vm, pedidos: pedidos, desmontar: desmontar }
}

/** Respuesta OK de axios. */
function ok(data) {
	return Promise.resolve({ data: data })
}

/** Video como lo manda la API. */
function video(cambios) {
	return Object.assign({ id: 7, origen: 'llamada', estado: 'listo', error: null, se_reintenta: false, puede_reintentar: false, bytes: 314572800, duracion_segundos: 2710, grabado_at: '2026-12-23T15:02:11-03:00' }, cambios || {})
}

test('texto_del_estado_del_video dice en palabras en qué está cada video', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_del_estado_del_video({ estado: 'esperando' }), 'Se guarda cuando termine la videollamada')
	assert.equal(util.texto_del_estado_del_video({ estado: 'pendiente' }), 'Guardando el video…')
	assert.equal(util.texto_del_estado_del_video({ estado: 'descargando' }), 'Guardando el video…')
	assert.equal(util.texto_del_estado_del_video({ estado: 'error', error: 'No hay lugar en el servidor', se_reintenta: false }), 'No se pudo guardar el video: No hay lugar en el servidor')
	assert.equal(util.texto_del_estado_del_video({ estado: 'error', error: 'HTTP 503', se_reintenta: true }), 'No se pudo guardar el video: HTTP 503. Se vuelve a intentar solo')
	assert.equal(util.texto_del_estado_del_video({ estado: 'sin_video', error: 'El bot no entró' }), 'El bot no grabó video: El bot no entró')
	assert.equal(util.texto_del_estado_del_video({ estado: 'listo' }), '')
	assert.equal(util.texto_del_estado_del_video(null), '')
})

test('tamaño y duración se leen como los diría una persona, y sin dato no se inventa nada', async () => {
	const util = await cargar_util()
	assert.equal(util.tamano_legible(314572800), '300 MB')
	assert.equal(util.tamano_legible(1288490189), '1,2 GB')
	assert.equal(util.tamano_legible(2048), '2 KB')
	assert.equal(util.tamano_legible(null), '')
	assert.equal(util.duracion_legible(2710), '45 min')
	assert.equal(util.duracion_legible(3900), '1 h 5 min')
	assert.equal(util.duracion_legible(40), '40 s')
	assert.equal(util.duracion_legible(null), '')
})

test('hay_que_refrescar sólo con videos pendientes o descargando', async () => {
	const util = await cargar_util()
	assert.equal(util.hay_que_refrescar([video({ estado: 'pendiente' })]), true)
	assert.equal(util.hay_que_refrescar([video(), video({ estado: 'descargando' })]), true)
	assert.equal(util.hay_que_refrescar([video(), video({ estado: 'error' }), video({ estado: 'esperando' })]), false)
	assert.equal(util.hay_que_refrescar([]), false)
	assert.equal(util.hay_que_refrescar(null), false)
})

test('transcripciones_para_mostrar omite sólo la llamada que ya se ve arriba', async () => {
	const util = await cargar_util()
	const lista = [{ origen: 'llamada', id: 12 }, { origen: 'diagnostico', id: 12 }, { origen: 'llamada', id: 3 }]
	assert.deepEqual(util.transcripciones_para_mostrar(lista, 12), [{ origen: 'diagnostico', id: 12 }, { origen: 'llamada', id: 3 }])
	assert.deepEqual(util.transcripciones_para_mostrar(lista, null), lista)
	assert.deepEqual(util.transcripciones_para_mostrar(undefined, null), [])
})

test('es_solo_transcripcion distingue una llamada sin resumen de un resumen de verdad', async () => {
	const util = await cargar_util()
	assert.equal(util.es_solo_transcripcion({ transcripcion_completa: 'Lucas: Hola' }), true)
	assert.equal(util.es_solo_transcripcion({ transcripcion_completa: 'Lucas: Hola', escenario_cierre: null }), false)
	assert.equal(util.es_solo_transcripcion({ resumen_general: 'x' }), false)
	assert.equal(util.es_solo_transcripcion(null), false)
})

test('el componente pide la lista del lead (o del diagnóstico) y sin contenido o con 403/404 no muestra nada', async () => {
	const lead = await montar({ lead_id: 5, lead_call_id: 12 }, { get: function () { return ok({ videos: [], transcripciones: [] }) } })
	assert.equal(lead.pedidos[0].url, 'lead/5/videollamada-videos')
	assert.deepEqual(lead.pedidos[0].opciones.params, { lead_call_id: 12 })
	assert.deepEqual(lead.pedidos[0].opciones.silent_error_statuses, [403, 404, 405])
	assert.equal(lead.vm.hay_contenido, false)
	assert.deepEqual(lead.vm.emitidos, [['cargado', 0]])
	lead.desmontar()

	const diagnostico = await montar({ cuestionario_id: 9 }, { get: function () { return ok({ videos: [video()] }) } })
	assert.equal(diagnostico.pedidos[0].url, 'cuestionarios/9/videollamada-videos')
	assert.equal(diagnostico.vm.hay_contenido, true)
	diagnostico.desmontar()

	const negado = await montar({ lead_id: 5 }, { get: function () { return Promise.reject({ response: { status: 403 } }) } })
	assert.equal(negado.vm.hay_contenido, false)
	assert.deepEqual(negado.vm.emitidos, [])
	negado.desmontar()
})

test('las transcripciones sólo se listan si se piden, y el texto se trae recién al desplegarlas', async () => {
	const respuestas = {
		get: function (url) {
			if (url.indexOf('videollamada-transcripciones') !== -1) {
				return ok({ transcripcion: 'Lucas: Hola' })
			}
			return ok({ videos: [], transcripciones: [{ origen: 'llamada', id: 12, fecha: '2026-12-23T15:00:00-03:00' }] })
		},
	}
	const sin_pedirlas = await montar({ lead_id: 5 }, respuestas)
	assert.equal(sin_pedirlas.vm.hay_contenido, false)
	sin_pedirlas.desmontar()

	const panel = await montar({ lead_id: 5, con_transcripciones: true }, respuestas)
	assert.equal(panel.vm.hay_contenido, true)
	assert.equal(panel.pedidos.length, 1, 'el texto no se pide al cargar')
	panel.vm.desplegar(panel.vm.transcripciones_visibles[0])
	await esperar()
	assert.equal(panel.pedidos[1].url, 'lead/5/videollamada-transcripciones/llamada/12')
	assert.deepEqual(panel.vm.textos['llamada-12'].resumen, { transcripcion_completa: 'Lucas: Hola' })
	panel.desmontar()
})

test('«Ver video» pide el enlace recién al tocarlo y, si el video falla, pide otro una sola vez', async () => {
	let veces = 0
	const panel = await montar({ lead_id: 5 }, {
		get: function (url) {
			if (url.indexOf('/enlace') !== -1) {
				veces++
				return ok({ url: 'https://admin.test/v?sig=' + veces, descarga_url: 'https://admin.test/d' })
			}
			return ok({ videos: [video()] })
		},
	})
	assert.equal(veces, 0)
	panel.vm.ver_video(panel.vm.videos[0])
	await esperar()
	assert.equal(panel.pedidos[1].url, 'videollamada-videos/7/enlace')
	assert.equal(panel.vm.reproductores[7], 'https://admin.test/v?sig=1')
	panel.vm.on_video_error(panel.vm.videos[0])
	await esperar()
	assert.equal(panel.vm.reproductores[7], 'https://admin.test/v?sig=2')
	panel.vm.on_video_error(panel.vm.videos[0])
	await esperar()
	assert.equal(veces, 2)
	assert.match(panel.vm.avisos[7], /No se pudo reproducir/)
	panel.desmontar()
})

test('«Reintentar» manda el POST, muestra el video de nuevo en camino y prende el refresco; al desmontar se apaga', async () => {
	globalThis.document = { hidden: false }
	const panel = await montar({ lead_id: 5 }, {
		get: function () { return ok({ videos: [video({ estado: 'error', puede_reintentar: true })] }) },
		post: function () { return ok({ video: video({ estado: 'pendiente' }) }) },
	})
	assert.equal(panel.vm.temporizador, null, 'sin videos en camino no se refresca')
	panel.vm.reintentar(panel.vm.videos[0])
	await esperar()
	assert.equal(panel.pedidos[1].url, 'videollamada-videos/7/reintentar')
	assert.equal(panel.vm.videos[0].estado, 'pendiente')
	assert.notEqual(panel.vm.temporizador, null)
	panel.desmontar()
	assert.equal(panel.vm.temporizador, null)
})

test('VideosDeLaVideollamada.vue reproduce con adelanto, refresca cada 30 s y no usa async/await', () => {
	const fuente = leer(RUTA_DEL_COMPONENTE)
	assert.match(fuente, /<video\b[^>]*\bcontrols\b[^>]*\bplaysinline\b[^>]*preload="metadata"/)
	assert.match(fuente, /REFRESCO_EN_MS\s*=\s*30000/)
	assert.match(fuente, /document\.hidden/)
	assert.match(fuente, /Ver video/)
	assert.match(fuente, /Descargar/)
	assert.match(fuente, /Reintentar/)
	assert.match(fuente, /min-height:\s*44px/)
	assert.equal(/\basync\b|\bawait\b/.test(fuente), false)
})

test('el componente está montado en los cuatro lugares', () => {
	const resumen = leer('src/components/lead/resumen/Index.vue')
	assert.match(resumen, /<videos-de-la-videollamada[^>]*:lead_id="record\.id"[^>]*:con_transcripciones="true"/)
	const ficha = leer('src/components/pipeline/OpportunityModal.vue')
	const uso = ficha.match(/<videos-de-la-videollamada[\s\S]*?\/>/)
	assert.ok(uso, 'en la ficha de la oportunidad')
	assert.match(uso[0], /subject_type === 'lead'/)
	assert.match(uso[0], /:lead_id="opportunity\.lead_id"/)
	assert.match(uso[0], /:con_transcripciones="true"/)
	assert.match(uso[0], /:omitir_llamada_id=/)
	assert.match(leer('src/components/diagnosticos/GrabacionDeLaReunion.vue'), /<videos-de-la-videollamada[\s\S]*?:cuestionario_id="cuestionario\.id"/)
	assert.match(leer('src/components/closer/CloserCallRow.vue'), /<videos-de-la-videollamada/)
})

test('el panel del closer no pide videos hasta abrir el modal', () => {
	const fuente = leer('src/components/closer/CloserCallRow.vue')
	assert.match(fuente, /v-if="call\.recall_bot_id"/)
	assert.match(fuente, /Video de la llamada/)
	assert.match(fuente, /<videos-de-la-videollamada[^>]*v-if="video_expanded"[^>]*:lead_call_id="call\.id"/)
	assert.match(fuente, /video_expanded: false/)
})

test('con sólo transcripción no hay encabezado ni «Sin determinar», y el botón de la transcripción no cambia de texto', () => {
	const panel = leer('src/components/lead/resumen/CallSummaryPanel.vue')
	assert.match(panel, /es_solo_transcripcion/)
	assert.match(panel, /<div v-if="!solo_transcripcion"/)
	assert.match(panel, /Ver transcripción completa/)
})

test('ningún cartel promete un resumen que ya no se arma', () => {
	assert.equal(/resumen de la llamada del closer aún no está disponible/.test(leer('src/components/lead/resumen/Index.vue')), false)
	const ficha = leer('src/components/pipeline/OpportunityModal.vue')
	assert.equal(/El resumen de la llamada todavía no está disponible/.test(ficha), false)
	assert.match(ficha, /v-if="!call\.call_summary && !call\.transcript"[^>]*>La transcripción de la llamada todavía no está disponible\./)
})

test('la ficha no repite en «Transcripciones» la llamada anterior que ya muestra con su resumen', async () => {
	const util = await cargar_util()
	const anterior = { id: 3, call_summary: { transcripcion_completa: 'Lucas: Antes' } }
	assert.deepEqual(util.llamadas_ya_mostradas({ id: 12, transcript: 'Lucas: Hola', previous_summary: anterior }), [12, 3])
	assert.deepEqual(util.llamadas_ya_mostradas({ id: 12, transcript: null, previous_summary: anterior }), [3])
	// Resumen viejo sin transcripción adentro: la lista sigue siendo el único lugar donde leerla.
	assert.deepEqual(util.llamadas_ya_mostradas({ id: 12, transcript: null, previous_summary: { id: 3, call_summary: { resumen_general: 'x' } } }), [])
	assert.deepEqual(util.llamadas_ya_mostradas(null), [])
	const lista = [{ origen: 'llamada', id: 12 }, { origen: 'llamada', id: 3 }, { origen: 'diagnostico', id: 3 }]
	assert.deepEqual(util.transcripciones_para_mostrar(lista, [12, 3]), [{ origen: 'diagnostico', id: 3 }])
	assert.match(leer('src/components/pipeline/OpportunityModal.vue'), /llamadas_ya_mostradas\(this\.call\)/)
})

test('los botones de la transcripción miden 44 px en táctil (hasta 1024 px)', () => {
	const panel = leer('src/components/lead/resumen/CallSummaryPanel.vue')
	assert.match(panel, /@media \(max-width: 1024px\)\n\t\.call-summary-panel__acciones \.btn\n\t\tmin-height: 44px/)
})
