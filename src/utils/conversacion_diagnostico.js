/**
 * Funciones puras del panel «Ver conversación de WhatsApp» del módulo Diagnósticos (misión diagnostico-whatsapp-auto,
 * 13/12/2026, SPA-1). Viven acá, sin Vue ni acceso al navegador, para testearlas con `node --test`
 * (ver tests/diagnosticos/conversacion.test.mjs).
 *
 * Los datos vienen de `GET cuestionarios` (marcas por fila) y de `GET cuestionarios/{id}/conversacion` (ventana de 24 h,
 * worker y envíos por WhatsApp Web); el contrato está en `.mision/PLAN.md` (MC-2, C1). Todo campo que falte en la
 * respuesta (la API puede llegar a producción después o antes que el SPA) tiene un valor por defecto acá.
 */

import { formatear_fecha_argentina } from './fecha_argentina.js'

/** Máximo de burbujas que acepta el contrato en un mismo envío. */
export const MAXIMO_DE_BURBUJAS = 6

/**
 * Textos fijos de la etiqueta de cada uno de los 11 estados de un envío por WhatsApp Web (los de `programado` y el
 * resto con hora se arman aparte). El estado `programado` no está acá porque lleva la hora.
 */
const ETIQUETAS_DEL_ENVIO = {
  reclamado: 'Enviándose ahora por WhatsApp Web',
  enviado: 'Enviado por WhatsApp Web',
  no_tiene_whatsapp: 'Ese número no tiene WhatsApp',
  fallo: 'Falló el envío: mandalo vos',
  incierto: 'No sabemos si salió: revisá el chat antes de reenviar',
  vencido: 'No salió a tiempo: mandalo vos',
  cancelado: 'Cancelado',
  omitido_ya_contactado: 'No se mandó: ya le habías escrito',
  omitido_ya_escribio: 'No se mandó: el lead escribió primero',
  omitido_duplicado: 'No se mandó: ya había un envío igual',
}

/**
 * Parte lo escrito en burbujas: una línea en blanco separa un mensaje de otro, un salto simple queda dentro del mismo.
 *
 * @param {string|null|undefined} texto Texto del compositor o de la sugerencia.
 * @returns {string[]} Burbujas recortadas, sin vacías y como máximo MAXIMO_DE_BURBUJAS; [] si no hay texto.
 */
export function separar_burbujas(texto) {
  if (typeof texto !== 'string') {
    return []
  }
  /** Trozos separados por una o más líneas en blanco (las líneas con sólo espacios cuentan como en blanco). */
  const trozos = texto.split(/\n\s*\n/)
  /** Burbujas ya recortadas y sin vacías. */
  const burbujas = []
  trozos.forEach(function (trozo) {
    const limpio = trozo.trim()
    if (limpio !== '') {
      burbujas.push(limpio)
    }
  })
  return burbujas.slice(0, MAXIMO_DE_BURBUJAS)
}

/**
 * Indica si lo escrito tiene más burbujas que las que acepta un envío (`separar_burbujas` se queda con las primeras
 * MAXIMO_DE_BURBUJAS y descarta el resto en silencio, por eso el panel avisa antes de mandar).
 *
 * @param {string|null|undefined} texto Texto del compositor o de la sugerencia.
 * @returns {boolean} true si hay más de MAXIMO_DE_BURBUJAS bloques separados por línea en blanco.
 */
export function hay_burbujas_de_mas(texto) {
  if (typeof texto !== 'string') {
    return false
  }
  /** Bloques no vacíos separados por líneas en blanco. */
  const bloques = texto.split(/\n\s*\n/).filter(function (trozo) {
    return trozo.trim() !== ''
  })
  return bloques.length > MAXIMO_DE_BURBUJAS
}

/**
 * Identificador de una operación de envío (`op` del contrato, `^[A-Za-z0-9._:-]{8,80}$`). El servidor lo usa para que
 * un reintento del mismo envío no salga dos veces.
 *
 * @returns {string} Un `op` nuevo: prefijo, instante en base 36 y 12 caracteres aleatorios.
 */
