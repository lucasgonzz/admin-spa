/**
 * Utilidades de las ventas y las comisiones del módulo Cobranzas (misión ventas-y-comisiones,
 * 28/10/2026).
 *
 * Las "licencias" pasaron a ser **ventas**: lo que se le vende a un cliente (el sistema, el
 * e-commerce, los agentes, un desarrollo a medida u otra cosa), cada una con sus cuotas y con la
 * comisión del vendedor. Esto lo usan cuatro pantallas (la pestaña Ventas del cliente, Cobranzas ›
 * Ventas, Cobranzas › Comisiones y Mis comisiones), así que lo que leen del JSON de la API y las
 * cuentas que hacen en el navegador viven acá una sola vez.
 *
 * Criterio general: la API es la que manda (el cálculo de la comisión liberada, el precio
 * sugerido y el porcentaje por defecto son del backend). Lo que se calcula acá es solo para
 * MOSTRAR antes de guardar (la vista previa del formulario de alta) o para SUMAR lo que ya vino
 * calculado (los totales de arriba de cada pantalla). Por eso cada lector tiene defaults: si una
 * clave no viene, la pantalla muestra un guion o un cero en vez de romperse.
 */

import { hoy_iso, partes_de_periodo, periodo_de } from './meses.js'

/**
 * Porcentaje de comisión por defecto (mismo valor que `Venta::COMISION_PORCENTAJE_DEFAULT`).
 * Es el de casi todas las ventas: e-commerce, agentes, desarrollo, otro, y el sistema vendido de
 * contado o financiado.
 */
export const COMISION_PORCENTAJE_DEFAULT = 15

/**
 * Porcentaje de comisión cuando se vende el sistema en modalidad Suscripción (mismo valor que
 * `Venta::COMISION_PORCENTAJE_SUSCRIPCION`): decisión de Lucas del 28/10/2026, solo si la venta
 * incluye `gestion` y el contrato del cliente (o de su lead) está en `suscripcion`.
 */
export const COMISION_PORCENTAJE_SUSCRIPCION = 30

/**
 * Etiquetas de los productos por si la respuesta no trae el mapa `productos` (la API siempre lo
 * manda; esto es la red para que un badge nunca muestre una clave pelada como `gestion`).
 */
export const PRODUCTOS_ETIQUETAS_DEFAULT = {
  gestion: 'Sistema de gestión',
  ecommerce: 'E-commerce',
  agentes: 'Agentes de IA',
  desarrollo: 'Desarrollo a medida',
  otro: 'Otro',
}

/**
 * Los tres "sistemas" que tienen precio de lista. Desarrollo a medida y Otro no lo tienen: su
 * importe es libre.
 */
export const PRODUCTOS_CON_PRECIO = ['gestion', 'ecommerce', 'agentes']

/**
 * Los productos de importe libre: si alguno está tildado, no se precarga el total y la
 * descripción pasa a ser obligatoria (lo valida el front; la API la acepta vacía).
 */
export const PRODUCTOS_LIBRES = ['desarrollo', 'otro']

/**
 * Número seguro: `null`, `undefined`, `''` o texto ilegible valen 0.
 *
 * @param {*} valor
 * @returns {number}
 */
export function numero(valor) {
  const n = Number(valor)
  return isNaN(n) ? 0 : n
}

/**
 * Redondeo a centavos, para que las sumas de cuotas no arrastren `0.30000000000000004`.
 *
 * @param {number} valor
 * @returns {number}
 */
export function redondear(valor) {
  return Math.round(numero(valor) * 100) / 100
}

/**
 * Suma `valor` a `destino[moneda]`, creando la clave si no existe. Es la forma de acumular los
 * totales "por moneda" de las pantallas (USD y ARS nunca se mezclan).
 *
 * @param {Object<string, number>} destino
 * @param {string|null|undefined} moneda
 * @param {*} valor
 * @returns {void}
 */
export function sumar_en_moneda(destino, moneda, valor) {
  const clave = String(moneda || 'USD').toUpperCase()
  destino[clave] = redondear(numero(destino[clave]) + numero(valor))
}

/**
 * Nombre visible de un cliente, venga como venga: la fila de `cobranzas/ventas` trae `nombre`,
 * el modelo de `/client` trae `company_name`/`name`, y un ítem de comisiones puede traer el
 * cliente anidado en `client`.
 *
 * @param {Object|null|undefined} cliente
 * @returns {string}
 */
