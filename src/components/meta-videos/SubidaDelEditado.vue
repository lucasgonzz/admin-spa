<template>
  <section class="subida-editado" aria-label="Subir el video editado">
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
      <div class="subida-editado-titulo">
        <h3 class="h6 mb-1">Subir el editado</h3>
        <p class="small text-muted mb-0">{{ video.cliente || 'Cliente' }} · {{ video.nombre_archivo }}</p>
      </div>
      <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="subiendo" @click="$emit('cerrar')">Cerrar</button>
    </div>

    <div class="mb-2">
      <label :for="uid + '-archivo'" class="form-label small">Archivo editado (mp4, mov o webm)</label>
      <input :id="uid + '-archivo'" type="file" class="form-control" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" :disabled="subiendo" @change="elegir_archivo">
    </div>

    <div v-if="archivo" class="small text-muted mb-2">{{ archivo.name }} · {{ tamano_en_palabras(archivo.size) }}</div>

    <div v-if="total > 0" class="mb-2">
      <div class="progress" role="progressbar" :aria-valuenow="porcentaje" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-bar" :class="{ 'bg-danger': error }" :style="{ width: porcentaje + '%' }">{{ porcentaje }}%</div>
      </div>
      <p class="small text-muted mb-0 mt-1">{{ hechas }} de {{ total }} partes subidas</p>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small" role="alert">
      {{ error }}
      <span v-if="se_puede_retomar"> Las partes que ya llegaron no se vuelven a mandar: tocá «Retomar».</span>
    </div>
    <div v-if="terminado" class="alert alert-success py-2 small" role="status">Listo: el editado quedó subido y el sistema del cliente ya se entera.</div>

    <button type="button" class="btn btn-primary btn-sm" :disabled="!archivo || subiendo || terminado" @click="subir">
      {{ subiendo ? 'Subiendo…' : (se_puede_retomar ? 'Retomar' : 'Subir el editado') }}
    </button>
  </section>
</template>

<script>
import { subir_video_editado } from '@/utils/subida_de_video_editado'
import { resolve_error_message } from '@/utils/axios'

/** Contador para que cada instancia tenga ids de campo únicos. */
let siguiente_id = 0

/**
 * Subida del editado de UN video reservado (misión meta-campanas-agente, E4): elegir el archivo, barra de progreso por partes
 * y «Retomar» tras un error. Toda la mecánica (partes, sha256, retomar) vive en `utils/subida_de_video_editado.js`.
 *
 * Props: `video` (fila de `GET meta-videos`) y `lease_token` (la reserva que dejó «Reservar»).
 * Eventos: `listo` (el editado quedó `editado`; lleva la respuesta de completar), `cerrar` y `lease_vencido` (423; lleva un callback al que el padre le pasa cómo salió la renovación).
 */
export default {
  name: 'SubidaDelEditado',
  props: {
    video: { type: Object, required: true },
    lease_token: { type: String, required: true },
  },
  emits: ['listo', 'cerrar', 'lease_vencido'],
  data() {
    return {
      // Id único de los campos del formulario.
      uid: 'subida-editado-' + (++siguiente_id),
      // Archivo elegido (sigue en memoria mientras no se recargue la página, así «Retomar» no pide elegirlo otra vez).
      archivo: null,
      // Estado de la subida.
      subiendo: false,
      terminado: false,
      error: '',
      // Partes ya subidas y partes totales (el total lo fija el servidor).
      hechas: 0,
      total: 0,
    }
  },
  computed: {
    /** Avance de 0 a 100 para la barra. */
    porcentaje() {
      return this.total > 0 ? Math.floor((this.hechas / this.total) * 100) : 0
    },
    /** Hay algo a medias para retomar: hubo un error y el archivo sigue elegido. */
    se_puede_retomar() {
      return !!this.error && !!this.archivo && this.total > 0
    },
  },
  methods: {
    /**
     * Guarda el archivo elegido y limpia el estado de una subida anterior.
     *
     * @param {Event} evento `change` del input de archivo.
     * @returns {void}
     */
    elegir_archivo(evento) {
      const elegido = evento.target.files && evento.target.files[0] ? evento.target.files[0] : null
      this.archivo = elegido
      this.error = ''
      this.hechas = 0
      this.total = 0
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
     * Muestra qué pasó con la renovación de la reserva que intentó el padre.
     *
     * @param {'renovada'|'nueva'|'perdida'|'sin_conexion'} resultado
     * @returns {void}
     */
    al_resolver_la_renovacion(resultado) {
      if (resultado === 'renovada') {
        this.error = 'La reserva venció pero se renovó: las partes que ya llegaron siguen ahí.'
      } else if (resultado === 'nueva') {
        this.error = 'La reserva se había liberado y se tomó de nuevo: hay que subir el archivo desde el principio.'
        this.hechas = 0
        this.total = 0
      } else if (resultado === 'sin_conexion') {
        this.error = 'No se pudo renovar la reserva por falta de conexión. Probá de nuevo en un rato.'
      } else {
        this.error = 'La reserva venció y otra persona tomó el video. Ya no se puede subir desde acá.'
      }
    },

    /**
     * Sube (o retoma) el editado. Un 423 `lease_invalido` avisa al padre para que pida reservar de nuevo.
     *
     * @returns {void}
     */
    subir() {
      if (!this.archivo || this.subiendo) {
        return
      }
      this.subiendo = true
      this.error = ''
      subir_video_editado({
        id: this.video.id,
        lease_token: this.lease_token,
        mime_del_crudo: this.video.mime,
        archivo: this.archivo,
        al_avanzar: (hechas, total) => {
          this.hechas = hechas
          this.total = total
        },
      })
        .then((respuesta) => {
          this.terminado = true
          this.$emit('listo', respuesta)
        })
        .catch((error) => {
          const datos = error && error.response ? error.response.data || {} : {}
          if (datos.code === 'lease_invalido') {
            // El padre intenta renovar la reserva con el mismo token; el resultado vuelve por el callback.
            this.error = 'La reserva venció. Intentando renovarla…'
            this.$emit('lease_vencido', (resultado) => {
              this.al_resolver_la_renovacion(resultado)
            })
          } else {
            this.error = resolve_error_message(error)
          }
        })
        .finally(() => {
          this.subiendo = false
        })
    },
  },
}
</script>

<style scoped>
.subida-editado { padding: 1rem; border: 1px solid #ededf0; border-radius: .65rem; background: #fff; min-width: 0; }
.subida-editado-titulo { min-width: 0; overflow-wrap: anywhere; }
</style>
