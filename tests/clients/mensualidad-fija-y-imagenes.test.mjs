import test from 'node:test'
import assert from 'node:assert/strict'
import {
	renglon_imagenes,
	texto_renglon_imagenes,
	imagenes_del_resumen,
	precio_del_paquete_visible,
} from '../../src/components/client/tokens/imagenes_del_mes.js'
import { desglose_tabla_ficha, texto_precio_fila_paquete } from '../../src/components/cobranzas/cotizacion_ia.js'
import {
	preview_agent_packages,
	validate_precios,
	list_field_error_keys,
	build_save_payload,
} from '../../src/utils/precios_vigentes.js'

/**
 * CA16 de la misión saldo-mensual-agentes (§2.4 y §12.3 del plan): el paquete de IA es una mensualidad fija en
 * pesos con un saldo mensual en dólares, y el consumo mensual suma las imágenes de OpenAI.
 * Contrato aditivo (el SPA tolera la ausencia de cada clave):
 *  - `ai_plans[].precio_ars` (null = paquete en USD, como hasta ahora);
 *  - `paquete_ia.{moneda, precio_ars}` en ficha y cobranzas (`moneda: 'ARS'`, `cotizacion: null`, `importe` disponible);
 *  - `gasto_del_mes.imagenes` y `tokens/resumen.imagenes` (con `por_cliente`);
 *  - Precios Vigentes: `agentes.paquetes[].mensualidad` editable, sin recalcular por cotización ni ganancia.
 */

/* ---------- Imágenes del mes (solapa Tokens y vista /tokens) ---------- */

test('CA16: renglon_imagenes devuelve null sin gasto, sin bloque o con un bloque que no es objeto (admin-api viejo)', () => {
	assert.equal(renglon_imagenes(null), null)
	assert.equal(renglon_imagenes(undefined), null)
	assert.equal(renglon_imagenes({}), null)
	assert.equal(renglon_imagenes({ costo_usd: 2 }), null)
	assert.equal(renglon_imagenes({ imagenes: null }), null)
	assert.equal(renglon_imagenes({ imagenes: 'x' }), null)
})

test('CA16: renglon_imagenes con el bloque trae cantidad, costo y las que no informaron uso', () => {
	const renglon = renglon_imagenes({
		costo_usd: 2.111,
		imagenes: { cantidad: 2, costo_usd: 0.1, sin_uso_informado: 1, tokens_entrada: 100, tokens_salida: 2000 },
	})
	assert.deepEqual(renglon, { cantidad: 2, costo_usd: 0.1, sin_uso_informado: 1 })
})

test('CA16: renglon_imagenes en cero es un renglón (no null) y tolera campos faltantes o basura', () => {
	assert.deepEqual(renglon_imagenes({ imagenes: { cantidad: 0, costo_usd: 0 } }), { cantidad: 0, costo_usd: 0, sin_uso_informado: 0 })
	assert.deepEqual(renglon_imagenes({ imagenes: { cantidad: 'x', costo_usd: null } }), { cantidad: 0, costo_usd: 0, sin_uso_informado: 0 })
})

test('CA16: texto_renglon_imagenes dice «Imágenes generadas este mes: N · US$ X»', () => {
	assert.equal(texto_renglon_imagenes({ cantidad: 2, costo_usd: 0.1, sin_uso_informado: 0 }), 'Imágenes generadas este mes: 2 · US$ 0,10')
	assert.equal(texto_renglon_imagenes({ cantidad: 0, costo_usd: 0, sin_uso_informado: 0 }), 'Imágenes generadas este mes: 0 · US$ 0,00')
	// Un costo chico no se muestra como cero: hasta 4 decimales.
	assert.equal(texto_renglon_imagenes({ cantidad: 1, costo_usd: 0.0132, sin_uso_informado: 0 }), 'Imágenes generadas este mes: 1 · US$ 0,0132')
})

