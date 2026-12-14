<template>
  <form class="bg-light rounded p-2 mt-2" :aria-labelledby="'factura-cuota-titulo-' + cuota.id" @submit.prevent="confirmar">
    <p :id="'factura-cuota-titulo-' + cuota.id" class="small fw-semibold mb-2">
      Facturar · cuota {{ cuota.numero }} ({{ format_monto_con_moneda(importe, cuota.moneda) }})
    </p>
    <div class="row g-2">
      <div class="col-12" :class="en_pesos ? '' : 'col-md-8'">
        <label :for="'factura-cuota-descripcion-' + cuota.id" class="form-label small mb-1">Descripción en la factura</label>
        <textarea
          :id="'factura-cuota-descripcion-' + cuota.id"
          v-model="form.descripcion"
          rows="2"
          :maxlength="descripcion_maxima"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': mostrar_errores && validacion.errores.descripcion }"
          :aria-describedby="'factura-cuota-largo-' + cuota.id"
        ></textarea>
        <div :id="'factura-cuota-largo-' + cuota.id" class="form-text small">
          {{ largo_descripcion }}/{{ descripcion_maxima }}. Vacía, la factura usa la descripción por defecto.
        </div>
      </div>
      <!-- La cotización sólo existe en cuotas que no son en pesos: la Factura C sale siempre en pesos. -->
      <div v-if="!en_pesos" class="col-12 col-md-4">
        <label :for="'factura-cuota-cotizacion-' + cuota.id" class="form-label small mb-1">
          Cotización (ARS por {{ moneda }})
        </label>
        <input
          :id="'factura-cuota-cotizacion-' + cuota.id"
          v-model="form.cotizacion"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          placeholder="Ej. 1200,50"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': error_cotizacion }"
          :aria-invalid="error_cotizacion ? 'true' : 'false'"
          :aria-describedby="'factura-cuota-cotizacion-ayuda-' + cuota.id"
        />
        <div
          :id="'factura-cuota-cotizacion-ayuda-' + cuota.id"
          class="form-text small"
          :class="{ 'text-danger': error_cotizacion }"
        >
          {{ error_cotizacion || 'Sin punto de miles (1200,50) o con coma decimal (1.200,50). Hasta cuatro decimales.' }}
        </div>
      </div>
    </div>

    <!-- Total que se va a facturar, siempre en pesos y antes de confirmar. -->
    <p class="small mb-0 mt-2" aria-live="polite">
      Total a facturar:
      <strong v-if="validacion.total_pesos !== null">{{ format_monto_con_moneda(validacion.total_pesos, 'ARS') }}</strong>
      <span v-else class="text-muted">
        {{ error_cotizacion ? 'corregí la cotización para ver el total en pesos' : 'cargá la cotización para ver el total en pesos' }}
      </span>
      <!-- La tasa como se interpretó, en formato es-AR (nunca el texto crudo): «× 1.200,5». -->
      <span v-if="!en_pesos && validacion.total_pesos !== null" class="text-muted">
        ({{ format_monto_con_moneda(importe, cuota.moneda) }} × {{ cotizacion_interpretada.texto }})
      </span>
    </p>
    <p v-if="mostrar_errores && otros_errores" class="text-danger small mb-0 mt-1" role="alert">{{ otros_errores }}</p>
    <p v-if="error" class="text-danger small mb-0 mt-1 factura-cuota-form__error" role="alert">{{ error }}</p>

    <div class="d-flex flex-wrap justify-content-end gap-2 mt-2">
      <button type="button" class="btn btn-secondary btn-sm" :disabled="enviando" @click="$emit('cancelar')">Cancelar</button>
      <button type="submit" class="btn btn-primary btn-sm" :disabled="enviando">
        {{ enviando ? 'Emitiendo...' : 'Emitir Factura C' }}
      </button>
    </div>
  </form>
</template>

<script>
import { format_monto_con_moneda } from '@/components/cobranzas/plata'
import {
  DESCRIPCION_MAXIMA,
  armar_payload_de_factura,
  descripcion_inicial,
  importe_a_facturar,
  interpretar_cotizacion,
  validar_formulario,
} from '@/components/cobranzas/facturacion_cuota'