export function nombre_de_cliente(cliente) {
  if (!cliente) {
    return '—'
  }
  const nombre = cliente.nombre || cliente.company_name || cliente.name || cliente.business_name
  if (nombre) {
    return String(nombre)
  }
  const id = cliente.client_id || cliente.id
  return id ? 'Cliente #' + id : '—'
}

/**
 * Etiquetas de los productos de una venta, en el orden en que vinieron. Usa
 * `venta.productos_etiquetas` si la API lo manda (como arreglo paralelo a `productos` o como mapa
 * clave → etiqueta) y si no, el mapa `productos` de la respuesta, y si no, los defaults de arriba.
 *
 * @param {Object} venta
 * @param {Object<string, string>} [mapa] el `productos` de la respuesta (`{clave: etiqueta}`)
 * @returns {Array<{clave: string, etiqueta: string}>}
 */
export function productos_de_venta(venta, mapa) {
  const claves = venta && Array.isArray(venta.productos) ? venta.productos : []
  const etiquetas = venta ? venta.productos_etiquetas : null
  const resultado = []
  claves.forEach(function (clave, indice) {
    let etiqueta = null
    if (Array.isArray(etiquetas) && etiquetas[indice]) {
      etiqueta = etiquetas[indice]
    } else if (etiquetas && typeof etiquetas === 'object' && etiquetas[clave]) {
      etiqueta = etiquetas[clave]
    } else if (mapa && mapa[clave]) {
      etiqueta = mapa[clave]
    } else {
      etiqueta = PRODUCTOS_ETIQUETAS_DEFAULT[clave] || clave
    }
    resultado.push({ clave: clave, etiqueta: etiqueta })
  })
  return resultado
}

/**
 * Clase de color del badge de cada producto: un color fijo por producto para que en la tabla se
 * reconozcan de un vistazo (el sistema en azul, el e-commerce en verde, etc.).
 *
 * @param {string} clave
 * @returns {string}
 */
export function clase_badge_producto(clave) {
  const clases = {
    gestion: 'text-bg-primary',
    ecommerce: 'text-bg-success',
    agentes: 'text-bg-info',
    desarrollo: 'text-bg-warning',
    otro: 'text-bg-secondary',
  }
  return clases[clave] || 'text-bg-light border'
}

/**
 * Parte de «cobro dudoso» (stand-by) del resumen de una venta (misión cobro-dudoso-y-pagos-ventas,
 * 30/10/2026).
 *
 * Un cliente marcado de dudoso cobro tiene su deuda en un balde aparte: no cuenta como plata a
 * cobrar, pero tampoco se da por perdida. La API lo manda en `resumen.en_espera` (la parte del
 * pendiente que está en stand-by) y `resumen.por_cobrar` (el pendiente que sí se espera cobrar).
 * `pendiente` conserva su significado: es la deuda total, en stand-by o no.
 *
 * Compatibilidad con una API vieja que no manda esas claves: `en_espera` vale 0 y `por_cobrar`
 * cae a `pendiente` (todo lo que se debe se sigue viendo como plata a cobrar).
 *
 * @param {Object} resumen el `venta.resumen` de la API (puede venir vacío)
 * @param {number} pendiente el pendiente total ya calculado
 * @returns {{en_espera: number, por_cobrar: number}}
 */
function parte_en_espera(resumen, pendiente) {
  const en_espera = resumen.en_espera !== undefined && resumen.en_espera !== null ? numero(resumen.en_espera) : 0
  const por_cobrar = resumen.por_cobrar !== undefined && resumen.por_cobrar !== null
    ? numero(resumen.por_cobrar)
    : redondear(pendiente - en_espera)
  return { en_espera: en_espera, por_cobrar: por_cobrar }
}

/**
 * true si la venta (o la fila de cliente) viene marcada como de dudoso cobro. Una API vieja no
 * manda la clave y se lee como false (el cliente paga).
 *
 * @param {Object|null|undefined} venta_o_cliente
 * @returns {boolean}
 */
export function es_cobro_dudoso(venta_o_cliente) {
  return !!(venta_o_cliente && venta_o_cliente.cobro_dudoso)
}

