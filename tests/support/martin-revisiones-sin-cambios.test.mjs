import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as layout from '../../src/utils/martin_activity_layout.js'

/**
 * CA9 a CA13 de la misión martin-vacios-verificacion (09/12/2026): el panel «Recorrido de Martín» pliega en
 * una sola línea («N revisiones sin cambios») las atenciones vacías consecutivas del mismo objetivo. La lógica
 * vive en `src/utils/martin_activity_layout.js` (funciones puras, sin imports); los .vue sólo la pintan y el
 * último bloque fija ese cableado leyendo el fuente. No cambia la API de actividad.
 */

// ---------------------------------------------------------------------------------------------------------
// Ayudas para armar atenciones (mismo payload que `GET support-ticket/{id}/martin-activity`)
// ---------------------------------------------------------------------------------------------------------

/** Contador para dar un run_id distinto a cada atención armada. */
let contador = 0

/**
 * Arma una acción del payload.
 *
 * @param {string} kind Tipo de acción (consulta, lectura, plan, registro, envio, escritura, error…).
 * @param {string} command Comando (p. ej. «sin-respuesta»).
 * @param {Object} extra Campos que pisan los de base (ok, detail…).
 * @returns {Object}
 */
function accion(kind, command, extra) {
	return Object.assign({ kind: kind, command: command, summary: '', detail: {}, ok: true, occurred_at: null }, extra || {})
}

/** Acciones de una revisión vacía típica del ticket 165. */
function acciones_vacias() {
	return [accion('consulta', 'contexto'), accion('lectura', 'sql'), accion('plan', 'plan'), accion('registro', 'sin-respuesta')]
}

/**
 * Arma una atención.
 *
 * @param {string} desde ISO de inicio.
 * @param {Object} extra Campos que pisan los de base (hasta, objetivo, origen, acciones, resumen, run_id).
 * @returns {Object}
 */
function atencion(desde, extra) {
	contador++
	return Object.assign({
		run_id: 'run-' + contador,
		origen: 'ticket',
		desde: desde,
		hasta: desde,
		objetivo: 'Verificar en Masquito la misión 46',
		pasos: [],
		acciones: acciones_vacias(),
		resumen: { lecturas: 1, escrituras: 0, registros: 1, envios: 0, consultas: 1, errores: 0 },
	}, extra || {})
}

/** Atención con una sola acción dada y el resumen que corresponda. */
function con_acciones(acciones, resumen) {
	return atencion('2026-12-02T15:00:00-03:00', {
		acciones: acciones,
		resumen: Object.assign({ lecturas: 0, escrituras: 0, registros: 0, envios: 0, consultas: 0, errores: 0 }, resumen || {}),
	})
}

/** Atención con un envío (nunca vacía). */
function con_envio(desde, extra) {
	return atencion(desde, Object.assign({
		acciones: [accion('lectura', 'sql'), accion('envio', 'enviar')],
		resumen: { lecturas: 1, escrituras: 0, registros: 0, envios: 1, consultas: 0, errores: 0 },
	}, extra || {}))
}

/** Ids de los items de un lugar, para comparar rápido. */
function formas(items) {
	return items.map(function (item) {
		return item.type === 'empty_group' ? 'grupo:' + item.count : 'tarjeta'
	})
}

/** Mensaje del soporte (sender_type admin) para `ubicar_atenciones`. */
function mensaje_admin(id, created_at) {
	return { id: id, sender_type: 'admin', is_ai_suggestion_draft: false, created_at: created_at }
}

/**
 * Atenciones para un ticket «al pie» (sin mensajes del soporte), en el orden de la API (la más nueva primero).
 *
 * @param {Array<Object>} cronologicas De la más vieja a la más nueva.
 * @returns {Object} Resultado de group_empty_attentions.
 */
function agrupar_al_pie(cronologicas) {
	const api = cronologicas.slice().reverse()
	return layout.group_empty_attentions(layout.ubicar_atenciones(api, []), api)
}

// ---------------------------------------------------------------------------------------------------------
// CA9: regla de «vacía»
// ---------------------------------------------------------------------------------------------------------

