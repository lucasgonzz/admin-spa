/**
 * Funciones puras de la invitación a la reunión de un diagnóstico (misión invitacion-reunion-diagnostico): qué muestra la
 * franja de la conversación y cómo se arman y leen los pedidos del panel. Sin Vue ni acceso al navegador, para
 * testearlas con `node --test` (tests/diagnosticos/invitacion-reunion.test.mjs). Contrato: `.mision/PLAN.md`, §2.2 y §2.8.
 */

import { formatear_fecha_argentina } from './fecha_argentina.js'
import { with_authuser } from './meet.js'
import { nuevo_op } from './conversacion_diagnostico.js'

/** Duraciones de reunión que acepta la API, en minutos. */
export const DURACIONES = [30, 45, 60, 90]

/** Duración que se propone cuando no se sabe otra. */
const DURACION_POR_DEFECTO = 60

/** Cuánto después del inicio una reunión se considera pasada (3 horas). */
const MARGEN_DE_REUNION_PASADA_MS = 3 * 60 * 60 * 1000

/** Días de la semana, con el domingo primero (igual que `getUTCDay`). */
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** Aclaración de lo que significa «enviada»: el servidor de correo la aceptó, nada más. */
const ACLARACION_DE_ENVIADA = 'Recibido por el servidor de correo; no confirma que la haya abierto.'

/**
 * Errores de la API (textos literales) que no permiten decir «La invitación no salió»: en el primero el mail salió y
 * en el segundo no se sabe. Se muestran solos.
 */
const ERRORES_QUE_NO_AFIRMAN_QUE_NO_SALIO = [
	'El mail salió, pero no se pudo registrar el envío.',
	'Se cortó antes de terminar: no sabemos si el mail salió.',
]

/** Aviso de la API cuando no hay ningún calendario conectado para crear la sala. */
const AVISO_SIN_CALENDARIO = 'No hay un Google Calendar conectado para crear la sala.'

/**
 * Parte una fecha de la API en hora de Argentina.
 *
 * @param {string|null|undefined} valor Fecha ISO con zona o `AAAA-MM-DD HH:MM` (ya en hora argentina).
 * @returns {{dia: string, fecha: string, hora: string}|null} Día de la semana en minúsculas, `DD/MM` y `HH:MM`.
 */
function partes_de(valor) {
	/** `DD/MM/YYYY HH:mm` en hora argentina, o vacío si no se puede leer. */
	const completa = formatear_fecha_argentina(valor)
	if (completa.length < 16) {
		return null
	}
	/** Número de día de la semana de esa fecha del calendario. */
	const indice = new Date(Date.UTC(Number(completa.slice(6, 10)), Number(completa.slice(3, 5)) - 1, Number(completa.slice(0, 2)))).getUTCDay()
	return { dia: DIAS[indice], fecha: completa.slice(0, 5), hora: completa.slice(11, 16) }
}

/**
 * Instante en milisegundos de una fecha de la API; sin zona se toma como hora de Argentina.
 *
 * @param {string} valor Fecha ya validada por `partes_de`.
 * @returns {number}
 */
function instante_de(valor) {
	/** Texto en formato ISO. */
	const texto = String(valor).trim().replace(' ', 'T')
	return Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(texto) ? texto : texto + '-03:00')
}

/**
 * Día y hora de la reunión para mostrar.
 *
 * @param {string|null|undefined} inicio Inicio que manda la API.
 * @returns {string} «Miércoles 23/12, 11:30 hs», o '' si no se puede leer.
 */
export function texto_de_fecha_de_reunion(inicio) {
	/** Partes de la fecha en hora argentina. */
	const partes = partes_de(inicio)
	if (!partes) {
		return ''
	}
	return partes.dia.charAt(0).toUpperCase() + partes.dia.slice(1) + ' ' + partes.fecha + ', ' + partes.hora + ' hs'
}

/**
 * Link con el que se puede armar un enlace: sólo http o https (un `javascript:` guardado a mano no se enlaza).
 *
 * @param {*} url Valor guardado.
 * @returns {string} El link recortado, o ''.
 */
function link_web(url) {
	/** Texto recortado. */
	const texto = typeof url === 'string' ? url.trim() : ''
	return /^https?:\/\//i.test(texto) ? texto : ''
}

/**
 * Link del botón «Entrar a la sala». En Google Meet agrega la cuenta que creó la sala, para que Lucas entre como
 * anfitrión; en cualquier otro servicio va tal cual.
 *
 * @param {string|null|undefined} meet_url Link guardado.
 * @param {string|null|undefined} sala_cuenta Cuenta de Google que creó la sala.
 * @returns {string} '' si no hay un link web.
 */
export function link_para_entrar(meet_url, sala_cuenta) {
	/** Link válido. */
	const link = link_web(meet_url)
	if (!/^https?:\/\/meet\.google\.com(\/|\?|$)/i.test(link)) {
		return link
	}
	return with_authuser(link, sala_cuenta)
}

