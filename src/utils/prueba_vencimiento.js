/**
 * Lógica pura del vencimiento de la prueba gratuita y del link del sistema del lead (misión ficha-lead-prueba).
 *
 * La usan el editor de días/fecha, el componente del link, la sección «Prueba gratuita» de la ficha del tablero y la
 * solapa «Prueba». Sin dependencias del navegador ni de Vue: los tests la ejercitan con `node --test`.
 *
 * Las cuentas de fechas se hacen siempre sobre días «AAAA-MM-DD» con `Date.UTC` (nunca con la zona horaria del
 * navegador): el backend manda los días ya calculados en hora de Argentina.
 */

/** Cantidad de milisegundos de un día calendario (en UTC no hay cambios de horario). */
const MS_POR_DIA = 24 * 60 * 60 * 1000

/** Largo máximo del link del sistema (columna string(255) del backend). */
const LARGO_MAXIMO_LINK = 255

/** Mensaje cuando el link no es una dirección web completa (idéntico al del backend). */
const MENSAJE_LINK_ESQUEMA = 'El link tiene que ser una dirección web completa que empiece con http:// o https://.'

/** Mensaje cuando el link supera el largo máximo (idéntico al del backend). */
const MENSAJE_LINK_LARGO = 'El link puede tener hasta 255 caracteres.'

/**
 * Pasa un día «AAAA-MM-DD» a milisegundos UTC a medianoche.
 *
 * @param {string} dia Día con formato AAAA-MM-DD.
 * @returns {number|null} Milisegundos UTC, o null si el texto no es un día real.
 */
function dia_a_ms(dia) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dia || ''))
  if (!partes) {
    return null
  }
  const anio = Number(partes[1])
  const mes = Number(partes[2])
  const numero_dia = Number(partes[3])
  const ms = Date.UTC(anio, mes - 1, numero_dia)
  const control = new Date(ms)
  // Descarta fechas imposibles como 2026-02-31 (Date las "corrige" al mes siguiente).
  if (control.getUTCFullYear() !== anio || control.getUTCMonth() !== mes - 1 || control.getUTCDate() !== numero_dia) {
    return null
  }
  return ms
}

/**
 * Pasa milisegundos UTC a un día «AAAA-MM-DD».
 *
 * @param {number} ms Milisegundos UTC.
 * @returns {string} Día con formato AAAA-MM-DD.
 */
