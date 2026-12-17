/**
 * Funciones puras del módulo «Diagnósticos» del admin (misión diagnosticos-admin, 10/12/2026): la lista de
 * todos los que completaron el formulario de comerciocity.com/diagnostico, sean o no calificados.
 * Viven acá, sin Vue, para poder testearlas con `node --test` (ver tests/diagnosticos/diagnosticos.test.mjs).
 * Los datos vienen de `GET cuestionarios` (admin-api, `LeadCuestionarioController::listado`).
 */

/** Cantidad de registros por página que se pide al servidor (el máximo que acepta es 100). */
export const REGISTROS_POR_PAGINA = 25

/** Mínimo de dígitos para considerar que un teléfono sirve para armar el enlace de WhatsApp. */
const MINIMO_DE_DIGITOS_DE_WHATSAPP = 10

/**
 * Arma los parámetros del pedido al listado, sin claves vacías: lo que no se filtra no se manda.
 *
 * @param {Object} filtros Estado de los filtros: `resultado`, `desde`, `hasta`, `q`, `con_reunion` (bool), `incluir_ensayos` (bool).
 * @param {number} pagina  Número de página (1 en adelante).
 * @returns {Object} Parámetros del query string: `page`, `per_page` y, sólo si tienen valor, el resto.
 */
export function armar_parametros(filtros, pagina) {
  /** Filtros recibidos (o vacío si no vino nada). */
  const origen = filtros || {}
  /** Parámetros que siempre van: la página y el tamaño de página. */
  const parametros = { page: pagina, per_page: REGISTROS_POR_PAGINA }

  if (origen.resultado) {
    parametros.resultado = origen.resultado
  }
  if (origen.desde) {
    parametros.desde = origen.desde
  }
  if (origen.hasta) {
    parametros.hasta = origen.hasta
  }
  /** Texto de búsqueda sin espacios en los bordes. */
  const texto = typeof origen.q === 'string' ? origen.q.trim() : ''
  if (texto !== '') {
    parametros.q = texto
  }
  if (origen.con_reunion) {
    parametros.con_reunion = 1
  }
  if (origen.incluir_ensayos) {
    parametros.incluir_ensayos = 1
  }

  return parametros
}

/**
 * Enlace para abrir el chat de WhatsApp con el contacto, sin texto prearmado (lo escribe Lucas).
 *
 * @param {string|null|undefined} telefono Teléfono normalizado (`+5493444622139`) o cualquier texto con dígitos.
 * @returns {string} `https://wa.me/<dígitos>`, o '' si no hay al menos 10 dígitos.
 */
export function enlace_de_whatsapp(telefono) {
  /** Sólo los dígitos del teléfono (wa.me no lleva `+`, espacios ni guiones). */
  const digitos = String(telefono === null || telefono === undefined ? '' : telefono).replace(/\D/g, '')
  if (digitos.length < MINIMO_DE_DIGITOS_DE_WHATSAPP) {
    return ''
  }
  return 'https://wa.me/' + digitos
}

/**
 * Ubicación de la ficha del lead dentro de Leads (la pantalla abre el modal del lead con `?lead_id=N`).
 *
 * @param {{id: number}|null|undefined} lead Bloque `lead` del listado.
 * @returns {{path: string, query: {lead_id: number}}|null} Ubicación para `router-link`, o null si no hay lead.
 */
export function ruta_de_la_ficha(lead) {
  if (!lead || lead.id === null || lead.id === undefined) {
    return null
  }
  return { path: '/leads', query: { lead_id: lead.id } }
}

/**
 * Resume en una línea en qué anda el lead: su estado y, si tiene tarjeta abierta, la columna del tablero.
 *
 * @param {{estado_label: string, etapa: (string|null)}|null|undefined} lead Bloque `lead` del listado.
 * @returns {string} «Sin lead», «<estado>» o «<estado> · <columna>».
 */
