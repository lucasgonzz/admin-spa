<template>
  <div class="p-3 prueba-tab">
    <!-- Sin registro guardado todavía: no hay id al que pedirle la prueba -->
    <p v-if="!record || !record.id" class="text-muted small fst-italic mb-0">
      Guardá el {{ sujeto_label }} primero para ver su prueba gratuita.
    </p>

    <div v-else-if="loading" class="text-center py-4">
      <span class="spinner-border spinner-border-sm text-primary" role="status" aria-hidden="true" />
      <p class="text-muted small mt-2 mb-0">Cargando...</p>
    </div>

    <div v-else-if="load_error" class="alert alert-danger py-2 small mb-0">
      {{ load_error }}
    </div>

    <!-- No es una prueba: lo decimos y listo (la solapa existe en toda ficha, no solo en las de prueba) -->
    <p v-else-if="!prueba || !prueba.en_prueba" class="text-muted small mb-0">
      Este {{ sujeto_label }} no tiene una prueba gratuita.
    </p>

    <div v-else>
      <!-- ============================================================ -->
      <!-- Estado de la prueba: badge, vencimiento, días restantes, URL  -->
      <!-- ============================================================ -->
      <div class="card mb-3">
        <div class="card-body">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span class="badge" :class="badge_class">{{ badge_label }}</span>
            <span class="small text-muted">{{ texto_vencimiento }}</span>
          </div>
          <!-- Link del sistema: el cargado a mano primero, la instancia de prueba debajo (misión ficha-lead-prueba) -->
          <prueba-link-del-sistema :prueba="prueba" @guardado="al_guardar_algo" />
          <div v-if="prueba.url && !prueba.lead_id" class="small">
            Sistema:
            <a :href="prueba.url" target="_blank" rel="noopener">{{ prueba.url }}</a>
          </div>
          <div v-if="prueba.instancia" class="small text-muted mt-1">
            Instancia <strong>{{ prueba.instancia.nombre }}</strong>
            · {{ prueba.instancia.estado }}{{ prueba.instancia.dormida ? ' (dormida)' : '' }}
            · versión {{ prueba.instancia.version || '?' }}
            <span v-if="prueba.instancia.error" class="text-danger d-block mt-1">{{ prueba.instancia.error }}</span>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- Días y fecha de fin, editables (editor compartido con la ficha -->
      <!-- del tablero). Al guardar se recalcula el vencimiento desde el -->
      <!-- inicio de la prueba y se le avisa al ERP (contrato C3).       -->
      <!-- ============================================================ -->
      <div v-if="prueba.estado !== 'prueba_borrada'" class="card mb-3">
        <div class="card-body">
          <prueba-vencimiento-editor :prueba="prueba" :ruta="ruta" @guardado="al_guardar_algo" />
        </div>
      </div>

      <!-- M4: seguimiento -->
      <!-- Acá monta M4 (Martín e importación) su `PruebaSeguimiento.vue` — hitos, envíos y avisos a Tomás —
           debajo de los días y de la instancia, antes del pie. Esta es la ÚNICA solapa `prueba` del modal del
           lead y de la ficha del cliente: M4 no agrega otra, se engancha acá. -->
      <PruebaSeguimiento :record="record" :model_name="model_name" />

      <p class="text-muted small mb-0">
        Para contratar: «Promover a cliente» desde el lead. No se reinstala nada: esta instancia es su sistema definitivo.
        El pool completo está en <router-link to="/pruebas">Pruebas</router-link>.
      </p>
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import PruebaSeguimiento from '@/components/prueba/PruebaSeguimiento.vue'
import PruebaVencimientoEditor from '@/components/prueba/PruebaVencimientoEditor.vue'
import PruebaLinkDelSistema from '@/components/prueba/PruebaLinkDelSistema.vue'

/**
 * Solapa «Prueba» de la ficha del cliente y del modal del lead (programa «Prueba gratuita de 7
 * días», misión prueba-alta-instancia, 3/11/2026).
 *
 * Es la MISMA solapa para los dos: deduce el sujeto del `model_name` que le pasa el modal
 * (`client` o `lead`, como `SubjectPipelinesTab`) y le pega a `GET/PUT client/{id}/prueba` o a
 * `GET/PUT lead/{id}/prueba`. El PUT escribe `trial_days` y `trial_ends_at` en el admin y le avisa
 * al sistema del cliente (C3 `admin-sync/prueba/vencimiento`); el resultado de ese aviso se muestra
 * abajo del campo.
 */
