import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Ronda 2 de U1 (misión diagnostico-embudo-propio): el refresco de 20 s de la conversación no pisa la marca recién puesta, el mensaje
 * de Meta se ve dentro del panel de la conversación, el aviso «Meta ya recibió…» sale también del registro de la conversación y los
 * mensajes de Meta se muestran tal cual (el respaldo por estado nunca dice que Meta lo tiene si no fue enviado/pendiente).
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

test('debe_conservar_registro mantiene lo devuelto por el PUT hasta que el GET lo refleje o pase el tiempo', async () => {
	const util = await import('../../src/utils/diagnosticos.js')
	const puesto = { id: 1, marca: { valor: 'bueno' }, reunion: null }
	// El GET viejo todavía no trae la marca: se conserva el registro del PUT.
	assert.equal(util.debe_conservar_registro(puesto, { id: 1, marca: null, reunion: null }, 20000), true)
	// El GET ya trae lo mismo: se pasa a usar el del servidor.
	assert.equal(util.debe_conservar_registro(puesto, { id: 1, marca: { valor: 'bueno' }, reunion: null }, 20000), false)
	// La reunión también cuenta.
	const con_reunion = { id: 1, marca: null, reunion: { realizada_at: '2026-12-18T10:00:00Z' } }
	assert.equal(util.debe_conservar_registro(con_reunion, { id: 1, marca: null, reunion: null }, 1000), true)
	assert.equal(util.debe_conservar_registro(con_reunion, { id: 1, marca: null, reunion: { realizada_at: '2026-12-18T10:00:01Z' } }, 1000), false)
	// Pasado el minuto vale el servidor aunque difiera (alguien lo cambió desde otro lado); sin registro propio no hay nada que conservar.
	assert.equal(util.debe_conservar_registro(puesto, { id: 1, marca: null, reunion: null }, 61000), false)
	assert.equal(util.debe_conservar_registro(null, { id: 1 }, 0), false)
	assert.equal(util.debe_conservar_registro(puesto, null, 0), true)
})

test('texto_de_meta muestra el mensaje tal cual y su respaldo no dice que Meta lo tiene si no fue enviado ni pendiente', async () => {
	const util = await import('../../src/utils/diagnosticos.js')
	assert.equal(util.texto_de_meta({ estado: 'omitido', mensaje: 'Texto propio de la API' }), 'Texto propio de la API')
	for (const estado of ['ya_registrado', 'sin_cambios', 'omitido', 'error', 'sin_configurar', 'sin_canal']) {
		const texto = util.texto_de_meta({ estado: estado, mensaje: null })
		assert.equal(/Meta ya ten[ií]a|ya recibi/i.test(texto), false, estado + ': ' + texto)
	}
	assert.equal(util.texto_de_meta({ estado: 'ya_registrado', mensaje: null }), '')
	assert.notEqual(util.texto_de_meta({ estado: 'error', mensaje: null }), '')
	assert.notEqual(util.texto_de_meta({ estado: 'sin_canal', mensaje: null }), '')
})

test('el aviso de «ya recibió» sale del registro de la conversación y tolera meta_lead_bueno null', async () => {
	const util = await import('../../src/utils/diagnosticos.js')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: { valor: 'bueno' }, meta_lead_bueno: { estado: 'enviado' } }, null), 'Meta ya recibió la señal: quitar la marca no la retira.')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: { valor: 'bueno' } }, null), '')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: { valor: 'bueno' }, meta_lead_bueno: null }, 'no_sirve'), '')
})

test('la conversación muestra el mensaje de Meta dentro del panel y la marca usa el registro de la conversación', () => {
	const conversacion = readFileSync(resolve(raiz, 'src/components/diagnosticos/conversacion/Index.vue'), 'utf8')
	assert.match(conversacion, /aviso_de_marca/)
	assert.match(conversacion, /@marcado="al_marcar"/)
	assert.match(conversacion, /registro_del_servidor = cuerpo\.cuestionario/)
	const marca = readFileSync(resolve(raiz, 'src/components/diagnosticos/MarcaDelDiagnostico.vue'), 'utf8')
	assert.match(marca, /debe_conservar_registro/)
})
