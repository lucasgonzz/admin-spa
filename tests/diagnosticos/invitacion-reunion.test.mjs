import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA17, CA18 y CA19 de la misión invitacion-reunion-diagnostico (parte SPA): la franja con la reunión arriba de la
 * conversación, el panel de la invitación y la conexión del Google Calendar propio. Fija las funciones puras de
 * `src/utils/invitacion_reunion.js` (contrato de `.mision/PLAN.md`, §2.2 y §2.8) y el cableado de los componentes.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga las utilidades de la invitación recién cuando el test las necesita. */
async function cargar_util() {
	return import('../../src/utils/invitacion_reunion.js')
}

/** 21/12/2026 12:00 de Argentina, el «ahora» de los casos. */
const AHORA = Date.parse('2026-12-21T12:00:00-03:00')
const LINK = 'https://meet.google.com/abc-defg-hij'
const FUTURA = { inicio: '2026-12-23T11:30:00-03:00', meet_url: LINK }
const ENVIADA = { id: 7, estado: 'enviada', email: 'caro@ejemplo.test', enviada_at: '2026-12-21T12:40:00-03:00', error: null }

test('CA17: el día y la hora se leen en hora de Argentina', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_de_fecha_de_reunion('2026-12-23T11:30:00-03:00'), 'Miércoles 23/12, 11:30 hs')
	assert.equal(util.texto_de_fecha_de_reunion('2026-12-23T14:30:00Z'), 'Miércoles 23/12, 11:30 hs')
	assert.equal(util.texto_de_fecha_de_reunion('2026-12-23 11:30'), 'Miércoles 23/12, 11:30 hs')
	assert.equal(util.texto_de_fecha_de_reunion(''), '')
	assert.equal(util.texto_de_fecha_de_reunion(null), '')
})

test('CA17: reunión futura con link: entrar, copiar y «Enviar invitación» o «Reenviar»', async () => {
	const util = await cargar_util()
	const base = { reunion: FUTURA, soporta_invitacion: true, invitacion: { ultima: null, sala_cuenta: null }, ahora: AHORA }
	const sin_enviar = util.situacion_de_la_franja(base)
	assert.equal(sin_enviar.tipo, 'futura_con_link')
	assert.equal(sin_enviar.titulo, 'Miércoles 23/12, 11:30 hs')
	assert.equal(sin_enviar.entrar, true)
	assert.equal(sin_enviar.copiar, true)
	assert.equal(sin_enviar.accion, 'Enviar invitación')
	const enviada = util.situacion_de_la_franja({ ...base, invitacion: { ultima: ENVIADA } })
	assert.equal(enviada.accion, 'Reenviar')
	// Si la última falló, todavía no salió ninguna desde esa fila.
	const fallida = util.situacion_de_la_franja({ ...base, invitacion: { ultima: { ...ENVIADA, estado: 'fallida' } } })
	assert.equal(fallida.accion, 'Enviar invitación')
})

test('CA17: sin link, sin reunión y reunión pasada (más de 3 h desde el inicio)', async () => {
	const util = await cargar_util()
	const sin_sala = util.situacion_de_la_franja({ reunion: { ...FUTURA, meet_url: null }, soporta_invitacion: true, invitacion: {}, ahora: AHORA })
	assert.equal(sin_sala.tipo, 'futura_sin_link')
	assert.equal(sin_sala.entrar, false)
	assert.equal(sin_sala.copiar, false)
	assert.equal(sin_sala.accion, 'Preparar invitación')

	const sin_reunion = util.situacion_de_la_franja({ reunion: null, soporta_invitacion: true, invitacion: {}, ahora: AHORA })
	assert.equal(sin_reunion.tipo, 'sin_reunion')
	assert.equal(sin_reunion.titulo, 'Sin reunión agendada')
	assert.equal(sin_reunion.accion, 'Preparar invitación')
	assert.equal(util.situacion_de_la_franja({ reunion: { inicio: null, meet_url: LINK }, soporta_invitacion: true, ahora: AHORA }).tipo, 'sin_reunion')

	const inicio = Date.parse(FUTURA.inicio)
	const en_curso = util.situacion_de_la_franja({ reunion: FUTURA, soporta_invitacion: true, ahora: inicio + 3 * 3600000 })
	assert.equal(en_curso.tipo, 'futura_con_link')
	const pasada = util.situacion_de_la_franja({ reunion: FUTURA, soporta_invitacion: true, ahora: inicio + 3 * 3600000 + 1000 })
	assert.equal(pasada.tipo, 'pasada')
	assert.equal(pasada.titulo, 'Fue el miércoles 23/12, 11:30 hs')
	assert.equal(pasada.entrar, false)
	assert.equal(pasada.copiar, true)
	assert.equal(pasada.accion, 'Preparar invitación')
})

