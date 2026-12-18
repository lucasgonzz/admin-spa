import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA25 de la misión diagnostico-embudo-propio (U5, 18/12/2026): menú «Recursos» del compositor de la conversación del diagnóstico.
 *
 * «Recursos» inserta `titulo\nurl` al final del borrador (misma burbuja) y enfoca el textarea; NUNCA manda: Lucas aprieta Enviar.
 * «Editar recursos» abre el editor (alta, baja, orden) que guarda con `PUT cuestionarios/recursos`.
 * Fija las funciones puras de `src/utils/conversacion_diagnostico.js` y el cableado de los componentes (test de fuente).
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga el módulo de utilidades recién cuando el test lo necesita. */
async function cargar_util() {
	return import('../../src/utils/conversacion_diagnostico.js')
}

/** Devuelve el cuerpo de un método de un componente (desde `nombre(` hasta el siguiente método de dos espacios de sangría). */
function cuerpo_del_metodo(fuente, nombre) {
	const inicio = fuente.search(new RegExp('\\n\\s+' + nombre + '\\([^)]*\\)\\s*\\{'))
	assert.ok(inicio >= 0, 'no está el método ' + nombre)
	const resto = fuente.slice(inicio + 1)
	const fin = resto.slice(1).search(/\n {4}[a-z_]+\([^)]*\) \{/)
	return fin < 0 ? resto : resto.slice(0, fin + 1)
}

test('texto_del_recurso arma «titulo\\nurl»', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_del_recurso({ titulo: 'Nuestra web', url: 'https://comerciocity.com' }), 'Nuestra web\nhttps://comerciocity.com')
	assert.equal(util.texto_del_recurso({ titulo: '  Web  ', url: ' https://a.com ' }), 'Web\nhttps://a.com')
	assert.equal(util.texto_del_recurso(null), '')
})

test('agregar_al_borrador agrega al final, en la misma burbuja, con un salto simple si ya hay texto', async () => {
	const util = await cargar_util()
	const recurso = 'Web\nhttps://a.com'
	assert.equal(util.agregar_al_borrador('', recurso), 'Web\nhttps://a.com')
	assert.equal(util.agregar_al_borrador(null, recurso), 'Web\nhttps://a.com')
	assert.equal(util.agregar_al_borrador('Hola Ana', recurso), 'Hola Ana\nWeb\nhttps://a.com')
	/* Si el borrador ya termina en salto de línea no se suma otro (no se abre una burbuja nueva). */
	assert.equal(util.agregar_al_borrador('Hola Ana\n', recurso), 'Hola Ana\nWeb\nhttps://a.com')
	/* Sigue siendo UNA sola burbuja: sin línea en blanco de por medio. */
	assert.equal(util.separar_burbujas(util.agregar_al_borrador('Hola Ana', recurso)).length, 1)
})

test('errores_de_recursos refleja las reglas de la API (≤ 30, título 1-80, https ≤ 500, tipo del conjunto)', async () => {
	const util = await cargar_util()
	const bueno = { titulo: 'Web', url: 'https://a.com', tipo: 'landing' }
	assert.deepEqual(util.errores_de_recursos([bueno]), [])
	assert.deepEqual(util.errores_de_recursos([]), [])
	assert.ok(util.errores_de_recursos(new Array(31).fill(bueno)).length > 0)
	assert.deepEqual(util.errores_de_recursos(new Array(30).fill(bueno)), [])
	assert.ok(util.errores_de_recursos([Object.assign({}, bueno, { titulo: '' })]).length > 0)
	assert.ok(util.errores_de_recursos([Object.assign({}, bueno, { titulo: 'x'.repeat(81) })]).length > 0)
	assert.ok(util.errores_de_recursos([Object.assign({}, bueno, { url: 'http://a.com' })]).length > 0)
	assert.ok(util.errores_de_recursos([Object.assign({}, bueno, { url: 'https://a.com/' + 'a'.repeat(500) })]).length > 0)
	assert.ok(util.errores_de_recursos([Object.assign({}, bueno, { tipo: 'video' })]).length > 0)
})

