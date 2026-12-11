<template>
  <!--
    Burbuja de sólo lectura de un mensaje de WhatsApp (misión wa-conversaciones-lead). Izquierda = entrante (`in`),
    derecha = saliente (`out`). Audio con AudioPlayer y su transcripción, imagen y documento como enlace; si la API
    no pudo armar la URL del adjunto se avisa «adjunto no disponible».
  -->
  <div class="pl-conv-msg" :class="'pl-conv-msg--' + (mensaje.direccion === 'out' ? 'out' : 'in')">
    <div class="pl-conv-msg__bubble">
      <p class="pl-conv-msg__head">
        <span v-if="mostrar_chip" class="pl-conv-msg__chip">{{ chip }}</span>
        <strong v-if="autor" class="pl-conv-msg__author">{{ autor }}</strong>
        <span v-if="mensaje.origen === 'business_app'" class="pl-conv-msg__origin">desde el celular</span>
      </p>

      <!-- Audio: reproductor y, si hay, su transcripción. Si el navegador no lo puede reproducir, se ofrece abrirlo. -->
      <template v-if="kind === 'audio'">
        <audio-player :src="mensaje.media.url" :is_outgoing="mensaje.direccion === 'out'" @error="audio_failed = true" />
        <p v-if="audio_failed" class="pl-conv-msg__warn">
          No se pudo reproducir en este navegador.
          <a :href="mensaje.media.url" target="_blank" rel="noopener noreferrer">Abrir o descargar</a>
        </p>
      </template>

      <a v-else-if="kind === 'image'" :href="mensaje.media.url" target="_blank" rel="noopener noreferrer" class="pl-conv-msg__image-link">
        <img :src="mensaje.media.url" :alt="mensaje.media.nombre || 'Imagen'" class="pl-conv-msg__image" loading="lazy" />
      </a>

      <a v-else-if="kind === 'document' || kind === 'video'" :href="mensaje.media.url" target="_blank" rel="noopener noreferrer" class="pl-conv-msg__doc">
        <i class="bi" :class="kind === 'video' ? 'bi-camera-video' : 'bi-file-earmark-text'" aria-hidden="true" />
        {{ mensaje.media.nombre || (kind === 'video' ? 'Video' : 'Documento') }}
      </a>

      <p v-else-if="kind === 'unavailable'" class="pl-conv-msg__warn">
        <i class="bi bi-paperclip" aria-hidden="true" /> adjunto no disponible
      </p>

      <p v-if="transcribed" class="pl-conv-msg__label"><i class="bi bi-mic" aria-hidden="true" /> transcripción</p>
      <p v-if="mensaje.texto" class="pl-conv-msg__text">{{ mensaje.texto }}</p>

      <p class="pl-conv-msg__meta">{{ hora }}</p>
    </div>
  </div>
</template>

<script>
import AudioPlayer from '@/components/lead/conversation/AudioPlayer.vue'
import { author_label, channel_chip, media_kind, shows_transcription } from '@/utils/opportunity_conversations'

/**
 * Burbuja de un mensaje normalizado de `GET pipeline-opportunities/{id}/conversaciones/{canal}`.
 * Sólo lectura: no tiene acciones de respuesta ni de edición.
 */
export default {
  name: 'ConversationMessage',
  components: { AudioPlayer },
  props: {
    /** Mensaje con la forma del contrato (id, canal, direccion, autor, tipo, texto, media, enviado_at…). */
    mensaje: { type: Object, required: true },
    /** true en «Todo junto»: muestra el chip del canal de origen. */
    mostrar_chip: { type: Boolean, default: false },
  },
  data() {
    return {
      /** true si el <audio> falló al cargar (formato no soportado, p. ej. ogg en Safari). */
      audio_failed: false,
    }
  },
  computed: {
    /** @returns {string} Tipo de adjunto a pintar. */
    kind() {
      return media_kind(this.mensaje)
    },
    /** @returns {string} Autor a mostrar. */
    autor() {
      return author_label(this.mensaje)
    },
    /** @returns {string} Chip corto del canal. */
    chip() {
      return channel_chip(this.mensaje.canal)
    },
    /** @returns {boolean} true si el texto es la transcripción de un audio. */
    transcribed() {
      return shows_transcription(this.mensaje)
    },
    /**
     * Hora del mensaje en el huso del navegador.
     *
     * @returns {string}
     */
    hora() {
      const d = new Date(this.mensaje.enviado_at)
      if (isNaN(d.getTime())) {
        return ''
      }
      return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    },
  },
}
</script>

<style scoped>
.pl-conv-msg {
  display: flex;
  margin-bottom: 0.4rem;
}

.pl-conv-msg--in {
  justify-content: flex-start;
}

.pl-conv-msg--out {
  justify-content: flex-end;
}

.pl-conv-msg__bubble {
  max-width: 80%;
  min-width: 0;
  padding: 0.4rem 0.6rem;
  background: #fff;
  border: 1px solid var(--color-border-secondary);
  border-radius: 0.6rem;
  overflow-wrap: anywhere;
}

.pl-conv-msg--out .pl-conv-msg__bubble {
  background: #d9fdd3;
  border-color: #b9ecb0;
}

.pl-conv-msg__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0 0 0.15rem;
  font-size: 0.75rem;
}

.pl-conv-msg__chip {
  padding: 0 0.4rem;
  color: #fff;
  background: #128c7e;
  border-radius: 999px;
  font-size: 0.68rem;
}

.pl-conv-msg__origin {
  color: var(--color-text-secondary);
}

.pl-conv-msg__image {
  display: block;
  max-width: 100%;
  max-height: 260px;
  border-radius: 0.4rem;
}

.pl-conv-msg__doc {
  display: inline-block;
  max-width: 100%;
  font-size: 0.85rem;
}

.pl-conv-msg__warn {
  margin: 0.2rem 0;
  font-size: 0.78rem;
  color: var(--color-text-secondary);
}

.pl-conv-msg__label {
  margin: 0.25rem 0 0;
  font-size: 0.7rem;
  color: var(--color-text-secondary);
}

.pl-conv-msg__text {
  margin: 0.15rem 0 0;
  white-space: pre-wrap;
  font-size: 0.9rem;
}

.pl-conv-msg__meta {
  margin: 0.15rem 0 0;
  text-align: right;
  font-size: 0.68rem;
  color: var(--color-text-secondary);
}

/* El reproductor de audio no debe desbordar la burbuja en teléfono. */
.pl-conv-msg__bubble :deep(.wa-audio-player) {
  max-width: 100%;
}

@media (max-width: 575.98px) {
  .pl-conv-msg__bubble {
    max-width: 90%;
  }
}
</style>
