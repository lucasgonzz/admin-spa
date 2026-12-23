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

/** Estados de la grabación de la videollamada en los que el bot sigue en curso (el panel se refresca solo). */
const ESTADOS_DE_GRABACION_EN_CURSO = ['programado', 'en_la_llamada', 'procesando']

/** Hosts de videollamada que acepta la API para mandar el bot (Zoom admite subdominios, como `us02web.zoom.us`). */
const HOSTS_DE_VIDEOLLAMADA = ['meet.google.com', 'zoom.us', 'teams.microsoft.com', 'teams.live.com']

/**
 * Texto, en palabras de todos los días, de en qué está la grabación de la videollamada (misión diagnostico-embudo-propio, U4).
 *
 * @param {{estado: string, error: (string|null|undefined)}|null|undefined} grabacion Grabación como la presenta la API.
 * @returns {string} El texto; '' si no hay grabación o el estado no se conoce (nunca un error).
 */
export function texto_del_estado_de_la_grabacion(grabacion) {
  if (!grabacion) {
    return ''
  }
  if (grabacion.estado === 'programado') {
    // Con hora de entrada (reunión futura) dice para cuándo; sin ella entra ya.
    /** Día/mes y hora de Argentina de la entrada del bot ('' si no hay hora). */
    const entrada = fecha_corta_de_argentina(grabacion.join_at)
    return entrada ? 'Bot programado: entra a la videollamada el ' + entrada.replace(' ', ' a las ') + '.' : 'Bot enviado: está por entrar a la videollamada.'
  }
  if (grabacion.estado === 'cancelado') {
    return 'Bot cancelado.'
  }
  if (grabacion.estado === 'en_la_llamada') {
    return 'El bot está en la videollamada. Si espera en la sala, admitilo.'
  }
  if (grabacion.estado === 'procesando') {
    return 'La reunión terminó: se está transcribiendo y resumiendo.'
  }
  if (grabacion.estado === 'lista') {
    return 'Transcripción lista.'
  }
  if (grabacion.estado === 'error') {
    return 'No se pudo grabar: ' + (grabacion.error ? grabacion.error : 'sin detalle.')
  }
  return ''
}

/**
 * Si la grabación sigue en curso (el bot no terminó ni falló): mientras sea true el panel vuelve a pedirla cada 20 s.
 *
 * @param {{estado: string}|null|undefined} grabacion Grabación como la presenta la API.
 * @returns {boolean}
 */
export function grabacion_en_curso(grabacion) {
  return !!grabacion && ESTADOS_DE_GRABACION_EN_CURSO.indexOf(grabacion.estado) !== -1
}

/**
 * La grabación más nueva de un diagnóstico (la de mayor id).
 *
 * @param {{grabaciones: (Array|undefined)}|null|undefined} cuestionario Registro del diagnóstico (con `grabaciones`).
 * @returns {Object|null} La grabación, o null si no hay ninguna.
 */
export function ultima_grabacion(cuestionario) {
  /** Lista de grabaciones del registro (vacía si no trae). */
  const lista = cuestionario && Array.isArray(cuestionario.grabaciones) ? cuestionario.grabaciones : []
  /** La más nueva encontrada hasta ahora. */
  let ultima = null
  lista.forEach(function (grabacion) {
    if (ultima === null || Number(grabacion.id) > Number(ultima.id)) {
      ultima = grabacion
    }
  })
  return ultima
}

/**
 * Si un link sirve para mandar el bot: https y un host de Google Meet, Zoom o Teams (el host entero, no un dominio que sólo empieza igual).
 *
 * @param {string|null|undefined} link Link escrito o guardado.
 * @returns {boolean}
 */
export function link_de_la_videollamada_valido(link) {
  /** Link sin espacios. */
  const texto = String(link || '').trim()
  /** Partes del link (null si no es una URL). */
  let url = null
  try {
    url = new URL(texto)
  } catch (error) {
    return false
  }
  if (url.protocol !== 'https:') {
    return false
  }
  /** Host en minúsculas. */
  const host = url.hostname.toLowerCase()
  return HOSTS_DE_VIDEOLLAMADA.indexOf(host) !== -1 || host.slice(-8) === '.zoom.us'
}

