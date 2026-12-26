<template>
  <div class="bg-light rounded p-3 mb-3 nueva-venta">
    <p class="fw-semibold small mb-2">Nueva venta</p>

    <!-- ============================================================ -->
    <!-- Qué se vende. Los tres sistemas tienen precio de lista y lo  -->
    <!-- precargan; Desarrollo a medida y Otro son de importe libre y -->
    <!-- piden descripción.                                           -->
    <!-- ============================================================ -->
    <div class="d-flex flex-wrap gap-3 mb-2">
      <div v-for="(etiqueta, clave) in productos" :key="clave" class="form-check">
        <input
          :id="'nueva-venta-producto-' + clave"
          v-model="form.productos"
          class="form-check-input"
          type="checkbox"
          :value="clave"
        />
        <label class="form-check-label small" :for="'nueva-venta-producto-' + clave">
          {{ etiqueta }}
          <span v-if="precio_de_lista(clave) !== null" class="text-muted">({{ format_monto_con_moneda(precio_de_lista(clave), 'USD') }})</span>
        </label>
      </div>
    </div>

    <div class="row g-2">
      <div class="col-6 col-md-2">
        <label class="form-label small mb-1">Moneda</label>
        <select v-model="form.moneda" class="form-select form-select-sm">
          <option value="USD">USD</option>
          <option value="ARS">ARS</option>
        </select>
      </div>
      <div class="col-6 col-md-3">
        <label class="form-label small mb-1">Total de la venta</label>
        <input
          v-model="form.monto_total"
          type="number"
          min="0"
          step="0.01"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': falta_total_en_pesos }"
          :placeholder="hay_importe_libre || form.moneda !== 'USD' ? 'Importe libre' : ''"
        />
      </div>
      <div class="col-6 col-md-2 d-flex align-items-end">
        <div class="form-check mb-1">
          <input id="nueva-venta-contado" v-model="form.contado" class="form-check-input" type="checkbox" />
          <label class="form-check-label small" for="nueva-venta-contado">
            De contado<span v-if="descuento_contado > 0" class="text-muted"> (−{{ descuento_contado }} %)</span>
          </label>
        </div>
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label small mb-1">Fecha de la venta</label>
        <input v-model="form.fecha" type="date" class="form-control form-control-sm" @change="on_fecha_cambiada" />
      </div>
      <div class="col-6 col-md-1">
        <label class="form-label small mb-1">Cuotas</label>
        <input
          v-model.number="form.cantidad_cuotas"
          type="number"
          min="1"
          max="60"
          step="1"
          class="form-control form-control-sm"
          @input="on_cantidad_escrita"
        />
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label small mb-1">1er vencimiento</label>
        <input v-model="form.primer_vencimiento" type="date" class="form-control form-control-sm" @input="vencimiento_tocado = true" />
      </div>

      <div class="col-12 col-md-6">
        <label class="form-label small mb-1">
          Descripción <span v-if="hay_importe_libre" class="text-danger">*</span>
        </label>
        <input
          v-model="form.descripcion"
          type="text"
          maxlength="255"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': intento_guardar && hay_importe_libre && !form.descripcion.trim() }"
          :placeholder="hay_importe_libre ? 'Qué se desarrolla o qué se vende' : 'Opcional'"
        />
      </div>
      <div class="col-12 col-md-6">
        <label class="form-label small mb-1">Observación</label>
        <input v-model="form.observacion" type="text" class="form-control form-control-sm" placeholder="Opcional" />
      </div>

      <!-- Comisión del vendedor: vendedor, %, y cuánto da en vivo. -->
      <div class="col-12 col-md-5">
        <label class="form-label small mb-1">Vendedor</label>
        <select v-model="form.vendedor_admin_id" class="form-select form-select-sm">
          <option :value="null">Sin vendedor</option>
          <option v-for="vendedor in vendedores" :key="vendedor.id" :value="vendedor.id">{{ vendedor.name }}</option>
        </select>
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label small mb-1">Comisión %</label>
        <input
          v-model="form.comision_porcentaje"
          type="number"
          min="0"
          max="100"
          step="0.5"
          class="form-control form-control-sm"
          :disabled="!form.vendedor_admin_id"
          @input="porcentaje_tocado = true"
        />
      </div>
      <div class="col-6 col-md-5">
        <label class="form-label small mb-1">Comisión del vendedor</label>
        <div class="form-control form-control-sm bg-white nueva-venta__comision">
          <template v-if="form.vendedor_admin_id">
            <span class="fw-semibold">{{ format_monto_con_moneda(comision_calculada, form.moneda) }}</span>
            <span class="text-muted"> · se libera a medida que paga el cliente</span>
          </template>
          <span v-else class="text-muted">Sin vendedor, sin comisión</span>
        </div>
      </div>
    </div>

    <!-- Aviso del 30 %: que se vea por qué el % cambió solo. -->
    <p v-if="aplica_suscripcion" class="small text-primary mb-0 mt-2">
      <i class="bi bi-info-circle me-1"></i>
      El cliente está en modalidad Suscripción y la venta incluye el sistema: la comisión por defecto es {{ porcentaje_suscripcion }} %.
    </p>
    <!-- En pesos no hay precio de lista: el total es obligatorio (la API contesta 422 sin él) y
         el botón Guardar queda bloqueado hasta que se cargue. -->
    <p v-if="form.moneda !== 'USD' && (hay_precio_de_lista || falta_total_en_pesos)" class="small mb-0 mt-2" :class="falta_total_en_pesos ? 'text-danger' : 'text-muted'">
      Los precios de lista son en dólares: en pesos el total no se precarga<template v-if="falta_total_en_pesos"> y hay que cargarlo para poder guardar</template>.
    </p>

    <!-- ============================================================ -->
    <!-- Las cuotas: arrancan con el mismo reparto que hace la API    -->
    <!-- (iguales, mensuales, la última absorbe el redondeo) y cada   -->
    <!-- monto y fecha se pueden escribir a mano.                     -->
    <!-- ============================================================ -->
    <div v-if="vista_previa.length" class="mt-3">
      <div class="d-flex flex-wrap align-items-baseline justify-content-between gap-2 mb-1 nueva-venta__previa">
        <p class="small text-muted mb-0">Así quedan las cuotas (se pueden editar):</p>
        <button v-if="hay_ediciones" type="button" class="btn btn-link btn-sm p-0" :disabled="guardando" @click="repartir_partes_iguales">
          Repartir en partes iguales
        </button>
      </div>
      <div class="table-responsive">
        <table class="table table-sm table-bordered small align-middle mb-0 nueva-venta__previa">
          <thead>
            <tr class="table-light">
              <th>N°</th>
              <th>Vence</th>
              <th class="text-end">Monto ({{ form.moneda }})</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(cuota, indice) in vista_previa" :key="cuota.numero">
              <td>{{ cuota.numero }}</td>
              <td>
                <input
                  :value="cuota.vencimiento"
                  type="date"
                  class="form-control form-control-sm nueva-venta__fecha-cuota"
                  :class="{ 'is-invalid': !cuota.vencimiento }"
                  :aria-label="'Vencimiento de la cuota ' + cuota.numero"
                  @input="fechas_a_mano[indice] = $event.target.value"
                />
              </td>
              <td>
                <input
                  :value="cuota.monto"
                  type="number"
                  min="0"
                  step="0.01"
                  class="form-control form-control-sm text-end nueva-venta__monto-cuota"
                  :class="{ 'is-invalid': !(Number(cuota.monto) > 0) }"
                  :aria-label="'Monto de la cuota ' + cuota.numero"
                  @input="montos_a_mano[indice] = $event.target.value"
                />
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr :class="diferencia_en_centavos ? 'text-danger' : 'text-muted'">
              <!-- En una sola celda: con la suma en la columna del monto, en el teléfono la ensanchaba. -->
              <td colspan="3">
                <div class="d-flex flex-wrap justify-content-between gap-1">
                  <span>Suma de las cuotas / total de la venta</span>
                  <span class="fw-semibold">{{ format_monto_con_moneda(suma_cuotas, form.moneda) }} / {{ format_monto_con_moneda(Number(form.monto_total), form.moneda) }}</span>
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p v-if="error_cuotas" class="text-danger small mb-0 mt-1" role="alert">{{ error_cuotas }}</p>
    </div>

    <p v-if="intento_guardar && error_validacion && error_validacion !== error_cuotas" class="text-danger small mb-0 mt-2">{{ error_validacion }}</p>

    <div class="d-flex flex-wrap justify-content-end gap-2 mt-3">
      <button type="button" class="btn btn-secondary btn-sm" :disabled="guardando" @click="$emit('cancelar')">Cancelar</button>
      <button type="button" class="btn btn-primary btn-sm" :disabled="guardando || falta_total_en_pesos || !!error_cuotas" @click="guardar">
        {{ guardando ? 'Guardando...' : 'Guardar venta' }}
      </button>
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { hoy_iso } from '@/components/cobranzas/meses'
import { format_monto_con_moneda } from '@/components/cobranzas/plata'
import {
  COMISION_PORCENTAJE_SUSCRIPCION,
  PRODUCTOS_CON_PRECIO,
  PRODUCTOS_LIBRES,
  aplicar_ediciones_de_cuotas,
  cuotas_para_payload,
  diferencia_de_cuotas_en_centavos,
  error_de_cuotas,
  hay_ediciones_de_cuotas,
  numero,
  porcentaje_sugerido,
  precio_sugerido,
  redondear,
  repartir_en_cuotas,
  suma_de_cuotas,
} from '@/components/cobranzas/ventas'