test('mover_recurso sube y baja sin pasarse de los bordes y no toca la lista original', async () => {
	const util = await cargar_util()
	const lista = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
	assert.deepEqual(util.mover_recurso(lista, 1, -1).map(function (r) { return r.id }), ['b', 'a', 'c'])
	assert.deepEqual(util.mover_recurso(lista, 1, 1).map(function (r) { return r.id }), ['a', 'c', 'b'])
	assert.deepEqual(util.mover_recurso(lista, 0, -1).map(function (r) { return r.id }), ['a', 'b', 'c'])
	assert.deepEqual(util.mover_recurso(lista, 2, 1).map(function (r) { return r.id }), ['a', 'b', 'c'])
	assert.deepEqual(lista.map(function (r) { return r.id }), ['a', 'b', 'c'])
})

test('el compositor tiene insertar(texto) que NUNCA emite enviar, y enfoca el textarea', () => {
	const fuente = leer('src/components/diagnosticos/conversacion/ComposerDeWhatsapp.vue')
	const cuerpo = cuerpo_del_metodo(fuente, 'insertar')
	assert.doesNotMatch(cuerpo, /\$emit\s*\(/, 'insertar no puede emitir ningún evento (menos «enviar»)')
	assert.doesNotMatch(cuerpo, /this\.enviar\s*\(/, 'insertar no puede llamar a enviar()')
	assert.match(cuerpo, /agregar_al_borrador/)
	assert.match(cuerpo, /focus\s*\(/)
	/* El menú está montado y su evento `insertar` llama al método; no hay ningún enlace de «insertar» con «enviar». */
	assert.match(fuente, /<recursos-del-compositor[^>]*@insertar="insertar"/)
	assert.match(fuente, /ref="caja_de_texto"/)
	assert.doesNotMatch(fuente, /@insertar="enviar"/)
})

test('RecursosDelCompositor: lista los recursos de la API, emite insertar y abre el editor; jamás emite enviar', () => {
	const fuente = leer('src/components/diagnosticos/conversacion/RecursosDelCompositor.vue')
	assert.match(fuente, /api\.get\('cuestionarios\/recursos'/)
	assert.match(fuente, /\$emit\('insertar'/)
	assert.doesNotMatch(fuente, /\$emit\('enviar'/)
	assert.match(fuente, /Editar recursos/)
	assert.match(fuente, /<editor-de-recursos/)
	assert.doesNotMatch(fuente, /\basync\b|\bawait\b/)
})

test('EditorDeRecursos: alta, baja y orden, y guarda con PUT cuestionarios/recursos', () => {
	const fuente = leer('src/components/diagnosticos/conversacion/EditorDeRecursos.vue')
	assert.match(fuente, /api\.put\('cuestionarios\/recursos'/)
	assert.match(fuente, /errores_de_recursos/)
	assert.match(fuente, /mover_recurso/)
	assert.match(fuente, /Agregar/)
	assert.match(fuente, /Quitar|Eliminar/)
	assert.match(fuente, /aria-label="Subir/)
	assert.match(fuente, /aria-label="Bajar/)
	assert.doesNotMatch(fuente, /\basync\b|\bawait\b/)
})

test('los componentes nuevos usan el estilo global de controles (sin radio, alto, letra ni borde propios)', () => {
	const archivos = ['RecursosDelCompositor.vue', 'EditorDeRecursos.vue']
	archivos.forEach(function (nombre) {
		const fuente = leer('src/components/diagnosticos/conversacion/' + nombre)
		const estilos = (fuente.match(/<style[\s\S]*?<\/style>/g) || []).join('\n')
		assert.doesNotMatch(estilos, /border-radius|[\s;{]height\s*:|font-size\s*:|[\s;{]border\s*:/, nombre + ': no declares estilo de controles')
		assert.doesNotMatch(fuente, /form-control-lg/, nombre)
		const controles = fuente.match(/<(input|select|textarea)\b[^>]*>/g) || []
		controles.forEach(function (control) {
			assert.match(control, /form-control|custom-select|form-select|form-check-input/, nombre + ': control sin clase: ' + control)
		})
	})
})
