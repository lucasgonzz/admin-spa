<template>
  <div class="lista-videos">
    <div v-if="!videos.length" class="alert alert-light border mb-0">Todavía no hay videos para editar. Aparecen acá cuando un comercio termina de subir el crudo.</div>
    <div v-else class="table-responsive">
      <table class="table table-sm align-middle lista-videos-tabla">
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Archivo</th>
            <th>Etapa</th>
            <th>Guion</th>
            <th>Estado</th>
            <th>Fechas</th>
            <th class="text-end">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="video in videos" :key="video.id">
            <tr>
              <td class="lista-videos-ajustar">{{ video.cliente || 'Cliente ' + video.client_id }}</td>
              <td class="lista-videos-ajustar">
                {{ video.nombre_archivo }}
                <small class="d-block text-muted">{{ tamano_en_palabras(video.bytes) }}</small>
              </td>
              <td>{{ etiqueta_de_etapa(video.etapa) }}</td>
              <td class="lista-videos-guion">
                <details v-if="video.guion">
                  <summary class="small">Ver guion</summary>
                  <p class="small mb-0 lista-videos-texto">{{ video.guion }}</p>
                </details>
                <span v-else class="text-muted small">Sin guion</span>
                <small v-if="video.notas" class="d-block text-muted lista-videos-texto">Nota del cliente: {{ video.notas }}</small>
              </td>
              <td>
                <span class="badge" :class="clase_de_estado(video.estado)">{{ etiqueta_de_estado(video.estado) }}</span>
                <small v-if="video.estado === 'rechazado' && video.nota" class="d-block text-muted lista-videos-texto">{{ video.nota }}</small>
                <small v-if="video.crudo_borrado" class="d-block text-muted">El crudo ya se borró</small>
              </td>
              <td class="text-nowrap small">
                <span class="d-block">Subido: {{ fecha(video.created_at) }}</span>
                <span v-if="video.resuelto_at" class="d-block">Resuelto: {{ fecha(video.resuelto_at) }}</span>
              </td>
              <td class="text-end">
                <div class="d-flex flex-wrap justify-content-end gap-1">
                  <button v-if="!video.crudo_borrado" type="button" class="btn btn-outline-secondary btn-sm" :disabled="ocupado_id === video.id" @click="$emit('descargar', video)">Descargar crudo</button>
                  <button v-if="puede_reservar(video)" type="button" class="btn btn-outline-primary btn-sm" :disabled="ocupado_id === video.id" @click="$emit('reservar', video)">Reservar</button>
                  <button v-if="puede_subir_editado(video, leases)" type="button" class="btn btn-primary btn-sm" :disabled="ocupado_id === video.id" @click="$emit('subir', video)">Subir editado</button>
                  <span v-else-if="video.estado === 'editando'" class="small text-muted align-self-center">Reservado por {{ video.worker_id || 'otra persona' }}</span>
                  <button v-if="puede_rechazar(video)" type="button" class="btn btn-outline-danger btn-sm" :disabled="ocupado_id === video.id" @click="abrir_rechazo(video)">Rechazar</button>
                </div>
              </td>
            </tr>
            <tr v-if="rechazando_id === video.id">
              <td colspan="7">
                <label :for="'rechazo-' + video.id" class="form-label small">Motivo del rechazo (lo ve el comercio)</label>
                <textarea :id="'rechazo-' + video.id" v-model="nota_de_rechazo" class="form-control mb-2" rows="2" maxlength="1000" />
                <div class="d-flex gap-2">
                  <button type="button" class="btn btn-danger btn-sm" :disabled="!nota_de_rechazo.trim()" @click="confirmar_rechazo(video)">Rechazar el video</button>
                  <button type="button" class="btn btn-outline-secondary btn-sm" @click="rechazando_id = null">Cancelar</button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
import { puede_subir_editado } from '@/utils/lease_de_video'

/**
 * Tabla de «Videos a editar» (misión meta-campanas-agente, E4): una fila por video con cliente, archivo, etapa, guion, estado y
 * fechas, y las acciones de Lucas. No llama a la API: avisa con eventos y el padre (`views/VideosAEditar.vue`) hace los pedidos.
 *
 * Props: `videos` (filas de `GET meta-videos`), `leases` (tokens de reserva de esta pantalla por id: sin el token de un video no
 * se ofrece «Subir editado», se muestra quién lo tiene reservado) y `ocupado_id` (id con una acción en curso, para bloquear sus botones).
 * Eventos: `descargar`, `reservar`, `subir` (con la fila) y `rechazar` (`{ video, nota }`).
 */
