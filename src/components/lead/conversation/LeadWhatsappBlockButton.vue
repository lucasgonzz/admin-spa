<template>
  <!-- Sin teléfono utilizable o con la API anterior (404) el botón no se muestra. -->
  <button
    v-if="visible"
    type="button"
    class="icon-btn"
    :class="bloqueado ? 'text-danger' : 'text-muted'"
    :title="titulo"
    :aria-label="bloqueado ? 'Desbloquear número' : 'Bloquear número'"
    :aria-pressed="bloqueado ? 'true' : 'false'"
    :disabled="ocupado || cargando"
    @click="on_click"
  >
    <span v-if="ocupado || cargando" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
    <i v-else-if="bloqueado" class="bi bi-slash-circle-fill" aria-hidden="true" />
    <i v-else class="bi bi-slash-circle" aria-hidden="true" />
  </button>
</template>

<script>
import api from '@/utils/axios'
import { show_toast } from '@/components/pipeline/pipeline_helpers'

/**
 * Botón del header de la conversación para bloquear o desbloquear el WhatsApp del número del lead
 * (misión bloquear-numero-lead). Bloqueado, los mensajes nuevos de ese número no entran al admin;
 * el historial se conserva.
 *
 * Contrato (admin-api): GET/PUT /lead/{id}/whatsapp-block -> { phone, blocked }.
 * El PUT manda el teléfono que devolvió el GET, para que el back rechace si cambió mientras tanto.
 * La respuesta del PUT es la verdad: no hay actualización optimista.
 *
 * Props:
 *   lead_id   {Number|String} Lead del header.
 *   lead_name {String}        Nombre para el texto de confirmación.
 */
export default {
  name: 'LeadWhatsappBlockButton',
  props: {
    lead_id: { type: [Number, String], default: null },
    lead_name: { type: String, default: '' },
  },
  data() {
    return {
      /** true mientras se lee el estado. */
      cargando: false,
      /** true mientras corre el bloqueo o desbloqueo. */
      ocupado: false,
      /** Teléfono canónico del lead según el back (null = sin teléfono utilizable). */
      telefono: null,
      /** true si el número está bloqueado. */
      bloqueado: false,
      /** false si la API no tiene el recurso (404, API anterior): el botón no se muestra. */
      disponible: true,
      /** Secuencia vigente, compartida por lecturas y escrituras: toda respuesta de otra secuencia se descarta. */
      request_seq: 0,
    }
  },
  computed: {
    /**
     * @returns {boolean} true si hay API, lead y un teléfono con el que operar.
     */
    visible() {
      return Boolean(this.disponible && this.lead_id && typeof this.telefono === 'string' && this.telefono.trim() !== '')
    },
    /**
     * Tooltip del botón.
     * @returns {string}
     */
    titulo() {
      return this.bloqueado ? 'Desbloquear número' : 'Bloquear número: no entrarán más sus mensajes de WhatsApp.'
    },
  },
  watch: {
    /** Recarga el estado al abrir otra conversación. */
    lead_id() {
      this.reload()
    },
  },
  mounted() {
    this.reload()
  },
  methods: {
    /**
     * Lee el estado del bloqueo del lead mostrado.
     *
     * @returns {void}
     */
    reload() {
      const self = this
      this.request_seq = this.request_seq + 1
      const seq = this.request_seq
      /* Se descarta el estado anterior; una escritura en vuelo queda obsoleta por la secuencia. */
      this.telefono = null
      this.bloqueado = false
      this.disponible = true
      this.ocupado = false
      this.cargando = false
      if (!this.lead_id) {
        return
      }
      this.cargando = true
      api
        .get('/lead/' + this.lead_id + '/whatsapp-block', { silent_error_statuses: [404] })
        .then(function (res) {
          if (seq !== self.request_seq) {
            return
          }
          const data = res && res.data ? res.data : {}
          self.telefono = typeof data.phone === 'string' ? data.phone : null
          self.bloqueado = data.blocked === true
          self.disponible = true
        })
        .catch(function (error) {
          if (seq !== self.request_seq) {
            return
          }
          /* 404: la API todavía no tiene el recurso. Otro error: el interceptor ya avisó. */
          if (error && error.response && error.response.status === 404) {
            self.disponible = false
          }
        })
        .then(function () {
          if (seq === self.request_seq) {
            self.cargando = false
          }
        })
    },
    /**
     * Clic: bloquear pide confirmación; desbloquear (reversible y sin riesgo) va directo.
     *
     * @returns {void}
     */
    on_click() {
      if (this.ocupado || this.cargando || !this.visible) {
        return
      }
      const nuevo_estado = !this.bloqueado
      if (nuevo_estado) {
        const nombre = this.lead_name || 'Lead #' + this.lead_id
        const texto =
          '¿Bloquear el número ' + this.telefono + ' (' + nombre + ')?\n\n' +
          'No entrarán mensajes nuevos de WhatsApp de este número al admin. ' +
          'Se conserva el historial. Podés desbloquearlo cuando quieras.'
        if (!window.confirm(texto)) {
          return
        }
      }
      this.escribir(nuevo_estado)
    },
    /**
     * Manda el nuevo estado y muestra el que devuelve el back. Si falla, el estado queda como estaba.
     *
     * @param {boolean} nuevo_estado
     * @returns {void}
     */
    escribir(nuevo_estado) {
      const self = this
      /* Misma secuencia que la lectura: si cambió el lead (también A→B→A) o se releyó el estado,
         la respuesta es obsoleta y se descarta. */
      this.request_seq = this.request_seq + 1
      const seq = this.request_seq
      const lead_capturado = this.lead_id
      this.ocupado = true
      api
        .put('/lead/' + lead_capturado + '/whatsapp-block', { phone: this.telefono, blocked: nuevo_estado }, { silent_error: true })
        .then(function (res) {
          if (seq !== self.request_seq) {
            return
          }
          const data = res && res.data ? res.data : {}
          self.telefono = typeof data.phone === 'string' ? data.phone : self.telefono
          self.bloqueado = data.blocked === true
          show_toast(self.bloqueado ? 'Número bloqueado.' : 'Número desbloqueado.')
        })
        .catch(function (error) {
          if (seq !== self.request_seq) {
            return
          }
          const motivo = error && error.response && error.response.data && error.response.data.message
          if (error && error.response && error.response.status === 409) {
            /* El teléfono de la ficha cambió: se relee el estado y hay que confirmar de nuevo. */
            show_toast('El teléfono del lead cambió. Se actualizó el estado: revisalo y volvé a confirmar.', 'danger')
            self.reload()
            return
          }
          show_toast(
            (nuevo_estado ? 'No se pudo bloquear el número.' : 'No se pudo desbloquear el número.') +
              (motivo ? ' ' + motivo : ''),
            'danger'
          )
        })
        .then(function () {
          if (seq === self.request_seq) {
            self.ocupado = false
          }
        })
    },
  },
}
</script>
