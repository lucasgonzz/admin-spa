import test from 'node:test'
import assert from 'node:assert/strict'
import * as sync from '../../src/utils/mensualidad_sincronizacion.js'

/**
 * CA21 de la misión cobranza-sincronia-y-bloqueo (30/11/2026): botones «Traer datos del cliente» y
 * «Enviar al sistema del cliente» de la pestaña Mensualidad. Contrato interno admin-api → admin-spa (§5.4 del plan).
 * La lógica es pura y vive en `src/utils/mensualidad_sincronizacion.js`; MensualidadTab.vue sólo la usa.
 */

/** Estado guardado de ejemplo (lo que devuelve GET client/{id}/mensualidad). */
function guardado() {
	return {
		payment_expired_at: '2026-12-10',
		tiene_ecommerce: true,
		tiene_mercado_libre: false,
		tiene_tienda_nube: false,
		bloquear_sistema: false,
		precio_plan: 10000,
		precio_por_cuenta: 1000,
		precio_ecommerce: null,
		precio_mercado_libre: null,
		precio_tienda_nube: null,
		cantidad_empleados: 2,
	}
}

test('campos_sin_guardar: formulario igual a lo guardado no marca nada', () => {
	assert.deepEqual(sync.campos_sin_guardar(guardado(), guardado()), [])
})

test('campos_sin_guardar: detecta fecha, toggles y bloqueo cambiados', () => {
	const form = Object.assign(guardado(), {
		payment_expired_at: '2027-01-10',
		tiene_mercado_libre: true,
		bloquear_sistema: true,
	})
	const cambiados = sync.campos_sin_guardar(form, guardado())
	assert.deepEqual(cambiados.sort(), ['bloquear_sistema', 'payment_expired_at', 'tiene_mercado_libre'])
})

test('campos_sin_guardar: ignora cantidad_empleados (es sólo lectura)', () => {
	const form = Object.assign(guardado(), { cantidad_empleados: 99 })
	assert.deepEqual(sync.campos_sin_guardar(form, guardado()), [])
})

test('campos_sin_guardar: la fecha con hora ISO y la sin hora son la misma; null y vacío también', () => {
	const form = Object.assign(guardado(), { payment_expired_at: '2026-12-10', precio_ecommerce: '' })
	const base = Object.assign(guardado(), { payment_expired_at: '2026-12-10T00:00:00.000000Z', precio_ecommerce: null })
	assert.deepEqual(sync.campos_sin_guardar(form, base), [])
})

test('campos_sin_guardar: sin estado guardado no hay nada que comparar', () => {
	assert.deepEqual(sync.campos_sin_guardar(guardado(), null), [])
})

test('CAMPOS_ENVIADOS: sólo los campos que viajan al cliente y todos tienen etiqueta legible', () => {
	assert.ok(sync.CAMPOS_ENVIADOS.includes('payment_expired_at'))
	assert.ok(sync.CAMPOS_ENVIADOS.includes('bloquear_sistema'))
	assert.ok(!sync.CAMPOS_ENVIADOS.includes('cantidad_empleados'))
	sync.CAMPOS_ENVIADOS.forEach((clave) => {
		assert.notEqual(sync.etiqueta_de_campo(clave), clave, 'sin etiqueta: ' + clave)
	})
	assert.equal(sync.etiqueta_de_campo('clave_desconocida'), 'clave_desconocida')
})

test('deshabilita_sincronizacion: sólo para sin_configuracion y version_anterior', () => {
	assert.equal(sync.deshabilita_sincronizacion('sin_configuracion'), true)
	assert.equal(sync.deshabilita_sincronizacion('version_anterior'), true)
	;['error_del_cliente', 'sin_conexion', 'clave_invalida', 'datos_invalidos', 'ok', '', null, undefined].forEach((motivo) => {
		assert.equal(sync.deshabilita_sincronizacion(motivo), false, 'no debería deshabilitar: ' + motivo)
	})
})

test('texto_del_motivo: un texto claro y sin jerga técnica por cada motivo', () => {
	const motivos = ['sin_configuracion', 'version_anterior', 'clave_invalida', 'datos_invalidos', 'error_del_cliente', 'sin_conexion']
	const textos = motivos.map((motivo) => sync.texto_del_motivo(motivo, null))
	textos.forEach((texto) => {
		assert.ok(texto.length > 20, 'texto vacío o corto: ' + texto)
		assert.ok(!/HTTP request|status code|Exception/i.test(texto), 'jerga técnica: ' + texto)
	})
	assert.equal(new Set(textos).size, motivos.length, 'cada motivo tiene su propio texto')
	assert.match(sync.texto_del_motivo('version_anterior', null), /versión anterior/)
	assert.match(sync.texto_del_motivo('sin_conexion', null), /conectar/)
})

