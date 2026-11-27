<template>
  <!--
    Sección «Conversaciones de WhatsApp» de la ficha de una oportunidad (misión wa-conversaciones-lead).
    Un botón por canal (Agente de leads, Soporte, Mi WhatsApp) y «Todo junto». Cada botón emite `abrir` con el
    canal y la ficha abre el panel lateral. Si la API no tiene la ruta (404) o el perfil no la ve (403), la
    sección no se muestra y no se avisa.
  -->
  <section v-if="resumen" class="pl-ficha__block pl-conv">
    <h6 class="pl-conv__heading">Conversaciones de WhatsApp</h6>
    <div class="pl-conv__buttons">
      <button
        v-for="button in buttons"
        :key="button.canal"
        type="button"
        class="pl-conv__btn"
        :class="{ 'pl-conv__btn--todo': button.canal === 'todo' }"
        :disabled="button.disabled"
        @click="$emit('abrir', button.canal)"
      >
        <span class="pl-conv__btn-title">
          <i class="bi" :class="button_icon(button.canal)" aria-hidden="true" />{{ button.label }}
          <span v-if="!button.disabled" class="pl-conv__count">{{ button.cantidad }}</span>
        </span>
        <span class="pl-conv__btn-hint">{{ button.ultimo }}</span>
      </button>
    </div>
  </section>
</template>

<script>
import api from '@/utils/axios'
import { build_channel_buttons } from '@/utils/opportunity_conversations'

/**
 * Botones por canal de las conversaciones de WhatsApp de una oportunidad.
 *
 * Pide `GET pipeline-opportunities/{id}/conversaciones` y pinta cuatro botones. No abre nada: avisa con
 * `abrir(canal)`; el panel lateral lo monta la ficha. Con `cargado(resumen)` le pasa el resumen a la ficha
 * (el panel lo usa para los enlaces de su encabezado).
 */
export default {
  name: 'ConversationChannels',
  props: {
    /** Id de la oportunidad de la ficha. */
    opportunity_id: { type: [Number, String], required: true },
    /** Cambia cuando la ficha se recarga (nueva actividad, nota, mover): fuerza a pedir de nuevo el resumen. */
    refresh_key: { type: [Number, String], default: 0 },
  },
  emits: ['abrir', 'cargado'],
  data() {
    return {
      /** Respuesta de `GET .../conversaciones`; null mientras no llegó o si la API no la ofrece. */
      resumen: null,
    }
  },
  computed: {
    /**
     * Botones a pintar (canal, etiqueta, cantidad, estado y fecha relativa del último).
     *
     * @returns {Array<Object>}
     */
    buttons() {
      return build_channel_buttons(this.resumen)
    },
  },
  watch: {
    opportunity_id() {
      this.resumen = null
      this.load()
    },
    refresh_key() {
      this.load()
    },
  },
  mounted() {
    this.load()
  },
  methods: {
    /**
     * Ícono de Bootstrap Icons de cada botón.
     *
     * @param {string} canal `lead`, `soporte`, `personal` o `todo`.
     * @returns {string} Clase del ícono.
     */
    button_icon(canal) {
      const icons = { lead: 'bi-robot', soporte: 'bi-headset', personal: 'bi-phone', todo: 'bi-chat-dots' }
      return (icons[canal] || 'bi-chat') + ' me-1'
    },

    /**
     * Pide el resumen por canal. Es información de apoyo: ante 403/404 la sección no se muestra y no hay
     * aviso; cualquier otro error también la oculta (el interceptor ya avisó si correspondía).
     */
    load() {
      const self = this
      const id = this.opportunity_id
      api
        .get('/pipeline-opportunities/' + id + '/conversaciones', { silent_error_statuses: [403, 404] })
        .then(function (res) {
          if (String(self.opportunity_id) !== String(id)) {
            return
          }
          const data = res.data || {}
          self.resumen = Array.isArray(data.canales) ? data : null
          self.$emit('cargado', self.resumen)
        })
        .catch(function () {
          if (String(self.opportunity_id) === String(id)) {
            self.resumen = null
            self.$emit('cargado', null)
          }
        })
    },
  },
}
</script>

<style scoped>
/* Mismo rótulo que los de la ficha (los estilos scoped de OpportunityModal no llegan al interior de este componente). */
.pl-conv__heading {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.045em;
  color: var(--color-text-secondary);
  margin-bottom: 0.75rem;
}

.pl-conv__buttons {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
}

.pl-conv__btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
  min-width: 0;
  padding: 0.5rem 0.65rem;
  text-align: left;
  background: var(--color-bg-primary, #fff);
  border: 1px solid var(--color-border-secondary);
  border-radius: 0.5rem;
  color: inherit;
}

.pl-conv__btn:hover:not(:disabled) {
  border-color: #25d366;
  background: rgba(37, 211, 102, 0.08);
}

.pl-conv__btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.pl-conv__btn--todo {
  border-style: dashed;
}

.pl-conv__btn-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem;
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.2;
  word-break: break-word;
}

.pl-conv__count {
  padding: 0 0.4rem;
  font-size: 0.75rem;
  color: #fff;
  background: #128c7e;
  border-radius: 999px;
}

.pl-conv__btn-hint {
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}

/* Tablet: dos columnas. */
@media (max-width: 1024px) {
  .pl-conv__buttons {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* Teléfono: apilados a lo ancho. */
@media (max-width: 575.98px) {
  .pl-conv__buttons {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