/**
 * Lo cobrado de una cuota: `monto_cobrado` si la API lo manda; si no, una cuota `pagada` sin
 * `monto_pagado` cuenta completa; si no, `monto_pagado`. Es la regla de cuota que antes vivía
 * dentro del Plan B de `resumen_de_venta`.
 *
 * @param {Object} cuota
 * @returns {number}
 */
export function cobrado_de_cuota(cuota) {
  if (cuota.monto_cobrado !== undefined && cuota.monto_cobrado !== null) {
    return numero(cuota.monto_cobrado)
  }
  if (cuota.estado === 'pagada' && (cuota.monto_pagado === null || cuota.monto_pagado === undefined)) {
    return numero(cuota.monto)
  }
  return numero(cuota.monto_pagado)
}

/**
 * Resumen de cobro de una venta: `{total, cobrado, pendiente, en_espera, por_cobrar}` en la
 * moneda de la venta. Lee `venta.resumen`; si no viene (o le falta alguna cifra), lo arma con las
 * cuotas, con el mismo criterio que el backend: una cuota `pagada` sin `monto_pagado` cuenta
 * completa. `en_espera` y `por_cobrar` solo los calcula la API (ver `parte_en_espera`).
 *
 * @param {Object} venta
 * @returns {{total: number, cobrado: number, pendiente: number, en_espera: number, por_cobrar: number}}
 */
export function resumen_de_venta(venta) {
  const resumen = (venta && venta.resumen) || {}
  if (resumen.total !== undefined && resumen.cobrado !== undefined && resumen.pendiente !== undefined) {
    const pendiente_api = numero(resumen.pendiente)
    return Object.assign({
      total: numero(resumen.total),
      cobrado: numero(resumen.cobrado),
      pendiente: pendiente_api,
    }, parte_en_espera(resumen, pendiente_api))
  }
  /* Plan B: sumar las cuotas. `monto_cobrado` lo manda `cuota_para_json`; si tampoco está, se
     deriva del estado y de `monto_pagado`. */
  let total = 0
  let cobrado = 0
  const cuotas = venta && Array.isArray(venta.cuotas) ? venta.cuotas : []
  cuotas.forEach(function (cuota) {
    total += numero(cuota.monto)
    cobrado += cobrado_de_cuota(cuota)
  })
  if (!cuotas.length) {
    total = numero(venta ? venta.monto_total : 0)
  }
  const pendiente = total - cobrado
  const pendiente_redondeado = redondear(pendiente > 0 ? pendiente : 0)
  return Object.assign({
    total: redondear(total),
    cobrado: redondear(cobrado),
    pendiente: pendiente_redondeado,
  }, parte_en_espera(resumen, pendiente_redondeado))
}

/**
 * La comisión de una venta con todas sus cifras, con defaults en cero. Es el `comision` que arma
 * `VentaService::comision_de()`:
 * `{vendedor_admin_id, vendedor_nombre, porcentaje, total, liberada, pagada, a_pagar, por_liberar, moneda}`.
 *
 * @param {Object} venta
 * @returns {Object}
 */
export function comision_de_venta(venta) {
  const comision = (venta && venta.comision) || {}
  return {
    vendedor_admin_id: comision.vendedor_admin_id !== undefined ? comision.vendedor_admin_id : (venta ? venta.vendedor_admin_id : null),
    vendedor_nombre: comision.vendedor_nombre || '',
    porcentaje: comision.porcentaje !== undefined && comision.porcentaje !== null
      ? numero(comision.porcentaje)
      : (venta && venta.comision_porcentaje !== null && venta.comision_porcentaje !== undefined ? numero(venta.comision_porcentaje) : null),
    total: comision.total !== undefined ? numero(comision.total) : numero(venta ? venta.comision_monto : 0),
    liberada: numero(comision.liberada),
    pagada: numero(comision.pagada),
    a_pagar: numero(comision.a_pagar),
    por_liberar: numero(comision.por_liberar),
    moneda: comision.moneda || (venta ? venta.moneda : null) || 'USD',
  }
}

/**
 * Nombre del vendedor de una venta: el que manda la comisión y, si no, el que se encuentra en la
 * lista de vendedores por id.
 *
 * @param {Object} venta
 * @param {Array<{id: number, name: string}>} [vendedores]
 * @returns {string} vacío si la venta no tiene vendedor
 */
