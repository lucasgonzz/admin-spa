/**
 * Cotización del dólar blue que usa SOLO el cargo del paquete de IA de la mensualidad (misión
 * mensualidad-paquete-ia, 11/12/2026). Funciones puras, sin Vue ni red, para poder probarlas con node.
 *
 * Contrato con el backend:
 *  - `GET cobranzas/mensualidades` trae `cotizacion_ia: {valor: number|null, origen: 'api'|'manual'|'no_disponible', fecha: string|null}`.
 *  - `PUT cobranzas/cotizacion-ia` con `{valor: number|null}` (null vuelve al promedio automático) y
 *    contesta `{cotizacion_ia: <igual>}`.
 *  - La fila de cliente trae `paquete_ia: {nombre: string, importe: number|null} | null`.
 */

/**
 * Normaliza la `cotizacion_ia` de la API a un objeto con todas las claves, también con una API vieja que
 * no la manda (queda «no disponible», sin romper la pantalla).
 *
 * @param {*} bruto
 * @returns {{valor: (number|null), origen: string, fecha: (string|null), informada: boolean}} `informada` es
 *   false cuando la API no mandó la clave (distinto de «no disponible»).
 */
export function normalizar_cotizacion(bruto) {
  if (!bruto || typeof bruto !== 'object') {
    return { valor: null, origen: 'no_disponible', fecha: null, informada: false }
  }
  const numero = bruto.valor === null || bruto.valor === undefined || bruto.valor === '' ? null : Number(bruto.valor)
  const valor = numero !== null && Number.isFinite(numero) && numero > 0 ? numero : null
  let origen = bruto.origen === 'api' || bruto.origen === 'manual' ? bruto.origen : 'no_disponible'
  if (valor === null) {
    origen = 'no_disponible'
  }
  return { valor: valor, origen: origen, fecha: bruto.fecha ? String(bruto.fecha) : null, informada: true }
}

/**
 * Valida el texto que escribió el operador como cotización manual: pesos por USD, positivo y con hasta dos
 * decimales (coma o punto como separador decimal; sin separador de miles).
 *
 * @param {*} texto
 * @returns {{ok: boolean, valor: (number|null), error: (string|null)}}
 */
export function validar_cotizacion_manual(texto) {
  const limpio = String(texto === null || texto === undefined ? '' : texto).trim().replace(',', '.')
  if (limpio === '') {
    return { ok: false, valor: null, error: 'Ingresá la cotización en pesos por dólar.' }
  }
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) {
    return { ok: false, valor: null, error: 'Usá solo números, con hasta dos decimales (por ejemplo 1500,50).' }
  }
  const valor = Number(limpio)
  if (!(valor > 0)) {
    return { ok: false, valor: null, error: 'La cotización tiene que ser mayor a cero.' }
  }
  return { ok: true, valor: valor, error: null }
}

/**
 * Pesos por dólar para mostrar: separador de miles y dos decimales (`1500` → `1.500,00`).
 *
 * @param {number|null|undefined} valor
 * @returns {string} `—` si no hay valor
 */
export function formatear_cotizacion(valor) {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) {
    return '—'
  }
  return Number(valor).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * Texto de dónde sale la cotización vigente.
 *
 * @param {{origen: string}} cotizacion salida de `normalizar_cotizacion`
 * @returns {string}
 */
export function texto_origen(cotizacion) {
  if (cotizacion.origen === 'manual') {
    return 'Manual'
  }
  if (cotizacion.origen === 'api') {
    return 'Automática: promedio compra/venta del blue'
  }
  return 'No disponible'
}

/**
 * Cómo se muestra el desglose del paquete de IA en una fila o período.
 *
 * @param {*} paquete `paquete_ia` de la API (`{nombre, importe}`) o null
 * @param {function(number): string} formato formatea pesos (p. ej. `format_plata`)
 * @returns {{texto: string, sin_cotizacion: boolean}|null} null si no hay paquete que cobrar
 */
export function desglose_paquete(paquete, formato) {
  if (!paquete || typeof paquete !== 'object') {
    return null
  }
  const nombre = paquete.nombre ? String(paquete.nombre) : 'Paquete de IA'
  const importe = paquete.importe === null || paquete.importe === undefined ? null : Number(paquete.importe)
  if (importe === null || !Number.isFinite(importe)) {
    return { texto: nombre + ': sin cotización', sin_cotizacion: true }
  }
  return { texto: 'incluye ' + nombre + ' ' + formato(importe), sin_cotizacion: false }
}

/**
 * Monto esperado para precargar el modal de pago: el del período si lo hay; si no, el total de la fila,
 * salvo que el paquete de IA esté elegible y sin cotización (el total sería sólo la base y se cobraría de
 * menos): en ese caso null y el operador carga el monto a mano.
 *
 * @param {{monto_esperado: (number|null|undefined)}|null} estado estado del mes
 * @param {{total_mensualidad: (number|null|undefined), paquete_ia: *}} cliente fila de la tabla
 * @returns {number|null}
 */
