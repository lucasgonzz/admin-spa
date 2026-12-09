import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * Misión costo-embeddings-cobro (PLAN §6, CA1 a CA8): el admin tiene que mostrar el gasto en
 * embeddings de OpenAI con nombre propio y los procesos de IA con nombres legibles.
 * La lógica es pura y vive en `src/components/client/tokens/procesos_ia.js`;
 * TokensTab.vue y views/Tokens.vue sólo la usan.
 *
 * Decisión de import: el módulo se importa de forma DINÁMICA dentro de cada test (no arriba del
 * archivo). Así, mientras el módulo no exista, cada test falla por su cuenta con
 * "Cannot find module" y se ve el rojo de los 8 casos, en vez de que un import estático roto
 * tire abajo el archivo entero con un único error.
 */

// Ruta del módulo bajo prueba (con extensión: node no resuelve alias ni rutas sin extensión).
const RUTA_MODULO = '../../src/components/client/tokens/procesos_ia.js'

/**
 * Carga el módulo bajo prueba en el momento del test.
 * @returns {Promise<object>} exports del módulo `procesos_ia.js`
 */
function cargar_modulo() {
	return import(RUTA_MODULO)
}

/**
 * Arma una fila de `por_proceso` con la forma que manda admin-api.
 * @param {string|null} proceso slug del proceso
 * @param {number} llamadas cantidad de llamadas
 * @param {number} tokens tokens totales
 * @param {number|null} costo_usd costo en dólares (null = sin precio)
 * @param {string[]} modelos_sin_precio modelos que no tienen precio cargado
 * @returns {object} fila de por_proceso
 */
function fila(proceso, llamadas, tokens, costo_usd, modelos_sin_precio = []) {
	return { proceso, llamadas, tokens, costo_usd, modelos_sin_precio }
}

// Datos de ejemplo del plan (Plazoleta, producción, más una fila de búsqueda inventada).
const EJEMPLO = [
	fila('chat_mensaje', 10, 5000, 1.2),
	fila('embeddings_articulos', 99987, 3571858, 0.0714),
	fila('embeddings_busqueda', 500, 20000, 0.0004),
]

// Los 33 slugs de procesos de IA que hoy graban tokens (PLAN §1).
const SLUGS_CONOCIDOS = [
	'chat_mensaje', 'chat_titulo', 'chat_hilo', 'chat_transcripcion_foto', 'transcripcion_audio',
	'agente_sueno', 'whatsapp_respuesta', 'whatsapp_simulacion_prueba', 'whatsapp_sugerencia',
	'whatsapp_resumen', 'embeddings_articulos', 'embeddings_busqueda', 'import_excel_articulos',
	'import_excel_clientes', 'import_excel_proveedores', 'import_excel_relaciones',
	'import_pdf_articulos', 'escaneo_factura_compra', 'validacion_imagen_articulo',
	'validacion_imagen_categoria', 'descripcion_articulo', 'ficha_articulo_extraccion',
	'maridaje_extraccion', 'ficha_producto_extraccion', 'ficha_producto_categoria', 'paleta_logo',
	'busqueda_medidas', 'busqueda_codigo_barras', 'busqueda_codigo_barras_off', 'actividad_cliente',
	'sugerencia_oferta', 'resumen_sugerencia_compra', 'resumen_sugerencia_stock',
]

test('CA1: resumen con indexar y búsqueda', async () => {
	const { resumen_de_embeddings } = await cargar_modulo()
	const resumen = resumen_de_embeddings(EJEMPLO)
	assert.equal(resumen.hay_consumo, true)
	assert.equal(resumen.llamadas, 100487)
	assert.equal(resumen.tokens, 3591858)
	assert.equal(resumen.costo_usd, 0.0718)
	assert.equal(resumen.costo_parcial, false)
	assert.deepEqual(resumen.modelos_sin_precio, [])
	assert.deepEqual(resumen.indexar, {
		proceso: 'embeddings_articulos',
		nombre: 'Embeddings: indexar catálogo',
		llamadas: 99987,
		tokens: 3571858,
		costo_usd: 0.0714,
	})
	assert.deepEqual(resumen.busqueda, {
		proceso: 'embeddings_busqueda',
		nombre: 'Embeddings: búsqueda',
		llamadas: 500,
		tokens: 20000,
		costo_usd: 0.0004,
	})
	assert.deepEqual(resumen.otros, [])
})

