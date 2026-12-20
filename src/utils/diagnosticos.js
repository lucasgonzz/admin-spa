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

/** Pestañas del módulo, en el orden en que se muestran (la clave es la que entiende `GET cuestionarios?pestana=`). */
export const PESTANAS_DE_DIAGNOSTICOS = [
  { clave: 'nuevos', texto: 'Nuevos' },
  { clave: 'buenos', texto: 'Buenos' },
  { clave: 'no_sirven', texto: 'No sirven' },
]

/** Aviso cuando se quita o cambia un «Bueno» que Meta ya recibió (la señal enviada no se puede retirar). */
export const AVISO_META_YA_RECIBIO = 'Meta ya recibió la señal: quitar la marca no la retira.'

/** Textos del resultado del aviso a Meta por estado, por si el servidor no manda `meta.mensaje` (los mismos de la API). */
const TEXTOS_DE_META_POR_ESTADO = {
  pendiente: 'Le avisamos a Meta que este lead fue bueno.',
  enviado: 'Le avisamos a Meta que este lead fue bueno.',
  sin_configurar: 'Falta configurar el píxel: se manda cuando esté.',
  ensayo: 'Es un ensayo: no se le avisa a Meta.',
  sin_lead: 'Este diagnóstico no tiene lead: no hay a quién informar a Meta.',
  omitido: 'Meta ya no lo puede atribuir al anuncio: el diagnóstico tiene más de 7 días. Quedó marcado como Bueno, pero no se le avisó a Meta.',
  // `ya_registrado` y `sin_cambios` no llevan respaldo: según el caso Meta puede no haberlo recibido, y lo dice el mensaje de la API.
  error: 'Quedó guardado, pero no se pudo avisar a Meta. Probá de nuevo.',
  sin_canal: 'No se le pudo avisar a Meta: el lead no tiene canal de aviso.',
}

/** Milisegundos en un día (para contar los días que quedan de la ventana de Meta). */
const MILISEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000

/**
 * Arma los parámetros del pedido al listado, sin claves vacías: lo que no se filtra no se manda.
 *
 * @param {Object} filtros Estado de los filtros: `pestana`, `resultado`, `desde`, `hasta`, `q`, `con_reunion` (bool), `incluir_ensayos` (bool).
 * @param {number} pagina  Número de página (1 en adelante).
 * @returns {Object} Parámetros del query string: `page`, `per_page` y, sólo si tienen valor, el resto.
 */
