<template>
  <div class="container-fluid py-3 videos-a-editar">
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
      <div>
        <h2 class="h4 mb-1 videos-a-editar-titulo">Videos a editar</h2>
        <p class="text-muted small mb-0">Los crudos que subieron los comercios. Reservá uno, descargalo, editalo y subí el resultado; o rechazalo con una nota.</p>
      </div>
      <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="cargando" @click="cargar"><i class="bi bi-arrow-clockwise me-1" />Actualizar</button>
    </div>

    <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
    <div v-if="aviso" class="alert alert-success" role="status">{{ aviso }}</div>
    <div v-if="cargando && !videos.length" class="text-muted small mb-3" role="status">Cargando los videos…</div>

    <subida-del-editado
      v-if="subiendo_video && leases[subiendo_video.id]"
      class="mb-3"
      :video="subiendo_video"
      :lease_token="leases[subiendo_video.id]"
      @listo="al_terminar_la_subida"
      @cerrar="subiendo_video = null"
      @lease_vencido="al_vencer_el_lease"
    />

    <lista-de-videos
      :videos="videos"
      :leases="leases"
      :ocupado_id="ocupado_id"
      @descargar="descargar_crudo"
      @reservar="reservar"
      @subir="subiendo_video = $event"
      @rechazar="rechazar"
    />
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import ListaDeVideos from '@/components/meta-videos/ListaDeVideos.vue'
import SubidaDelEditado from '@/components/meta-videos/SubidaDelEditado.vue'
import { CLAVE_LEASE, WORKER_ID, renovar_lease } from '@/utils/lease_de_video'

/**
 * «Videos a editar» (misión meta-campanas-agente, E4): la cola de edición de los crudos de video que suben los comercios.
 * Habla con `admin/meta-videos/*` de admin-api. Las reservas (`lease_token`) se guardan en localStorage por video: tras
 * recargar la página, «Reservar» renueva la misma reserva y «Subir editado» retoma desde las partes que ya llegaron.
 */
