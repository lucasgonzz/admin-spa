import test from 'node:test'
import assert from 'node:assert/strict'
import * as facturacion from '../../src/components/cobranzas/facturacion_cuota.js'

/**
 * Misión arca-cuotas-ventas, CA6: Cobranzas > Ventas muestra por cuota Facturar, Verificar o
 * Ver/Imprimir PDF, con un formulario que calcula el total en pesos antes de confirmar.
 *
 * Contrato mínimo del módulo `src/components/cobranzas/facturacion_cuota.js` (funciones puras, sin
 * Vue ni red). La tasa, el estado y la elegibilidad no son funciones públicas aparte: se prueban a
 * través de estas seis.
 *
 *   importe_a_facturar(cuota)
 *       Número con 2 decimales o null si no hay importe positivo. Pendiente/parcial: el nominal (la
 *       cuota entera es la unidad de facturación). Pagada: lo pagado si es positivo, si no el nominal.
 *   convertir_a_pesos(importe, cotizacion)
 *       importe × cotización redondeado half-up a centavos, exacto en decimal. null si el importe no
 *       es positivo o la cotización no es un número positivo con hasta 4 decimales.
 *   accion_de_factura(cuota, en_curso_local = false)
 *       'pdf' (autorizada, aunque ya no sea facturable) | 'verificar' (incierta, o enviando que no está
 *       en curso en esta pantalla: se recupera tras un corte o recarga) | 'facturar' (facturable sin
 *       factura) | null (enviando en curso local, no elegible, o API anterior sin `facturable`).
 *   descripcion_inicial(cuota, venta)
 *       Texto precargado con el número de cuota y la descripción de la venta si existe, hasta 255.
 *   validar_formulario(cuota, formulario)
 *       { valido, errores: { clave: texto }, total_pesos }. En USD exige cotización válida; en ARS la
 *       ignora. Descripción de hasta 255 caracteres. Importe positivo.
 *   armar_payload_de_factura(cuota, formulario)
 *       { importe, descripcion?, cotizacion? } para el POST. El importe es el total en pesos calculado
 *       (nunca uno del formulario); la API lo recalcula y lo contrasta.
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

/** Cuota en pesos de una venta, sin factura, lista para facturar. */
function cuota_ars() {
	return { ...cuota_usd(), id: 12, moneda: 'ARS', monto: 100000 }
}

/** Factura de ejemplo con el objeto que agrega el JSON de cuotas de la API. */
function factura(estado) {
	return {
		id: 90,
		estado,
		cbte_numero: 41,
		punto_venta: 3,
		importe_total: 600250,
		descripcion: 'Cuota 3',
		cotizacion: 1200.5,
		moneda_cuota: 'USD',
		cae: '70123456789012',
		fecha_comprobante: '2026-12-09',
		afip_produccion: false,
	}
}

/* ---------- Importe a facturar ---------- */

test('importe_a_facturar: pendiente y parcial toman el nominal completo de la cuota', () => {
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), estado: 'pendiente' }), 100000)
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), estado: 'parcial', monto_pagado: 30000 }), 100000)
})

test('importe_a_facturar: pagada usa lo registrado y, sin importe positivo, el nominal', () => {
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), estado: 'pagada', monto_pagado: 95000 }), 95000)
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), estado: 'pagada', monto_pagado: 0 }), 100000)
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), estado: 'pagada', monto_pagado: null }), 100000)
})

test('importe_a_facturar: acepta texto numérico y redondea a centavos', () => {
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), monto: '666.666' }), 666.67)
})

test('importe_a_facturar: sin importe positivo devuelve null (no se emite)', () => {
	;[0, -50, null, 'abc'].forEach((monto) => {
		assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), monto }), null, 'monto ' + String(monto))
	})
	assert.equal(facturacion.importe_a_facturar({ ...cuota_ars(), estado: 'pagada', monto: 0, monto_pagado: 0 }), null)
})

test('importe_a_facturar: no modifica la cuota', () => {
	const cuota = cuota_usd()
	facturacion.importe_a_facturar(cuota)
	assert.deepEqual(cuota, cuota_usd())
})

/* ---------- Conversión redondeada ---------- */

test('convertir_a_pesos: USD 500 a 1200.5 da 600250 (caso del criterio CA2)', () => {
	assert.equal(facturacion.convertir_a_pesos(500, 1200.5), 600250)
	assert.equal(facturacion.convertir_a_pesos('500', '1200.5'), 600250)
})

