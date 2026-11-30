<template>
  <!--
    Editor compartido del vencimiento de la prueba (misión ficha-lead-prueba): los días de prueba y la fecha de fin,
    sincronizados (cambiar uno acomoda el otro). Lo usan la solapa «Prueba» y la sección «Prueba gratuita» de la ficha
    del tablero. Con `solo_lectura` (perfil «Sólo Leads») muestra «N días · termina el DD/MM/AAAA» sin campos.
  -->
  <div class="prueba-vencimiento">
    <p v-if="solo_lectura" class="small mb-0">
      <strong>{{ prueba.trial_days }} {{ prueba.trial_days === 1 ? 'día' : 'días' }}</strong>
      <template v-if="prueba.vence_el"> · termina el {{ fecha_legible(prueba.vence_el) }}</template>
    </p>

    <div v-else>
      <div class="row g-2">
        <div class="col-12 col-sm-5">
          <label class="form-label small fw-semibold mb-1" :for="id_dias">Días de prueba</label>
          <input
            :id="id_dias"
            v-model.number="dias"
            type="number"
            class="form-control form-control-sm"
            min="1"
            :max="prueba.max_dias || 365"
            @input="dias_cambiaron"
          />
        </div>
        <div v-if="tiene_fechas" class="col-12 col-sm-7">
          <label class="form-label small fw-semibold mb-1" :for="id_fecha">Termina el</label>
          <input
            :id="id_fecha"
            v-model="fecha"
            type="date"
            class="form-control form-control-sm"
            :min="prueba.vence_el_minimo"
            :max="prueba.vence_el_maximo"
            @input="fecha_cambio"
          />
        </div>
      </div>
      <p class="text-muted small mt-1 mb-0">
        Se cuentan desde el inicio de la prueba<template v-if="prueba.inicio_el"> ({{ fecha_legible(prueba.inicio_el) }})</template>.
        Con más días, una prueba vencida vuelve a estar activa.
      </p>

      <!-- Aviso D3: la fecha ya pasó, la prueba se da por vencida al guardar -->
      <p v-if="ya_paso" class="small text-warning mt-2 mb-0">Esa fecha ya pasó: la prueba se va a dar por vencida.</p>
      <p v-if="error_local" class="small text-danger mt-2 mb-0">{{ error_local }}</p>
      <div v-if="save_error" class="alert alert-danger py-2 small mt-2 mb-0">{{ save_error }}</div>
      <div v-if="c3_texto" class="small mt-2 mb-0" :class="c3_estado === 'ok' ? 'text-success' : 'text-warning'">
        {{ c3_texto }}
      </div>

      <div class="d-flex justify-content-end mt-3">
        <button type="button" class="btn btn-primary btn-sm prueba-vencimiento__guardar" :disabled="saving || !puede_guardar" @click="guardar">
          {{ saving ? 'Guardando...' : 'Guardar' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { sumar_dias, dias_entre, fecha_legible, validar_fecha_de_fin } from '@/utils/prueba_vencimiento'

/**
 * Editor de días y fecha de fin de la prueba gratuita.
 *
 * Props: `prueba` (JSON de GET .../prueba), `ruta` (`/lead/{id}/prueba` o `/client/{id}/prueba`) y `solo_lectura`.
 * Evento: `guardado(payload)` con la respuesta 200 del PUT. Con el backend nuevo manda siempre `{vence_el}`; si el
 * backend todavía no trae las fechas del contrato, cae a `{trial_days}` y muestra sólo el campo de días.
 */
export default {
  name: 'PruebaVencimientoEditor',
  props: {
    prueba: { type: Object, required: true },
    ruta: { type: String, required: true },
    solo_lectura: { type: Boolean, default: false },
  },
  emits: ['guardado'],
  data() {
    return {
      // Días escritos en el campo (número entero o null mientras se edita).
      dias: null,
      // Fecha de fin escrita en el campo (AAAA-MM-DD o vacía).
      fecha: '',
      saving: false,
      save_error: null,
      c3_estado: null,
      c3_texto: '',
    }
  },
  computed: {
    /** true si el backend manda las fechas del contrato (alta, mínimo y máximo). */
    tiene_fechas() {
      return !!(this.prueba.inicio_el && this.prueba.vence_el_minimo && this.prueba.vence_el_maximo)
    },
    id_dias() {
      return 'prueba-ed-dias-' + this.ruta.replace(/[^a-z0-9]/gi, '-')
    },
    id_fecha() {
      return 'prueba-ed-fecha-' + this.ruta.replace(/[^a-z0-9]/gi, '-')
    },
    /** Día de hoy del navegador, sólo para el aviso informativo de «ya pasó». */
    hoy() {
      const ahora = new Date()
      const mes = String(ahora.getMonth() + 1).padStart(2, '0')
      const dia = String(ahora.getDate()).padStart(2, '0')
      return ahora.getFullYear() + '-' + mes + '-' + dia
    },
    /** Resultado de validar la fecha escrita (null si no hay fechas del contrato). */
    validacion() {
      if (!this.tiene_fechas || !this.fecha) {
        return null
      }
      return validar_fecha_de_fin(this.prueba, this.fecha, this.hoy)
    },
    ya_paso() {
      return !!(this.validacion && this.validacion.ok && this.validacion.ya_paso)
    },
    error_local() {
      return this.validacion && !this.validacion.ok ? this.validacion.mensaje : ''
    },
    puede_guardar() {
      if (this.tiene_fechas) {
        return !!(this.validacion && this.validacion.ok)
      }
      const max = this.prueba.max_dias || 365
      return Number.isInteger(this.dias) && this.dias >= 1 && this.dias <= max
    },
  },
  watch: {
    // Cuando llega una prueba nueva (otra carga o un guardado) se vuelven a copiar los valores a los campos.
    prueba: {
      immediate: true,
      handler() {
        this.copiar_de_la_prueba()
      },
    },
  },
  methods: {
    /** Copia días y fecha de la prueba a los campos editables. */
    copiar_de_la_prueba() {
      this.dias = this.prueba.trial_days || null
      this.fecha = this.prueba.vence_el || ''
      if (this.prueba.c3 && this.prueba.c3.estado) {
        this.c3_estado = this.prueba.c3.estado
        this.c3_texto = this.texto_de_c3(this.prueba.c3)
      }
    },
    /** El usuario tocó los días: la fecha se acomoda sola (alta + días). */
    dias_cambiaron() {
      if (this.tiene_fechas && Number.isInteger(this.dias) && this.dias >= 1) {
        this.fecha = sumar_dias(this.prueba.inicio_el, this.dias) || ''
      }
    },
    /** El usuario tocó la fecha: los días se acomodan solos (días entre el alta y la fecha). */
    fecha_cambio() {
      const calculo = this.fecha ? dias_entre(this.prueba.inicio_el, this.fecha) : null
      this.dias = calculo !== null ? calculo : this.dias
    },
    fecha_legible(dia) {
      return fecha_legible(dia)
    },
    /** Texto del resultado del aviso al sistema del cliente (contrato C3). */
    texto_de_c3(c3) {
      if (!c3 || !c3.estado) {
        return ''
      }
      if (c3.estado === 'ok') {
        return 'El sistema del cliente ya tiene el vencimiento nuevo.'
      }
      if (c3.estado === 'sin_ruta') {
        return 'Guardado en el admin. El sistema del cliente todavía no tiene la ruta del vencimiento: lo toma al actualizarse.'
      }
      return 'Guardado en el admin, pero no se le pudo avisar al sistema del cliente: ' + (c3.mensaje || c3.estado) + '.'
    },
    /** Guarda: PUT con la fecha de fin (o los días si el backend es viejo) y avisa con `guardado`. */
    guardar() {
      const self = this
      if (!this.puede_guardar) {
        return
      }
      const cuerpo = this.tiene_fechas ? { vence_el: this.fecha } : { trial_days: this.dias }
      self.saving = true
      self.save_error = null
      self.c3_texto = ''
      api
        .put(this.ruta, cuerpo, { silent_error: true })
        .then(function (res) {
          self.saving = false
          window.dispatchEvent(new CustomEvent('admin-spa-toast', {
            detail: { message: 'Vencimiento de la prueba guardado.', variant: 'success' },
          }))
          self.$emit('guardado', res.data || {})
        })
        .catch(function (error) {
          self.save_error = resolve_error_message(error)
          self.saving = false
        })
    },
  },
}
</script>

<style scoped>
@media (max-width: 575.98px) {
  .prueba-vencimiento__guardar {
    width: 100%;
  }
}
</style>