export function nombre_de_vendedor(venta, vendedores) {
  const comision = comision_de_venta(venta)
  if (comision.vendedor_nombre) {
    return comision.vendedor_nombre
  }
  const id = comision.vendedor_admin_id
  if (!id) {
    return ''
  }
  let nombre = ''
  ;(vendedores || []).forEach(function (vendedor) {
    if (!nombre && Number(vendedor.id) === Number(id)) {
      nombre = vendedor.name || ''
    }
  })
  return nombre || 'Admin #' + id
}

/**
 * Precio sugerido para una combinación de productos, con la política del 26/10/2026
 * (`manual_sistema/general/precios-y-contratacion.md`): los tres sistemas juntos tienen precio
 * de paquete; si no, se suman los precios de lista; de contado se descuenta el porcentaje de
 * contado. Con Desarrollo a medida u Otro no hay precio sugerido (importe libre).
 *
 * Es el espejo de `VentaService::precio_sugerido()`, solo para precargar el formulario: si no
 * se manda `monto_total`, el backend lo calcula igual.
 *
 * @param {string[]} productos claves tildadas
 * @param {boolean} contado
 * @param {Object} precios el `precios` de `GET client/{id}/ventas`:
 *   `{gestion, ecommerce, agentes, los_tres, contado_descuento}`
 * @returns {number|null} null = importe libre (o nada tildado)
 */
export function precio_sugerido(productos, contado, precios) {
  const lista = Array.isArray(productos) ? productos : []
  if (!lista.length) {
    return null
  }
  const hay_libre = lista.some(function (clave) {
    return PRODUCTOS_LIBRES.indexOf(clave) !== -1
  })
  if (hay_libre) {
    return null
  }
  const p = precios || {}
  const estan_los_tres = PRODUCTOS_CON_PRECIO.every(function (clave) {
    return lista.indexOf(clave) !== -1
  })
  let total = 0
  if (estan_los_tres && p.los_tres !== undefined && p.los_tres !== null) {
    total = numero(p.los_tres)
  } else {
    lista.forEach(function (clave) {
      total += numero(p[clave])
    })
  }
  if (contado) {
    total = total * (1 - numero(p.contado_descuento) / 100)
  }
  return redondear(total)
}

/**
 * Porcentaje de comisión sugerido para los productos tildados: 30 si se vende el sistema
 * (`gestion`) a un cliente en Suscripción, 15 en todos los demás casos. Espejo de
 * `VentaService::porcentaje_por_defecto()`.
 *
 * @param {string[]} productos
 * @param {boolean} es_suscripcion
 * @returns {number}
 */
export function porcentaje_sugerido(productos, es_suscripcion) {
  const tiene_gestion = Array.isArray(productos) && productos.indexOf('gestion') !== -1
  return tiene_gestion && es_suscripcion ? COMISION_PORCENTAJE_SUSCRIPCION : COMISION_PORCENTAJE_DEFAULT
}

/**
 * Suma `meses` meses a una fecha `YYYY-MM-DD`, recortando el día si el mes de destino es más
 * corto (31/1 + 1 mes = 28/2 o 29/2), igual que hace Carbon con `addMonthsNoOverflow`.
 *
 * @param {string} fecha `YYYY-MM-DD`
 * @param {number} meses
 * @returns {string} la fecha resultante, o la de entrada si no se pudo leer
 */
export function sumar_meses_a_fecha(fecha, meses) {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fecha || ''))
  if (!coincidencia) {
    return fecha
  }
  const anio_base = Number(coincidencia[1])
  const mes_base = Number(coincidencia[2]) - 1
  const dia = Number(coincidencia[3])
  /* Índice absoluto de meses para que el acarreo de años salga solo. */
  const indice = anio_base * 12 + mes_base + Number(meses || 0)
  const anio = Math.floor(indice / 12)
  const mes = indice % 12
  /* Día 0 del mes siguiente = último día de este mes. */
  const ultimo_dia = new Date(anio, mes + 1, 0).getDate()
  const dia_final = dia > ultimo_dia ? ultimo_dia : dia
  return anio + '-' + String(mes + 1).padStart(2, '0') + '-' + String(dia_final).padStart(2, '0')
}

