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