export function nuevo_op() {
  /** Caracteres aleatorios: del generador seguro del navegador (o de Node) si existe, y si no de Math.random. */
  let azar = ''
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    /** Seis bytes = doce caracteres hexadecimales. */
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(6))
    bytes.forEach(function (byte) {
      azar += (byte < 16 ? '0' : '') + byte.toString(16)
    })
  } else {
    for (let i = 0; i < 12; i++) {
      azar += Math.floor(Math.random() * 16).toString(16)
    }
  }
  return 'adm-' + Date.now().toString(36) + '-' + azar
}

/**
 * Decide el `op` de un envío: si es el reintento del mismo texto reusa el anterior (el servidor lo reconoce y no manda dos
 * veces) y si el texto cambió genera uno nuevo.
 *
 * @param {{op: string, burbujas: string[]}|null|undefined} intento_anterior Último intento que no terminó bien.
 * @param {string[]} burbujas Burbujas que se van a enviar ahora.
 * @returns {string} El `op` a mandar.
 */
export function op_para_reintento(intento_anterior, burbujas) {
  if (!intento_anterior || typeof intento_anterior.op !== 'string' || !Array.isArray(intento_anterior.burbujas)) {
    return nuevo_op()
  }
  /** Burbujas del intento previo. */
  const previas = intento_anterior.burbujas
  /** true si hay las mismas burbujas, en el mismo orden y con el mismo texto. */
  const iguales = Array.isArray(burbujas) && previas.length === burbujas.length && previas.every(function (texto, indice) {
    return texto === burbujas[indice]
  })
  return iguales ? intento_anterior.op : nuevo_op()
}

/**
 * Hora (HH:MM) en hora argentina de una fecha de la API.
 *
 * @param {string|null|undefined} valor Fecha ISO 8601 con zona.
 * @returns {string} «14:37», o '' si no se puede leer.
 */
function hora_argentina(valor) {
  /** `DD/MM/YYYY HH:mm` o vacío. */
  const completa = formatear_fecha_argentina(valor)
  return completa.length >= 16 ? completa.slice(11, 16) : ''
}

/**
 * Texto del estado de un envío por WhatsApp Web, para la tarjeta del hilo.
 *
 * @param {{estado: string, programado_para: (string|null)}|null|undefined} envio Objeto `Envio` del contrato C1.
 * @returns {string} Texto propio de cada uno de los 11 estados; para uno desconocido, «Estado desconocido».
 */
export function etiqueta_del_envio(envio) {
  /** Estado del envío (vacío si no vino objeto). */
  const estado = envio && typeof envio.estado === 'string' ? envio.estado : ''
  if (estado === 'programado') {
    /** Hora a la que está programado, si vino. */
    const hora = hora_argentina(envio.programado_para)
    return hora ? 'Programado para las ' + hora : 'Programado'
  }
  return ETIQUETAS_DEL_ENVIO[estado] || 'Estado desconocido'
}

/** Texto cuando el envío encolado sale enseguida (o la API vieja no manda la hora). */
const TEXTO_DE_ENCOLADO_INMEDIATO = 'Quedó en la cola de WhatsApp Web: sale en unos minutos.'

/** Cuánto tiene que faltar (en milisegundos) para que el aviso diga la hora en vez de «en unos minutos»: 2 minutos. */
const MARGEN_DE_ENCOLADO_MS = 2 * 60 * 1000

/**
 * Texto que se muestra al encolar un mensaje por WhatsApp Web (respuesta 202). Fuera de la franja 08:30–21:30 la API
 * programa el envío para la próxima apertura, y el aviso tiene que decir a qué hora sale en vez de prometer «unos minutos».
 *
 * @param {{programado_para: (string|null)}|null|undefined} envio Objeto `Envio` del 202 (puede faltar con la API vieja).
 * @param {Date|number} ahora Instante actual (se inyecta para poder testearlo).
 * @returns {string} «…sale a partir de las 08:30[ de mañana | del DD/MM].» si `programado_para` es más de 2 minutos futuro;
 *   si no, «…sale en unos minutos.».
 */