/**
 * Vista previa de las cuotas de una venta nueva: `cantidad` cuotas iguales, mensuales desde
 * `primer_vencimiento`, y la última absorbe el redondeo para que la suma dé exacto el total.
 * Es el mismo reparto que hace `VentaService::crear()` cuando no se le mandan `cuotas`.
 *
 * @param {number} total
 * @param {number} cantidad
 * @param {string} primer_vencimiento `YYYY-MM-DD`
 * @returns {Array<{numero: number, monto: number, vencimiento: string}>}
 */
export function repartir_en_cuotas(total, cantidad, primer_vencimiento) {
  const n = Math.max(1, Math.floor(numero(cantidad) || 1))
  const monto_total = redondear(total)
  /* La cuota "normal" se trunca a centavos, igual que `VentaService::repartir()`
     (`floor(total * 100 / n) / 100`); la diferencia la absorbe la última, que así nunca queda
     por debajo de las otras. */
  const cuota_base = Math.floor((monto_total * 100) / n) / 100
  const cuotas = []
  let acumulado = 0
  for (let i = 0; i < n; i++) {
    const es_ultima = i === n - 1
    const monto = es_ultima ? redondear(monto_total - acumulado) : cuota_base
    acumulado = redondear(acumulado + monto)
    cuotas.push({
      numero: i + 1,
      monto: monto,
      vencimiento: primer_vencimiento ? sumar_meses_a_fecha(primer_vencimiento, i) : '',
    })
  }
  return cuotas
}

/**
 * Cuotas de la venta nueva tal como se ven en la tabla: el reparto automático con lo que el
 * operador escribió a mano por encima. Lo no editado sigue al total y al primer vencimiento; una
 * edición de una cuota que ya no existe (se achicó la cantidad) no se aplica.
 *
 * @param {Array<{numero: number, monto: number, vencimiento: string}>} reparto salida de `repartir_en_cuotas`
 * @param {Object<number, string>} montos_a_mano montos escritos, por índice de fila
 * @param {Object<number, string>} fechas_a_mano fechas escritas, por índice de fila
 * @returns {Array<{numero: number, monto: (number|string), vencimiento: string, monto_editado: boolean, fecha_editada: boolean}>}
 *   un monto editado se devuelve como el texto tipeado, para no pisarle el campo mientras escribe
 */
export function aplicar_ediciones_de_cuotas(reparto, montos_a_mano, fechas_a_mano) {
  const montos = montos_a_mano || {}
  const fechas = fechas_a_mano || {}
  const filas = []
  ;(reparto || []).forEach(function (cuota, indice) {
    const monto_editado = montos[indice] !== undefined
    const fecha_editada = fechas[indice] !== undefined
    filas.push({
      numero: cuota.numero,
      monto: monto_editado ? montos[indice] : cuota.monto,
      vencimiento: fecha_editada ? fechas[indice] : cuota.vencimiento,
      monto_editado: monto_editado,
      fecha_editada: fecha_editada,
    })
  })
  return filas
}

/**
 * true si alguna de las cuotas visibles tiene el monto o la fecha escritos a mano.
 *
 * @param {Array<{monto_editado: boolean, fecha_editada: boolean}>} filas
 * @returns {boolean}
 */
export function hay_ediciones_de_cuotas(filas) {
  return (filas || []).some(function (fila) {
    return fila.monto_editado || fila.fecha_editada
  })
}

/**
 * Suma de los montos de las cuotas, acumulada en centavos enteros.
 *
 * @param {Array<{monto: *}>} filas
 * @returns {number}
 */
export function suma_de_cuotas(filas) {
  let centavos = 0
  ;(filas || []).forEach(function (fila) {
    centavos += Math.round(redondear(fila.monto) * 100)
  })
  return centavos / 100
}

/**
 * Diferencia entre la suma de las cuotas y el total de la venta, en centavos (positivo = sobra,
 * negativo = falta, cero = coincide). En centavos para que `0.1 + 0.2` no parezca distinto de 0.3.
 *
 * @param {Array<{monto: *}>} filas
 * @param {*} total
 * @returns {number}
 */
export function diferencia_de_cuotas_en_centavos(filas, total) {
  return Math.round(suma_de_cuotas(filas) * 100) - Math.round(redondear(total) * 100)
}