test('CA17: con la API vieja (sin la clave invitacion) no hay botones de invitación; la sala funciona igual', async () => {
	const util = await cargar_util()
	const casos = [FUTURA, { ...FUTURA, meet_url: null }, null]
	casos.forEach(function (reunion) {
		assert.equal(util.situacion_de_la_franja({ reunion: reunion, soporta_invitacion: false, invitacion: null, ahora: AHORA }).accion, null)
	})
	assert.equal(util.situacion_de_la_franja({ reunion: FUTURA, soporta_invitacion: false, ahora: AHORA }).entrar, true)
})

test('CA17: segunda línea con lo que pasó con la última invitación', async () => {
	const util = await cargar_util()
	assert.equal(util.linea_de_la_invitacion(null), null)
	const enviada = util.linea_de_la_invitacion(ENVIADA)
	assert.equal(enviada.texto, 'Invitación enviada a caro@ejemplo.test el lunes 21/12 a las 12:40.')
	assert.match(enviada.titulo, /Recibido por el servidor de correo; no confirma que la haya abierto\./)
	const fallida = util.linea_de_la_invitacion({ estado: 'fallida', error: 'falló el servidor de correo' })
	assert.equal(fallida.texto, 'La invitación no salió: falló el servidor de correo')
	assert.equal(fallida.tono, 'error')
	assert.equal(util.linea_de_la_invitacion({ estado: 'enviando' }).texto, 'Enviando la invitación…')
})

test('CA17: «Entrar» agrega authuser sólo en Google Meet y el link que se copia queda limpio', async () => {
	const util = await cargar_util()
	assert.equal(util.link_para_entrar(LINK, 'cuenta@ejemplo.test'), LINK + '?authuser=cuenta%40ejemplo.test')
	assert.equal(util.link_para_entrar(LINK, null), LINK)
	assert.equal(util.link_para_entrar('https://zoom.us/j/123', 'cuenta@ejemplo.test'), 'https://zoom.us/j/123')
	assert.equal(util.link_para_entrar('javascript:alert(1)', null), '')
	assert.equal(util.situacion_de_la_franja({ reunion: FUTURA, soporta_invitacion: true, invitacion: { sala_cuenta: 'cuenta@ejemplo.test' }, ahora: AHORA }).link, LINK)
})

/** Respuesta de `preparar` de ejemplo (contrato §2.2 A). */
const PREPARADA = {
	ia_ok: true,
	campos: { email: 'caro@ejemplo.test', email_origen: 'chat', nombre: 'Caro', negocio: 'Pinturería Sol', fecha: '2026-12-23', hora: '11:30', fecha_origen: 'chat', duracion_minutos: 60 },
	frase: 'Miercoles 11:30',
	sala: { modo: 'google', meet_url: null, cuenta: 'cuenta@ejemplo.test' },
	avisos: [{ campo: 'email', texto: 'Uno.' }, { campo: 'email', texto: 'Dos.' }, { campo: 'sala', texto: 'Tres.' }],
}

test('CA18: la respuesta de preparar llena el formulario; lo que falta queda vacío', async () => {
	const util = await cargar_util()
	const leida = util.leer_preparada(PREPARADA)
	assert.deepEqual(leida.formulario, { email: 'caro@ejemplo.test', nombre: 'Caro', negocio: 'Pinturería Sol', fecha: '2026-12-23', hora: '11:30', duracion_minutos: 60, meet_url: '' })
	assert.deepEqual(leida.avisos, { email: ['Uno.', 'Dos.'], sala: ['Tres.'] })
	assert.equal(leida.frase, 'Miercoles 11:30')
	assert.equal(leida.sala.modo, 'google')
	// A mano (la lectura falló): formulario vacío, 60 minutos y link a pegar.
	const vacia = util.leer_preparada(null)
	assert.deepEqual(vacia.formulario, { email: '', nombre: '', negocio: '', fecha: '', hora: '', duracion_minutos: 60, meet_url: '' })
	assert.equal(vacia.sala.modo, 'pegar')
})