export function texto_de_encolado(envio, ahora) {
  /** Fecha programada tal como vino (o vacío). */
  const programado = envio && typeof envio.programado_para === 'string' ? envio.programado_para : ''
  /** `DD/MM/YYYY HH:mm` en hora argentina de la programación (vacío si no se puede leer). */
  const programado_ar = formatear_fecha_argentina(programado)
  /** Instante actual en milisegundos. */
  const ahora_ms = ahora instanceof Date ? ahora.getTime() : Number(ahora)
  if (programado_ar === '' || programado_ar.length < 16 || Number.isNaN(ahora_ms)) {
    return TEXTO_DE_ENCOLADO_INMEDIATO
  }
  // Con zona (la API manda ISO con offset) Date lo interpreta bien; sin zona se toma como hora argentina.
  /** Instante programado en milisegundos. */
  const programado_ms = /(Z|[+-]\d{2}:?\d{2})$/.test(programado.trim())
    ? new Date(programado.trim().replace(' ', 'T')).getTime()
    : new Date(programado.trim().replace(' ', 'T') + '-03:00').getTime()
  if (Number.isNaN(programado_ms) || programado_ms - ahora_ms <= MARGEN_DE_ENCOLADO_MS) {
    return TEXTO_DE_ENCOLADO_INMEDIATO
  }
  /** `DD/MM/YYYY HH:mm` de «ahora» en hora argentina. */
  const ahora_ar = formatear_fecha_argentina(new Date(ahora_ms).toISOString())
  /** Hora de salida. */
  const hora = programado_ar.slice(11, 16)
  /** Día de hoy y día de salida (DD/MM/YYYY). */
  const dia_programado = programado_ar.slice(0, 10)
  if (dia_programado === ahora_ar.slice(0, 10)) {
    return 'Quedó en la cola de WhatsApp Web: sale a partir de las ' + hora + '.'
  }
  /** Mañana en hora argentina: se suma un día al día de hoy argentino. */
  const manana = formatear_fecha_argentina(new Date(ahora_ms + 24 * 60 * 60 * 1000).toISOString()).slice(0, 10)
  return 'Quedó en la cola de WhatsApp Web: sale a partir de las ' + hora +
    (dia_programado === manana ? ' de mañana.' : ' del ' + dia_programado.slice(0, 5) + '.')
}

/**
 * Por dónde sale un mensaje de Lucas según la ventana de 24 h de WhatsApp: con la ventana abierta por la API de WhatsApp
 * (`cloud_api`) y con la ventana cerrada por la cola de WhatsApp Web (`whatsapp_web`), que depende de que el worker esté vivo.
 *
 * @param {{abierta: boolean, vence_at: (string|null)}|null|undefined} ventana Ventana de 24 h del contrato C1.
 * @param {{activo: boolean, ultimo_latido_at: (string|null)}|null|undefined} worker Estado del worker de WhatsApp Web.
 * @returns {{canal: string, texto: string}} Canal y la línea que se muestra arriba del compositor.
 */
export function canal_de_envio(ventana, worker) {
  if (ventana && ventana.abierta === true) {
    /** Hora de cierre de la ventana (vacía si la API no la mandó). */
    const hasta = hora_argentina(ventana.vence_at)
    return { canal: 'cloud_api', texto: 'Sale por WhatsApp, ventana abierta' + (hasta ? ' hasta ' + hasta : '') }
  }
  /** Texto base del canal de la cola. */
  let texto = 'Ventana cerrada: sale por WhatsApp Web'
  // Sólo se avisa con `activo === false` explícito: si la API vieja no manda el bloque `worker`, no se inventa un aviso.
  if (worker && worker.activo === false) {
    /** Último latido en hora argentina (`DD/MM/YYYY HH:mm`) o vacío si nunca hubo. */
    const latido = formatear_fecha_argentina(worker.ultimo_latido_at)
    texto += latido
      ? '. WhatsApp Web sin conexión desde ' + latido.slice(0, 5) + ' ' + latido.slice(11, 16)
      : '. WhatsApp Web sin conexión: todavía no se conectó nunca'
  }
  return { canal: 'whatsapp_web', texto: texto }
}

