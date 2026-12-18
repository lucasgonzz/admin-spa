/**
 * Funciones puras de la tarjeta «Diagnóstico web» de la ficha del lead (misión formulario-calificacion-leads).
 * Viven acá, sin Vue, para poder testearlas con `node --test` (ver tests/lead/cuestionario-lead.test.mjs).
 * Los datos vienen de `GET lead/{id}/cuestionarios` (contrato C5).
 */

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
