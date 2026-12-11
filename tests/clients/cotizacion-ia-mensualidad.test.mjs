import test from 'node:test'
import assert from 'node:assert/strict'
import {
	desglose_paquete,
	formatear_cotizacion,
	monto_esperado_para_pago,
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
