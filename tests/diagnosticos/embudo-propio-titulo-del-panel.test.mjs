import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * U3 (misión diagnostico-embudo-propio): a 390 px el botón del calendario deja el título del panel en ~100 px, así que el título
 * muestra sólo el nombre del lead (el panel ya es la conversación de WhatsApp: el prefijo «WhatsApp · » sobra y tapa el nombre).
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')
const fuente = readFileSync(resolve(raiz, 'src/components/diagnosticos/conversacion/Index.vue'), 'utf8')

test('el título del panel no lleva el prefijo «WhatsApp · » y devuelve sólo el nombre o negocio', () => {
	// Se toma el cuerpo del computed `titulo`.
	const inicio = fuente.indexOf('titulo() {')
	assert.ok(inicio > -1, 'no se encontró el computed titulo')
	const cuerpo = fuente.slice(inicio, fuente.indexOf('registro_para_marcar()', inicio))
	assert.ok(!cuerpo.includes("'WhatsApp · '"), 'el título todavía antepone «WhatsApp · »')
	assert.match(cuerpo, /nombre \? nombre : 'WhatsApp del diagnóstico'|return nombre \|\| 'WhatsApp del diagnóstico'/)
})
