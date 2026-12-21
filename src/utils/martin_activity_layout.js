/**
 * Ubicación y agrupado de las atenciones de Martín en la conversación (misión martin-vacios-verificacion).
 *
 * Módulo PURO: no importa nada (ni `vue` ni `@/utils/axios`), así se puede probar con `node --test`.
 * Contiene la ubicación cronológica de cada atención junto a los mensajes, el formato de sus
 * fechas y cómo se pliegan en una sola línea las revisiones vacías consecutivas
 * («9 revisiones sin cambios, 14:17 a 16:19»). `martin_activity.js` re-exporta lo que ya se importaba de allí.
 */

/** Margen para ubicar la tarjeta bajo un mensaje que salió apenas después de cerrar la atención. */
const MARGEN_DESPUES_MS = 5 * 60 * 1000

/** Margen antes de `desde` (relojes del monitor y del admin no son idénticos). */
const MARGEN_ANTES_MS = 60 * 1000

/** Tipos de acción que sólo miran o planifican: no cambian nada en el sistema. */
const KINDS_DE_SOLO_LECTURA = ['consulta', 'lectura', 'plan']

/* Reloj de 24 horas explícito: con el formato corto de es-AR el navegador mezclaba «4:12 p. m.» y «04:21 p. m.». */
const FECHA = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Argentina/Buenos_Aires',
})

const HORA = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Argentina/Buenos_Aires',
})

/**
 * Fecha y hora corta (es-AR, hora de Argentina).
 *
 * @param {string|null} valor
 * @returns {string}
 */
export function fecha_corta(valor) {
  const fecha = valor ? new Date(valor) : null
  return fecha && !isNaN(fecha.getTime()) ? FECHA.format(fecha) : '—'
}

/**
 * Hora sola (es-AR, hora de Argentina).
 *
 * @param {string|null} valor
 * @returns {string}
 */
export function hora_corta(valor) {
  const fecha = valor ? new Date(valor) : null
  return fecha && !isNaN(fecha.getTime()) ? HORA.format(fecha) : ''
}

/**
 * «11/11/26, 14:02 a 14:20» de una atención (sin la segunda hora si es una sola acción).
 *
 * @param {Object} atencion
 * @returns {string}
 */
export function rango_de_atencion(atencion) {
  const desde = fecha_corta(atencion && atencion.desde)
  const hasta = hora_corta(atencion && atencion.hasta)
  if (!hasta || hasta === hora_corta(atencion && atencion.desde)) {
    return desde
  }
  return desde + ' a ' + hasta
}

/**
 * Milisegundos de una fecha, o NaN.
 *
 * @param {string|null} valor
 * @returns {number}
 */
function ms(valor) {
  return valor ? new Date(valor).getTime() : NaN
}

/**
 * Ubica cada atención en la conversación: bajo el último mensaje del soporte enviado dentro de su
 * rango (`desde` a `hasta`, con margen), o al pie si no hay ninguno.
 *
 * @param {Array<Object>} atenciones Atenciones (la más nueva primero).
 * @param {Array<Object>} mensajes Mensajes del hilo en orden.
 * @returns {{por_mensaje: Object<string, Array<Object>>, al_pie: Array<Object>}}
 */
export function ubicar_atenciones(atenciones, mensajes) {
  const por_mensaje = {}
  const al_pie = []
  const candidatos = (mensajes || []).filter(function (mensaje) {
    return mensaje && mensaje.id != null && mensaje.sender_type === 'admin' && !mensaje.is_ai_suggestion_draft && !isNaN(ms(mensaje.created_at))
  })
  /* De la más vieja a la más nueva: si dos caen bajo el mismo mensaje, quedan en orden. */
  const ordenadas = (atenciones || []).slice().reverse()
  ordenadas.forEach(function (atencion) {
    const desde = ms(atencion.desde)
    const hasta = isNaN(ms(atencion.hasta)) ? desde : ms(atencion.hasta)
    let elegido = null
    if (!isNaN(desde)) {
      for (let i = candidatos.length - 1; i >= 0; i--) {
        const t = ms(candidatos[i].created_at)
        if (t >= desde - MARGEN_ANTES_MS && t <= hasta + MARGEN_DESPUES_MS) {
          elegido = candidatos[i]
          break
        }
      }
    }
    if (elegido) {
      const clave = String(elegido.id)
      if (!por_mensaje[clave]) {
        por_mensaje[clave] = []
      }
      por_mensaje[clave].push(atencion)
    } else {
      al_pie.push(atencion)
    }
  })
  return { por_mensaje: por_mensaje, al_pie: al_pie }
}

