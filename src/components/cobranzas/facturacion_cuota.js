/**
 * Factura C de una cuota de venta (misión arca-cuotas-ventas, 9/12/2026).
 *
 * Funciones puras (sin Vue ni red) que usa Cobranzas › Ventas para decidir qué acción de factura
 * mostrar en cada cuota y para armar el formulario de emisión: el importe que se factura, el pase
 * de dólares a pesos con la cotización que carga el operador, la validación y el payload del POST.
 *
 * La API es la autoridad: recalcula el total en pesos y, si no coincide con el `importe` que se le
 * manda, contesta 422 pidiendo recargar. Lo de acá es para MOSTRAR el total antes de confirmar y
 * para que esa confirmación viaje con el mismo número que vio el operador.
 *
 * Las cuentas de plata se hacen en decimal exacto (enteros BigInt con escala), no en flotante:
 * `1.15 × 1.1` en flotante da `1.2649999…` y redondearía a 1.26 cuando el medio centavo sube a 1.27,
 * que es lo que calcula la API.
 */

/** Largo máximo de la descripción que va al PDF (columna de 255 en la API). */
export const DESCRIPCION_MAXIMA = 255

/** Decimales máximos de la cotización (lo que acepta la API). */
const COTIZACION_DECIMALES = 4

/**
 * Lee un valor como decimal exacto no negativo: `{ entero, escala }` donde el valor es
 * `entero / 10^escala`. Acepta números y texto con punto o coma decimal; rechaza notación
 * científica, signos, `Infinity`, `NaN` y texto ilegible.
 *
 * @param {*} valor
 * @param {number|null} [decimales_maximos] si se indica, rechaza más decimales que esos
 * @returns {{entero: bigint, escala: number}|null}
 */
function leer_decimal(valor, decimales_maximos) {
  if (valor === null || valor === undefined || typeof valor === 'boolean') {
    return null
  }
  // Texto normalizado: sin espacios y con la coma rioplatense pasada a punto.
  const texto = String(valor).trim().replace(',', '.')
  const partes = /^(\d+)(?:\.(\d+))?$/.exec(texto)
  if (!partes) {
    return null
  }
  // Dígitos decimales tal como vinieron (vacío si es entero).
  const decimales = partes[2] || ''
  if (decimales_maximos !== null && decimales_maximos !== undefined && decimales.length > decimales_maximos) {
    return null
  }
  return { entero: BigInt(partes[1] + decimales), escala: decimales.length }
}

/**
 * Redondea un decimal exacto a centavos, half-up (el medio centavo sube), y lo devuelve como
 * número de JavaScript con dos decimales como máximo.
 *
 * @param {{entero: bigint, escala: number}} decimal
 * @returns {number}
 */
function a_centavos(decimal) {
  let centavos
  if (decimal.escala <= 2) {
    centavos = decimal.entero * 10n ** BigInt(2 - decimal.escala)
  } else {
    // Divisor que lleva la escala a 2; el resto decide si sube el último centavo.
    const divisor = 10n ** BigInt(decimal.escala - 2)
    centavos = decimal.entero / divisor
    if ((decimal.entero % divisor) * 2n >= divisor) {
      centavos = centavos + 1n
    }
  }
  return Number(centavos) / 100
}

/**
 * Importe positivo redondeado a centavos, o null si no es un número positivo legible.
 *
 * @param {*} valor
 * @returns {number|null}
 */
function importe_positivo(valor) {
  const decimal = leer_decimal(valor, null)
  if (!decimal || decimal.entero <= 0n) {
    return null
  }
  const redondeado = a_centavos(decimal)
  return redondeado > 0 ? redondeado : null
}

/**
 * Importe de la cuota que se factura, en su moneda. Pendiente o parcial: el nominal (la cuota
 * entera es la unidad de facturación). Pagada: lo pagado si es positivo; si no (importadas o
 * cerradas a mano) el nominal.
 *
 * @param {Object|null} cuota cuota tal como la arma `cuota_para_json`
 * @returns {number|null} con dos decimales, o null si no hay importe positivo (no se emite)
 */
export function importe_a_facturar(cuota) {
  if (!cuota) {
    return null
  }
  if (cuota.estado === 'pagada') {
    const pagado = importe_positivo(cuota.monto_pagado)
    if (pagado !== null) {
      return pagado
    }
  }
  return importe_positivo(cuota.monto)
}

/**
 * Pasa un importe a pesos con la cotización: importe × cotización, redondeado half-up a centavos
 * en decimal exacto.
 *
 * @param {number|string} importe importe positivo en la moneda de la cuota
 * @param {number|string} cotizacion número positivo con hasta cuatro decimales
 * @returns {number|null} null si el importe o la cotización no son válidos (nunca NaN ni 0)
 */
export function convertir_a_pesos(importe, cotizacion) {
  const monto = leer_decimal(importe, null)
  const tasa = leer_decimal(cotizacion, COTIZACION_DECIMALES)
  if (!monto || !tasa || monto.entero <= 0n || tasa.entero <= 0n) {
    return null
  }
  const total = a_centavos({ entero: monto.entero * tasa.entero, escala: monto.escala + tasa.escala })
  return total > 0 ? total : null
}

