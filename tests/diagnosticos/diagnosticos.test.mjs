import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA11 y CA12 de la misión diagnosticos-admin (10/12/2026): el módulo «Diagnósticos» del admin, que lista a todos los que completaron
 * el formulario de comerciocity.com/diagnostico (sean o no calificados) y muestra sus respuestas (`GET api/admin/cuestionarios`).
 *
 * Este test fija
 *  - CA11: las funciones puras de `src/utils/diagnosticos.js` (parámetros del pedido, enlace de WhatsApp, ruta de la ficha, texto
 *    del lead y tarjetas del resumen);
 *  - CA12: que el módulo está cableado (ruta, ítem de menú justo debajo de Leads, pedido a `cuestionarios`, detalle que reusa las
 *    utilidades del diagnóstico de la ficha) y que el perfil «Sólo Leads» NO lo ve (`solo_leads.js` no lo nombra).
 *
 * Va en rojo hasta que se implemente: el util, la vista y la ruta todavía no existen.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga el módulo de utilidades recién cuando el test lo necesita, para que el rojo sea por «módulo inexistente». */
async function cargar_util() {
	return await import('../../src/utils/diagnosticos.js')
}

// ---------------------------------------------------------------------------------------------
// CA11 — lógica pura
// ---------------------------------------------------------------------------------------------

test('armar_parametros arma el pedido sin vacíos y recorta la búsqueda', async () => {
	const util = await cargar_util()
	const parametros = util.armar_parametros(
		{ resultado: 'calificado', desde: '2026-12-01', hasta: '', q: '  341 ', con_reunion: true, incluir_ensayos: false },
		2
	)
	assert.deepEqual(parametros, { page: 2, per_page: 25, resultado: 'calificado', desde: '2026-12-01', q: '341', con_reunion: 1 })
})

test('armar_parametros suma incluir_ensayos solo cuando está tildado', async () => {
	const util = await cargar_util()
	const con = util.armar_parametros({ incluir_ensayos: true }, 1)
	assert.equal(con.incluir_ensayos, 1)
	assert.deepEqual(con, { page: 1, per_page: 25, incluir_ensayos: 1 })
	const sin = util.armar_parametros({}, 1)
	assert.deepEqual(sin, { page: 1, per_page: 25 })
})

test('enlace_de_whatsapp devuelve wa.me con los dígitos o vacío si no alcanza', async () => {
	const util = await cargar_util()
	assert.equal(util.enlace_de_whatsapp('+5493444622139'), 'https://wa.me/5493444622139')
	assert.equal(util.enlace_de_whatsapp(''), '')
	assert.equal(util.enlace_de_whatsapp(null), '')
	assert.equal(util.enlace_de_whatsapp('12345'), '')
})

test('ruta_de_la_ficha lleva a Leads con lead_id y es null sin lead', async () => {
	const util = await cargar_util()
	assert.deepEqual(util.ruta_de_la_ficha({ id: 12 }), { path: '/leads', query: { lead_id: 12 } })
	assert.equal(util.ruta_de_la_ficha(null), null)
})

test('texto_del_lead resume el estado y la columna del tablero', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_del_lead(null), 'Sin lead')
	assert.equal(util.texto_del_lead({ estado_label: 'Calificado', etapa: 'Interesados' }), 'Calificado · Interesados')
	assert.equal(util.texto_del_lead({ estado_label: 'Nuevo', etapa: null }), 'Nuevo')
})

test('tarjetas_del_resumen devuelve las cinco tarjetas en orden con su cantidad', async () => {
	const util = await cargar_util()
	const tarjetas = util.tarjetas_del_resumen({ total: 6, calificado: 2, tibio: 2, descalificado: 2, con_reunion: 2, personas: 5 })
	assert.deepEqual(tarjetas.map(function (t) { return t.clave }), ['total', 'calificado', 'tibio', 'descalificado', 'con_reunion'])
	assert.deepEqual(tarjetas.map(function (t) { return t.cantidad }), [6, 2, 2, 2, 2])
	tarjetas.forEach(function (t) {
		assert.equal(typeof t.texto, 'string')
		assert.ok(t.texto.length > 0)
	})
})