/**
 * Indica si se puede grabar un audio: sólo la API de WhatsApp manda audios, y eso exige la ventana de 24 h abierta.
 *
 * @param {{abierta: boolean}|null|undefined} ventana Ventana de 24 h del contrato C1.
 * @returns {boolean}
 */
export function puede_grabar_audio(ventana) {
  return !!(ventana && ventana.abierta === true)
}

/**
 * Indica si la tarjeta de un envío tiene que ofrecer «Enviar estos mensajes»: la API marca con `reenviable` los envíos que
 * no salieron (o que no sabemos si salieron) y que se pueden mandar por orden de Lucas. La API vieja no manda el campo.
 *
 * @param {{reenviable: (boolean|undefined)}|null|undefined} envio Objeto `Envio` del contrato C1.
 * @returns {boolean} true sólo si `reenviable` es exactamente true.
 */
export function puede_reenviar(envio) {
  return !!(envio && envio.reenviable === true)
}

/** Lo que se confirma antes de reenviar en los estados cuyo texto no depende de la charla ni de cuántos salieron. */
const CONFIRMACIONES_DE_REENVIO = {
  omitido_ya_contactado: 'Ya le habías escrito a este lead. ¿Enviarle igual estos mensajes?',
  omitido_ya_escribio: 'El lead ya te escribió. ¿Enviarle igual estos mensajes?',
  omitido_duplicado: 'Ya había un envío igual para este teléfono. ¿Enviar igual estos mensajes?',
  cancelado: 'Este envío se canceló. ¿Enviar igual estos mensajes?',
}

/**
 * Qué hay que confirmar antes de mandar a mano los mensajes de una tarjeta. El click manda WhatsApp de verdad, así que se
 * pregunta siempre que se pueda duplicar o contradecir algo: un `incierto` (no se sabe si ya le llegaron), un omitido o
 * cancelado (se decidió no mandarlo) o un chat que ya tiene mensajes.
 *
 * @param {{estado: string, burbujas: string[], burbujas_enviadas: (number|undefined)}|null|undefined} envio Objeto `Envio`.
 * @param {boolean} hay_charla true si la conversación del lead ya tiene algún mensaje.
 * @returns {string} Texto para `window.confirm`, o '' si se puede mandar sin preguntar.
 */
export function texto_de_confirmacion_de_reenvio(envio, hay_charla) {
  /** Estado del envío (vacío si no vino). */
  const estado = envio && typeof envio.estado === 'string' ? envio.estado : ''
  if (estado === 'incierto') {
    /** Cuántas burbujas tiene el envío y cuántas llegó a escribir el worker. */
    const total = Array.isArray(envio.burbujas) ? envio.burbujas.length : 0
    const salieron = Number(envio.burbujas_enviadas) || 0
    // A medias se sabe cuántas salieron: se avisa que se mandan TODAS de nuevo (mandar sólo el resto no es seguro,
    // porque no se sabe si la siguiente también salió).
    if (salieron > 0 && salieron < total) {
      return 'Ya salieron ' + salieron + ' de ' + total + ' mensajes. Si seguís, se mandan los ' + total + ' de nuevo. ¿Enviarlos igual?'
    }
    return 'No sabemos si estos mensajes ya le llegaron: revisá el chat antes. Si seguís, se mandan de nuevo. ¿Enviarlos igual?'
  }
  if (CONFIRMACIONES_DE_REENVIO[estado]) {
    return CONFIRMACIONES_DE_REENVIO[estado]
  }
  // `no_tiene_whatsapp`, `fallo` y `vencido`: no salió nada, sólo se pregunta si ya se habló con el lead por otro lado.
  return hay_charla ? 'Ya hay mensajes en este chat. ¿Enviarle igual estos mensajes?' : ''
}

