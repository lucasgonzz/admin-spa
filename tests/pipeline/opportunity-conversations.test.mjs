import test from 'node:test'
import assert from 'node:assert/strict'
import * as conv from '../../src/utils/opportunity_conversations.js'

/**
 * CA12 y CA13 de la misión wa-conversaciones-lead (27/11/2026): la ficha de la oportunidad muestra un botón por
 * canal de WhatsApp (Agente de leads, Soporte, Mi WhatsApp) y «Todo junto», y el panel lateral pinta los mensajes
 * que devuelve `GET pipeline-opportunities/{id}/conversaciones[/{canal}]` (contrato §9.1 del plan). La lógica vive
 * en `src/utils/opportunity_conversations.js` (funciones puras); los .vue sólo la pintan.
 */

/** Resumen con la forma del contrato E1: los tres canales con mensajes (datos de referencia del plan). */
function resumen_completo() {
	return {
		sujeto: { tipo: 'lead', lead_id: 12, client_id: 34 },
		canales: [
			{ canal: 'lead', disponible: true, cantidad: 4, ultimo_at: '2026-11-27T10:10:00-03:00', ultimo_texto: '[audio]', ultimo_direccion: 'in', lead_id: 12 },
			{ canal: 'soporte', disponible: true, cantidad: 3, ultimo_at: '2026-11-27T11:30:00-03:00', ultimo_texto: '[imagen]', ultimo_direccion: 'in', ticket_id: 56 },
			{ canal: 'personal', disponible: true, cantidad: 3, ultimo_at: '2026-11-27T11:15:00-03:00', ultimo_texto: 'te paso el presupuesto', ultimo_direccion: 'out' },
		],
		total: 10,
	}
}

/** Resumen con un solo canal con mensajes. */
function resumen_solo_lead() {
	return {
		sujeto: { tipo: 'lead', lead_id: 12, client_id: null },
		canales: [
			{ canal: 'lead', disponible: true, cantidad: 2, ultimo_at: '2026-11-27T10:10:00-03:00', ultimo_texto: 'hola', ultimo_direccion: 'in', lead_id: 12 },
			{ canal: 'soporte', disponible: false, cantidad: 0, ultimo_at: null, ultimo_texto: null, ultimo_direccion: null, ticket_id: null },
			{ canal: 'personal', disponible: false, cantidad: 0, ultimo_at: null, ultimo_texto: null, ultimo_direccion: null },
		],
		total: 2,
	}
}

/** Resumen sin ningún mensaje. */
function resumen_vacio() {
	return {
		sujeto: { tipo: 'lead', lead_id: 12, client_id: null },
		canales: [
			{ canal: 'lead', disponible: false, cantidad: 0, ultimo_at: null, ultimo_texto: null, ultimo_direccion: null, lead_id: 12 },
			{ canal: 'soporte', disponible: false, cantidad: 0, ultimo_at: null, ultimo_texto: null, ultimo_direccion: null, ticket_id: null },
			{ canal: 'personal', disponible: false, cantidad: 0, ultimo_at: null, ultimo_texto: null, ultimo_direccion: null },
		],
		total: 0,
	}
}

// ---------------------------------------------------------------------------------------------------------
// CA12: botones por canal
// ---------------------------------------------------------------------------------------------------------

test('CA12: las etiquetas de canal son las del pedido', () => {
	assert.equal(conv.channel_label('lead'), 'Agente de leads')
	assert.equal(conv.channel_label('soporte'), 'Soporte')
	assert.equal(conv.channel_label('personal'), 'Mi WhatsApp (622139)')
	assert.equal(conv.channel_label('todo'), 'Todo junto')
})

test('CA12: hay cuatro botones en orden lead, soporte, personal y todo, con su cantidad', () => {
	const buttons = conv.build_channel_buttons(resumen_completo(), new Date('2026-11-27T12:00:00-03:00'))
	assert.deepEqual(buttons.map((b) => b.canal), ['lead', 'soporte', 'personal', 'todo'])
	assert.deepEqual(buttons.map((b) => b.label), ['Agente de leads', 'Soporte', 'Mi WhatsApp (622139)', 'Todo junto'])
	assert.deepEqual(buttons.map((b) => b.cantidad), [4, 3, 3, 10])
	assert.ok(buttons.every((b) => b.disabled === false))
})

test('CA12: cada botón con mensajes lleva la fecha relativa del último', () => {
	const buttons = conv.build_channel_buttons(resumen_completo(), new Date('2026-11-27T12:00:00-03:00'))
	assert.equal(buttons[0].ultimo, 'hace 1 h')
	assert.equal(buttons[1].ultimo, 'hace 30 min')
	assert.equal(buttons[2].ultimo, 'hace 45 min')
})