test('CA2: sin filas de embeddings', async () => {
	const { resumen_de_embeddings } = await cargar_modulo()
	// Entradas sin embeddings: vacías, no-array y un array con otro proceso.
	const entradas = [[], null, undefined, {}, [fila('chat_mensaje', 10, 5000, 1.2)]]
	entradas.forEach(function (entrada) {
		const resumen = resumen_de_embeddings(entrada)
		assert.equal(resumen.hay_consumo, false)
		assert.equal(resumen.llamadas, 0)
		assert.equal(resumen.tokens, 0)
		assert.equal(resumen.costo_usd, null)
		assert.equal(resumen.indexar, null)
		assert.equal(resumen.busqueda, null)
		assert.deepEqual(resumen.otros, [])
	})
})

test('CA3: costo null no es cero / parcial / cero real', async () => {
	const { resumen_de_embeddings } = await cargar_modulo()
	// Sólo una fila y sin precio: el costo es desconocido (null), no 0.
	const sin_precio = fila('embeddings_articulos', 3, 900, null, ['text-embedding-3-large'])
	const solo = resumen_de_embeddings([sin_precio])
	assert.equal(solo.costo_usd, null)
	assert.equal(solo.costo_parcial, false)
	assert.deepEqual(solo.modelos_sin_precio, ['text-embedding-3-large'])
	assert.equal(solo.indexar.costo_usd, null)

	// Una fila sin precio y otra con precio: suma parcial y se avisa.
	const parcial = resumen_de_embeddings([sin_precio, fila('embeddings_busqueda', 5, 100, 0.0004)])
	assert.equal(parcial.costo_usd, 0.0004)
	assert.equal(parcial.costo_parcial, true)

	// Costo 0 numérico: "no costó nada", distinto de null.
	const cero = resumen_de_embeddings([fila('embeddings_busqueda', 5, 100, 0)])
	assert.equal(cero.costo_usd, 0)
})

test('CA4: una sola parte, otros embeddings_*, prefijos que no cuentan', async () => {
	const { resumen_de_embeddings } = await cargar_modulo()
	// Sólo búsqueda: indexar queda en null y los totales son los de esa fila.
	const solo = resumen_de_embeddings([fila('embeddings_busqueda', 500, 20000, 0.0004)])
	assert.equal(solo.indexar, null)
	assert.equal(solo.busqueda.llamadas, 500)
	assert.equal(solo.busqueda.tokens, 20000)
	assert.equal(solo.busqueda.costo_usd, 0.0004)
	assert.equal(solo.llamadas, 500)
	assert.equal(solo.tokens, 20000)
	assert.equal(solo.costo_usd, 0.0004)

	// Otro embeddings_*: va a "otros" con el slug como nombre y suma en los totales.
	const con_otro = resumen_de_embeddings([
		fila('embeddings_busqueda', 500, 20000, 0.0004),
		fila('embeddings_categorias', 2, 100, 0.000002),
	])
	assert.equal(con_otro.otros.length, 1)
	assert.equal(con_otro.otros[0].proceso, 'embeddings_categorias')
	assert.equal(con_otro.otros[0].nombre, 'embeddings_categorias')
	assert.equal(con_otro.llamadas, 502)
	assert.equal(con_otro.tokens, 20100)
	assert.equal(con_otro.costo_usd, 0.000402)

	// Prefijos que NO cuentan, proceso null y filas nulas: se ignoran.
	const ruido = resumen_de_embeddings([
		fila('embedding_x', 1, 1, 1),
		fila('chat_embeddings', 1, 1, 1),
		fila('EMBEDDINGS_X', 1, 1, 1),
		fila(null, 1, 1, 1),
		null,
	])
	assert.equal(ruido.hay_consumo, false)
	assert.equal(ruido.tokens, 0)

	// tokens como texto numérico suma como número.
	const texto = resumen_de_embeddings([fila('embeddings_busqueda', 1, '123', 0.001)])
	assert.equal(texto.tokens, 123)
})

