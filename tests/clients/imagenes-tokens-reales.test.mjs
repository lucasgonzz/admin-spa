import test from 'node:test'
import assert from 'node:assert/strict'
import {
	renglon_imagenes,
	imagenes_del_resumen,
	texto_tokens_imagenes,
	tokens_reales_imagenes,
} from '../../src/components/client/tokens/imagenes_del_mes.js'

/* Tokens reales de entrada y salida de las imágenes: opcionales, sin inventar valores si la API no los manda. */

test('tokens_reales_imagenes trae tokens_entrada y tokens_salida sólo si vienen informados y no altera los otros retornos', () => {
	const con = { cantidad: 2, costo_usd: 1, tokens_entrada: 1200, tokens_salida: '4000' }
	assert.deepEqual(tokens_reales_imagenes({ imagenes: con }), { tokens_entrada: 1200, tokens_salida: 4000 })
	assert.deepEqual(tokens_reales_imagenes({ imagenes: { tokens_entrada: 0, tokens_salida: 0 } }), { tokens_entrada: 0, tokens_salida: 0 })
	assert.deepEqual(tokens_reales_imagenes({ imagenes: { cantidad: 2, costo_usd: 1 } }), {})
	assert.deepEqual(tokens_reales_imagenes({ imagenes: { tokens_entrada: null, tokens_salida: 'x' } }), {})
	assert.deepEqual(tokens_reales_imagenes({}), {})
	assert.deepEqual(tokens_reales_imagenes(null), {})
	assert.equal('tokens_entrada' in renglon_imagenes({ imagenes: con }), false)
	assert.equal('tokens_entrada' in imagenes_del_resumen({ imagenes: con }), false)
})

test('texto_tokens_imagenes muestra entrada y salida, y queda vacío si no hay ninguno informado', () => {
	assert.equal(texto_tokens_imagenes({ tokens_entrada: 1200, tokens_salida: 4000 }), '1.200 tokens de entrada · 4.000 de salida')
	assert.equal(texto_tokens_imagenes({ tokens_entrada: 0, tokens_salida: 0 }), '0 tokens de entrada · 0 de salida')
	assert.equal(texto_tokens_imagenes({ tokens_entrada: 50 }), '50 tokens de entrada')
	assert.equal(texto_tokens_imagenes({ tokens_salida: 7 }), '7 tokens de salida')
	assert.equal(texto_tokens_imagenes({ cantidad: 1 }), '')
	assert.equal(texto_tokens_imagenes(null), '')
})
