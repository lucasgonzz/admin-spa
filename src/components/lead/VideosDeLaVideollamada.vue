<template>
  <!--
    Videos y transcripciones de las videollamadas de un lead (o de un diagnóstico) que grabó el bot (misión videollamada-grabar-video).
    Sin contenido, o sin permiso (403/404), no muestra nada. El enlace firmado del video se pide recién al tocar «Ver video», así no
    viaja en los listados ni llega vencido. Se usa en la pestaña Resumen del lead, la ficha de la oportunidad, el diagnóstico y el panel del closer.
  -->
  <section v-if="hay_contenido" class="videollamada-videos">
    <h6 v-if="videos.length" class="videollamada-videos__titulo">Video de la videollamada</h6>
    <ul v-if="videos.length" class="videollamada-videos__lista">
      <li v-for="video in videos" :key="video.id" class="videollamada-videos__item">
        <p class="videollamada-videos__datos">
          <strong>{{ fecha_de(video.grabado_at) || 'Videollamada' }}</strong>
          <span v-if="datos_de(video)" class="text-secondary">{{ datos_de(video) }}</span>
        </p>
        <p v-if="texto_del_estado(video)" class="videollamada-videos__estado" :class="{ 'text-danger': video.estado === 'error' }" role="status">
          {{ texto_del_estado(video) }}
        </p>

        <video
          v-if="reproductores[video.id]"
          :key="reproductores[video.id]"
          :src="reproductores[video.id]"
          class="videollamada-videos__video"
          controls
          playsinline
          preload="metadata"
          @error="on_video_error(video)"
        />

        <div v-if="video.estado === 'listo' || video.puede_reintentar" class="d-flex flex-wrap gap-2">
          <button
            v-if="video.estado === 'listo' && !reproductores[video.id]"
            type="button"
            class="btn btn-outline-primary btn-sm videollamada-videos__boton"
            :disabled="ocupados[video.id]"
            @click="ver_video(video)"
          >
            <i class="bi bi-play-circle me-1" aria-hidden="true" />Ver video
          </button>
          <button
            v-if="video.estado === 'listo'"
            type="button"
            class="btn btn-outline-secondary btn-sm videollamada-videos__boton"
            :disabled="ocupados[video.id]"
            @click="descargar(video)"
          >
            <i class="bi bi-download me-1" aria-hidden="true" />Descargar
          </button>
          <button
            v-if="video.puede_reintentar"
            type="button"
            class="btn btn-outline-secondary btn-sm videollamada-videos__boton"
            :disabled="ocupados[video.id]"
            @click="reintentar(video)"
          >
            <i class="bi bi-arrow-clockwise me-1" aria-hidden="true" />Reintentar
          </button>
        </div>
        <p v-if="avisos[video.id]" class="videollamada-videos__estado text-danger" role="alert">{{ avisos[video.id] }}</p>
      </li>
    </ul>

    <template v-if="transcripciones_visibles.length">
      <h6 class="videollamada-videos__titulo" :class="{ 'mt-3': videos.length }">Transcripciones</h6>
      <ul class="videollamada-videos__lista">
        <li v-for="item in transcripciones_visibles" :key="clave_de(item)" class="videollamada-videos__item">
          <button
            type="button"
            class="btn btn-link btn-sm p-0 text-decoration-none videollamada-videos__boton"
            :aria-expanded="!!(textos[clave_de(item)] && textos[clave_de(item)].abierta)"
            @click="desplegar(item)"
          >
            <i class="bi me-1" :class="textos[clave_de(item)] && textos[clave_de(item)].abierta ? 'bi-chevron-down' : 'bi-chevron-right'" aria-hidden="true" />
            {{ item.origen === 'diagnostico' ? 'Diagnóstico' : 'Llamada' }}<template v-if="fecha_de(item.fecha)"> del {{ fecha_de(item.fecha) }}</template>
          </button>
          <template v-if="textos[clave_de(item)] && textos[clave_de(item)].abierta">
            <p v-if="textos[clave_de(item)].cargando" class="videollamada-videos__estado text-secondary" role="status">Cargando la transcripción…</p>
            <p v-if="textos[clave_de(item)].error" class="videollamada-videos__estado text-danger" role="alert">{{ textos[clave_de(item)].error }}</p>
            <call-summary-panel v-if="textos[clave_de(item)].resumen" :call_summary="textos[clave_de(item)].resumen" />
          </template>
        </li>
      </ul>
    </template>
  </section>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import CallSummaryPanel from '@/components/lead/resumen/CallSummaryPanel.vue'
