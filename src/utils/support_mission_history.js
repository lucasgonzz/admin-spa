/**
 * Funciones puras del historial de misiones de un ticket (modal de Soporte).
 * No tocan la red ni el DOM: reciben lo que devuelve GET support-ticket/{id}/missions.
 */

/** Formateador de fecha y hora argentina, 24 horas (dd/mm/aaaa HH:mm). */
const DATE_TIME_FORMAT = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Texto que se muestra cuando falta un dato. */
const EMPTY_VALUE = '—'

/**
 * Da formato dd/mm/aaaa HH:mm en hora argentina.
 *
 * @param {string|null|undefined} value Fecha ISO 8601.
 * @returns {string} La fecha, o «—» si falta o es inválida.
 */
export function format_mission_date(value) {
  if (!value) return EMPTY_VALUE
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE
  // El formato es-AR separa fecha y hora con coma: se unifica con un espacio.
  return DATE_TIME_FORMAT.format(date).replace(',', '').replace(/\s+/g, ' ')
}

/**
 * Misiones de un tipo, conservando el orden que mandó el servidor.
 *
 * @param {Array|null} missions Lista completa.
 * @param {string} type `bug` o `funcionalidad`.
 * @returns {Array}
 */
export function missions_of_type(missions, type) {
  if (!Array.isArray(missions)) return []
  return missions.filter((mission) => mission && mission.mission_type === type)
}

/**
 * Las dos pestañas del modal con su contador (también en cero).
 *
 * @param {Array|null} missions Lista completa.
 * @returns {Array<{type: string, label: string, total: number}>}
 */
export function mission_tab_counts(missions) {
  return [
    { type: 'bug', label: 'Correctivas' },
    { type: 'funcionalidad', label: 'Funcionalidades' },
  ].map((tab) => ({ ...tab, total: missions_of_type(missions, tab.type).length }))
}

/**
 * Quién desarrolló la misión.
 *
 * @param {string|null} runner `claude_code`, `codex` o null.
 * @returns {string}
 */
export function runner_label(runner) {
  return { claude_code: 'Claude Code', codex: 'Codex' }[runner] || 'Sin registrar'
}

/**
 * Línea de «quién la desarrolla» según el estado; null si no hay nada que decir
 * (misión sin empezar, o en curso sin corredor registrado).
 *
 * @param {Object} mission
 * @returns {string|null}
 */
export function runner_line(mission) {
  const row = mission || {}
  const known = row.runner === 'claude_code' || row.runner === 'codex'
  if (row.status === 'completed') return 'Desarrollada por ' + runner_label(row.runner)
  return known ? 'A cargo de ' + runner_label(row.runner) : null
}

/**
 * Etapas de la misión, en orden, con su fecha ya formateada.
 *
 * @param {Object} mission
 * @returns {Array<{key: string, label: string, text: string}>}
 */
export function mission_stages(mission) {
  const row = mission || {}
  return [
    { key: 'created', label: 'Creada (pendiente)', text: format_mission_date(row.created_at) },
    { key: 'started', label: 'Comenzó el desarrollo', text: format_mission_date(row.started_at) },
    { key: 'finished', label: 'Terminó', text: format_mission_date(row.finished_at) },
  ]
}

/**
 * Qué se hizo en la misión. Nunca usa el pedido original como «hecho».
 *
 * @param {Object} mission
 * @returns {{text: string, label: string, empty: boolean}}
 */
export function done_summary(mission) {
  const done = (mission && mission.done) || {}
  if (!done.text) {
    // Una misión sin terminar no puede decir que «no quedó registrado»: todavía no hay nada que registrar.
    const status = mission && mission.status
    const text = status === 'pending' ? 'Todavía no empezó a desarrollarse'
      : status === 'started' ? 'Está en desarrollo'
        : 'No quedó registrado qué se hizo'
    return { text, label: 'Qué se hizo', empty: true }
  }
  const label = done.source === 'client_notice' ? 'Según el texto para el cliente' : 'Qué se hizo'
  return { text: done.text, label, empty: false }
}

/**
 * Resumen de una entrega a producción (sistema o tienda).
 *
 * @param {Object} delivery
 * @returns {{target_label: string, text: string, installed: boolean}}
 */
export function delivery_summary(delivery) {
  const row = delivery || {}
  const target_label = row.target === 'tienda' ? 'Tienda' : 'Sistema'
  let text = 'Sin datos de producción'
  if (row.status === 'installed') {
    const date = format_mission_date(row.installed_at)
    if (row.installed_at_exact === false) {
      text = 'registrada el ' + date
    } else {
      text = date + (row.version ? ' · versión ' + row.version : '')
    }
    if (row.installed_at_exact === false && row.version) text += ' · versión ' + row.version
  } else if (row.status === 'waiting_release') {
    text = 'Esperando que se publique una versión'
  } else if (row.status === 'pending_install') {
    text = 'Pendiente de instalar' + (row.available_version ? ' (versión ' + row.available_version + ')' : '')
  } else if (row.status === 'closed_manually') {
    text = 'Cerrada a mano' + (row.note ? ': ' + row.note : '')
  } else if (row.status === 'discarded') {
    text = 'Descartada' + (row.note ? ': ' + row.note : '')
  } else if (row.status === 'not_applicable') {
    text = 'No va al sistema del cliente'
  } else if (row.status === 'not_finished') {
    text = 'Todavía no terminó'
  }
  return { target_label, text, installed: row.status === 'installed' }
}

/**
 * Resumen del aviso por mail al dueño. «Enviado» significa que el servidor de
 * correo lo aceptó, no que el dueño lo leyó.
 *
 * @param {Object|null} notice
 * @returns {{sent: boolean, text: string}}
 */
export function notice_summary(notice) {
  const row = notice || {}
  const detail = row.detail ? ': ' + row.detail : ''
  const no = { label: 'No', tone: 'warning' }
  const pending = { label: 'Pendiente', tone: 'neutral' }
  switch (row.status) {
    case 'sent':
      return {
        sent: true,
        badge: { label: 'Sí', tone: 'success' },
        text: 'Enviado' + (row.email ? ' a ' + row.email : '') + (row.sent_at ? ' el ' + format_mission_date(row.sent_at) : ''),
      }
    case 'not_included':
      return { sent: false, badge: no, text: 'Ningún mail de actualización incluyó esta mejora' + detail }
    case 'not_installed':
      return { sent: false, badge: { label: 'Todavía no', tone: 'neutral' }, text: 'Todavía no se le avisó: aún no está instalada' }
    case 'no_email':
      return { sent: false, badge: no, text: 'No se envió: el cliente no tiene casilla de mail' }
    case 'error':
      return { sent: false, badge: no, text: 'No se pudo enviar' + detail }
    case 'pending':
      return { sent: false, badge: pending, text: 'Pendiente de enviar' }
    case 'sending':
      return { sent: false, badge: pending, text: 'Enviándose ahora' }
    case 'no_news':
      return { sent: false, badge: no, text: 'No se envió: no había novedades para contar' }
    case 'skipped':
      return { sent: false, badge: no, text: 'No se envió: se omitió el aviso' }
    case 'not_applicable':
      return { sent: false, badge: null, text: 'No corresponde avisar' }
    default:
      // «unknown» y cualquier estado nuevo: no se sabe, así que no se afirma Sí ni No.
      return { sent: false, badge: null, text: 'Sin datos del aviso' }
  }
}
