/**
 * Lógica pura de las conversaciones de WhatsApp de la ficha de una oportunidad (misión wa-conversaciones-lead).
 *
 * Trabaja con las respuestas de `GET pipeline-opportunities/{id}/conversaciones` (resumen por canal) y
 * `GET pipeline-opportunities/{id}/conversaciones/{canal}` (mensajes normalizados). Sin dependencias del
 * navegador ni de Vue: la ficha y el panel lateral sólo pintan lo que devuelven estas funciones y los tests
 * las ejercitan con `node --test`.
 */

/** Canales reales, en el orden en que los devuelve la API. */
export const CHANNELS = ['lead', 'soporte', 'personal']

/** Etiqueta completa de cada canal (botones y pestañas). */
const CHANNEL_LABELS = {
  lead: 'Agente de leads',
  soporte: 'Soporte',
  personal: 'Mi WhatsApp (622139)',
  todo: 'Todo junto',
}

/** Chip corto del canal que se muestra en cada burbuja de «Todo junto». */
const CHANNEL_CHIPS = {
  lead: 'Leads',
  soporte: 'Soporte',
  personal: 'Mi WhatsApp',
}

/**
 * Etiqueta completa de un canal.
 *
 * @param {string} canal `lead`, `soporte`, `personal` o `todo`.
 * @returns {string} Etiqueta para botón o pestaña ('' si el canal no se conoce).
 */
export function channel_label(canal) {
  return CHANNEL_LABELS[canal] || ''
}

/**
 * Chip corto de un canal real para las burbujas de «Todo junto».
 *
 * @param {string} canal `lead`, `soporte` o `personal`.
 * @returns {string} Texto corto ('' si el canal no se conoce).
 */
export function channel_chip(canal) {
  return CHANNEL_CHIPS[canal] || ''
}

/**
 * Texto de la fecha relativa del último mensaje de un canal.
 *
 * @param {string|null} ultimo_at Fecha ISO 8601 del último mensaje (null si no hay).
 * @param {Date} [now] Momento de referencia (para los tests); por defecto, ahora.
 * @returns {string} «sin mensajes», «recién», «hace 5 min», «hace 3 h», «ayer», «hace 3 días» o la fecha dd/mm/aaaa.
 */