/**
 * Primer motivo por el que las cuotas no se pueden guardar: una sin monto positivo o sin fecha, o
 * una suma que no da el total (la API contesta 422 en ese caso). Sin filas no hay nada que decir.
 *
 * @param {Array<{numero: number, monto: *, vencimiento: string}>} filas
 * @param {*} total
 * @param {function(number): string} formatear cómo escribir un importe en el mensaje
 * @returns {string} vacío si está todo bien
 */
export function error_de_cuotas(filas, total, formatear) {
  const lista = filas || []
  if (!lista.length) {
    return ''
  }
  for (let i = 0; i < lista.length; i++) {
    if (redondear(lista[i].monto) <= 0) {
      return 'A la cuota ' + lista[i].numero + ' le falta un monto mayor a cero.'
    }
    if (!lista[i].vencimiento) {
      return 'A la cuota ' + lista[i].numero + ' le falta la fecha de vencimiento.'
    }
  }
  const diferencia = diferencia_de_cuotas_en_centavos(lista, total)
  if (diferencia !== 0) {
    return 'La suma de las cuotas no da el total de la venta: '
      + (diferencia > 0 ? 'sobran ' : 'faltan ') + formatear(Math.abs(diferencia) / 100) + '.'
  }
  return ''
}

/**
 * Las cuotas como las espera la API en `cuotas`, en el orden de la tabla.
 *
 * @param {Array<{monto: *, vencimiento: string}>} filas
 * @returns {Array<{monto: number, vencimiento: (string|null)}>}
 */
export function cuotas_para_payload(filas) {
  const cuotas = []
  ;(filas || []).forEach(function (fila) {
    cuotas.push({ monto: redondear(fila.monto), vencimiento: fila.vencimiento || null })
  })
  return cuotas
}

/**
 * Mes calendario (`YYYY-MM`) al que pertenece una cuota (misión cobranza-ventas-meses). Manda el
 * `vencimiento`, leído como texto (sin `new Date`, que en Argentina corre el día por el huso
 * horario); si no hay un vencimiento válido se usa el `periodo` de la cuota.
 *
 * @param {Object} cuota
 * @returns {string|null} null si la cuota no tiene ni vencimiento ni período legibles
 */
export function mes_de_cuota(cuota) {
  const origen = cuota || {}
  const del_vencimiento = partes_de_periodo(origen.vencimiento)
  if (del_vencimiento) {
    return periodo_de(del_vencimiento.anio, del_vencimiento.mes)
  }
  const del_periodo = partes_de_periodo(origen.periodo)
  return del_periodo ? periodo_de(del_periodo.anio, del_periodo.mes) : null
}

/**
 * Saldo pendiente de una cuota. Una cuota `pagada` no debe nada; si no, manda el
 * `monto_pendiente` de la API y, si falta, se deriva de `monto` menos lo cobrado (`monto_cobrado`
 * o `monto_pagado`). Nunca es negativo.
 *
 * @param {Object} cuota
 * @returns {number}
 */
export function saldo_de_cuota(cuota) {
  const origen = cuota || {}
  if (origen.estado === 'pagada') {
    return 0
  }
  let saldo
  if (origen.monto_pendiente !== undefined && origen.monto_pendiente !== null && origen.monto_pendiente !== '') {
    saldo = numero(origen.monto_pendiente)
  } else {
    const cobrado = origen.monto_cobrado !== undefined && origen.monto_cobrado !== null
      ? origen.monto_cobrado
      : origen.monto_pagado
    saldo = numero(origen.monto) - numero(cobrado)
  }
  return saldo > 0 ? redondear(saldo) : 0
}

/**
 * Día calendario (`YYYY-MM-DD`) del vencimiento de una cuota, leído como texto (sin `new Date`,
 * que en Argentina corre el día por el huso horario: `2026-12-15T00:00:00Z` es el 15). Acepta la
 * fecha sola o seguida de hora (`T` o espacio). Descarta las fechas incompletas (`2026-12`), las
 * ilegibles y las imposibles (`2026-02-30`, mes 13).
 *
 * @param {Object} cuota
 * @returns {string|null} `YYYY-MM-DD`, o null si no hay un vencimiento válido
 */
