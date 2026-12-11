import test from 'node:test'
import assert from 'node:assert/strict'
import * as pv from '../../src/utils/precios_vigentes.js'

/**
 * CA17 de la misión formulario-calificacion-leads (09/12/2026): el admin edita el monto «Para arrancar (USD)»
 * (`implementaciones.para_arrancar_usd`, contrato C4) que la landing muestra en la pregunta 5 del diagnóstico.
 * La lógica vive en `src/utils/precios_vigentes.js` (funciones puras, sin Vue). Este test fija
 *  - `normalize_para_arrancar_usd`: vacío / 0 / null → null; un monto se conserva,
 *  - `build_save_payload`: normaliza la clave si viene y NO la inventa si la API no la mandó (compatibilidad),
 *  - `validate_precios`: acepta vacío y un monto válido, rechaza negativos y topes,
 *  - `list_field_error_keys` / `resolve_server_errors`: el 422 del campo cae en su input.
 * Va en rojo hasta que se implemente: las funciones y la clave todavía no existen.
 */

/** Bloque `implementaciones` mínimo y válido (el mismo de la oferta vigente) con el campo en USD opcional. */
function implementaciones_base() {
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

test('normalize_para_arrancar_usd: vacío, null, undefined y 0 quedan en null; 400 se conserva', () => {
	assert.equal(typeof pv.normalize_para_arrancar_usd, 'function', 'falta exportar normalize_para_arrancar_usd')
	assert.equal(pv.normalize_para_arrancar_usd(''), null)
	assert.equal(pv.normalize_para_arrancar_usd(null), null)
	assert.equal(pv.normalize_para_arrancar_usd(undefined), null)
	assert.equal(pv.normalize_para_arrancar_usd(0), null)
	assert.equal(pv.normalize_para_arrancar_usd(400), 400)
	assert.equal(pv.normalize_para_arrancar_usd('400'), 400)
})

test('build_save_payload normaliza para_arrancar_usd vacío a null cuando la clave viene', () => {
	const cuerpo = pv.build_save_payload({ implementaciones: { para_arrancar_usd: '', items: [] } })
	assert.equal(cuerpo.implementaciones.para_arrancar_usd, null)
	const con_monto = pv.build_save_payload({ implementaciones: { para_arrancar_usd: 400, items: [] } })
	assert.equal(con_monto.implementaciones.para_arrancar_usd, 400)
})

test('build_save_payload no inventa para_arrancar_usd si la API no la mandó (compatible hacia atrás)', () => {
	const sin_clave = pv.build_save_payload({ implementaciones: { items: [] } })
	assert.equal('para_arrancar_usd' in sin_clave.implementaciones, false)
})

test('validate_precios: para_arrancar_usd acepta null/vacío y 400; rechaza negativos', () => {
	/** Valida el bloque con el valor bajo prueba y devuelve el error de ese campo (o undefined). */
	function errores_de(valor) {
		const impl = implementaciones_base()
		impl.para_arrancar_usd = valor
		const errores = pv.validate_precios({ implementaciones: impl })
		return errores['implementaciones.para_arrancar_usd']
	}
	assert.equal(errores_de(null), undefined)
	assert.equal(errores_de(''), undefined)
	assert.equal(errores_de(400), undefined)
	/* Un valor inválido tiene que producir un error con la clave del campo (hoy la clave no se valida). */
	assert.ok(errores_de(-1), 'un monto negativo debe rechazarse')
	assert.ok(errores_de(100000000), 'un monto sobre el tope debe rechazarse')
})

test('list_field_error_keys incluye implementaciones.para_arrancar_usd y el 422 cae en su input', () => {
	assert.ok(pv.list_field_error_keys({}).indexOf('implementaciones.para_arrancar_usd') !== -1)
	const resuelto = pv.resolve_server_errors({ 'implementaciones.para_arrancar_usd': ['Monto inválido.'] }, {})
	assert.equal(resuelto.por_campo['implementaciones.para_arrancar_usd'], 'Monto inválido.')
	assert.deepEqual(resuelto.generales, [])
})
