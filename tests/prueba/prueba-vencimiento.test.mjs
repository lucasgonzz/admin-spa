import test from 'node:test'
import assert from 'node:assert/strict'
import * as pv from '../../src/utils/prueba_vencimiento.js'

/**
 * CA9 de la misión ficha-lead-prueba (30/11/2026): la lógica del editor de días/fecha de la prueba y del link del
 * sistema vive en `src/utils/prueba_vencimiento.js` (funciones puras, sin Vue). Las cuentas de fechas se hacen sobre
 * «AAAA-MM-DD» (nunca con la zona horaria del navegador) y los textos de error son los mismos que devuelve el backend.
 */

/** Mensaje de esquema que devuelve el backend para un link que no es http/https con host. */
const MENSAJE_ESQUEMA = 'El link tiene que ser una dirección web completa que empiece con http:// o https://.'

/** Prueba de referencia (fixture del plan): alta 2026-11-03, 7 días, termina 2026-11-10. */
function prueba_fixture() {
	return {
		en_prueba: true,
		estado: 'prueba',
		haciendo_prueba: true,
		lead_id: 45,
		trial_days: 7,
		max_dias: 365,
		inicio_el: '2026-11-03',
		vence_el: '2026-11-10',
		vence_el_minimo: '2026-11-04',
		vence_el_maximo: '2027-11-03',
		url: 'https://prueba-test.comerciocity.com',
		installed_system_url: null,
	}
}

test('sumar_dias suma días calendario sin depender de la zona horaria', () => {
	assert.equal(pv.sumar_dias('2026-11-03', 7), '2026-11-10')
	assert.equal(pv.sumar_dias('2026-12-28', 7), '2027-01-04')
	assert.equal(pv.sumar_dias('2026-11-03', 365), '2027-11-03')
})

test('dias_entre cuenta los días entre dos fechas', () => {
	assert.equal(pv.dias_entre('2026-11-03', '2026-11-20'), 17)
	assert.equal(pv.dias_entre('2026-11-03', '2026-11-10'), 7)
})

test('fecha_legible pasa AAAA-MM-DD a DD/MM/AAAA', () => {
	assert.equal(pv.fecha_legible('2026-11-04'), '04/11/2026')
})

test('validar_fecha_de_fin rechaza el día del alta con el mensaje del backend', () => {
	const r = pv.validar_fecha_de_fin(prueba_fixture(), '2026-11-03')
	assert.equal(r.ok, false)
	assert.equal(r.mensaje, 'La fecha de fin tiene que estar entre el 04/11/2026 y el 03/11/2027.')
})

test('validar_fecha_de_fin rechaza una fecha pasada el máximo', () => {
	const r = pv.validar_fecha_de_fin(prueba_fixture(), '2027-11-04')
	assert.equal(r.ok, false)
	assert.equal(r.mensaje, 'La fecha de fin tiene que estar entre el 04/11/2026 y el 03/11/2027.')
})

test('validar_fecha_de_fin acepta una fecha válida y devuelve los días', () => {
	const r = pv.validar_fecha_de_fin(prueba_fixture(), '2026-11-20')
	assert.equal(r.ok, true)
	assert.equal(r.dias, 17)
	assert.equal(r.ya_paso, false)
})

test('validar_fecha_de_fin marca ya_paso cuando la fecha es anterior a hoy', () => {
	const r = pv.validar_fecha_de_fin(prueba_fixture(), '2026-11-08', '2026-11-12')
	assert.equal(r.ok, true)
	assert.equal(r.ya_paso, true)
})

test('validar_link acepta http/https, vacía con espacios y rechaza el resto', () => {
	const ok = pv.validar_link('https://x.com')
	assert.equal(ok.ok, true)
	assert.equal(ok.valor, 'https://x.com')

	const vacio = pv.validar_link('  ')
	assert.equal(vacio.ok, true)
	assert.equal(vacio.valor, null)

	;['ferreteria.com', 'ftp://x.com', 'javascript:alert(1)', 'https://'].forEach(function (malo) {
		const r = pv.validar_link(malo)
		assert.equal(r.ok, false, malo)
		assert.equal(r.mensaje, MENSAJE_ESQUEMA, malo)
	})

	const largo = pv.validar_link('https://' + 'a'.repeat(250) + '.com')
	assert.equal(largo.ok, false)
	assert.equal(largo.mensaje, 'El link puede tener hasta 255 caracteres.')
})

test('puede_cargar_link sigue a haciendo_prueba', () => {
	assert.equal(pv.puede_cargar_link({ haciendo_prueba: true }), true)
	assert.equal(pv.puede_cargar_link({ haciendo_prueba: false }), false)
	assert.equal(pv.puede_cargar_link(null), false)
})

test('puede_editar_vencimiento es false para Sólo Leads, prueba borrada o sin prueba', () => {
	assert.equal(pv.puede_editar_vencimiento(prueba_fixture(), false), true)
	assert.equal(pv.puede_editar_vencimiento(prueba_fixture(), true), false)
	assert.equal(pv.puede_editar_vencimiento(Object.assign(prueba_fixture(), { estado: 'prueba_borrada' }), false), false)
	assert.equal(pv.puede_editar_vencimiento({ en_prueba: false, haciendo_prueba: true }, false), false)
})

test('mostrar_en_ficha oculta la sección si no hay prueba ni link', () => {
	assert.equal(pv.mostrar_en_ficha({ en_prueba: false, haciendo_prueba: false, installed_system_url: null }), false)
	assert.equal(pv.mostrar_en_ficha(prueba_fixture()), true)
	assert.equal(pv.mostrar_en_ficha({ en_prueba: false, haciendo_prueba: true }), true)
	assert.equal(pv.mostrar_en_ficha({ en_prueba: false, haciendo_prueba: false, installed_system_url: 'https://a.com' }), true)
})

test('link_principal prefiere el link cargado a mano sobre el de la instancia', () => {
	assert.equal(pv.link_principal(Object.assign(prueba_fixture(), { installed_system_url: 'https://mi.com' })), 'https://mi.com')
	assert.equal(pv.link_principal(prueba_fixture()), 'https://prueba-test.comerciocity.com')
	assert.equal(pv.link_principal({ en_prueba: false }), null)
})
