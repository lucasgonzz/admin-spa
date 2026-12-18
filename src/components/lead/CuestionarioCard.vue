<template>
  <!-- Sin cuestionarios (o API vieja con 404) no se renderiza nada. -->
  <div v-if="ultimo" class="card mb-3 border-secondary border-opacity-25 cuestionario-card">
    <div class="card-header small fw-semibold d-flex flex-wrap align-items-center gap-2">
      <span>Diagnóstico web</span>
      <span class="cuestionario-badge" :class="clase_del_resultado(ultimo.resultado)">{{ ultimo.resultado_label || ultimo.resultado }}</span>
      <span class="text-muted fw-normal ms-auto">{{ ultimo.created_at }}</span>
    </div>
    <div class="card-body small">
      <p v-if="ultimo.motivo" class="mb-2 text-break">{{ ultimo.motivo }}</p>
      <ul class="list-unstyled mb-2">
        <li v-for="(item, indice) in ultimo.respuestas" :key="indice" class="mb-1">
          <span class="text-muted">{{ item.pregunta }}</span><br />
          <strong class="text-break">{{ item.respuesta }}</strong>
        </li>
      </ul>
      <p v-if="reunion_texto" class="mb-1">
        {{ reunion_texto }}
        <a v-if="ultimo.reunion && ultimo.reunion.meet_url" :href="ultimo.reunion.meet_url" target="_blank" rel="noopener">Abrir Meet</a>
      </p>
      <!-- Resumen y transcripción de la videollamada que grabó el bot (U4): sólo con la grabación lista. -->
      <div v-if="resumen_de_la_videollamada" class="mt-2">
        <call-summary-panel :call_summary="resumen_de_la_videollamada" />
      </div>
      <details v-if="anteriores.length || ultimo.atribucion" class="mt-2">
        <summary>Anteriores y atribución</summary>
        <div v-if="ultimo.atribucion" class="text-break mt-1">
          <span class="text-muted">Atribución:</span> {{ atribucion_texto(ultimo.atribucion) }}
        </div>
        <div v-for="anterior in anteriores" :key="anterior.id" class="border-top pt-2 mt-2">
          <span class="cuestionario-badge" :class="clase_del_resultado(anterior.resultado)">{{ anterior.resultado_label || anterior.resultado }}</span>
          <span class="text-muted ms-2">{{ anterior.created_at }}</span>
          <ul class="list-unstyled mb-0 mt-1">
            <li v-for="(item, indice) in anterior.respuestas" :key="indice">
              <span class="text-muted">{{ item.pregunta }}</span> <strong class="text-break">{{ item.respuesta }}</strong>
            </li>
          </ul>
        </div>
      </details>
    </div>
  </div>
</template>

<script>
import api from '@/utils/axios'
import CallSummaryPanel from '@/components/lead/resumen/CallSummaryPanel.vue'
import { clase_del_resultado, texto_de_la_reunion, ordenar_cuestionarios, resumen_con_transcripcion, ultima_grabacion } from '@/utils/cuestionario_lead'

/**
 * Tarjeta «Diagnóstico web» de la ficha del lead: resultado, respuestas y reunión del último cuestionario
 * que contestó en la landing, y (en un desplegable) los anteriores y la atribución. Consume el contrato C5
 * `GET lead/{id}/cuestionarios`; si el endpoint no existe (API vieja, 404) o falla, no muestra nada.
 */
export default {
  name: 'LeadCuestionarioCard',
  components: { CallSummaryPanel },
  props: {
    /** Id del lead del que se piden los cuestionarios. */
    leadId: { type: [Number, String], required: true },
  },
  data() {
    return {
      /** Cuestionarios del lead, del más nuevo al más viejo. */
      cuestionarios: [],
    }
  },
  computed: {
    /** Último cuestionario (el más nuevo) o null si no hay. */
    ultimo() {
      return this.cuestionarios.length ? this.cuestionarios[0] : null
    },
    /** Cuestionarios anteriores al último. */
    anteriores() {
      return this.cuestionarios.slice(1)
    },
    /** Resumen y transcripción de la última grabación lista del último cuestionario (null si no hay ninguna lista). */
    resumen_de_la_videollamada() {
      /** Última grabación del diagnóstico (la lista, no una en curso o fallida). */
      const grabacion = this.ultimo ? ultima_grabacion({ grabaciones: (this.ultimo.grabaciones || []).filter(function (otra) { return otra.estado === 'lista' }) }) : null
      return resumen_con_transcripcion(grabacion)
    },
    /** Texto de la reunión del último cuestionario ('' si no pidió). */
    reunion_texto() {
      return this.ultimo ? texto_de_la_reunion(this.ultimo.reunion) : ''
    },
  },
  watch: {
    leadId: {
      immediate: true,
      handler() {
        this.cargar()
      },
    },
  },
  methods: {
    clase_del_resultado,
    /**
     * Pide los cuestionarios del lead (C5). El 404 se silencia: una API vieja no rompe la ficha.
     * Descarta la respuesta si mientras tanto cambió el lead mostrado.
     */
    cargar() {
      const self = this
      const id = this.leadId
      this.cuestionarios = []
      api
        .get(`lead/${id}/cuestionarios`, { silent_error_statuses: [404] })
        .then(function (respuesta) {
          if (self.leadId !== id) {
            return
          }
          const lista = respuesta && respuesta.data ? respuesta.data.cuestionarios : []
          self.cuestionarios = ordenar_cuestionarios(lista)
        })
        .catch(function () {
          if (self.leadId === id) {
            self.cuestionarios = []
          }
        })
    },
    /**
     * Resume la atribución UTM/anuncio en una línea.
     *
     * @param {Object} atribucion Bloque `atribucion` de C5 (claves libres).
     * @returns {string} Texto «clave: valor · …» o «Sin atribución».
     */
    atribucion_texto(atribucion) {
      const partes = []
      Object.keys(atribucion || {}).forEach(function (clave) {
        if (atribucion[clave]) {
          partes.push(clave + ': ' + atribucion[clave])
        }
      })
      return partes.length ? partes.join(' · ') : 'Sin atribución'
    },
  },
}
</script>

<style scoped>
.cuestionario-badge {
  display: inline-block;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  color: #fff;
}
.cuestionario-badge--calificado {
  background: #198754;
}
.cuestionario-badge--tibio {
  background: #b7791f;
}
.cuestionario-badge--descalificado,
.cuestionario-badge--desconocido {
  background: #6c757d;
}
</style>