import { fecha_corta_de_argentina } from '@/utils/cuestionario_lead'
import {
  duracion_legible,
  hay_que_refrescar,
  tamano_legible,
  texto_del_estado_del_video,
  transcripciones_para_mostrar,
} from '@/utils/videos_de_videollamada'

/** Cada cuántos milisegundos se vuelve a pedir la lista mientras haya un video guardándose (30 s). */
const REFRESCO_EN_MS = 30000

/**
 * Videos (y, si se piden, transcripciones) de las videollamadas. Se le pasa `lead_id` o `cuestionario_id`.
 * Emite `cargado` con la cantidad de cosas que hay para mostrar cuando la lista llega bien.
 */
export default {
  name: 'VideosDeLaVideollamada',
  components: { CallSummaryPanel },
  props: {
    /** Lead dueño de las videollamadas. */
    lead_id: { type: [Number, String], default: null },
    /** Diagnóstico (cuestionario), cuando se mira desde sus pantallas; manda sobre `lead_id`. */
    cuestionario_id: { type: [Number, String], default: null },
    /** Limita la lista a una llamada del closer. */
    lead_call_id: { type: [Number, String], default: null },
    /** true para listar también las transcripciones (sólo con `lead_id`). */
    con_transcripciones: { type: Boolean, default: false },
    /** Llamada (o llamadas) cuya transcripción la pantalla ya muestra: no se repite. Los videos no se tocan. */
    omitir_llamada_id: { type: [Number, String, Array], default: null },
  },
  emits: ['cargado'],
  data() {
    return {
      /** Videos de la API, del más nuevo al más viejo. */
      videos: [],
      /** Transcripciones disponibles (sin el texto). */
      transcripciones: [],
      /** Texto pedido por clave `origen-id`: `{abierta, cargando, error, resumen}`. */
      textos: {},
      /** Link firmado del video que se está viendo, por id. */
      reproductores: {},
      /** Ids de video que ya pidieron un segundo enlace por fallar la reproducción. */
      reintentos_de_enlace: {},
      /** Mensaje de error por id de video. */
      avisos: {},
      /** Ids de video con un pedido en vuelo. */
      ocupados: {},
      /** Temporizador del refresco. */
      temporizador: null,
      /** Sube cada vez que cambia de sujeto: las respuestas viejas se descartan. */
      generacion: 0,
    }
  },
  computed: {
    /** Transcripciones a listar (vacío si no se pidieron). */
    transcripciones_visibles() {
      return this.con_transcripciones ? transcripciones_para_mostrar(this.transcripciones, this.omitir_llamada_id) : []
    },
    /** Hay algo que mostrar. */
    hay_contenido() {
      return this.videos.length > 0 || this.transcripciones_visibles.length > 0
    },
    /** Identifica de quién es la lista: si cambia, se vuelve a pedir. */
    sujeto() {
      return [this.cuestionario_id, this.lead_id, this.lead_call_id].join('|')
    },
  },
  watch: {
    /** Otro lead, diagnóstico o llamada: se limpia todo y se pide la lista nueva. */
    sujeto() {
      this.generacion++
      this.detener_el_refresco()
      this.videos = []
      this.transcripciones = []
      this.textos = {}
      this.reproductores = {}
      this.reintentos_de_enlace = {}
      this.avisos = {}
      this.ocupados = {}
      this.cargar()
    },
  },
  mounted() {
    this.cargar()
  },
  beforeUnmount() {
    this.generacion++
    this.detener_el_refresco()
  },
  methods: {
    /** Dirección de la lista según quién sea el dueño (null si no hay ninguno). */
    ruta_de_la_lista() {
      if (this.cuestionario_id) {
        return 'cuestionarios/' + this.cuestionario_id + '/videollamada-videos'
      }
      return this.lead_id ? 'lead/' + this.lead_id + '/videollamada-videos' : null
    },
    /**
     * Pide la lista. Sin permiso o sin la API nueva (403/404) no se muestra ni se avisa nada.
     *
     * @param {boolean} [en_silencio] true en el refresco periódico: tampoco avisa otros errores.
     */
    cargar(en_silencio) {
      const self = this
      const ruta = this.ruta_de_la_lista()
      if (ruta === null) {
        return
      }
      /** Generación vigente al salir el pedido. */
      const generacion = this.generacion
      /** Opciones del pedido. */
      const opciones = en_silencio ? { silent_error: true } : { silent_error_statuses: [403, 404, 405] }
      if (this.lead_call_id && !this.cuestionario_id) {
        opciones.params = { lead_call_id: this.lead_call_id }
      }
      api.get(ruta, opciones)
        .then(function (respuesta) {
          if (generacion !== self.generacion) {
            return
          }
          const datos = respuesta.data || {}
          self.videos = Array.isArray(datos.videos) ? datos.videos : []
          self.transcripciones = Array.isArray(datos.transcripciones) ? datos.transcripciones : []
          self.ajustar_el_refresco()
          self.$emit('cargado', self.videos.length + self.transcripciones_visibles.length)
        })
        .catch(function () {
          // Se sigue mostrando lo que había; el próximo ciclo (o volver a abrir) lo intenta de nuevo.
        })
    },
    /** Prende el refresco si hay un video guardándose; si no, lo apaga. */
    ajustar_el_refresco() {
      const self = this
      if (!hay_que_refrescar(this.videos)) {
        this.detener_el_refresco()
        return
      }
      if (this.temporizador === null) {
        this.temporizador = setInterval(function () {
          if (!document.hidden) {
            self.cargar(true)
          }
        }, REFRESCO_EN_MS)
      }
    },
    /** Apaga el refresco. */
    detener_el_refresco() {
      if (this.temporizador !== null) {
        clearInterval(this.temporizador)
        this.temporizador = null
      }
    },
    /** Texto del estado de un video. */
    texto_del_estado(video) {
      return texto_del_estado_del_video(video)
    },
    /** Día, mes y hora de Argentina. */
    fecha_de(valor) {
      return fecha_corta_de_argentina(valor)
    },
    /** Duración y tamaño juntos («45 min · 300 MB»). */
    datos_de(video) {
      return [duracion_legible(video.duracion_segundos), tamano_legible(video.bytes)].filter(Boolean).join(' · ')
    },
    /** Clave de una transcripción. */
    clave_de(item) {
      return item.origen + '-' + item.id
    },
    /**
     * Pide un enlace firmado nuevo del video y lo entrega a `usar`.
     *
     * @param {Object} video Video de la lista.
     * @param {Function} usar Recibe `{url, descarga_url}`.
     */
    pedir_enlace(video, usar) {
      const self = this
      if (this.ocupados[video.id]) {
        return
      }
      const generacion = this.generacion
      this.ocupados[video.id] = true
      this.avisos[video.id] = ''
      api.get('videollamada-videos/' + video.id + '/enlace', { silent_error: true })
        .then(function (respuesta) {
          if (generacion !== self.generacion) {
            return
          }
          self.ocupados[video.id] = false
          usar(respuesta.data || {})
        })
        .catch(function (falla) {
          if (generacion !== self.generacion) {
            return
          }
          self.ocupados[video.id] = false
          self.avisos[video.id] = resolve_error_message(falla)
        })
    },
    /** Muestra el reproductor. */
    ver_video(video) {
      const self = this
      this.pedir_enlace(video, function (enlace) {
        self.reproductores[video.id] = enlace.url
      })
    },
    /** Baja el archivo con el enlace de descarga (la API responde como adjunto). */
    descargar(video) {
      this.pedir_enlace(video, function (enlace) {
        const link = document.createElement('a')
        link.href = enlace.descarga_url
        link.setAttribute('download', '')
        document.body.appendChild(link)
        link.click()
        link.remove()
      })
    },
    /** El `<video>` falló (por ejemplo, el enlace venció): se pide otro una sola vez. */
    on_video_error(video) {
      if (this.reintentos_de_enlace[video.id]) {
        this.reproductores[video.id] = null
        this.avisos[video.id] = 'No se pudo reproducir el video. Probá descargarlo.'
        return
      }
      this.reintentos_de_enlace[video.id] = true
      this.ver_video(video)
    },
    /** Vuelve a pedir la descarga del video que había fallado. */
    reintentar(video) {
      const self = this
      if (this.ocupados[video.id]) {
        return
      }
      const generacion = this.generacion
      this.ocupados[video.id] = true
      this.avisos[video.id] = ''
      api.post('videollamada-videos/' + video.id + '/reintentar', {}, { silent_error: true })
        .then(function (respuesta) {
          if (generacion !== self.generacion) {
            return
          }
          self.ocupados[video.id] = false
          const nuevo = respuesta.data ? respuesta.data.video : null
          if (nuevo) {
            const actualizados = []
            self.videos.forEach(function (otro) {
              actualizados.push(otro.id === nuevo.id ? nuevo : otro)
            })
            self.videos = actualizados
            self.ajustar_el_refresco()
          }
        })
        .catch(function (falla) {
          if (generacion !== self.generacion) {
            return
          }
          self.ocupados[video.id] = false
          self.avisos[video.id] = resolve_error_message(falla)
          // 409 o 404: cambió del otro lado; se vuelve a leer cómo está.
          self.cargar(true)
        })
    },
    /** Abre o cierra una transcripción; el texto se pide la primera vez que se abre. */
    desplegar(item) {
      const self = this
      const clave = this.clave_de(item)
      const estado = this.textos[clave]
      if (estado && (estado.resumen || estado.cargando || estado.abierta)) {
        estado.abierta = !estado.abierta
        return
      }
      const generacion = this.generacion
      this.textos[clave] = { abierta: true, cargando: true, error: '', resumen: null }
      api.get('lead/' + this.lead_id + '/videollamada-transcripciones/' + item.origen + '/' + item.id, { silent_error: true })
        .then(function (respuesta) {
          if (generacion !== self.generacion) {
            return
          }
          const texto = respuesta.data ? respuesta.data.transcripcion : ''
          self.textos[clave].cargando = false
          self.textos[clave].resumen = texto ? { transcripcion_completa: texto } : null
          self.textos[clave].error = texto ? '' : 'No hay texto para mostrar.'
        })
        .catch(function (falla) {
          if (generacion !== self.generacion) {
            return
          }
          self.textos[clave].cargando = false
          self.textos[clave].error = resolve_error_message(falla)
        })
    },
  },
}
</script>

<style scoped>
.videollamada-videos {
  min-width: 0;
}

.videollamada-videos__titulo {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.045em;
  color: var(--color-text-secondary);
  margin-bottom: 0.5rem;
}

.videollamada-videos__lista {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.videollamada-videos__item {
  min-width: 0;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--color-border-secondary);
  border-radius: 10px;
}

.videollamada-videos__datos {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  margin: 0 0 0.4rem;
  font-size: 0.85rem;
}

.videollamada-videos__estado {
  margin: 0 0 0.4rem;
  font-size: 0.82rem;
  word-break: break-word;
}

/* El video nunca empuja el ancho del modal o del teléfono. */
.videollamada-videos__video {
  display: block;
  width: 100%;
  max-width: 100%;
  max-height: 60vh;
  margin-bottom: 0.5rem;
  border-radius: 8px;
  background: #000;
}

/* Botón al menos de 44 px de alto en pantallas táctiles. */
@media (max-width: 991.98px) {
  .videollamada-videos__boton {
    min-height: 44px;
  }
}
</style>