test('CA5: nombres de los procesos conocidos', async () => {
	const { nombre_de_proceso } = await cargar_modulo()
	assert.equal(SLUGS_CONOCIDOS.length, 33)
	SLUGS_CONOCIDOS.forEach(function (slug) {
		const nombre = nombre_de_proceso(slug)
		assert.equal(typeof nombre, 'string', slug)
		assert.notEqual(nombre.trim(), '', slug)
		assert.notEqual(nombre, slug, 'el slug ' + slug + ' debe tener un nombre legible')
	})
	assert.equal(nombre_de_proceso('embeddings_articulos'), 'Embeddings: indexar catálogo')
	assert.equal(nombre_de_proceso('embeddings_busqueda'), 'Embeddings: búsqueda')
})

test('CA6: fallback al slug y sin acción', async () => {
	const { nombre_de_proceso } = await cargar_modulo()
	// Slug desconocido: se muestra tal cual, sin inventar nada.
	assert.equal(nombre_de_proceso('proceso_nuevo_x'), 'proceso_nuevo_x')
	// Nombres heredados de Object.prototype no deben tomarse como slugs conocidos.
	assert.equal(nombre_de_proceso('constructor'), 'constructor')
	assert.equal(nombre_de_proceso('toString'), 'toString')
	// Vacío, null, undefined o sólo espacios: «(sin acción)».
	assert.equal(nombre_de_proceso(null), '(sin acción)')
	assert.equal(nombre_de_proceso(undefined), '(sin acción)')
	assert.equal(nombre_de_proceso(''), '(sin acción)')
	assert.equal(nombre_de_proceso('  '), '(sin acción)')
})

test('CA7: redondeo a 6 decimales', async () => {
	const { resumen_de_embeddings } = await cargar_modulo()
	// 0.0714 + 0.0004 en coma flotante da 0.07180000000000001: tiene que redondear.
	const dos = resumen_de_embeddings([
		fila('embeddings_articulos', 1, 1, 0.0714),
		fila('embeddings_busqueda', 1, 1, 0.0004),
	])
	assert.equal(dos.costo_usd, 0.0718)
	const tres = resumen_de_embeddings([
		fila('embeddings_articulos', 1, 1, 0.1),
		fila('embeddings_busqueda', 1, 1, 0.2),
		fila('embeddings_categorias', 1, 1, 0.000001),
	])
	assert.equal(tres.costo_usd, 0.300001)
})

test('CA8: TokensTab.vue y Tokens.vue usan el módulo', () => {
	// Las dos pantallas se leen como texto (lectura estática, sin compilar Vue).
	const pantallas = [
		{ nombre: 'TokensTab.vue', ruta: '../../src/components/client/TokensTab.vue', origen: './tokens/procesos_ia' },
		{ nombre: 'Tokens.vue', ruta: '../../src/views/Tokens.vue', origen: '@/components/client/tokens/procesos_ia' },
	]
	pantallas.forEach(function (pantalla) {
		const texto = readFileSync(new URL(pantalla.ruta, import.meta.url), 'utf8')
		const donde = ' en ' + pantalla.nombre
		assert.ok(texto.includes('resumen_de_embeddings'), 'importa resumen_de_embeddings' + donde)
		assert.ok(texto.includes('nombre_de_proceso'), 'importa nombre_de_proceso' + donde)
		assert.ok(texto.includes(pantalla.origen), 'importa desde ' + pantalla.origen + donde)
		assert.ok(texto.includes('Embeddings (OpenAI)'), 'panel «Embeddings (OpenAI)»' + donde)
		assert.ok(texto.includes('Sin consumo de embeddings en el período'), 'texto vacío' + donde)
		assert.ok(texto.includes('nombre_de_proceso(fila.proceso)'), 'celda con nombre legible' + donde)
		assert.ok(!texto.includes("fila.proceso || '(sin acción)'"), 'ya no usa el slug crudo' + donde)
	})
})