/**
 * Marcas que se muestran en la lista de Diagnósticos junto al badge Ensayo.
 *
 * Además de las dos marcas de la respuesta del lead, avisa del estado del primer contacto automático: «Mandalo vos» si no
 * salió o no sabemos si salió (`vencido`, `fallo`, `incierto`) y «Programado» si todavía está en la cola (salvo que el lead ya haya respondido:
 * ese envío se omite, a menos que Lucas lo haya mandado a mano, `primer_contacto_forzado`, porque entonces sale igual).
 *
 * @param {{whatsapp: ({respondio: boolean, sugerencia_lista: boolean, primer_contacto: (string|null), primer_contacto_forzado: (boolean|undefined)}|null)}|null|undefined} fila Registro del listado.
 * @returns {string[]} «Respondió», «Sugerencia lista», «Mandalo vos» y/o «Programado»; [] sin bloque `whatsapp` (API vieja o admin sin acceso).
 */
export function marcas_de_whatsapp(fila) {
  /** Bloque de WhatsApp de la fila (null si no hay). */
  const bloque = fila && fila.whatsapp ? fila.whatsapp : null
  /** Marcas a mostrar, en orden. */
  const marcas = []
  if (bloque && bloque.respondio === true) {
    marcas.push('Respondió')
  }
  if (bloque && bloque.sugerencia_lista === true) {
    marcas.push('Sugerencia lista')
  }
  /** Estado del primer contacto automático (ausente en la API vieja: no marca nada). */
  const primer_contacto = bloque ? bloque.primer_contacto : null
  if (primer_contacto === 'vencido' || primer_contacto === 'fallo' || primer_contacto === 'incierto') {
    marcas.push('Mandalo vos')
  } else if (primer_contacto === 'programado' && (bloque.respondio !== true || bloque.primer_contacto_forzado === true)) {
    // Si el lead ya respondió, el primer contacto programado no sale (se omite): «Programado» sería engañoso. La excepción
    // es el que Lucas mandó a mano: ése no se omite, así que se sigue avisando que está en la cola.
    marcas.push('Programado')
  }
  return marcas
}

/**
 * Hace cuánto fue el último mensaje de WhatsApp con el lead («hace 5 min», «hace 3 h», «hace 2 días»).
 *
 * @param {Object} fila Registro del listado (usa `fila.whatsapp.ultimo_mensaje_at`, ISO 8601).
 * @param {number} [ahora] Instante de referencia en ms (para pruebas); por defecto, ahora.
 * @returns {string} Texto relativo; «—» si no hay mensajes o la fecha no se puede leer.
 */
export function hace_del_ultimo_mensaje(fila, ahora) {
  /** Fecha ISO del último mensaje, si la API la mandó. */
  const valor = fila && fila.whatsapp ? fila.whatsapp.ultimo_mensaje_at : null
  if (!valor) {
    return '—'
  }
  /** Milisegundos transcurridos desde el último mensaje. */
  const diferencia = (ahora === undefined ? Date.now() : ahora) - new Date(valor).getTime()
  if (isNaN(diferencia)) {
    return '—'
  }
  const minutos = Math.floor(diferencia / 60000)
  if (minutos < 1) {
    return 'hace instantes'
  }
  if (minutos < 60) {
    return 'hace ' + minutos + ' min'
  }
  const horas = Math.floor(minutos / 60)
  if (horas < 24) {
    return 'hace ' + horas + ' h'
  }
  const dias = Math.floor(horas / 24)
  return 'hace ' + dias + (dias === 1 ? ' día' : ' días')
}