test('texto_del_motivo: datos_invalidos conserva el detalle que mandó el backend; un motivo desconocido cae al error', () => {
	assert.match(sync.texto_del_motivo('datos_invalidos', 'Precio del plan: debe ser numérico'), /Precio del plan: debe ser numérico/)
	assert.match(sync.texto_del_motivo('motivo_raro', 'Algo pasó'), /Algo pasó/)
	assert.ok(sync.texto_del_motivo(undefined, null).length > 10)
})

/** Respuesta de actualizar-en-cliente con la empresa nueva que confirmó todo y el bloqueo. */
function envio_confirmado() {
	return {
		soportado: true,
		motivo: 'ok',
		payment_expired_at: '2026-12-10',
		total_mensualidad: 16000,
		enviado: { bloquear_sistema: true, tiene_ecommerce: true },
		aplicado: { fecha: true, total_mensualidad: 16000, marcas_de_cobro: true, bloqueo: true },
		avisos: [],
	}
}

test('texto_resultado_envio: incluye fecha, total y BLOQUEADO cuando el cliente lo confirmó', () => {
	const texto = sync.texto_resultado_envio(envio_confirmado())
	assert.match(texto, /10\/12\/2026/)
	assert.match(texto, /\$16\.000/)
	assert.match(texto, /BLOQUEADO/)
})

test('texto_resultado_envio: no dice BLOQUEADO si el cliente no lo pidió o confirmó que está habilitado', () => {
	const sin_bloqueo = envio_confirmado()
	sin_bloqueo.enviado.bloquear_sistema = false
	sin_bloqueo.aplicado.bloqueo = false
	const texto = sync.texto_resultado_envio(sin_bloqueo)
	assert.match(texto, /10\/12\/2026/)
	assert.match(texto, /\$16\.000/)
	assert.doesNotMatch(texto, /BLOQUEADO/)
})

test('texto_resultado_envio: versión anterior (bloqueo null con bloqueo pedido) avisa y no dice BLOQUEADO', () => {
	const vieja = envio_confirmado()
	vieja.aplicado.bloqueo = null
	vieja.aplicado.marcas_de_cobro = null
	const texto = sync.texto_resultado_envio(vieja)
	assert.doesNotMatch(texto, /BLOQUEADO/)
	assert.match(texto, /versión anterior/)
	assert.match(texto, /bloqueo/)
})

test('texto_resultado_envio: bloqueo null sin haberlo pedido no inventa avisos', () => {
	const vieja = envio_confirmado()
	vieja.enviado.bloquear_sistema = false
	vieja.aplicado.bloqueo = null
	assert.doesNotMatch(sync.texto_resultado_envio(vieja), /versión anterior/)
})

test('texto_resultado_envio: si falló usa el texto del motivo', () => {
	const texto = sync.texto_resultado_envio({ soportado: false, motivo: 'sin_conexion', error: 'x', reintentable: true })
	assert.match(texto, /conectar/)
	assert.doesNotMatch(texto, /Aplicado/)
})

/** Lo que trae «Traer datos del cliente»: qué tiene funcionando el sistema del cliente. */
function traido() {
	return {
		en_el_sistema_del_cliente: { ecommerce: true, mercado_libre: false, tienda_nube: false },
		difiere_de_lo_cobrado: { ecommerce: false, mercado_libre: false, tienda_nube: false },
	}
}

test('diferencias_con_el_sistema: informa qué tiene el sistema y avisa cuando difiere de lo cobrado', () => {
	const form = { tiene_ecommerce: false, tiene_mercado_libre: true, tiene_tienda_nube: false }
	const filas = sync.diferencias_con_el_sistema(traido(), form)
	assert.equal(filas.length, 3)
	const por_clave = {}
	filas.forEach((fila) => { por_clave[fila.clave] = fila })
	// Lo tiene el sistema y no se cobra.
	assert.equal(por_clave.tiene_ecommerce.en_el_sistema, true)
	assert.equal(por_clave.tiene_ecommerce.difiere, true)
	assert.match(por_clave.tiene_ecommerce.texto, /no lo cobrás/)
	// Se cobra y el sistema no lo tiene.
	assert.equal(por_clave.tiene_mercado_libre.en_el_sistema, false)
	assert.equal(por_clave.tiene_mercado_libre.difiere, true)
	assert.match(por_clave.tiene_mercado_libre.texto, /Lo cobrás pero/)
	// Coinciden: sin aviso.
	assert.equal(por_clave.tiene_tienda_nube.difiere, false)
	assert.equal(por_clave.tiene_tienda_nube.texto, '')
})

test('diferencias_con_el_sistema: nunca modifica el formulario y sin datos traídos no hay filas', () => {
	const form = { tiene_ecommerce: false, tiene_mercado_libre: true, tiene_tienda_nube: false }
	const copia = JSON.parse(JSON.stringify(form))
	sync.diferencias_con_el_sistema(traido(), form)
	assert.deepEqual(form, copia)
	assert.deepEqual(sync.diferencias_con_el_sistema(null, form), [])
	assert.deepEqual(sync.diferencias_con_el_sistema({}, form), [])
})
