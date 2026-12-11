import test from 'node:test'
import assert from 'node:assert/strict'
import * as sync from '../../src/utils/mensualidad_sincronizacion.js'

/**
 * Ronda 2 de la misión cobranza-sincronia-y-bloqueo (30/11/2026): el PUT de guardar no manda precios ni
 * cantidad de empleados (los precios sólo cambian por «actualización de precios»; los empleados vienen del
 * cliente), y dos textos de la pantalla no deben mentir ni repetirse.
 */

/** Formulario de ejemplo con un cliente SIN precios cargados (null) y todo lo demás editable. */
function form() {
	return {
		payment_expired_at: '2026-12-10',
		mensualidad_inicio: '2026-01',
		precio_plan: null,
		precio_por_cuenta: null,
		precio_ecommerce: 3000,
		precio_mercado_libre: null,
		precio_tienda_nube: null,
		cantidad_empleados: 4,
		tiene_ecommerce: true,
		tiene_mercado_libre: false,
		tiene_tienda_nube: true,
		bloquear_sistema: true,
		no_paga_mensualidad: false,
		afip_cuit: '20123456789',
		facturar_consumidor_final: false,
	}
}

test('armar_payload_de_guardado: no incluye precios ni cantidad_empleados', () => {
	const payload = sync.armar_payload_de_guardado(form())
	;['precio_plan', 'precio_por_cuenta', 'precio_ecommerce', 'precio_mercado_libre', 'precio_tienda_nube', 'cantidad_empleados'].forEach((clave) => {
		assert.ok(!(clave in payload), 'no debería mandar ' + clave)
	})
})

test('armar_payload_de_guardado: conserva fecha, módulos, bloqueo, no paga y fiscales', () => {
	const payload = sync.armar_payload_de_guardado(form())
	assert.equal(payload.payment_expired_at, '2026-12-10')
	assert.equal(payload.mensualidad_inicio, '2026-01')
	assert.equal(payload.tiene_ecommerce, true)
	assert.equal(payload.tiene_mercado_libre, false)
	assert.equal(payload.tiene_tienda_nube, true)
	assert.equal(payload.bloquear_sistema, true)
	assert.equal(payload.no_paga_mensualidad, false)
	assert.equal(payload.afip_cuit, '20123456789')
})

test('armar_payload_de_guardado: no modifica el formulario', () => {
	const f = form()
	sync.armar_payload_de_guardado(f)
	assert.deepEqual(f, form())
})

test('texto_del_motivo: datos_invalidos no repite el prefijo si el backend ya lo trae', () => {
	const texto = sync.texto_del_motivo('datos_invalidos', 'El sistema del cliente rechazó los datos: el precio del plan.')
	assert.equal(texto.match(/rechazó los datos/g).length, 1)
	assert.match(texto, /precio del plan/)
})

test('estado_del_bloqueo: sin bloqueo pedido y sin confirmación no hay nada que decir', () => {
	assert.equal(sync.estado_del_bloqueo(false, null, [], null), 'ninguno')
})

test('estado_del_bloqueo: confirmado por el cliente', () => {
	assert.equal(sync.estado_del_bloqueo(true, true, [], { soportado: true }), 'confirmado')
})

test('estado_del_bloqueo: pedido y nunca enviado, o con bloqueo entre los cambios sin enviar, falta enviar', () => {
	assert.equal(sync.estado_del_bloqueo(true, null, [], null), 'falta_enviar')
	assert.equal(sync.estado_del_bloqueo(true, null, ['bloquear_sistema'], { soportado: true }), 'falta_enviar')
})

test('estado_del_bloqueo: ya enviado, nada pendiente y el cliente no lo confirmó = versión anterior (no dice falta enviar)', () => {
	assert.equal(sync.estado_del_bloqueo(true, null, [], { soportado: true }), 'version_anterior')
})

test('estado_del_bloqueo: el cliente respondió y NO aplicó el bloqueo (false) es no_aplicado, no versión anterior', () => {
	assert.equal(sync.estado_del_bloqueo(true, false, [], { soportado: true }), 'no_aplicado')
})

test('estado_del_bloqueo: no_aplicado con cambios pendientes de enviar sigue siendo falta_enviar', () => {
	assert.equal(sync.estado_del_bloqueo(true, false, ['bloquear_sistema'], { soportado: true }), 'falta_enviar')
})

test('estado_del_bloqueo: version_anterior queda sólo para null', () => {
	assert.equal(sync.estado_del_bloqueo(true, null, [], { soportado: true }), 'version_anterior')
})