test('CA9: es vacía la atención con sólo consulta, lectura y plan', () => {
	const a = con_acciones([accion('consulta', 'contexto'), accion('lectura', 'sql'), accion('plan', 'plan')])
	assert.equal(layout.is_empty_attention(a), true)
})

test('CA9: es vacía con registro sin-respuesta ok', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('lectura', 'sql'), accion('registro', 'sin-respuesta')], { registros: 1 })), true)
})

test('CA9: es vacía con un error de lectura (no cambió nada)', () => {
	const a = con_acciones([accion('error', 'sql', { ok: false, detail: { tipo: 'lectura' } })], { errores: 1 })
	assert.equal(layout.is_empty_attention(a), true)
})

test('CA9: es vacía sin acciones (lista vacía o ausente)', () => {
	assert.equal(layout.is_empty_attention(con_acciones([])), true)
	const sin_lista = atencion('2026-12-02T15:00:00-03:00')
	delete sin_lista.acciones
	assert.equal(layout.is_empty_attention(sin_lista), true)
})

test('CA9: no es vacía si tiene un envío', () => {
	assert.equal(layout.is_empty_attention(con_envio('2026-12-02T15:00:00-03:00')), false)
	assert.equal(layout.is_empty_attention(con_acciones([accion('envio', 'enviar')])), false)
})

test('CA9: no es vacía si el resumen cuenta envíos o escrituras, aunque las acciones parezcan inocuas', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('lectura', 'sql')], { envios: 1 })), false)
	assert.equal(layout.is_empty_attention(con_acciones([accion('lectura', 'sql')], { escrituras: 1 })), false)
})

test('CA9: no es vacía si tiene una escritura', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('escritura', 'sql')], { escrituras: 1 })), false)
})

test('CA9: no es vacía si registra ficha o titular', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('registro', 'ficha')], { registros: 1 })), false)
	assert.equal(layout.is_empty_attention(con_acciones([accion('registro', 'titular')], { registros: 1 })), false)
})

test('CA9: no es vacía si hubo un error de registro o de envío', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('error', 'ficha', { ok: false, detail: { tipo: 'registro' } })], { errores: 1 })), false)
	assert.equal(layout.is_empty_attention(con_acciones([accion('error', 'enviar', { ok: false, detail: { tipo: 'envio' } })], { errores: 1 })), false)
})

test('CA9: no es vacía si el sin-respuesta falló (ok false)', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('registro', 'sin-respuesta', { ok: false })], { registros: 1 })), false)
})

test('CA9: no es vacía si hay un kind desconocido', () => {
	assert.equal(layout.is_empty_attention(con_acciones([accion('lectura', 'sql'), accion('teletransporte', 'x')])), false)
})

// ---------------------------------------------------------------------------------------------------------
// CA10: agrupar consecutivas
// ---------------------------------------------------------------------------------------------------------

test('CA10: tres vacías seguidas del mismo objetivo al pie son un grupo con count 3, vieja a nueva', () => {
	const a = atencion('2026-12-02T12:00:00-03:00')
	const b = atencion('2026-12-02T12:15:00-03:00')
	const c = atencion('2026-12-02T12:30:00-03:00', { hasta: '2026-12-02T12:31:00-03:00' })
	const res = agrupar_al_pie([a, b, c])
	assert.equal(res.al_pie.length, 1)
	const grupo = res.al_pie[0]
	assert.equal(grupo.type, 'empty_group')
	assert.equal(grupo.count, 3)
	assert.deepEqual(grupo.attentions.map(function (x) { return x.run_id }), [a.run_id, b.run_id, c.run_id])
	assert.equal(grupo.key, 'martin-grupo-' + a.run_id)
	assert.equal(grupo.since, a.desde)
	assert.equal(grupo.until, c.hasta)
	assert.equal(grupo.objective, a.objetivo)
	assert.equal(grupo.origin, 'ticket')
})

test('CA10: una vacía sola queda como tarjeta común con su clave', () => {
	const a = atencion('2026-12-02T12:00:00-03:00')
	const res = agrupar_al_pie([a])
	assert.equal(res.al_pie.length, 1)
	assert.equal(res.al_pie[0].type, 'attention')
	assert.equal(res.al_pie[0].key, 'martin-' + a.run_id)
	assert.equal(res.al_pie[0].attention, a)
})

