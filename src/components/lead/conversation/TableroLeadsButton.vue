<template>
  <!-- Sin pipeline de leads (API vieja, archivado o no sembrado) el botón no se muestra. -->
  <button
    v-if="pipeline"
    type="button"
    class="icon-btn"
    :class="en_tablero ? 'text-primary' : 'text-muted'"
    :title="titulo"
    :aria-label="en_tablero ? 'Quitar del tablero de Leads' : 'Agregar al tablero de Leads'"
    :aria-pressed="en_tablero ? 'true' : 'false'"
    :disabled="ocupado || (cargando && !error_de_carga)"
    @click="on_click"
  >
    <span v-if="ocupado" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
    <i v-else-if="en_tablero" class="bi bi-kanban-fill" aria-hidden="true" />
    <i v-else class="bi bi-kanban" aria-hidden="true" />
  </button>
</template>

<script>
import api from '@/utils/axios'
import { show_toast } from '@/components/pipeline/pipeline_helpers'
import {
  pipeline_de_leads,
  tarjeta_abierta,
  resultado_del_alta,
  texto_confirmar_quitar,
  titulo_del_boton,
} from '@/utils/lead_tablero'

/**
 * Botón del header de la conversación para agregar o quitar al lead del tablero de Leads del
 * pipeline (misión leads-estilo-soporte).
 *
 * - En el tablero (tarjeta abierta en el pipeline `lead`): ícono relleno y azul. Un clic pide
 *   confirmación (`window.confirm`) y, si se acepta, borra la tarjeta (DELETE pipeline-opportunities/{id}).
 * - Fuera del tablero: ícono de contorno y gris. Un clic crea la tarjeta en la primera etapa abierta
 *   (POST pipelines/{id}/opportunities), sin confirmación.
 *
 * Sólo consume endpoints existentes de admin-api; la decisión «¿está en el tablero?» vive en
 * `utils/lead_tablero.js`.
 *
 * Props:
 *   lead_id     {Number|String} Lead del header.
 *   lead_name   {String}        Nombre para el texto de confirmación.
 *   refresh_key {String}        Cambia cuando cambia el estado del lead (el embudo crea o cierra
 *                               la tarjeta solo): al cambiar se vuelve a leer el tablero.
 *
 * Método público: `reload()` (lo llama el header tras registrar una llamada).
 */
