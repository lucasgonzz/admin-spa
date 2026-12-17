import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA30, CA31, CA32 y CA34 de la misión diagnostico-whatsapp-auto (13/12/2026), SPA-1: el panel «Ver conversación de WhatsApp» dentro
 * del módulo Diagnósticos. Este archivo fija
 *  - CA30: `separar_burbujas`, `nuevo_op` y `op_para_reintento` de `src/utils/conversacion_diagnostico.js`;
 *  - CA31: `etiqueta_del_envio` (texto de cada uno de los 11 estados de un envío por WhatsApp Web);
 *  - CA32: `canal_de_envio` y `puede_grabar_audio` (por dónde sale el mensaje según la ventana de 24 h);
 *  - CA34: `marcas_de_whatsapp`, `cuestionario_del_query`, `url_de_la_conversacion`, y que el detalle, la lista y el orquestador
 *    de Diagnósticos están cableados (verificado por regex sobre la fuente, como hace `diagnosticos.test.mjs`).
 *
 * Contratos de las funciones (los fija este archivo; el contrato HTTP es C1 de `.mision/PLAN.md`, MC-2):
 *  - `etiqueta_del_envio(envio)`: `envio` es el objeto `Envio` de C1 (`estado`, `programado_para`, …); devuelve el texto.
 *  - `canal_de_envio(ventana, worker)`: `ventana` = `{abierta, vence_at}` y `worker` = `{ultimo_latido_at, vinculado, activo}` de la
 *    respuesta de `GET cuestionarios/{id}/conversacion`; devuelve `{canal, texto}`.
 *  - `puede_grabar_audio(ventana)`: sólo con la ventana abierta.
 *  - `op_para_reintento(intento_anterior, burbujas)`: `intento_anterior` = `{op, burbujas}` o null; reusa el `op` si las burbujas
 *    no cambiaron (reintento idempotente) y, si no, genera uno nuevo.
 *
 * Va en rojo hasta que se implemente: el util, el prop del detalle, las marcas de la lista y la carpeta `conversacion/` todavía no existen.
 */

// Las horas se muestran en hora argentina (UTC-3) sin depender de la zona de la máquina: el test corre el proceso en UTC.
process.env.TZ = 'UTC'

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga el módulo recién cuando el test lo necesita, para que el rojo sea por «módulo inexistente». */
async function cargar_util() {
	return await import('../../src/utils/conversacion_diagnostico.js')
}

/** Los 11 estados de un envío por WhatsApp Web (API-1 de `.mision/PLAN.md`). */
const ESTADOS_DEL_ENVIO = [
	'programado', 'reclamado', 'enviado', 'no_tiene_whatsapp', 'fallo', 'incierto',
	'vencido', 'cancelado', 'omitido_ya_contactado', 'omitido_ya_escribio', 'omitido_duplicado',
]

// ---------------------------------------------------------------------------------------------
// CA30 — burbujas y op
// ---------------------------------------------------------------------------------------------

test('CA30: separar_burbujas parte por líneas en blanco, recorta y descarta vacíos', async () => {
	const { separar_burbujas } = await cargar_util()
	assert.deepEqual(separar_burbujas('  hola\n\n\nqué tal \n\n'), ['hola', 'qué tal'])
	assert.deepEqual(separar_burbujas('una sola'), ['una sola'])
	// Un salto simple no parte la burbuja: es el mismo mensaje en dos renglones.
	assert.deepEqual(separar_burbujas('renglón uno\nrenglón dos\n\notra'), ['renglón uno\nrenglón dos', 'otra'])
})

test('CA30: separar_burbujas devuelve [] con vacío, solo espacios o valores no texto', async () => {
	const { separar_burbujas } = await cargar_util()
	assert.deepEqual(separar_burbujas(''), [])
	assert.deepEqual(separar_burbujas('  \n\n   \n'), [])
	assert.deepEqual(separar_burbujas(null), [])
	assert.deepEqual(separar_burbujas(undefined), [])
})

test('CA30: separar_burbujas devuelve como máximo 6 burbujas', async () => {
	const { separar_burbujas } = await cargar_util()
	const texto = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].join('\n\n')
	assert.deepEqual(separar_burbujas(texto), ['a', 'b', 'c', 'd', 'e', 'f'])
})

test('CA30: nuevo_op cumple el formato del contrato y no se repite', async () => {
	const { nuevo_op } = await cargar_util()
	const formato = /^[A-Za-z0-9._:-]{8,80}$/
	const vistos = new Set()
	for (let i = 0; i < 50; i++) {
		const op = nuevo_op()
		assert.match(op, formato)
		vistos.add(op)
	}
	assert.equal(vistos.size, 50, 'dos llamadas devolvieron el mismo op')
})

