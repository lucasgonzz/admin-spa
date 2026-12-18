import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Ronda 2 de la unidad U2 (misión diagnostico-embudo-propio), hallazgo H1: cuando un lead del diagnóstico escribe al número principal, Pusher
 * refresca su fila con `GET lead/chats/{id}` y `upsert_chat_row` la metía en la bandeja de Leads (y sumaba 1 al total) aunque la casilla
 * «Incluir diagnósticos web» estuviera apagada. La fila trae ahora `es_del_embudo_diagnostico`; el SPA la descarta con la casilla apagada.
 *
 * Fija la función pura `fila_oculta_por_ser_del_diagnostico` de `src/utils/conversacion_diagnostico.js` y que `chat_row_matches_filtros` del store
 * la usa. Va en rojo hasta que se implemente.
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

test('con la casilla apagada se descarta la fila del embudo del diagnóstico', async () => {
	const util = await cargar_util()
	const fila = { id: 9, es_del_embudo_diagnostico: true }
	assert.equal(util.fila_oculta_por_ser_del_diagnostico({ incluir_diagnosticos: false }, fila), true)
	assert.equal(util.fila_oculta_por_ser_del_diagnostico({}, fila), true)
	assert.equal(util.fila_oculta_por_ser_del_diagnostico(null, fila), true)
})

test('con la casilla tildada la fila del diagnóstico se queda', async () => {
	const util = await cargar_util()
	assert.equal(util.fila_oculta_por_ser_del_diagnostico({ incluir_diagnosticos: true }, { id: 9, es_del_embudo_diagnostico: true }), false)
})

test('una fila común (marca falsa, ausente o API vieja) nunca se descarta por esto', async () => {
	const util = await cargar_util()
	assert.equal(util.fila_oculta_por_ser_del_diagnostico({ incluir_diagnosticos: false }, { id: 1, es_del_embudo_diagnostico: false }), false)
	assert.equal(util.fila_oculta_por_ser_del_diagnostico({ incluir_diagnosticos: false }, { id: 1 }), false)
	assert.equal(util.fila_oculta_por_ser_del_diagnostico({ incluir_diagnosticos: false }, null), false)
})

test('chat_row_matches_filtros del store descarta la fila con esa función (así no entra, no suma al total y, si estaba, sale)', () => {
	const store = leer('src/store/lead.js')
	const inicio = store.indexOf('function chat_row_matches_filtros')
	assert.ok(inicio !== -1, 'no existe chat_row_matches_filtros')
	const cuerpo = store.slice(inicio, store.indexOf('\n}\n', inicio))
	assert.ok(/fila_oculta_por_ser_del_diagnostico\(\s*state\.chats_filtros\s*,\s*row\s*\)/.test(cuerpo), 'chat_row_matches_filtros no consulta fila_oculta_por_ser_del_diagnostico')
	assert.ok(/import\s*\{[^}]*fila_oculta_por_ser_del_diagnostico[^}]*\}\s*from\s*'@\/utils\/conversacion_diagnostico'/.test(store), 'el store no importa la función')
})
