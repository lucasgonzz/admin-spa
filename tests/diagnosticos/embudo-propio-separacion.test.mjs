import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA13 (parte SPA) de la misión diagnostico-embudo-propio, unidad U2 (embudo propio, 18/12/2026): los leads del diagnóstico dejan de verse en
 * Leads, así que
 *  - la bandeja de Leads trae una casilla «Incluir diagnósticos web» que agrega `incluir_diagnosticos=1` a los chats y a las tarjetas de estado;
 *  - la lista de Diagnósticos marca «Escribió al número principal (N)» (con link a la ficha) cuando el lead tiene mensajes entrantes sin leer en el
 *    número principal: es la red de seguridad para no perder a quien escribe ahí.
 *
 * Fija las funciones puras nuevas de `src/utils/conversacion_diagnostico.js` y que los archivos están cableados (store, bandeja, buscador, lista).
 * Va en rojo hasta que se implemente.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Afirma que el texto cumple la expresión sin volcar el archivo entero en el mensaje de error. */
function afirmar_patron(texto, patron, mensaje) {
	assert.ok(patron.test(texto), mensaje)
}

/** Carga el módulo de utilidades recién cuando el test lo necesita. */
async function cargar_util() {
	return import('../../src/utils/conversacion_diagnostico.js')
}

test('mensajes_sin_leer_principal lee el contador del lead y es tolerante con una API vieja', async () => {
	const util = await cargar_util()
	assert.equal(util.mensajes_sin_leer_principal({ lead: { id: 4, mensajes_sin_leer_principal: 3 } }), 3)
	assert.equal(util.mensajes_sin_leer_principal({ lead: { id: 4, mensajes_sin_leer_principal: '2' } }), 2)
	assert.equal(util.mensajes_sin_leer_principal({ lead: { id: 4 } }), 0)
	assert.equal(util.mensajes_sin_leer_principal({ lead: null }), 0)
	assert.equal(util.mensajes_sin_leer_principal({}), 0)
	assert.equal(util.mensajes_sin_leer_principal(null), 0)
	assert.equal(util.mensajes_sin_leer_principal({ lead: { mensajes_sin_leer_principal: -2 } }), 0)
	assert.equal(util.mensajes_sin_leer_principal({ lead: { mensajes_sin_leer_principal: 'x' } }), 0)
})

test('texto_escribio_al_principal arma la marca con la cantidad y no dice nada si no hay mensajes', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_escribio_al_principal({ lead: { mensajes_sin_leer_principal: 1 } }), 'Escribió al número principal (1)')
	assert.equal(util.texto_escribio_al_principal({ lead: { mensajes_sin_leer_principal: 12 } }), 'Escribió al número principal (12)')
	assert.equal(util.texto_escribio_al_principal({ lead: { mensajes_sin_leer_principal: 0 } }), '')
	assert.equal(util.texto_escribio_al_principal({ lead: null }), '')
	assert.equal(util.texto_escribio_al_principal(undefined), '')
})

test('el store manda incluir_diagnosticos a los chats y a las tarjetas de estado sólo cuando la casilla está tildada', () => {
	const store = leer('src/store/lead.js')
	afirmar_patron(store, /chats_filtros:\s*\{[^}]*incluir_diagnosticos:\s*false/, 'el filtro nace apagado')
	afirmar_patron(store, /if \(filtros\.incluir_diagnosticos\)\s*\{\s*params\.incluir_diagnosticos = 1/, 'fetch_chats manda el parámetro')
	const tarjetas = store.slice(store.indexOf('fetch_status_cards(context) {'))
	afirmar_patron(tarjetas.slice(0, 1200), /incluir_diagnosticos/, 'fetch_status_cards también lo manda')
})

test('la bandeja de Leads tiene la casilla «Incluir diagnósticos web» cableada al store', () => {
	const buscador = leer('src/components/lead/chats/ChatSearch.vue')
	assert.ok(buscador.includes('Incluir diagnósticos web'), 'el texto de la casilla')
	afirmar_patron(buscador, /type="checkbox"/, 'es una casilla')
	afirmar_patron(buscador, /incluir_diagnosticos/, 'tiene la prop o el evento')

	const bandeja = leer('src/components/lead/chats/Index.vue')
	afirmar_patron(bandeja, /incluir_diagnosticos/, 'la bandeja lee y escribe el filtro')
	afirmar_patron(bandeja, /set_chats_filtros/, 'lo guarda en los filtros del store')
	afirmar_patron(bandeja, /fetch_status_cards/, 'al cambiarla recarga también las tarjetas')
})

test('la lista de Diagnósticos muestra «Escribió al número principal (N)» con link a la ficha en escritorio y en tarjeta', () => {
	const lista = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	afirmar_patron(lista, /texto_escribio_al_principal/, 'usa la función pura')
	afirmar_patron(lista, /texto_escribio_al_principal\(fila\)/, 'la evalúa por fila')
	const apariciones = lista.split('escribio_al_principal(fila)').length - 1
	assert.ok(apariciones >= 2, 'aparece en la tabla y en la tarjeta del teléfono')
})
