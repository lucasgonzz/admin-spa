/**
 * Funciones puras de la tarjeta «Diagnóstico web» de la ficha del lead (misión formulario-calificacion-leads).
 * Viven acá, sin Vue, para poder testearlas con `node --test` (ver tests/lead/cuestionario-lead.test.mjs).
 * Los datos vienen de `GET lead/{id}/cuestionarios` (contrato C5).
 */

import { formatear_fecha_argentina } from './fecha_argentina.js'

/**
 * Clase CSS del badge según el resultado del cuestionario: calificado verde, tibio ámbar, descalificado gris.
 * Un resultado desconocido, null o undefined cae en la clase neutra (gris) para no romper la tarjeta si
 * la API suma un resultado nuevo.
 *
 * @param {string|null|undefined} resultado `calificado`, `tibio` o `descalificado`.
 * @returns {string} Nombre de clase CSS (nunca vacío).
 */
export function clase_del_resultado(resultado) {
  /** Clase por resultado conocido. */
  const clases = {
    calificado: 'cuestionario-badge--calificado',
    tibio: 'cuestionario-badge--tibio',
    descalificado: 'cuestionario-badge--descalificado',
  }
  if (typeof resultado === 'string' && Object.prototype.hasOwnProperty.call(clases, resultado)) {
    return clases[resultado]
  }
  return 'cuestionario-badge--desconocido'
}

/**
 * Texto de la reunión que pidió el lead: distingue la agendada (ya tiene Meet) de la que hay que coordinar.
 *
 * @param {{estado: string, texto: string, meet_url: (string|null)}|null|undefined} reunion Bloque `reunion` de C5.
 * @returns {string} Texto listo para mostrar, o '' si no hay reunión.
 */
export function texto_de_la_reunion(reunion) {
  if (!reunion) {
    return ''
  }
  // Un diagnóstico con «Tuvo reunión» marcada pero sin reserva trae el bloque con estado null y texto vacío: no hay nada que mostrar.
  if (!reunion.estado && !reunion.texto) {
    return ''
  }
  /** Turno elegido, tal como lo arma el servidor («jueves 10/12 a las 10:00»). */
  const turno = reunion.texto || ''
  if (reunion.estado === 'agendada') {
    return 'Reunión agendada: ' + turno
  }
  return 'Reunión a coordinar: ' + turno
}

/**
 * Ordena los cuestionarios del más nuevo al más viejo por `created_at`, sin mutar la lista recibida.
 *
 * @param {Array<{id: number, created_at: string}>|null|undefined} lista Cuestionarios de C5.
 * @returns {Array} Copia ordenada (vacía si no viene lista).
 */
export function ordenar_cuestionarios(lista) {
  if (!Array.isArray(lista)) {
    return []
  }
  return lista.slice().sort(function (a, b) {
    /** Las fechas `AAAA-MM-DD hh:mm:ss` ordenan bien como texto; el id desempata. */
    const fecha_a = String(a.created_at || '')
    const fecha_b = String(b.created_at || '')
    if (fecha_a === fecha_b) {
      return (b.id || 0) - (a.id || 0)
    }
    return fecha_a < fecha_b ? 1 : -1
  })
}

/**
 * Parte el inicio de la reunión que manda la API (ISO con zona) en la fecha y la hora de Argentina que muestran los campos del formulario
 * «Fecha de la reunión». Si no hay reunión, no hay inicio o no se puede leer, devuelve los dos campos vacíos (nunca un error).
 *
 * @param {{inicio: (string|null)}|null|undefined} reunion Bloque `reunion` del registro.
 * @returns {{fecha: string, hora: string}} `fecha` como `AAAA-MM-DD` (campo date) y `hora` como `HH:MM` (campo time); '' si no hay.
 */
export function partes_del_inicio(reunion) {
  /** Texto `DD/MM/AAAA HH:mm` en hora argentina ('' si no se puede leer). */
  const texto = reunion && reunion.inicio ? formatear_fecha_argentina(reunion.inicio) : ''
  /** Partes del texto anterior. */
  const partes = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(texto)
  if (!partes) {
    return { fecha: '', hora: '' }
  }
  return { fecha: partes[3] + '-' + partes[2] + '-' + partes[1], hora: partes[4] + ':' + partes[5] }
}

/**
 * Arma el cuerpo del `PUT cuestionarios/{id}/reunion` con lo escrito en el formulario: `inicio` como `AAAA-MM-DD HH:MM` (hora de Argentina) y el
 * link de Meta recortado (vacío = null, que vacía el guardado). No arma nada si falta la fecha o la hora o no tienen el formato esperado.
 *
 * @param {{fecha: string, hora: string, meet_url: (string|null|undefined)}|null|undefined} campos Valores del formulario (el campo de hora puede traer segundos).
 * @returns {{inicio: string, meet_url: (string|null)}|null} Cuerpo listo para mandar, o null si los datos no sirven.
 */
export function armar_cuerpo_de_la_reunion(campos) {
  if (!campos) {
    return null
  }
  /** Fecha escrita (`AAAA-MM-DD`). */
  const fecha = String(campos.fecha || '').trim()
  /** Hora escrita; el campo time puede devolver `HH:MM:SS`, se queda con `HH:MM`. */
  const hora = String(campos.hora || '').trim().slice(0, 5)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) {
    return null
  }
  /** Link de la videollamada sin espacios; vacío se manda como null. */
  const link = String(campos.meet_url || '').trim()
  return { inicio: fecha + ' ' + hora, meet_url: link === '' ? null : link }
}

/**
 * Cuerpo de «Dejar sin fecha»: vacía estado, inicio y texto de la reunión. No manda `meet_url`, así el link guardado no se toca.
 *
 * @returns {{inicio: null}} Cuerpo del pedido.
 */
export function cuerpo_sin_fecha() {
  return { inicio: null }
}

/**
 * El aviso del calendario que trae la respuesta de la edición («Movelo a mano en el calendario.») cuando el evento de Google no se pudo
 * mover o no hay evento vinculado.
 *
 * @param {{aviso_calendario: (string|null|undefined)}|null|undefined} respuesta Cuerpo de la respuesta del PUT.
 * @returns {string} El aviso, o '' si no hay nada que avisar.
 */
export function texto_del_aviso_de_calendario(respuesta) {
  return respuesta && respuesta.aviso_calendario ? String(respuesta.aviso_calendario) : ''
}