/**
 * Formulario de la Factura C de una cuota de venta (misión arca-cuotas-ventas, 9/12/2026).
 *
 * Va debajo de la tabla de cuotas, como los de pago y edición, y nunca a la vez que ellos. Pide la
 * descripción que sale en el PDF y, si la cuota no es en pesos, la cotización; muestra el total en
 * pesos antes de confirmar. No hace el request: emite `confirmar` con el payload ya armado por
 * `armar_payload_de_factura` y la tabla se encarga del POST (así el "en curso" vive en un solo lugar).
 */
export default {
  name: 'VentasTabFacturaCuotaForm',
  props: {
    /** Cuota a facturar, tal como la arma `cuota_para_json` en la API. */
    cuota: { type: Object, required: true },
    /** Venta dueña de la cuota, si se conoce (suma su descripción a la precargada). */
    venta: { type: Object, default: null },
    /** true mientras corre el POST de emisión: bloquea el doble envío. */
    enviando: { type: Boolean, default: false },
    /** Mensaje de error de la última emisión (rechazo de ARCA, total desactualizado, red). */
    error: { type: String, default: '' },
  },
  emits: ['confirmar', 'cancelar'],
  data() {
    return {
      // Largo máximo de la descripción, para el maxlength y el contador.
      descripcion_maxima: DESCRIPCION_MAXIMA,
      // Campos editables: descripción precargada y cotización vacía (la carga el operador).
      form: { descripcion: descripcion_inicial(
        // La descripción fiscal usa el número histórico si la cuota viene de una venta; si es suelta, el suyo.
        Object.assign({}, this.cuota, { numero: this.cuota.numero_historico || this.cuota.numero }),
        this.venta
      ), cotizacion: '' },
      // Los errores se muestran recién después del primer intento de confirmar.
      mostrar_errores: false,
    }
  },
  computed: {
    /**
     * Importe de la cuota que se factura, en su moneda.
     * @returns {number|null}
     */
    importe() {
      return importe_a_facturar(this.cuota)
    },
    /**
     * Moneda de la cuota en mayúsculas (USD si no viene).
     * @returns {string}
     */
    moneda() {
      return String(this.cuota.moneda || 'USD').toUpperCase()
    },
    /**
     * true si la cuota es en pesos: no hay cotización.
     * @returns {boolean}
     */
    en_pesos() {
      return this.moneda === 'ARS'
    },
    /**
     * Validación en vivo del formulario, con el total en pesos.
     * @returns {{valido: boolean, errores: Object<string, string>, total_pesos: number|null}}
     */
    validacion() {
      return validar_formulario(this.cuota, this.form)
    },
    /**
     * Cotización tal como se interpretó, con su texto en formato es-AR para mostrar junto al total.
     * @returns {{numero: number|null, texto: string, error: string|null}}
     */
    cotizacion_interpretada() {
      return interpretar_cotizacion(this.form.cotizacion)
    },
    /**
     * Error de la cotización a mostrar: después del primer intento de confirmar o, si ya hay algo
     * escrito, en vivo (así «1.200» avisa la ambigüedad antes de confirmar).
     * @returns {string}
     */
    error_cotizacion() {
      if (this.en_pesos) {
        return ''
      }
      const escrita = String(this.form.cotizacion || '').trim() !== ''
      return (this.mostrar_errores || escrita) && this.validacion.errores.cotizacion ? this.validacion.errores.cotizacion : ''
    },
    /**
     * Caracteres de la descripción tal como se mandará (sin espacios de los bordes).
     * @returns {number}
     */
    largo_descripcion() {
      return String(this.form.descripcion || '').trim().length
    },
    /**
     * Errores que no tienen campo propio (cuota no habilitada, importe o descripción).
     * @returns {string}
     */
    otros_errores() {
      const errores = this.validacion.errores
      return [errores.cuota, errores.importe, errores.descripcion].filter(Boolean).join(' ')
    },
  },
  methods: {
    format_monto_con_moneda,
    /**
     * Valida y, si está todo bien, emite `confirmar` con el payload del POST.
     */
    confirmar() {
      if (this.enviando) {
        return
      }
      this.mostrar_errores = true
      if (!this.validacion.valido) {
        return
      }
      this.$emit('confirmar', armar_payload_de_factura(this.cuota, this.form))
    },
  },
}
</script>

<style scoped lang="scss">
/* Los mensajes de ARCA pueden traer códigos largos sin espacios: que no desborden en teléfono. */
.factura-cuota-form__error {
	overflow-wrap: anywhere;
}
</style>