export function monto_esperado_para_pago(estado, cliente) {
  if (estado && estado.monto_esperado !== null && estado.monto_esperado !== undefined) {
    return estado.monto_esperado
  }
  const paquete = cliente && cliente.paquete_ia
  if (paquete && typeof paquete === 'object' && (paquete.importe === null || paquete.importe === undefined)) {
    return null
  }
  return cliente && cliente.total_mensualidad !== undefined ? cliente.total_mensualidad : null
}

/**
 * Importe estimado de la tarjeta Facturación para el período elegido. El período cargado manda; la ficha
 * (snapshot) sólo se usa si el período no está cargado o la API vieja no informa `paquete_ia` en él, y
 * nunca para inferir el cargo histórico de un período que dice `paquete_ia: null`.
 *
 * - Con factura emitida en el período: el importe confirmado de la factura (`importe_total`) y `facturado`.
 * - Con paquete de IA sin cotización: importe null (no se cae a la base del ERP) y `sin_cotizacion`.
 *
 * @param {{monto_esperado: *, paquete_ia: *, factura: *}|null|undefined} periodo estado del mes elegido
 * @param {{total_mensualidad: number, paquete_ia: *, total_con_paquete_ia: (number|null)}} ficha lo último del snapshot
 * @returns {{importe: (number|null), paquete: *, facturado: boolean, sin_cotizacion: boolean}}
 */
export function total_a_facturar(periodo, ficha) {
  const factura = periodo && periodo.factura
  if (factura && factura.importe_total !== null && factura.importe_total !== undefined && Number.isFinite(Number(factura.importe_total))) {
    return { importe: Number(factura.importe_total), paquete: periodo.paquete_ia === undefined ? null : periodo.paquete_ia, facturado: true, sin_cotizacion: false }
  }
  const del_periodo = !!periodo && periodo.paquete_ia !== undefined
  const paquete = del_periodo ? periodo.paquete_ia : ficha.paquete_ia
  // Con el paquete del período en null el total es la base: no se usa el total con paquete de la ficha actual.
  const total = !del_periodo && ficha.total_con_paquete_ia !== null && ficha.total_con_paquete_ia !== undefined
    ? ficha.total_con_paquete_ia
    : ficha.total_mensualidad
  const importe = monto_esperado_para_pago(periodo || null, { total_mensualidad: total, paquete_ia: paquete })
  return { importe: importe, paquete: paquete === undefined ? null : paquete, facturado: false, sin_cotizacion: importe === null && !!paquete }
}

/**
 * Fila del paquete de IA y total estimado de la tabla de conceptos de la ficha (MensualidadTab).
 * El importe en pesos lo manda el backend (`snapshot_paquete_ia.importe`): no se reconvierte con el USD.
 * La suma se redondea a centavos para no arrastrar error de coma flotante.
 *
 * @param {number} base total local de la mensualidad sin paquete
 * @param {*} paquete snapshot `{nombre, moneda, precio_usd, precio_ars, cotizacion, importe}` del backend, o null/undefined
 *   (API vieja: sin `moneda` ni `precio_ars` se trata como USD)
 * @returns {{fila: (Object|null), total: (number|null), con_paquete: boolean}} sin paquete: fila null y total = base;
 *   con paquete sin importe: fila con `sin_cotizacion` y total null (no se suma cero)
 */
export function desglose_tabla_ficha(base, paquete) {
  if (!paquete || typeof paquete !== 'object') {
    return { fila: null, total: base, con_paquete: false }
  }
  // Número finito o null (vacío, undefined o basura).
  const a_numero = function (valor) {
    if (valor === null || valor === undefined || valor === '') {
      return null
    }
    const numero = Number(valor)
    return Number.isFinite(numero) ? numero : null
  }
  const importe = a_numero(paquete.importe)
  // Cargo fijo en pesos (`moneda: 'ARS'`): no depende de cotización, así que el importe disponible alcanza.
  const moneda = paquete.moneda === 'ARS' ? 'ARS' : 'USD'
  const fila = {
    nombre: paquete.nombre ? String(paquete.nombre) : 'Paquete de IA',
    moneda: moneda,
    precio_usd: a_numero(paquete.precio_usd),
    precio_ars: a_numero(paquete.precio_ars),
    cotizacion: a_numero(paquete.cotizacion),
    importe: importe,
    sin_cotizacion: importe === null,
  }
  const total = importe === null ? null : Math.round((base + importe) * 100) / 100
  return { fila: fila, total: total, con_paquete: true }
}

/**
 * Texto de la columna de precio de la fila del paquete en la tabla de la ficha: `$ 25.000 (fijo)` con cargo en
 * pesos, `US$ 100,00` con precio en dólares y un guion si no se conoce el precio.
 *
 * @param {{moneda: string, precio_usd: (number|null), precio_ars: (number|null)}} fila Fila de `desglose_tabla_ficha`.
 * @returns {string}
 */
export function texto_precio_fila_paquete(fila) {
  if (fila.moneda === 'ARS' && fila.precio_ars !== null) {
    return '$ ' + Number(fila.precio_ars).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + ' (fijo)'
  }
  return fila.precio_usd !== null ? 'US$ ' + formatear_cotizacion(fila.precio_usd) : '—'
}
