import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA16 de la misión formulario-calificacion-leads (09/12/2026): la ficha del lead muestra el diagnóstico web
 * (cuestionario de calificación) que respondió. Este test fija
 *  - las funciones puras de `src/utils/cuestionario_lead.js` (clase del badge, texto de la reunión, orden),
 *  - que existe `src/components/lead/CuestionarioCard.vue`, que pide `lead/${…}/cuestionarios` (contrato C5)
 *    y que está montada en la solapa «Operaciones» del lead y en la ficha del tablero (`OpportunityModal.vue`).
 * Va en rojo hasta que se implemente: el módulo y el componente todavía no existen.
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
	return await import('../../src/utils/cuestionario_lead.js')
}

test('clase_del_resultado devuelve una clase distinta para calificado, tibio y descalificado', async () => {
	const util = await cargar_util()
	const calificado = util.clase_del_resultado('calificado')
	const tibio = util.clase_del_resultado('tibio')
	const descalificado = util.clase_del_resultado('descalificado')
	;[calificado, tibio, descalificado].forEach(function (clase) {
		assert.equal(typeof clase, 'string')
		assert.ok(clase.length > 0)
	})
	assert.equal(new Set([calificado, tibio, descalificado]).size, 3)
})

test('clase_del_resultado no rompe con un resultado desconocido o vacío', async () => {
	const util = await cargar_util()
	assert.equal(typeof util.clase_del_resultado('otra_cosa'), 'string')
	assert.equal(typeof util.clase_del_resultado(null), 'string')
	assert.equal(typeof util.clase_del_resultado(undefined), 'string')
})

test('texto_de_la_reunion(null) es vacío (sin reunión no se muestra nada)', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_de_la_reunion(null), '')
	assert.equal(util.texto_de_la_reunion(undefined), '')
})

test('texto_de_la_reunion incluye el turno y distingue agendada de a coordinar', async () => {
	const util = await cargar_util()
	const agendada = util.texto_de_la_reunion({ estado: 'agendada', texto: 'jueves 10/12 a las 10:00', meet_url: 'https://meet.google.com/abc-defg-hij' })
	const a_coordinar = util.texto_de_la_reunion({ estado: 'a_coordinar', texto: 'jueves 10/12 a las 10:00', meet_url: null })
	assert.match(agendada, /jueves 10\/12 a las 10:00/)
	assert.match(a_coordinar, /jueves 10\/12 a las 10:00/)
	assert.notEqual(agendada, a_coordinar)
})

test('ordenar_cuestionarios deja el más nuevo primero, no muta la lista original y tolera vacío', async () => {
	const util = await cargar_util()
	const original = [
		{ id: 1, created_at: '2026-12-01 10:00:00' },
		{ id: 3, created_at: '2026-12-09 10:00:00' },
		{ id: 2, created_at: '2026-12-05 10:00:00' },
	]
	const ordenada = util.ordenar_cuestionarios(original)
	assert.deepEqual(ordenada.map(function (c) { return c.id }), [3, 2, 1])
	assert.deepEqual(original.map(function (c) { return c.id }), [1, 3, 2])
	assert.deepEqual(util.ordenar_cuestionarios([]), [])
	assert.deepEqual(util.ordenar_cuestionarios(null), [])
})

test('CuestionarioCard.vue existe, recibe lead-id y pide lead/{id}/cuestionarios (C5)', () => {
	const fuente = leer('src/components/lead/CuestionarioCard.vue')
	assert.match(fuente, /leadId/)
	assert.match(fuente, /lead\/\$\{[^}]+\}\/cuestionarios/)
	assert.match(fuente, /from '@\/utils\/axios'/)
	/* No hay cuestionarios: no renderiza nada. */
	assert.match(fuente, /v-if=/)
})

test('CuestionarioCard.vue usa las funciones puras del util (no duplica la lógica)', () => {
	const fuente = leer('src/components/lead/CuestionarioCard.vue')
	assert.match(fuente, /@\/utils\/cuestionario_lead/)
})

test('CuestionarioCard está montada en la solapa Operaciones del lead (extra-props/Index.vue)', () => {
	const fuente = leer('src/components/lead/extra-props/Index.vue')
	assert.match(fuente, /<cuestionario-card[^>]*:lead-id=/)
	assert.match(fuente, /CuestionarioCard/)
})

test('CuestionarioCard está montada en la ficha del tablero (OpportunityModal.vue)', () => {
	const fuente = leer('src/components/pipeline/OpportunityModal.vue')
	assert.match(fuente, /<cuestionario-card[^>]*:lead-id=/)
	assert.match(fuente, /CuestionarioCard/)
})
