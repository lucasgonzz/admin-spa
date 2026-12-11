import test from 'node:test'
import assert from 'node:assert/strict'
import {
	desglose_paquete,
	formatear_cotizacion,
	monto_esperado_para_pago,
	total_a_facturar,
	normalizar_cotizacion,
	texto_origen,
	validar_cotizacion_manual,
} from '../../src/components/cobranzas/cotizacion_ia.js'

/**
 * Misión mensualidad-paquete-ia (11/12/2026): helpers del control de cotización del dólar del paquete de IA
 * y del desglose en la tabla de Cobranzas › Mensualidades. Contrato: GET cobranzas/mensualidades trae
 * `cotizacion_ia`, PUT cobranzas/cotizacion-ia recibe `{valor}`, y la fila trae `paquete_ia`.
 */

const plata = (n) => '$' + n

test('la cotización manual acepta positivos con hasta dos decimales, con coma o punto', () => {
	assert.deepEqual(validar_cotizacion_manual('1700'), { ok: true, valor: 1700, error: null })
	assert.equal(validar_cotizacion_manual(' 1500,50 ').valor, 1500.5)
	assert.equal(validar_cotizacion_manual('1500.5').valor, 1500.5)
})

test('la cotización manual rechaza vacío, cero, negativos, texto, notación científica y tres decimales', () => {
	for (const malo of ['', '   ', null, '0', '0,00', '-5', 'abc', '1e3', '1.500,00', '1500,123', '12 34']) {
		const r = validar_cotizacion_manual(malo)
		assert.equal(r.ok, false, String(malo))
		assert.equal(r.valor, null)
		assert.ok(r.error)
	}
})

test('normalizar_cotizacion respeta el contrato y no inventa un valor sin cotización', () => {
	const api = normalizar_cotizacion({ valor: 1500, origen: 'api', fecha: '2026-12-11T10:00:00-03:00' })
	assert.equal(api.valor, 1500)
	assert.equal(api.origen, 'api')
	assert.equal(api.fecha, '2026-12-11T10:00:00-03:00')
	assert.equal(normalizar_cotizacion({ valor: 1700, origen: 'manual', fecha: null }).origen, 'manual')

	const sin = normalizar_cotizacion({ valor: null, origen: 'api', fecha: null })
	assert.equal(sin.valor, null)
	assert.equal(sin.origen, 'no_disponible', 'sin valor no se afirma un origen')

	const vieja = normalizar_cotizacion(undefined)
	assert.equal(vieja.valor, null)
	assert.equal(vieja.informada, false)
	assert.equal(normalizar_cotizacion({ valor: -3, origen: 'manual' }).valor, null)
})

test('formato y origen de la cotización', () => {
	assert.equal(formatear_cotizacion(1500), '1.500,00')
	assert.equal(formatear_cotizacion(null), '—')
	assert.equal(texto_origen({ origen: 'manual' }), 'Manual')
	assert.match(texto_origen({ origen: 'api' }), /promedio/)
	assert.equal(texto_origen({ origen: 'no_disponible' }), 'No disponible')
})

test('el desglose del paquete distingue importe y falta de cotización', () => {
	assert.equal(desglose_paquete(null, plata), null)
	assert.deepEqual(desglose_paquete({ nombre: 'Pro', importe: 60000 }, plata), { texto: 'incluye Pro $60000', sin_cotizacion: false })
	assert.deepEqual(desglose_paquete({ nombre: 'Pro', importe: null }, plata), { texto: 'Pro: sin cotización', sin_cotizacion: true })
})

test('el monto esperado del pago no cae a la base si el paquete de IA no tiene cotización', () => {
	const fila = { total_mensualidad: 50000, paquete_ia: null }
	assert.equal(monto_esperado_para_pago({ monto_esperado: 110000 }, fila), 110000, 'manda el esperado real del período')
	assert.equal(monto_esperado_para_pago(null, fila), 50000, 'sin paquete se usa el total de la fila')
	assert.equal(monto_esperado_para_pago({ monto_esperado: null }, { total_mensualidad: 50000, paquete_ia: { nombre: 'Pro', importe: 60000 } }), 50000)
	assert.equal(monto_esperado_para_pago(null, { total_mensualidad: 50000, paquete_ia: { nombre: 'Pro', importe: null } }), null)
	assert.equal(monto_esperado_para_pago({ monto_esperado: 0 }, fila), 0, 'un cero real no se confunde con faltante')
})

