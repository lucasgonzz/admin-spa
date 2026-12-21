<template>
  <base-modal :show="show" :title="'Misiones del ticket #' + ticket_id" size="lg" @update:show="on_update_show">
    <mission-history-tabs v-model:active_type="active_type" :tabs="tabs" />

    <div class="pt-3" role="tabpanel">
      <!-- Cargando -->
      <div v-if="loading" class="text-center py-4" role="status" aria-live="polite">
        <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
        <span class="ms-2">Cargando misiones…</span>
      </div>

      <!-- Error con reintento -->
      <div v-else-if="error" class="alert alert-danger d-flex flex-wrap align-items-center gap-2" role="alert">
        <span>{{ error }}</span>
        <button type="button" class="btn btn-sm btn-outline-danger" @click="load">Reintentar</button>
      </div>

      <!-- Vacío en la pestaña -->
      <p v-else-if="!visible_missions.length" class="text-body-secondary mb-0" role="status">
        Este ticket no tiene misiones {{ active_type === 'bug' ? 'correctivas' : 'de funcionalidad' }}.
      </p>

      <!-- Lista de misiones de la pestaña -->
      <div v-else class="d-flex flex-column gap-3">
        <mission-history-card v-for="mission in visible_missions" :key="mission.id" :mission="mission" />
      </div>
    </div>
  </base-modal>
</template>

<script>
import api from '@/utils/axios'
import BaseModal from '@/components/ui/BaseModal.vue'
import MissionHistoryTabs from '@/components/support/mission-history/MissionHistoryTabs.vue'
import MissionHistoryCard from '@/components/support/mission-history/MissionHistoryCard.vue'
import { missions_of_type, mission_tab_counts } from '@/utils/support_mission_history'

/**
 * Modal con el historial de misiones de un ticket: pestañas Correctivas / Funcionalidades y, por
 * misión, qué se hizo, etapas, quién la desarrolló, producción y aviso por mail.
 * Pide el endpoint cada vez que se abre y descarta respuestas viejas con un contador.
 */
export default {
  name: 'MissionHistory',
  components: { BaseModal, MissionHistoryTabs, MissionHistoryCard },
  props: {
    /** Si el modal está abierto. */
    show: { type: Boolean, default: false },
    /** Ticket del que se pide el historial. */
    ticket_id: { type: [Number, String], default: null },
    /** Pestaña con la que abre: `bug` o `funcionalidad`. */
    initial_type: { type: String, default: 'bug' },
  },
  emits: ['update:show'],
  data() {
    return { missions: [], loading: false, error: '', active_type: 'bug', consulta: 0 }
  },
  computed: {
    /** Pestañas con su contador. */
    tabs() { return mission_tab_counts(this.missions) },
    /** Misiones de la pestaña vigente. */
    visible_missions() { return missions_of_type(this.missions, this.active_type) },
    /** Cambia al abrir, al cerrar o al pasar a otro ticket: dispara una única consulta. */
    request_key() { return this.show ? 'open:' + this.ticket_id : 'closed' },
  },
  watch: {
    // Un solo observador: abrir desde otro ticket cambia `show` y `ticket_id` a la vez y debe salir una sola consulta.
    request_key() {
      if (this.show) { this.active_type = this.initial_type; this.load() }
      else { this.consulta++ }
    },
  },
  methods: {
    /** Pide el historial; una respuesta de una consulta anterior no pisa a la última. */
    load() {
      const consulta = ++this.consulta
      this.loading = true
      this.error = ''
      this.missions = []
      api.get('/support-ticket/' + this.ticket_id + '/missions').then(({ data }) => {
        if (consulta !== this.consulta) return
        this.missions = Array.isArray(data.missions) ? data.missions : []
      }).catch(() => {
        if (consulta !== this.consulta) return
        this.error = 'No pudimos traer las misiones de este ticket.'
      }).finally(() => {
        if (consulta === this.consulta) this.loading = false
      })
    },
    /** Reenvía el cierre del modal base al padre. */
    on_update_show(value) { this.$emit('update:show', value) },
  },
}
</script>