export default {
  name: 'ViewVideosAEditar',
  components: { ListaDeVideos, SubidaDelEditado },
  data() {
    return {
      // Filas de `GET meta-videos`.
      videos: [],
      // lease_token por id de video.
      leases: {},
      // Video al que se le está subiendo el editado (muestra el formulario de subida).
      subiendo_video: null,
      // Video con una acción en curso (bloquea sus botones).
      ocupado_id: null,
      cargando: false,
      error: '',
      aviso: '',
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    /**
     * Trae la lista de videos y recupera de localStorage las reservas de los que siguen `editando`.
     *
     * @returns {void}
     */
    cargar() {
      this.cargando = true
      this.error = ''
      api
        .get('/meta-videos', { silent_error: true })
        .then((res) => {
          this.videos = res.data.videos || []
          const leases = {}
          this.videos.forEach((video) => {
            const guardado = video.estado === 'editando' ? window.localStorage.getItem(CLAVE_LEASE + video.id) : null
            if (guardado) {
              leases[video.id] = guardado
            }
          })
          this.leases = leases
        })
        .catch((error) => {
          this.error = resolve_error_message(error)
        })
        .finally(() => {
          this.cargando = false
        })
    },

    /**
     * Pide el enlace firmado del crudo y lo abre para descargarlo.
     *
     * @param {Object} video
     * @returns {void}
     */
    descargar_crudo(video) {
      this.ocupado_id = video.id
      this.error = ''
      api
        .get('/meta-videos/' + video.id + '/crudo/enlace', { silent_error: true })
        .then((res) => {
          window.open(res.data.url, '_blank', 'noopener')
        })
        .catch((error) => {
          this.error = this.mensaje_de(error)
        })
        .finally(() => {
          this.ocupado_id = null
        })
    },

    /**
     * Reserva el video (lo deja `editando`). Si esta pantalla ya tenía una reserva guardada la manda para renovarla.
     * 409 `no_en_cola` y 423 `reservado_por_otro` se explican en castellano y recargan la lista.
     *
     * @param {Object} video
     * @returns {void}
     */
    reservar(video) {
      this.ocupado_id = video.id
      this.error = ''
      this.aviso = ''
      const cuerpo = { worker_id: WORKER_ID }
      const guardado = window.localStorage.getItem(CLAVE_LEASE + video.id)
      if (guardado) {
        cuerpo.lease_token = guardado
      }
      api
        .post('/meta-videos/' + video.id + '/reservar', cuerpo, { silent_error: true })
        .then((res) => {
          window.localStorage.setItem(CLAVE_LEASE + video.id, res.data.lease_token)
          this.aviso = 'Video reservado: tenés tiempo de editarlo y subirlo.'
          this.cargar()
        })
        .catch((error) => {
          // Si otro tomó el video, el token guardado ya no sirve y no debe seguir habilitando «Subir editado».
          if (error && error.response && guardado) {
            window.localStorage.removeItem(CLAVE_LEASE + video.id)
          }
          this.error = this.mensaje_de(error)
          this.cargar()
        })
        .finally(() => {
          this.ocupado_id = null
        })
    },

    /**
     * Rechaza el video con una nota (lo ve el comercio). Manda la reserva si esta pantalla la tiene.
     *
     * @param {{ video: Object, nota: string }} datos
     * @returns {void}
     */
    rechazar(datos) {
      this.ocupado_id = datos.video.id
      this.error = ''
      this.aviso = ''
      const cuerpo = { nota: datos.nota }
      if (this.leases[datos.video.id]) {
        cuerpo.lease_token = this.leases[datos.video.id]
      }
      api
        .post('/meta-videos/' + datos.video.id + '/rechazar', cuerpo, { silent_error: true })
        .then(() => {
          window.localStorage.removeItem(CLAVE_LEASE + datos.video.id)
          this.aviso = 'Video rechazado. El comercio ve tu nota.'
          this.cargar()
        })
        .catch((error) => {
          this.error = this.mensaje_de(error)
        })
        .finally(() => {
          this.ocupado_id = null
        })
    },

    /**
     * El editado quedó subido: se olvida la reserva, se cierra el formulario y se recarga la lista.
     *
     * @returns {void}
     */
    al_terminar_la_subida() {
      if (this.subiendo_video) {
        window.localStorage.removeItem(CLAVE_LEASE + this.subiendo_video.id)
      }
      this.aviso = 'Editado subido. El video quedó listo para el comercio.'
      this.subiendo_video = null
      this.cargar()
    },

    /**
     * El lease venció (423 al subir): primero se intenta renovar la reserva con el MISMO token (el servidor la conserva, con sus
     * partes, mientras nadie más haya tomado el video). El token se borra de localStorage sólo si la renovación falla porque
     * otro lo tomó; en ese caso se cierra el formulario y se recarga la lista.
     *
     * @param {function(string): void} [avisar] Callback del formulario de subida: recibe cómo salió la renovación.
     * @returns {void}
     */
    al_vencer_el_lease(avisar) {
      const video = this.subiendo_video
      if (!video) {
        return
      }
      renovar_lease(video.id).then((resultado) => {
        if (typeof avisar === 'function') {
          avisar(resultado)
        }
        if (resultado === 'renovada' || resultado === 'nueva') {
          // El token quedó (o cambió) en localStorage: se vuelve a leer para que el formulario siga abierto y se pueda retomar.
          this.leases = Object.assign({}, this.leases, { [video.id]: window.localStorage.getItem(CLAVE_LEASE + video.id) })
          this.aviso = resultado === 'renovada' ? 'Reserva renovada: tocá «Retomar» para seguir con las partes que faltan.' : 'La reserva se había liberado: se tomó de nuevo.'
        } else if (resultado === 'perdida') {
          this.subiendo_video = null
          this.error = 'Otra persona tomó el video mientras tanto: ya no se puede subir desde acá.'
          this.cargar()
        }
      })
    },

    /**
     * Explica en castellano los códigos de la cola (`no_en_cola`, `reservado_por_otro`, `lease_invalido`, `crudo_borrado`).
     *
     * @param {Object} error Error de axios.
     * @returns {string}
     */
    mensaje_de(error) {
      const datos = error && error.response ? error.response.data || {} : {}
      const textos = {
        no_en_cola: 'Ese video ya no está en la cola: alguien lo tomó o ya se resolvió.',
        reservado_por_otro: 'Otra persona lo tiene reservado en este momento.',
        lease_invalido: 'La reserva venció. Reservá el video de nuevo.',
        crudo_borrado: 'El crudo ya se borró del servidor (pasaron más de 30 días).',
      }
      return textos[datos.code] || resolve_error_message(error)
    },
  },
}
</script>

<style scoped>
.videos-a-editar { min-width: 0; }
/* El título de la vista lleva margen vertical (regla de interfaz de ComercioCity). */
.videos-a-editar-titulo { margin: 12px 0; }
</style>