test('CA12: un canal sin mensajes queda deshabilitado con «sin mensajes»', () => {
	const buttons = conv.build_channel_buttons(resumen_solo_lead(), new Date('2026-11-27T12:00:00-03:00'))
	assert.equal(buttons[0].disabled, false)
	assert.equal(buttons[1].disabled, true)
	assert.equal(buttons[1].ultimo, 'sin mensajes')
	assert.equal(buttons[2].disabled, true)
	assert.equal(buttons[2].ultimo, 'sin mensajes')
})

test('CA12: «Todo junto» queda habilitado aunque haya un solo canal con mensajes', () => {
	const buttons = conv.build_channel_buttons(resumen_solo_lead(), new Date('2026-11-27T12:00:00-03:00'))
	assert.equal(buttons[3].canal, 'todo')
	assert.equal(buttons[3].disabled, false)
	assert.equal(buttons[3].cantidad, 2)
})

test('CA12: sin ningún mensaje «Todo junto» también queda deshabilitado', () => {
	const buttons = conv.build_channel_buttons(resumen_vacio(), new Date('2026-11-27T12:00:00-03:00'))
	assert.ok(buttons.every((b) => b.disabled === true))
	assert.equal(buttons[3].ultimo, 'sin mensajes')
})

test('CA12: un resumen ausente o roto no rompe y deja todo deshabilitado', () => {
	assert.ok(conv.build_channel_buttons(null).every((b) => b.disabled === true))
	assert.ok(conv.build_channel_buttons({}).every((b) => b.disabled === true))
	assert.equal(conv.has_any_message(null), false)
	assert.equal(conv.has_any_message(resumen_vacio()), false)
	assert.equal(conv.has_any_message(resumen_completo()), true)
})

test('CA12: fecha relativa del último mensaje', () => {
	const now = new Date('2026-11-27T12:00:00-03:00')
	assert.equal(conv.relative_last(null, now), 'sin mensajes')
	assert.equal(conv.relative_last('2026-11-27T11:59:40-03:00', now), 'recién')
	assert.equal(conv.relative_last('2026-11-27T11:55:00-03:00', now), 'hace 5 min')
	assert.equal(conv.relative_last('2026-11-27T09:00:00-03:00', now), 'hace 3 h')
	assert.equal(conv.relative_last('2026-11-26T11:00:00-03:00', now), 'ayer')
	assert.equal(conv.relative_last('2026-11-24T12:00:00-03:00', now), 'hace 3 días')
})

// ---------------------------------------------------------------------------------------------------------
// CA13: autores, medios y paginación hacia atrás
// ---------------------------------------------------------------------------------------------------------

test('CA13: etiqueta del autor según el contrato', () => {
	assert.equal(conv.author_label({ autor: 'contacto', autor_nombre: null }), 'Contacto')
	assert.equal(conv.author_label({ autor: 'contacto', autor_nombre: 'Juan Pérez' }), 'Juan Pérez')
	assert.equal(conv.author_label({ autor: 'martin', autor_nombre: null }), 'Martín')
	assert.equal(conv.author_label({ autor: 'setter', autor_nombre: 'Tomás' }), 'Tomás')
	assert.equal(conv.author_label({ autor: 'setter', autor_nombre: null }), 'Setter')
	assert.equal(conv.author_label({ autor: 'soporte', autor_nombre: 'Lucas' }), 'Lucas')
	assert.equal(conv.author_label({ autor: 'soporte', autor_nombre: null }), 'Soporte')
	assert.equal(conv.author_label({ autor: 'lucas', autor_nombre: null }), 'Lucas')
	assert.equal(conv.author_label({ autor: 'otro_raro', autor_nombre: null }), '')
})

test('CA13: el chip de canal de «Todo junto» es corto', () => {
	assert.equal(conv.channel_chip('lead'), 'Leads')
	assert.equal(conv.channel_chip('soporte'), 'Soporte')
	assert.equal(conv.channel_chip('personal'), 'Mi WhatsApp')
})