/**
 * Formulario "Nueva venta" de la pestaña Ventas del cliente (misión ventas-y-comisiones,
 * 28/10/2026).
 *
 * Arma el alta manual de una venta con todo precargado según la política de precios del
 * 26/10/2026 y la regla de comisiones del 28/10/2026, y todo editable:
 *
 * - **Total**: al tildar productos se precarga con `precios` (los tres sistemas juntos → precio
 *   de paquete; si no, la suma de los precios de lista); de contado, con el descuento de contado.
 *   Con Desarrollo a medida u Otro no hay precio: el importe es libre y la descripción
 *   obligatoria. En pesos no se precarga (los precios de lista son en dólares).
 * - **Cuotas**: una por defecto; tres si son los tres sistemas sin contado (la política); de
 *   contado, una. La tabla reparte el total igual que la API y deja escribir a mano el monto y la
 *   fecha de cada cuota; no se guarda si la suma no da el total.
 * - **Vendedor**: el `vendedor_por_defecto` (el único admin marcado "Es vendedor") o ninguno.
 * - **% de comisión**: 15, o 30 si se tilda el sistema en un cliente en Suscripción. Si el
 *   operador lo toca a mano, ya no se pisa.
 *
 * Lo escrito a mano en la tabla no se pisa al cambiar el total, el contado o los productos (se
 * muestra la diferencia). Cambiar la cantidad de cuotas vuelve a repartir los montos; cambiar el
 * primer vencimiento vuelve a calcular las fechas; "Repartir en partes iguales" descarta todo.
 *
 * Guarda con `POST client/{id}/ventas` y le pasa al orquestador la respuesta (la lista entera de
 * ventas, misma forma que el GET) con `creada`.
 */
