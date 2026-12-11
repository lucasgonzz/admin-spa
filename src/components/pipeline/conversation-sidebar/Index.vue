<template>
  <!--
    Panel lateral de sólo lectura con la conversación de WhatsApp de una oportunidad (misión wa-conversaciones-lead).
    Va teletransportado al body con z-index 1055 + stack_level * 10 + 5: encima del diálogo de su nivel (BaseModal
    usa 1055 + stack_level * 10) y debajo de un modal hijo del nivel siguiente. Ancho 440 px; a pantalla completa
    en teléfono. Esc o × lo cierran antes que la ficha.
  -->
  <teleport to="body">
    <aside class="pl-conv-panel" :style="{ zIndex: panel_z_index }" role="dialog" aria-label="Conversación de WhatsApp">
      <header class="pl-conv-panel__header">
        <div class="pl-conv-panel__title-row">
          <h6 class="pl-conv-panel__title">{{ title }}</h6>
          <router-link v-if="link" :to="link.route" class="pl-conv-panel__link" @click="$emit('close')">{{ link.texto }}</router-link>
          <button type="button" class="btn-close" aria-label="Cerrar" @click="$emit('close')"></button>
        </div>
        <div ref="tabs_el" class="pl-conv-panel__tabs" role="tablist">
          <button
            v-for="tab in tabs"
            :key="tab.canal"
            type="button"
            role="tab"
            class="pl-conv-panel__tab"
            :class="{ 'pl-conv-panel__tab--active': tab.canal === active_canal }"
            :aria-selected="tab.canal === active_canal"
            :disabled="tab.disabled"
            :title="tab.label"
            @click="select_tab(tab.canal)"
          >
            {{ tab_text(tab) }}<span v-if="!tab.disabled" class="pl-conv-panel__tab-count">{{ tab.cantidad }}</span>
          </button>
        </div>
      </header>

      <div ref="scroll_el" class="pl-conv-panel__body">
        <div v-if="can_load_older_page" class="pl-conv-panel__older">
          <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="loading_older" @click="load_older">
            {{ loading_older ? 'Cargando…' : 'Ver anteriores' }}
          </button>
        </div>

        <p v-if="loading" class="pl-conv-panel__state">Cargando conversación…</p>
        <p v-else-if="error_text" class="pl-conv-panel__state pl-conv-panel__state--error">
          {{ error_text }}
          <button type="button" class="btn btn-link btn-sm p-0 ms-1" @click="load_first">Reintentar</button>
        </p>
        <p v-else-if="!mensajes.length" class="pl-conv-panel__state">Sin mensajes en este canal.</p>

        <template v-if="!loading">
          <section v-for="section in message_date_sections" :key="section.key">
            <div v-if="section.date_label" class="pl-conv-panel__day"><span>{{ section.date_label }}</span></div>
            <conversation-message
              v-for="mensaje in section.messages"
              :key="mensaje.id"
              :mensaje="mensaje"
              :mostrar_chip="active_canal === 'todo'"
            />
          </section>
        </template>
      </div>
    </aside>
  </teleport>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { register_modal_escape } from '@/utils/modal_escape'
import lead_conversation_date_dividers from '@/mixins/lead_conversation_date_dividers'
import ConversationMessage from '@/components/pipeline/conversation-sidebar/ConversationMessage.vue'
import {
  build_channel_buttons,
  can_load_older,
  channel_chip,
  channel_label,
  header_link,
  merge_older_page,
  to_divider_messages,
} from '@/utils/opportunity_conversations'

/**
 * Panel lateral con la conversación de WhatsApp de una oportunidad: pestañas por canal («Todo junto» incluido),
 * mensajes agrupados por día y «Ver anteriores» (cursor `antes_de`). Sólo lectura.
 *
 * Se monta con `v-if` desde la ficha: existir = estar abierto. Esc se registra en la pila de `modal_escape` al
 * montarse, por eso se cierra antes que la ficha (que se registró primero).
 */