test('CA13: media_kind distingue audio, imagen, documento, video y adjunto no disponible', () => {
	const con_url = { url: 'https://x/a', mime: 'audio/ogg', nombre: 'a.ogg' }
	assert.equal(conv.media_kind({ tipo: 'text', texto: 'hola', media: null }), 'none')
	assert.equal(conv.media_kind({ tipo: 'audio', texto: 'x', media: con_url }), 'audio')
	assert.equal(conv.media_kind({ tipo: 'image', texto: null, media: { url: 'https://x/i', mime: 'image/jpeg', nombre: 'i.jpg' } }), 'image')
	assert.equal(conv.media_kind({ tipo: 'sticker', texto: null, media: { url: 'https://x/s', mime: 'image/webp', nombre: null } }), 'image')
	assert.equal(conv.media_kind({ tipo: 'document', texto: null, media: { url: 'https://x/d', mime: 'application/pdf', nombre: 'd.pdf' } }), 'document')
	assert.equal(conv.media_kind({ tipo: 'video', texto: null, media: { url: 'https://x/v', mime: 'video/mp4', nombre: 'v.mp4' } }), 'video')
	assert.equal(conv.media_kind({ tipo: 'audio', texto: 'x', media: { url: null, mime: 'audio/ogg', nombre: null } }), 'unavailable')
	assert.equal(conv.media_kind({ tipo: 'image', texto: null, media: null }), 'unavailable')
	assert.equal(conv.media_kind({ tipo: 'audio', texto: null }), 'unavailable')
})

test('CA13: un audio con transcripción muestra la transcripción', () => {
	assert.equal(conv.shows_transcription({ tipo: 'audio', transcripcion: true, texto: 'te paso el presupuesto' }), true)
	assert.equal(conv.shows_transcription({ tipo: 'audio', transcripcion: false, texto: '' }), false)
	assert.equal(conv.shows_transcription({ tipo: 'text', transcripcion: false, texto: 'hola' }), false)
})

test('CA13: merge_older_page antepone la página anterior sin duplicar por id y en orden', () => {
	const actuales = [{ id: 'lead:3' }, { id: 'soporte:5' }, { id: 'personal:9' }]
	const anteriores = [{ id: 'lead:1' }, { id: 'personal:2' }, { id: 'lead:3' }]
	const merged = conv.merge_older_page(actuales, anteriores)
	assert.deepEqual(merged.map((m) => m.id), ['lead:1', 'personal:2', 'lead:3', 'soporte:5', 'personal:9'])
})

test('CA13: merge_older_page no muta los arreglos y tolera vacíos o nulos', () => {
	const actuales = [{ id: 'lead:3' }]
	const anteriores = [{ id: 'lead:1' }]
	conv.merge_older_page(actuales, anteriores)
	assert.equal(actuales.length, 1)
	assert.equal(anteriores.length, 1)
	assert.deepEqual(conv.merge_older_page([], null).map((m) => m.id), [])
	assert.deepEqual(conv.merge_older_page(null, [{ id: 'a:1' }]).map((m) => m.id), ['a:1'])
	assert.deepEqual(conv.merge_older_page([{ id: 'a:2' }], []).map((m) => m.id), ['a:2'])
})

test('CA13: merge_older_page deduplica también dentro de la propia página anterior', () => {
	const merged = conv.merge_older_page([{ id: 'lead:5' }], [{ id: 'lead:1' }, { id: 'lead:1' }])
	assert.deepEqual(merged.map((m) => m.id), ['lead:1', 'lead:5'])
})

test('CA13: «Ver anteriores» se ofrece sólo si hay_mas y hay cursor', () => {
	assert.equal(conv.can_load_older({ hay_mas: true, antes_de: 'abc' }), true)
	assert.equal(conv.can_load_older({ hay_mas: true, antes_de: null }), false)
	assert.equal(conv.can_load_older({ hay_mas: false, antes_de: null }), false)
	assert.equal(conv.can_load_older(null), false)
})

test('CA13: to_divider_messages mapea enviado_at a created_at para los divisores de día', () => {
	const out = conv.to_divider_messages([{ id: 'lead:1', enviado_at: '2026-11-27T10:00:00-03:00' }])
	assert.equal(out[0].created_at, '2026-11-27T10:00:00-03:00')
	assert.equal(out[0].id, 'lead:1')
})

test('CA13: el enlace de encabezado del panel depende del canal', () => {
	const sujeto_resumen = resumen_completo()
	assert.deepEqual(conv.header_link('lead', sujeto_resumen), { texto: 'Abrir en Leads', route: { name: 'leads', query: { lead_id: 12 } } })
	assert.deepEqual(conv.header_link('soporte', sujeto_resumen), { texto: 'Abrir ticket', route: { name: 'support_ticket_conversation', params: { ticket_id: 56 } } })
	assert.equal(conv.header_link('personal', sujeto_resumen), null)
	assert.equal(conv.header_link('todo', sujeto_resumen), null)
	assert.equal(conv.header_link('soporte', resumen_solo_lead()), null)
})
