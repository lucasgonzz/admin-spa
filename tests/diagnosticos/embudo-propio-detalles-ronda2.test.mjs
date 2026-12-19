import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Misión diagnostico-embudo-propio, U5 (ronda de detalles):
 * 1) `errores_de_recursos` rechaza títulos con saltos de línea (igual que la API);
 * 2) `borrador_tras_envio` conserva lo que se insertó mientras el envío estaba en vuelo;
 * 3) el editor de recursos deja aire abajo en teléfono para que el botón flotante global no tape «Guardar».
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto. */
function leer(ruta_relativa) {
	return readFileSync(resolve(raiz, ruta_relativa), 'utf8')
}

/** Carga el módulo de utilidades. */
async function cargar_util() {
	return import('../../src/utils/conversacion_diagnostico.js')
}

test('errores_de_recursos rechaza un título con salto de línea (\\n o \\r) y acepta uno normal', async () => {
	const util = await cargar_util()
	const bueno = { titulo: 'Web', url: 'https://a.com', tipo: 'landing' }
	assert.deepEqual(util.errores_de_recursos([bueno]), [])
	;['Uno\ndos', 'Uno\rdos', 'Uno\r\ndos'].forEach(function (titulo) {
		const errores = util.errores_de_recursos([Object.assign({}, bueno, { titulo: titulo })])
		assert.ok(errores.length > 0, 'debía fallar con ' + JSON.stringify(titulo))
		assert.ok(/salto/.test(errores.join(' ')), 'el mensaje debe nombrar los saltos de línea')
	})
	/* Los saltos de los bordes se recortan (la API también hace trim) y no cuentan. */
	assert.deepEqual(util.errores_de_recursos([Object.assign({}, bueno, { titulo: 'Web\n' })]), [])
})

test('borrador_tras_envio: sin cambios se vacía; con algo agregado después queda sólo eso; si no empieza igual, no se toca', async () => {
	const util = await cargar_util()
	assert.equal(typeof util.borrador_tras_envio, 'function')
	/* Comportamiento actual: no se insertó nada. */
	assert.equal(util.borrador_tras_envio('Hola Ana', 'Hola Ana'), '')
	/* Se insertó un recurso durante el envío: queda sólo el recurso, sin los saltos iniciales. */
	assert.equal(util.borrador_tras_envio('Hola Ana\nWeb\nhttps://a.com', 'Hola Ana'), 'Web\nhttps://a.com')
	assert.equal(util.borrador_tras_envio('Hola Ana\n\nWeb', 'Hola Ana'), 'Web')
	/* Lucas tocó lo ya enviado: no se pisa nada. */
	assert.equal(util.borrador_tras_envio('Otra cosa', 'Hola Ana'), 'Otra cosa')
	/* Sin texto enviado registrado (audio) se vacía como siempre. */
	assert.equal(util.borrador_tras_envio('Hola', null), '')
	assert.equal(util.borrador_tras_envio(null, 'Hola'), '')
})

test('el compositor guarda el texto enviado y limpiar() usa borrador_tras_envio', () => {
	const fuente = leer('src/components/diagnosticos/conversacion/ComposerDeWhatsapp.vue')
	assert.match(fuente, /borrador_tras_envio/)
	assert.match(fuente, /texto_enviado\s*=\s*this\.texto/)
	assert.match(fuente, /this\.texto\s*=\s*borrador_tras_envio\(this\.texto,\s*this\.texto_enviado\)/)
})

test('el editor de recursos deja un margen inferior en teléfono (el botón flotante global no tapa «Guardar»)', () => {
	const fuente = leer('src/components/diagnosticos/conversacion/EditorDeRecursos.vue')
	assert.match(fuente, /@media \(max-width: 575\.98px\)\s*\{[^}]*\.conv-editor\s*\{[^}]*padding-bottom:\s*4\.5rem/)
})
