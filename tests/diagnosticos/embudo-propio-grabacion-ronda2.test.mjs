import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Ronda 2 de la unidad U4 (18/12/2026) en el SPA: cancelar o «mandar ahora» el bot de la videollamada, «Programar para la reunión», el aviso al editar la
 * fecha, el detalle que pide la transcripción al abrirse (el listado ya no la trae) y el botón de cámara del encabezado de la conversación, que no se
 * muestra por debajo de 576 px para que se lea el nombre del lead en 360 y 390 px.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga las utilidades de la tarjeta del diagnóstico recién cuando el test las necesita. */
async function cargar_util() {
	return import('../../src/utils/cuestionario_lead.js')
}

test('una grabación cancelada se dice en palabras y no está en curso', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'cancelado' }), 'Bot cancelado.')
	assert.equal(util.grabacion_en_curso({ estado: 'cancelado' }), false)
})

test('un bot programado dice para cuándo (hora de Argentina) y, sin hora de entrada, el texto de siempre', async () => {
	const util = await cargar_util()
	assert.equal(
		util.texto_del_estado_de_la_grabacion({ estado: 'programado', join_at: '2026-12-23T18:00:00+00:00' }),
		'Bot programado: entra a la videollamada el 23/12 a las 15:00.'
	)
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'programado', join_at: null }), 'Bot enviado: está por entrar a la videollamada.')
})

test('texto_del_boton_de_programar lleva la fecha corta de la reunión y reunion_es_futura pide más de 10 minutos de margen', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_del_boton_de_programar({ inicio: '2026-12-23T18:00:00+00:00' }), 'Programar para la reunión (23/12 15:00)')
	assert.equal(util.texto_del_boton_de_programar(null), 'Programar para la reunión')
	const ahora = Date.parse('2026-12-23T17:00:00+00:00')
	assert.equal(util.reunion_es_futura({ inicio: '2026-12-23T18:00:00+00:00' }, ahora), true)
	assert.equal(util.reunion_es_futura({ inicio: '2026-12-23T17:05:00+00:00' }, ahora), false, 'a 5 minutos entra ya, no se programa')
	assert.equal(util.reunion_es_futura({ inicio: '2026-12-23T16:00:00+00:00' }, ahora), false)
	assert.equal(util.reunion_es_futura({ inicio: null }, ahora), false)
	assert.equal(util.reunion_es_futura(null, ahora), false)
})

test('acciones_del_bot decide qué botones se ofrecen según la reunión y la última grabación', async () => {
	const util = await cargar_util()
	const ahora = Date.parse('2026-12-23T12:00:00+00:00')
	const futura = { reunion: { inicio: '2026-12-23T18:00:00+00:00', meet_url: 'https://meet.google.com/abc-defg-hij' } }
	const sin_fecha = { reunion: { inicio: null, meet_url: 'https://meet.google.com/abc-defg-hij' } }

	// Reunión futura y nada en curso: programar y mandar ahora, sin cancelar.
	assert.deepEqual(util.acciones_del_bot(futura, null, ahora), { programar: true, mandar_ahora: true, enviar: false, cancelar: false, sacar: false })
	// Sin fecha de reunión: el botón de siempre.
	assert.deepEqual(util.acciones_del_bot(sin_fecha, null, ahora), { programar: false, mandar_ahora: false, enviar: true, cancelar: false, sacar: false })
	// Con un bot programado: se puede cancelar o reemplazarlo mandando ahora.
	const programada = { id: 4, estado: 'programado', join_at: '2026-12-23T18:00:00+00:00' }
	assert.deepEqual(util.acciones_del_bot(futura, programada, ahora), { programar: true, mandar_ahora: true, enviar: false, cancelar: true, sacar: false })
	// En la llamada: sólo sacarlo.
	assert.deepEqual(util.acciones_del_bot(futura, { id: 5, estado: 'en_la_llamada' }, ahora), { programar: false, mandar_ahora: false, enviar: false, cancelar: false, sacar: true })
	// Procesando: nada.
	assert.deepEqual(util.acciones_del_bot(futura, { id: 6, estado: 'procesando' }, ahora), { programar: false, mandar_ahora: false, enviar: false, cancelar: false, sacar: false })
	// Cancelada, lista o con error: se puede mandar de nuevo.
	assert.equal(util.acciones_del_bot(sin_fecha, { id: 7, estado: 'cancelado' }, ahora).enviar, true)
	assert.equal(util.acciones_del_bot(sin_fecha, { id: 8, estado: 'error' }, ahora).enviar, true)
})

