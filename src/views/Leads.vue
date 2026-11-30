<template>
  <!--
    Módulo de Leads con la misma dinámica que Soporte (misión leads-estilo-soporte): la lista de chats
    a la izquierda y, a la derecha, la conversación del lead elegido (o el resumen con las tarjetas,
    la atribución y las demos si no hay ninguno). Ya no hay sidebar flotante.
    Teléfono (<768 px): una sola columna con el resumen compacto y la lista; tocar un chat navega a la
    conversación a pantalla completa (/leads/:id/conversacion), como en Soporte.
  -->
  <div class="lead-module leads-view d-flex w-100" :class="{ 'leads-view--mobile': is_mobile }">

    <!-- Parte izquierda: filtros activos + (resumen compacto en teléfono) + lista de chats -->
    <div class="leads-left d-flex flex-column">
      <!--
        Filtros activos como chips (para que la lista corta tenga explicación). Es lo que quedó de la
        barra de acciones del ResourceView (decisión D5, 17/10/2026): sin orden, sin "Solo calificados",
        sin filtro por fecha, sin selección ni "Actuar".
      -->
      <div v-if="hay_chips" class="leads-left-top flex-shrink-0 d-flex align-items-center flex-wrap gap-2">
        <!-- Deep link desde el panel de inicio (?filtro=sin-responder): solo los que piden atención. -->
        <span
          v-if="solo_atencion_activo"
          class="badge rounded-pill text-bg-primary d-inline-flex align-items-center"
          title="Solo los chats con un mensaje sin responder, esperando confirmación o con error de envío"
        >
          Solo con atención pendiente
          <button
            type="button"
            class="btn btn-sm btn-link p-0 ms-2 text-white lh-1 text-decoration-none"
            title="Quitar el filtro"
            aria-label="Quitar el filtro de atención pendiente"
            @click="quitar_filtro_sin_responder"
          >
            <i class="bi bi-x-lg" aria-hidden="true" />
          </button>
        </span>
        <!-- Tarjeta de estado activa. La misma tarjeta se destilda clickeándola de nuevo. -->
        <span
          v-if="status_filtro_activo_texto"
          class="badge rounded-pill text-bg-secondary d-inline-flex align-items-center"
          :title="'Mostrando solo leads en ' + status_filtro_activo_texto"
        >
          {{ status_filtro_activo_texto }}
          <button
            type="button"
            class="btn btn-sm btn-link p-0 ms-2 text-white lh-1 text-decoration-none"
            title="Quitar el filtro de estado"
            aria-label="Quitar el filtro de estado"
            @click="limpiar_filtro_de_estado"
          >
            <i class="bi bi-x-lg" aria-hidden="true" />
          </button>
        </span>
        <!-- «Solo sin responder»: lo prende el botoncito de la tarjeta; la ✕ saca solo este filtro. -->
        <span
          v-if="solo_sin_responder_activo"
          class="badge rounded-pill text-bg-warning d-inline-flex align-items-center"
          title="Mostrando solo los leads que esperan respuesta"
        >
          Sin responder
          <button
            type="button"
            class="btn btn-sm btn-link p-0 ms-2 text-dark lh-1 text-decoration-none"
            title="Quitar el filtro de sin responder"
            aria-label="Quitar el filtro de sin responder"
            @click="quitar_filtro_sin_responder_de_tarjeta"
          >
            <i class="bi bi-x-lg" aria-hidden="true" />
          </button>
        </span>
        <span v-if="chats_total_texto" class="small text-muted">{{ chats_total_texto }}</span>
      </div>

      <!-- Teléfono: el resumen (tarjetas, atribución, demos) va compacto arriba de la lista. -->
      <leads-overview
        v-if="is_mobile"
        :key="'overview-movil-' + overview_key"
        compact
        class="flex-shrink-0 px-2 pt-2"
        :cards="lead_status_cards"
        :active_status_slug="active_status_slug"
        :active_sin_responder="solo_sin_responder_activo"
        :loading="loading_status_cards"
        @select-status="on_select_status_card"
        @select-pending="on_select_pending_card"
        @open-lead="on_open_lead_modal"
      />

      <!-- La bandeja: buscador + lista de chats (reemplaza a la tabla desde el 17/10/2026). -->
      <lead-chats-list
        class="flex-grow-1"
        :active_lead_id="selected_lead ? selected_lead.id : null"
        :fill_height="!is_mobile"
        @open-conversation="on_open_conversation"
        @open-modal="on_open_lead_modal"
      >
        <!--
          Alta de un lead que llegó por otro medio (referido, WhatsApp de Lucas, llamada): misión
          leads-referidos-compromisos. Se ve también con el perfil «Sólo Leads»: Juan puede cargar al que le llegó por teléfono.
        -->
        <template #acciones>
          <button
            type="button"
            class="btn btn-sm btn-outline-primary flex-shrink-0"
            title="Nuevo lead de otro medio: dar de alta un lead que no llegó por un anuncio ni por la web"
            aria-label="Nuevo lead de otro medio"
            @click="show_alta_externa = true"
          >
            <i class="bi bi-person-plus" aria-hidden="true" />
          </button>
        </template>
      </lead-chats-list>
    </div>

    <!-- Parte derecha (sólo escritorio/tablet): la conversación del lead elegido o el resumen.
         v-if y no display:none: una conversación oculta marcaría leídos los mensajes que llegan. -->
    <div v-if="!is_mobile" class="leads-right d-flex flex-column flex-grow-1">
      <div v-if="selected_lead" class="leads-right__conversation d-flex flex-column flex-grow-1">
        <!-- Próximo contacto acordado con el lead (misión leads-referidos-compromisos, E2): lo ve también Juan. -->
        <compromiso-vigente :lead_id="selected_lead.id" />
        <!-- LeadConversationView en modo embebido (lead_record_prop activa is_sidebar_mode) -->
        <lead-conversation-view
          :lead_record_prop="selected_lead"
          show_close
          @close="on_conversation_close"
          @record-updated="on_conversation_record_updated"
          @open-lead-modal="on_open_lead_modal"
        />
      </div>
      <div v-else class="leads-right__overview flex-grow-1">
        <leads-overview
          :key="'overview-' + overview_key"
          :cards="lead_status_cards"
          :active_status_slug="active_status_slug"
          :active_sin_responder="solo_sin_responder_activo"
          :loading="loading_status_cards"
          @select-status="on_select_status_card"
          @select-pending="on_select_pending_card"
          @open-lead="on_open_lead_modal"
        />
      </div>
    </div>

    <!-- Alta de un lead de otro medio: se monta recién al abrirlo, así cada apertura arranca con el formulario limpio. -->
    <alta-externa-modal v-if="show_alta_externa" :show="true" @close="show_alta_externa = false" />

    <!--
      Modal del lead: el mismo ModelModal genérico de siempre, montado acá directo (como hace
      CloserPanel.vue) porque ya no hay ResourceView que lo monte. Las solapas extra y su orden son
      los de siempre, con la Demo propia en lugar del grupo del meta.
    -->
    <model-modal
      model_name="lead"
      :show="modal_lead !== null"
      :all_properties="lead_modal_properties"
      :record="modal_lead"
      :extra_tabs="model_extra_tabs"
      :properties_nav_order="model_properties_nav_order"
      @update:show="on_lead_modal_show"
      @close="on_close_lead_modal"
      @saved="on_lead_modal_saved"
      @extra-record-updated="on_record_updated"
      @open-conversation="on_open_conversation"
    />
  </div>
