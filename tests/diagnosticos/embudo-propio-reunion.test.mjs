import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA19 (parte SPA) de la misión diagnostico-embudo-propio, unidad U3 (18/12/2026): la fecha de la reunión del diagnóstico se edita a mano
 * desde el detalle y desde el encabezado de la conversación (`FechaDeLaReunion.vue`: fecha + hora + link de Meet, «Guardar» y «Dejar sin fecha»).
 *
 * Fija las funciones puras nuevas de `src/utils/cuestionario_lead.js` (cómo se parte el inicio que manda la API, cómo se arma el cuerpo del
 * `PUT cuestionarios/{id}/reunion` y el aviso del calendario) y que el componente está cableado: usa esos helpers, no usa async/await, sus controles
 * llevan el estilo global (sin tamaños propios) y se monta en el detalle y en el encabezado de la conversación.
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

test('partes_del_inicio parte el inicio de la API en fecha y hora de Argentina', async () => {
	const util = await cargar_util()
	assert.deepEqual(util.partes_del_inicio({ inicio: '2026-12-23T15:00:00-03:00' }), { fecha: '2026-12-23', hora: '15:00' })
	// Un instante en UTC se pasa a la hora argentina (18:00Z = 15:00 de Argentina).
	assert.deepEqual(util.partes_del_inicio({ inicio: '2026-12-23T18:00:00Z' }), { fecha: '2026-12-23', hora: '15:00' })
	// Cruza de día: 01:30Z del 24 es el 23 a las 22:30 de Argentina.
	assert.deepEqual(util.partes_del_inicio({ inicio: '2026-12-24T01:30:00Z' }), { fecha: '2026-12-23', hora: '22:30' })
	// Sin reunión, sin inicio o con un valor ilegible: campos vacíos, nunca un error.
	assert.deepEqual(util.partes_del_inicio(null), { fecha: '', hora: '' })
	assert.deepEqual(util.partes_del_inicio({ inicio: null }), { fecha: '', hora: '' })
	assert.deepEqual(util.partes_del_inicio({ inicio: 'mañana' }), { fecha: '', hora: '' })
})

test('armar_cuerpo_de_la_reunion arma {inicio, meet_url} y no arma nada con datos incompletos o inválidos', async () => {
	const util = await cargar_util()
	assert.deepEqual(
		util.armar_cuerpo_de_la_reunion({ fecha: '2026-12-23', hora: '15:00', meet_url: ' https://meet.google.com/abc-defg-hij ' }),
		{ inicio: '2026-12-23 15:00', meet_url: 'https://meet.google.com/abc-defg-hij' }
	)
	// Sin link, el link se manda null (vacía el guardado).
	assert.deepEqual(util.armar_cuerpo_de_la_reunion({ fecha: '2026-12-23', hora: '15:00', meet_url: '   ' }), { inicio: '2026-12-23 15:00', meet_url: null })
	assert.deepEqual(util.armar_cuerpo_de_la_reunion({ fecha: '2026-12-23', hora: '15:00' }), { inicio: '2026-12-23 15:00', meet_url: null })
	// El campo de hora puede devolver segundos: se descartan.
	assert.equal(util.armar_cuerpo_de_la_reunion({ fecha: '2026-12-23', hora: '15:00:30', meet_url: '' }).inicio, '2026-12-23 15:00')
	// Faltan datos o el formato no sirve: null (el formulario no manda nada y pide completarlo).
	assert.equal(util.armar_cuerpo_de_la_reunion({ fecha: '', hora: '15:00', meet_url: '' }), null)
	assert.equal(util.armar_cuerpo_de_la_reunion({ fecha: '2026-12-23', hora: '', meet_url: '' }), null)
	assert.equal(util.armar_cuerpo_de_la_reunion({ fecha: '23/12/2026', hora: '15:00', meet_url: '' }), null)
	assert.equal(util.armar_cuerpo_de_la_reunion({ fecha: '2026-12-23', hora: '3pm', meet_url: '' }), null)
	assert.equal(util.armar_cuerpo_de_la_reunion(null), null)
})

test('cuerpo_sin_fecha manda inicio null y no toca el link; el aviso del calendario se lee tal cual de la respuesta', async () => {
	const util = await cargar_util()
	assert.deepEqual(util.cuerpo_sin_fecha(), { inicio: null })
	assert.equal(util.texto_del_aviso_de_calendario({ aviso_calendario: 'Movelo a mano en el calendario.' }), 'Movelo a mano en el calendario.')
	assert.equal(util.texto_del_aviso_de_calendario({ aviso_calendario: null }), '')
	assert.equal(util.texto_del_aviso_de_calendario({}), '')
	assert.equal(util.texto_del_aviso_de_calendario(null), '')
})

test('FechaDeLaReunion.vue pide el PUT de la reunión con los helpers, sin async/await y con los controles del estilo global', () => {
	const fuente = leer('src/components/diagnosticos/FechaDeLaReunion.vue')
	assert.match(fuente, /'cuestionarios\/' \+ [^\n]*\+ '\/reunion'/, 'PUT cuestionarios/{id}/reunion')
	assert.match(fuente, /api\.put\(/)
	assert.match(fuente, /armar_cuerpo_de_la_reunion/)
	assert.match(fuente, /cuerpo_sin_fecha/)
	assert.match(fuente, /partes_del_inicio/)
	assert.match(fuente, /texto_del_aviso_de_calendario/)
	assert.match(fuente, />\s*Guardar\s*</)
	assert.match(fuente, /Dejar sin fecha/)
	assert.match(fuente, /type="date"/)
	assert.match(fuente, /type="time"/)
	// Sin async/await (regla del SPA).
	assert.equal(/\basync\b|\bawait\b/.test(fuente), false, 'no usa async/await')
	// Cada control hereda el estilo global: lleva form-control y no declara tamaños propios.
	const controles = fuente.match(/<input\b[^>]*>/g) || []
	assert.ok(controles.length >= 3, 'fecha, hora y link')
	controles.forEach(function (control) {
		assert.match(control, /form-control/, 'control sin form-control: ' + control)
		assert.equal(/form-control-lg/.test(control), false)
	})
	assert.equal(/border-radius|font-size|(^|[\s;{])height\s*:|border\s*:/.test(fuente.split('<style')[1] || ''), false, 'los controles no declaran radio, alto, letra ni borde')
})

test('la fecha de la reunión se edita desde el detalle del diagnóstico y desde el encabezado de la conversación', () => {
	const detalle = leer('src/components/diagnosticos/DetalleDelDiagnostico.vue')
	assert.match(detalle, /import FechaDeLaReunion from '\.\/FechaDeLaReunion\.vue'/)
	assert.match(detalle, /<fecha-de-la-reunion/)
	const conversacion = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(conversacion, /import FechaDeLaReunion from '\.\.\/FechaDeLaReunion\.vue'/)
	assert.match(conversacion, /<fecha-de-la-reunion/)
	assert.match(conversacion, /bi-calendar-event/, 'botón del encabezado')
})