test('armar_cuerpo_del_bot suma ahora: true cuando se manda ahora y no cambia el cuerpo de siempre', async () => {
	const util = await cargar_util()
	const con_link = { reunion: { meet_url: 'https://meet.google.com/abc-defg-hij' } }
	assert.deepEqual(util.armar_cuerpo_del_bot(con_link, ''), {})
	assert.deepEqual(util.armar_cuerpo_del_bot(con_link, '', true), { ahora: true })
	assert.deepEqual(util.armar_cuerpo_del_bot(con_link, 'https://zoom.us/j/123', true), { meet_url: 'https://zoom.us/j/123', ahora: true })
	assert.equal(util.armar_cuerpo_del_bot({ reunion: null }, '', true), null)
})

test('texto_del_aviso_de_la_grabacion lee aviso_grabacion de la respuesta de la fecha', async () => {
	const util = await cargar_util()
	assert.equal(
		util.texto_del_aviso_de_la_grabacion({ aviso_grabacion: 'Se canceló el bot programado: mandalo de nuevo para la fecha nueva.' }),
		'Se canceló el bot programado: mandalo de nuevo para la fecha nueva.'
	)
	assert.equal(util.texto_del_aviso_de_la_grabacion({ aviso_grabacion: null }), '')
	assert.equal(util.texto_del_aviso_de_la_grabacion({}), '')
	assert.equal(util.texto_del_aviso_de_la_grabacion(null), '')
})

test('GrabacionDeLaReunion.vue cancela con DELETE, ofrece programar y mandar ahora y pide la transcripción al abrirse', () => {
	const fuente = leer('src/components/diagnosticos/GrabacionDeLaReunion.vue')
	assert.match(fuente, /api\.delete\(/, 'cancelar con DELETE cuestionarios/{id}/grabaciones/{gid}')
	assert.match(fuente, /'\/grabaciones\/' \+/, 'la ruta lleva el id de la grabación')
	assert.match(fuente, /acciones_del_bot/)
	assert.match(fuente, /texto_del_boton_de_programar/)
	assert.match(fuente, /Mandar ahora/)
	assert.match(fuente, /Cancelar bot/)
	assert.match(fuente, /Sacar el bot/)
	// El listado ya no trae la transcripción: el detalle la pide al abrirse y no la pierde cuando llega una lista nueva del registro.
	const montado = (fuente.match(/mounted\(\)\s*\{[\s\S]*?\n  \},/) || [''])[0]
	assert.match(montado, /leer_grabaciones\(/, 'al abrirse pide las grabaciones completas')
	const vigilante = (fuente.match(/'cuestionario\.grabaciones'\(\)\s*\{[\s\S]*?\n    \},/) || [''])[0]
	assert.match(vigilante, /leer_grabaciones\(/, 'una lista nueva del registro vuelve a pedir la completa')
	assert.equal(/\basync\b|\bawait\b/.test(fuente), false, 'no usa async/await')
})

test('FechaDeLaReunion.vue muestra el aviso de que se canceló el bot programado', () => {
	const fuente = leer('src/components/diagnosticos/FechaDeLaReunion.vue')
	assert.match(fuente, /texto_del_aviso_de_la_grabacion/)
	assert.match(fuente, /aviso_de_la_grabacion|aviso_grabacion/)
})

test('el botón de cámara del encabezado de la conversación no se muestra por debajo de 576 px', () => {
	const fuente = leer('src/components/diagnosticos/conversacion/Index.vue')
	const boton = (fuente.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*bi-camera-video[\s\S]*?<\/button>/) || [''])[0]
	assert.ok(boton !== '', 'el botón de cámara sigue en el encabezado')
	const apertura = boton.slice(0, boton.indexOf('>') + 1)
	assert.match(apertura, /d-none\b/, 'oculto en pantallas chicas')
	assert.match(apertura, /d-sm-inline-flex\b/, 'visible desde 576 px')
	// En teléfono el bot se manda desde el detalle: el detalle sigue teniendo el panel.
	assert.match(leer('src/components/diagnosticos/DetalleDelDiagnostico.vue'), /<grabacion-de-la-reunion/)
})