export function dia_de_vencimiento(cuota) {
  const texto = String((cuota && cuota.vencimiento) || '')
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(texto)
  if (!coincidencia) {
    return null
  }
  const anio = Number(coincidencia[1])
  const mes = Number(coincidencia[2])
  const dia = Number(coincidencia[3])
  /* Día 0 del mes siguiente = último día de este mes (en UTC, sin huso horario de por medio). */
  const ultimo_dia = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  if (mes < 1 || mes > 12 || dia < 1 || dia > ultimo_dia) {
    return null
  }
  return coincidencia[1] + '-' + coincidencia[2] + '-' + coincidencia[3]
}

/**
 * Criterio único de los meses elegidos (lo usan la tabla y las tarjetas): la cuota es de alguno
 * de esos meses y, según los filtros, todavía tiene saldo (`con_saldo`) y/o está vencida
 * (`solo_vencidas`: vencimiento válido hasta el día de corte inclusive; hoy cuenta como vencida).
 *
 * @param {Object} cuota
 * @param {string[]} meses `YYYY-MM` elegidos
 * @param {boolean} con_saldo exigir saldo positivo en la cuota
 * @param {boolean} [solo_vencidas=false] exigir vencimiento válido hasta el día de corte inclusive
 * @param {string} [hoy] día de corte `YYYY-MM-DD`; quien recorre muchas cuotas lo captura una vez y lo pasa. Por defecto `hoy_iso()`
 * @returns {boolean}
 */
export function cuota_en_meses(cuota, meses, con_saldo, solo_vencidas, hoy) {
  if (meses.indexOf(mes_de_cuota(cuota)) === -1) {
    return false
  }
  if (con_saldo && !(saldo_de_cuota(cuota) > 0)) {
    return false
  }
  if (solo_vencidas) {
    const dia = dia_de_vencimiento(cuota)
    return dia !== null && dia <= (hoy || hoy_iso())
  }
  return true
}

/**
 * true si la venta entra con los meses elegidos: tiene alguna cuota que cumple `cuota_en_meses`.
 * Con la lista vacía (Todos) no filtra.
 *
 * @param {Object} venta
 * @param {string[]} meses `YYYY-MM` elegidos
 * @param {boolean} con_saldo exigir saldo positivo en la cuota coincidente
 * @param {boolean} [solo_vencidas=false] exigir cuota vencida
 * @param {string} [hoy] día de corte `YYYY-MM-DD` (por defecto `hoy_iso()`, capturado una vez por venta)
 * @returns {boolean}
 */
export function venta_en_meses(venta, meses, con_saldo, solo_vencidas, hoy) {
  if (!meses.length) {
    return true
  }
  const corte = solo_vencidas ? (hoy || hoy_iso()) : ''
  const cuotas = venta && Array.isArray(venta.cuotas) ? venta.cuotas : []
  return cuotas.some(function (cuota) {
    return cuota_en_meses(cuota, meses, con_saldo, solo_vencidas, corte)
  })
}

/**
 * Reparte `total` en centavos enteros según `pesos`, con diferencias acumuladas: cada posición
 * recibe `round(total × peso acumulado / peso total) − lo ya asignado`, así la suma es exacta y
 * cualquier tramo de posiciones consecutivas redondea sin perder centavos. Con peso total cero
 * todo queda en 0.
 *
 * @param {number} total importe en unidades de moneda
 * @param {number[]} pesos pesos no negativos, uno por posición
 * @returns {number[]} centavos asignados a cada posición
 */
function repartir_en_centavos(total, pesos) {
  const centavos = Math.round(numero(total) * 100)
  const suma = pesos.reduce(function (acumulado, peso) {
    return acumulado + peso
  }, 0)
  let peso_acumulado = 0
  let asignado = 0
  return pesos.map(function (peso) {
    if (suma <= 0) {
      return 0
    }
    peso_acumulado += peso
    const hasta_aca = Math.round((centavos * peso_acumulado) / suma)
    const parte = hasta_aca - asignado
    asignado = hasta_aca
    return parte
  })
}

/**
 * Reparto estimado de la comisión de una venta entre sus cuotas, en el orden recibido de la API y
 * sobre TODAS las cuotas (también las de otros meses). El `a_pagar` real (ya neto de pagos y
 * anticipos) se reparte según lo que liberó cada cuota: pagada = su monto nominal (aunque se haya
 * cerrado con descuento), parcial = lo cobrado topado al monto, sin pago = 0. El `por_liberar` real
 * se reparte según la parte nominal aún no liberada. No reaplica pagos: usa las cifras de la API.
 *
 * @param {Object} venta
 * @returns {Array<{a_pagar: number, por_liberar: number}>} uno por cuota, en la moneda de la comisión
 */
