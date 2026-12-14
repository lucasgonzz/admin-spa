/**
 * Comprobante de un pago de mensualidad (misión pagos-mensualidades-martin).
 *
 * El comprobante es una captura de transferencia con datos bancarios: el backend lo guarda en un
 * disco privado y NO devuelve ninguna URL pública ni firmada. La única forma de verlo es pedirlo
 * con el cliente axios (que ya lleva el token) como `blob`, y mostrarlo con una URL local del
 * navegador (`URL.createObjectURL`). Por eso el DOM nunca contiene una dirección del archivo.
 */

/** Tamaño máximo que acepta el backend para un comprobante (8 MB). */
export const MAX_BYTES_COMPROBANTE = 8 * 1024 * 1024

/** Tipos que acepta el backend (se verifican de nuevo por contenido allá). */
export const TIPOS_COMPROBANTE = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

/**
 * Ruta (relativa al prefijo /api/admin) del comprobante de un pago.
 *
 * @param {number|string} client_id
 * @param {number|string} pago_id
 * @returns {string}
 */
export function url_comprobante(client_id, pago_id) {
  return '/client/' + client_id + '/mensualidad/pagos/' + pago_id + '/comprobante'
}

/**
 * Baja el comprobante como blob con el cliente axios recibido (autenticado).
 *
 * @param {{get: Function}} api cliente axios (se inyecta para poder probarlo)
 * @param {number|string} client_id
 * @param {number|string} pago_id
 * @returns {Promise<Blob>}
 */
export function pedir_comprobante(api, client_id, pago_id) {
  return api
    .get(url_comprobante(client_id, pago_id), { responseType: 'blob', silent_error: true })
    .then(function (res) {
      return res.data
    })
}

/**
 * Valida un archivo elegido a mano antes de mandarlo; el backend vuelve a validar.
 *
 * @param {File|Blob|null} archivo
 * @returns {string} Mensaje de error, o '' si sirve.
 */
export function error_de_archivo(archivo) {
  if (!archivo) {
    return ''
  }
  if (archivo.type && TIPOS_COMPROBANTE.indexOf(archivo.type) === -1) {
    return 'El comprobante tiene que ser una imagen (JPG, PNG, WEBP) o un PDF.'
  }
  if (archivo.size > MAX_BYTES_COMPROBANTE) {
    return 'El comprobante pesa más de 8 MB.'
  }
  return ''
}
