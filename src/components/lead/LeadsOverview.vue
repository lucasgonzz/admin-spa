<template>
  <section class="leads-overview" :class="{ 'leads-overview--compact': compact }" aria-label="Resumen de leads">
    <!--
      Encabezado + accesos: lo que antes era la barra superior de Leads.vue. En el resumen de la
      derecha (como SupportOverview en Soporte) va arriba; compacto (teléfono) sólo quedan los botones.
    -->
    <div class="leads-overview__top d-flex align-items-center flex-wrap gap-2 mb-3">
      <div v-if="!compact" class="leads-overview__heading me-auto">
        <h1 class="h5 mb-1"><i class="bi bi-people me-2" aria-hidden="true" />Tus leads</h1>
        <p class="small text-muted mb-0">Elegí un chat para conversar o una tarjeta para filtrar la lista.</p>
      </div>
      <div class="d-flex align-items-center gap-2" :class="{ 'ms-auto': compact }">
        <!-- Botón toggle para el panel de demos agendadas (próximas, en curso y realizadas) -->
        <button
          type="button"
          class="btn btn-sm"
          :class="show_demos_agendadas ? 'btn-primary' : 'btn-outline-primary'"
          title="Mostrar u ocultar demos agendadas"
          aria-label="Mostrar u ocultar demos agendadas"
          :aria-pressed="show_demos_agendadas ? 'true' : 'false'"
          @click="show_demos_agendadas = !show_demos_agendadas"
        >
          <i class="bi bi-calendar-check" aria-hidden="true" />
        </button>
        <!--
          Catálogo de demos: desde la misión demos-instalacion-y-ecommerce (31/8/2026) tiene
          ruta propia en el módulo Demos, así que este botón navega en vez de abrir un modal.
          Es un router-link y no un botón con @click para que se pueda abrir en otra pestaña
          con ctrl+click, como cualquier link del admin.
        -->
        <router-link
          class="btn btn-outline-primary btn-sm"
          to="/demos/catalogo"
          title="Gestionar catálogo de demos"
          aria-label="Gestionar catálogo de demos"
        >
          <i class="bi bi-window-sidebar" aria-hidden="true" />
        </router-link>
      </div>
    </div>

    <atribucion-metricas />

    <!-- Tarjetas de estado: cuántos leads hay en cada estado clave y cuántos necesitan respuesta.
         Los conteos son GLOBALES (no aplican el texto buscado ni el filtro de atención). Son el
         único filtro por estado que quedó: clic filtra la lista, otro clic lo saca. El filtro vive
         en `Leads.vue`: acá sólo se reenvían los clics. -->
    <lead-status-cards
      :cards="cards"
      :active_status_slug="active_status_slug"
      :pending_filter="true"
      :active_sin_responder="active_sin_responder"
      :loading="loading"
      @select="$emit('select-status', $event)"
      @select-pending="$emit('select-pending', $event)"
    />

    <!-- Panel de demos agendadas: visible sólo cuando el toggle está activo -->
    <demos-agendadas-panel :show="show_demos_agendadas" @open-lead="$emit('open-lead', $event)" />
  </section>
</template>

<script>
import AtribucionMetricas from '@/components/lead/AtribucionMetricas.vue'
import LeadStatusCards from '@/components/lead/LeadStatusCards.vue'
import DemosAgendadasPanel from '@/components/lead/DemosAgendadasPanel.vue'

/**
 * Resumen que se ve a la derecha de la lista de Leads cuando no hay ningún chat abierto (el
 * equivalente de `SupportOverview` en Soporte; misión leads-estilo-soporte): encabezado, accesos a
 * demos y catálogo, métricas de atribución, tarjetas de estado (que filtran la lista) y el panel de
 * demos agendadas. En teléfono se usa `compact` arriba de la lista.
 *
 * Props:
 *   cards                {Array}   Tarjetas de GET /lead/status-cards (las trae `Leads.vue` del store).
 *   active_status_slug   {String}  Tarjeta que está filtrando (null = ninguna).
 *   active_sin_responder {Boolean} «Sólo sin responder» activo.
 *   loading              {Boolean} Las tarjetas están cargando.
 *   compact              {Boolean} Versión de teléfono: sin encabezado grande.
 *
 * Eventos:
 *   select-status  - clic en una tarjeta (payload: la tarjeta).
 *   select-pending - clic en «N sin responder» de una tarjeta (payload: la tarjeta).
 *   open-lead      - clic en una fila del panel de demos (payload: el lead).
 */
export default {
  name: 'LeadsOverview',
  components: { AtribucionMetricas, LeadStatusCards, DemosAgendadasPanel },
  props: {
    cards: { type: Array, default: function () { return [] } },
    active_status_slug: { type: String, default: null },
    active_sin_responder: { type: Boolean, default: false },
    loading: { type: Boolean, default: false },
    compact: { type: Boolean, default: false },
  },
  emits: ['select-status', 'select-pending', 'open-lead'],
  data() {
    return {
      /** Controla la visibilidad del panel de demos agendadas. */
      show_demos_agendadas: false,
    }
  },
}
</script>

<style scoped>
/* En escritorio el resumen ocupa el alto de la columna derecha y scrollea solo. */
.leads-overview {
  width: 100%;
  padding: 1.25rem 1.5rem;
}

.leads-overview--compact {
  padding: 0;
}
</style>