function ms_a_dia(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

/**
 * Suma días calendario a un día.
 *
 * @param {string} dia Día base AAAA-MM-DD.
 * @param {number} cantidad Días a sumar (puede ser negativo).
 * @returns {string|null} Día resultante AAAA-MM-DD, o null si el día base no es válido.
 */
export function sumar_dias(dia, cantidad) {
  const ms = dia_a_ms(dia)
  if (ms === null) {
    return null
  }
  return ms_a_dia(ms + Number(cantidad) * MS_POR_DIA)
}

/**
 * Cuenta los días calendario entre dos días.
 *
 * @param {string} desde Día inicial AAAA-MM-DD.
 * @param {string} hasta Día final AAAA-MM-DD.
 * @returns {number|null} Días entre uno y otro (negativo si hasta < desde), o null si alguno no es válido.
 */
export function dias_entre(desde, hasta) {
  const ms_desde = dia_a_ms(desde)
  const ms_hasta = dia_a_ms(hasta)
  if (ms_desde === null || ms_hasta === null) {
    return null
  }
  return Math.round((ms_hasta - ms_desde) / MS_POR_DIA)
}

/**
 * Formatea un día para mostrarlo.
 *
 * @param {string} dia Día AAAA-MM-DD.
 * @returns {string} Día como DD/MM/AAAA (o un guion largo si no hay día válido).
 */
export function fecha_legible(dia) {
  if (dia_a_ms(dia) === null) {
    return '—'
  }
  const partes = String(dia).split('-')
  return partes[2] + '/' + partes[1] + '/' + partes[0]
}

/**
 * Valida la fecha de fin elegida contra el rango que manda el backend.
 *
 * @param {Object} prueba Prueba del contrato (usa vence_el_minimo y vence_el_maximo).
 * @param {string} dia Fecha de fin elegida AAAA-MM-DD.
 * @param {string} [hoy] Día de hoy AAAA-MM-DD; si no viene, nunca se marca `ya_paso`.
 * @returns {{ok: boolean, dias: (number|null), mensaje: (string|null), ya_paso: boolean}}
 */
export function validar_fecha_de_fin(prueba, dia, hoy) {
  const minimo = prueba ? prueba.vence_el_minimo : null
  const maximo = prueba ? prueba.vence_el_maximo : null
  const mensaje_rango = 'La fecha de fin tiene que estar entre el ' + fecha_legible(minimo) + ' y el ' + fecha_legible(maximo) + '.'
  const ms_dia = dia_a_ms(dia)
  if (ms_dia === null || dia_a_ms(minimo) === null || dia_a_ms(maximo) === null) {
    return { ok: false, dias: null, mensaje: mensaje_rango, ya_paso: false }
  }
  if (ms_dia < dia_a_ms(minimo) || ms_dia > dia_a_ms(maximo)) {
    return { ok: false, dias: null, mensaje: mensaje_rango, ya_paso: false }
  }
  const ya_paso = dia_a_ms(hoy) !== null && ms_dia < dia_a_ms(hoy)
  return { ok: true, dias: dias_entre(prueba.inicio_el, dia), mensaje: null, ya_paso: ya_paso }
}

/**
 * Valida el link del sistema del lead con las mismas reglas que el backend.
 *
 * @param {*} texto Texto escrito por el usuario.
 * @returns {{ok: boolean, valor: (string|null), mensaje: (string|null)}} `valor` es el link normalizado
 *          (con trim) o null si hay que borrarlo.
 */
export function validar_link(texto) {
  const valor = texto === null || texto === undefined ? '' : String(texto).trim()
  if (valor === '') {
    return { ok: true, valor: null, mensaje: null }
  }
  if (valor.length > LARGO_MAXIMO_LINK) {
    return { ok: false, valor: null, mensaje: MENSAJE_LINK_LARGO }
  }
  let url = null
  try {
    url = new URL(valor)
  } catch (error) {
    return { ok: false, valor: null, mensaje: MENSAJE_LINK_ESQUEMA }
  }
  const esquema_valido = url.protocol === 'http:' || url.protocol === 'https:'
  if (!esquema_valido || !url.hostname || !/^https?:\/\/[^/?#\s]+/i.test(valor)) {
    return { ok: false, valor: null, mensaje: MENSAJE_LINK_ESQUEMA }
  }
  return { ok: true, valor: valor, mensaje: null }
}

/**
 * Indica si se puede cargar el link del sistema (sólo si el lead está haciendo la prueba).
 *
 * @param {Object|null} prueba Respuesta de GET lead/{id}/prueba.
 * @returns {boolean}
 */
export function puede_cargar_link(prueba) {
  return !!(prueba && prueba.haciendo_prueba)
}

/**
 * Indica si se pueden editar los días y la fecha de fin.
 *
 * @param {Object|null} prueba Respuesta de GET lead/{id}/prueba.
 * @param {boolean} solo_leads true si el usuario tiene el perfil «Sólo Leads» (sólo ve el vencimiento).
 * @returns {boolean}
 */
export function puede_editar_vencimiento(prueba, solo_leads) {
  if (solo_leads || !prueba || !prueba.en_prueba) {
    return false
  }
  return prueba.estado !== 'prueba_borrada'
}

/**
 * Indica si la ficha del tablero debe mostrar la sección «Prueba gratuita».
 *
 * @param {Object|null} prueba Respuesta de GET lead/{id}/prueba.
 * @returns {boolean} true si hay prueba, si el lead está haciéndola o si ya tiene un link cargado.
 */
export function mostrar_en_ficha(prueba) {
  if (!prueba) {
    return false
  }
  return !!(prueba.en_prueba || prueba.haciendo_prueba || prueba.installed_system_url)
}

/**
 * Devuelve el link que se muestra primero: el cargado a mano gana sobre el de la instancia de prueba.
 *
 * @param {Object|null} prueba Respuesta de GET lead/{id}/prueba.
 * @returns {string|null} El link principal o null si no hay ninguno.
 */
export function link_principal(prueba) {
  if (!prueba) {
    return null
  }
  return prueba.installed_system_url || prueba.url || null
}