export function relative_last(ultimo_at, now) {
  if (!ultimo_at) {
    return 'sin mensajes'
  }
  const reference = now instanceof Date ? now : new Date()
  const last = new Date(ultimo_at)
  if (isNaN(last.getTime())) {
    return 'sin mensajes'
  }
  const minutes = Math.floor((reference.getTime() - last.getTime()) / 60000)
  if (minutes < 1) {
    return 'recién'
  }
  if (minutes < 60) {
    return 'hace ' + minutes + ' min'
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return 'hace ' + hours + ' h'
  }
  if (hours < 48) {
    return 'ayer'
  }
  const days = Math.floor(hours / 24)
  if (days < 30) {
    return 'hace ' + days + ' días'
  }
  return last.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/**
 * URL de la que el panel lateral pide los mensajes (misión diagnostico-whatsapp-auto, CA33).
 *
 * Por defecto es la del panel del lead de la ficha de oportunidad (`/pipeline-opportunities/<id>/conversaciones/<canal>`).
 * Si quien monta el panel trae su propia fuente (`fuente_url`, p. ej. la conversación de un diagnóstico), se usa esa tal cual:
 * así el panel sirve para otros módulos sin cambiar el comportamiento de la ficha.
 *
 * @param {{opportunity_id: (number|string|null), canal: string, fuente_url: (string|null|undefined)}} datos Datos del panel.
 * @returns {string} URL relativa a la API del admin.
 */
export function url_del_panel(datos) {
  // Datos recibidos (vacío si no vino nada).
  const origen = datos || {}
  if (typeof origen.fuente_url === 'string' && origen.fuente_url !== '') {
    return origen.fuente_url
  }
  return '/pipeline-opportunities/' + origen.opportunity_id + '/conversaciones/' + origen.canal
}

/**
 * Indica si algún canal del resumen tiene mensajes.
 *
 * @param {Object|null} resumen Respuesta de `GET .../conversaciones`.
 * @returns {boolean}
 */
export function has_any_message(resumen) {
  const canales = resumen && Array.isArray(resumen.canales) ? resumen.canales : []
  return canales.some(function (c) {
    return c && Number(c.cantidad) > 0
  })
}

/**
 * Arma los cuatro botones de la ficha (un canal cada uno + «Todo junto») a partir del resumen.
 *
 * Un canal sin mensajes queda deshabilitado con «sin mensajes». «Todo junto» queda habilitado si hay mensajes
 * en al menos un canal (con uno solo igual se habilita, como pide el plan).
 *
 * @param {Object|null} resumen Respuesta de `GET .../conversaciones`.
 * @param {Date} [now] Momento de referencia para la fecha relativa.
 * @returns {Array<{canal: string, label: string, cantidad: number, disabled: boolean, ultimo: string}>}
 */
export function build_channel_buttons(resumen, now) {
  const canales = resumen && Array.isArray(resumen.canales) ? resumen.canales : []
  const buttons = []
  // Último mensaje más nuevo entre todos los canales, para el botón «Todo junto».
  let ultimo_global = null
  let total = 0

  CHANNELS.forEach(function (canal) {
    const info = canales.find(function (c) {
      return c && c.canal === canal
    })
    const cantidad = info ? Number(info.cantidad) || 0 : 0
    const ultimo_at = info && cantidad > 0 ? info.ultimo_at : null
    total += cantidad
    if (ultimo_at && (!ultimo_global || new Date(ultimo_at).getTime() > new Date(ultimo_global).getTime())) {
      ultimo_global = ultimo_at
    }
    buttons.push({
      canal: canal,
      label: channel_label(canal),
      cantidad: cantidad,
      disabled: cantidad <= 0,
      ultimo: relative_last(ultimo_at, now),
    })
  })

  buttons.push({
    canal: 'todo',
    label: channel_label('todo'),
    cantidad: total,
    disabled: total <= 0,
    ultimo: relative_last(ultimo_global, now),
  })
  return buttons
}

/**
 * Nombre a mostrar del autor de un mensaje.
 *
 * @param {Object} mensaje Mensaje normalizado (`autor`, `autor_nombre`).
 * @returns {string} Nombre o rol; '' si el autor no se reconoce.
 */
export function author_label(mensaje) {
  const autor = mensaje ? mensaje.autor : ''
  const nombre = mensaje && mensaje.autor_nombre ? mensaje.autor_nombre : ''
  if (autor === 'contacto') {
    return nombre || 'Contacto'
  }
  if (autor === 'martin') {
    return 'Martín'
  }
  if (autor === 'setter') {
    return nombre || 'Setter'
  }
  if (autor === 'soporte') {
    return nombre || 'Soporte'
  }
  if (autor === 'lucas') {
    return 'Lucas'
  }
  return ''
}

/**
 * Tipo de adjunto que hay que pintar en una burbuja.
 *
 * @param {Object} mensaje Mensaje normalizado (`tipo`, `media`).
 * @returns {string} `none` (sólo texto), `audio`, `image`, `document`, `video` o `unavailable` (el mensaje
 * debería tener adjunto pero la API no pudo armar la URL).
 */
export function media_kind(mensaje) {
  const tipo = mensaje ? mensaje.tipo : ''
  const con_adjunto = tipo === 'audio' || tipo === 'image' || tipo === 'sticker' || tipo === 'document' || tipo === 'video'
  if (!con_adjunto) {
    return 'none'
  }
  if (!mensaje.media || !mensaje.media.url) {
    return 'unavailable'
  }
  if (tipo === 'sticker') {
    return 'image'
  }
  return tipo
}

/**
 * Indica si la burbuja debe rotular el texto como transcripción de un audio.
 *
 * @param {Object} mensaje Mensaje normalizado (`tipo`, `transcripcion`, `texto`).
 * @returns {boolean}
 */
export function shows_transcription(mensaje) {
  return !!(mensaje && mensaje.tipo === 'audio' && mensaje.transcripcion === true && mensaje.texto)
}

/**
 * Antepone la página anterior a los mensajes ya cargados sin repetir ninguno (por `id`).
 *
 * No muta los arreglos recibidos. Ambos vienen en orden ascendente, así que el resultado también.
 *
 * @param {Array<Object>|null} actuales Mensajes ya cargados.
 * @param {Array<Object>|null} anteriores Página anterior devuelta con `antes_de`.
 * @returns {Array<Object>} Mensajes sin duplicados: primero los anteriores, después los actuales.
 */
export function merge_older_page(actuales, anteriores) {
  const current_list = Array.isArray(actuales) ? actuales : []
  const older_list = Array.isArray(anteriores) ? anteriores : []
  // Ids ya vistos; los actuales mandan sobre los de la página anterior.
  const seen = {}
  const result = []
  current_list.forEach(function (m) {
    seen[m.id] = true
  })
  older_list.forEach(function (m) {
    if (!seen[m.id]) {
      seen[m.id] = true
      result.push(m)
    }
  })
  return result.concat(current_list)
}

/**
 * Indica si se puede pedir una página más vieja.
 *
 * @param {Object|null} pagina Última respuesta de `GET .../conversaciones/{canal}` (`hay_mas`, `antes_de`).
 * @returns {boolean}
 */
export function can_load_older(pagina) {
  return !!(pagina && pagina.hay_mas === true && pagina.antes_de)
}

/**
 * Copia los mensajes mapeando `enviado_at` a `created_at`, que es lo que lee el mixin de divisores de día.
 *
 * @param {Array<Object>} mensajes Mensajes normalizados.
 * @returns {Array<Object>} Copias con `created_at`.
 */
export function to_divider_messages(mensajes) {
  return (Array.isArray(mensajes) ? mensajes : []).map(function (m) {
    return Object.assign({}, m, { created_at: m.enviado_at })
  })
}

/**
 * Enlace del encabezado del panel hacia la herramienta de origen de la conversación.
 *
 * @param {string} canal Canal abierto.
 * @param {Object|null} resumen Respuesta de `GET .../conversaciones` (de ahí salen `lead_id` y `ticket_id`).
 * @returns {{texto: string, route: Object}|null} null si el canal no tiene herramienta propia (personal, todo).
 */
export function header_link(canal, resumen) {
  const canales = resumen && Array.isArray(resumen.canales) ? resumen.canales : []
  const info = canales.find(function (c) {
    return c && c.canal === canal
  })
  if (canal === 'lead' && info && info.lead_id) {
    return { texto: 'Abrir en Leads', route: { name: 'leads', query: { lead_id: info.lead_id } } }
  }
  if (canal === 'soporte' && info && info.ticket_id) {
    return { texto: 'Abrir ticket', route: { name: 'support_ticket_conversation', params: { ticket_id: info.ticket_id } } }
  }
  return null
}
