/**
 * Subida por partes del video EDITADO (misión meta-campanas-agente, etapa E4, «Videos a editar»).
 *
 * Lucas reserva un video de la cola (queda `editando` con un `lease_token`), lo edita y sube el resultado a admin-api por
 * `meta-videos/{id}/editado/iniciar`, `…/editado/partes` y `…/editado/completar` (prefijo `/api/admin`, ya puesto por axios).
 * Es el mismo molde que `subida_de_grabacion.js` (copiado, no generalizado) con tres diferencias:
 *  - el tamaño de parte lo manda el SERVIDOR en «iniciar» (`parte_bytes`), no está fijo acá;
 *  - cada parte viaja con su sha256 (`crypto.subtle`), que el servidor vuelve a calcular y compara;
 *  - es retomable: «iniciar» devuelve `partes_recibidas`, y sólo se mandan las partes que faltan. Si la subida se corta, basta
 *    con volver a llamar a `subir_video_editado` con el mismo archivo y el mismo lease.
 *
 * Códigos que corta sin reintentar: 404 (no existe), 409 (estado), 413 (demasiado grande), 422 (parte dañada o inválida) y
 * 423 (`lease_invalido`: la reserva venció o es de otro; hay que reservar de nuevo).
 */
import api from '@/utils/axios'

/** Cuántas veces se intenta subir cada parte antes de rendirse (una mala señal no tira la subida entera). */
export const INTENTOS_POR_PARTE = 3

/** Estados HTTP que no se reintentan: repetir el pedido no los arregla. */
const ESTADOS_SIN_REINTENTO = [404, 409, 413, 422, 423]

/** Tipos de video que acepta el servidor para el editado, y la extensión con la que se reconoce cada uno. */
const MIMES_POR_EXTENSION = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' }

/**
 * El mime del archivo elegido para mandarlo en «iniciar»: el que informa el navegador si es uno admitido; si no, el que
 * corresponde a su extensión; si tampoco, null (el servidor usa entonces el del crudo).
 *
 * @param {File} archivo
 * @returns {string|null} `video/mp4`, `video/quicktime`, `video/webm` o null.
 */
export function mime_del_archivo(archivo) {
  const informado = archivo && archivo.type ? String(archivo.type).toLowerCase() : ''
  if (Object.values(MIMES_POR_EXTENSION).indexOf(informado) !== -1) {
    return informado
  }
  const nombre = archivo && archivo.name ? String(archivo.name).toLowerCase() : ''
  const extension = nombre.indexOf('.') === -1 ? '' : nombre.split('.').pop()
  return MIMES_POR_EXTENSION[extension] || null
}

/**
 * Parte un archivo de `bytes` bytes en partes de `parte_bytes` (la última, lo que sobre).
 *
 * @param {number} bytes Tamaño del archivo.
 * @param {number} parte_bytes Tamaño de parte que fijó el servidor.
 * @returns {Array<{ indice: number, desde: number, hasta: number, bytes: number }>} `hasta` es exclusivo (se usa con `Blob.slice(desde, hasta)`).
 */
export function partir_en_partes(bytes, parte_bytes) {
  const partes = []
  const total = Number(bytes) > 0 ? Number(bytes) : 0
  const tamano = Number(parte_bytes) > 0 ? Number(parte_bytes) : 0
  if (tamano === 0) {
    return partes
  }
  for (let desde = 0; desde < total; desde += tamano) {
    const hasta = Math.min(desde + tamano, total)
    partes.push({ indice: partes.length, desde: desde, hasta: hasta, bytes: hasta - desde })
  }
  return partes
}

/**
 * sha256 hexadecimal del contenido de una parte.
 *
 * @param {Blob} trozo Parte del archivo (`archivo.slice(desde, hasta)`).
 * @returns {Promise<string>} 64 caracteres hexadecimales en minúscula.
 */
export function sha256_de(trozo) {
  return trozo
    .arrayBuffer()
    .then(function (contenido) {
      return crypto.subtle.digest('SHA-256', contenido)
    })
    .then(function (resumen) {
      return Array.prototype.map
        .call(new Uint8Array(resumen), function (byte) {
          return byte.toString(16).padStart(2, '0')
        })
        .join('')
    })
}

/**
 * Manda UNA parte con su sha256, con reintentos (los errores de la lista `ESTADOS_SIN_REINTENTO` cortan en el acto).
 *
 * @param {number|string} id Video de la cola.
 * @param {string} lease_token Reserva vigente.
 * @param {File} archivo Archivo elegido.
 * @param {{ indice: number, desde: number, hasta: number }} parte La parte a mandar.
 * @param {number} intento Número de intento (desde 1).
 * @param {number} espera_ms Espera base entre intentos (se multiplica por el número de intento).
 * @returns {Promise<void>}
 */