export function repartir_comision_por_cuota(venta) {
  const comision = comision_de_venta(venta)
  const cuotas = venta && Array.isArray(venta.cuotas) ? venta.cuotas : []
  const liberado = cuotas.map(function (cuota) {
    const monto = numero(cuota.monto)
    return Math.round((cuota.estado === 'pagada' ? monto : Math.min(monto, Math.max(0, cobrado_de_cuota(cuota)))) * 100)
  })
  const no_liberado = cuotas.map(function (cuota, indice) {
    return Math.max(0, Math.round(numero(cuota.monto) * 100) - liberado[indice])
  })
  const a_pagar = repartir_en_centavos(comision.a_pagar, liberado)
  const por_liberar = repartir_en_centavos(comision.por_liberar, no_liberado)
  return cuotas.map(function (cuota, indice) {
    return { a_pagar: a_pagar[indice] / 100, por_liberar: por_liberar[indice] / 100 }
  })
}

/**
 * Cifras de una venta contando solo sus cuotas incluidas por `cuota_en_meses`: importes en la
 * moneda de la venta (nominal, cobrado real, saldo y su corte por cobrar / stand-by), cantidad de
 * cuotas y la comisión estimada de esas cuotas (en la moneda de la comisión, solo si hay vendedor).
 *
 * @param {Object} venta
 * @param {string[]} meses `YYYY-MM` elegidos
 * @param {boolean} con_saldo excluir las cuotas sin saldo
 * @param {boolean} es_dudoso el cliente o la venta son de dudoso cobro
 * @param {boolean} [solo_vencidas=false] contar solo las cuotas vencidas
 * @param {string} [hoy] día de corte `YYYY-MM-DD` (por defecto `hoy_iso()`, capturado una vez por venta)
 * @returns {{moneda: string, total: number, cobrado: number, pendiente: number, por_cobrar: number, en_espera: number, cuotas: number, cuotas_por_cobrar: number, cuotas_en_espera: number, con_comision: boolean, comision_moneda: string, a_pagar: number, por_liberar: number}}
 */
export function cifras_de_venta_en_meses(venta, meses, con_saldo, es_dudoso, solo_vencidas, hoy) {
  /* Día de corte capturado una sola vez para todas las cuotas de la venta. */
  const corte = solo_vencidas ? (hoy || hoy_iso()) : ''
  const cuotas = venta && Array.isArray(venta.cuotas) ? venta.cuotas : []
  const comision = comision_de_venta(venta)
  const reparto = comision.vendedor_admin_id ? repartir_comision_por_cuota(venta) : []
  const cifras = {
    moneda: venta.moneda,
    total: 0,
    cobrado: 0,
    pendiente: 0,
    por_cobrar: 0,
    en_espera: 0,
    cuotas: 0,
    cuotas_por_cobrar: 0,
    cuotas_en_espera: 0,
    con_comision: !!comision.vendedor_admin_id,
    comision_moneda: comision.moneda,
    a_pagar: 0,
    por_liberar: 0,
  }
  cuotas.forEach(function (cuota, indice) {
    if (!cuota_en_meses(cuota, meses, con_saldo, solo_vencidas, corte)) {
      return
    }
    const saldo = saldo_de_cuota(cuota)
    cifras.total += numero(cuota.monto)
    cifras.cobrado += cobrado_de_cuota(cuota)
    cifras.pendiente += saldo
    cifras.cuotas += 1
    if (saldo > 0) {
      cifras[es_dudoso ? 'en_espera' : 'por_cobrar'] += saldo
      cifras[es_dudoso ? 'cuotas_en_espera' : 'cuotas_por_cobrar'] += 1
    }
    if (reparto[indice]) {
      cifras.a_pagar += reparto[indice].a_pagar
      cifras.por_liberar += reparto[indice].por_liberar
    }
  })
  ;['total', 'cobrado', 'pendiente', 'por_cobrar', 'en_espera', 'a_pagar', 'por_liberar'].forEach(function (clave) {
    cifras[clave] = redondear(cifras[clave])
  })
  return cifras
}