/**
 * Cuerpo del `POST cuestionarios/{id}/grabaciones`: vacío si la reunión ya tiene link y no se pegó otro (la API usa el de la reunión); con el link
 * pegado si sirve. No arma nada si no hay ningún link que sirva.
 *
 * @param {{reunion: ({meet_url: (string|null)}|null)}|null|undefined} cuestionario Registro del diagnóstico.
 * @param {string|null|undefined} pegado Link que pegó Lucas ('' si no pegó ninguno).
 * @param {boolean} [ahora] true para «Mandar ahora»: suma `ahora: true` y el bot entra ya.
 * @returns {Object|null} `{}`, `{meet_url}` (con `ahora: true` si corresponde); null si falta un link o el que se pegó no sirve (el formulario pide corregirlo).
 */
export function armar_cuerpo_del_bot(cuestionario, pegado, ahora) {
  if (!cuestionario) {
    return null
  }
  /** Link pegado, recortado. */
  const link_pegado = String(pegado || '').trim()
  /** Cuerpo base: con el link pegado si sirve; vacío si se usa el de la reunión; null si no hay ninguno que sirva. */
  let cuerpo = null
  if (link_pegado !== '') {
    cuerpo = link_de_la_videollamada_valido(link_pegado) ? { meet_url: link_pegado } : null
  } else {
    /** Link que ya tiene la reunión del diagnóstico. */
    const link_de_la_reunion = cuestionario.reunion && cuestionario.reunion.meet_url ? cuestionario.reunion.meet_url : ''
    cuerpo = link_de_la_videollamada_valido(link_de_la_reunion) ? {} : null
  }
  // «Mandar ahora»: el bot entra ya aunque la reunión sea futura.
  if (cuerpo !== null && ahora) {
    cuerpo.ahora = true
  }
  return cuerpo
}

/**
 * La grabación lista para `CallSummaryPanel`: la transcripción (el panel la muestra plegada) y, en las grabaciones viejas, el resumen que se armaba
 * antes. Las nuevas vienen con `resumen` null.
 *
 * @param {{resumen: (Object|null), transcripcion: (string|null)}|null|undefined} grabacion Grabación como la presenta la API.
 * @returns {Object|null} Objeto para el panel; null si no hay ni resumen ni transcripción.
 */
export function resumen_con_transcripcion(grabacion) {
  if (!grabacion) {
    return null
  }
  /** Resumen viejo de la IA (vacío si no hay). */
  const resumen = grabacion.resumen && typeof grabacion.resumen === 'object' ? Object.assign({}, grabacion.resumen) : {}
  if (grabacion.transcripcion) {
    resumen.transcripcion_completa = grabacion.transcripcion
  }
  return Object.keys(resumen).length ? resumen : null
}

/** Minutos de margen: si la reunión empieza dentro de menos que esto, el bot entra ya en vez de programarse (igual que en la API). */
const MINUTOS_PARA_PROGRAMAR = 10

/**
 * Día/mes y hora de una fecha de la API en hora de Argentina, sin el año («23/12 15:00»).
 *
 * @param {string|null|undefined} valor Fecha de la API (ISO con zona).
 * @returns {string} El texto; '' si no hay fecha o no se puede leer.
 */
export function fecha_corta_de_argentina(valor) {
  /** Texto `DD/MM/AAAA HH:mm` en hora argentina ('' si no se puede leer). */
  const texto = valor ? formatear_fecha_argentina(valor) : ''
  /** Partes del texto anterior. */
  const partes = /^(\d{2})\/(\d{2})\/\d{4} (\d{2}:\d{2})$/.exec(texto)
  return partes ? partes[1] + '/' + partes[2] + ' ' + partes[3] : ''
}

/**
 * Texto del botón que programa el bot para la hora de la reunión («Programar para la reunión (23/12 15:00)»).
 *
 * @param {{inicio: (string|null)}|null|undefined} reunion Bloque `reunion` del registro.
 * @returns {string} El texto; sin la fecha entre paréntesis si la reunión no tiene inicio.
 */
