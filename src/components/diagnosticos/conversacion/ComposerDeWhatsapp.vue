<template>
  <div class="conv-composer">
    <!-- Por dónde va a salir lo que se escriba: WhatsApp (ventana de 24 h abierta) o WhatsApp Web (cerrada). -->
    <p class="conv-composer__canal" :class="'conv-composer__canal--' + canal.canal">{{ canal.texto }}</p>
    <p v-if="error" class="conv-composer__error">{{ error }}</p>
    <p v-if="error_de_audio" class="conv-composer__error">{{ error_de_audio }}</p>

    <!-- Mientras graba: franja con el cronómetro y Cancelar en lugar del textarea. -->
    <div v-if="audio_recording || audio_starting || audio_closing" class="conv-composer__grabando">
      <span class="conv-composer__punto" :class="{ 'conv-composer__punto--late': !audio_closing }" aria-hidden="true"></span>
      <span class="text-danger small">{{ audio_closing ? 'Cerrando…' : audio_elapsed_label }}</span>
      <button type="button" class="btn btn-link btn-sm text-muted ms-auto conv-composer__boton" @click="cancel_audio_recording">Cancelar</button>
    </div>
    <textarea
      v-else
      ref="caja_de_texto"
      v-model="texto"
      class="form-control"
      rows="3"
      :disabled="enviando"
      placeholder="Escribí tu mensaje. Una línea en blanco separa un mensaje de otro."
      aria-label="Mensaje"
      @keydown.ctrl.enter.prevent="enviar"
      @keydown.meta.enter.prevent="enviar"
    ></textarea>

    <div class="conv-composer__acciones">
      <!-- Micrófono: sólo con la ventana abierta (el audio no sale por WhatsApp Web). Toque para grabar, otro toque para enviar. -->
      <button
        type="button"
        class="btn conv-composer__boton conv-composer__mic"
        :class="audio_recording ? 'btn-danger' : 'btn-outline-secondary'"
        :disabled="(!puede_grabar && !audio_recording) || enviando"
        :title="titulo_del_microfono"
        :aria-label="titulo_del_microfono"
        @click="on_audio_click"
        @mousedown="on_audio_mousedown"
        @mouseup="on_audio_mouseup_or_leave"
        @mouseleave="on_audio_mouseup_or_leave"
        @touchstart.prevent="on_audio_touchstart"
        @touchend.prevent="on_audio_touchend"
        @touchcancel.prevent="on_audio_touchcancel"
      >
        <span v-if="audio_closing" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
        <i v-else class="bi" :class="audio_recording ? 'bi-stop-circle-fill' : 'bi-mic'" aria-hidden="true" />
      </button>

      <button
        type="button"
        class="btn btn-success conv-composer__boton conv-composer__enviar"
        :disabled="enviando || !burbujas.length"
        @click="enviar"
      >
        <span v-if="enviando" class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
        Enviar
      </button>
    </div>
    <!-- Recursos para nutrir (landing, Instagram, testimonios): insertan el link en el borrador, nunca lo mandan. -->
    <recursos-del-compositor class="conv-composer__recursos" @insertar="insertar" />
    <p v-if="!puede_grabar" class="conv-composer__pista">Con la ventana cerrada sólo se puede mandar texto.</p>
    <p v-if="de_mas" class="conv-composer__pista conv-composer__pista--aviso">Sólo se mandan los primeros 6 mensajes.</p>
  </div>
</template>

<script>
import audio_recorder_button from '@/mixins/audio_recorder_button'
import { agregar_al_borrador, borrador_tras_envio, canal_de_envio, hay_burbujas_de_mas, puede_grabar_audio, separar_burbujas } from '@/utils/conversacion_diagnostico'
import RecursosDelCompositor from './RecursosDelCompositor.vue'

/**
 * Compositor de la conversación de un diagnóstico (misión diagnostico-whatsapp-auto): textarea (una línea en blanco separa
 * un mensaje de otro), micrófono y Enviar, más la línea que dice por dónde sale lo que se escribe. La sugerencia ya no se
 * pide acá: es el botón «Pedir sugerencia» del header del panel (misión diagnosticos-conversacion-sugerencia).
 * No pide nada: emite `enviar` (con las burbujas) y `audio` (con el Blob ogg grabado), y el orquestador hace los
 * pedidos. El grabador es el mismo mixin que usa la vista de Leads (contrato `on_audio_blob` / `can_record_audio`).
 */
