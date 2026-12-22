<template>
  <!--
    Franja fija arriba del hilo de la conversación (misión invitacion-reunion-diagnostico): cuándo es la reunión, el
    link de la sala a mano y el botón de la invitación. No scrollea con los mensajes. Sólo pinta y emite `preparar`.
  -->
  <section class="franja-reunion" aria-label="Reunión">
    <p class="franja-reunion__titulo">
      <i class="bi bi-calendar-check" aria-hidden="true" />
      <span>{{ situacion.titulo }}</span>
      <span v-if="situacion.tipo === 'futura_sin_link'" class="franja-reunion__sin-sala">Todavía sin sala</span>
    </p>

    <div v-if="situacion.entrar || situacion.copiar || situacion.accion" class="franja-reunion__botones">
      <a
        v-if="situacion.entrar"
        class="btn btn-primary btn-sm franja-reunion__boton franja-reunion__boton--entrar"
        :href="link_de_entrada"
        target="_blank"
        rel="noopener noreferrer"
      >
        <i class="bi bi-camera-video" aria-hidden="true" />
        Entrar a la sala
      </a>
      <button v-if="situacion.copiar" type="button" class="btn btn-outline-secondary btn-sm franja-reunion__boton" @click="copiar">
        <i class="bi" :class="copiado ? 'bi-check2' : 'bi-clipboard'" aria-hidden="true" />
        {{ copiado ? 'Copiado' : 'Copiar link' }}
      </button>
      <button
        v-if="situacion.accion"
        ref="accion"
        type="button"
        class="btn btn-sm franja-reunion__boton"
        :class="situacion.entrar ? 'btn-outline-primary' : 'btn-primary'"
        @click="$emit('preparar')"
      >
        <i class="bi bi-envelope-paper" aria-hidden="true" />
        {{ situacion.accion }}
      </button>
    </div>

    <!-- Estados que cambian solos: se anuncian a lectores de pantalla. -->
    <div aria-live="polite">
      <template v-if="fallo_la_copia">
        <p class="franja-reunion__linea franja-reunion__linea--error">No se pudo copiar</p>
        <input type="text" class="form-control" readonly :value="situacion.link" aria-label="Link de la sala" @focus="$event.target.select()" />
      </template>
      <span v-if="copiado" class="visually-hidden">Link copiado</span>
      <p v-if="aviso" class="franja-reunion__linea franja-reunion__linea--aviso">{{ aviso }}</p>
      <p v-if="linea" class="franja-reunion__linea franja-reunion__linea--recortada" :class="'franja-reunion__linea--' + linea.tono" :title="linea.titulo">
        {{ linea.texto }}
      </p>
    </div>
  </section>
</template>

<script>
import { copy_text_to_clipboard } from '@/utils/version_notification_clipboard'
import { linea_de_la_invitacion, link_para_entrar, situacion_de_la_franja } from '@/utils/invitacion_reunion'

/** Cuánto queda el botón diciendo «Copiado». */
const MS_DE_COPIADO = 2000

/**
 * Franja de la reunión de un diagnóstico. Con una API que todavía no informa invitaciones (`soporta_invitacion` false)
 * muestra la sala igual, sin botones de invitación.
 */
export default {
  name: 'FranjaDeLaReunion',
  props: {
    /** Bloque `reunion` del diagnóstico (`inicio`, `meet_url`…) o null. */
    reunion: { type: Object, default: null },
    /** Bloque `invitacion` de la conversación (`ultima`, `sala_cuenta`) o null. */
    invitacion: { type: Object, default: null },
    /** La API informa invitaciones: hay botones para prepararlas. */
    soporta_invitacion: { type: Boolean, default: false },
    /** Resultado del último envío ('' si no hay). */
    aviso: { type: String, default: '' },
  },
  emits: ['preparar'],
  data() {
    return {
      /** Se acaba de copiar el link. */
      copiado: false,
      /** El navegador no dejó copiar: se muestra el link para copiarlo a mano. */
      fallo_la_copia: false,
      /** Temporizador que vuelve a «Copiar link». */
      temporizador: null,
    }
  },
  computed: {
    /** Qué mostrar ahora; el refresco de la conversación trae objetos nuevos y lo vuelve a calcular. */
    situacion() {
      return situacion_de_la_franja({
        reunion: this.reunion,
        invitacion: this.invitacion,
        soporta_invitacion: this.soporta_invitacion,
        ahora: Date.now(),
      })
    },
    /** Link del botón «Entrar a la sala» (con la cuenta anfitriona en Google Meet). */
    link_de_entrada() {
      return link_para_entrar(this.situacion.link, this.invitacion ? this.invitacion.sala_cuenta : null)
    },
    /** Qué pasó con la última invitación (null si no hay). */
    linea() {
      return linea_de_la_invitacion(this.invitacion ? this.invitacion.ultima : null)
    },
  },
  beforeUnmount() {
    clearTimeout(this.temporizador)
  },
  methods: {
    /** Copia el link limpio (sin `authuser`): es el que se le puede pasar a otra persona. */
    copiar() {
      const self = this
      clearTimeout(this.temporizador)
      copy_text_to_clipboard(this.situacion.link)
        .then(function () {
          self.fallo_la_copia = false
          self.copiado = true
          self.temporizador = setTimeout(function () {
            self.copiado = false
          }, MS_DE_COPIADO)
        })
        .catch(function () {
          self.copiado = false
          self.fallo_la_copia = true
        })
    },
    /** Devuelve el foco al botón de la invitación (al cerrar el panel). */
    enfocar_accion() {
      if (this.$refs.accion) {
        this.$refs.accion.focus()
      }
    },
  },
}
</script>

<style scoped>
/* No scrollea: vive entre el encabezado del panel y el hilo. */
.franja-reunion {
  flex: 0 0 auto;
  padding: 0.6rem 0.75rem;
  background: var(--color-bg-primary, #fff);
  border-bottom: 1px solid var(--color-border-secondary, #dee2e6);
}
.franja-reunion__titulo {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem;
  margin: 0;
  font-weight: 600;
  font-size: 0.92rem;
}
.franja-reunion__sin-sala {
  font-weight: 400;
  font-size: 0.8rem;
  color: var(--color-text-secondary, #6c757d);
}
.franja-reunion__botones {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.45rem;
}
/* Objetivo táctil de 40 px como mínimo. */
.franja-reunion__boton {
  display: inline-flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 40px;
  white-space: nowrap;
}
.franja-reunion__linea {
  margin: 0.4rem 0 0;
  font-size: 0.78rem;
  color: var(--color-text-secondary, #6c757d);
}
/* Un mail largo se corta; el texto completo está en el title. */
.franja-reunion__linea--recortada {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.franja-reunion__linea--error {
  color: #b02a37;
  white-space: normal;
}
.franja-reunion__linea--aviso {
  color: #0a6b3d;
}
/* Teléfono: «Entrar a la sala» a todo el ancho y primero. */
@media (max-width: 575.98px) {
  .franja-reunion__boton--entrar {
    flex-basis: 100%;
  }
}
</style>
