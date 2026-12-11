import test from 'node:test'
import assert from 'node:assert/strict'
import * as facturacion from '../../src/components/cobranzas/facturacion_cuota.js'

/**
 * Misión arca-cuotas-ventas, integración con la API: factura `reenviable`.
 *
 * Cuando «Verificar» consulta a ARCA y ARCA confirma que el número reservado NO existe, la API deja
 * la factura en `reenviable`. Volver a ofrecer Verificar sería un bucle: la fila ofrece Reenviar,
 * que manda el MISMO comprobante (mismo número, fecha, documento e importe) por la ruta de emitir.
 * Contrato:
 *
 *   accion_de_factura(cuota, en_curso_local)
 *       'reenviar' si la factura está `reenviable` (en curso o no: el botón se deshabilita aparte).
 *       Los demás estados no cambian.
 *   armar_payload_de_reenvio(cuota)
 *       { importe } con el `importe_total` guardado del intento, a centavos; null si no es
 *       reenviable o el total no es positivo. Nunca lleva cotización ni descripción.
 *   confirmacion_de_reenvio(cuota)
 *       Texto para confirmar: el número de cuota y el total guardado con centavos, aclarando que
 *       es el mismo comprobante y no uno nuevo. '' si no es reenviable.
 */

/** Cuota en USD de una venta con un intento de factura en el estado indicado. */
function cuota_con_factura(estado, importe_total = 600250.5) {
	return {
		id: 11,
		venta_id: 5,
		numero: 3,
		moneda: 'USD',
		monto: 500,
		monto_pagado: 0,
		estado: 'pendiente',
		facturable: true,
		factura: {
			id: 90,
			estado,
			cbte_numero: 41,
			punto_venta: 3,
			importe_total,
			descripcion: 'Cuota 3',
			cotizacion: 1200.501,
			moneda_cuota: 'USD',
			cae: null,
			afip_produccion: false,
		},
	}
}

/* ---------- Acción de la fila ---------- */

test('accion_de_factura: reenviable ofrece Reenviar y no Verificar (evita el bucle)', () => {
	assert.equal(facturacion.accion_de_factura(cuota_con_factura('reenviable')), 'reenviar')
	assert.equal(facturacion.accion_de_factura(cuota_con_factura('reenviable'), true), 'reenviar')
})

test('accion_de_factura: los estados anteriores siguen igual', () => {
	assert.equal(facturacion.accion_de_factura(cuota_con_factura('autorizada')), 'pdf')
	assert.equal(facturacion.accion_de_factura(cuota_con_factura('incierta')), 'verificar')
	assert.equal(facturacion.accion_de_factura(cuota_con_factura('enviando')), 'verificar')
	assert.equal(facturacion.accion_de_factura(cuota_con_factura('enviando'), true), null)
	assert.equal(facturacion.accion_de_factura({ ...cuota_con_factura('x'), factura: null }), 'facturar')
})

/* ---------- Payload del reenvío ---------- */

test('armar_payload_de_reenvio: sólo el importe_total guardado, sin cotización ni descripción', () => {
	assert.deepEqual(facturacion.armar_payload_de_reenvio(cuota_con_factura('reenviable')), { importe: 600250.5 })
	assert.deepEqual(facturacion.armar_payload_de_reenvio(cuota_con_factura('reenviable', '1234.565')), { importe: 1234.57 })
})

test('armar_payload_de_reenvio: no reenviable o sin total positivo no arma nada', () => {
	assert.equal(facturacion.armar_payload_de_reenvio(cuota_con_factura('incierta')), null)
	assert.equal(facturacion.armar_payload_de_reenvio(cuota_con_factura('reenviable', 0)), null)
	assert.equal(facturacion.armar_payload_de_reenvio(cuota_con_factura('reenviable', null)), null)
	assert.equal(facturacion.armar_payload_de_reenvio({ ...cuota_con_factura('x'), factura: null }), null)
	assert.equal(facturacion.armar_payload_de_reenvio(null), null)
})

test('armar_payload_de_reenvio: no modifica la cuota', () => {
	const cuota = cuota_con_factura('reenviable')
	facturacion.armar_payload_de_reenvio(cuota)
	assert.deepEqual(cuota, cuota_con_factura('reenviable'))
})

/* ---------- Confirmación ---------- */

test('confirmacion_de_reenvio: muestra la cuota y el total guardado con centavos, como el mismo comprobante', () => {
	const texto = facturacion.confirmacion_de_reenvio(cuota_con_factura('reenviable'))
	assert.match(texto, /cuota 3/i)
	assert.match(texto, /\$\s?600\.250,50/)
	assert.match(texto, /mismo comprobante/i)
	assert.doesNotMatch(texto, /rechaz/i)
})

test('confirmacion_de_reenvio: vacía si la factura no es reenviable', () => {
	assert.equal(facturacion.confirmacion_de_reenvio(cuota_con_factura('incierta')), '')
	assert.equal(facturacion.confirmacion_de_reenvio(null), '')
})
