import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA23 (parte SPA) de la misión diagnostico-embudo-propio, unidad U4 (18/12/2026): el bot de Recall que graba, transcribe y resume la videollamada del
 * diagnóstico (`GrabacionDeLaReunion.vue`: botón «Enviar bot a la videollamada», campo para pegar el link si falta, estado con texto, error, resumen con
 * `CallSummaryPanel` y transcripción plegable, refresco cada 20 s mientras no esté final).
 *
 * Fija las funciones puras nuevas de `src/utils/cuestionario_lead.js` (textos por estado, cuándo sigue en curso, qué link vale y cómo se arma el cuerpo del
 * `POST cuestionarios/{id}/grabaciones`) y que el componente está cableado en el detalle, en el encabezado de la conversación y en la ficha del lead.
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

test('texto_del_estado_de_la_grabacion dice en palabras en qué está cada grabación', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'programado' }), 'Bot enviado: está por entrar a la videollamada.')
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'en_la_llamada' }), 'El bot está en la videollamada. Si espera en la sala, admitilo.')
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'procesando' }), 'La reunión terminó: se está transcribiendo y resumiendo.')
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'lista' }), 'Transcripción y resumen listos.')
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'error', error: 'El bot no entró a la videollamada' }), 'No se pudo grabar: El bot no entró a la videollamada')
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'error', error: null }), 'No se pudo grabar: sin detalle.')
	// Sin grabación o con un estado que no se conoce: nada que decir (nunca un error).
	assert.equal(util.texto_del_estado_de_la_grabacion(null), '')
	assert.equal(util.texto_del_estado_de_la_grabacion({ estado: 'otro' }), '')
})

test('grabacion_en_curso es true sólo mientras el bot no terminó ni falló (y habilita el refresco)', async () => {
	const util = await cargar_util()
	assert.equal(util.grabacion_en_curso({ estado: 'programado' }), true)
	assert.equal(util.grabacion_en_curso({ estado: 'en_la_llamada' }), true)
	assert.equal(util.grabacion_en_curso({ estado: 'procesando' }), true)
	assert.equal(util.grabacion_en_curso({ estado: 'lista' }), false)
	assert.equal(util.grabacion_en_curso({ estado: 'error' }), false)
	assert.equal(util.grabacion_en_curso(null), false)
})

test('ultima_grabacion elige la más nueva del registro y tolera que no haya ninguna', async () => {
	const util = await cargar_util()
	assert.equal(util.ultima_grabacion(null), null)
	assert.equal(util.ultima_grabacion({}), null)
	assert.equal(util.ultima_grabacion({ grabaciones: [] }), null)
	assert.equal(util.ultima_grabacion({ grabaciones: [{ id: 3, estado: 'error' }, { id: 7, estado: 'lista' }, { id: 5, estado: 'error' }] }).id, 7)
})

test('link_de_la_videollamada_valido acepta sólo https de Meet, Zoom o Teams (y no un host que sólo empieza igual)', async () => {
	const util = await cargar_util()
	assert.equal(util.link_de_la_videollamada_valido('https://meet.google.com/abc-defg-hij'), true)
	assert.equal(util.link_de_la_videollamada_valido(' https://us02web.zoom.us/j/123456789 '), true)
	assert.equal(util.link_de_la_videollamada_valido('https://zoom.us/j/123'), true)
	assert.equal(util.link_de_la_videollamada_valido('https://teams.microsoft.com/l/meetup-join/abc'), true)
	assert.equal(util.link_de_la_videollamada_valido('https://teams.live.com/meet/123'), true)
	assert.equal(util.link_de_la_videollamada_valido('http://meet.google.com/abc-defg-hij'), false)
	assert.equal(util.link_de_la_videollamada_valido('https://meet.google.com.malicioso.test/abc'), false)
	assert.equal(util.link_de_la_videollamada_valido('https://ejemplo.com/reunion'), false)
	assert.equal(util.link_de_la_videollamada_valido('no es un link'), false)
	assert.equal(util.link_de_la_videollamada_valido(''), false)
	assert.equal(util.link_de_la_videollamada_valido(null), false)
})