test('tarjetas_del_resumen sin resumen deja todas las cantidades en cero', async () => {
	const util = await cargar_util()
	const tarjetas = util.tarjetas_del_resumen(null)
	assert.deepEqual(tarjetas.map(function (t) { return t.cantidad }), [0, 0, 0, 0, 0])
	assert.equal(tarjetas.length, 5)
})

// ---------------------------------------------------------------------------------------------
// CA12 — módulo cableado
// ---------------------------------------------------------------------------------------------

test('mensaje_de_error_del_listado devuelve el primer motivo de un 422 con errores y null en otro caso', async () => {
	const { mensaje_de_error_del_listado } = await cargar_util()
	const con_arrays = { response: { status: 422, data: { errores: { hasta: ['La fecha hasta no puede ser anterior a la fecha desde.', 'otro'] } } } }
	assert.equal(mensaje_de_error_del_listado(con_arrays), 'La fecha hasta no puede ser anterior a la fecha desde.')
	const con_strings = { response: { status: 422, data: { errores: { q: 'La búsqueda no es válida.' } } } }
	assert.equal(mensaje_de_error_del_listado(con_strings), 'La búsqueda no es válida.')
	assert.equal(mensaje_de_error_del_listado({ response: { status: 500, data: { errores: { q: ['x'] } } } }), null)
	assert.equal(mensaje_de_error_del_listado({ response: { status: 422, data: { errores: {} } } }), null)
	assert.equal(mensaje_de_error_del_listado({ response: { status: 422, data: {} } }), null)
	assert.equal(mensaje_de_error_del_listado(new Error('red')), null)
	assert.equal(mensaje_de_error_del_listado(null), null)
})

test('routes.js tiene la ruta /diagnosticos visible en el menú', function () {
	const fuente = leer('src/router/routes.js')
	const inicio = fuente.indexOf("name: 'diagnosticos'")
	assert.ok(inicio >= 0, "routes.js no tiene una ruta con name: 'diagnosticos'")
	// El objeto de la ruta: desde la llave que lo abre hasta la que lo cierra.
	const abre = fuente.lastIndexOf('{', inicio)
	const cierra = fuente.indexOf('\n  },', inicio)
	const bloque = fuente.slice(abre, cierra)
	assert.ok(/path:\s*'\/diagnosticos'/.test(bloque), "la ruta 'diagnosticos' no tiene path: '/diagnosticos'")
	assert.ok(/nav:\s*true/.test(bloque), "la ruta 'diagnosticos' no tiene meta.nav: true")
})

test('nav.js pone diagnosticos justo después de leads en el menú', function () {
	const fuente = leer('src/router/nav.js')
	assert.ok(/'leads',\s*'diagnosticos',/.test(fuente), "MENU_LAYOUT de nav.js no tiene 'diagnosticos' justo después de 'leads'")
})

test('la vista Diagnosticos monta el orquestador y este pide cuestionarios', function () {
	const vista = leer('src/views/Diagnosticos.vue')
	assert.match(vista, /diagnosticos\/Index\.vue|DiagnosticosIndex|diagnosticos-index/)
	const orquestador = leer('src/components/diagnosticos/Index.vue')
	assert.match(orquestador, /api\.get\(\s*'cuestionarios'/)
})

test('el detalle reusa las utilidades del diagnóstico de la ficha', function () {
	const detalle = leer('src/components/diagnosticos/DetalleDelDiagnostico.vue')
	assert.match(detalle, /@\/utils\/cuestionario_lead/)
	assert.match(detalle, /@\/utils\/diagnosticos/)
})

test('el perfil Sólo Leads no ve Diagnósticos (solo_leads.js no lo nombra)', function () {
	const fuente = leer('src/utils/solo_leads.js')
	assert.ok(!/diagnosticos/.test(fuente), 'solo_leads.js no debe nombrar diagnosticos')
})