export function texto_del_boton_de_programar(reunion) {
  /** Fecha corta de la reunión ('' si no hay). */
  const fecha = reunion ? fecha_corta_de_argentina(reunion.inicio) : ''
  return fecha ? 'Programar para la reunión (' + fecha + ')' : 'Programar para la reunión'
}

/**
 * Si la reunión empieza dentro de más de 10 minutos (entonces el bot se puede programar para su hora).
 *
 * @param {{inicio: (string|null)}|null|undefined} reunion Bloque `reunion` del registro.
 * @param {number} ahora_en_ms Momento actual en milisegundos (se recibe para poder testearlo).
 * @returns {boolean}
 */
export function reunion_es_futura(reunion, ahora_en_ms) {
  /** Momento de la reunión en milisegundos (NaN si no hay o no se lee). */
  const inicio = reunion && reunion.inicio ? Date.parse(reunion.inicio) : NaN
  return !isNaN(inicio) && inicio > ahora_en_ms + MINUTOS_PARA_PROGRAMAR * 60000
}

/**
 * Qué botones del bot se ofrecen según la reunión y la última grabación:
 *  - `programar` y `mandar_ahora`: la reunión es futura y tiene un link que sirve (el bot puede entrar a su hora o ya);
 *  - `enviar`: el botón de siempre cuando no hay nada que programar;
 *  - `cancelar`: hay un bot programado que todavía no entró;
 *  - `sacar`: el bot ya está en la videollamada;
 *  - con la grabación procesando, o con un bot que entra ya y todavía no confirmó, no se manda otro (la API respondería 409).
 *
 * @param {{reunion: (Object|null)}|null|undefined} cuestionario Registro del diagnóstico.
 * @param {{estado: string, join_at: (string|null|undefined)}|null|undefined} grabacion Última grabación (null si nunca se mandó el bot).
 * @param {number} ahora_en_ms Momento actual en milisegundos.
 * @returns {{programar: boolean, mandar_ahora: boolean, enviar: boolean, cancelar: boolean, sacar: boolean}}
 */
export function acciones_del_bot(cuestionario, grabacion, ahora_en_ms) {
  /** Bloque de la reunión del registro. */
  const reunion = cuestionario ? cuestionario.reunion : null
  /** La reunión es futura y tiene un link de videollamada que sirve: se puede programar. */
  const se_puede_programar = reunion_es_futura(reunion, ahora_en_ms) && link_de_la_videollamada_valido(reunion ? reunion.meet_url : '')
  /** Estado de la última grabación ('' si no hay). */
  const estado = grabacion ? grabacion.estado : ''

  if (estado === 'en_la_llamada') {
    return { programar: false, mandar_ahora: false, enviar: false, cancelar: false, sacar: true }
  }
  if (estado === 'procesando') {
    return { programar: false, mandar_ahora: false, enviar: false, cancelar: false, sacar: false }
  }
  if (estado === 'programado') {
    // Con hora de entrada se lo puede reemplazar; sin ella el bot entra ya y sólo se lo puede cancelar.
    if (!grabacion.join_at) {
      return { programar: false, mandar_ahora: false, enviar: false, cancelar: true, sacar: false }
    }
    return { programar: se_puede_programar, mandar_ahora: se_puede_programar, enviar: !se_puede_programar, cancelar: true, sacar: false }
  }
  return { programar: se_puede_programar, mandar_ahora: se_puede_programar, enviar: !se_puede_programar, cancelar: false, sacar: false }
}

/**
 * El aviso de la grabación que trae la respuesta de editar la fecha de la reunión («Se canceló el bot programado: mandalo de nuevo para la fecha nueva.»).
 *
 * @param {{aviso_grabacion: (string|null|undefined)}|null|undefined} respuesta Cuerpo de la respuesta del PUT.
 * @returns {string} El aviso, o '' si no hay nada que avisar.
 */
export function texto_del_aviso_de_la_grabacion(respuesta) {
  return respuesta && respuesta.aviso_grabacion ? String(respuesta.aviso_grabacion) : ''
}
