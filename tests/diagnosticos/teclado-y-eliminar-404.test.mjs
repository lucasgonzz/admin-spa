import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Ronda 2 (R2-4 y R2-5) de la misión diagnosticos-conversacion-sugerencia, parte admin-spa.
 *  - R2-4: con teclado, Enter sobre un control interno de la fila no debe abrir la conversación.
 *  - R2-5: si eliminar devuelve 404 (ya eliminado desde otra pestaña) se recarga la lista además de mostrar el error.
 */
const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto. */
function leer(ruta_relativa) {
	return readFileSync(resolve(raiz, ruta_relativa), 'utf8')
}

const lista = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
const index = leer('src/components/diagnosticos/Index.vue')

test('R2-4: la fila de la tabla abre con Enter sólo si el foco está en la fila (.self)', function () {
	assert.match(lista, /<tr[\s\S]*?@keydown\.enter\.self="\$emit\('abrir', fila\)"/)
	assert.doesNotMatch(lista, /@keydown\.enter="\$emit\('abrir'/)
})

test('R2-4: la tarjeta móvil también abre con Enter sólo desde la tarjeta y es enfocable', function () {
	assert.match(lista, /<div[^>]*class="card[^"]*diagnosticos-lista__fila"[\s\S]*?tabindex="0"[\s\S]*?@keydown\.enter\.self="\$emit\('abrir', fila\)"/)
})

test('R2-4: cada control interno frena el Enter (.stop) en tabla y tarjeta', function () {
	const frenos = lista.match(/@keydown\.enter\.stop/g) || []
	// Ver respuestas, WhatsApp, Ficha y Eliminar, en las dos vistas.
	assert.ok(frenos.length >= 8, 'se esperaban al menos 8 @keydown.enter.stop y hay ' + frenos.length)
	assert.match(lista, /<button[\s\S]*?@keydown\.enter\.stop[\s\S]*?\$emit\('ver', fila\)/)
	assert.match(lista, /<button[\s\S]*?@keydown\.enter\.stop[\s\S]*?\$emit\('eliminar', fila\)/)
	assert.match(lista, /<a[\s\S]*?@keydown\.enter\.stop[\s\S]*?>WhatsApp<\/a>/)
	assert.match(lista, /<router-link[^>]*@keydown\.enter\.stop/)
})

test('R2-5: un 404 al eliminar recarga la lista', function () {
	const metodo = index.slice(index.indexOf('eliminar(fila) {'), index.indexOf('abrir_detalle(fila) {'))
	const captura = metodo.slice(metodo.indexOf('.catch('))
	assert.match(captura, /404/)
	assert.match(captura, /self\.cargar\(\)/)
})