/**
 * Qué muestra la franja según la reunión y lo que soporta la API (tabla de §2.8).
 *
 * @param {Object} datos `reunion` (bloque del diagnóstico), `soporta_invitacion`, `invitacion` (bloque de la conversación) y `ahora` (ms).
 * @returns {{tipo: string, titulo: string, link: string, entrar: boolean, copiar: boolean, accion: (string|null)}}
 *   `tipo`: futura_con_link, futura_sin_link, sin_reunion o pasada. `link` es el link limpio (el que se copia).
 *   `accion` es el texto del botón de invitación; null con una API sin invitaciones.
 */
export function situacion_de_la_franja(datos) {
	/** Bloque de la reunión (null si no hay). */
	const reunion = datos.reunion || null
	/** Día y hora para mostrar ('' si no hay inicio). */
	const cuando = reunion ? texto_de_fecha_de_reunion(reunion.inicio) : ''
	/** Link limpio de la sala. */
	const link = reunion ? link_web(reunion.meet_url) : ''
	/** Situación resultante; arranca como «sin reunión». */
	const situacion = { tipo: 'sin_reunion', titulo: 'Sin reunión agendada', link: '', entrar: false, copiar: false, accion: 'Preparar invitación' }
	if (cuando !== '') {
		situacion.link = link
		situacion.copiar = link !== ''
		if (datos.ahora - instante_de(reunion.inicio) > MARGEN_DE_REUNION_PASADA_MS) {
			situacion.tipo = 'pasada'
			situacion.titulo = 'Fue el ' + cuando.charAt(0).toLowerCase() + cuando.slice(1)
		} else {
			situacion.titulo = cuando
			situacion.tipo = link !== '' ? 'futura_con_link' : 'futura_sin_link'
			situacion.entrar = link !== ''
			if (link !== '') {
				/** Última invitación registrada. */
				const ultima = datos.invitacion ? datos.invitacion.ultima : null
				situacion.accion = ultima && ultima.estado === 'enviada' ? 'Reenviar' : 'Enviar invitación'
			}
		}
	}
	if (!datos.soporta_invitacion) {
		situacion.accion = null
	}
	return situacion
}

/**
 * Segunda línea de la franja: qué pasó con la última invitación.
 *
 * @param {Object|null|undefined} ultima `invitacion.ultima` de la conversación.
 * @returns {{texto: string, titulo: string, tono: string}|null} `tono`: ok, error o espera; null si no hay invitación.
 */
export function linea_de_la_invitacion(ultima) {
	if (!ultima) {
		return null
	}
	if (ultima.estado === 'enviada') {
		/** Cuándo salió. */
		const partes = partes_de(ultima.enviada_at)
		/** Frase completa (también va en el `title`, porque el mail largo se corta en pantalla). */
		const texto = 'Invitación enviada a ' + ultima.email + (partes ? ' el ' + partes.dia + ' ' + partes.fecha + ' a las ' + partes.hora : '') + '.'
		return { texto: texto, titulo: texto + ' ' + ACLARACION_DE_ENVIADA, tono: 'ok' }
	}
	if (ultima.estado === 'fallida') {
		/** Motivo que guardó la API. */
		const fallo = ERRORES_QUE_NO_AFIRMAN_QUE_NO_SALIO.indexOf(ultima.error) !== -1
			? ultima.error
			: 'La invitación no salió' + (ultima.error ? ': ' + ultima.error : '.')
		return { texto: fallo, titulo: fallo, tono: 'error' }
	}
	if (ultima.estado === 'enviando') {
		return { texto: 'Enviando la invitación…', titulo: '', tono: 'espera' }
	}
	return null
}

/**
 * Lee la respuesta de `preparar` para el panel. Con null (la lectura falló y se completa a mano) devuelve un
 * formulario vacío con la sala en modo «pegar».
 *
 * @param {Object|null} respuesta Cuerpo del 200 de `preparar`.
 * @returns {{formulario: Object, sala: Object, avisos: Object, frase: string}} `avisos` agrupados por campo.
 */
export function leer_preparada(respuesta) {
	/** Cuerpo de la respuesta. */
	const datos = respuesta || {}
	/** Campos propuestos. */
	const campos = datos.campos || {}
	/** Avisos por campo. */
	const avisos = {}
	;(datos.avisos || []).forEach(function (aviso) {
		if (!avisos[aviso.campo]) {
			avisos[aviso.campo] = []
		}
		avisos[aviso.campo].push(aviso.texto)
	})
	return {
		formulario: {
			email: campos.email || '',
			nombre: campos.nombre || '',
			negocio: campos.negocio || '',
			fecha: campos.fecha || '',
			hora: campos.hora || '',
			duracion_minutos: campos.duracion_minutos || DURACION_POR_DEFECTO,
			meet_url: '',
		},
		sala: datos.sala || { modo: 'pegar', meet_url: null, cuenta: null },
		avisos: avisos,
		frase: datos.frase || '',
	}
}

/**
 * Indica si la sala se pega a mano porque no hay calendario conectado. Con Google conectado que falló, el modo pasa a
 * «pegar» sin ese aviso, y ofrecer conectarlo sería falso.
 *
 * @param {Object} avisos Avisos de `preparar` agrupados por campo.
 * @returns {boolean}
 */
