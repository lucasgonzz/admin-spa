import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as layout from '../../src/utils/martin_activity_layout.js'
import date_dividers from '../../src/mixins/lead_conversation_date_dividers.js'

/** Arma un mensaje del hilo con su fecha y emisor. */
function message(id, created_at, sender_type = 'user') {
	return { id, created_at, sender_type }
}

/** Arma una atención de Martín, de revisión por defecto. */
function attention(run_id, desde, hasta, extra = {}) {
	return {
		run_id,
		desde,
		hasta,
		origen: 'ticket',
		objetivo: 'Revisar ticket',
		acciones: [{ kind: 'consulta', ok: true }],
		resumen: {},
		...extra,
	}
}

/** Extrae los mensajes y recorridos visibles en su orden. */
function labels(items) {
	return items.map(function (item) {
		if (item.type === 'message') return 'mensaje:' + item.message.id
		if (item.type === 'attention') return 'recorrido:' + item.attention.run_id
		return 'grupo:' + item.attentions.map(function (entry) { return entry.run_id }).join(',')
	})
}

test('CA1: intercala recorridos anteriores, intermedios y posteriores a los mensajes de ambos emisores', () => {
	const messages = [
		message(1, '2026-12-19T10:00:00-03:00'),
		message(2, '2026-12-19T13:33:00-03:00', 'admin'),
		message(3, '2026-12-19T14:00:00-03:00'),
	]
	const attentions = [
		attention('posterior', '2026-12-19T15:00:00-03:00'),
		attention('despues-respuesta', '2026-12-19T13:32:00-03:00', '2026-12-19T13:34:00-03:00'),
		attention('intermedio', '2026-12-19T10:01:00-03:00'),
		attention('antiguo', '2026-12-06T11:54:00-03:00'),
	]
	const timeline = layout.chronological_timeline(messages, attentions)
	assert.deepEqual(labels(timeline), [
		'recorrido:antiguo', 'mensaje:1', 'recorrido:intermedio',
		'mensaje:2', 'recorrido:despues-respuesta', 'mensaje:3', 'recorrido:posterior',
	])
	assert.strictEqual(timeline[1].message, messages[0])
	assert.strictEqual(timeline[0].attention, attentions[3])
})

test('CA2: pliega solo revisiones sin cambios consecutivas del mismo objetivo y origen, sin cruzar mensajes o dias', () => {
	const messages = [message(1, '2026-12-19T10:03:00-03:00')]
	const attentions = [
		attention('nuevo-dia', '2026-12-20T10:00:00-03:00'),
		attention('otro-origen', '2026-12-19T10:09:00-03:00', undefined, { origen: 'pendiente' }),
		attention('otro-objetivo', '2026-12-19T10:08:00-03:00', undefined, { objetivo: 'Otro objetivo' }),
		attention('con-envio', '2026-12-19T10:07:00-03:00', undefined, { acciones: [{ kind: 'envio', ok: true }], resumen: { envios: 1 } }),
		attention('despues-2', '2026-12-19T10:06:00-03:00'),
		attention('despues-1', '2026-12-19T10:04:00-03:00'),
		attention('antes-2', '2026-12-19T10:02:00-03:00', undefined, { objetivo: ' REVISAR   ticket ' }),
		attention('antes-1', '2026-12-19T10:01:00-03:00'),
	]
	const timeline = layout.chronological_timeline(messages, attentions)
	assert.deepEqual(labels(timeline), [
		'grupo:antes-1,antes-2', 'mensaje:1', 'grupo:despues-1,despues-2',
		'recorrido:con-envio', 'recorrido:otro-objetivo', 'recorrido:otro-origen', 'recorrido:nuevo-dia',
	])
	assert.equal(timeline[0].count, 2)
	assert.equal(timeline[0].since, attentions[7].desde)
	assert.equal(timeline[0].until, attentions[6].desde)
	const visible = timeline.flatMap(function (item) {
		return item.type === 'message' ? [] : item.type === 'attention' ? [item.attention.run_id] : item.attentions.map(function (entry) { return entry.run_id })
	})
	assert.deepEqual(visible.sort(), attentions.map(function (entry) { return entry.run_id }).sort())
})

test('CA2: los recorridos vacios de dias consecutivos quedan separados aun sin mensajes', () => {
	const timeline = layout.chronological_timeline([], [
		attention('dia-2', '2026-12-20T10:00:00-03:00'),
		attention('dia-1', '2026-12-19T10:00:00-03:00'),
	])
	assert.deepEqual(labels(timeline), ['recorrido:dia-1', 'recorrido:dia-2'])
})