</template>

<script>
import ModelModal from '@/common-vue/components/model/Index.vue'
import LeadConversationView from '@/views/LeadConversationView.vue'
import CompromisoVigente from '@/components/lead/CompromisoVigente.vue'
import LeadsOverview from '@/components/lead/LeadsOverview.vue'
import AltaExternaModal from '@/components/lead/AltaExternaModal.vue'
import LeadChatsList from '@/components/lead/chats/Index.vue'
import {
  lead_model_extra_tabs,
  lead_model_properties_nav_order,
  ocultar_grupo_demo_del_meta,
} from '@/components/lead/modal-definicion'
import { es_solo_leads } from '@/utils/solo_leads'

/**
 * Vista principal del módulo de leads (misión flujo-lead-landing-closer, 17/10/2026; rediseñada en
 * leads-estilo-soporte con la misma dinámica que Soporte).
 *
 * Dos columnas: la lista de chats estilo WhatsApp (`components/lead/chats`) a la izquierda y, a la
 * derecha, la conversación del lead elegido o, si no hay ninguno, el resumen (`LeadsOverview`: tarjetas
 * de estado que filtran la lista, atribución y demos agendadas). Elegir un chat en escritorio NO cambia
 * la URL (como Soporte); en teléfono navega a la ruta de pantalla completa. El modal genérico del lead
 * sigue siendo el de siempre. Los datos de la lista viven en `store/lead.js` (`chats*`).
 *
 * Sigue en keep-alive (`App.vue`): volver a clickear Leads en el menú incrementa
 * `leads_reload_version` y acá se recarga como una primera entrada. Los listeners globales (Escape,
 * resize) se enganchan en `mounted`/`activated` y se sueltan en `deactivated`/`beforeUnmount`.
 */