test('convertir_a_pesos: redondea a dos decimales', () => {
	/* 333.33 × 1200.1234 = 400037.132922 */
	assert.equal(facturacion.convertir_a_pesos(333.33, 1200.1234), 400037.13)
})

test('convertir_a_pesos: límite exacto 0.5 × 1.01 = 0.505 sube a 0.51', () => {
	assert.equal(facturacion.convertir_a_pesos(0.5, 1.01), 0.51)
})

test('convertir_a_pesos: límite exacto 1.15 × 1.1 = 1.265 sube a 1.27 (en flotante da 1.26)', () => {
	assert.equal(facturacion.convertir_a_pesos(1.15, 1.1), 1.27)
	/* Un poco por debajo del medio centavo no sube: 0.5 × 1.0099 = 0.50495 */
	assert.equal(facturacion.convertir_a_pesos(0.5, 1.0099), 0.5)
})

test('convertir_a_pesos: tasa inválida o importe inválido devuelve null en vez de NaN o 0', () => {
	;['', null, undefined, 0, '0', -5, 'abc', NaN, Infinity, '1e3', '1200.12345'].forEach((tasa) => {
		assert.equal(facturacion.convertir_a_pesos(500, tasa), null, 'tasa ' + String(tasa))
	})
	assert.equal(facturacion.convertir_a_pesos(0, 1200.5), null)
	assert.equal(facturacion.convertir_a_pesos(null, 1200.5), null)
})

test('convertir_a_pesos: acepta el mínimo de cuatro decimales', () => {
	assert.equal(facturacion.convertir_a_pesos(10000, '0.0001'), 1)
})

/* ---------- Acción por cuota: estados y elegibilidad ---------- */

test('accion_de_factura: sin factura y facturable ofrece Facturar, antes o después de cobrar', () => {
	;['pendiente', 'parcial', 'pagada'].forEach((estado) => {
		const cuota = { ...cuota_usd(), estado, monto_pagado: estado === 'pendiente' ? 0 : 500 }
		assert.equal(facturacion.accion_de_factura(cuota), 'facturar', 'estado ' + estado)
	})
})

test('accion_de_factura: autorizada ofrece Ver/Imprimir PDF desde cualquier estado de cobro', () => {
	;['pendiente', 'parcial', 'pagada'].forEach((estado) => {
		const cuota = { ...cuota_usd(), estado, factura: factura('autorizada') }
		assert.equal(facturacion.accion_de_factura(cuota), 'pdf', 'estado ' + estado)
	})
	/* Conserva el PDF aunque la cuota ya no sea facturable */
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), facturable: false, factura: factura('autorizada') }), 'pdf')
})

test('accion_de_factura: incierta ofrece Verificar y no permite facturar de nuevo', () => {
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), factura: factura('incierta') }), 'verificar')
})

test('accion_de_factura: enviando en curso en esta pantalla bloquea la doble acción', () => {
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), factura: factura('enviando') }, true), null)
})

test('accion_de_factura: enviando que quedó tras un corte o recarga permite Verificar', () => {
	const cuota = { ...cuota_usd(), factura: factura('enviando') }
	assert.equal(facturacion.accion_de_factura(cuota), 'verificar')
	assert.equal(facturacion.accion_de_factura(cuota, false), 'verificar')
})

test('accion_de_factura: un estado desconocido no se muestra como autorizada', () => {
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), factura: factura('rarisimo') }), 'verificar')
})

test('accion_de_factura: API anterior sin la clave facturable oculta la acción', () => {
	const cuota = cuota_usd()
	delete cuota.facturable
	assert.equal(facturacion.accion_de_factura(cuota), null)
})

test('accion_de_factura: facturable false, cuota suelta, sin importe o nula no ofrecen nada', () => {
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), facturable: false }), null)
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), venta_id: null }), null)
	assert.equal(facturacion.accion_de_factura({ ...cuota_usd(), monto: 0 }), null)
	assert.equal(facturacion.accion_de_factura(null), null)
})

/* ---------- Descripción precargada ---------- */

test('descripcion_inicial: incluye el número de cuota y, si hay, la descripción de la venta', () => {
	assert.match(facturacion.descripcion_inicial(cuota_usd(), null), /cuota 3/i)
	const texto = facturacion.descripcion_inicial(cuota_usd(), { descripcion: 'Licencia Gestión anual' })
	assert.match(texto, /cuota 3/i)
	assert.match(texto, /Licencia Gestión anual/)
})