export function texto_del_lead(lead) {
  if (!lead) {
    return 'Sin lead'
  }
  /** Estado legible del lead (si el servidor no lo manda, queda vacío y se muestra sólo la columna). */
  const estado = lead.estado_label || ''
  if (lead.etapa) {
    return estado ? estado + ' · ' + lead.etapa : lead.etapa
  }
  return estado
}

/**
 * Las cinco tarjetas del resumen, en orden, con su cantidad (0 si el resumen no la trae).
 *
 * @param {Object|null|undefined} resumen Bloque `resumen` del listado: `total`, `calificado`, `tibio`, `descalificado`, `con_reunion`.
 * @returns {Array<{clave: string, texto: string, cantidad: number}>} Tarjetas listas para pintar.
 */
export function tarjetas_del_resumen(resumen) {
  /** Cifras del resumen (vacías si todavía no llegó). */
  const cifras = resumen || {}
  /** Claves y textos de las tarjetas, en el orden en que se muestran. */
  const definiciones = [
    { clave: 'total', texto: 'Todos' },
    { clave: 'calificado', texto: 'Calificados' },
    { clave: 'tibio', texto: 'Tibios' },
    { clave: 'descalificado', texto: 'Descalificados' },
    { clave: 'con_reunion', texto: 'Con reunión' },
  ]
  return definiciones.map(function (definicion) {
    /** Cantidad numérica de la tarjeta (0 si falta o no es un número). */
    const cantidad = Number(cifras[definicion.clave])
    return { clave: definicion.clave, texto: definicion.texto, cantidad: Number.isFinite(cantidad) ? cantidad : 0 }
  })
}

/**
 * Extrae el motivo legible de una respuesta 422 del listado (`{errores: {campo: [mensaje]}}`).
 * `resolve_error_message` de utils/axios.js sólo lee `errors`/`message`, por eso este caso se resuelve acá.
 *
 * @param {Object} falla Error de axios (o cualquier cosa lanzada por el pedido).
 * @returns {string|null} Primer mensaje de `errores`, o null si no es un 422 con errores legibles.
 */
export function mensaje_de_error_del_listado(falla) {
  /** Respuesta HTTP del error, si la hubo. */
  const respuesta = falla && falla.response
  if (!respuesta || respuesta.status !== 422 || !respuesta.data || !respuesta.data.errores) {
    return null
  }
  /** Mapa campo → mensaje(s). */
  const errores = respuesta.data.errores
  if (typeof errores !== 'object') {
    return null
  }
  /** Claves en el orden en que las mandó el servidor. */
  const campos = Object.keys(errores)
  for (let i = 0; i < campos.length; i++) {
    /** Valor del campo: un string o una lista de strings. */
    const valor = errores[campos[i]]
    /** Primer texto no vacío de ese campo. */
    const texto = Array.isArray(valor) ? valor.find(function (item) { return typeof item === 'string' && item !== '' }) : valor
    if (typeof texto === 'string' && texto !== '') {
      return texto
    }
  }
  return null
}

/**
 * Texto de la confirmación antes de eliminar un diagnóstico: nombra al contacto y avisa qué pasa (deja de aparecer,
 * se cancelan los envíos pendientes por WhatsApp y el lead del CRM no se borra).
 *
 * @param {{contacto: ({nombre: string, negocio: string}|undefined)}} fila Registro del listado.
 * @returns {string}
 */
export function texto_de_confirmacion_de_eliminar(fila) {
  /** Contacto del registro (vacío si no viene). */
  const contacto = (fila && fila.contacto) || {}
  /** Nombre y negocio sin vacíos. */
  const nombre = contacto.nombre || ''
  const negocio = contacto.negocio || ''
  /** A quién se refiere el texto: «nombre (negocio)», uno solo o «este contacto». */
  let quien = 'este contacto'
  if (nombre && negocio) {
    quien = nombre + ' (' + negocio + ')'
  } else if (nombre || negocio) {
    quien = nombre || negocio
  }
  return '¿Eliminar el diagnóstico de ' + quien + '? Deja de aparecer en la lista y se cancelan sus envíos pendientes por WhatsApp. El lead del CRM no se borra.'
}