test('CA18: «Enviar» exige mail, día, hora y el link cuando hay que pegarlo', async () => {
	const util = await cargar_util()
	const lleno = util.leer_preparada(PREPARADA).formulario
	assert.equal(util.puede_enviar(lleno, 'google', false), true)
	assert.equal(util.puede_enviar(lleno, 'google', true), false, 'enviando')
	assert.equal(util.puede_enviar({ ...lleno, email: ' ' }, 'google', false), false)
	assert.equal(util.puede_enviar({ ...lleno, fecha: '' }, 'google', false), false)
	assert.equal(util.puede_enviar({ ...lleno, hora: '' }, 'google', false), false)
	assert.equal(util.puede_enviar(lleno, 'pegar', false), false)
	assert.equal(util.puede_enviar({ ...lleno, meet_url: LINK }, 'pegar', false), true)
})

test('CA18: meet_url viaja al enviar sólo en modo «pegar»; la vista previa lleva el de la sala existente', async () => {
	const util = await cargar_util()
	const formulario = { ...util.leer_preparada(PREPARADA).formulario, meet_url: ' ' + LINK + ' ' }
	assert.deepEqual(util.cuerpo_del_envio(formulario, 'pegar'), {
		email: 'caro@ejemplo.test', nombre: 'Caro', negocio: 'Pinturería Sol', fecha: '2026-12-23', hora: '11:30', duracion_minutos: 60, meet_url: LINK,
	})
	assert.equal(util.cuerpo_del_envio(formulario, 'google').meet_url, null)
	assert.equal(util.cuerpo_del_envio(formulario, 'existente').meet_url, null)
	assert.equal(util.cuerpo_de_la_vista_previa(formulario, { modo: 'existente', meet_url: 'https://meet.google.com/ya-esta-aqui' }).meet_url, 'https://meet.google.com/ya-esta-aqui')
	assert.equal(util.cuerpo_de_la_vista_previa(formulario, { modo: 'google', meet_url: null }).meet_url, null)
	assert.equal(util.cuerpo_de_la_vista_previa(formulario, { modo: 'pegar', meet_url: null }).meet_url, LINK)
	assert.equal('email' in util.cuerpo_de_la_vista_previa(formulario, { modo: 'google' }), false)
})

test('CA18: la op se conserva sólo si se perdió la respuesta, y cambia cuando cambia un dato', async () => {
	const util = await cargar_util()
	const cuerpo = util.cuerpo_del_envio(util.leer_preparada(PREPARADA).formulario, 'google')
	const primero = util.preparar_intento(null, cuerpo)
	assert.match(primero.op, /^[A-Za-z0-9._:-]{8,80}$/)
	// Se perdió la respuesta: mismo cuerpo, misma op.
	assert.equal(util.preparar_intento(primero, { ...cuerpo }).op, primero.op)
	// Cambió un dato: op nueva.
	assert.notEqual(util.preparar_intento(primero, { ...cuerpo, hora: '12:00' }).op, primero.op)
	const perdida = { code: 'ECONNABORTED' }
	assert.equal(util.se_conserva_la_op(perdida), true)
	// Un 502/504 del proxy sin cuerpo de la API es una respuesta perdida: el servidor puede haber mandado el mail.
	assert.equal(util.se_conserva_la_op({ response: { status: 504, data: '<html>' } }), true)
	// La original sigue en curso: con otra op se mandaría un segundo mail.
	assert.equal(util.se_conserva_la_op({ response: { status: 409, data: { code: 'invitacion_en_curso' } } }), true)
	const con_respuesta = [
		{ response: { status: 502, data: { code: 'mail_no_enviado' } } },
		{ response: { status: 502, data: { code: 'sala_no_disponible' } } },
		{ response: { status: 409, data: { code: 'op_con_otro_contenido' } } },
		{ response: { status: 422, data: { errores: { email: ['x'] } } } },
		{ response: { status: 500, data: { message: 'Server Error' } } },
	]
	con_respuesta.forEach(function (falla) {
		assert.equal(util.se_conserva_la_op(falla), false)
	})
})