test('CA3: los mensajes empatados preceden a los recorridos y las fechas invalidas quedan al final', () => {
	const same_time = '2026-12-19T10:00:00-03:00'
	const timeline = layout.chronological_timeline([
		message(3, undefined),
		message(2, same_time, 'admin'),
		message(1, same_time),
	], [
		attention('sin-fecha', 'invalida', 'invalida'),
		attention('empate-2', same_time, same_time),
		attention('empate-1', same_time, same_time, { acciones: [{ kind: 'envio', ok: true }] }),
	])
	assert.deepEqual(labels(timeline), [
		'mensaje:2', 'mensaje:1', 'recorrido:empate-1', 'recorrido:empate-2', 'mensaje:3', 'recorrido:sin-fecha',
	])
	assert.equal(new Set(timeline.map(function (item) { return item.key })).size, timeline.length)
})

test('CA3: el divisor reconoce los dias exclusivos de recorridos y usa la fecha final de cada atencion', () => {
	const timeline = layout.chronological_timeline([message(1, '2026-12-19T10:00:00-03:00')], [
		attention('dia-3', '2026-12-19T11:00:00-03:00', '2026-12-20T10:00:00-03:00'),
		attention('dia-1', '2026-12-18T10:00:00-03:00'),
	])
	const sections = date_dividers.computed.message_date_sections.call({ sorted_messages: timeline })
	assert.equal(sections.length, 3)
	assert.deepEqual(sections.map(function (section) { return labels(section.messages) }), [
		['recorrido:dia-1'], ['mensaje:1'], ['recorrido:dia-3'],
	])
	assert.ok(sections.every(function (section) { return section.date_label }))
})

test('CA3: el componente usa una sola iteracion cronologica para filas de mensajes, tarjetas y grupos', () => {
	const source = readFileSync(new URL('../../src/components/support/Conversation.vue', import.meta.url), 'utf8')
	assert.match(source, /chronological_timeline\(/)
	assert.match(source, /v-for="item in section\.messages"/)
	assert.match(source, /item\.type === 'attention'/)
	assert.match(source, /<martin-activity-group/)
	assert.match(source, /:data-message-id="message\.id"/)
	assert.doesNotMatch(source, /martin_atenciones_bajo\(message\)/)
	assert.doesNotMatch(source, /martin_ubicacion\.al_pie/)
})

test('Regresión: pendientes FIFO después de confirmados aun con reloj local atrasado o en retroceso', () => {
	const confirmed = [
		message(1, '2026-12-19T13:02:00-03:00'),
		message(2, '2026-12-19T13:03:00-03:00', 'admin'),
	]
	const pending = [
		{ ...message(undefined, '2026-12-19T13:01:00-03:00', 'admin'), _client_pending: 'primero' },
		{ ...message(undefined, '2026-12-19T13:05:00-03:00', 'admin'), _client_pending: 'segundo' },
		{ ...message(undefined, '2026-12-19T13:04:00-03:00', 'admin'), _client_pending: 'tercero' },
	]
	const timeline = layout.chronological_timeline(confirmed.concat(pending), [
		attention('revision-2', '2026-12-19T13:04:00-03:00'),
		attention('revision-1', '2026-12-19T13:02:30-03:00'),
	])
	assert.deepEqual(timeline.map(function (item) { return item.key }), [
		'm-1', 'martin-revision-1', 'm-2', 'p-primero', 'martin-revision-2', 'p-segundo', 'p-tercero',
	])
	assert.equal(Date.parse(timeline[3].created_at), Date.parse(confirmed[1].created_at))
	assert.equal(Date.parse(timeline[6].created_at), Date.parse(pending[1].created_at))
	assert.strictEqual(timeline[3].message, pending[0])
	assert.equal(timeline[3].message.created_at, '2026-12-19T13:01:00-03:00')
})

test('Regresión: los confirmados conservan el orden del store si dos fechas de servidor se invierten', () => {
	const messages = [
		message(1, '2026-12-19T13:02:00-03:00'),
		message(2, '2026-12-19T13:01:00-03:00', 'admin'),
		message(3, '2026-12-19T13:04:00-03:00'),
	]
	const timeline = layout.chronological_timeline(messages, [
		attention('despues', '2026-12-19T13:03:00-03:00'),
		attention('antes', '2026-12-19T13:00:00-03:00'),
	])
	assert.deepEqual(labels(timeline), [
		'recorrido:antes', 'mensaje:1', 'mensaje:2', 'recorrido:despues', 'mensaje:3',
	])
	assert.equal(Date.parse(timeline[2].created_at), Date.parse(messages[0].created_at))
	assert.strictEqual(timeline[2].message, messages[1])
})