export function falta_conectar_calendario(avisos) {
	return ((avisos && avisos.sala) || []).indexOf(AVISO_SIN_CALENDARIO) !== -1
}

/**
 * Indica si «Enviar invitación» se puede apretar.
 *
 * @param {Object} formulario Datos escritos.
 * @param {string} modo Modo de la sala.
 * @param {boolean} enviando Hay un envío en vuelo.
 * @returns {boolean}
 */
export function puede_enviar(formulario, modo, enviando) {
	if (enviando || String(formulario.email || '').trim() === '' || !formulario.fecha || !formulario.hora) {
		return false
	}
	return modo !== 'pegar' || String(formulario.meet_url || '').trim() !== ''
}

/**
 * Datos comunes de la vista previa y del envío.
 *
 * @param {Object} formulario Datos escritos.
 * @param {string|null} meet_url Link que corresponde mandar.
 * @returns {Object}
 */
function datos_de_la_reunion(formulario, meet_url) {
	return {
		nombre: String(formulario.nombre || '').trim(),
		negocio: String(formulario.negocio || '').trim(),
		fecha: formulario.fecha,
		hora: String(formulario.hora || '').slice(0, 5),
		duracion_minutos: Number(formulario.duracion_minutos),
		meet_url: meet_url || null,
	}
}

/**
 * Cuerpo de `invitacion/vista-previa`: lleva el link de la sala que ya existe o el pegado; si se crea al enviar, null.
 *
 * @param {Object} formulario Datos escritos.
 * @param {{modo: string, meet_url: (string|null|undefined)}} sala Sala de `preparar`.
 * @returns {Object}
 */
export function cuerpo_de_la_vista_previa(formulario, sala) {
	/** Link a mostrar en el mail de ejemplo. */
	let link = null
	if (sala.modo === 'existente') {
		link = sala.meet_url
	} else if (sala.modo === 'pegar') {
		link = String(formulario.meet_url || '').trim()
	}
	return datos_de_la_reunion(formulario, link)
}

/**
 * Cuerpo de `invitacion/enviar` sin la `op`. El link viaja sólo en modo «pegar».
 *
 * @param {Object} formulario Datos escritos.
 * @param {string} modo Modo de la sala.
 * @returns {Object}
 */
export function cuerpo_del_envio(formulario, modo) {
	/** Link pegado a mano. */
	const link = modo === 'pegar' ? String(formulario.meet_url || '').trim() : null
	return Object.assign({ email: String(formulario.email || '').trim() }, datos_de_la_reunion(formulario, link))
}

/**
 * Intento de envío: reusa la `op` del anterior (que quedó sin respuesta) si no cambió ningún dato; si no, una nueva.
 *
 * @param {{op: string, firma: string}|null} anterior Intento que se conservó, o null.
 * @param {Object} cuerpo Cuerpo que se va a mandar, sin `op`.
 * @returns {{op: string, firma: string}}
 */
export function preparar_intento(anterior, cuerpo) {
	/** Huella de los datos (las claves salen siempre en el mismo orden porque el cuerpo se arma acá). */
	const firma = JSON.stringify(cuerpo)
	if (anterior && anterior.firma === firma) {
		return anterior
	}
	return { op: nuevo_op(), firma: firma }
}

/**
 * Indica si después de un error hay que conservar la `op`, para que el reintento no mande dos mails. Sólo cuando no se
 * sabe cómo terminó el envío: no llegó respuesta, la cortó el proxy (502/503/504 sin el `code` de la API) o la API
 * dice que ese envío todavía está en curso.
 *
 * @param {Object} falla Error de axios.
 * @returns {boolean}
 */
export function se_conserva_la_op(falla) {
	/** Respuesta HTTP, si llegó. */
	const respuesta = falla && falla.response
	if (!respuesta) {
		return true
	}
	/** Código de error propio de la API. */
	const codigo = respuesta.data && respuesta.data.code ? respuesta.data.code : ''
	if (codigo === 'invitacion_en_curso') {
		return true
	}
	return codigo === '' && [502, 503, 504].indexOf(respuesta.status) !== -1
}

/**
 * Errores de validación de un 422, un texto por campo.
 *
 * @param {Object} falla Error de axios.
 * @returns {Object} `{campo: texto}`; vacío si no es un error de campos.
 */
export function errores_por_campo(falla) {
	/** Mapa `errores` de la respuesta. */
	const errores = (falla && falla.response && falla.response.data && falla.response.data.errores) || {}
	/** Resultado. */
	const resultado = {}
	Object.keys(errores).forEach(function (campo) {
		resultado[campo] = [].concat(errores[campo]).join(' ')
	})
	return resultado
}

/**
 * Mensaje de un envío que salió bien, con los avisos del calendario y de la grabación si vinieron.
 *
 * @param {Object} respuesta Cuerpo del 200 de `enviar`.
 * @returns {string}
 */
export function aviso_de_exito(respuesta) {
	return [
		'Invitación enviada a ' + respuesta.invitacion.email + '.',
		respuesta.aviso_calendario,
		respuesta.aviso_grabacion,
	].filter(Boolean).join(' ')
}