export default {
  name: 'ListaDeVideos',
  props: {
    videos: { type: Array, default: () => [] },
    leases: { type: Object, default: () => ({}) },
    ocupado_id: { type: Number, default: null },
  },
  emits: ['descargar', 'reservar', 'subir', 'rechazar'],
  data() {
    return {
      // Video cuyo formulario de rechazo está abierto.
      rechazando_id: null,
      // Motivo escrito en ese formulario.
      nota_de_rechazo: '',
    }
  },
  methods: {
    puede_subir_editado,

    /**
     * Si el video se puede reservar: está en cola, o está editando con el lease vencido (otra persona lo puede tomar).
     *
     * @param {Object} video
     * @returns {boolean}
     */
    puede_reservar(video) {
      return video.estado === 'en_cola' || (video.estado === 'editando' && !!video.lease_expires_at && new Date(video.lease_expires_at) <= new Date())
    },

    /**
     * Si el video se puede rechazar: sólo en cola o editando (el servidor además cierra los demás casos).
     *
     * @param {Object} video
     * @returns {boolean}
     */
    puede_rechazar(video) {
      return video.estado === 'en_cola' || video.estado === 'editando'
    },

    /**
     * Abre el formulario de rechazo de un video.
     *
     * @param {Object} video
     * @returns {void}
     */
    abrir_rechazo(video) {
      this.rechazando_id = video.id
      this.nota_de_rechazo = ''
    },

    /**
     * Manda el rechazo con la nota y cierra el formulario.
     *
     * @param {Object} video
     * @returns {void}
     */
    confirmar_rechazo(video) {
      this.$emit('rechazar', { video: video, nota: this.nota_de_rechazo.trim() })
      this.rechazando_id = null
      this.nota_de_rechazo = ''
    },

    /**
     * Texto del estado del video.
     *
     * @param {string} estado
     * @returns {string}
     */
    etiqueta_de_estado(estado) {
      const etiquetas = { en_cola: 'En cola', editando: 'Editando', editado: 'Editado', rechazado: 'Rechazado', abandonado: 'Abandonado' }
      return etiquetas[estado] || estado
    },

    /**
     * Clase de Bootstrap del distintivo de estado.
     *
     * @param {string} estado
     * @returns {string}
     */
    clase_de_estado(estado) {
      const clases = { en_cola: 'text-bg-warning', editando: 'text-bg-info', editado: 'text-bg-success', rechazado: 'text-bg-danger' }
      return clases[estado] || 'text-bg-secondary'
    },

    /**
     * Texto de la etapa del embudo a la que apunta el video.
     *
     * @param {string|null} etapa
     * @returns {string}
     */
    etiqueta_de_etapa(etapa) {
      const etiquetas = { frio: 'Frío', remarketing: 'Remarketing', carrito: 'Carrito', contenido: 'Contenido' }
      return etapa ? etiquetas[etapa] || etapa : '—'
    },

    /**
     * Pasa bytes a megabytes para mostrar («10,5 MB»).
     *
     * @param {number} bytes
     * @returns {string}
     */
    tamano_en_palabras(bytes) {
      const megas = Number(bytes || 0) / 1048576
      return (Math.round(megas * 10) / 10).toString().replace('.', ',') + ' MB'
    },

    /**
     * Fecha y hora corta en horario argentino.
     *
     * @param {string|null} valor Fecha ISO-8601.
     * @returns {string}
     */
    fecha(valor) {
      return valor ? new Date(valor).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }) : '—'
    },
  },
}
</script>

<style scoped>
.lista-videos { min-width: 0; }
.lista-videos-tabla { min-width: 760px; }
.lista-videos-tabla th { font-size: .78rem; color: #6c757d; font-weight: 500; white-space: nowrap; }
.lista-videos-tabla td { font-size: .85rem; }
.lista-videos-ajustar { overflow-wrap: anywhere; min-width: 130px; }
.lista-videos-guion { min-width: 150px; max-width: 280px; }
.lista-videos-texto { overflow-wrap: anywhere; white-space: pre-wrap; }
</style>