test('CA30: op_para_reintento reusa el op si las burbujas no cambiaron y genera otro si cambiaron', async () => {
	const { op_para_reintento, nuevo_op } = await cargar_util()
	const formato = /^[A-Za-z0-9._:-]{8,80}$/
	const anterior = { op: nuevo_op(), burbujas: ['hola', 'qué tal'] }
	assert.equal(op_para_reintento(anterior, ['hola', 'qué tal']), anterior.op)
	const distinto = op_para_reintento(anterior, ['hola', 'qué tal?'])
	assert.notEqual(distinto, anterior.op)
	assert.match(distinto, formato)
	// Sin intento previo siempre hay un op nuevo y válido.
	assert.match(op_para_reintento(null, ['hola']), formato)
})

// ---------------------------------------------------------------------------------------------
// CA31 — etiqueta del envío
// ---------------------------------------------------------------------------------------------

test('CA31: etiqueta_del_envio devuelve los textos fijados del plan', async () => {
	const { etiqueta_del_envio } = await cargar_util()
	assert.equal(etiqueta_del_envio({ estado: 'vencido' }), 'No salió a tiempo: mandalo vos')
	assert.equal(etiqueta_del_envio({ estado: 'incierto' }), 'No sabemos si salió: revisá el chat antes de reenviar')
	// 14:37 en Argentina (UTC-3) aunque el proceso corra en UTC.
	assert.equal(etiqueta_del_envio({ estado: 'programado', programado_para: '2026-12-13T14:37:00-03:00' }), 'Programado para las 14:37')
	assert.equal(etiqueta_del_envio({ estado: 'programado', programado_para: '2026-12-13T17:37:00Z' }), 'Programado para las 14:37')
})

test('CA31: etiqueta_del_envio tiene un texto propio y no vacío para cada uno de los 11 estados', async () => {
	const { etiqueta_del_envio } = await cargar_util()
	const textos = ESTADOS_DEL_ENVIO.map(function (estado) {
		const texto = etiqueta_del_envio({ estado: estado, programado_para: '2026-12-13T14:37:00-03:00' })
		assert.equal(typeof texto, 'string', 'estado ' + estado)
		assert.ok(texto.trim().length > 0, 'estado ' + estado + ' sin texto')
		return texto
	})
	assert.equal(new Set(textos).size, ESTADOS_DEL_ENVIO.length, 'hay dos estados con el mismo texto')
})

test('CA31: etiqueta_del_envio no revienta con un estado desconocido o un envío vacío', async () => {
	const { etiqueta_del_envio } = await cargar_util()
	assert.equal(typeof etiqueta_del_envio({ estado: 'inventado' }), 'string')
	assert.equal(typeof etiqueta_del_envio(null), 'string')
})

// ---------------------------------------------------------------------------------------------
// CA32 — canal de envío y audio
// ---------------------------------------------------------------------------------------------

test('CA32: canal_de_envio con la ventana abierta sale por WhatsApp (cloud_api) con la hora de cierre', async () => {
	const { canal_de_envio } = await cargar_util()
	const ventana = { abierta: true, vence_at: '2026-12-13T15:30:00-03:00' }
	assert.deepEqual(canal_de_envio(ventana, { activo: true }), { canal: 'cloud_api', texto: 'Sale por WhatsApp, ventana abierta hasta 15:30' })
	// El estado del worker no cambia nada si la ventana está abierta.
	assert.deepEqual(canal_de_envio(ventana, { activo: false }), { canal: 'cloud_api', texto: 'Sale por WhatsApp, ventana abierta hasta 15:30' })
})

test('CA32: canal_de_envio con la ventana cerrada sale por WhatsApp Web', async () => {
	const { canal_de_envio } = await cargar_util()
	assert.deepEqual(
		canal_de_envio({ abierta: false, vence_at: null }, { activo: true, vinculado: true }),
		{ canal: 'whatsapp_web', texto: 'Ventana cerrada: sale por WhatsApp Web' }
	)
})

test('CA32: canal_de_envio cerrada con el worker inactivo agrega el aviso de sin conexión', async () => {
	const { canal_de_envio } = await cargar_util()
	const resultado = canal_de_envio(
		{ abierta: false, vence_at: null },
		{ activo: false, vinculado: false, ultimo_latido_at: '2026-12-13T12:05:00-03:00' }
	)
	assert.equal(resultado.canal, 'whatsapp_web')
	assert.ok(resultado.texto.startsWith('Ventana cerrada: sale por WhatsApp Web'), resultado.texto)
	assert.ok(resultado.texto.includes('WhatsApp Web sin conexión desde'), resultado.texto)
})