/**
 * Texto del último mensaje de la fila: quién lo mandó y hace cuánto («Vos · hace 2 días», «Lead · hace 3 h»).
 * `ultimo_mensaje_direccion` es un campo nuevo y opcional de la API: si falta (API vieja) se muestra sólo el «hace cuánto».
 *
 * @param {Object|null|undefined} fila Registro del listado (usa `whatsapp.ultimo_mensaje_direccion` y `whatsapp.ultimo_mensaje_at`).
 * @param {number} [ahora] Instante de referencia en ms (para pruebas); por defecto, ahora.
 * @returns {string} «Vos · hace N», «Lead · hace N», «hace N» sin dirección, o «—» si no hay mensajes.
 */
export function texto_del_ultimo_mensaje(fila, ahora) {
  /** Cuánto hace del último mensaje («—» si no hay o no se puede leer). */
  const hace = hace_del_ultimo_mensaje(fila, ahora)
  if (hace === '—') {
    return '—'
  }
  /** Dirección del último mensaje: 'in' (lead), 'out' (Lucas) o null/ausente. */
  const direccion = fila && fila.whatsapp ? fila.whatsapp.ultimo_mensaje_direccion : null
  if (direccion === 'out') {
    return 'Vos · ' + hace
  }
  if (direccion === 'in') {
    return 'Lead · ' + hace
  }
  return hace
}

/**
 * Indica si el lead tiene un mensaje que Lucas todavía no vio desde el admin (la fila se resalta en rojo).
 *
 * @param {Object|null|undefined} fila Registro del listado (usa `whatsapp.sin_ver`).
 * @returns {boolean} true sólo si `whatsapp.sin_ver` es exactamente true; false si falta (API vieja) o es otra cosa.
 */
export function fila_sin_ver(fila) {
  return !!(fila && fila.whatsapp && fila.whatsapp.sin_ver === true)
}

/**
 * Cuántos mensajes entrantes sin leer tiene el lead del diagnóstico en el número principal (misión diagnostico-embudo-propio, U2).
 * El lead que creó el diagnóstico ya no aparece en Leads: este número es la red de seguridad para no perder a quien escribe ahí.
 *
 * @param {{lead: ({mensajes_sin_leer_principal: (number|string|null|undefined)}|null|undefined)}|null|undefined} fila Registro del listado.
 * @returns {number} Entero >= 0; 0 si falta el dato (API vieja), no es un número o es negativo.
 */
export function mensajes_sin_leer_principal(fila) {
  /** Valor crudo del contador (puede venir como texto). */
  const crudo = fila && fila.lead ? fila.lead.mensajes_sin_leer_principal : 0
  /** Contador convertido a número entero. */
  const cantidad = parseInt(crudo, 10)
  return Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 0
}

/**
 * Texto de la marca «Escribió al número principal (N)» de la lista de Diagnósticos.
 *
 * @param {Object|null|undefined} fila Registro del listado.
 * @returns {string} La marca con la cantidad, o '' si no hay mensajes sin leer.
 */
export function texto_escribio_al_principal(fila) {
  /** Cantidad de mensajes sin leer en el número principal. */
  const cantidad = mensajes_sin_leer_principal(fila)
  return cantidad > 0 ? 'Escribió al número principal (' + cantidad + ')' : ''
}

/**
 * Id del diagnóstico pedido por el link de la notificación (`/diagnosticos?conversacion=<id>`).
 *
 * @param {Object|null|undefined} query Query de la ruta (`route.query`).
 * @returns {number|null} El id (entero positivo) o null si falta o no es un id.
 */
export function cuestionario_del_query(query) {
  if (!query) {
    return null
  }
  /** Valor crudo; vue-router entrega un arreglo si el parámetro se repite. */
  const crudo = Array.isArray(query.conversacion) ? query.conversacion[0] : query.conversacion
  if (typeof crudo !== 'string' && typeof crudo !== 'number') {
    return null
  }
  /** Texto del valor, para validar que sean sólo dígitos. */
  const texto = String(crudo).trim()
  if (!/^\d+$/.test(texto)) {
    return null
  }
  /** Id numérico. */
  const id = Number(texto)
  return id > 0 ? id : null
}

