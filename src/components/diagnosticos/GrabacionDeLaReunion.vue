<template>
  <!--
    Grabación de la videollamada de un diagnóstico con el bot de Recall (misión diagnostico-embudo-propio, U4). Lucas aprieta «Enviar bot a la videollamada»
    (si la reunión no tiene link, pega uno acá) y el bot entra, graba el video y transcribe; con una reunión futura puede programarlo para su hora («Programar para la
    reunión») o mandarlo ya («Mandar ahora»), y un bot programado o en la llamada se puede cancelar o sacar. Muestra el estado en palabras, el error si lo hubo y, con la grabación
    lista, la transcripción plegada (con el panel de resumen de llamada, que en las grabaciones viejas muestra además su resumen) y el video. Mientras el bot no termine, se vuelve a pedir cada 20 s.
    Se usa en el detalle y en el encabezado de la conversación.
  -->
  <div class="diagnosticos-grabacion" @click.stop @keydown.enter.stop>
    <div v-if="puede_enviar">
      <div v-if="necesita_link && acciones.enviar" class="mb-2">
        <label :for="id_del_campo" class="form-label mb-1">Link de la videollamada</label>
        <input
          :id="id_del_campo"
          v-model="link_pegado"
          type="url"
          class="form-control"
          placeholder="https://meet.google.com/…"
          :disabled="ocupado"
        />
      </div>
      <div class="d-flex flex-wrap gap-2">
        <!-- Reunión sin fecha futura: el botón de siempre (entra ya). -->
        <button v-if="acciones.enviar" type="button" class="btn btn-primary btn-sm diagnosticos-grabacion__boton" :disabled="ocupado" @click="enviar_bot(false)">
          <span v-if="ocupado" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          Enviar bot a la videollamada
        </button>
        <!-- Reunión futura: el bot entra a la hora de la reunión o ya mismo. -->
        <button v-if="acciones.programar" type="button" class="btn btn-primary btn-sm diagnosticos-grabacion__boton" :disabled="ocupado" @click="enviar_bot(false)">
          <span v-if="ocupado" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          {{ texto_de_programar }}
        </button>
        <button v-if="acciones.mandar_ahora" type="button" class="btn btn-outline-primary btn-sm diagnosticos-grabacion__boton" :disabled="ocupado" @click="enviar_bot(true)">
          Mandar ahora
        </button>
      </div>
    </div>
    <!-- Sacar al bot: el programado que todavía no entró se cancela; el que está en la llamada sale de ella. -->
    <div v-if="acciones.cancelar || acciones.sacar" class="mt-2">
      <button type="button" class="btn btn-outline-danger btn-sm diagnosticos-grabacion__boton" :disabled="ocupado" @click="cancelar_bot">
        {{ acciones.sacar ? 'Sacar el bot' : 'Cancelar bot' }}
      </button>
    </div>

    <p v-if="grabacion" class="small mb-0 mt-2" :class="{ 'text-danger': grabacion.estado === 'error' }" role="status">
      {{ texto_del_estado }}
    </p>
    <p v-if="aviso" class="text-warning-emphasis small mb-0 mt-2" role="status">{{ aviso }}</p>
    <p v-if="error" class="text-danger small mb-0 mt-2" role="alert">{{ error }}</p>

    <!--
      Video de la videollamada. La `key` lo vuelve a pedir cuando cambia el estado del bot (antes de terminar todavía no hay video).
    -->
    <videos-de-la-videollamada
      :key="cuestionario.id + '-' + (grabacion ? grabacion.estado : '')"
      class="mt-2"
      :cuestionario_id="cuestionario.id"
    />

    <!-- Transcripción plegada (y el resumen en las grabaciones viejas), con el panel de siempre. -->
    <div v-if="grabacion && grabacion.estado === 'lista' && resumen_para_el_panel" class="mt-2">
      <call-summary-panel :call_summary="resumen_para_el_panel" />
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import CallSummaryPanel from '@/components/lead/resumen/CallSummaryPanel.vue'
import VideosDeLaVideollamada from '@/components/lead/VideosDeLaVideollamada.vue'
import { mensaje_de_error_del_listado } from '@/utils/diagnosticos'
import {
  acciones_del_bot,
  armar_cuerpo_del_bot,
  grabacion_en_curso,
  resumen_con_transcripcion,
  texto_del_boton_de_programar,
  texto_del_estado_de_la_grabacion,
  ultima_grabacion,
} from '@/utils/cuestionario_lead'

/** Contador para que cada panel montado tenga ids de campo propios. */
let contador_de_paneles = 0

/** Cada cuántos milisegundos se vuelve a pedir la grabación mientras el bot no terminó (20 s). */
const REFRESCO_EN_MS = 20000