function mandar_la_parte(id, lease_token, archivo, parte, intento, espera_ms) {
  const trozo = archivo.slice(parte.desde, parte.hasta)
  return sha256_de(trozo).then(function (sha256) {
    const cuerpo = new FormData()
    cuerpo.append('lease_token', lease_token)
    cuerpo.append('indice', String(parte.indice))
    cuerpo.append('sha256', sha256)
    cuerpo.append('parte', trozo, 'parte.bin')
    return api
      .post('/meta-videos/' + id + '/editado/partes', cuerpo, { headers: { 'Content-Type': 'multipart/form-data' }, silent_error: true })
      .then(function () {
        return null
      })
      .catch(function (error) {
        const status = error && error.response ? error.response.status : 0
        if (intento >= INTENTOS_POR_PARTE || ESTADOS_SIN_REINTENTO.indexOf(status) !== -1) {
          throw error
        }
        return new Promise(function (resolve) {
          setTimeout(resolve, espera_ms * intento)
        }).then(function () {
          return mandar_la_parte(id, lease_token, archivo, parte, intento + 1, espera_ms)
        })
      })
  })
}

/**
 * Sube las partes que faltan, en orden y de a una.
 *
 * @param {number|string} id
 * @param {string} lease_token
 * @param {File} archivo
 * @param {Array<Object>} faltantes Partes (salida de `partir_en_partes`) que el servidor todavía no tiene.
 * @param {number} posicion Parte que toca dentro de `faltantes`.
 * @param {number} espera_ms
 * @param {function(): void} al_terminar_una Se llama después de cada parte subida.
 * @returns {Promise<void>}
 */
function subir_las_partes(id, lease_token, archivo, faltantes, posicion, espera_ms, al_terminar_una) {
  if (posicion >= faltantes.length) {
    return Promise.resolve()
  }
  return mandar_la_parte(id, lease_token, archivo, faltantes[posicion], 1, espera_ms).then(function () {
    al_terminar_una()
    return subir_las_partes(id, lease_token, archivo, faltantes, posicion + 1, espera_ms, al_terminar_una)
  })
}

/**
 * Sube el editado de un video reservado: inicia (o retoma), manda las partes que faltan y completa.
 *
 * @param {{ id: (number|string), lease_token: string, archivo: File, al_avanzar: function(number, number): void,
 *           duracion_segundos?: number, espera_ms?: number, mime_del_crudo?: string }} datos
 *        `al_avanzar(hechas, total)` cuenta también las partes que el servidor ya tenía. `espera_ms` (por defecto 1000) es la
 *        espera base entre reintentos de una parte. `mime_del_crudo` es el `mime` de la fila: el del archivo elegido se manda
 *        en «iniciar» sólo si es otro.
 * @returns {Promise<{ estado: string, sha256: string }>} El video queda `editado`. Rechaza con el error de axios (`response.status`
 *          y `response.data.code`, por ejemplo `lease_invalido`); para retomar se vuelve a llamar con los mismos datos.
 */
export function subir_video_editado(datos) {
  const espera_ms = datos.espera_ms === undefined ? 1000 : datos.espera_ms
  const lease_token = datos.lease_token
  const base = '/meta-videos/' + datos.id + '/editado'
  let recibidas = []
  let total = 0
  // El editado se guarda y se sirve con su propio tipo de video (puede no ser el del crudo).
  const cuerpo_iniciar = { lease_token: lease_token, bytes: datos.archivo.size }
  // Se manda cuando difiere del crudo (el servidor usa el del crudo si no llega nada); sin dato del crudo se supone mp4.
  const mime = mime_del_archivo(datos.archivo)
  if (mime && mime !== (datos.mime_del_crudo || 'video/mp4')) {
    cuerpo_iniciar.mime = mime
  }
  return api
    .post(base + '/iniciar', cuerpo_iniciar, { silent_error: true })
    .then(function (res) {
      const partes = partir_en_partes(datos.archivo.size, res.data.parte_bytes)
      recibidas = res.data.partes_recibidas || []
      total = partes.length
      const faltantes = partes.filter(function (parte) {
        return recibidas.indexOf(parte.indice) === -1
      })
      let hechas = total - faltantes.length
      datos.al_avanzar(hechas, total)
      return subir_las_partes(datos.id, lease_token, datos.archivo, faltantes, 0, espera_ms, function () {
        hechas += 1
        datos.al_avanzar(hechas, total)
      })
    })
    .then(function () {
      const cuerpo = { lease_token: lease_token }
      if (datos.duracion_segundos) {
        cuerpo.duracion_segundos = datos.duracion_segundos
      }
      return api.post(base + '/completar', cuerpo, { silent_error: true })
    })
    .then(function (res) {
      return res.data
    })
}
