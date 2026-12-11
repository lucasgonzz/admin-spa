import test from 'node:test'
import assert from 'node:assert/strict'
import { etiqueta_de_rol } from '../../src/components/client/tokens/rol_de_persona.js'

/**
 * CA20 de la misión asistente-empleados: etiqueta «Dueño» / «Empleado» en el panel "Por persona"
 * de la pestaña Tokens. La lógica es pura y vive en `rol_de_persona.js`; TokensTab.vue sólo la usa.
 * Contrato (§12): `rol` es 'dueno' | 'empleado' | null; ausente = empresa viejo.
 */

test('CA20: rol dueno devuelve «Dueño»', () => {
	assert.equal(etiqueta_de_rol({ rol: 'dueno' }), 'Dueño')
})

test('CA20: rol empleado devuelve «Empleado»', () => {
	assert.equal(etiqueta_de_rol({ rol: 'empleado' }), 'Empleado')
})

test('CA20: rol null, ausente o fila automática no muestran etiqueta', () => {
	assert.equal(etiqueta_de_rol({ rol: null }), '')
	assert.equal(etiqueta_de_rol({}), '')
	assert.equal(etiqueta_de_rol({ es_automatico: true }), '')
})

test('CA20: un rol desconocido, o una fila nula, tampoco muestran etiqueta', () => {
	assert.equal(etiqueta_de_rol({ rol: 'x' }), '')
	assert.equal(etiqueta_de_rol(null), '')
	assert.equal(etiqueta_de_rol(undefined), '')
})
