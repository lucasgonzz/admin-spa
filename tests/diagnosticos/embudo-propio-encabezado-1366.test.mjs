import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * U4 (embudo propio, 1366 px): el encabezado del panel (440 px) dejaba el título del lead en 102 px de 123 necesarios.
 * El botón «Pedir sugerencia» pasa a ser sólo el ícono: dentro del <button> no hay texto visible (el nombre accesible
 * lo dan title y aria-label; los spans de texto, si siguen, llevan `visually-hidden`).
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const fuente = readFileSync(resolve(aqui, '../../src/components/diagnosticos/conversacion/Index.vue'), 'utf8')

/** Devuelve el HTML completo del botón conv-diag__pedir (de su `<button` hasta `</button>`). */
function boton_pedir() {
	const clase = fuente.indexOf('conv-diag__pedir"')
	assert.ok(clase >= 0, 'no está el botón conv-diag__pedir')
	const inicio = fuente.lastIndexOf('<button', clase)
	return fuente.slice(inicio, fuente.indexOf('</button>', clase))
}

test('el botón de sugerencia no muestra texto visible, sólo ícono', function () {
	const html = boton_pedir()
	assert.match(html, /title="Pedir sugerencia"/)
	assert.match(html, /aria-label="Pedir sugerencia"/)
	assert.match(html, /bi-stars/)
	assert.match(html, /spinner-border/)
	// Cada <span> con texto (que no sea el spinner) debe ser visually-hidden.
	const spans = html.match(/<span\b[^>]*>[^<]*<\/span>/g) || []
	spans.forEach(function (span) {
		if (/spinner-border/.test(span)) return
		assert.match(span, /visually-hidden/, 'texto visible en el botón: ' + span)
	})
	// Y no queda texto suelto fuera de etiquetas.
	const sin_etiquetas = html.replace(/<span\b[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '').trim()
	assert.equal(sin_etiquetas, '', 'texto suelto dentro del botón')
})