test('descripcion_inicial: nunca supera los 255 caracteres y conserva el número de cuota', () => {
	const texto = facturacion.descripcion_inicial(cuota_usd(), { descripcion: 'x'.repeat(600) })
	assert.ok(texto.length <= 255, 'largo ' + texto.length)
	assert.match(texto, /cuota 3/i)
})

/* ---------- Validación del formulario ---------- */

test('validar_formulario: USD con tasa y descripción es válido y expone el total en pesos', () => {
	const resultado = facturacion.validar_formulario(cuota_usd(), { descripcion: 'Cuota 3', cotizacion: '1200.5' })
	assert.equal(resultado.valido, true)
	assert.equal(resultado.total_pesos, 600250)
	assert.deepEqual(resultado.errores, {})
})

test('validar_formulario: USD sin tasa o con tasa inválida marca el error y no hay total', () => {
	;['', '0', '-3', 'abc', '1200.12345'].forEach((tasa) => {
		const resultado = facturacion.validar_formulario(cuota_usd(), { descripcion: 'Cuota 3', cotizacion: tasa })
		assert.equal(resultado.valido, false, 'tasa ' + tasa)
		assert.equal(resultado.total_pesos, null, 'tasa ' + tasa)
		assert.ok(resultado.errores.cotizacion, 'tasa ' + tasa)
	})
})

test('validar_formulario: ARS no exige ni usa la cotización', () => {
	const resultado = facturacion.validar_formulario(cuota_ars(), { descripcion: 'Cuota 3', cotizacion: '' })
	assert.equal(resultado.valido, true)
	assert.equal(resultado.total_pesos, 100000)
	assert.ok(!('cotizacion' in resultado.errores))
})

test('validar_formulario: la descripción admite 255 caracteres y rechaza 256', () => {
	assert.equal(facturacion.validar_formulario(cuota_ars(), { descripcion: 'x'.repeat(255), cotizacion: '' }).valido, true)
	const resultado = facturacion.validar_formulario(cuota_ars(), { descripcion: 'x'.repeat(256), cotizacion: '' })
	assert.equal(resultado.valido, false)
	assert.ok(resultado.errores.descripcion)
})

test('validar_formulario: cuota sin importe positivo no se puede emitir', () => {
	const resultado = facturacion.validar_formulario({ ...cuota_ars(), monto: 0 }, { descripcion: 'Cuota 3', cotizacion: '' })
	assert.equal(resultado.valido, false)
	assert.ok(resultado.errores.importe)
})

test('validar_formulario: una cuota no elegible (facturable ausente o false) no es válida', () => {
	const formulario = { descripcion: 'Cuota 3', cotizacion: '' }
	assert.equal(facturacion.validar_formulario({ ...cuota_ars(), facturable: false }, formulario).valido, false)
	const vieja = cuota_ars()
	delete vieja.facturable
	assert.equal(facturacion.validar_formulario(vieja, formulario).valido, false)
})

/* ---------- Payload del POST ---------- */

test('armar_payload_de_factura: USD manda total en pesos, descripción recortada y cotización', () => {
	const payload = facturacion.armar_payload_de_factura(cuota_usd(), { descripcion: '  Cuota 3 de licencia  ', cotizacion: '1200.5' })
	assert.deepEqual(payload, { importe: 600250, descripcion: 'Cuota 3 de licencia', cotizacion: 1200.5 })
})

test('armar_payload_de_factura: ARS no manda cotización aunque el formulario la traiga', () => {
	const payload = facturacion.armar_payload_de_factura(cuota_ars(), { descripcion: 'Cuota 3', cotizacion: '1200.5' })
	assert.deepEqual(payload, { importe: 100000, descripcion: 'Cuota 3' })
})

test('armar_payload_de_factura: descripción vacía se omite para que la API use la suya', () => {
	assert.deepEqual(facturacion.armar_payload_de_factura(cuota_ars(), { descripcion: '   ', cotizacion: '' }), { importe: 100000 })
})

test('armar_payload_de_factura: ignora un importe del formulario y no muta las entradas', () => {
	const cuota = cuota_usd()
	const formulario = { descripcion: 'Cuota 3', cotizacion: '1200.5', importe: 1 }
	const payload = facturacion.armar_payload_de_factura(cuota, formulario)
	assert.equal(payload.importe, 600250)
	assert.deepEqual(cuota, cuota_usd())
	assert.deepEqual(formulario, { descripcion: 'Cuota 3', cotizacion: '1200.5', importe: 1 })
})
