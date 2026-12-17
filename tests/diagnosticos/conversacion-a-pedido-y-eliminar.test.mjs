import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA9, CA10 y CA11 de la misión diagnosticos-conversacion-sugerencia (17/12/2026): tocar una fila de Diagnósticos abre la
 * conversación de WhatsApp, el botón «Pedir sugerencia» vive en el header del panel (la sugerencia sólo se arma a pedido) y
 * cada fila tiene «Eliminar». Se fijan los utils puros y, por regex sobre la fuente, el cableado de los componentes.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Extrae la etiqueta de apertura `<tr` ... `>` de la fila de la tabla. */
function etiqueta_tr(fuente) {
	const inicio = fuente.indexOf('<tr v-for')
	assert.ok(inicio >= 0, 'no hay <tr v-for')
	return fuente.slice(inicio, fuente.indexOf('>', inicio) + 1)
}

test('CA9 accion_al_tocar_la_fila: conversación sólo con habilitada === true', async function () {
	const { accion_al_tocar_la_fila } = await import('../../src/utils/conversacion_diagnostico.js')
	assert.equal(accion_al_tocar_la_fila(true), 'conversacion')
	assert.equal(accion_al_tocar_la_fila(false), 'detalle')
	assert.equal(accion_al_tocar_la_fila(undefined), 'detalle')
})

test('CA11 texto_de_confirmacion_de_eliminar: nombre y negocio, sólo uno o ninguno', async function () {
	const { texto_de_confirmacion_de_eliminar } = await import('../../src/utils/diagnosticos.js')
	const cola = ' Deja de aparecer en la lista y se cancelan sus envíos pendientes por WhatsApp. El lead del CRM no se borra.'
	assert.equal(
		texto_de_confirmacion_de_eliminar({ contacto: { nombre: 'José', negocio: 'Ferretería Sur' } }),
		'¿Eliminar el diagnóstico de José (Ferretería Sur)?' + cola
	)
	assert.equal(texto_de_confirmacion_de_eliminar({ contacto: { nombre: 'José', negocio: '' } }), '¿Eliminar el diagnóstico de José?' + cola)
	assert.equal(texto_de_confirmacion_de_eliminar({ contacto: { nombre: '', negocio: 'Ferretería Sur' } }), '¿Eliminar el diagnóstico de Ferretería Sur?' + cola)
	assert.equal(texto_de_confirmacion_de_eliminar({ contacto: {} }), '¿Eliminar el diagnóstico de este contacto?' + cola)
	assert.equal(texto_de_confirmacion_de_eliminar({}), '¿Eliminar el diagnóstico de este contacto?' + cola)
})

test('CA9 la lista: la fila y la tarjeta emiten abrir, con Enter y foco en la fila', function () {
	const fuente = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	const tr = etiqueta_tr(fuente)
	assert.match(tr, /@click="\$emit\('abrir', fila\)"/)
	assert.match(tr, /tabindex="0"/)
	assert.match(tr, /@keydown\.enter/)
	assert.match(tr, /diagnosticos-lista__fila/)
	assert.match(fuente, /<div v-for="fila in cuestionarios" :key="fila\.id" class="card mb-2[^"]*"[^>]*@click="\$emit\('abrir', fila\)"/)
	assert.match(fuente, /emits:\s*\[[^\]]*'abrir'[^\]]*\]/)
	assert.match(fuente, /emits:\s*\[[^\]]*'eliminar'[^\]]*\]/)
	assert.match(fuente, /cursor:\s*pointer/)
})

test('CA9 la lista: todo botón, enlace y router-link lleva @click.stop', function () {
	const fuente = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	const plantilla = fuente.slice(0, fuente.indexOf('<script>'))
	// Cada apertura de <button, <a o <router-link hasta el cierre de su etiqueta de apertura.
	const aperturas = plantilla.match(/<(button|a|router-link)\b[^>]*>/g) || []
	assert.ok(aperturas.length >= 8, 'se esperaban al menos 8 controles (4 por tabla y 4 por tarjeta), hay ' + aperturas.length)
	aperturas.forEach(function (etiqueta) {
		assert.match(etiqueta, /@click\.stop/, 'sin @click.stop: ' + etiqueta)
	})
})

test('CA11 la lista: botón Eliminar accesible que emite eliminar en tabla y tarjeta', function () {
	const fuente = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	const emisiones = fuente.match(/@click\.stop="\$emit\('eliminar', fila\)"/g) || []
	assert.equal(emisiones.length, 2)
	assert.match(fuente, /aria-label="Eliminar diagnóstico"/)
	assert.match(fuente, /btn-outline-danger/)
	assert.match(fuente, /bi-trash/)
})

test('CA9 y CA11 el orquestador de Diagnósticos abre la conversación y elimina con confirmación', function () {
	const fuente = leer('src/components/diagnosticos/Index.vue')
	assert.match(fuente, /@abrir="abrir_fila"/)
	assert.match(fuente, /@eliminar="eliminar"/)
	assert.match(fuente, /accion_al_tocar_la_fila/)
	assert.match(fuente, /window\.confirm\(/)
	assert.match(fuente, /texto_de_confirmacion_de_eliminar/)
	assert.match(fuente, /api\.delete\(\s*'cuestionarios\/'/)
	// Se mantienen el detalle y la conversación desde el detalle.
	assert.match(fuente, /@ver="abrir_detalle"/)
	assert.match(fuente, /@ver_conversacion="abrir_conversacion"/)
})

test('CA10 el panel compartido tiene el slot acciones_del_encabezado entre el link y la cruz', function () {
	const fuente = leer('src/components/pipeline/conversation-sidebar/Index.vue')
	const fila = fuente.indexOf('pl-conv-panel__title-row')
	const slot = fuente.indexOf('<slot name="acciones_del_encabezado"')
	const cerrar = fuente.indexOf('btn-close')
	assert.ok(slot > fila, 'el slot debe estar después de la fila del título')
	assert.ok(cerrar > slot, 'el slot debe estar antes del botón de cerrar')
})

test('CA10 la conversación pone «Pedir sugerencia» en el header y no en el compositor', function () {
	const fuente = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(fuente, /#acciones_del_encabezado/)
	assert.match(fuente, /Pedir sugerencia/)
	assert.match(fuente, /@click="sugerir"/)
	assert.match(fuente, /:disabled="[^"]*sugiriendo[^"]*"/)
	const compositor = fuente.slice(fuente.indexOf('<composer-de-whatsapp'), fuente.indexOf('/>', fuente.indexOf('<composer-de-whatsapp')))
	assert.doesNotMatch(compositor, /@sugerir/)
	assert.doesNotMatch(compositor, /:sugiriendo/)
})

test('CA10 el compositor ya no sugiere y la tarjeta no dice «armada sola»', function () {
	const compositor = leer('src/components/diagnosticos/conversacion/ComposerDeWhatsapp.vue')
	assert.doesNotMatch(compositor, /Sugerir respuesta/)
	assert.doesNotMatch(compositor, /emits:\s*\[[^\]]*'sugerir'/)
	const tarjeta = leer('src/components/diagnosticos/conversacion/SugerenciaDeRespuesta.vue')
	assert.doesNotMatch(tarjeta, /armada sola al llegar el mensaje/)
})
