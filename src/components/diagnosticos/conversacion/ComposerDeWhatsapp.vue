<template>
  <div class="conv-composer">
    <!-- Por dónde va a salir lo que se escriba: WhatsApp (ventana de 24 h abierta) o WhatsApp Web (cerrada). -->
    <p class="conv-composer__canal" :class="'conv-composer__canal--' + canal.canal">{{ canal.texto }}</p>
    <p v-if="error" class="conv-composer__error">{{ error }}</p>
    <p v-if="error_de_audio" class="conv-composer__error">{{ error_de_audio }}</p>

    <!-- Acá caen el panel y el editor de Recursos: a todo el ancho y arriba de la fila, para que la píldora no los recorte. -->
    <div ref="zona_de_recursos" class="conv-composer__zona"></div>

    <!-- Una sola píldora, como el footer de los tickets de soporte: texto y los tres botones alineados abajo. -->
    <div class="conv-composer__pildora">
      <!-- Mientras graba: franja con el cronómetro y Cancelar en lugar del textarea (que se oculta sin desmontarse). -->
      <div v-if="grabando" class="conv-composer__grabando">
        <span class="conv-composer__punto" :class="{ 'conv-composer__punto--late': !audio_closing }" aria-hidden="true"></span>
        <span class="text-danger small">{{ audio_closing ? 'Cerrando…' : audio_elapsed_label }}</span>
        <button type="button" class="btn btn-link btn-sm text-muted ms-auto" @click="cancel_audio_recording">Cancelar</button>
      </div>
      <textarea
        v-show="!grabando"
        ref="caja_de_texto"
        v-model="texto"
        class="form-control conv-composer__textarea"
        rows="1"
        :disabled="enviando"
        placeholder="Escribir mensaje..."
        aria-label="Mensaje"
        @keydown.ctrl.enter.prevent="enviar"
        @keydown.meta.enter.prevent="enviar"
      ></textarea>

      <!-- Micrófono: sólo con la ventana abierta (el audio no sale por WhatsApp Web). Toque para grabar, otro toque para enviar. -->
      <button
        type="button"
        class="btn btn-sm conv-composer__icono conv-composer__mic"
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
        <i v-else class="bi" :class="audio_recording ? 'bi-stop-fill' : 'bi-mic'" aria-hidden="true" />
      </button>

      <!-- Recursos para nutrir (landing, Instagram, testimonios): insertan el link en el borrador, nunca lo mandan. -->
      <recursos-del-compositor :destino="zona_de_recursos" @insertar="insertar" />

      <button
        type="button"
        class="btn btn-sm conv-composer__icono conv-composer__enviar"
        :disabled="enviando || !burbujas.length"
        title="Enviar mensaje"
        aria-label="Enviar mensaje"
        @click="enviar"
      >
        <span v-if="enviando" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
        <i v-else class="bi bi-arrow-up" aria-hidden="true" />
      </button>
    </div>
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
 * un mensaje de otro), micrófono, Recursos y Enviar en una sola píldora como la de soporte, más la línea que dice por dónde sale lo que se escribe. La sugerencia ya no se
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
      /** Tope de renglones antes de que el textarea deje de crecer y aparezca el desplazamiento. */
      max_renglones: 8,
      /** Elemento donde Recursos dibuja su panel y su editor (null hasta montar). */
      zona_de_recursos: null,
    }
  },
  computed: {
    /** true mientras hay una grabación en curso (arrancando, grabando o cerrando). */
    grabando() {
      return this.audio_recording || this.audio_starting || this.audio_closing
    },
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
  watch: {
    /** Cambió el borrador (se escribió, se insertó un recurso o se limpió tras enviar): el alto se recalcula. */
    texto() {
      this.$nextTick(this.ajustar_alto)
    },
    /** El textarea vuelve a verse al terminar de grabar: oculto no se podía medir. */
    grabando() {
      this.$nextTick(this.ajustar_alto)
    },
  },
  mounted() {
    this.zona_de_recursos = this.$refs.zona_de_recursos
  },
  methods: {
    /** Lleva el textarea al alto de su contenido, entre un renglón y `max_renglones` (mismo cálculo que soporte). */
    ajustar_alto() {
      const caja = this.$refs.caja_de_texto
      if (!caja) {
        return
      }
      const estilo = window.getComputedStyle(caja)
      const alto_renglon = parseFloat(estilo.lineHeight) || 26
      const relleno = (parseFloat(estilo.paddingTop) || 0) + (parseFloat(estilo.paddingBottom) || 0)
      // El borde entra en la cuenta porque el textarea es border-box y scrollHeight no lo incluye.
      const borde = (parseFloat(estilo.borderTopWidth) || 0) + (parseFloat(estilo.borderBottomWidth) || 0)
      const tope = alto_renglon * this.max_renglones + relleno + borde
      caja.style.height = 'auto'
      // Oculto (grabando) mide 0: se deja en automático y se recalcula al volver.
      if (!caja.scrollHeight) {
        return
      }
      const deseado = caja.scrollHeight + borde
      caja.style.height = Math.min(deseado, tope) + 'px'
      caja.style.overflowY = deseado > tope ? 'auto' : 'hidden'
    },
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
/* Fondo, borde y márgenes del footer de soporte (support/MessageInput.vue). */
.conv-composer {
  padding: 6px 8px;
  padding-bottom: max(6px, env(safe-area-inset-bottom, 0px));
  background: var(--bs-tertiary-bg, #f6f7f9);
  border-top: 1px solid #e9ecef;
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
/* Panel y editor de Recursos (cuando están abiertos), separados de la píldora. */
.conv-composer__zona:not(:empty) {
  margin-bottom: 6px;
}
/* Píldora: botones alineados al pie, para que al crecer el textarea queden pegados al último renglón. */
.conv-composer__pildora {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 4px 6px 4px 12px;
  border: 1px solid var(--bs-border-color, #e1e5eb);
  border-radius: 28px;
  background: var(--bs-body-bg, white);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, .06), 0 4px 18px rgba(0, 0, 0, .06);
}
.conv-composer__pildora:focus-within {
  border-color: #88bfa5;
  box-shadow: 0 0 0 3px rgba(25, 135, 84, 0.1);
}
/* Sin borde propio; arranca en un renglón y `ajustar_alto()` lo lleva hasta ocho (por eso sin manija). */
.conv-composer__textarea {
  flex: 1 1 auto;
  min-width: 0;
  resize: none;
  overflow-y: hidden;
  border: none;
  box-shadow: none !important;
  border-radius: 18px;
  background: transparent;
  padding: 3px 0;
  min-height: 32px;
  margin-bottom: 2px;
  /* Igual que soporte: le gana a la regla global de teléfono (16px !important). */
  font-size: 18px !important;
  line-height: 26px;
}
/* Botones redondos de sólo ícono. `:deep` porque el de Recursos vive en su propio componente. */
.conv-composer__pildora :deep(.conv-composer__icono) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  padding: 0;
  font-size: 18px;
  border: none;
  border-radius: 50%;
}
.conv-composer__pildora .conv-composer__enviar {
  background: var(--bs-emphasis-color, #0d0d0d);
  color: var(--bs-body-bg, #fff);
}
.conv-composer__pildora .conv-composer__enviar:hover:not(:disabled) {
  opacity: 0.85;
}
.conv-composer__pildora .conv-composer__enviar:disabled {
  background: var(--bs-secondary-bg, #d7d7d7);
  color: var(--bs-secondary-color, #888);
}
.conv-composer__grabando {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  min-height: 36px;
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
</style>
