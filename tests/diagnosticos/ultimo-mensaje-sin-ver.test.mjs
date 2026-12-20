import test from 'node:test'
import assert from 'node:assert/strict'

/**
 * CA5 de la misión diag-ultimo-mensaje (SPA): funciones puras que alimentan la lista y las pestañas de Diagnósticos.
 * Contrato C1 de `.mision/PLAN.md` (campos nuevos y opcionales de `GET cuestionarios`):
 *  - `whatsapp.ultimo_mensaje_direccion`: 'in' (lo mandó el lead) | 'out' (lo mandó Lucas) | null;
 *  - `whatsapp.sin_ver`: bool (último mensaje entrante que Lucas todavía no vio);
 *  - `pestanas_sin_ver`: {nuevos, buenos, no_sirven} (puede faltar o ser null).
 * Funciones fijadas acá:
 *  - `texto_del_ultimo_mensaje(fila, ahora)` en conversacion_diagnostico.js: «Vos · hace 2 días», «Lead · hace 3 h» o «—»;
 *  - `fila_sin_ver(fila)` en conversacion_diagnostico.js: true sólo con `whatsapp.sin_ver === true`;
 *  - `pestanas_con_cantidad(contadores, sin_ver)` en diagnosticos.js: el 2º argumento es opcional (retrocompatible).
 */

/** Instante fijo de referencia (ms) para que los «hace N» no dependan del reloj. */
const AHORA = Date.parse('2026-12-20T12:00:00Z')

/** Arma una fila del listado con el bloque `whatsapp` indicado. */
function fila_con(whatsapp) {
	return { id: 1, whatsapp: whatsapp }
}

async function cargar_conversacion() {
	return await import('../../src/utils/conversacion_diagnostico.js')
}

async function cargar_diagnosticos() {
	return await import('../../src/utils/diagnosticos.js')
}

test('CA5: texto_del_ultimo_mensaje muestra «Vos» con los días cuando lo mandó Lucas', async () => {
	const { texto_del_ultimo_mensaje } = await cargar_conversacion()
	const fila = fila_con({ ultimo_mensaje_direccion: 'out', ultimo_mensaje_at: '2026-12-18T12:00:00Z' })
	assert.equal(texto_del_ultimo_mensaje(fila, AHORA), 'Vos · hace 2 días')
})

test('CA5: texto_del_ultimo_mensaje muestra «Lead» con las horas cuando lo mandó el lead', async () => {
	const { texto_del_ultimo_mensaje } = await cargar_conversacion()
	const fila = fila_con({ ultimo_mensaje_direccion: 'in', ultimo_mensaje_at: '2026-12-20T09:00:00Z' })
	assert.equal(texto_del_ultimo_mensaje(fila, AHORA), 'Lead · hace 3 h')
})

test('CA5: texto_del_ultimo_mensaje devuelve «—» sin mensajes, sin bloque o sin fila', async () => {
	const { texto_del_ultimo_mensaje } = await cargar_conversacion()
	assert.equal(texto_del_ultimo_mensaje(fila_con({ ultimo_mensaje_direccion: null, ultimo_mensaje_at: null }), AHORA), '—')
	assert.equal(texto_del_ultimo_mensaje({ id: 1, whatsapp: null }, AHORA), '—')
	assert.equal(texto_del_ultimo_mensaje(null, AHORA), '—')
})

test('CA5: texto_del_ultimo_mensaje sin dirección (API vieja) muestra sólo el hace cuánto', async () => {
	const { texto_del_ultimo_mensaje } = await cargar_conversacion()
	const fila = fila_con({ ultimo_mensaje_at: '2026-12-20T11:30:00Z' })
	assert.equal(texto_del_ultimo_mensaje(fila, AHORA), 'hace 30 min')
})

test('CA5: fila_sin_ver es true sólo con whatsapp.sin_ver === true', async () => {
	const { fila_sin_ver } = await cargar_conversacion()
	assert.equal(fila_sin_ver(fila_con({ sin_ver: true })), true)
	assert.equal(fila_sin_ver(fila_con({ sin_ver: false })), false)
	assert.equal(fila_sin_ver(fila_con({})), false)
	assert.equal(fila_sin_ver(fila_con({ sin_ver: 'true' })), false)
	assert.equal(fila_sin_ver({ id: 1 }), false)
	assert.equal(fila_sin_ver(null), false)
})

test('CA5: pestanas_con_cantidad suma sin_ver por pestaña cuando se lo pasan', async () => {
	const { pestanas_con_cantidad } = await cargar_diagnosticos()
	const pestanas = pestanas_con_cantidad({ nuevos: 5, buenos: 2, no_sirven: 1 }, { nuevos: 3, buenos: 0, no_sirven: 1 })
	assert.deepEqual(pestanas.map(function (p) { return p.sin_ver }), [3, 0, 1])
	assert.deepEqual(pestanas.map(function (p) { return p.cantidad }), [5, 2, 1])
})

test('CA5: pestanas_con_cantidad es retrocompatible: sin 2º argumento o con null, sin_ver es 0', async () => {
	const { pestanas_con_cantidad } = await cargar_diagnosticos()
	const sin_segundo = pestanas_con_cantidad({ nuevos: 5, buenos: 2, no_sirven: 1 })
	assert.deepEqual(sin_segundo.map(function (p) { return p.sin_ver }), [0, 0, 0])
	assert.deepEqual(sin_segundo.map(function (p) { return p.cantidad }), [5, 2, 1])
	const con_null = pestanas_con_cantidad(null, null)
	assert.deepEqual(con_null.map(function (p) { return p.sin_ver }), [0, 0, 0])
	// Valores basura no rompen: cuentan como 0.
	const basura = pestanas_con_cantidad({}, { nuevos: 'x', buenos: -2 })
	assert.deepEqual(basura.map(function (p) { return p.sin_ver }), [0, 0, 0])
})