test('CA10: dos vacías con objetivos distintos son dos tarjetas', () => {
	const res = agrupar_al_pie([
		atencion('2026-12-02T12:00:00-03:00', { objetivo: 'Verificar misión 46' }),
		atencion('2026-12-02T12:15:00-03:00', { objetivo: 'Responder el cobro duplicado' }),
	])
	assert.deepEqual(formas(res.al_pie), ['tarjeta', 'tarjeta'])
})

test('CA10: una atención con envío en el medio corta el grupo, aunque esté bajo un mensaje', () => {
	const a = atencion('2026-12-02T12:00:00-03:00')
	const envio = con_envio('2026-12-02T12:15:00-03:00', { hasta: '2026-12-02T12:16:00-03:00' })
	const b = atencion('2026-12-02T13:30:00-03:00')
	const api = [b, envio, a]
	const mensajes = [mensaje_admin(77, '2026-12-02T12:16:30-03:00')]
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(api, mensajes), api)
	assert.deepEqual(formas(res.al_pie), ['tarjeta', 'tarjeta'])
	assert.deepEqual(formas(res.por_mensaje['77']), ['tarjeta'])
})

test('CA10: dos vacías en lugares distintos no se agrupan', () => {
	const a = atencion('2026-12-02T12:00:00-03:00', { hasta: '2026-12-02T12:01:00-03:00' })
	const b = atencion('2026-12-02T13:00:00-03:00')
	const api = [b, a]
	/* El mensaje del soporte cae sólo en el rango de `a`: `a` va bajo el mensaje y `b` al pie. */
	const mensajes = [mensaje_admin(5, '2026-12-02T12:02:00-03:00')]
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(api, mensajes), api)
	assert.deepEqual(formas(res.por_mensaje['5']), ['tarjeta'])
	assert.deepEqual(formas(res.al_pie), ['tarjeta'])
})

test('CA10: dos vacías del mismo mensaje sí se agrupan bajo ese mensaje', () => {
	const a = atencion('2026-12-02T12:00:00-03:00', { hasta: '2026-12-02T12:01:00-03:00' })
	const b = atencion('2026-12-02T12:02:00-03:00', { hasta: '2026-12-02T12:03:00-03:00' })
	const api = [b, a]
	const mensajes = [mensaje_admin(9, '2026-12-02T12:04:00-03:00')]
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(api, mensajes), api)
	assert.deepEqual(formas(res.por_mensaje['9']), ['grupo:2'])
	assert.deepEqual(res.al_pie, [])
})

test('CA10: origen distinto no se agrupa', () => {
	const res = agrupar_al_pie([
		atencion('2026-12-02T12:00:00-03:00', { origen: 'ticket' }),
		atencion('2026-12-02T12:15:00-03:00', { origen: 'seguimiento' }),
	])
	assert.deepEqual(formas(res.al_pie), ['tarjeta', 'tarjeta'])
})

test('CA10: el objetivo se compara sin mayúsculas ni espacios de más', () => {
	const res = agrupar_al_pie([
		atencion('2026-12-02T12:00:00-03:00', { objetivo: 'Verificar en Masquito la misión 46' }),
		atencion('2026-12-02T12:15:00-03:00', { objetivo: '  verificar   EN masquito la  misión 46 ' }),
	])
	assert.deepEqual(formas(res.al_pie), ['grupo:2'])
})

test('CA10: sin objetivo (null o vacío) es un objetivo más y se agrupa entre sí', () => {
	const res = agrupar_al_pie([
		atencion('2026-12-02T12:00:00-03:00', { objetivo: null }),
		atencion('2026-12-02T12:15:00-03:00', { objetivo: '' }),
	])
	assert.deepEqual(formas(res.al_pie), ['grupo:2'])
})

test('CA10: sin atenciones devuelve la estructura vacía', () => {
	const res = layout.group_empty_attentions(layout.ubicar_atenciones([], []), [])
	assert.deepEqual(res, { por_mensaje: {}, al_pie: [] })
})

// ---------------------------------------------------------------------------------------------------------
// CA11: fixture del ticket 165 (20 atenciones → 6 elementos)
// ---------------------------------------------------------------------------------------------------------

