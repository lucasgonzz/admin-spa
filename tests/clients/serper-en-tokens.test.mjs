import test from 'node:test'
import assert from 'node:assert/strict'
import { renglon_serper, costo_por_consulta_valido } from '../../src/components/client/tokens/serper_del_mes.js'

/**
 * CA15 de la misión serper-cobro-por-negocio: lógica pura del renglón «Búsquedas en internet este mes»
 * de la pestaña Tokens y de la validación del costo por consulta de Paquetes de IA.
 * Contrato (§12.3): `gasto_del_mes.serper = {consultas, costo_usd, usd_por_consulta}`; un admin-api viejo
 * no manda el bloque y entonces no se muestra nada.
 */

test('CA15: sin gasto_del_mes ni bloque serper (admin-api viejo) devuelve null', () => {
	assert.equal(renglon_serper(null), null)
	assert.equal(renglon_serper(undefined), null)
	assert.equal(renglon_serper({}), null)
	assert.equal(renglon_serper({ costo_usd: 2 }), null)
	assert.equal(renglon_serper({ serper: null }), null)
})

test('CA15: con el bloque devuelve consultas y costo', () => {
	const renglon = renglon_serper({
		costo_usd: 2.011,
		serper: { consultas: 11, costo_usd: 0.011, usd_por_consulta: 0.001 },
	})
	assert.deepEqual(renglon, { consultas: 11, costo_usd: 0.011 })
})

test('CA15: un cliente sin consumo devuelve el renglón en cero (no null)', () => {
	const renglon = renglon_serper({ serper: { consultas: 0, costo_usd: 0 } })
	assert.deepEqual(renglon, { consultas: 0, costo_usd: 0 })
})

test('CA15: costo por consulta válido acepta 0, 0.001 y 1', () => {
	assert.equal(costo_por_consulta_valido(0), true)
	assert.equal(costo_por_consulta_valido(0.001), true)
	assert.equal(costo_por_consulta_valido(1), true)
	assert.equal(costo_por_consulta_valido('0.0008'), true)
})

test('CA15: costo por consulta inválido rechaza -0.1, 1.1, vacío y texto', () => {
	assert.equal(costo_por_consulta_valido(-0.1), false)
	assert.equal(costo_por_consulta_valido(1.1), false)
	assert.equal(costo_por_consulta_valido(''), false)
	assert.equal(costo_por_consulta_valido('x'), false)
	assert.equal(costo_por_consulta_valido(null), false)
	assert.equal(costo_por_consulta_valido(undefined), false)
	assert.equal(costo_por_consulta_valido(NaN), false)
})