/**
 * true si la cuota está en pesos (no lleva cotización).
 *
 * @param {Object} cuota
 * @returns {boolean}
 */
function es_en_pesos(cuota) {
  return String(cuota.moneda || 'USD').toUpperCase() === 'ARS'
}

/**
 * true si la cuota se puede facturar ahora: la API la marcó `facturable` (una API anterior no
 * manda la clave y la acción no se muestra), pertenece a una venta y tiene importe positivo.
 *
 * @param {Object|null} cuota
 * @returns {boolean}
 */
function es_elegible(cuota) {
  return !!(cuota && cuota.facturable === true && cuota.venta_id && importe_a_facturar(cuota) !== null)
}

/**
 * Acción de factura que ofrece la fila de una cuota.
 *
 * @param {Object|null} cuota
 * @param {boolean} [en_curso_local] true si en esta pantalla corre ahora el envío de esta cuota
 * @returns {'pdf'|'verificar'|'facturar'|null}
 *   'pdf' si la factura está autorizada (aunque la cuota ya no sea facturable); 'verificar' si
 *   quedó incierta, enviando sin envío en curso acá (corte o recarga) o en un estado desconocido;
 *   'facturar' si es elegible y no tiene factura; null en cualquier otro caso.
 */
export function accion_de_factura(cuota, en_curso_local = false) {
  if (!cuota) {
    return null
  }
  if (cuota.factura) {
    if (cuota.factura.estado === 'autorizada') {
      return 'pdf'
    }
    if (cuota.factura.estado === 'enviando' && en_curso_local) {
      return null
    }
    return 'verificar'
  }
  return es_elegible(cuota) ? 'facturar' : null
}

/**
 * Descripción precargada del formulario: «Cuota N» y, si la venta tiene descripción, « - » y esa
 * descripción, recortada para no pasar los 255 caracteres sin perder el número de cuota.
 *
 * @param {Object} cuota
 * @param {Object|null} venta venta dueña de la cuota, si se conoce
 * @returns {string}
 */
export function descripcion_inicial(cuota, venta) {
  // Prefijo que siempre queda entero: identifica la cuota en el PDF.
  const prefijo = 'Cuota ' + (cuota && cuota.numero ? cuota.numero : '')
  const detalle = venta && venta.descripcion ? String(venta.descripcion).trim() : ''
  if (!detalle) {
    return prefijo.slice(0, DESCRIPCION_MAXIMA)
  }
  return (prefijo + ' - ' + detalle).slice(0, DESCRIPCION_MAXIMA)
}

/**
 * Valida el formulario de emisión y calcula el total en pesos que se mostrará y confirmará.
 *
 * @param {Object} cuota
 * @param {{descripcion?: string, cotizacion?: string|number}} formulario
 * @returns {{valido: boolean, errores: Object<string, string>, total_pesos: number|null}}
 */
export function validar_formulario(cuota, formulario) {
  const errores = {}
  const datos = formulario || {}
  let total_pesos = null
  // El importe tiene su propio error: acá sólo se marca la cuota no habilitada por la API.
  if (!cuota || cuota.facturable !== true || !cuota.venta_id) {
    errores.cuota = 'Esta cuota no se puede facturar.'
  }
  const importe = importe_a_facturar(cuota)
  if (importe === null) {
    errores.importe = 'La cuota no tiene un importe positivo para facturar.'
  } else if (cuota && es_en_pesos(cuota)) {
    total_pesos = importe
  } else {
    total_pesos = convertir_a_pesos(importe, datos.cotizacion)
    if (total_pesos === null) {
      errores.cotizacion = 'Cargá una cotización positiva, con hasta cuatro decimales.'
    }
  }
  if (String(datos.descripcion || '').trim().length > DESCRIPCION_MAXIMA) {
    errores.descripcion = 'La descripción admite hasta ' + DESCRIPCION_MAXIMA + ' caracteres.'
  }
  return { valido: Object.keys(errores).length === 0, errores: errores, total_pesos: total_pesos }
}

/**
 * Cuerpo del POST `client/{id}/licencias/{cuotaId}/factura`. El importe es siempre el total en
 * pesos calculado acá (nunca uno que venga en el formulario): la API lo recalcula y lo contrasta.
 * La descripción vacía se omite para que la API use la suya; la cotización sólo va en cuotas que
 * no son en pesos.
 *
 * @param {Object} cuota
 * @param {{descripcion?: string, cotizacion?: string|number}} formulario
 * @returns {{importe: number|null, descripcion?: string, cotizacion?: number}}
 */
export function armar_payload_de_factura(cuota, formulario) {
  const datos = formulario || {}
  const payload = { importe: validar_formulario(cuota, datos).total_pesos }
  const descripcion = String(datos.descripcion || '').trim()
  if (descripcion) {
    payload.descripcion = descripcion
  }
  if (!es_en_pesos(cuota)) {
    // Sólo una cotización legible viaja; el texto ya validado se convierte tal cual a número.
    if (leer_decimal(datos.cotizacion, COTIZACION_DECIMALES)) {
      payload.cotizacion = Number(String(datos.cotizacion).trim().replace(',', '.'))
    }
  }
  return payload
}