test('CA16: imagenes_del_resumen devuelve null sin bloque y normaliza por_cliente', () => {
	assert.equal(imagenes_del_resumen(null), null)
	assert.equal(imagenes_del_resumen({}), null)
	assert.equal(imagenes_del_resumen({ imagenes: null }), null)
	const resumen = imagenes_del_resumen({
		imagenes: { cantidad: 3, costo_usd: 0.15, por_cliente: [{ client_id: 7, nombre: 'Ferre Total', cantidad: 3, costo_usd: 0.15 }] },
	})
	assert.deepEqual(resumen, {
		cantidad: 3,
		costo_usd: 0.15,
		por_cliente: [{ client_id: 7, nombre: 'Ferre Total', cantidad: 3, costo_usd: 0.15 }],
	})
	// Sin por_cliente (o con algo que no es lista) queda una lista vacía.
	assert.deepEqual(imagenes_del_resumen({ imagenes: { cantidad: 1, costo_usd: 0.05 } }).por_cliente, [])
	assert.deepEqual(imagenes_del_resumen({ imagenes: { cantidad: 1, costo_usd: 0.05, por_cliente: 'x' } }).por_cliente, [])
})

/* ---------- Precio del paquete en el selector de la solapa Tokens ---------- */

test('CA16: precio_del_paquete_visible muestra pesos si hay precio_ars y dólares si no', () => {
	assert.equal(precio_del_paquete_visible({ precio_ars: 25000, precio_usd: 0 }), '$ 25.000')
	assert.equal(precio_del_paquete_visible({ precio_ars: '51000.00', precio_usd: 0 }), '$ 51.000')
	assert.equal(precio_del_paquete_visible({ precio_ars: null, precio_usd: 100 }), 'US$ 100,00')
	// API vieja: sin la clave precio_ars sigue como hasta ahora.
	assert.equal(precio_del_paquete_visible({ precio_usd: 200 }), 'US$ 200,00')
	assert.equal(precio_del_paquete_visible({ precio_ars: 0, precio_usd: 100 }), 'US$ 100,00')
})

/* ---------- Ficha / Mensualidad: cargo fijo en pesos ---------- */

test('CA16: desglose_tabla_ficha con moneda ARS muestra el precio fijo y el total es base + importe, sin cotización', () => {
	const r = desglose_tabla_ficha(80000, { nombre: 'Pro', moneda: 'ARS', precio_ars: 51000, precio_usd: null, cotizacion: null, importe: 51000 })
	assert.equal(r.con_paquete, true)
	assert.equal(r.total, 131000)
	assert.equal(r.fila.nombre, 'Pro')
	assert.equal(r.fila.moneda, 'ARS')
	assert.equal(r.fila.precio_ars, 51000)
	assert.equal(r.fila.importe, 51000)
	// Con importe disponible no es «sin cotización», aunque cotizacion sea null.
	assert.equal(r.fila.sin_cotizacion, false)
	assert.equal(texto_precio_fila_paquete(r.fila), '$ 51.000 (fijo)')
})

test('CA16: desglose_tabla_ficha con USD sigue igual (compatibilidad con admin-api viejo)', () => {
	const r = desglose_tabla_ficha(80000, { nombre: 'Básico', precio_usd: 100, cotizacion: 1500, importe: 150000 })
	assert.equal(r.total, 230000)
	assert.equal(r.fila.moneda, 'USD')
	assert.equal(r.fila.precio_ars, null)
	assert.equal(texto_precio_fila_paquete(r.fila), 'US$ 100,00')
	const sin = desglose_tabla_ficha(80000, { nombre: 'Básico', moneda: 'USD', precio_usd: 100, cotizacion: null, importe: null })
	assert.equal(sin.total, null)
	assert.equal(sin.fila.sin_cotizacion, true)
})