export default {
  name: 'ViewLeads',
  components: {
    AltaExternaModal,
    CompromisoVigente,
    LeadConversationView,
    LeadsOverview,
    ModelModal,
    LeadChatsList,
  },
  data() {
    return {
      /**
       * Pestañas extra del modal de leads. El perfil «Sólo Leads» (misión embudo-whatsapp-precios, E5) no
       * tiene ninguna: ve sólo los datos base, donde están el estado y la nota.
       */
      model_extra_tabs: es_solo_leads(this.$store.state.auth.admin) ? [] : lead_model_extra_tabs,
      /** Orden de la barra de pestañas del modal (Resumen → Operaciones → Demo → Basico → Contrato → Pipelines). */
      model_properties_nav_order: lead_model_properties_nav_order,
      /** Controla el modal «Nuevo lead de otro medio». */
      show_alta_externa: false,
      /** true en teléfono (<768 px): una sola columna y la conversación va por ruta. */
      is_mobile: window.innerWidth < 768,
      /** Lead cuya conversación está abierta a la derecha (null = se ve el resumen). */
      selected_lead: null,
      /** Cambia para remontar el resumen (se cierran sus paneles) al volver a Leads desde el menú. */
      overview_key: 0,
      /** Lead abierto en el modal de detalle (null = cerrado). Alcanza con que traiga `id`. */
      modal_lead: null,
      /** `value` de la tarjeta de estado que está filtrando la lista (null = ninguna). */
      active_status_slug: null,
    }
  },
  computed: {
    /**
     * Tarjetas de estado tal cual las devuelve GET /lead/status-cards (orden y colores incluidos).
     * @returns {Array<{ value: string, text: string, color: string, group: string|null, total: number, sin_responder: number, slugs?: string[] }>}
     */
    lead_status_cards() {
      return this.$store.state.lead.status_cards || []
    },
    /**
     * true mientras el GET de tarjetas de estado está en vuelo.
     * @returns {boolean}
     */
    loading_status_cards() {
      return this.$store.state.lead.loading_status_cards
    },
    /**
     * Filtros vivos de la lista de chats.
     * @returns {{ q: string, status: string|null, solo_atencion: boolean, solo_sin_responder: boolean }}
     */
    chats_filtros() {
      return this.$store.state.lead.chats_filtros || { q: '', status: null, solo_atencion: false, solo_sin_responder: false }
    },
    /**
     * true si el botoncito «sin responder» de alguna tarjeta está filtrando la lista.
     * @returns {boolean}
     */
    solo_sin_responder_activo() {
      return Boolean(this.chats_filtros.solo_sin_responder)
    },
    /**
     * @returns {boolean}
     */
    solo_atencion_activo() {
      return Boolean(this.chats_filtros.solo_atencion)
    },
    /**
     * Texto de la tarjeta que está filtrando, para el chip. Vacío si no hay filtro de estado.
     * @returns {string}
     */
    status_filtro_activo_texto() {
      if (!this.active_status_slug) {
        return ''
      }
      const slug = String(this.active_status_slug)
      let texto = ''
      this.lead_status_cards.forEach(function (card) {
        if (card && String(card.value) === slug) {
          texto = card.text || ''
        }
      })
      return texto || slug
    },
    /**
     * "N chats" al lado de los chips, cuando la lista cargó bien.
     * @returns {string}
     */
    chats_total_texto() {
      const st = this.$store.state.lead
      if (st.chats_error || !st.chats_meta) {
        return ''
      }
      const total = parseInt(st.chats_meta.total, 10)
      if (isNaN(total) || (total === 0 && st.loading_chats)) {
        return ''
      }
      return total === 1 ? '1 chat' : total + ' chats'
    },
    /**
     * Meta del lead para el modal, con el grupo "Demo" oculto detrás de la solapa Demo propia.
     * La definición (pestañas, orden y este filtro) es compartida con `CloserPanel.vue`: vive en
     * `components/lead/modal-definicion.js`, que explica el porqué del `show: false`.
     *
     * @returns {Array<Object>}
     */
    lead_modal_properties() {
      return ocultar_grupo_demo_del_meta(this.$store.getters['meta/properties']('lead') || [])
    },
    /**
     * true si hay algo para mostrar arriba de la lista: algún chip de filtro (atención, estado, sin
     * responder) o el total de chats.
     * @returns {boolean}
     */
    hay_chips() {
      return this.solo_atencion_activo
        || Boolean(this.status_filtro_activo_texto)
        || this.solo_sin_responder_activo
        || Boolean(this.chats_total_texto)
    },
  },
  watch: {
    /**
     * keep-alive: si Leads ya está activo, activated() no corre al pulsar Leads otra vez.
     * El menú incrementa leads_reload_version; este watcher dispara la recarga completa.
     *
     * @returns {void}
     */
    '$store.state.lead.leads_reload_version'(new_version, old_version) {
      if (new_version === old_version) {
        return
      }
      this.reload_module_from_nav()
    },
  },
  /**
   * El deep link del panel de inicio (`?filtro=sin-responder`) se aplica ANTES del primer GET, que
   * sale en `mounted()`. Sin el parámetro se commitea `false` a propósito: el estado del store
   * sobrevive a la navegación y entrar a /leads a secas tiene que mostrar la bandeja completa.
   *
   * @returns {void}
   */
  created() {
    this.$store.commit('lead/set_chats_filtros', {
      solo_atencion: this.$route.query.filtro === 'sin-responder',
      solo_sin_responder: false,
    })
  },

  mounted() {
    /* Guardar la versión de recarga inicial para comparar en activated() */
    this._last_leads_reload_version = this.$store.state.lead.leads_reload_version
    /* Escape (cierra la conversación) y resize (teléfono/escritorio). Con guarda: no se duplican. */
    this.agregar_listeners_globales()
    /* Meta del modelo `lead`: la necesita el ModelModal para armar sus grupos/campos. Antes la
       precargaba ResourceView; ahora nadie más la pide en esta vista. */
    this.$store.dispatch('meta/fetch_meta', 'lead').catch(function () {
      return null
    })
    /* La lista, desde la primera página. */
    this.$store.dispatch('lead/fetch_chats', { page: 1 })
    /* Al montar la vista, verificar si la URL trae ?lead_id para abrir el modal directo. */
    this.open_lead_from_query_param()
    /* Totales de no leídos por estado (badge del menú). `ensure_*`: el Nav pide lo mismo en este
       mismo tick (y lo repite cada vez que se remonta, que es cada vez que se sale de la
       conversación de un lead). */
    this.$store.dispatch('lead/ensure_unread_badges_fresh')
    /* Conteos globales por estado para las tarjetas. */
    this.$store.dispatch('lead/fetch_status_cards')
    /* Restaurar scroll si el usuario volvió desde la conversación WhatsApp de un lead. */
    this.restore_scroll_position()
    /* keep-alive: activated() corre INMEDIATAMENTE después de este mounted() en el primer
       montaje, y su rama "vengo de otro módulo" repite todo lo de acá arriba. Esta bandera hace
       que la primera activación no haga nada: se acaba de cargar todo. */
    this._primera_activacion_pendiente = true
  },

  /**
   * keep-alive: se llama cada vez que Leads vuelve a ser la vista activa.
   * Detecta si el usuario clickeó Leads en el menú (reload solicitado) comparando
   * leads_reload_version. En ese caso recarga la lista y resetea filtros, igual que un remount.
   * Si viene de otro módulo o de la conversación, refresca la lista respetando los filtros
   * y restaura el scroll guardado.
   *
   * Además vuelve a enganchar los listeners globales que `deactivated()` soltó y vuelve a marcar
   * como «mirándose» la conversación abierta a la derecha (si la hay).
   * @returns {void}
   */
  activated() {
    this.agregar_listeners_globales()
    /* El ancho pudo cambiar mientras Leads estaba en segundo plano. */
    this.on_window_resize()
    if (this.selected_lead) {
      this.$store.commit('lead/set_lead_conversation_visible_id', this.selected_lead.id)
    }
    if (this._primera_activacion_pendiente) {
      this._primera_activacion_pendiente = false
      return
    }
    const current_version = this.$store.state.lead.leads_reload_version
    if (current_version !== this._last_leads_reload_version) {
      this.reload_module_from_nav()
      this.$store.dispatch('lead/fetch_status_cards')
      /* Si venimos de una navegación con ?lead_id (ej. desde el panel del closer), activated()
         también tiene que revisar el query param, igual que mounted(). */
      this.open_lead_from_query_param()
      return
    }
    /* Deep link desde Inicio con la vista ya en caché: el parámetro llega acá y no a created(). */
    if (this.$route.query.filtro === 'sin-responder' && !this.solo_atencion_activo) {
      this.$store.commit('lead/set_chats_filtros', { solo_atencion: true })
    }
    /* Venimos de otro módulo o de la conversación: la lista no se actualizó en segundo plano
       (el socket solo refresca filas estando en esta ruta), así que se vuelve a pedir la primera
       página con los mismos filtros. */
    this.$store.dispatch('lead/fetch_chats', { page: 1 })
    this.$store.dispatch('lead/ensure_unread_badges_fresh')
    this.$store.dispatch('lead/fetch_status_cards')
    this.restore_scroll_position()
    this.open_lead_from_query_param()
  },

  /**
   * keep-alive: Leads pasa a segundo plano (el usuario fue a otro módulo). Se sueltan los listeners
   * globales (si no, Escape seguiría actuando desde otra pantalla) y el lead abierto deja de contar
   * como «mirándolo»: sus mensajes nuevos no se marcan leídos mientras nadie lo ve.
   * @returns {void}
   */
  deactivated() {
    document.removeEventListener('keydown', this.on_keydown_escape)
    window.removeEventListener('resize', this.on_window_resize)
    this.$store.commit('lead/set_lead_conversation_visible_id', null)
  },

  /**
   * Desmontaje real (no keep-alive): se sueltan los listeners globales para no dejar fugas.
   * @returns {void}
   */
  beforeUnmount() {
    document.removeEventListener('keydown', this.on_keydown_escape)
    window.removeEventListener('resize', this.on_window_resize)
  },

  methods: {
    /**
     * Engancha los listeners globales (Escape y resize) una sola vez: `mounted()` y `activated()`
     * corren seguidos en la primera entrada y no tienen que duplicarlos.
     * @returns {void}
     */
    agregar_listeners_globales() {
      if (this._listeners_globales) {
        /* Ya están puestos: se sacan y se vuelven a poner por si `deactivated()` los soltó a medias. */
        document.removeEventListener('keydown', this.on_keydown_escape)
        window.removeEventListener('resize', this.on_window_resize)
      }
      document.addEventListener('keydown', this.on_keydown_escape)
      window.addEventListener('resize', this.on_window_resize)
      this._listeners_globales = true
    },
    /**
     * Recalcula si el ancho es de teléfono al redimensionar o rotar. Al pasar a teléfono con una
     * conversación abierta se deselecciona: en teléfono la conversación va por ruta.
     * @returns {void}
     */
    on_window_resize() {
      this.is_mobile = window.innerWidth < 768
      if (this.is_mobile && this.selected_lead) {
        this.selected_lead = null
      }
    },
    /**
     * Escape vuelve al resumen (cierra la conversación abierta). Se ignora si otro handler ya lo
     * consumió, si hay un modal abierto (mismo criterio que Soporte), si el foco está en un campo
     * editable (para no perder un borrador ni pisar el Escape del buscador) o si no hay lead elegido.
     * @param {KeyboardEvent} event Evento keydown del document.
     * @returns {void}
     */
    on_keydown_escape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
        return
      }
      if (!this.selected_lead || this.modal_lead || this.show_alta_externa) {
        return
      }
      if (document.querySelector('[aria-modal="true"], .modal.show')) {
        return
      }
      const activo = document.activeElement
      const tag = activo && activo.tagName ? activo.tagName.toLowerCase() : ''
      const es_editable = tag === 'input' || tag === 'textarea' || tag === 'select'
        || Boolean(activo && activo.isContentEditable)
        || Boolean(activo && activo.closest && activo.closest('[contenteditable]'))
      if (es_editable) {
        return
      }
      event.preventDefault()
      this.selected_lead = null
    },
    /**
     * Contenedor que scrollea de verdad: el documento tiene `overflow: hidden` y el scroll vive en
     * `<main.app-main-scroll>` (ver `_app.sass`). `window.scrollTo` acá no mueve nada.
     * @returns {Element}
     */
    scroll_container() {
      const main = this.$el && this.$el.closest ? this.$el.closest('.app-main-scroll') : null
      return main || document.scrollingElement || document.documentElement
    },
    /**
     * Guarda la posición de scroll antes de navegar a la conversación en teléfono.
     * @returns {void}
     */
    save_scroll_position() {
      const el = this.scroll_container()
      this.$store.commit('lead/set_scroll_y', el ? (el.scrollTop || 0) : 0)
    },
    /**
     * Restaura la posición de scroll guardada al volver desde la conversación de un lead.
     * Doble nextTick para esperar a que la lista termine de pintar.
     * @returns {void}
     */
    restore_scroll_position() {
      const saved_y = this.$store.state.lead.scroll_y
      if (!saved_y || saved_y <= 0) {
        return
      }
      const self = this
      this.$nextTick(function () {
        self.$nextTick(function () {
          const el = self.scroll_container()
          if (el) {
            el.scrollTop = saved_y
          }
          self.$store.commit('lead/set_scroll_y', 0)
        })
      })
    },
    /**
     * @returns {void}
     */
    scroll_to_top() {
      const el = this.scroll_container()
      if (el) {
        el.scrollTop = 0
      }
    },

    /**
     * Recarga Leads como primera entrada: resetea filtros y UI local y pide la lista de nuevo.
     * Invocado desde activated() (keep-alive) o desde el watcher de leads_reload_version.
     *
     * @returns {void}
     */
    reload_module_from_nav() {
      this._last_leads_reload_version = this.$store.state.lead.leads_reload_version
      /* Volver a Leads desde el menú es una entrada limpia: también se cae el deep link de
         "solo sin responder", chip y query incluidos. */
      this.limpiar_filtro_de_la_query()
      this.$store.commit('lead/set_chats_filtros', { q: '', status: null, solo_atencion: false, solo_sin_responder: false })
      this.$store.commit('lead/set_scroll_y', 0)
      this.active_status_slug = null
      this.selected_lead = null
      this.modal_lead = null
      this.overview_key = this.overview_key + 1
      this.$store.dispatch('lead/fetch_chats', { page: 1 })
      this.scroll_to_top()
    },
    /**
     * Saca `filtro` de la query sin recargar la vista, dejando el resto de los parámetros.
     *
     * ⚠️ Borra SOLO `filtro`: `lead_id` tiene que poder convivir con el deep link
     * (`/leads?filtro=sin-responder&lead_id=5`), igual que `open_lead_from_query_param()` borra
     * solo `lead_id` y deja el `filtro` puesto.
     *
     * @returns {void}
     */
    limpiar_filtro_de_la_query() {
      if (!this.$route.query.filtro) {
        return
      }
      const query = Object.assign({}, this.$route.query)
      delete query.filtro
      this.$router.replace({ query: query }).catch(function () {})
    },
    /**
     * ✕ del chip: apaga el filtro de atención, saca `filtro` de la query y recarga la lista.
     *
     * @returns {void}
     */
    quitar_filtro_sin_responder() {
      this.$store.commit('lead/set_chats_filtros', { solo_atencion: false })
      this.limpiar_filtro_de_la_query()
      this.$store.dispatch('lead/fetch_chats', { page: 1 })
    },

    /**
     * Si la URL trae ?lead_id=N (ej. al entrar desde un link de notificación WhatsApp, desde el
     * closer o desde el header de la conversación en teléfono), busca ese lead y abre su modal.
     * Limpia el query param después para que un refresh no lo vuelva a disparar.
     * @returns {void}
     */
    open_lead_from_query_param() {
      const lead_id = this.$route.query.lead_id
      if (!lead_id) {
        return
      }
      const self = this
      this.$store.dispatch('lead/fetch_full_model', lead_id).then(function (lead) {
        if (!lead) {
          self.$root.$emit('open_toast', 'No se encontró el lead solicitado.')
          return
        }
        self.on_open_lead_modal(lead)
      }).catch(function () {
        self.$root.$emit('open_toast', 'Error al cargar el lead solicitado.')
      }).then(function () {
        const query = Object.assign({}, self.$route.query)
        delete query.lead_id
        self.$router.replace({ query: query }).catch(function () {})
      })
    },

    /**
     * Abre el modal de detalle del lead. Alcanza con un objeto con `id`: el ModelModal pide el
     * registro completo por su cuenta al abrirse.
     * @param {Object} lead
     * @returns {void}
     */
    on_open_lead_modal(lead) {
      if (!lead || !lead.id) {
        return
      }
      this.modal_lead = lead
    },
    /**
     * Sincroniza el cierre del modal disparado desde adentro (BaseModal: Escape/backdrop/botón).
     * @param {boolean} value
     * @returns {void}
     */
    on_lead_modal_show(value) {
      if (!value) {
        this.modal_lead = null
      }
    },
    /**
     * @returns {void}
     */
    on_close_lead_modal() {
      this.modal_lead = null
    },
    /**
     * Guardar del modal: el lead vuelve actualizado; se refresca su fila y las tarjetas (pudo
     * cambiar de estado a mano).
     * @param {Object} model
     * @returns {void}
     */
    on_lead_modal_saved(model) {
      this.on_record_updated(model)
    },
    /**
     * Sincroniza en la lista, la conversación y las tarjetas los cambios que llegan desde el
     * modal (Guardar o acciones de las solapas extra) o desde la conversación abierta a la derecha.
     * @param {Object} model lead actualizado en backend.
     * @returns {void}
     */
    on_record_updated(model) {
      if (!model || !model.id) {
        return
      }
      this.$store.dispatch('lead/upsert_model_in_lists', model)
      const conv = this.$store.state.lead.lead_en_conversacion
      if (conv && conv.id == model.id) {
        this.$store.commit('lead/update_lead_en_conversacion', model)
      }
      /* La fila de chat tiene otra forma que el lead (texto del último mensaje, semáforo): se
         vuelve a pedir en vez de armarla acá. */
      this.$store.dispatch('lead/fetch_chat_row', model.id)
      /* Editar el lead a mano puede haberle cambiado el estado, y ese es el único camino de
         cambio de estado que no pasa por el socket. */
      this.$store.dispatch('lead/fetch_status_cards')
    },

    /**
     * Abre la conversación WhatsApp del lead.
     * En escritorio/tablet (≥768 px): la elige en el lugar, a la derecha de la lista, sin cambiar la URL
     * (como Soporte). Clic en el chat que ya está abierto: no hace nada.
     * En teléfono (<768 px): navega a la ruta de pantalla completa.
     * Si venía del modal (botón de la solapa Resumen), el modal se cierra antes: quedaría por
     * encima de la conversación.
     * @param {Object} lead Lead de la fila o del modal.
     * @returns {void}
     */
    on_open_conversation(lead) {
      if (!lead || !lead.id) {
        return
      }
      if (this.modal_lead) {
        this.modal_lead = null
      }
      if (this.is_mobile) {
        this.save_scroll_position()
        this.$router.push({ name: 'lead_conversation', params: { lead_id: lead.id } })
        return
      }
      if (this.selected_lead && this.selected_lead.id === lead.id) {
        return
      }
      this.selected_lead = lead
    },
    /**
     * ✕ del header de la conversación: vuelve al resumen.
     * @returns {void}
     */
    on_conversation_close() {
      this.selected_lead = null
    },
    /**
     * Propaga la actualización del lead recibida desde la conversación abierta.
     * Si el lead actualizado es el que está abierto, refresca la referencia local
     * para que el watcher de LeadConversationView detecte el cambio.
     * @param {Object} model Lead actualizado.
     * @returns {void}
     */
    on_conversation_record_updated(model) {
      this.on_record_updated(model)
      if (this.selected_lead && model && model.id && this.selected_lead.id === model.id) {
        this.selected_lead = Object.assign({}, this.selected_lead, model)
      }
    },

    /**
     * Clic en una tarjeta de estado: filtra la lista por ese estado (o por los slugs de una
     * tarjeta agrupada, como "Demo" u "Otros"). Volver a clickear la misma tarjeta saca el filtro:
     * sin la barra de grupos ya no hay botón "Todos". Cambiar de tarjeta apaga «sin responder»: ese
     * filtro va atado a la tarjeta cuyo botón lo prendió.
     *
     * @param {{ value: string, text: string, slugs?: string[] }} card
     * @returns {void}
     */
    on_select_status_card(card) {
      if (!card || !card.value) {
        return
      }
      if (this.active_status_slug === card.value) {
        this.limpiar_filtro_de_estado()
        return
      }
      this.active_status_slug = card.value
      const status = Array.isArray(card.slugs) && card.slugs.length ? card.slugs.join(',') : card.value
      this.$store.commit('lead/set_chats_filtros', { status: status, solo_sin_responder: false })
      this.$store.dispatch('lead/fetch_chats', { page: 1 })
    },
    /**
     * Clic en el botoncito «N sin responder» de una tarjeta (22/10/2026): deja en la lista solo los
     * leads de ESA tarjeta que esperan respuesta. Si la tarjeta no estaba activa, la activa; si ya
     * estaba filtrando por «sin responder», lo saca y deja la tarjeta (se vuelven a ver todos los de
     * su estado). El número del botón y las filas salen del mismo scope en el servidor.
     *
     * @param {{ value: string, text: string, slugs?: string[] }} card
     * @returns {void}
     */
    on_select_pending_card(card) {
      if (!card || !card.value) {
        return
      }
      if (this.active_status_slug === card.value && this.solo_sin_responder_activo) {
        this.quitar_filtro_sin_responder_de_tarjeta()
        return
      }
      this.active_status_slug = card.value
      const status = Array.isArray(card.slugs) && card.slugs.length ? card.slugs.join(',') : card.value
      this.$store.commit('lead/set_chats_filtros', { status: status, solo_sin_responder: true })
      this.$store.dispatch('lead/fetch_chats', { page: 1 })
    },
    /**
     * Apaga solo «sin responder»; la tarjeta de estado sigue filtrando.
     *
     * @returns {void}
     */
    quitar_filtro_sin_responder_de_tarjeta() {
      this.$store.commit('lead/set_chats_filtros', { solo_sin_responder: false })
      this.$store.dispatch('lead/fetch_chats', { page: 1 })
    },
    /**
     * Saca el filtro de estado y, con él, «sin responder» (que va atado a una tarjeta).
     *
     * @returns {void}
     */
    limpiar_filtro_de_estado() {
      this.active_status_slug = null
      this.$store.commit('lead/set_chats_filtros', { status: null, solo_sin_responder: false })
      this.$store.dispatch('lead/fetch_chats', { page: 1 })
    },
  },
}
</script>