test('CA32: puede_grabar_audio es false con la ventana cerrada y true con la abierta', async () => {
	const { puede_grabar_audio } = await cargar_util()
	assert.equal(puede_grabar_audio({ abierta: true, vence_at: '2026-12-13T15:30:00-03:00' }), true)
	assert.equal(puede_grabar_audio({ abierta: false, vence_at: null }), false)
	assert.equal(puede_grabar_audio(null), false)
})

// ---------------------------------------------------------------------------------------------
// CA34 — marcas, query y URL
// ---------------------------------------------------------------------------------------------

test('CA34: marcas_de_whatsapp muestra «Respondió» y «Sugerencia lista» y nada más', async () => {
	const { marcas_de_whatsapp } = await cargar_util()
	assert.deepEqual(marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: true, primer_contacto: 'enviado' } }), ['Respondió', 'Sugerencia lista'])
	assert.deepEqual(marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: false, primer_contacto: 'programado' } }), ['Respondió'])
	assert.deepEqual(marcas_de_whatsapp({ whatsapp: { respondio: false, sugerencia_lista: false, primer_contacto: null } }), [])
})

test('CA34: marcas_de_whatsapp devuelve [] sin bloque whatsapp (API vieja o sin conversación)', async () => {
	const { marcas_de_whatsapp } = await cargar_util()
	assert.deepEqual(marcas_de_whatsapp({ whatsapp: null }), [])
	assert.deepEqual(marcas_de_whatsapp({}), [])
	assert.deepEqual(marcas_de_whatsapp(null), [])
})

test('CA34: cuestionario_del_query lee ?conversacion=<id> y devuelve null si no es un id', async () => {
	const { cuestionario_del_query } = await cargar_util()
	assert.equal(cuestionario_del_query({ conversacion: '12' }), 12)
	assert.equal(cuestionario_del_query({ conversacion: 'x' }), null)
	assert.equal(cuestionario_del_query({ conversacion: '' }), null)
	assert.equal(cuestionario_del_query({ conversacion: '0' }), null)
	assert.equal(cuestionario_del_query({}), null)
	assert.equal(cuestionario_del_query(null), null)
})

test('CA34: url_de_la_conversacion arma la ruta del contrato C1', async () => {
	const { url_de_la_conversacion } = await cargar_util()
	assert.equal(url_de_la_conversacion(3), '/cuestionarios/3/conversacion')
	assert.equal(url_de_la_conversacion('45'), '/cuestionarios/45/conversacion')
})

// ---------------------------------------------------------------------------------------------
// CA34 — cableado de Detalle, Lista y orquestador (regex sobre la fuente)
// ---------------------------------------------------------------------------------------------

test('CA34: el detalle muestra «Ver conversación de WhatsApp» sólo con conversacion_habilitada y emite ver_conversacion', function () {
	const detalle = leer('src/components/diagnosticos/DetalleDelDiagnostico.vue')
	assert.match(detalle, /conversacion_habilitada:\s*\{\s*type:\s*Boolean,\s*default:\s*false/)
	assert.match(detalle, /Ver conversación de WhatsApp/)
	assert.match(detalle, /v-if="[^"]*conversacion_habilitada[^"]*"/)
	assert.match(detalle, /emits:\s*\[[^\]]*'ver_conversacion'/)
	// El botón y la condición van juntos: el texto no puede estar fuera de un elemento con v-if de la prop.
	const alrededor = detalle.slice(Math.max(0, detalle.indexOf('Ver conversación de WhatsApp') - 400), detalle.indexOf('Ver conversación de WhatsApp'))
	assert.match(alrededor, /conversacion_habilitada/)
})

test('CA34: la lista renderiza marcas_de_whatsapp junto al badge Ensayo (vista de tabla y de tarjetas)', function () {
	const lista = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	assert.match(lista, /import\s*\{[^}]*marcas_de_whatsapp[^}]*\}\s*from\s*'@\/utils\/conversacion_diagnostico'/)
	const usos = lista.match(/marcas_de_whatsapp\(/g) || []
	assert.ok(usos.length >= 1, 'la lista no llama a marcas_de_whatsapp')
	assert.match(lista, /v-for="[^"]*marca[^"]*"/)
})