test('CA16: texto_precio_fila_paquete sin precio conocido muestra un guion', () => {
	assert.equal(texto_precio_fila_paquete({ moneda: 'USD', precio_usd: null, precio_ars: null }), '—')
})

/* ---------- Precios Vigentes: mensualidad explícita y editable ---------- */

/** Bloque `agentes` del contrato con los defaults nuevos: saldo 10/20/40 USD y mensualidad 25.000/51.000/102.000. */
function agentes_nuevos(cotizacion, ganancia) {
	return {
		incluye: 'Todo',
		uso_de_tokens: 'Tokens',
		cotizacion_usd: { valor: cotizacion, referencia: 'Dólar blue, venta', fecha: '2026-12-14' },
		ganancia_porcentaje: ganancia,
		aviso_consumo_porcentaje: 80,
		paquetes: [
			{ clave: 'inicial', nombre: 'Inicial', tokens_usd: 10, mensualidad: 25000 },
			{ clave: 'pro', nombre: 'Pro', tokens_usd: 20, mensualidad: 51000 },
			{ clave: 'max', nombre: 'Max', tokens_usd: 40, mensualidad: 102000 },
		],
	}
}

test('CA16: preview_agent_packages devuelve la mensualidad explícita y no la recalcula por cotización ni ganancia', () => {
	const con_1500 = preview_agent_packages(agentes_nuevos(1500, 20)).map(function (p) { return p.mensualidad })
	const con_3000 = preview_agent_packages(agentes_nuevos(3000, 150)).map(function (p) { return p.mensualidad })
	assert.deepEqual(con_1500, [25000, 51000, 102000])
	assert.deepEqual(con_3000, [25000, 51000, 102000])
})

test('CA16: preview_agent_packages sin cotización ni ganancia igual muestra la mensualidad; vacía queda null', () => {
	const agentes = agentes_nuevos('', '')
	agentes.paquetes[1].mensualidad = ''
	assert.deepEqual(preview_agent_packages(agentes).map(function (p) { return p.mensualidad }), [25000, null, 102000])
})

/** Contrato mínimo para validar sólo Agentes: el resto de bloques vacíos no interesa a estas aserciones. */
function contrato_con(agentes) {
	return { agentes: agentes }
}

test('CA16: validate_precios acepta mensualidades válidas y rechaza 0, negativas, vacías y texto', () => {
	assert.equal(validate_precios(contrato_con(agentes_nuevos(1500, 20)))['agentes.paquetes.pro.mensualidad'], undefined)

	const malas = [0, -5, '', null, 'x', 100000000]
	malas.forEach(function (valor) {
		const agentes = agentes_nuevos(1500, 20)
		agentes.paquetes[1].mensualidad = valor
		const errores = validate_precios(contrato_con(agentes))
		assert.equal(typeof errores['agentes.paquetes.pro.mensualidad'], 'string', 'debería rechazar ' + JSON.stringify(valor))
		assert.equal(errores['agentes.paquetes.inicial.mensualidad'], undefined)
	})
})

test('CA16: el error de la mensualidad de un paquete tiene campo visible en la pantalla', () => {
	const rutas = list_field_error_keys(contrato_con(agentes_nuevos(1500, 20)))
	;['inicial', 'pro', 'max'].forEach(function (clave) {
		assert.ok(rutas.indexOf('agentes.paquetes.' + clave + '.mensualidad') !== -1)
	})
})

test('CA16: build_save_payload manda la mensualidad editada de cada paquete tal cual', () => {
	const agentes = agentes_nuevos(1500, 20)
	agentes.paquetes[2].mensualidad = 110000
	const cuerpo = build_save_payload(contrato_con(agentes))
	assert.deepEqual(cuerpo.agentes.paquetes.map(function (p) { return p.mensualidad }), [25000, 51000, 110000])
	assert.deepEqual(cuerpo.agentes.paquetes.map(function (p) { return p.tokens_usd }), [10, 20, 40])
})
