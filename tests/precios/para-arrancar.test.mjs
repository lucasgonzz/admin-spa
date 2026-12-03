import test from 'node:test'
import assert from 'node:assert/strict'
import * as pv from '../../src/utils/precios_vigentes.js'

/**
 * CA20 de la misión embudo-prueba-y-reunion-lucas (03/12/2026): la implementación pasa a tener un monto fijo
 * «para arrancar» (`implementaciones.para_arrancar`) y un cuarto producto (`agentes_full`). La lógica vive en
 * `src/utils/precios_vigentes.js` (funciones puras, sin Vue): este test fija
 *  - la columna «Para arrancar» de cada fila (monto fijo si hay; si no, precio × anticipo %),
 *  - que el preview de «los tres juntos» suma SÓLO gestión, tienda y agentes (ignora `agentes_full`),
 *  - la validación y normalización del campo nuevo (vacío = null = «usar el porcentaje»).
 */

/** Bloque `implementaciones` con la oferta nueva: Gestión USD 1.200 y los otros tres USD 400, al dólar de referencia $1.571. */
function implementaciones_oferta_nueva() {
	return {
		anticipo_porcentaje: 50,
		reembolsable: false,
		para_arrancar: 628400,
		items: [
			{ clave: 'gestion', nombre: 'Sistema de gestión', precio: 1885200 },
			{ clave: 'tienda', nombre: 'Tienda online', precio: 628400 },
			{ clave: 'agentes', nombre: 'Agentes (sin el agente de WhatsApp)', precio: 628400 },
			{ clave: 'agentes_full', nombre: 'Agentes Full (con el agente que contesta tu WhatsApp)', precio: 628400 },
		],
		tres_juntos: { descuento_porcentaje: 0, precio_lista: 3142000, precio: 3142000 },
	}
}

test('calculate_start_amount: con monto fijo, «para arrancar» es ese monto en cada fila', () => {
	const impl = implementaciones_oferta_nueva()
	impl.items.forEach(function (item) {
		assert.equal(pv.calculate_start_amount(item.precio, impl.anticipo_porcentaje, impl.para_arrancar), 628400)
	})
})

test('calculate_start_amount: sin monto fijo (null, vacío o 0) usa precio × porcentaje', () => {
	assert.equal(pv.calculate_start_amount(1885200, 50, null), 942600)
	assert.equal(pv.calculate_start_amount(628400, 50, ''), 314200)
	assert.equal(pv.calculate_start_amount(628400, 50, 0), 314200)
	assert.equal(pv.calculate_start_amount(628400, 50, undefined), 314200)
})

test('calculate_start_amount: devuelve null si no se puede calcular (faltan datos)', () => {
	assert.equal(pv.calculate_start_amount('', 50, null), null)
	assert.equal(pv.calculate_start_amount(628400, '', null), null)
	/* Con monto fijo no hace falta ni el precio ni el porcentaje. */
	assert.equal(pv.calculate_start_amount('', '', 628400), 628400)
})

test('preview_three_together ignora agentes_full: suma sólo gestión, tienda y agentes', () => {
	const impl = implementaciones_oferta_nueva()
	impl.tres_juntos.descuento_porcentaje = 0
	assert.deepEqual(pv.preview_three_together(impl), { precio_lista: 3142000, precio: 3142000 })
	/* Con los tres a 628400 (caso del plan, CA16) la lista es 1.885.200. */
	impl.items[0].precio = 628400
	assert.deepEqual(pv.preview_three_together(impl), { precio_lista: 1885200, precio: 1885200 })
	/* Con el 30 % de la oferta vieja sigue dando 1.319.640: el cuarto producto no cambia el combo de nadie. */
	impl.tres_juntos.descuento_porcentaje = 30
	assert.deepEqual(pv.preview_three_together(impl), { precio_lista: 1885200, precio: 1319640 })
})

test('preview_three_together: un precio vacío de agentes_full no bloquea la vista previa', () => {
	const impl = implementaciones_oferta_nueva()
	impl.items[3].precio = ''
	const vista = pv.preview_three_together(impl)
	assert.deepEqual(vista, { precio_lista: 3142000, precio: 3142000 })
})

test('calculate_three_together_list_price suma sólo las tres claves del combo', () => {
	assert.equal(pv.calculate_three_together_list_price(implementaciones_oferta_nueva().items), 3142000)
})

test('normalize_para_arrancar: vacío, null, 0 y texto vacío quedan en null; un monto se conserva', () => {
	assert.equal(pv.normalize_para_arrancar(''), null)
	assert.equal(pv.normalize_para_arrancar(null), null)
	assert.equal(pv.normalize_para_arrancar(undefined), null)
	assert.equal(pv.normalize_para_arrancar(0), null)
	assert.equal(pv.normalize_para_arrancar(628400), 628400)
})

test('build_save_payload normaliza para_arrancar vacío a null y no inventa la clave si la API no la mandó', () => {
	const con_clave = { implementaciones: { para_arrancar: '', items: [] }, actualizado_en: 'x', actualizado_por: 'y' }
	const cuerpo = pv.build_save_payload(con_clave)
	assert.equal(cuerpo.implementaciones.para_arrancar, null)
	assert.equal('actualizado_en' in cuerpo, false)
	const sin_clave = pv.build_save_payload({ implementaciones: { items: [] } })
	assert.equal('para_arrancar' in sin_clave.implementaciones, false)
})

test('validate_precios: para_arrancar acepta null/vacío y un monto válido; rechaza negativos y topes', () => {
	/** Contrato mínimo para que sólo falle el campo bajo prueba (se ignoran los errores de otros bloques). */
	function errores_de(valor) {
		const impl = implementaciones_oferta_nueva()
		impl.para_arrancar = valor
		const errores = pv.validate_precios({ implementaciones: impl })
		return errores['implementaciones.para_arrancar']
	}
	assert.equal(errores_de(null), undefined)
	assert.equal(errores_de(''), undefined)
	assert.equal(errores_de(628400), undefined)
	assert.match(errores_de(-1), /entre 0 y 99\.999\.999/)
	assert.match(errores_de(100000000), /entre 0 y 99\.999\.999/)
	assert.match(errores_de(10.123), /decimales/)
})

test('list_field_error_keys incluye la ruta del campo nuevo, para que el 422 caiga en el input', () => {
	assert.ok(pv.list_field_error_keys({}).indexOf('implementaciones.para_arrancar') !== -1)
	const resuelto = pv.resolve_server_errors({ 'implementaciones.para_arrancar': ['Monto inválido.'] }, {})
	assert.equal(resuelto.por_campo['implementaciones.para_arrancar'], 'Monto inválido.')
	assert.deepEqual(resuelto.generales, [])
})