const ficha = { total_mensualidad: 100, paquete_ia: { nombre: 'IA', importe: 50 }, total_con_paquete_ia: 150 }

test('total a facturar: el período con paquete manda sobre la ficha', () => {
	const r = total_a_facturar({ monto_esperado: 130, paquete_ia: { nombre: 'IA', importe: 30 }, factura: null }, ficha)
	assert.equal(r.importe, 130)
	assert.equal(r.facturado, false)
	assert.equal(r.paquete.importe, 30)
})

test('total a facturar: paquete sin tasa en el período da null explícito, no la base', () => {
	const r = total_a_facturar({ monto_esperado: null, paquete_ia: { nombre: 'IA', importe: null }, factura: null }, ficha)
	assert.equal(r.importe, null)
	assert.equal(r.sin_cotizacion, true)
})

test('total a facturar: período con paquete_ia null no hereda el paquete de la ficha actual', () => {
	const r = total_a_facturar({ monto_esperado: null, paquete_ia: null, factura: null }, ficha)
	assert.equal(r.importe, 100)
	assert.equal(r.paquete, null)
})

test('total a facturar: con factura se respeta el importe confirmado', () => {
	const r = total_a_facturar({ monto_esperado: 130, paquete_ia: null, factura: { importe_total: '120.5' } }, ficha)
	assert.equal(r.importe, 120.5)
	assert.equal(r.facturado, true)
})

test('total a facturar: sin período cargado usa la ficha; sin paquete en la ficha, la base', () => {
	assert.equal(total_a_facturar(null, ficha).importe, 150)
	assert.equal(total_a_facturar(null, { total_mensualidad: 100, paquete_ia: undefined, total_con_paquete_ia: null }).importe, 100)
	assert.equal(total_a_facturar(null, { total_mensualidad: 100, paquete_ia: { nombre: 'IA', importe: null }, total_con_paquete_ia: null }).importe, null)
})

/**
 * Misión paquete-ia-tabla-ficha: fila «Agentes Plus» y total estimado de la tabla de conceptos de la
 * ficha (MensualidadTab). El importe en pesos lo manda el backend: no se reconvierte con el USD.
 */
test('tabla de la ficha: el paquete suma su importe al total y conserva los centavos', async () => {
	const modulo = await import('../../src/components/cobranzas/cotizacion_ia.js')
	const r = modulo.desglose_tabla_ficha(81000, { nombre: 'Agentes Plus', precio_usd: 14.5, cotizacion: 1463.1, importe: 21214.8 })
	assert.equal(r.fila.nombre, 'Agentes Plus')
	assert.equal(r.fila.importe, 21214.8)
	assert.equal(r.fila.sin_cotizacion, false)
	assert.equal(r.total, 102214.8)
	assert.equal(r.con_paquete, true)
})

test('tabla de la ficha: paquete sin cotización deja el total pendiente, sin sumar cero', async () => {
	const modulo = await import('../../src/components/cobranzas/cotizacion_ia.js')
	const r = modulo.desglose_tabla_ficha(81000, { nombre: 'Agentes Plus', precio_usd: 14.5, cotizacion: null, importe: null })
	assert.equal(r.fila.sin_cotizacion, true)
	assert.equal(r.fila.importe, null)
	assert.equal(r.total, null)
})

test('tabla de la ficha: sin paquete o con API vieja conserva la base', async () => {
	const modulo = await import('../../src/components/cobranzas/cotizacion_ia.js')
	for (const paquete of [null, undefined]) {
		const r = modulo.desglose_tabla_ficha(81000, paquete)
		assert.equal(r.fila, null)
		assert.equal(r.total, 81000)
		assert.equal(r.con_paquete, false)
	}
})