/**
 * true si la atención no cambió nada: sin envíos ni escrituras, y todas sus acciones son lecturas,
 * consultas, planes (que salieron bien), la constancia «sin-respuesta» o el rechazo de una
 * lectura/consulta/plan. Cualquier otra acción (envío, escritura, registro de ficha, titular o notas,
 * error de envío o de registro, tipo desconocido) hace que NO sea vacía y nunca se agrupe.
 *
 * `registro:sin-respuesta` cuenta como vacía porque es la constancia de «no hice nada».
 *
 * @param {Object} atencion Atención tal como la devuelve `GET support-ticket/{id}/martin-activity`.
 * @returns {boolean}
 */
export function is_empty_attention(atencion) {
  if (!atencion) {
    return false
  }
  /* Los contadores del resumen mandan: un envío o una escritura nunca es una revisión sin cambios. */
  const resumen = atencion.resumen || {}
  if (Number(resumen.envios || 0) !== 0 || Number(resumen.escrituras || 0) !== 0) {
    return false
  }
  const acciones = Array.isArray(atencion.acciones) ? atencion.acciones : []
  return acciones.every(function (accion) {
    if (!accion) {
      return false
    }
    const salio_bien = accion.ok !== false && accion.ok !== 0
    if (KINDS_DE_SOLO_LECTURA.indexOf(accion.kind) !== -1) {
      return salio_bien
    }
    if (accion.kind === 'registro') {
      /* Sólo la constancia «sin-respuesta» y sólo si se registró (ok verdadero). */
      return accion.command === 'sin-respuesta' && salio_bien && !!accion.ok
    }
    if (accion.kind === 'error') {
      /* Una lectura, consulta o plan rechazado no cambió nada; un error de envío o registro sí importa. */
      const tipo = accion.detail && typeof accion.detail === 'object' ? accion.detail.tipo : null
      return KINDS_DE_SOLO_LECTURA.indexOf(tipo) !== -1
    }
    return false
  })
}

/**
 * Objetivo normalizado para comparar: sin espacios de más, en minúsculas; null o '' son «sin objetivo».
 *
 * @param {Object} atencion
 * @returns {string}
 */