export function armar_parametros(filtros, pagina) {
  /** Filtros recibidos (o vacío si no vino nada). */
  const origen = filtros || {}
  /** Parámetros que siempre van: la página y el tamaño de página. */
  const parametros = { page: pagina, per_page: REGISTROS_POR_PAGINA }

  // La pestaña (Nuevos / Buenos / No sirven) sólo se manda si es una de las tres; sin ella el servidor no filtra por marca.
  if (PESTANAS_DE_DIAGNOSTICOS.some(function (pestana) { return pestana.clave === origen.pestana })) {
    parametros.pestana = origen.pestana
  }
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

/**
 * Pestaña válida: la que viene en la dirección (`?pestana=`) si es una de las tres y, si no, «nuevos».
 *
 * @param {*} valor Lo que haya llegado (texto, lista, undefined...).
 * @returns {string} `nuevos`, `buenos` o `no_sirven`.
 */
export function normalizar_pestana(valor) {
  if (typeof valor === 'string' && PESTANAS_DE_DIAGNOSTICOS.some(function (pestana) { return pestana.clave === valor })) {
    return valor
  }
  return 'nuevos'
}

/**
 * Las tres pestañas con su contador y su cantidad de leads con mensaje sin ver (0 si el listado no lo trae).
 *
 * @param {Object|null|undefined} contadores Bloque `pestanas` del listado: `nuevos`, `buenos`, `no_sirven`.
 * @param {Object|null|undefined} [sin_ver] Bloque `pestanas_sin_ver` del listado (mismas claves); opcional: la API vieja no lo manda.
 * @returns {Array<{clave: string, texto: string, cantidad: number, sin_ver: number}>} Pestañas listas para pintar, en orden.
 */
export function pestanas_con_cantidad(contadores, sin_ver) {
  /** Cifras recibidas (vacías si todavía no llegaron). */
  const cifras = contadores || {}
  /** Cifras de mensajes sin ver (vacías si la API no las manda). */
  const cifras_sin_ver = sin_ver || {}
  return PESTANAS_DE_DIAGNOSTICOS.map(function (pestana) {
    /** Cantidad numérica de la pestaña (0 si falta o no es número). */
    const cantidad = Number(cifras[pestana.clave])
    /** Cantidad sin ver de la pestaña (0 si falta, no es número o es negativa). */
    const cantidad_sin_ver = Number(cifras_sin_ver[pestana.clave])
    /** Pestaña lista para pintar (sin `sin_ver`: se agrega aparte, ver abajo). */
    const item = {
      clave: pestana.clave,
      texto: pestana.texto,
      cantidad: Number.isFinite(cantidad) ? cantidad : 0,
    }
    // `sin_ver` va como propiedad NO enumerable: se lee igual (`item.sin_ver`), pero no altera la forma `{clave, texto, cantidad}`
    // que ya fijan tests anteriores con deepEqual (embudo-propio-marca.test.mjs). Compatibilidad hacia atrás.
    Object.defineProperty(item, 'sin_ver', {
      value: Number.isFinite(cantidad_sin_ver) && cantidad_sin_ver > 0 ? cantidad_sin_ver : 0,
      enumerable: false,
    })
    return item
  })
}

/**
 * Marca vigente de un diagnóstico.
 *
 * @param {{marca: ({valor: string}|null|undefined)}|null|undefined} fila Registro del listado.
 * @returns {string|null} `bueno`, `no_sirve` o null si no tiene marca.
 */
export function valor_de_la_marca(fila) {
  if (!fila || !fila.marca || (fila.marca.valor !== 'bueno' && fila.marca.valor !== 'no_sirve')) {
    return null
  }
  return fila.marca.valor
}

/**
 * Marca que queda al tocar un botón: apretar el que ya está activo la quita; apretar el otro la cambia.
 *
 * @param {string|null} actual Marca vigente (`bueno`, `no_sirve` o null).
 * @param {string} tocada Botón apretado (`bueno` o `no_sirve`).
 * @returns {string|null} Marca a guardar; null quita la marca.
 */
export function marca_al_tocar(actual, tocada) {
  return actual === tocada ? null : tocada
}

/**
 * Texto de una marca.
 *
 * @param {string|null} valor `bueno`, `no_sirve` o null.
 * @returns {string} «Bueno», «No sirve» o '' sin marca.
 */
export function texto_de_la_marca(valor) {
  if (valor === 'bueno') {
    return 'Bueno'
  }
  return valor === 'no_sirve' ? 'No sirve' : ''
}

/**
 * Aviso para cuando Lucas quita o cambia un «Bueno» que Meta ya recibió (la señal ya enviada no se retira).
 *
 * @param {Object|null} fila Registro con `marca` y `meta_lead_bueno` ({estado}).
 * @param {string|null} marca_nueva Marca que va a quedar.
 * @returns {string} El aviso, o '' si no corresponde (no era Bueno, Meta no la recibió o sigue siendo Bueno).
 */
export function aviso_de_meta_al_cambiar_marca(fila, marca_nueva) {
  if (valor_de_la_marca(fila) !== 'bueno' || marca_nueva === 'bueno') {
    return ''
  }
  /** Fila del aviso a Meta (null si no hay). */
  const meta = fila.meta_lead_bueno
  return meta && meta.estado === 'enviado' ? AVISO_META_YA_RECIBIO : ''
}

/** Tiempo (ms) durante el cual el registro devuelto por un PUT gana sobre un GET que todavía no lo refleja (el panel refresca cada 20 s). */
export const MS_PARA_CONSERVAR_EL_REGISTRO = 60000

/**
 * Decide si se sigue mostrando el registro que devolvió el PUT de marca/reunión o se pasa al que llegó del servidor (refresco del
 * panel o recarga de la lista). Se conserva mientras el del servidor no refleje lo mismo (misma marca y misma reunión realizada) y no
 * pasó más de un minuto: así una lectura vieja no borra la marca recién puesta.
 *
 * @param {Object|null} local Registro que devolvió el PUT (null si no hubo cambio acá).
 * @param {Object|null} servidor Registro que llegó del servidor.
 * @param {number} ms_desde_el_cambio Milisegundos desde que se hizo el cambio.
 * @returns {boolean} true si hay que seguir con el registro local.
 */
export function debe_conservar_registro(local, servidor, ms_desde_el_cambio) {
  if (!local || ms_desde_el_cambio > MS_PARA_CONSERVAR_EL_REGISTRO) {
    return false
  }
  if (!servidor) {
    return true
  }
  /** El servidor ya trae la misma marca y la misma reunión realizada. */
  const refleja = valor_de_la_marca(local) === valor_de_la_marca(servidor) && reunion_realizada(local) === reunion_realizada(servidor)
  return !refleja
}

/**
 * Texto de lo que pasó con Meta al marcar Bueno: el que manda el servidor (`meta.mensaje`) tal cual o, sólo si falta, uno por estado.
 *
 * @param {{estado: (string|undefined), mensaje: (string|undefined)}|null|undefined} meta Bloque `meta` de la respuesta.
 * @returns {string} Texto para mostrar, o '' si no hay nada que decir.
 */
export function texto_de_meta(meta) {
  if (!meta) {
    return ''
  }
  if (typeof meta.mensaje === 'string' && meta.mensaje !== '') {
    return meta.mensaje
  }
  return TEXTOS_DE_META_POR_ESTADO[meta.estado] || ''
}

/**
 * Cuánto le queda al diagnóstico para avisarle a Meta que fue bueno (la ventana es de 7 días desde que lo completó).
 * Sólo aplica a los que todavía no tienen marca: con marca ya no hay nada que decidir.
 *
 * @param {{marca: *, meta_lead_bueno_vence_at: (string|null|undefined)}|null} fila Registro del listado.
 * @param {Date} ahora Momento actual (se inyecta para poder testearlo).
 * @returns {string} «Quedan N días para avisarle a Meta», «Queda 1 día…», «Fuera de la ventana de Meta» o '' si no corresponde.
 */
export function texto_de_la_ventana_de_meta(fila, ahora) {
  if (!fila || valor_de_la_marca(fila) !== null || !fila.meta_lead_bueno_vence_at) {
    return ''
  }
  /** Momento en que vence la ventana, en milisegundos. */
  const vence = Date.parse(fila.meta_lead_bueno_vence_at)
  if (!Number.isFinite(vence)) {
    return ''
  }
  /** Días que quedan, redondeados para arriba (a las 2 h del vencimiento todavía «queda 1 día»). */
  const dias = Math.ceil((vence - (ahora || new Date()).getTime()) / MILISEGUNDOS_POR_DIA)
  if (dias <= 0) {
    return 'Fuera de la ventana de Meta'
  }
  return dias === 1 ? 'Queda 1 día para avisarle a Meta' : 'Quedan ' + dias + ' días para avisarle a Meta'
}

/**
 * Dice si Lucas ya marcó que tuvo la reunión con ese diagnóstico.
 *
 * @param {{reunion: ({realizada_at: (string|null)}|null|undefined)}|null|undefined} fila Registro del listado.
 * @returns {boolean}
 */
export function reunion_realizada(fila) {
  return !!(fila && fila.reunion && fila.reunion.realizada_at)
}