test('armar_cuerpo_del_bot usa el link de la reunión si no se pegó otro y no arma nada si no hay un link que sirva', async () => {
	const util = await cargar_util()
	const con_link = { reunion: { meet_url: 'https://meet.google.com/abc-defg-hij' } }
	// Sin nada pegado: cuerpo vacío (la API usa el link de la reunión).
	assert.deepEqual(util.armar_cuerpo_del_bot(con_link, ''), {})
	// Con un link pegado válido: manda ese (recortado).
	assert.deepEqual(util.armar_cuerpo_del_bot(con_link, ' https://zoom.us/j/123 '), { meet_url: 'https://zoom.us/j/123' })
	// Pegado inválido: no se manda nada.
	assert.equal(util.armar_cuerpo_del_bot(con_link, 'https://ejemplo.com/x'), null)
	// Sin link en la reunión: hay que pegar uno.
	assert.equal(util.armar_cuerpo_del_bot({ reunion: null }, ''), null)
	assert.deepEqual(util.armar_cuerpo_del_bot({ reunion: null }, 'https://meet.google.com/abc-defg-hij'), { meet_url: 'https://meet.google.com/abc-defg-hij' })
	assert.equal(util.armar_cuerpo_del_bot(null, ''), null)
})

test('resumen_con_transcripcion le suma la transcripción al resumen para el panel del resumen de llamada', async () => {
	const util = await cargar_util()
	const resumen = util.resumen_con_transcripcion({ estado: 'lista', resumen: { escenario_cierre: 'A' }, transcripcion: 'Lucas: Hola' })
	assert.equal(resumen.escenario_cierre, 'A')
	assert.equal(resumen.transcripcion_completa, 'Lucas: Hola')
	// Sin resumen pero con transcripción: el panel igual puede mostrarla.
	assert.deepEqual(util.resumen_con_transcripcion({ estado: 'lista', resumen: null, transcripcion: 'Lucas: Hola' }), { transcripcion_completa: 'Lucas: Hola' })
	// Sin nada: null (no se pinta el panel).
	assert.equal(util.resumen_con_transcripcion({ estado: 'programado', resumen: null, transcripcion: null }), null)
	assert.equal(util.resumen_con_transcripcion(null), null)
})

test('GrabacionDeLaReunion.vue manda el POST y refresca con los helpers, sin async/await y con los controles del estilo global', () => {
	const fuente = leer('src/components/diagnosticos/GrabacionDeLaReunion.vue')
	assert.match(fuente, /'cuestionarios\/' \+ [^\n]*\+ '\/grabaciones'/, 'POST y GET cuestionarios/{id}/grabaciones')
	assert.match(fuente, /api\.post\(/)
	assert.match(fuente, /api\.get\(/)
	assert.match(fuente, /armar_cuerpo_del_bot/)
	assert.match(fuente, /texto_del_estado_de_la_grabacion/)
	assert.match(fuente, /grabacion_en_curso/)
	assert.match(fuente, /ultima_grabacion/)
	assert.match(fuente, /resumen_con_transcripcion/)
	assert.match(fuente, /import CallSummaryPanel from '@\/components\/lead\/resumen\/CallSummaryPanel\.vue'/, 'reusa el panel del resumen sin copiarlo')
	assert.match(fuente, /<call-summary-panel/i)
	assert.match(fuente, /Enviar bot a la videollamada/)
	// Se refresca cada 20 s mientras no esté final y se limpia el temporizador al desmontar.
	assert.match(fuente, /REFRESCO_EN_MS\s*=\s*20000/)
	assert.match(fuente, /setInterval\(/)
	assert.match(fuente, /clearInterval\(/)
	// Sin async/await (regla del SPA).
	assert.equal(/\basync\b|\bawait\b/.test(fuente), false, 'no usa async/await')
	// El campo del link hereda el estilo global.
	const controles = fuente.match(/<input\b[^>]*>/g) || []
	assert.ok(controles.length >= 1, 'campo para pegar el link')
	controles.forEach(function (control) {
		assert.match(control, /form-control/, 'control sin form-control: ' + control)
		assert.equal(/form-control-lg/.test(control), false)
	})
	assert.equal(/border-radius|font-size|(^|[\s;{])height\s*:|border\s*:/.test(fuente.split('<style')[1] || ''), false, 'los controles no declaran radio, alto, letra ni borde')
})

test('la grabación se maneja desde el detalle y desde el encabezado de la conversación, y se ve en la ficha del lead', () => {
	const detalle = leer('src/components/diagnosticos/DetalleDelDiagnostico.vue')
	assert.match(detalle, /import GrabacionDeLaReunion from '\.\/GrabacionDeLaReunion\.vue'/)
	assert.match(detalle, /<grabacion-de-la-reunion/)
	const conversacion = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(conversacion, /import GrabacionDeLaReunion from '\.\.\/GrabacionDeLaReunion\.vue'/)
	assert.match(conversacion, /<grabacion-de-la-reunion/)
	assert.match(conversacion, /bi-camera-video/, 'botón del encabezado')
	const ficha = leer('src/components/lead/CuestionarioCard.vue')
	assert.match(ficha, /call-summary-panel/i, 'la ficha muestra el resumen de la grabación lista')
	assert.match(ficha, /resumen_con_transcripcion|ultima_grabacion/)
})