/**
 * Reproduce la muestra del ticket 165 (02/12/2026, hora Argentina): 6 vacías 12:15–13:31, 13:46 con error en
 * la ficha, 14:02 con ficha, 9 vacías 14:17–16:19, 16:34 con envío (con un mensaje del soporte a las 16:36)
 * y 2 vacías 16:37–16:43.
 *
 * @returns {{api: Array<Object>, mensajes: Array<Object>, ids: Object}}
 */
function fixture_ticket_165() {
	const dia = '2026-12-02T'
	/* Cada atención dura un minuto: hasta = desde + 1 min. */
	function vacia(hhmmss) {
		const [h, m, s] = hhmmss.split(':').map(Number)
		const fin = String(h).padStart(2, '0') + ':' + String(m + 1).padStart(2, '0') + ':' + String(s).padStart(2, '0')
		return atencion(dia + hhmmss + '-03:00', { hasta: dia + fin + '-03:00' })
	}
	const primeras = ['12:15:16', '12:30:53', '12:45:56', '13:01:03', '13:16:13', '13:31:17'].map(vacia)
	const error_ficha = atencion(dia + '13:46:22-03:00', {
		hasta: dia + '13:47:22-03:00',
		acciones: [accion('lectura', 'sql'), accion('registro', 'ficha', { ok: false }), accion('error', 'ficha', { ok: false, detail: { tipo: 'registro' } })],
		resumen: { lecturas: 1, escrituras: 0, registros: 1, envios: 0, consultas: 0, errores: 1 },
	})
	const ficha = atencion(dia + '14:02:15-03:00', {
		hasta: dia + '14:03:15-03:00',
		acciones: [accion('lectura', 'sql'), accion('registro', 'ficha')],
		resumen: { lecturas: 1, escrituras: 0, registros: 1, envios: 0, consultas: 0, errores: 0 },
	})
	const medias = ['14:17:24', '14:32:30', '14:47:35', '15:02:40', '15:17:45', '15:33:10', '15:48:15', '16:03:43', '16:18:55'].map(vacia)
	const envio = con_envio(dia + '16:34:10-03:00', { hasta: dia + '16:35:30-03:00' })
	const ultimas = ['16:37:30', '16:42:50'].map(vacia)
	const cronologicas = [].concat(primeras, [error_ficha, ficha], medias, [envio], ultimas)
	return {
		api: cronologicas.slice().reverse(),
		mensajes: [mensaje_admin(1616, dia + '16:36:00-03:00')],
		ids: { primeras: primeras, error_ficha: error_ficha, ficha: ficha, medias: medias, envio: envio, ultimas: ultimas },
	}
}

test('CA11: la muestra del ticket 165 pasa de 20 tarjetas a 6 elementos', () => {
	const f = fixture_ticket_165()
	assert.equal(f.api.length, 20)
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(f.api, f.mensajes), f.api)
	assert.deepEqual(formas(res.al_pie), ['grupo:6', 'tarjeta', 'tarjeta', 'grupo:9', 'grupo:2'])
	assert.deepEqual(formas(res.por_mensaje['1616']), ['tarjeta'])
	assert.equal(res.por_mensaje['1616'][0].attention.run_id, f.ids.envio.run_id)
})

test('CA11: los grupos y tarjetas de la muestra tienen las atenciones esperadas, en orden cronológico', () => {
	const f = fixture_ticket_165()
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(f.api, f.mensajes), f.api)
	const ids = function (item) { return item.attentions.map(function (x) { return x.run_id }) }
	assert.deepEqual(ids(res.al_pie[0]), f.ids.primeras.map(function (x) { return x.run_id }))
	assert.equal(res.al_pie[1].attention.run_id, f.ids.error_ficha.run_id)
	assert.equal(res.al_pie[2].attention.run_id, f.ids.ficha.run_id)
	assert.deepEqual(ids(res.al_pie[3]), f.ids.medias.map(function (x) { return x.run_id }))
	assert.deepEqual(ids(res.al_pie[4]), f.ids.ultimas.map(function (x) { return x.run_id }))
	assert.equal(res.al_pie[0].key, 'martin-grupo-' + f.ids.primeras[0].run_id)
})