/**
 * Ruta de la conversación de un diagnóstico (contrato C1, relativa a la API del admin).
 *
 * @param {number|string} id Id del diagnóstico.
 * @returns {string} `/cuestionarios/<id>/conversacion`.
 */
export function url_de_la_conversacion(id) {
  return '/cuestionarios/' + id + '/conversacion'
}

/**
 * Texto de un envío para copiarlo al portapapeles y mandarlo a mano: las burbujas separadas por una línea en blanco
 * (la misma convención de `separar_burbujas`).
 *
 * @param {{burbujas: string[]}|null|undefined} envio Objeto `Envio` del contrato C1.
 * @returns {string} Texto listo para pegar ('' si no hay burbujas).
 */
export function texto_para_copiar(envio) {
  return envio && Array.isArray(envio.burbujas) ? envio.burbujas.join('\n\n') : ''
}

/**
 * Qué abre tocar una fila de la lista de Diagnósticos: la conversación de WhatsApp si el admin tiene acceso
 * (el listado lo informa con `conversacion_habilitada === true`) y, si no, el detalle de siempre.
 *
 * @param {*} conversacion_habilitada Valor de `conversacion_habilitada` del listado.
 * @returns {'conversacion'|'detalle'}
 */
export function accion_al_tocar_la_fila(conversacion_habilitada) {
  return conversacion_habilitada === true ? 'conversacion' : 'detalle'
}

/**
 * ¿Hay que descartar de la bandeja de Leads la fila de un chat porque es de un lead del embudo propio del diagnóstico web y la casilla
 * «Incluir diagnósticos web» está apagada? Lo usa `chat_row_matches_filtros` del store para que el refresco por Pusher (`GET lead/chats/{id}`, que
 * no filtra) no meta en la lista a ese lead ni sume 1 al total, y para sacarlo si ya estaba.
 *
 * Una fila sin la marca (lead común o API vieja) nunca se descarta por esto.
 *
 * @param {{incluir_diagnosticos?: boolean}|null|undefined} filtros Filtros de la bandeja (`chats_filtros`).
 * @param {{es_del_embudo_diagnostico?: boolean}|null|undefined} fila Fila de chat de la API.
 * @returns {boolean} true = descartar la fila.
 */
export function fila_oculta_por_ser_del_diagnostico(filtros, fila) {
  if (!fila || fila.es_del_embudo_diagnostico !== true) {
    return false
  }
  return !(filtros && filtros.incluir_diagnosticos === true)
}

/** Tipos de recurso que acepta la API (misión diagnostico-embudo-propio, U5) con el texto que se muestra. */
export const TIPOS_DE_RECURSO = [
  { clave: 'landing', texto: 'Landing' },
  { clave: 'testimonio', texto: 'Testimonio' },
  { clave: 'instagram', texto: 'Instagram' },
  { clave: 'otro', texto: 'Otro' },
]

/** Límites del catálogo de recursos: los mismos que valida la API (`DiagnosticoRecursosSettings`). */
export const LIMITES_DE_RECURSOS = { items: 30, titulo: 80, url: 500 }

/**
 * Texto que se inserta en el borrador al elegir un recurso: el título, un salto de línea y la url (queda en la misma burbuja).
 *
 * @param {{titulo: string, url: string}|null|undefined} recurso Ítem del catálogo.
 * @returns {string} `titulo\nurl` ('' si no hay recurso).
 */
export function texto_del_recurso(recurso) {
  if (!recurso) {
    return ''
  }
  return String(recurso.titulo || '').trim() + '\n' + String(recurso.url || '').trim()
}

/**
 * Agrega un texto al final del borrador sin abrir una burbuja nueva: con borrador vacío es el texto solo; con borrador escrito va separado por
 * UN salto de línea simple (no una línea en blanco, que partiría el mensaje), salvo que el borrador ya termine en salto.
 *
 * @param {string|null|undefined} borrador Lo que ya está escrito en el compositor.
 * @param {string} texto Lo que se agrega.
 * @returns {string} Borrador nuevo.
 */