<style scoped>
/* Alto pantalla: resta el padding vertical típico de <main> (p-2 / p-md-3 en App.vue), igual que
   `.support-view`. La lista y la conversación scrollean cada una por su lado. */
.leads-view {
  height: calc(100dvh - 2.5rem);
  max-height: calc(100dvh - 2.5rem);
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
}

/* Teléfono: una sola columna, sin alto fijo; scrollea la página (así funciona el scroll guardado
   al ir y volver de la conversación). */
.leads-view--mobile {
  display: block !important;
  height: auto;
  max-height: none;
  overflow: visible;
}

/* Los hijos flex de las dos columnas tienen que poder encogerse para que el scroll sea interno
   (Bootstrap no trae `min-h-0`). */
.leads-left,
.leads-right__conversation,
.leads-right__overview {
  min-height: 0;
}

.leads-left {
  width: 30%;
  min-width: 300px;
  border-right: 1px solid #e9ecef;
}

.leads-view--mobile .leads-left {
  width: 100%;
  min-width: 0;
  border-right: none;
}

/* Filtros activos arriba de la lista. */
.leads-left-top {
  padding: 8px;
  border-bottom: 1px solid #e9ecef;
}

/* Columna de la conversación / resumen: min-h-0 + min-w-0 permiten el scroll interno. */
.leads-right {
  min-width: 0;
  min-height: 0;
  flex: 1 1 0;
}

.leads-right__conversation {
  min-width: 0;
}

/* El resumen scrollea solo cuando no entra. */
.leads-right__overview {
  overflow-y: auto;
}

/* La conversación embebida ocupa todo el alto que dejan el próximo contacto y el header. */
.leads-right__conversation :deep(.conversation-view--embedded) {
  flex: 1 1 0;
  min-height: 0;
  height: auto;
}

/* En teléfono los chips y los botones comparten una fila angosta: los chips se truncan antes de romperla. */
@media (max-width: 575.98px) {
  .leads-left-top .badge {
    max-width: 70vw;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