test('CA11: ninguna atención se pierde ni se duplica (la suma de items da 20)', () => {
	const f = fixture_ticket_165()
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(f.api, f.mensajes), f.api)
	let todos = res.al_pie.slice()
	Object.keys(res.por_mensaje).forEach(function (clave) {
		todos = todos.concat(res.por_mensaje[clave])
	})
	let vistas = []
	todos.forEach(function (item) {
		if (item.type === 'empty_group') {
			item.attentions.forEach(function (x) { vistas.push(x.run_id) })
		} else {
			vistas.push(item.attention.run_id)
		}
	})
	assert.equal(vistas.length, 20)
	assert.equal(new Set(vistas).size, 20)
	assert.deepEqual(vistas.slice().sort(), f.api.map(function (x) { return x.run_id }).sort())
})

// ---------------------------------------------------------------------------------------------------------
// CA12: rótulo
// ---------------------------------------------------------------------------------------------------------

test('CA12: el grupo de 9 revisiones del mismo día se rotula con fecha y las dos horas', () => {
	const f = fixture_ticket_165()
	const res = layout.group_empty_attentions(layout.ubicar_atenciones(f.api, f.mensajes), f.api)
	assert.deepEqual(layout.empty_group_label(res.al_pie[3]), { title: '9 revisiones sin cambios', range: '02/12/26, 14:17 a 16:19' })
})

test('CA12: un grupo que cruza la medianoche muestra las dos fechas completas', () => {
	const res = agrupar_al_pie([
		atencion('2026-12-02T23:50:00-03:00', { hasta: '2026-12-02T23:51:00-03:00' }),
		atencion('2026-12-03T00:05:00-03:00', { hasta: '2026-12-03T00:06:00-03:00' }),
	])
	assert.deepEqual(layout.empty_group_label(res.al_pie[0]), { title: '2 revisiones sin cambios', range: '02/12/26, 23:50 a 03/12/26, 00:06' })
})

// ---------------------------------------------------------------------------------------------------------
// CA13: cableado (leyendo el fuente)
// ---------------------------------------------------------------------------------------------------------

const conversation = readFileSync(new URL('../../src/components/support/Conversation.vue', import.meta.url), 'utf8')
const grupo_vue = readFileSync(new URL('../../src/components/support/MartinActivity/MartinActivityGroup.vue', import.meta.url), 'utf8')
const activity = readFileSync(new URL('../../src/utils/martin_activity.js', import.meta.url), 'utf8')
const layout_fuente = readFileSync(new URL('../../src/utils/martin_activity_layout.js', import.meta.url), 'utf8')

test('CA13: Conversation.vue importa y usa group_empty_attentions y registra MartinActivityGroup', () => {
	assert.match(conversation, /group_empty_attentions/)
	assert.match(conversation, /import MartinActivityGroup from/)
	assert.match(conversation, /MartinActivityGroup,/)
	assert.match(conversation, /<martin-activity-group/)
})

test('CA13: Conversation.vue itera items con item.key en los dos v-for', () => {
	const claves = conversation.match(/:key="item\.key"/g) || []
	assert.equal(claves.length, 2)
	assert.match(conversation, /item\.type === 'attention'/)
})

test('CA13: MartinActivityGroup.vue usa MartinActivityCard y empty_group_label', () => {
	assert.match(grupo_vue, /MartinActivityCard/)
	assert.match(grupo_vue, /empty_group_label/)
})

test('CA13: martin_activity.js re-exporta lo movido para no romper a los consumidores', () => {
	assert.match(activity, /export \{[^}]*ubicar_atenciones[^}]*\} from '\.\/martin_activity_layout\.js'/)
	assert.match(activity, /export \{[^}]*fecha_corta[^}]*\} from '\.\/martin_activity_layout\.js'/)
	assert.match(activity, /export \{[^}]*hora_corta[^}]*\} from '\.\/martin_activity_layout\.js'/)
	assert.match(activity, /export \{[^}]*rango_de_atencion[^}]*\} from '\.\/martin_activity_layout\.js'/)
})

test('CA13: martin_activity_layout.js es puro: no tiene ningún import', () => {
	assert.doesNotMatch(layout_fuente, /^\s*import\s/m)
})