export default {
  name: 'VentasTabNuevaVentaForm',
  props: {
    /** id del cliente al que se le vende. */
    client_id: { type: [Number, String], required: true },
    /** Mapa `{clave: etiqueta}` de los productos vendibles. */
    productos: { type: Object, default: function () { return {} } },
    /** Precios de lista: `{gestion, ecommerce, agentes, los_tres, contado_descuento}`. */
    precios: { type: Object, default: function () { return {} } },
    /** Admins vendedores: `[{id, name}]`. */
    vendedores: { type: Array, default: function () { return [] } },
    /** id del vendedor que se preselecciona (null = ninguno). */
    vendedor_por_defecto: { type: [Number, String], default: null },
    /** true si el contrato del cliente (o de su lead) está en modalidad Suscripción. */
    es_suscripcion: { type: Boolean, default: false },
  },
  emits: ['creada', 'cancelar'],
  data() {
    const hoy = hoy_iso()
    return {
      // Campos del alta; los nombres son los del payload de `VentaService::crear()`.
      form: {
        productos: [],
        moneda: 'USD',
        monto_total: '',
        contado: false,
        fecha: hoy,
        cantidad_cuotas: 1,
        primer_vencimiento: hoy,
        descripcion: '',
        observacion: '',
        vendedor_admin_id: this.vendedor_por_defecto ? Number(this.vendedor_por_defecto) : null,
        comision_porcentaje: porcentaje_sugerido([], this.es_suscripcion),
      },
      // true si el operador tocó a mano la cantidad de cuotas: desde ahí no se recalcula sola.
      cantidad_tocada: false,
      // true si el operador tocó a mano el % de comisión: desde ahí no se recalcula solo.
      porcentaje_tocado: false,
      // true si el operador tocó a mano el primer vencimiento: deja de seguir a la fecha de la venta.
      vencimiento_tocado: false,
      // Montos de cuota escritos a mano, por índice de fila (texto tal cual se tipeó).
      montos_a_mano: {},
      // Fechas de vencimiento escritas a mano, por índice de fila.
      fechas_a_mano: {},
      // Último total que precargó el formulario (null = ninguno, o el operador lo pisó). Sirve
      // para limpiarlo al pasar a pesos: un 1.500 de lista en dólares no vale como ARS 1.500.
      ultimo_precargado: null,
      // true después del primer intento de guardar: recién ahí se pintan los errores.
      intento_guardar: false,
      // true mientras corre el POST.
      guardando: false,
    }
  },
  computed: {
    /**
     * true si hay tildado un producto de importe libre (Desarrollo a medida u Otro).
     * @returns {boolean}
     */
    hay_importe_libre() {
      return this.form.productos.some(function (clave) {
        return PRODUCTOS_LIBRES.indexOf(clave) !== -1
      })
    },
    /**
     * true si hay tildado al menos un producto con precio de lista.
     * @returns {boolean}
     */
    hay_precio_de_lista() {
      return this.form.productos.some(function (clave) {
        return PRODUCTOS_CON_PRECIO.indexOf(clave) !== -1
      })
    },
    /**
     * true si están tildados los tres sistemas (gestión, e-commerce y agentes).
     * @returns {boolean}
     */
    estan_los_tres() {
      const productos = this.form.productos
      return PRODUCTOS_CON_PRECIO.every(function (clave) {
        return productos.indexOf(clave) !== -1
      })
    },
    /**
     * Porcentaje de descuento de contado de la política (10 hoy).
     * @returns {number}
     */
    descuento_contado() {
      return numero(this.precios ? this.precios.contado_descuento : 0)
    },
    /**
     * El 30 % de Suscripción, para el texto del aviso.
     * @returns {number}
     */
    porcentaje_suscripcion() {
      return COMISION_PORCENTAJE_SUSCRIPCION
    },
    /**
     * true si a esta venta le corresponde el % de Suscripción (cliente en suscripción + gestión).
     * @returns {boolean}
     */
    aplica_suscripcion() {
      return this.es_suscripcion && this.form.productos.indexOf('gestion') !== -1
    },
    /**
     * Comisión total con lo que está cargado: total × % / 100. Sin vendedor, cero.
     * @returns {number}
     */
    comision_calculada() {
      if (!this.form.vendedor_admin_id) {
        return 0
      }
      return redondear(numero(this.form.monto_total) * numero(this.form.comision_porcentaje) / 100)
    },
    /**
     * Primer vencimiento que se usa para repartir: el del campo y, si está vacío, la fecha.
     * @returns {string}
     */
    primer_vencimiento_efectivo() {
      return this.form.primer_vencimiento || this.form.fecha
    },
    /**
     * Las cuotas de la tabla: el reparto automático con las ediciones a mano encima.
     * @returns {Array<{numero: number, monto: (number|string), vencimiento: string, monto_editado: boolean, fecha_editada: boolean}>}
     */
    vista_previa() {
      if (numero(this.form.monto_total) <= 0) {
        return []
      }
      const reparto = repartir_en_cuotas(this.form.monto_total, this.form.cantidad_cuotas, this.primer_vencimiento_efectivo)
      return aplicar_ediciones_de_cuotas(reparto, this.montos_a_mano, this.fechas_a_mano)
    },
    /**
     * true si alguna cuota visible tiene algo escrito a mano (ahí se mandan `cuotas`).
     * @returns {boolean}
     */
    hay_ediciones() {
      return hay_ediciones_de_cuotas(this.vista_previa)
    },
    /**
     * Suma de las cuotas de la tabla.
     * @returns {number}
     */
    suma_cuotas() {
      return suma_de_cuotas(this.vista_previa)
    },
    /**
     * Suma menos total, en centavos (cero = coincide).
     * @returns {number}
     */
    diferencia_en_centavos() {
      return diferencia_de_cuotas_en_centavos(this.vista_previa, this.form.monto_total)
    },
    /**
     * Motivo por el que las cuotas no se pueden guardar (vacío si están bien). Se muestra siempre,
     * sin esperar el intento de guardar.
     * @returns {string}
     */
    error_cuotas() {
      const moneda = this.form.moneda
      return error_de_cuotas(this.vista_previa, this.form.monto_total, function (importe) {
        return format_monto_con_moneda(importe, moneda)
      })
    },
    /**
     * true si la venta es en pesos y el total está vacío (o en cero). En pesos no hay precio de
     * lista que la API pueda usar, así que sin total contesta 422: el formulario lo bloquea antes.
     * @returns {boolean}
     */
    falta_total_en_pesos() {
      return this.form.moneda !== 'USD' && numero(this.form.monto_total) <= 0
    },
    /**
     * Primer error de validación (vacío si el formulario se puede mandar).
     * @returns {string}
     */
    error_validacion() {
      const f = this.form
      if (!f.productos.length) {
        return 'Elegí al menos un producto.'
      }
      if (this.falta_total_en_pesos) {
        return 'En pesos no hay precio de lista: cargá el total de la venta.'
      }
      if (numero(f.monto_total) <= 0) {
        return 'Cargá el total de la venta.'
      }
      if (this.hay_importe_libre && !String(f.descripcion || '').trim()) {
        return 'Para un desarrollo a medida u otro producto, escribí qué se vende.'
      }
      const cantidad = Math.floor(numero(f.cantidad_cuotas))
      if (cantidad < 1 || cantidad > 60) {
        return 'La cantidad de cuotas tiene que estar entre 1 y 60 (el tope de la API).'
      }
      if (f.vendedor_admin_id && (String(f.comision_porcentaje) === '' || numero(f.comision_porcentaje) < 0 || numero(f.comision_porcentaje) > 100)) {
        return 'El porcentaje de comisión tiene que estar entre 0 y 100.'
      }
      return this.error_cuotas
    },
  },
  watch: {
    /**
     * Si se mueve el primer vencimiento (a mano o siguiendo a la fecha de la venta), las fechas se
     * calculan de nuevo; los montos escritos se conservan.
     */
    primer_vencimiento_efectivo: function () {
      this.fechas_a_mano = {}
    },
    /** Al tildar o destildar un producto se recalculan total, cuotas y %. */
    'form.productos': function () {
      this.recalcular_sugeridos()
    },
    /**
     * De contado: el total baja con el descuento y la venta pasa a una sola cuota (es un solo
     * pago). Al destildarlo vuelve el precio de lista y la cantidad sugerida.
     */
    'form.contado': function (contado) {
      if (contado) {
        this.cantidad_tocada = false
      }
      this.recalcular_sugeridos()
    },
    /** En pesos no hay precio de lista: al volver a dólares se vuelve a precargar. */
    'form.moneda': function () {
      this.recalcular_sugeridos()
    },
  },
  methods: {
    format_monto_con_moneda,
    /**
     * Toast global del admin.
     * @param {string} message
     * @param {string} [variant]
     */
    avisar(message, variant) {
      window.dispatchEvent(new CustomEvent('admin-spa-toast', {
        detail: { message: String(message), variant: variant || 'success' },
      }))
    },
    /**
     * Precio de lista de un producto suelto (null si es de importe libre), para mostrarlo al lado
     * de la casilla.
     * @param {string} clave
     * @returns {number|null}
     */
    precio_de_lista(clave) {
      if (PRODUCTOS_CON_PRECIO.indexOf(clave) === -1 || !this.precios) {
        return null
      }
      const precio = this.precios[clave]
      return precio === undefined || precio === null ? null : numero(precio)
    },
    /**
     * Recalcula lo que el formulario precarga solo:
     * - el total, si hay precio sugerido (en dólares y sin productos de importe libre); si no lo
     *   hay, se deja lo que haya tipeado el operador;
     * - la cantidad de cuotas, si no la tocó ni escribió montos: 1 de contado, 3 con los tres sistemas, 1 si no;
     * - el % de comisión, si no lo tocó: 30 con el sistema en Suscripción, 15 si no.
     */
    recalcular_sugeridos() {
      const f = this.form
      if (f.moneda === 'USD') {
        const sugerido = precio_sugerido(f.productos, f.contado, this.precios)
        if (sugerido !== null) {
          f.monto_total = sugerido
          this.ultimo_precargado = sugerido
        }
      } else if (this.ultimo_precargado !== null && numero(f.monto_total) === this.ultimo_precargado) {
        /* Se pasó a pesos con el precio de lista en dólares todavía en el campo: se vacía para
           que no se guarde "ARS 1.500" por error. Lo que el operador tipeó a mano no se toca. */
        f.monto_total = ''
        this.ultimo_precargado = null
      }
      /* Con montos escritos a mano la cantidad no se mueve sola: cambiarla los volvería a repartir
         y se perderían al tildar un producto o "De contado". */
      if (!this.cantidad_tocada && !Object.keys(this.montos_a_mano).length) {
        if (f.contado) {
          f.cantidad_cuotas = 1
        } else {
          f.cantidad_cuotas = this.estan_los_tres ? 3 : 1
        }
      }
      if (!this.porcentaje_tocado) {
        f.comision_porcentaje = porcentaje_sugerido(f.productos, this.es_suscripcion)
      }
    },
    /**
     * El operador escribió la cantidad de cuotas: deja de calcularse sola y los montos vuelven a
     * repartirse en partes iguales. Las fechas escritas de las cuotas que siguen se conservan (no
     * se borra ninguna acá, porque al tipear "12" el campo pasa por "1").
     */
    on_cantidad_escrita() {
      this.cantidad_tocada = true
      this.montos_a_mano = {}
    },
    /** Descarta los montos y las fechas escritos a mano. */
    repartir_partes_iguales() {
      this.montos_a_mano = {}
      this.fechas_a_mano = {}
    },
    /**
     * Si el operador no fijó a mano el primer vencimiento, sigue a la fecha de la venta (es el
     * default de la API: `primer_vencimiento` = `fecha`).
     */
    on_fecha_cambiada() {
      if (!this.vencimiento_tocado) {
        this.form.primer_vencimiento = this.form.fecha
      }
    },
    /**
     * POST client/{id}/ventas con el payload de `VentaService::crear()`. Siempre se mandan
     * `cantidad_cuotas` y `primer_vencimiento`; si la tabla no se tocó, con eso la API arma las
     * mismas cuotas que se ven. Si se editó algún monto o fecha, se suman las `cuotas` explícitas,
     * en el orden de la tabla. `vendedor_admin_id` va siempre, null explícito = sin vendedor; sin
     * vendedor no se manda %.
     */
    guardar() {
      const self = this
      this.intento_guardar = true
      if (this.guardando || this.error_validacion) {
        return
      }
      const f = this.form
      const payload = {
        productos: f.productos.slice(),
        descripcion: String(f.descripcion || '').trim() || null,
        fecha: f.fecha || null,
        monto_total: redondear(f.monto_total),
        moneda: f.moneda || 'USD',
        contado: !!f.contado,
        cantidad_cuotas: Math.floor(numero(f.cantidad_cuotas)) || 1,
        primer_vencimiento: f.primer_vencimiento || f.fecha || null,
        vendedor_admin_id: f.vendedor_admin_id ? Number(f.vendedor_admin_id) : null,
        observacion: String(f.observacion || '').trim() || null,
      }
      if (this.hay_ediciones) {
        payload.cuotas = cuotas_para_payload(this.vista_previa)
      }
      if (payload.vendedor_admin_id) {
        payload.comision_porcentaje = numero(f.comision_porcentaje)
      }
      self.guardando = true
      api
        .post('/client/' + this.client_id + '/ventas', payload, { silent_error: true })
        .then(function (res) {
          self.guardando = false
          self.avisar('Venta guardada.')
          self.$emit('creada', res.data || {})
        })
        .catch(function (error) {
          self.guardando = false
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
  },
}
</script>

<style scoped lang="scss">
/* La comisión calculada se ve como un campo más (misma altura) pero no se edita. */
.nueva-venta__comision {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

/* La tabla de cuotas es chica: no hace falta que ocupe todo el ancho en escritorio. */
.nueva-venta__previa {
	max-width: 32rem;
}

/* Ancho mínimo para que la fecha y el importe no se corten. */
.nueva-venta__fecha-cuota {
	min-width: 9rem;
}

.nueva-venta__monto-cuota {
	min-width: 7rem;
}

/* En el teléfono fecha y monto tienen que entrar juntos en pantalla, sin desplazar la tabla. */
@media (max-width: 575.98px) {
	.nueva-venta__previa td,
	.nueva-venta__previa th {
		padding-left: 0.2rem;
		padding-right: 0.2rem;
	}
	.nueva-venta__fecha-cuota {
		min-width: 7.75rem;
		padding-left: 0.4rem;
		padding-right: 0.25rem;
	}
	.nueva-venta__monto-cuota {
		min-width: 4.75rem;
		padding-left: 0.3rem;
		padding-right: 0.3rem;
	}
	/* El triángulo de "inválido" de Bootstrap tapa el importe en un campo tan angosto. */
	.nueva-venta__monto-cuota.is-invalid {
		background-image: none;
	}
}
</style>