export default {
  name: 'TableroLeadsButton',
  props: {
    lead_id: { type: [Number, String], default: null },
    lead_name: { type: String, default: '' },
    refresh_key: { type: String, default: '' },
  },
  data() {
    return {
      /** true mientras se lee el tablero. */
      cargando: false,
      /** true mientras corre el alta o la baja. */
      ocupado: false,
      /** Tarjeta abierta del lead en el pipeline de leads (null = no está en el tablero). */
      tarjeta: null,
      /** true si la última lectura falló: el botón queda deshabilitado visualmente y el clic reintenta. */
      error_de_carga: false,
      /** Número de secuencia de la lectura vigente: descarta respuestas de un lead anterior. */
      request_seq: 0,
    }
  },
  computed: {
    /**
     * Pipeline del tablero de Leads, del store (null si no existe o está archivado).
     * @returns {Object|null}
     */
    pipeline() {
      return pipeline_de_leads(this.$store.state.pipeline.pipelines)
    },
    /**
     * @returns {boolean}
     */
    en_tablero() {
      return this.tarjeta !== null
    },
    /**
     * Nombre de la etapa actual de la tarjeta ('' si no está en el tablero).
     * @returns {string}
     */
    nombre_etapa() {
      return this.tarjeta && this.tarjeta.stage && this.tarjeta.stage.name ? this.tarjeta.stage.name : ''
    },
    /**
     * Tooltip del botón.
     * @returns {string}
     */
    titulo() {
      if (this.error_de_carga) {
        return 'No se pudo leer el tablero. Clic para reintentar.'
      }
      return titulo_del_boton(this.en_tablero, this.nombre_etapa)
    },
  },
  watch: {
    /** Otro lead: se vuelve a leer su tarjeta. */
    lead_id() {
      this.tarjeta = null
      /* Un alta o baja en vuelo del lead anterior no debe dejar bloqueado el botón del nuevo. */
      this.ocupado = false
      this.reload()
    },
    /** Cambió el estado del lead (socket): el embudo pudo crear o cerrar la tarjeta. */
    refresh_key() {
      this.reload()
    },
  },
  mounted() {
    this.reload()
  },
  methods: {
    /**
     * Lee el tablero: asegura los pipelines en el store y pide las oportunidades del lead. Si no
     * hay pipeline de leads, el botón no se muestra y no se pide nada más.
     *
     * @returns {void}
     */
    reload() {
      const self = this
      if (!this.lead_id) {
        this.tarjeta = null
        return
      }
      const lead_id = this.lead_id
      this.request_seq = this.request_seq + 1
      const seq = this.request_seq
      this.cargando = true
      const asegurar_pipelines = this.pipeline
        ? Promise.resolve()
        : this.$store.dispatch('pipeline/fetch_pipelines')
      asegurar_pipelines
        .then(function () {
          if (!self.pipeline) {
            return null
          }
          return api.get('/pipeline-opportunities', { params: { lead_id: lead_id } })
        })
        .then(function (res) {
          if (seq !== self.request_seq) {
            return
          }
          const data = res && res.data ? res.data : {}
          self.tarjeta = self.pipeline ? tarjeta_abierta(data.opportunities, self.pipeline.id) : null
          self.error_de_carga = false
        })
        .catch(function () {
          if (seq !== self.request_seq) {
            return
          }
          /* El interceptor de axios ya mostró el motivo; el botón queda para reintentar. */
          self.error_de_carga = true
        })
        .then(function () {
          if (seq === self.request_seq) {
            self.cargando = false
          }
        })
    },
    /**
     * Clic: con error de lectura reintenta; en el tablero lo quita (con confirmación); si no, lo agrega.
     *
     * @returns {void}
     */
    on_click() {
      if (this.ocupado) {
        return
      }
      if (this.error_de_carga) {
        this.reload()
        return
      }
      if (this.en_tablero) {
        this.quitar()
      } else {
        this.agregar()
      }
    },
    /**
     * Alta sin confirmación: crea la tarjeta en la primera etapa abierta del pipeline de leads.
     *
     * @returns {void}
     */
    agregar() {
      const self = this
      if (!this.pipeline) {
        return
      }
      /* Lead al que se le hace el alta: la conversación no tiene :key y el botón es la misma
         instancia al cambiar de lead, así que la respuesta puede llegar con otro lead mostrado
         y se descarta (si no, la tarjeta de A quedaría pegada a B y un «quitar» borraría la de A). */
      const lead_capturado = this.lead_id
      this.ocupado = true
      api
        .post('/pipelines/' + this.pipeline.id + '/opportunities', {
          subjects: [{ type: 'lead', id: lead_capturado }],
        })
        .then(function (res) {
          if (String(self.lead_id) !== String(lead_capturado)) {
            return
          }
          const resultado = resultado_del_alta(res ? res.data : null)
          if (resultado.estado === 'creada') {
            self.tarjeta = resultado.tarjeta
            show_toast('Agregado al tablero de Leads.')
          } else if (resultado.estado === 'no_encontrado') {
            show_toast('No se encontró el lead.', 'danger')
          } else {
            /* «Ya estaba» (otra pestaña o el embudo la creó): se relee y queda rellena. */
            self.reload()
          }
        })
        .catch(function () {
          /* El interceptor de axios ya mostró el motivo; el estado visual queda como estaba. */
          return null
        })
        .then(function () {
          /* Si se cambió de lead, el `ocupado` ya lo soltó el watch: no se toca el del lead nuevo. */
          if (String(self.lead_id) === String(lead_capturado)) {
            self.ocupado = false
          }
        })
    },
    /**
     * Baja con confirmación: borra la tarjeta (y su historial) del tablero.
     *
     * @returns {void}
     */
    quitar() {
      const self = this
      /* Tarjeta y lead del lead mostrado al hacer clic: el DELETE usa esa tarjeta y su
         respuesta se descarta si mientras tanto se cambió de lead. */
      const tarjeta = this.tarjeta
      const lead_capturado = this.lead_id
      if (!tarjeta) {
        return
      }
      const nombre = this.lead_name || 'Lead #' + this.lead_id
      if (!window.confirm(texto_confirmar_quitar(nombre, this.nombre_etapa))) {
        return
      }
      this.ocupado = true
      api
        .delete('/pipeline-opportunities/' + tarjeta.id)
        .then(function () {
          if (String(self.lead_id) !== String(lead_capturado)) {
            return
          }
          self.tarjeta = null
          show_toast('Quitado del tablero de Leads.')
        })
        .catch(function (error) {
          if (String(self.lead_id) !== String(lead_capturado)) {
            return
          }
          /* 404: la tarjeta ya no existía (la borró otro): se relee para mostrar la realidad. */
          if (error && error.response && error.response.status === 404) {
            self.reload()
          }
        })
        .then(function () {
          /* Si se cambió de lead, el `ocupado` ya lo soltó el watch: no se toca el del lead nuevo. */
          if (String(self.lead_id) === String(lead_capturado)) {
            self.ocupado = false
          }
        })
    },
  },
}
</script>
