/**
 * Funciones puras de los videos y las transcripciones de las videollamadas (misión videollamada-grabar-video).
 * Viven acá, sin Vue, para poder testearlas con `node --test` (ver tests/lead/videos-de-videollamada.test.mjs).
 * Los datos vienen de `GET lead/{id}/videollamada-videos` y `GET cuestionarios/{id}/videollamada-videos`.
 */

/** Estados del video en los que el servidor todavía lo está guardando (la lista se refresca sola). */
const ESTADOS_EN_CAMINO = ['pendiente', 'descargando']

/**
 * Texto, en palabras de todos los días, de en qué está un video. Un video listo no dice nada: se ve por sus botones.
 *
 * @param {{estado: string, error: (string|null|undefined), se_reintenta: (boolean|undefined)}|null|undefined} video Video de la API.
 * @returns {string} El texto; '' si está listo o no se conoce el estado.
 */
export function texto_del_estado_del_video(video) {
  if (!video) {
    return ''
  }
  if (video.estado === 'esperando') {
    return 'Se guarda cuando termine la videollamada'
  }
  if (ESTADOS_EN_CAMINO.indexOf(video.estado) !== -1) {
    return 'Guardando el video…'
  }
  /** Motivo que manda la API. */
  const motivo = video.error ? String(video.error) : 'sin detalle'
  if (video.estado === 'error') {
    if (!video.se_reintenta) {
      return 'No se pudo guardar el video: ' + motivo
    }
    // El motivo puede traer su punto final: no se duplica antes de la frase siguiente.
    return 'No se pudo guardar el video: ' + motivo.replace(/\.+$/, '') + '. Se vuelve a intentar solo'
  }
  if (video.estado === 'sin_video') {
    return 'El bot no grabó video: ' + motivo
  }
  return ''
}

/**
 * Tamaño del archivo en palabras («300 MB», «1,2 GB»).
 *
 * @param {number|null|undefined} bytes Tamaño en bytes.
 * @returns {string} '' si no hay dato.
 */
export function tamano_legible(bytes) {
  /** Tamaño como número. */
  const numero = Number(bytes)
  if (!bytes || isNaN(numero) || numero <= 0) {
    return ''
  }
  if (numero >= 1024 * 1024 * 1024) {
    return (numero / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',') + ' GB'
  }
  if (numero >= 1024 * 1024) {
    return Math.round(numero / (1024 * 1024)) + ' MB'
  }
  return Math.max(1, Math.round(numero / 1024)) + ' KB'
}

/**
 * Duración en palabras («45 min», «1 h 5 min», «40 s»).
 *
 * @param {number|null|undefined} segundos Duración en segundos.
 * @returns {string} '' si no hay dato.
 */
export function duracion_legible(segundos) {
  /** Duración como número. */
  const numero = Number(segundos)
  if (!segundos || isNaN(numero) || numero <= 0) {
    return ''
  }
  if (numero < 60) {
    return Math.round(numero) + ' s'
  }
  /** Minutos totales. */
  const minutos = Math.round(numero / 60)
  if (minutos < 60) {
    return minutos + ' min'
  }
  return Math.floor(minutos / 60) + ' h ' + (minutos % 60) + ' min'
}

/**
 * Si hay algún video que se esté guardando (entonces conviene volver a pedir la lista).
 *
 * @param {Array<{estado: string}>|null|undefined} videos Videos de la API.
 * @returns {boolean}
 */
export function hay_que_refrescar(videos) {
  return Array.isArray(videos) && videos.some(function (video) {
    return ESTADOS_EN_CAMINO.indexOf(video.estado) !== -1
  })
}

/**
 * Transcripciones a listar: saca las de las llamadas que la pantalla ya muestra arriba, para no repetirlas.
 *
 * @param {Array<{origen: string, id: number}>|null|undefined} transcripciones Lista de la API.
 * @param {number|Array<number>|null|undefined} omitir_llamada_id Id (o ids) de las `lead_calls` que ya se ven.
 * @returns {Array<{origen: string, id: number}>}
 */
export function transcripciones_para_mostrar(transcripciones, omitir_llamada_id) {
  if (!Array.isArray(transcripciones)) {
    return []
  }
  /** Ids a omitir, como números (vacío si no hay ninguno). */
  const omitidas = [].concat(omitir_llamada_id || []).map(Number)
  return transcripciones.filter(function (item) {
    return !(item.origen === 'llamada' && omitidas.indexOf(Number(item.id)) !== -1)
  })
}

/**
 * Ids de las llamadas cuya transcripción ya se lee en el bloque «Videollamada» de la ficha de la oportunidad: la última (si trae
 * `transcript`) y la de `previous_summary`, cuando su resumen guarda la transcripción adentro. Si el resumen viejo no la trae,
 * no se omite: la lista es el único lugar donde se puede leer.
 *
 * @param {{id: number, transcript: (string|null), previous_summary: (Object|null)}|null|undefined} call Bloque `call` de la ficha.
 * @returns {number[]}
 */
export function llamadas_ya_mostradas(call) {
  /** Ids encontrados. */
  const ids = []
  if (call && call.transcript) {
    ids.push(call.id)
  }
  /** Llamada anterior que la ficha muestra con su resumen. */
  const anterior = call ? call.previous_summary : null
  if (anterior && anterior.call_summary && anterior.call_summary.transcripcion_completa) {
    ids.push(anterior.id)
  }
  return ids
}

/**
 * Si el objeto que recibe el panel de la llamada no trae más que la transcripción (no hay resumen que encabezar).
 *
 * @param {Object|null|undefined} resumen Objeto que recibe `CallSummaryPanel`.
 * @returns {boolean}
 */
export function es_solo_transcripcion(resumen) {
  if (!resumen || typeof resumen !== 'object' || !resumen.transcripcion_completa) {
    return false
  }
  return Object.keys(resumen).every(function (clave) {
    return clave === 'transcripcion_completa'
  })
}
