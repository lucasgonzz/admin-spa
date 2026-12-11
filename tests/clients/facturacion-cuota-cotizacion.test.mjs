import test from 'node:test'
import assert from 'node:assert/strict'
import * as facturacion from '../../src/components/cobranzas/facturacion_cuota.js'

/**
 * Misión arca-cuotas-ventas, ronda de corrección: ambigüedad del punto de miles en la cotización.
 *
 * El operador rioplatense escribe «1.200» para decir mil doscientos. Antes ese texto se leía como
 * 1,2 y salía una Factura C mil veces menor, que ARCA autoriza y no se puede borrar. Contrato:
 *
 *   interpretar_cotizacion(valor)
 *       { numero, texto, error }. `numero` es la tasa interpretada (null si no se puede usar),
 *       `texto` la misma tasa en formato es-AR para mostrar junto al total y `error` el mensaje
 *       para el operador (null si es válida).
 *       - «1.200», «1.450», «12.345.678»: ambiguas (punto seguido de grupos de tres dígitos sin
 *         coma). Se rechazan pidiendo escribir sin punto de miles o con coma decimal.
 *       - «1.200,50»: punto de miles con coma decimal → 1200.5.
 *       - «1200,5» y «1200.5»: decimal con coma o con punto → 1200.5 (el caso del contrato).
 *       - Un número de JavaScript nunca es ambiguo: 1.234 es 1,234.
 *       - Hasta cuatro decimales, positiva.
 *
 * `convertir_a_pesos`, `validar_formulario` y `armar_payload_de_factura` usan esa misma lectura;
 * el payload no cambia de forma: `cotizacion` sigue siendo un número.
 */

/** Cuota pendiente en USD de una venta, sin factura, lista para facturar. */
function cuota_usd() {
	return {
		id: 11,
		venta_id: 5,
		numero: 3,
		moneda: 'USD',
		monto: 500,
		monto_pagado: 0,
		estado: 'pendiente',
		facturable: true,
		factura: null,
	}
}

/* ---------- Lectura de la cotización ---------- */

test('interpretar_cotizacion: «1.200» y otros grupos de miles sin coma se rechazan por ambiguos', () => {
	;['1.200', '1.450', '0.500', '12.345.678', ' 1.200 '].forEach((tasa) => {
		const resultado = facturacion.interpretar_cotizacion(tasa)
		assert.equal(resultado.numero, null, 'tasa ' + tasa)
		assert.equal(resultado.texto, '', 'tasa ' + tasa)
		assert.match(resultado.error, /punto de miles/i, 'tasa ' + tasa)
		assert.match(resultado.error, /coma/i, 'tasa ' + tasa)
	})
})

test('interpretar_cotizacion: el mensaje de ambigüedad propone las dos escrituras válidas', () => {
	const error = facturacion.interpretar_cotizacion('1.200').error
	assert.ok(error.includes('1200'), error)
	assert.ok(error.includes('1.200,00'), error)
})

test('interpretar_cotizacion: punto de miles con coma decimal se acepta', () => {
	assert.deepEqual(facturacion.interpretar_cotizacion('1.200,50'), { numero: 1200.5, texto: '1.200,50', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1.200,5'), { numero: 1200.5, texto: '1.200,5', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1.200,00'), { numero: 1200, texto: '1.200,00', error: null })
	assert.equal(facturacion.interpretar_cotizacion('12.345.678,1234').numero, 12345678.1234)
})

test('interpretar_cotizacion: decimal con coma o con punto, sin miles, se acepta', () => {
	assert.deepEqual(facturacion.interpretar_cotizacion('1200.5'), { numero: 1200.5, texto: '1.200,5', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1200,5'), { numero: 1200.5, texto: '1.200,5', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1200'), { numero: 1200, texto: '1.200', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1200.1234'), { numero: 1200.1234, texto: '1.200,1234', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1.2'), { numero: 1.2, texto: '1,2', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion('1.2345'), { numero: 1.2345, texto: '1,2345', error: null })
})

test('interpretar_cotizacion: un número de JavaScript no es ambiguo', () => {
	assert.deepEqual(facturacion.interpretar_cotizacion(1200.5), { numero: 1200.5, texto: '1.200,5', error: null })
	assert.deepEqual(facturacion.interpretar_cotizacion(1.234), { numero: 1.234, texto: '1,234', error: null })
})

test('interpretar_cotizacion: formatos mezclados, de más decimales o no positivos dan error', () => {
	;['', '0', '0,00', '-3', 'abc', '1,200.50', '1.200.5', '1.20.000', '1200.12345', '1.200,12345', '1e3', null, undefined].forEach(
		(tasa) => {
			const resultado = facturacion.interpretar_cotizacion(tasa)
			assert.equal(resultado.numero, null, 'tasa ' + tasa)
			assert.equal(resultado.texto, '', 'tasa ' + tasa)
			assert.equal(typeof resultado.error, 'string', 'tasa ' + tasa)
			assert.ok(resultado.error.length > 0, 'tasa ' + tasa)
		},
	)
	assert.match(facturacion.interpretar_cotizacion('1200.12345').error, /cuatro decimales/i)
})

/* ---------- El total y el payload usan la misma lectura ---------- */

test('convertir_a_pesos: «1.200» no da un total; «1.200,5» da el de mil doscientos', () => {
	assert.equal(facturacion.convertir_a_pesos(500, '1.200'), null)
	assert.equal(facturacion.convertir_a_pesos(500, '1.200,5'), 600250)
	assert.equal(facturacion.convertir_a_pesos(1000, 1.234), 1234)
})

test('validar_formulario: «1.200» marca la cotización con el mensaje de miles y no hay total', () => {
	const resultado = facturacion.validar_formulario(cuota_usd(), { descripcion: 'Cuota 3', cotizacion: '1.200' })
	assert.equal(resultado.valido, false)
	assert.equal(resultado.total_pesos, null)
	assert.match(resultado.errores.cotizacion, /punto de miles/i)
})

test('validar_formulario: «1.200,50» es válido y da el total en pesos', () => {
	const resultado = facturacion.validar_formulario(cuota_usd(), { descripcion: 'Cuota 3', cotizacion: '1.200,50' })
	assert.equal(resultado.valido, true)
	assert.equal(resultado.total_pesos, 600250)
	assert.deepEqual(resultado.errores, {})
})

test('armar_payload_de_factura: «1.200,50» viaja como el número 1200.5', () => {
	const payload = facturacion.armar_payload_de_factura(cuota_usd(), { descripcion: 'Cuota 3', cotizacion: '1.200,50' })
	assert.deepEqual(payload, { importe: 600250, descripcion: 'Cuota 3', cotizacion: 1200.5 })
})

test('armar_payload_de_factura: «1.200» nunca viaja como 1.2', () => {
	const payload = facturacion.armar_payload_de_factura(cuota_usd(), { descripcion: 'Cuota 3', cotizacion: '1.200' })
	assert.equal(payload.importe, null)
	assert.ok(!('cotizacion' in payload))
})