export default {
  name: 'ConversationSidebar',
  components: { ConversationMessage },
  mixins: [lead_conversation_date_dividers],
  props: {
    /** Id de la oportunidad de la ficha. */
    opportunity_id: { type: [Number, String], required: true },
    /** Canal con el que se abre: lead, soporte, personal o todo. */
    canal: { type: String, default: 'todo' },
    /** Resumen por canal (`GET .../conversaciones`), para las pestañas y los enlaces; puede ser null. */
    resumen: { type: Object, default: null },
    /** Nivel de apilamiento de la ficha (0 en el tablero, 1 sobre el modal del cliente). */
    stack_level: { type: Number, default: 0 },
  },
  emits: ['close'],
  data() {
    return {
      /** Canal que se está viendo. */
      active_canal: this.canal,
      /** Mensajes cargados, ascendentes por fecha. */
      mensajes: [],
      /** Última respuesta recibida (`hay_mas`, `antes_de`). */
      pagina: null,
      /** true mientras se pide la primera página de un canal. */
      loading: false,
      /** true mientras se pide una página anterior. */
      loading_older: false,
      /** Mensaje de error de la última carga (null si salió bien). */
      error_text: null,
      /** Número de pedido vigente: descarta respuestas de un canal que ya no se está viendo. */
      request_seq: 0,
      /** Desregistra Esc al cerrar. */
      unregister_escape: null,
    }
  },
  computed: {
    /**
     * z-index del panel: encima del diálogo de su nivel y debajo del modal hijo (nivel + 1).
     *
     * @returns {number}
     */
    panel_z_index() {
      return 1055 + this.stack_level * 10 + 5
    },
    /** @returns {string} Título del encabezado según el canal. */
    title() {
      return 'WhatsApp · ' + channel_label(this.active_canal)
    },
    /** @returns {Array<Object>} Pestañas (un botón por canal + «Todo junto»). */
    tabs() {
      return build_channel_buttons(this.resumen)
    },
    /** @returns {Object|null} Enlace a la herramienta de origen del canal visible. */
    link() {
      return header_link(this.active_canal, this.resumen)
    },
    /** @returns {boolean} true si se ofrece «Ver anteriores». */
    can_load_older_page() {
      return !this.loading && can_load_older(this.pagina)
    },
    /**
     * Mensajes para el mixin de divisores de día (lee `created_at`).
     *
     * @returns {Array<Object>}
     */
    sorted_messages() {
      return to_divider_messages(this.mensajes)
    },
  },
  watch: {
    /** Si la ficha vuelve a tocar otro botón con el panel abierto, cambia de pestaña. */
    canal(nuevo) {
      this.select_tab(nuevo)
    },
  },
  mounted() {
    this.unregister_escape = register_modal_escape(() => this.$emit('close'))
    this.load_first()
    this.scroll_active_tab_into_view()
  },
  beforeUnmount() {
    if (this.unregister_escape) {
      this.unregister_escape()
      this.unregister_escape = null
    }
  },
  methods: {
    /**
     * Cambia de canal y recarga desde la primera página.
     *
     * @param {string} canal lead, soporte, personal o todo.
     */
    select_tab(canal) {
      if (canal === this.active_canal && this.mensajes.length) {
        return
      }
      this.active_canal = canal
      this.load_first()
      this.scroll_active_tab_into_view()
    },

    /**
     * Texto corto de una pestaña para que las cuatro entren en el ancho del panel
     * (el título completo queda en el atributo title).
     *
     * @param {Object} tab Botón de build_channel_buttons.
     * @returns {string} «Leads», «Soporte», «Mi WhatsApp» o «Todo junto».
     */
    tab_text(tab) {
      return channel_chip(tab.canal) || tab.label
    },

    /** Lleva la pestaña activa a la vista dentro de la tira (teléfono, donde no entran las cuatro). */
    scroll_active_tab_into_view() {
      this.$nextTick(() => {
        // La raíz es un teleport (this.$el es un marcador), por eso se busca desde el ref de la tira.
        const strip = this.$refs.tabs_el
        const active = strip ? strip.querySelector('.pl-conv-panel__tab--active') : null
        if (active && active.scrollIntoView) {
          active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
      })
    },

    /**
     * URL del canal activo.
     *
     * @returns {string}
     */
    channel_url() {
      return '/pipeline-opportunities/' + this.opportunity_id + '/conversaciones/' + this.active_canal
    },

    /** Baja el scroll del panel hasta el último mensaje. */
    scroll_to_bottom() {
      const el = this.$refs.scroll_el
      if (el) {
        el.scrollTop = el.scrollHeight
      }
    },

    /** Pide la página más nueva del canal activo (50 mensajes) y deja el scroll abajo. */
    load_first() {
      const self = this
      const seq = ++this.request_seq
      this.loading = true
      this.loading_older = false
      this.error_text = null
      this.mensajes = []
      this.pagina = null
      api
        .get(this.channel_url(), { params: { limite: 50 }, silent_error_statuses: [403, 404] })
        .then(function (res) {
          if (seq !== self.request_seq) {
            return
          }
          const data = res.data || {}
          self.mensajes = Array.isArray(data.mensajes) ? data.mensajes : []
          self.pagina = { hay_mas: data.hay_mas === true, antes_de: data.antes_de || null }
          self.loading = false
          self.$nextTick(self.scroll_to_bottom)
        })
        .catch(function (error) {
          if (seq !== self.request_seq) {
            return
          }
          self.loading = false
          self.error_text = resolve_error_message(error) || 'No se pudo cargar la conversación.'
        })
    },

    /** Pide la página anterior con `antes_de`, la antepone sin duplicar y conserva la posición del scroll. */
    load_older() {
      const self = this
      if (!can_load_older(this.pagina) || this.loading_older) {
        return
      }
      const seq = this.request_seq
      const el = this.$refs.scroll_el
      // Alto y posición antes de agregar arriba, para que el contenido que se estaba leyendo no salte.
      const height_before = el ? el.scrollHeight : 0
      const top_before = el ? el.scrollTop : 0
      this.loading_older = true
      api
        .get(this.channel_url(), { params: { limite: 50, antes_de: this.pagina.antes_de }, silent_error_statuses: [403, 404] })
        .then(function (res) {
          if (seq !== self.request_seq) {
            return
          }
          const data = res.data || {}
          self.mensajes = merge_older_page(self.mensajes, Array.isArray(data.mensajes) ? data.mensajes : [])
          self.pagina = { hay_mas: data.hay_mas === true, antes_de: data.antes_de || null }
          self.loading_older = false
          self.$nextTick(function () {
            const box = self.$refs.scroll_el
            if (box) {
              box.scrollTop = top_before + (box.scrollHeight - height_before)
            }
          })
        })
        .catch(function (error) {
          if (seq !== self.request_seq) {
            return
          }
          self.loading_older = false
          self.error_text = resolve_error_message(error) || 'No se pudieron cargar los mensajes anteriores.'
        })
    },
  },
}
</script>

<style scoped>
.pl-conv-panel {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: min(440px, 100vw);
  height: 100vh;
  height: 100dvh;
  background: #efeae2;
  border-left: 1px solid var(--color-border-secondary);
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.18);
}

