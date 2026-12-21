<template>
  <article class="card mission-history-card" :aria-label="title">
    <div class="card-body">
      <!-- Encabezado: qué misión es, cómo va y quién la desarrolló. -->
      <header class="d-flex flex-wrap align-items-center gap-2 mb-2">
        <strong class="mission-history-text">{{ title }}</strong>
        <span class="badge text-bg-light border">{{ status_label }}</span>
        <span v-if="runner_text" class="small text-body-secondary">{{ runner_text }}</span>
      </header>

      <!-- Lo importante primero: qué se hizo. -->
      <section class="mb-3">
        <h3 class="h6 mb-1">{{ done.label }}</h3>
        <p class="mb-0 mission-history-text" :class="{ 'text-body-secondary': done.empty }">{{ done.text }}</p>
      </section>

      <!-- Etapas con fecha y hora. -->
      <section class="mb-3">
        <h3 class="h6 mb-1">Etapas</h3>
        <dl class="row mb-0 small">
          <template v-for="stage in stages" :key="stage.key">
            <dt class="col-sm-5 fw-normal text-body-secondary">{{ stage.label }}</dt>
            <dd class="col-sm-7 mb-1">{{ stage.text }}</dd>
          </template>
        </dl>
      </section>

      <!-- Producción y aviso: uno por destino (sistema y tienda). -->
      <section v-for="(delivery, index) in deliveries" :key="index" class="mb-3">
        <h3 class="h6 mb-1">En producción · {{ delivery.target_label }}</h3>
        <p class="mb-1 small mission-history-text">{{ delivery.text }}</p>
        <p class="mb-0 small mission-history-text">
          <span class="fw-semibold">Aviso por mail:</span>
          <span v-if="delivery.notice.badge" class="badge ms-1" :class="badge_class(delivery.notice.badge.tone)">{{ delivery.notice.badge.label }}</span>
          {{ delivery.notice.text }}
        </p>
        <details v-if="delivery.notice_body" class="small mt-1">
          <summary>Texto enviado al cliente</summary>
          <p v-if="delivery.notice_title" class="fw-semibold mb-1 mission-history-text">{{ delivery.notice_title }}</p>
          <p class="mb-0 mission-history-text">{{ delivery.notice_body }}</p>
        </details>
      </section>

      <!-- Lo largo, plegado. -->
      <details v-if="tests.length" class="small mb-2">
        <summary>Pruebas ({{ tests.length }})</summary>
        <ul class="mb-0 mt-1">
          <li v-for="(test, index) in tests" :key="index" class="mission-history-text">{{ test }}</li>
        </ul>
      </details>
      <details v-if="mission.request" class="small" :open="done.empty">
        <summary>Pedido original</summary>
        <p class="mb-0 mt-1 mission-history-text">{{ mission.request }}</p>
      </details>
    </div>
  </article>
</template>

<script>
import { mission_status_label } from '@/utils/support_missions'
import { runner_line, mission_stages, done_summary, delivery_summary, notice_summary } from '@/utils/support_mission_history'

/**
 * Tarjeta de una misión del historial. Todo el texto va por interpolación, sin HTML crudo.
 */
export default {
  name: 'MissionHistoryCard',
  props: {
    /** Misión tal como la devuelve `GET support-ticket/{id}/missions`. */
    mission: { type: Object, required: true },
  },
  methods: {
    /** Clase de Bootstrap según el tono de la insignia (verde, amarillo o neutro). */
    badge_class(tone) {
      return { success: 'text-bg-success', warning: 'text-bg-warning' }[tone] || 'text-bg-secondary'
    },
  },
  computed: {
    /** «Correctiva #81» o «Funcionalidad #80». */
    title() {
      return (this.mission.mission_type === 'bug' ? 'Correctiva' : 'Funcionalidad') + ' #' + this.mission.id
    },
    /** Estado del desarrollo en palabras. */
    status_label() { return mission_status_label(this.mission) },
    /** Quién la desarrolló. */
    runner_text() { return runner_line(this.mission) },
    /** Qué se hizo (o aviso de que no quedó registrado). */
    done() { return done_summary(this.mission) },
    /** Etapas con fecha. */
    stages() { return mission_stages(this.mission) },
    /** Pruebas registradas, o lista vacía. */
    tests() { return Array.isArray(this.mission.tests) ? this.mission.tests : [] },
    /** Entregas con su resumen y el aviso ya traducidos. */
    deliveries() {
      const rows = Array.isArray(this.mission.deliveries) ? this.mission.deliveries : []
      return rows.map((row) => ({
        ...delivery_summary(row),
        notice: notice_summary(row.notice),
        notice_title: row.notice && row.notice.title,
        notice_body: row.notice && row.notice.body,
      }))
    },
  },
}
</script>

<style scoped>
/* Textos largos del servidor: respetan saltos de línea y nunca desbordan en 360 px. */
.mission-history-text { white-space: pre-line; overflow-wrap: anywhere; }
.mission-history-card { min-width: 0; }
</style>
