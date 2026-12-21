<template>
  <!-- Pestañas Correctivas / Funcionalidades, cada una con su contador (también en cero). -->
  <ul class="nav nav-tabs flex-nowrap mission-history-tabs" role="tablist" aria-label="Tipo de misión">
    <li v-for="tab in tabs" :key="tab.type" class="nav-item" role="presentation">
      <button
        type="button"
        role="tab"
        class="nav-link"
        :class="{ active: tab.type === active_type }"
        :aria-selected="tab.type === active_type ? 'true' : 'false'"
        @click="$emit('update:active_type', tab.type)">
        {{ tab.label }}
        <span class="badge rounded-pill text-bg-secondary ms-1">{{ tab.total }}</span>
      </button>
    </li>
  </ul>
</template>

<script>
/**
 * Barra de pestañas del modal de historial de misiones. No pide nada: recibe las pestañas con
 * su contador y avisa con `update:active_type` la que se eligió.
 */
export default {
  name: 'MissionHistoryTabs',
  props: {
    /** Pestañas `[{type, label, total}]`, ya calculadas por `mission_tab_counts`. */
    tabs: { type: Array, required: true },
    /** Tipo de la pestaña vigente: `bug` o `funcionalidad`. */
    active_type: { type: String, default: 'bug' },
  },
  emits: ['update:active_type'],
}
</script>

<style scoped>
/* En teléfono las pestañas quedan en un renglón: si no entran, la tira se desplaza. */
.mission-history-tabs { overflow-x: auto; overflow-y: hidden; }
.mission-history-tabs .nav-link { white-space: nowrap; }
/* A 360 px «Funcionalidades» y su contador no entran con el padding normal: se achica para que no haya barra. */
@media (max-width: 400px) {
  .mission-history-tabs .nav-link { padding-left: 0.5rem; padding-right: 0.5rem; }
}
</style>