.pl-conv-panel__header {
  flex: 0 0 auto;
  padding: 0.6rem 0.75rem 0;
  background: var(--color-bg-primary, #fff);
  border-bottom: 1px solid var(--color-border-secondary);
}

.pl-conv-panel__title-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
}

.pl-conv-panel__title {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-conv-panel__link {
  flex: 0 0 auto;
  font-size: 0.8rem;
}

.pl-conv-panel__tabs {
  display: flex;
  gap: 0.25rem;
  margin-top: 0.5rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.pl-conv-panel__tabs::-webkit-scrollbar {
  display: none;
}

.pl-conv-panel__tab {
  flex: 0 0 auto;
  padding: 0.4rem 0.45rem;
  font-size: 0.8rem;
  white-space: nowrap;
  color: var(--color-text-secondary);
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
}

.pl-conv-panel__tab:disabled {
  opacity: 0.45;
}

.pl-conv-panel__tab--active {
  color: #128c7e;
  font-weight: 600;
  border-bottom-color: #128c7e;
}

.pl-conv-panel__tab-count {
  margin-left: 0.3rem;
  font-size: 0.7rem;
  opacity: 0.8;
}

.pl-conv-panel__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 0.6rem 0.6rem calc(0.6rem + env(safe-area-inset-bottom, 0px));
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.pl-conv-panel__older {
  margin-bottom: 0.5rem;
  text-align: center;
}

.pl-conv-panel__state {
  margin: 1rem 0;
  text-align: center;
  font-size: 0.85rem;
  color: var(--color-text-secondary);
}

.pl-conv-panel__state--error {
  color: #b02a37;
}

/* Sin sticky: pegado arriba tapaba el borde de la primera burbuja visible. */
.pl-conv-panel__day {
  margin: 0.6rem 0;
  text-align: center;
}

.pl-conv-panel__day span {
  display: inline-block;
  padding: 0.1rem 0.6rem;
  font-size: 0.72rem;
  color: var(--color-text-secondary);
  background: rgba(255, 255, 255, 0.92);
  border-radius: 999px;
}

/* Hasta 880 px el panel ocupa todo el ancho (teléfono y tablet angosta); arriba, 440 px. */
@media (max-width: 879.98px) {
  .pl-conv-panel {
    width: 100vw;
  }
}
</style>
