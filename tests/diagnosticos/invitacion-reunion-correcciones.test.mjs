/**
 * Correcciones de la revisión 1 de la invitación a la reunión: la línea de la franja con los errores que no dicen
 * «no salió» y cuándo se ofrece conectar el calendario.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as util from '../../src/utils/invitacion_reunion.js'

test('el error que no asegura que el mail no salió se muestra solo', () => {
	const textos = [
		'El mail salió, pero no se pudo registrar el envío.',
		'Se cortó antes de terminar: no sabemos si el mail salió.',
	]
	textos.forEach(function (error) {
		const linea = util.linea_de_la_invitacion({ estado: 'fallida', error: error })
		assert.equal(linea.texto, error)
		assert.equal(linea.titulo, error)
		assert.equal(linea.tono, 'error')
	})
})

test('el enlace para conectar el calendario sale sólo si no hay uno conectado', () => {
	assert.equal(util.falta_conectar_calendario({ sala: ['No hay un Google Calendar conectado para crear la sala.'] }), true)
	// Google conectado que falló: la sala pasa a «pegar» sin ese aviso.
	assert.equal(util.falta_conectar_calendario({}), false)
	assert.equal(util.falta_conectar_calendario({ sala: ['La reunión tiene un evento en el calendario, pero sin link. Pegalo acá.'] }), false)
})

test('el panel usa esa regla en el enlace a Usuarios', () => {
	const panel = readFileSync(new URL('../../src/components/diagnosticos/conversacion/InvitacionALaReunion.vue', import.meta.url), 'utf8')
	assert.match(panel, /<router-link v-if="falta_calendario" class="invitacion__enlace" to="\/usuarios-admin"/)
})