export default {
  name: 'ComposerDeWhatsapp',
  components: { RecursosDelCompositor },
  mixins: [audio_recorder_button],
  props: {
    /** Ventana de 24 h de la conversación: `{abierta, vence_at}`. */
    ventana: { type: Object, default: null },
    /** Estado del worker de WhatsApp Web: `{activo, vinculado, ultimo_latido_at}`. */
    worker: { type: Object, default: null },
    /** true mientras se manda un mensaje o un audio. */
    enviando: { type: Boolean, default: false },
    /** Mensaje del último envío fallido ('' si no hubo). */
    error: { type: String, default: '' },
  },
  emits: ['enviar', 'audio'],
  data() {
    return {
      /** Texto escrito. */
      texto: '',
      /** Texto del borrador al empezar el último envío (null si no hay): sirve para no borrar lo que se inserte mientras sale. */
      texto_enviado: null,
      /** Error al grabar (permiso de micrófono, navegador sin soporte…); '' si no hubo. */
      error_de_audio: '',
    }
  },
  computed: {
    /** Canal de salida y su texto, según la ventana y el worker. */
    canal() {
      return canal_de_envio(this.ventana, this.worker)
    },
    /** true si la ventana de 24 h está abierta y por eso se puede mandar un audio. */
    puede_grabar() {
      return puede_grabar_audio(this.ventana)
    },
    /** Burbujas que saldrían con el texto actual. */
    burbujas() {
      return separar_burbujas(this.texto)
    },
    /** true si escribió más burbujas de las que se pueden mandar juntas. */
    de_mas() {
      return hay_burbujas_de_mas(this.texto)
    },
    /** Texto del botón del micrófono según se pueda o no grabar. */
    titulo_del_microfono() {
      if (this.audio_recording) {
        return 'Grabando ' + this.audio_elapsed_label + '. Tocá para enviar'
      }
      return this.puede_grabar ? 'Tocá para grabar un audio' : 'Con la ventana cerrada sólo se puede mandar texto'
    },
  },
  methods: {
    /** Emite el texto escrito como burbujas; el texto no se borra hasta que el envío salga bien (`limpiar`). */
    enviar() {
      if (this.enviando || !this.burbujas.length) {
        return
      }
      this.texto_enviado = this.texto
      this.$emit('enviar', this.burbujas)
    },
    /**
     * Agrega un texto (el `titulo\nurl` de un recurso) al final del borrador, en la misma burbuja, y enfoca el textarea con el cursor al final.
     * NUNCA emite `enviar` ni ningún otro evento: Lucas revisa el borrador y lo manda a mano.
     *
     * @param {string} texto Texto a agregar.
     */
    insertar(texto) {
      const self = this
      if (!texto) {
        return
      }
      this.texto = agregar_al_borrador(this.texto, texto)
      this.$nextTick(function () {
        const caja = self.$refs.caja_de_texto
        if (caja && caja.focus) {
          caja.focus()
          caja.setSelectionRange(caja.value.length, caja.value.length)
        }
      })
    },
    /** Borra lo enviado: lo llama el orquestador cuando el envío salió bien. Conserva lo agregado después de empezar el envío. */
    limpiar() {
      this.texto = borrador_tras_envio(this.texto, this.texto_enviado)
      this.texto_enviado = null
    },
    /**
     * Hook del mixin de audio: no arrancar a grabar con la ventana cerrada ni mientras se manda algo.
     *
     * @returns {boolean}
     */
    can_record_audio() {
      return puede_grabar_audio(this.ventana) && !this.enviando
    },
    /**
     * Hook del mixin de audio: llegó el Blob ogg ya grabado, se manda al orquestador.
     *
     * @param {Blob} blob Audio grabado.
     */
    on_audio_blob(blob) {
      this.error_de_audio = ''
      this.texto_enviado = null
      this.$emit('audio', blob)
    },
    /**
     * Hook del mixin de audio: el micrófono falló; se muestra el motivo en vez de un alert.
     *
     * @param {string} mensaje Texto para mostrar.
     */
    on_audio_error(mensaje) {
      this.error_de_audio = mensaje
    },
  },
}
</script>

<style scoped>
.conv-composer {
  padding: 0.6rem 0.75rem calc(0.6rem + env(safe-area-inset-bottom, 0px));
  background: var(--color-bg-primary, #fff);
  border-top: 1px solid var(--color-border-secondary, #dee2e6);
}
.conv-composer__canal {
  margin: 0 0 0.4rem;
  font-size: 0.78rem;
  color: #0a6b3d;
}
.conv-composer__canal--whatsapp_web {
  color: #7a5200;
}
.conv-composer__error {
  margin: 0 0 0.4rem;
  font-size: 0.82rem;
  color: #b02a37;
}
.conv-composer__acciones {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.5rem;
}
.conv-composer__enviar {
  margin-left: auto;
}
.conv-composer__grabando {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
}
.conv-composer__punto {
  width: 10px;
  height: 10px;
  background: #dc3545;
  border-radius: 50%;
}
.conv-composer__punto--late {
  animation: conv-composer-latido 1s ease-in-out infinite;
}
.conv-composer__pista {
  margin: 0.4rem 0 0;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6c757d);
}
.conv-composer__pista--aviso {
  color: #7a5200;
}
@keyframes conv-composer-latido {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.3;
  }
}
/* Botones de 44 px de alto en teléfono para que se toquen con el dedo. */
@media (max-width: 767.98px) {
  .conv-composer__boton {
    min-height: 44px;
  }
  .conv-composer__mic {
    min-width: 44px;
  }
}
</style>