export default {
  name: 'PruebaTab',
  components: { PruebaSeguimiento, PruebaVencimientoEditor, PruebaLinkDelSistema },
  props: {
    record: { type: Object, default: null },
    model_name: { type: String, default: 'client' },
  },
  data() {
    return {
      loading: false,
      load_error: null,
      prueba: null,
    }
  },
  computed: {
    es_lead() {
      return this.model_name === 'lead'
    },
    sujeto_label() {
      return this.es_lead ? 'lead' : 'cliente'
    },
    ruta() {
      return (this.es_lead ? '/lead/' : '/client/') + this.record.id + '/prueba'
    },
    badge_label() {
      if (!this.prueba) {
        return ''
      }
      if (this.prueba.estado === 'prueba_vencida') {
        return 'Prueba vencida'
      }
      if (this.prueba.estado === 'prueba_borrada') {
        return 'Prueba borrada'
      }
      return 'Prueba activa'
    },
    badge_class() {
      if (!this.prueba) {
        return 'bg-secondary'
      }
      if (this.prueba.estado === 'prueba_vencida') {
        return 'bg-warning text-dark'
      }
      if (this.prueba.estado === 'prueba_borrada') {
        return 'bg-secondary'
      }
      return 'bg-success'
    },
    texto_vencimiento() {
      if (!this.prueba || !this.prueba.trial_ends_at) {
        return 'Sin fecha de vencimiento.'
      }
      const fecha = this.formatear_fecha(this.prueba.trial_ends_at)
      if (this.prueba.dias_restantes === 0) {
        return 'Venció el ' + fecha + '.'
      }
      const restantes = this.prueba.dias_restantes
      return 'Vence el ' + fecha + ' (' + restantes + (restantes === 1 ? ' día' : ' días') + ').'
    },
  },
  watch: {
    'record.id': function (nuevo_id, viejo_id) {
      if (nuevo_id && nuevo_id !== viejo_id) {
        this.cargar()
      }
    },
  },
  mounted() {
    this.cargar()
    // Si otra parte de la pantalla (la ficha del tablero) cambia la prueba, esta solapa se recarga.
    window.addEventListener('admin-spa-prueba-actualizada', this.al_prueba_actualizada)
  },
  beforeUnmount() {
    window.removeEventListener('admin-spa-prueba-actualizada', this.al_prueba_actualizada)
  },
  methods: {
    cargar() {
      const self = this
      if (!this.record || !this.record.id) {
        return
      }
      self.loading = true
      self.load_error = null
      api
        .get(this.ruta, { silent_error: true })
        .then(function (res) {
          self.aplicar(res.data || {})
          self.loading = false
        })
        .catch(function (error) {
          self.load_error = resolve_error_message(error)
          self.loading = false
        })
    },
    /** Guarda la copia de la prueba que llega del servidor. */
    aplicar(payload) {
      this.prueba = payload || null
    },
    /**
     * El editor o el link guardaron algo: se actualiza la copia y se avisa al resto de la pantalla.
     *
     * @param {Object} payload Respuesta 200 del PUT.
     */
    al_guardar_algo(payload) {
      this.aplicar(payload || {})
      window.dispatchEvent(new CustomEvent('admin-spa-prueba-actualizada', {
        detail: { lead_id: this.prueba ? this.prueba.lead_id || null : null, client_id: this.prueba ? this.prueba.client_id || null : null, origen: 'solapa' },
      }))
    },
    /**
     * Otra parte de la pantalla actualizó la prueba: recarga si es la de este registro.
     *
     * @param {CustomEvent} evento Detalle `{lead_id, client_id, origen}`.
     */
    al_prueba_actualizada(evento) {
      const detalle = (evento && evento.detail) || {}
      if (detalle.origen === 'solapa' || !this.record || !this.record.id) {
        return
      }
      const es_mia = this.es_lead ? detalle.lead_id === this.record.id : detalle.client_id === this.record.id
      if (es_mia) {
        this.cargar()
      }
    },
    formatear_fecha(valor) {
      if (!valor) {
        return '—'
      }
      const fecha = new Date(valor)
      if (Number.isNaN(fecha.getTime())) {
        return String(valor)
      }
      return fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
        + ' ' + fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    },
  },
}
</script>

<style scoped>
.prueba-tab .card {
  border-color: rgba(0, 0, 0, 0.1);
}
</style>