test('CA34: el orquestador guarda conversacion_habilitada, abre la conversación y lee ?conversacion=', function () {
	const orquestador = leer('src/components/diagnosticos/Index.vue')
	assert.match(orquestador, /conversacion_habilitada/)
	assert.match(orquestador, /cuestionario_del_query/)
	assert.match(orquestador, /@ver_conversacion=/)
	assert.match(orquestador, /@\/utils\/conversacion_diagnostico/)
	assert.match(orquestador, /conversacion\/Index\.vue|ConversacionDelDiagnostico|conversacion-del-diagnostico/)
})

// ---------------------------------------------------------------------------------------------
// SPA-1 — carpeta conversacion/ (regex sobre la fuente de los cuatro componentes nuevos)
// ---------------------------------------------------------------------------------------------

test('la carpeta conversacion/ tiene el orquestador y sus tres sub-componentes', function () {
	;['Index.vue', 'EnvioPorWhatsappWeb.vue', 'SugerenciaDeRespuesta.vue', 'ComposerDeWhatsapp.vue'].forEach(function (archivo) {
		leer('src/components/diagnosticos/conversacion/' + archivo)
	})
})

test('el orquestador de la conversación monta el panel con fuente_url, slots, refresco de 20 s y recarga silenciosa', function () {
	const fuente = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(fuente, /<conversation-sidebar/)
	assert.match(fuente, /:fuente_url=/)
	assert.match(fuente, /url_de_la_conversacion/)
	assert.match(fuente, /:stack_level="0"/)
	assert.match(fuente, /#final_del_hilo|v-slot:final_del_hilo/)
	assert.match(fuente, /#pie|v-slot:pie/)
	assert.match(fuente, /@cargado=/)
	assert.match(fuente, /20000/)
	assert.match(fuente, /recargar\(\s*\{\s*silencioso:\s*true\s*\}\s*\)/)
	assert.match(fuente, /clearInterval/)
})

test('el compositor usa form-control, el mixin de audio y can_record_audio basado en puede_grabar_audio', function () {
	const fuente = leer('src/components/diagnosticos/conversacion/ComposerDeWhatsapp.vue')
	assert.match(fuente, /form-control/)
	assert.match(fuente, /audio_recorder_button/)
	assert.match(fuente, /can_record_audio\s*\(/)
	assert.match(fuente, /puede_grabar_audio/)
	assert.match(fuente, /canal_de_envio/)
	// Misión diagnosticos-conversacion-sugerencia: el botón de pedir sugerencia pasó al header del panel.
	assert.doesNotMatch(fuente, /Sugerir respuesta/)
	assert.match(fuente, /conversacion\/enviar|enviar/)
})

test('la sugerencia ofrece Enviar, Otra sugerencia y Descartar y usa separar_burbujas', function () {
	const fuente = leer('src/components/diagnosticos/conversacion/SugerenciaDeRespuesta.vue')
	assert.match(fuente, /Enviar/)
	assert.match(fuente, /Otra sugerencia/)
	assert.match(fuente, /Descartar/)
	assert.match(fuente, /separar_burbujas/)
	assert.match(fuente, /<textarea/)
})

test('la tarjeta del envío ofrece Cancelar, Volver a programar y Copiar texto y usa etiqueta_del_envio', function () {
	const fuente = leer('src/components/diagnosticos/conversacion/EnvioPorWhatsappWeb.vue')
	assert.match(fuente, /Cancelar/)
	assert.match(fuente, /Volver a programar/)
	assert.match(fuente, /Copiar texto/)
	assert.match(fuente, /etiqueta_del_envio/)
})

test('la tarjeta identifica la confirmación automática de videollamada y conserva los otros orígenes', async function () {
	const fuente = leer('src/components/diagnosticos/conversacion/EnvioPorWhatsappWeb.vue')
	const script = fuente.match(/<script>([\s\S]*?)<\/script>/)[1]
	const ruta_util = new URL('../../src/utils/', import.meta.url).href
	const modulo = script.replace(/from '@\/utils\/([^']+)'/g, "from '" + ruta_util + "$1.js'")
	const { default: tarjeta } = await import('data:text/javascript;base64,' + Buffer.from(modulo).toString('base64'))
	const texto = (origen) => tarjeta.computed.origen_texto.call({ envio: { origen } })

	assert.equal(texto('confirmacion_reunion'), 'Confirmación automática de videollamada')
	assert.equal(texto('primer_contacto'), 'Primer contacto automático')
	assert.equal(texto('admin'), 'Mensaje tuyo por WhatsApp Web')
})