test('CA18: errores por campo y aviso de éxito', async () => {
	const util = await cargar_util()
	assert.deepEqual(util.errores_por_campo({ response: { status: 422, data: { errores: { email: ['Ese mail no es válido.'], meet_url: 'Pegalo.' } } } }), { email: 'Ese mail no es válido.', meet_url: 'Pegalo.' })
	assert.deepEqual(util.errores_por_campo({}), {})
	assert.equal(util.aviso_de_exito({ invitacion: { email: 'caro@ejemplo.test' }, aviso_calendario: null, aviso_grabacion: null }), 'Invitación enviada a caro@ejemplo.test.')
	assert.equal(util.aviso_de_exito({ invitacion: { email: 'a@b.test' }, aviso_calendario: 'Movelo a mano.', aviso_grabacion: 'Se canceló el bot.' }), 'Invitación enviada a a@b.test. Movelo a mano. Se canceló el bot.')
})

test('CA17: la franja y el panel están montados en la conversación, con su slot fuera del scroll', () => {
	const panel = leer('src/components/pipeline/conversation-sidebar/Index.vue')
	const slot = panel.indexOf('name="debajo_del_encabezado"')
	assert.ok(slot > panel.indexOf('</header>') && slot < panel.indexOf('ref="scroll_el"'), 'el slot va entre el encabezado y el cuerpo con scroll')
	const conversacion = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(conversacion, /<template #debajo_del_encabezado>/)
	assert.match(conversacion, /<franja-de-la-reunion/)
	assert.match(conversacion, /<invitacion-a-la-reunion\s+v-if=/)
	// Con el panel abierto el refresco de 20 s se saltea.
	assert.match(conversacion.slice(conversacion.indexOf('refrescar() {')).slice(0, 400), /this\.invitando/)
	const franja = leer('src/components/diagnosticos/conversacion/FranjaDeLaReunion.vue')
	assert.match(franja, /copy_text_to_clipboard\(this\.situacion\.link\)/, 'copia el link limpio')
	assert.match(franja, /rel="noopener noreferrer"/)
	assert.match(franja, /aria-live="polite"/)
})

test('CA18: el panel usa los tres endpoints, la vista previa aislada y no usa async/await ni estilos propios en los controles', () => {
	const modal = leer('src/components/diagnosticos/conversacion/InvitacionALaReunion.vue')
	assert.match(modal, /\/invitacion\/preparar/)
	assert.match(modal, /\/invitacion\/vista-previa/)
	assert.match(modal, /\/invitacion\/enviar/)
	assert.match(modal, /:stack_level="1"/)
	assert.match(modal, /<iframe[^>]*\bsandbox=""[^>]*:srcdoc=/s)
	assert.match(modal, /Leyendo la charla…/)
	assert.match(modal, /Completar a mano/)
	assert.match(modal, /silent_error: true/)
	const franja = leer('src/components/diagnosticos/conversacion/FranjaDeLaReunion.vue')
	;[modal, franja].forEach(function (fuente) {
		assert.equal(/\basync\b|\bawait\b/.test(fuente), false, 'sin async/await')
	})
	;(modal.match(/<(input|select)\b[^>]*>/gs) || []).forEach(function (control) {
		assert.match(control, /form-control|form-select/, control)
		assert.equal(/form-control-lg/.test(control), false)
	})
})

test('CA19: cada admin puede conectar su propio calendario; el de otro no closer sigue oculto', () => {
	const vista = leer('src/views/AdminUsers.vue')
	assert.match(vista, /String\(this\.editing_admin\.id\) === String\(this\.\$store\.state\.auth\.admin\.id\)/)
	assert.match(vista, /v-if="editing_admin && \(form\.is_closer \|\| es_el_propio_usuario\)"/)
	assert.match(vista, /:propio="es_el_propio_usuario"/)
	const panel = leer('src/components/admin/CalendarConnectionPanel.vue')
	assert.match(panel, /propio:\s*\{\s*type: Boolean,\s*default: false/)
	assert.match(panel, /!admin \|\| \(!admin\.is_closer && !propio\)/)
	assert.match(panel, /new_admin\.is_closer \|\| this\.propio/)
	assert.match(panel, /No hace falta marcar “Es closer”/)
})