/**
 * Panel de la grabación de la videollamada de un diagnóstico. Pide y manda `cuestionarios/{id}/grabaciones`, guarda la lista de grabaciones y avisa al
 * orquestador con `actualizada` cuando algo cambia (para que recargue la lista). Parte de las grabaciones que trae el registro y, mientras la última
 * siga en curso, la refresca sola cada 20 s.
 */
export default {
  name: 'GrabacionDeLaReunion',
  components: { CallSummaryPanel, VideosDeLaVideollamada },
  props: {
    /** Registro del diagnóstico (necesita `id`; usa `reunion.meet_url` y `grabaciones`). */
    cuestionario: { type: Object, required: true },
  },
  emits: ['actualizada'],
  data() {
    contador_de_paneles++
    return {
      /** Número de este panel (para el id del campo). */
      uid: contador_de_paneles,
      /** Grabaciones leídas del servidor; null hasta la primera lectura (mientras tanto vale la lista del registro). */
      grabaciones_del_servidor: null,
      /** Link pegado por Lucas cuando la reunión no tiene uno. */
      link_pegado: '',
      /** Hay un pedido en vuelo (evita el doble toque). */
      ocupado: false,
      /** Error del último pedido. */
      error: '',
      /** Aviso del último pedido que salió bien pero con algo que decir (p. ej. Recall no pudo cancelar el bot). */
      aviso: '',
      /** Momento actual en milisegundos: decide si la reunión es futura (se renueva al pedir las grabaciones). */
      ahora_en_ms: Date.now(),
      /** Temporizador del refresco mientras el bot está en curso. */
      temporizador: null,
    }
  },
  computed: {
    /** Registro con la lista de grabaciones más reciente (la del servidor si ya se leyó; si no, la que trajo el registro). */
    registro() {
      return this.grabaciones_del_servidor === null ? this.cuestionario : Object.assign({}, this.cuestionario, { grabaciones: this.grabaciones_del_servidor })
    },
    /** La grabación más nueva (null si nunca se mandó el bot). */
    grabacion() {
      return ultima_grabacion(this.registro)
    },
    /** Qué botones se ofrecen (enviar, programar, mandar ahora, cancelar, sacar). */
    acciones() {
      return acciones_del_bot(this.cuestionario, this.grabacion, this.ahora_en_ms)
    },
    /** Hay algún botón para mandar un bot: no hay uno en la llamada ni procesando. */
    puede_enviar() {
      return this.acciones.enviar || this.acciones.programar || this.acciones.mandar_ahora
    },
    /** Texto del botón que programa el bot para la hora de la reunión. */
    texto_de_programar() {
      return texto_del_boton_de_programar(this.cuestionario.reunion)
    },
    /** La reunión no tiene link: hay que pegar uno. */
    necesita_link() {
      return !(this.cuestionario.reunion && this.cuestionario.reunion.meet_url)
    },
    /** Texto del estado de la última grabación. */
    texto_del_estado() {
      return texto_del_estado_de_la_grabacion(this.grabacion)
    },
    /** Transcripción (y resumen viejo, si hay) para el panel de la llamada. */
    resumen_para_el_panel() {
      return resumen_con_transcripcion(this.grabacion)
    },
    /** Id del campo del link. */
    id_del_campo() {
      return 'grabacion-link-' + this.cuestionario.id + '-' + this.uid
    },
  },
  watch: {
    /** Si la última grabación pasó a estar en curso (o dejó de estarlo), se prende o se apaga el refresco. */
    grabacion() {
      this.ajustar_el_refresco()
    },
    /** Llegó otra lista de grabaciones en el registro (el listado no trae la transcripción completa): se vuelve a pedir la completa sin perder la que ya se ve. */
    'cuestionario.grabaciones'() {
      this.leer_grabaciones(true)
    },
    /** Otro diagnóstico en el mismo panel: se limpia el link pegado, el error y las grabaciones leídas, y se piden las del nuevo. */
    'cuestionario.id'() {
      this.grabaciones_del_servidor = null
      this.link_pegado = ''
      this.error = ''
      this.aviso = ''
      this.leer_grabaciones(true)
    },
  },
  mounted() {
    this.ajustar_el_refresco()
    // El listado no trae la transcripción: al abrirse el panel pide las grabaciones completas.
    this.leer_grabaciones(true)
  },
  beforeUnmount() {
    this.detener_el_refresco()
  },
  methods: {
    /** Prende el refresco de 20 s si la grabación está en curso; si no, lo apaga. */
    ajustar_el_refresco() {
      const self = this
      if (grabacion_en_curso(this.grabacion)) {
        if (this.temporizador === null) {
          this.temporizador = setInterval(function () {
            self.leer_grabaciones()
          }, REFRESCO_EN_MS)
        }
      } else {
        this.detener_el_refresco()
      }
    },
    /** Apaga el refresco. */
    detener_el_refresco() {
      if (this.temporizador !== null) {
        clearInterval(this.temporizador)
        this.temporizador = null
      }
    },
    /**
     * Vuelve a pedir las grabaciones del diagnóstico en silencio (no se hace con un pedido en vuelo; el refresco periódico tampoco con la pestaña oculta).
     *
     * @param {boolean} [forzar] true al abrirse el panel o al cambiar el registro: se pide aunque la pestaña esté oculta.
     */
    leer_grabaciones(forzar) {
      const self = this
      if ((document.hidden && !forzar) || this.ocupado) {
        return
      }
      this.ahora_en_ms = Date.now()
      /** Estado de la grabación antes de leer, para avisar si cambió. */
      const estado_anterior = this.grabacion ? this.grabacion.estado : ''
      api.get('cuestionarios/' + this.cuestionario.id + '/grabaciones', { silent_error: true })
        .then(function (respuesta) {
          self.grabaciones_del_servidor = respuesta.data && Array.isArray(respuesta.data.grabaciones) ? respuesta.data.grabaciones : []
          if ((self.grabacion ? self.grabacion.estado : '') !== estado_anterior) {
            self.$emit('actualizada', { cuestionario: null, mensaje: '' })
          }
        })
        .catch(function () {
          // Un refresco que falla no molesta: se reintenta en el próximo ciclo.
        })
    },
    /**
     * Manda el bot a la videollamada. Pide pegar un link válido si la reunión no tiene uno. «Mandar ahora» lo manda ya aunque la reunión sea futura y
     * reemplaza a un bot programado.
     *
     * @param {boolean} ahora true para «Mandar ahora».
     */
    enviar_bot(ahora) {
      const self = this
      if (this.ocupado) {
        return
      }
      /** Cuerpo del pedido (null si falta el link o el pegado no sirve). */
      const cuerpo = armar_cuerpo_del_bot(this.cuestionario, this.link_pegado, ahora === true)
      if (cuerpo === null) {
        this.error = 'Pegá el link de la videollamada (Google Meet, Zoom o Teams).'
        return
      }
      this.ocupado = true
      this.error = ''
      this.aviso = ''
      api.post('cuestionarios/' + this.cuestionario.id + '/grabaciones', cuerpo, { silent_error: true })
        .then(function (respuesta) {
          self.ocupado = false
          self.link_pegado = ''
          /** Grabación recién creada. */
          const nueva = respuesta.data ? respuesta.data.grabacion : null
          // La anterior (si la reemplazó) queda cancelada: se vuelve a leer la lista completa.
          self.grabaciones_del_servidor = nueva ? [nueva].concat((self.registro.grabaciones || []).filter(function (otra) { return otra.id !== nueva.id })) : self.grabaciones_del_servidor
          self.leer_grabaciones(true)
          self.$emit('actualizada', { cuestionario: null, mensaje: '' })
        })
        .catch(function (falla) {
          self.ocupado = false
          // Un 502 trae la fila en error: se la muestra además del motivo.
          if (falla && falla.response && falla.response.data && falla.response.data.grabacion) {
            self.grabaciones_del_servidor = [falla.response.data.grabacion].concat((self.registro.grabaciones || []).filter(function (otra) { return otra.id !== falla.response.data.grabacion.id }))
          }
          self.error = mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
        })
    },
    /** Saca al bot: cancela el programado que todavía no entró o hace salir al que está en la llamada. Si Recall no pudo, la grabación queda cancelada y lo dice. */
    cancelar_bot() {
      const self = this
      if (this.ocupado || !this.grabacion) {
        return
      }
      /** Grabación que se cancela. */
      const a_cancelar = this.grabacion
      this.ocupado = true
      this.error = ''
      this.aviso = ''
      api.delete('cuestionarios/' + this.cuestionario.id + '/grabaciones/' + a_cancelar.id, { silent_error: true })
        .then(function (respuesta) {
          self.ocupado = false
          /** Cuerpo de la respuesta: `{grabacion, recall_cancelado, aviso}`. */
          const datos = respuesta.data || {}
          if (datos.grabacion) {
            /** Grabaciones que ya se veían. */
            const anteriores = self.registro.grabaciones || []
            /** Lista con la grabación cancelada en su lugar. */
            const actualizadas = []
            anteriores.forEach(function (otra) {
              actualizadas.push(otra.id === datos.grabacion.id ? datos.grabacion : otra)
            })
            self.grabaciones_del_servidor = actualizadas
          }
          self.aviso = datos.aviso ? String(datos.aviso) : ''
          self.$emit('actualizada', { cuestionario: null, mensaje: self.aviso })
        })
        .catch(function (falla) {
          self.ocupado = false
          self.error = mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
          // Si ya no se podía cancelar (terminó o se cayó), se vuelve a leer para mostrar cómo está.
          self.leer_grabaciones(true)
        })
    },
  },
}
</script>

<style scoped>
/* Botón al menos de 44 px de alto en pantallas táctiles. */
@media (max-width: 991.98px) {
  .diagnosticos-grabacion__boton {
    min-height: 44px;
  }
}
</style>