export function agregar_al_borrador(borrador, texto) {
  const actual = typeof borrador === 'string' ? borrador : ''
  if (actual === '') {
    return texto
  }
  return actual + (actual.slice(-1) === '\n' ? '' : '\n') + texto
}

/**
 * Borrador que queda después de un envío exitoso. Si mientras el envío estaba en vuelo se agregó algo (un recurso insertado),
 * eso no se pierde: queda sólo lo agregado, sin los saltos de línea iniciales. Si el borrador ya no empieza con lo enviado
 * (se editó), no se toca. Sin texto enviado registrado (por ejemplo un audio) se vacía, como siempre.
 *
 * @param {string|null|undefined} borrador Borrador actual del compositor.
 * @param {string|null|undefined} enviado Texto del borrador al empezar el envío.
 * @returns {string} Borrador nuevo.
 */
export function borrador_tras_envio(borrador, enviado) {
  const actual = typeof borrador === 'string' ? borrador : ''
  if (typeof enviado !== 'string' || enviado === '') {
    return ''
  }
  if (actual.indexOf(enviado) === 0) {
    return actual.slice(enviado.length).replace(/^[\r\n]+/, '')
  }
  return actual
}

/**
 * Revisa la lista de recursos con las mismas reglas que la API, para avisar antes de guardar.
 *
 * @param {Array<{titulo: string, url: string, tipo: string}>} recursos Lista editada.
 * @returns {string[]} Mensajes de error ([] si es válida).
 */
export function errores_de_recursos(recursos) {
  const lista = Array.isArray(recursos) ? recursos : []
  const errores = []
  if (lista.length > LIMITES_DE_RECURSOS.items) {
    errores.push('Como máximo ' + LIMITES_DE_RECURSOS.items + ' recursos.')
  }
  const tipos = TIPOS_DE_RECURSO.map(function (tipo) { return tipo.clave })
  lista.forEach(function (recurso, indice) {
    const numero = indice + 1
    const titulo = String((recurso && recurso.titulo) || '').trim()
    const url = String((recurso && recurso.url) || '').trim()
    if (titulo === '' || titulo.length > LIMITES_DE_RECURSOS.titulo) {
      errores.push('Recurso ' + numero + ': el título va de 1 a ' + LIMITES_DE_RECURSOS.titulo + ' caracteres.')
    }
    // El título se inserta como `titulo\nurl`: un salto propio rompería el formato (la API lo rechaza igual).
    if (/[\r\n]/.test(titulo)) {
      errores.push('Recurso ' + numero + ': el título no puede tener saltos de línea.')
    }
    if (url.indexOf('https://') !== 0 || url.length > LIMITES_DE_RECURSOS.url) {
      errores.push('Recurso ' + numero + ': la url tiene que empezar con https:// y tener hasta ' + LIMITES_DE_RECURSOS.url + ' caracteres.')
    }
    if (tipos.indexOf(recurso && recurso.tipo) < 0) {
      errores.push('Recurso ' + numero + ': elegí un tipo.')
    }
  })
  return errores
}

/**
 * Mueve un recurso una posición hacia arriba (-1) o hacia abajo (1) sin tocar la lista original.
 *
 * @param {Array} lista Lista de recursos.
 * @param {number} indice Posición del recurso a mover.
 * @param {number} sentido -1 sube, 1 baja.
 * @returns {Array} Lista nueva (igual si el movimiento se pasa del borde).
 */
export function mover_recurso(lista, indice, sentido) {
  const copia = Array.isArray(lista) ? lista.slice() : []
  const destino = indice + sentido
  if (indice < 0 || indice >= copia.length || destino < 0 || destino >= copia.length) {
    return copia
  }
  const movido = copia.splice(indice, 1)[0]
  copia.splice(destino, 0, movido)
  return copia
}
