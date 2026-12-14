/**
 * Reserva (lease) de los videos de «Videos a editar» (misión meta-campanas-agente, etapa E4, ronda 2).
 *
 * El token de cada reserva se guarda en localStorage de esta pantalla (`meta_videos_lease_{id}`). Si Lucas se toma una pausa
 * más larga que el lease, el servidor sigue reconociendo ese token mientras nadie más haya tomado el video: «reservar» con el
 * mismo token lo renueva y conserva las partes que ya subió. Sólo si otro lo tomó el token deja de servir y se borra.
 */
import api from '@/utils/axios'

/** Prefijo de localStorage donde se guarda la reserva de cada video. */
export const CLAVE_LEASE = 'meta_videos_lease_'

/** Nombre con el que esta pantalla se identifica al reservar (el lease es por worker). */
export const WORKER_ID = 'admin-spa'

/**
 * Intenta renovar la reserva guardada de un video con el MISMO token.
 *
 * @param {number|string} id Video de la cola.
 * @param {{ storage?: Storage }} [opciones] `storage` reemplaza a `window.localStorage` (para pruebas).
 * @returns {Promise<'renovada'|'nueva'|'perdida'|'sin_conexion'>}
 *   - `renovada`: el servidor devolvió el mismo token; las partes ya subidas siguen ahí.
 *   - `nueva`: el servidor emitió otro token (la reserva se había liberado); se guarda el nuevo y se sube desde cero.
 *   - `perdida`: no había token o otro tomó el video (423/409/404); el token guardado se borra.
 *   - `sin_conexion`: no hubo respuesta del servidor; el token se conserva para volver a intentar.
 */
export function renovar_lease(id, opciones) {
  const storage = opciones && opciones.storage ? opciones.storage : window.localStorage
  const guardado = storage.getItem(CLAVE_LEASE + id)
  if (!guardado) {
    return Promise.resolve('perdida')
  }
  return api
    .post('/meta-videos/' + id + '/reservar', { worker_id: WORKER_ID, lease_token: guardado }, { silent_error: true })
    .then(function (res) {
      const token = res && res.data ? res.data.lease_token : null
      if (!token) {
        storage.removeItem(CLAVE_LEASE + id)
        return 'perdida'
      }
      storage.setItem(CLAVE_LEASE + id, token)
      return token === guardado ? 'renovada' : 'nueva'
    })
    .catch(function (error) {
      if (error && error.response) {
        // Otro worker lo tomó (o ya no está en la cola): ese token no sirve más.
        storage.removeItem(CLAVE_LEASE + id)
        return 'perdida'
      }
      return 'sin_conexion'
    })
}

/**
 * Si esta pantalla puede subir el editado de un video: está `editando` y la pantalla tiene el token de ESE video.
 *
 * @param {Object} video Fila de `GET meta-videos`.
 * @param {Object<string, string>} leases Tokens de esta pantalla por id de video.
 * @returns {boolean}
 */
export function puede_subir_editado(video, leases) {
  return !!video && video.estado === 'editando' && !!leases && !!leases[video.id]
}