function normalized_objective(atencion) {
  const texto = atencion && atencion.objetivo != null ? String(atencion.objetivo) : ''
  return texto.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Pliega las atenciones vacías consecutivas del mismo origen y objetivo que cayeron en el mismo lugar.
 * «Consecutivas» se mide en la lista global (cronológica): cualquier atención que no cumpla —aunque
 * esté en otro lugar— corta el grupo. Un grupo de una sola queda como tarjeta común.
 *
 * @param {{por_mensaje: Object<string, Array<Object>>, al_pie: Array<Object>}} ubicacion Resultado de `ubicar_atenciones`.
 * @param {Array<Object>} atenciones Lista de la API (la más nueva primero), la misma que se ubicó.
 * @returns {{por_mensaje: Object<string, Array<Object>>, al_pie: Array<Object>}} Lo mismo, con items
 *   `{type: 'attention', key, attention}` o
 *   `{type: 'empty_group', key, attentions, count, objective, origin, since, until}`.
 */
export function group_empty_attentions(ubicacion, atenciones) {
  const resultado = { por_mensaje: {}, al_pie: [] }
  const ubicadas = ubicacion || { por_mensaje: {}, al_pie: [] }

  /* Lugar de cada atención por run_id: 'mensaje:<id>' o 'pie'. */
  const lugar_de = {}
  Object.keys(ubicadas.por_mensaje || {}).forEach(function (clave) {
    ubicadas.por_mensaje[clave].forEach(function (atencion) {
      lugar_de[atencion.run_id] = 'mensaje:' + clave
    })
  })
  ;(ubicadas.al_pie || []).forEach(function (atencion) {
    lugar_de[atencion.run_id] = 'pie'
  })

  /* Orden cronológico (la API manda la más nueva primero); las que no se ubicaron no entran. */
  const cronologicas = (atenciones || []).slice().reverse().filter(function (atencion) {
    return atencion && lugar_de[atencion.run_id] !== undefined
  })

  /* Tandas de atenciones adyacentes que comparten lugar, origen y objetivo y son todas vacías. */
  const tandas = []
  let abierta = null
  cronologicas.forEach(function (atencion) {
    const lugar = lugar_de[atencion.run_id]
    const origen = atencion.origen || null
    const objetivo = normalized_objective(atencion)
    const vacia = is_empty_attention(atencion)
    if (vacia && abierta && abierta.lugar === lugar && abierta.origen === origen && abierta.objetivo === objetivo) {
      abierta.atenciones.push(atencion)
      return
    }
    const tanda = { lugar: lugar, origen: origen, objetivo: objetivo, atenciones: [atencion] }
    tandas.push(tanda)
    /* Una atención que no es vacía cierra la tanda: nada se le pega después. */
    abierta = vacia ? tanda : null
  })

  /* Cada tanda se vuelve un item (grupo o tarjeta) en su lugar, conservando el orden cronológico. */
  tandas.forEach(function (tanda) {
    let items = []
    if (tanda.atenciones.length > 1) {
      const primera = tanda.atenciones[0]
      const ultima = tanda.atenciones[tanda.atenciones.length - 1]
      items.push({
        type: 'empty_group',
        key: 'martin-grupo-' + primera.run_id,
        attentions: tanda.atenciones,
        count: tanda.atenciones.length,
        objective: primera.objetivo || '',
        origin: primera.origen || null,
        since: primera.desde,
        until: ultima.hasta || ultima.desde,
      })
    } else {
      items = tanda.atenciones.map(function (atencion) {
        return { type: 'attention', key: 'martin-' + atencion.run_id, attention: atencion }
      })
    }
    if (tanda.lugar === 'pie') {
      resultado.al_pie = resultado.al_pie.concat(items)
    } else {
      const clave = tanda.lugar.slice('mensaje:'.length)
      resultado.por_mensaje[clave] = (resultado.por_mensaje[clave] || []).concat(items)
    }
  })
  return resultado
}

/**
 * Fecha del cierre de una atención; si falta, usa la fecha de inicio disponible.
 *
 * @param {Object} attention Atención de Martín.
 * @returns {string|undefined}
 */
function attention_date(attention) {
  if (!isNaN(ms(attention.hasta))) {
    return attention.hasta
  }
  return !isNaN(ms(attention.desde)) ? attention.desde : undefined
}

/**
 * Día local de una fecha, con el mismo criterio que el divisor de mensajes de la conversación.
 *
 * @param {string|undefined} date Fecha del evento.
 * @returns {string|null}
 */
function local_day(date) {
  return isNaN(ms(date)) ? null : new Date(date).toDateString()
}

/**
 * Mezcla mensajes y recorridos por hora de cierre, y pliega revisiones vacías consecutivas
 * solo dentro de un mismo día y sin mensajes intermedios.
 *
 * Cada item lleva created_at para reutilizar el divisor de fechas del hilo. La fecha efectiva
 * de los mensajes respeta el orden del store (confirmados por id, pendientes en FIFO), incluso
 * si se cruzan los relojes. Ante un empate los mensajes preceden a los recorridos. Las fechas
 * desconocidas quedan al final; los recorridos siempre conservan su fecha real de cierre.
 *
 * @param {Array<Object>} messages Mensajes del hilo.
 * @param {Array<Object>} attentions Atenciones de Martín.
 * @returns {Array<Object>} Items de mensaje, atención y grupo ordenados de antiguos a recientes.
 */
export function chronological_timeline(messages, attentions) {
  /* Última fecha efectiva conocida de los mensajes en el orden del buzón de soporte. */
  let last_message_date
  /* Primero van los mensajes para resolver empates de hora a su favor mediante el orden estable. */
  const entries = (messages || []).map(function (message, index) {
    /* Clave estable para mensajes confirmados y pendientes del operador. */
    const key = message.id != null ? 'm-' + message.id : message._client_pending ? 'p-' + message._client_pending : 'x-' + index
    /* Un reloj atrasado no debe mover un mensaje por delante del anterior. Solo ajustamos su
       posición en la línea de tiempo, sin alterar la fecha que muestra el propio mensaje. */
    const message_time = ms(message.created_at)
    if (!isNaN(message_time) && (!last_message_date || message_time >= ms(last_message_date))) {
      last_message_date = message.created_at
    }
    return {
      type: 'message',
      key: key,
      message: message,
      created_at: isNaN(message_time) ? undefined : last_message_date,
    }
  })

  /* La lista de atenciones viene de la más reciente a la más antigua. */
  ;(attentions || []).slice().reverse().forEach(function (attention) {
    entries.push({
      type: 'attention',
      key: 'martin-' + attention.run_id,
      attention: attention,
      created_at: attention_date(attention),
    })
  })

  /* Fechas desconocidas al final, sin asignarles una hora ficticia. */
  entries.sort(function (first, second) {
    const first_time = ms(first.created_at)
    const second_time = ms(second.created_at)
    return (isNaN(first_time) ? Infinity : first_time) - (isNaN(second_time) ? Infinity : second_time)
  })

  /* El resultado contiene los mensajes y las tandas cerradas de atenciones. */
  const timeline = []
  /* Atenciones consecutivas de un mismo día aún pendientes de agrupar. */
  let pending = []

  /**
   * Cierra una tanda mediante las reglas de agrupado existentes. La fecha del grupo es la
   * fecha de cierre de su última atención, siempre dentro del día de la tanda.
   *
   * @returns {void}
   */
  function flush_pending() {
    if (!pending.length) {
      return
    }
    /* El agrupador previo recibe las atenciones de más reciente a más antigua. */
    const grouped = group_empty_attentions({ por_mensaje: {}, al_pie: pending }, pending.slice().reverse()).al_pie
    grouped.forEach(function (item) {
      /* Fecha final del item, también cuando el último cierre no tiene hasta válido. */
      const last_attention = item.type === 'attention' ? item.attention : item.attentions[item.attentions.length - 1]
      const created_at = attention_date(last_attention)
      timeline.push(Object.assign({}, item, { created_at: created_at }, item.type === 'empty_group' ? { until: created_at } : {}))
    })
    pending = []
  }

  entries.forEach(function (entry) {
    /* Una atención de día desconocido o que cruza la medianoche conserva su tarjeta individual. */
    const day = local_day(entry.created_at)
    if (entry.type === 'message' || !day || local_day(entry.attention.desde) !== day) {
      flush_pending()
      timeline.push(entry)
      return
    }
    /* Una fecha distinta interrumpe el agrupado aunque no haya mensajes aún. */
    if (pending.length && local_day(attention_date(pending[0])) !== day) {
      flush_pending()
    }
    pending.push(entry.attention)
  })
  flush_pending()
  return timeline
}

/**
 * Rótulo de una línea plegada: «9 revisiones sin cambios» y «02/12/26, 14:17 a 16:19» (con las dos
 * fechas completas si el grupo cruza la medianoche).
 *
 * @param {{count: number, since: string, until: string}} grupo Item `empty_group`.
 * @returns {{title: string, range: string}}
 */
export function empty_group_label(grupo) {
  const desde = fecha_corta(grupo && grupo.since)
  const hasta = fecha_corta(grupo && grupo.until)
  /* «dd/mm/aa» es lo que va antes de la coma: si coincide, es el mismo día y alcanza con la hora final. */
  const mismo_dia = desde.split(',')[0] === hasta.split(',')[0]
  return {
    title: (grupo ? grupo.count : 0) + ' revisiones sin cambios',
    range: desde + ' a ' + (mismo_dia ? hora_corta(grupo && grupo.until) : hasta),
  }
}
