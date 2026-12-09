<template>
  <div class="cuotas-tabla">
    <p v-if="!cuotas.length" class="text-muted small mb-0">
      {{ texto_vacio }}
    </p>

    <!-- ============================================================ -->
    <!-- Tabla de cuotas. Los formularios (pago, edición) van DEBAJO  -->
    <!-- de la tabla y no adentro de una fila: en teléfono la tabla   -->
    <!-- scrollea a lo ancho y una fila-formulario quedaba con la     -->
    <!-- mitad de los campos fuera de vista (mismo criterio que la    -->
    <!-- pestaña Licencias de antes).                                 -->
    <!-- ============================================================ -->
    <div v-else class="table-responsive">
      <table class="table table-sm table-bordered small mb-0 align-middle">
        <thead>
          <tr class="table-light">
            <th>N°</th>
            <th>Mes</th>
            <th>Vence</th>
            <th class="text-end">Monto</th>
            <th class="text-end">Pagado</th>
            <th>Estado</th>
            <th>Observación</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="cuota in cuotas"
            :key="cuota.id"
            :class="[clase_fila(cuota), { 'cuotas-tabla__fila--abierta': pago.id === cuota.id || edicion.id === cuota.id || factura.id === cuota.id }]"
          >
            <td>{{ cuota.numero }}</td>
            <td class="text-nowrap">{{ etiqueta_corta(cuota.periodo) }}</td>
            <td class="text-nowrap">{{ cuota.vencimiento ? formatear_fecha(cuota.vencimiento) : '—' }}</td>
            <td class="text-end text-nowrap">{{ format_monto_con_moneda(cuota.monto, cuota.moneda) }}</td>
            <td class="text-end text-nowrap">
              <template v-if="Number(cuota.monto_pagado || 0) > 0">
                {{ format_monto_con_moneda(cuota.monto_pagado, cuota.moneda) }}
                <div v-if="cuota.fecha_pago" class="text-muted">{{ formatear_fecha(cuota.fecha_pago) }}</div>
              </template>
              <span v-else class="text-muted">—</span>
            </td>
            <td>
              <span class="badge cuotas-tabla__badge" :class="clase_badge(cuota)">{{ texto_badge(cuota) }}</span>
              <div v-if="cuota.estado === 'pendiente' && esta_vencida(cuota)" class="text-danger small">vencida</div>
              <span v-if="cuota.importado" class="badge text-bg-light text-muted border ms-1" title="Importada de la planilla">Imp.</span>
              <!-- Factura C de la cuota: número y total si está autorizada; aviso si falta confirmar con ARCA. -->
              <div v-if="accion(cuota) === 'pdf'" class="small text-nowrap mt-1">
                Fact. C {{ numero_de_comprobante(cuota.factura) }}
                · {{ format_monto_con_moneda(cuota.factura.importe_total, 'ARS') }}
                <span v-if="!cuota.factura.afip_produccion" class="badge text-bg-warning ms-1" title="Comprobante de prueba, sin validez fiscal">Homologación</span>
              </div>
              <div v-else-if="accion(cuota) === 'verificar'" class="small text-warning-emphasis mt-1">Factura sin confirmar</div>
              <!-- reenviable no es un rechazo: ARCA confirmó que el número no quedó registrado y se reenvía el mismo comprobante. -->
              <div
                v-else-if="accion(cuota) === 'reenviar'"
                class="small text-warning-emphasis mt-1"
                title="ARCA confirmó que este comprobante no quedó registrado. Se puede reenviar el mismo, con el mismo número e importe."
              >
                Factura no registrada en ARCA · reenviar
                · {{ format_monto_con_moneda(cuota.factura.importe_total, 'ARS') }}
              </div>
              <div v-else-if="cuota.factura" class="small text-muted mt-1">Emitiendo factura...</div>
            </td>
            <td class="small">{{ cuota.observacion || '' }}</td>
            <td class="text-end text-nowrap">
              <button
                v-if="accion(cuota) === 'facturar'"
                type="button"
                class="btn btn-outline-success btn-sm py-0 me-1"
                title="Emitir Factura C de esta cuota"
                :aria-label="'Facturar la cuota ' + cuota.numero"
                :disabled="en_curso_id === cuota.id"
                @click="alternar_factura(cuota)"
              >
                <i class="bi bi-receipt"></i>
              </button>
              <button
                v-else-if="accion(cuota) === 'verificar'"
                type="button"
                class="btn btn-outline-warning btn-sm py-0 me-1"
                title="Consultar a ARCA si la factura de esta cuota quedó emitida"
                :aria-label="'Verificar con ARCA la factura de la cuota ' + cuota.numero"
                :disabled="en_curso_id === cuota.id"
                @click="verificar_factura(cuota)"
              >
                <i class="bi bi-arrow-repeat"></i>
                {{ en_curso_id === cuota.id ? 'Verificando...' : 'Verificar' }}
              </button>
              <button
                v-else-if="accion(cuota) === 'reenviar'"
                type="button"
                class="btn btn-outline-warning btn-sm py-0 me-1"
                title="Reenviar a ARCA el mismo comprobante, que no quedó registrado"
                :aria-label="'Reenviar a ARCA la factura de la cuota ' + cuota.numero"
                :disabled="en_curso_id === cuota.id"
                @click="reenviar_factura(cuota)"
              >
                <i class="bi bi-send"></i>
                {{ en_curso_id === cuota.id ? 'Reenviando...' : 'Reenviar' }}
              </button>
              <button
                v-else-if="accion(cuota) === 'pdf'"
                type="button"
                class="btn btn-outline-secondary btn-sm py-0 me-1"
                title="Ver o imprimir el PDF de la factura"
                :aria-label="'Ver o imprimir la factura de la cuota ' + cuota.numero"
                :disabled="abriendo_pdf_id === cuota.factura.id"
                @click="ver_pdf(cuota.factura)"
              >
                <i class="bi bi-file-earmark-pdf"></i>
                {{ abriendo_pdf_id === cuota.factura.id ? 'Abriendo...' : 'Ver/Imprimir' }}
              </button>
              <button
                v-if="cuota.estado !== 'pagada'"
                type="button"
                class="btn btn-outline-primary btn-sm py-0"
                title="Registrar un pago de esta cuota"
                :disabled="en_curso_id === cuota.id"
                @click="alternar_pago(cuota)"
              >
                <i class="bi bi-cash-coin"></i>
              </button>
              <button
                type="button"
                class="btn btn-outline-secondary btn-sm py-0 ms-1"
                title="Editar la cuota"
                :disabled="en_curso_id === cuota.id"
                @click="alternar_edicion(cuota)"
              >
                <i class="bi bi-pencil"></i>
              </button>
              <button
                type="button"
                class="btn btn-outline-danger btn-sm py-0 ms-1"
                title="Eliminar la cuota"
                :disabled="en_curso_id === cuota.id"
                @click="eliminar(cuota)"
              >
                <i class="bi bi-trash"></i>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Registrar pago de una cuota (parcial o completo) -->
    <div v-if="cuota_del_pago" class="bg-light rounded p-2 mt-2">
      <p class="small fw-semibold mb-2">Registrar pago · cuota {{ cuota_del_pago.numero }} ({{ etiqueta_corta(cuota_del_pago.periodo) }})</p>
      <div class="row g-2 align-items-end">
        <div class="col-6 col-md-3">
          <label class="form-label small mb-1">Monto pagado ({{ cuota_del_pago.moneda }})</label>
          <input v-model="pago.form.monto_pagado" type="number" min="0" step="0.01" class="form-control form-control-sm" />
        </div>
        <div class="col-6 col-md-3">
          <label class="form-label small mb-1">Fecha de pago</label>
          <input v-model="pago.form.fecha_pago" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-12 col-md-4">
          <label class="form-label small mb-1">Observación</label>
          <input v-model="pago.form.observacion" type="text" class="form-control form-control-sm" placeholder="Opcional" />
        </div>
        <div class="col-12 col-md-2">
          <div class="form-check">
            <input :id="'cuota-completa-' + cuota_del_pago.id" v-model="pago.form.completa" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" :for="'cuota-completa-' + cuota_del_pago.id">Cuota completa</label>
          </div>
        </div>
      </div>
      <p v-if="faltante_con_pago(cuota_del_pago) > 0 && !pago.form.completa" class="text-muted small mb-0 mt-1">
        Quedarían pendientes {{ format_monto_con_moneda(faltante_con_pago(cuota_del_pago), cuota_del_pago.moneda) }}.
      </p>
      <div class="d-flex justify-content-end gap-2 mt-2">
        <button type="button" class="btn btn-secondary btn-sm" @click="pago.id = null">Cancelar</button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          :disabled="en_curso_id === cuota_del_pago.id || pago.form.monto_pagado === '' || pago.form.monto_pagado === null"
          @click="registrar_pago(cuota_del_pago)"
        >
          {{ en_curso_id === cuota_del_pago.id ? 'Guardando...' : 'Registrar pago' }}
        </button>
      </div>
    </div>

    <!-- Editar una cuota -->
    <div v-if="cuota_en_edicion" class="bg-light rounded p-2 mt-2">
      <p class="small fw-semibold mb-2">Editar · cuota {{ cuota_en_edicion.numero }} ({{ etiqueta_corta(cuota_en_edicion.periodo) }})</p>
      <div class="row g-2">
        <div class="col-6 col-md-2">
          <label class="form-label small mb-1">Moneda</label>
          <!-- Una cuota de una venta va en la moneda de la venta (la API la fuerza): se muestra,
               no se edita. Las cuotas sueltas (sin venta) sí la pueden cambiar. -->
          <div
            v-if="moneda_bloqueada(cuota_en_edicion)"
            class="form-control form-control-sm bg-white text-muted"
            title="La moneda es la de la venta"
          >
            {{ moneda_de(cuota_en_edicion) }}
          </div>
          <select v-else v-model="edicion.form.moneda" class="form-select form-select-sm">
            <option value="USD">USD</option>
            <option value="ARS">ARS</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-1">Monto</label>
          <input v-model="edicion.form.monto" type="number" min="0" step="0.01" class="form-control form-control-sm" />
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-1">Mes</label>
          <input v-model="edicion.form.periodo" type="month" class="form-control form-control-sm" />
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-1">Vencimiento</label>
          <input v-model="edicion.form.vencimiento" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-1">Estado</label>
          <select v-model="edicion.form.estado" class="form-select form-select-sm">
            <option value="pendiente">Pendiente</option>
            <option value="parcial">Parcial</option>
            <option value="pagada">Pagada</option>
          </select>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-1">Observación</label>
          <input v-model="edicion.form.observacion" type="text" class="form-control form-control-sm" />
        </div>
      </div>
      <div class="d-flex justify-content-end gap-2 mt-2">
        <button type="button" class="btn btn-secondary btn-sm" @click="edicion.id = null">Cancelar</button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          :disabled="en_curso_id === cuota_en_edicion.id"
          @click="guardar_edicion(cuota_en_edicion)"
        >
          {{ en_curso_id === cuota_en_edicion.id ? 'Guardando...' : 'Guardar cambios' }}
        </button>
      </div>
    </div>

    <!-- Factura C de una cuota de venta (misión arca-cuotas-ventas). Se cierra solo si la recarga
         trae una factura en la cuota: desde ahí la fila ofrece Verificar o el PDF. -->
    <factura-cuota-form
      v-if="cuota_de_la_factura && !cuota_de_la_factura.factura"
      :key="cuota_de_la_factura.id"
      :cuota="cuota_de_la_factura"
      :venta="venta"
      :enviando="en_curso_id === cuota_de_la_factura.id"
      :error="factura.error"
      @confirmar="emitir_factura(cuota_de_la_factura, $event)"
      @cancelar="factura.id = null"
    />
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { etiqueta_corta, formatear_fecha, hoy_iso, mes_corriente, partes_de_periodo } from '@/components/cobranzas/meses'
import { format_monto_con_moneda } from '@/components/cobranzas/plata'
import { accion_de_factura, armar_payload_de_reenvio, confirmacion_de_reenvio } from '@/components/cobranzas/facturacion_cuota'
import FacturaCuotaForm from './FacturaCuotaForm.vue'

/**
 * Tabla de cuotas de la pestaña Ventas del cliente (misión ventas-y-comisiones, 28/10/2026).
 *
 * Es la tabla de cuotas que tenía la pestaña Licencias, sacada a un componente propio porque
 * ahora aparece varias veces en la misma pestaña: una por cada venta (sus cuotas) y una más para
 * las cuotas viejas que todavía no quedaron agrupadas en ninguna venta.
 *
 * La gestión de cada cuota es la de siempre y sigue yendo por las rutas de licencias, que no
 * cambiaron (`client/{id}/licencias/{cuotaId}`, `.../pago`): pago parcial o completo, edición y
 * baja. Lo que esas rutas devuelven es la lista de cuotas suelta, que acá no alcanza (el
 * encabezado de la venta y su comisión también cambian cuando entra un pago), así que después de
 * cada operación se emite `cambio` y el orquestador vuelve a pedir `GET client/{id}/ventas`.
 *
 * Factura C por cuota (misión arca-cuotas-ventas, 9/12/2026): cada cuota de venta ofrece Facturar,
 * Verificar con ARCA, Reenviar o Ver/Imprimir PDF según `accion_de_factura`. Reenviar aparece cuando
 * ARCA confirmó que el número no quedó registrado (`reenviable`) y manda el mismo comprobante, con su
 * total guardado, por la ruta de emisión. Una API anterior no manda
 * `facturable` y la acción no aparece. La emisión va por `POST client/{id}/licencias/{cuotaId}/factura`,
 * la verificación por `POST client/{id}/cuota-factura/{invoiceId}/reconciliar` y el PDF por
 * `GET client/{id}/cuota-factura/{invoiceId}/pdf` (autenticado, se abre como blob en otra pestaña).
 */
export default {
  name: 'VentasTabCuotasTabla',
  components: { FacturaCuotaForm },
  props: {
    /** id del cliente dueño de las cuotas (arma las rutas). */
    client_id: { type: [Number, String], required: true },
    /** Cuotas a mostrar, tal como las arma `cuota_para_json` en la API. */
    cuotas: { type: Array, default: function () { return [] } },
    /** Texto cuando no hay ninguna cuota. */
    texto_vacio: { type: String, default: 'Sin cuotas.' },
    /**
     * Moneda de la venta dueña de estas cuotas (null = cuotas sueltas). Con moneda de venta, la
     * moneda de cada cuota no se edita: la API la fuerza a la de la venta.
     */
    moneda_venta: { type: String, default: null },
    /**
     * Venta dueña de estas cuotas, si el padre la pasa: su descripción se suma a la precargada en
     * el formulario de factura. Opcional; sin ella la descripción es «Cuota N».
     */
    venta: { type: Object, default: null },
  },
  emits: ['cambio'],
  data() {
    return {
      // Mes corriente, para marcar vencidas las pendientes de meses pasados.
      mes_corriente_actual: mes_corriente(),
      // id de la cuota sobre la que corre un request (null = ninguna), para deshabilitar solo esa fila.
      en_curso_id: null,
      // Pago inline: `id` de la cuota abierta (null = ninguna) y su formulario.
      pago: { id: null, form: { monto_pagado: '', fecha_pago: '', observacion: '', completa: false } },
      // Edición inline: `id` de la cuota abierta (null = ninguna) y su formulario.
      edicion: { id: null, form: { monto: '', moneda: 'USD', periodo: '', vencimiento: '', observacion: '', estado: 'pendiente' } },
      // Factura: `id` de la cuota con el formulario abierto (null = ninguna) y el último error de emisión.
      factura: { id: null, error: '' },
      // id de la factura cuyo PDF se está pidiendo (null = ninguna), para no abrirlo dos veces.
      abriendo_pdf_id: null,
    }
  },
  computed: {
    /**
     * La cuota cuyo formulario de pago está abierto (null si ninguno). El formulario vive debajo
     * de la tabla, así que necesita resolver la cuota por id.
     * @returns {Object|null}
     */
    cuota_del_pago() {
      const self = this
      return this.pago.id ? this.cuotas.find(function (c) { return c.id === self.pago.id }) || null : null
    },
    /**
     * La cuota en edición (null si ninguna). Mismo motivo que `cuota_del_pago`.
     * @returns {Object|null}
     */
    cuota_en_edicion() {
      const self = this
      return this.edicion.id ? this.cuotas.find(function (c) { return c.id === self.edicion.id }) || null : null
    },
    /**
     * La cuota con el formulario de factura abierto (null si ninguna). Mismo motivo que `cuota_del_pago`.
     * @returns {Object|null}
     */
    cuota_de_la_factura() {
      const self = this
      return this.factura.id ? this.cuotas.find(function (c) { return c.id === self.factura.id }) || null : null
    },
  },
  methods: {
    etiqueta_corta,
    formatear_fecha,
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
     * true si la moneda de la cuota no se puede editar: pertenece a una venta (tiene `venta_id`,
     * o la tabla es la de una venta). Una venta no mezcla monedas.
     * @param {Object} cuota
     * @returns {boolean}
     */
    moneda_bloqueada(cuota) {
      return !!(this.moneda_venta || (cuota && cuota.venta_id))
    },
    /**
     * Moneda a mostrar (y mandar) para una cuota de venta: la de la venta si se conoce; si no, la
     * que trae la cuota, que la API ya igualó a la de su venta.
     * @param {Object} cuota
     * @returns {string}
     */
    moneda_de(cuota) {
      return this.moneda_venta || (cuota && cuota.moneda) || 'USD'
    },
    /**
     * true si la cuota es de un mes anterior al corriente.
     * @param {Object} cuota
     * @returns {boolean}
     */
    esta_vencida(cuota) {
      return !!(cuota && cuota.periodo && String(cuota.periodo).slice(0, 7) < this.mes_corriente_actual)
    },
    /**
     * Lo que le falta a una cuota: monto menos pagado, nunca negativo.
     * @param {Object} cuota
     * @returns {number}
     */
    faltante(cuota) {
      const diferencia = Number(cuota.monto || 0) - Number(cuota.monto_pagado || 0)
      return diferencia > 0 ? diferencia : 0
    },
    /**
     * Lo que le faltaría a la cuota después del pago que se está tipeando.
     * @param {Object} cuota
     * @returns {number}
     */
    faltante_con_pago(cuota) {
      const diferencia = this.faltante(cuota) - Number(this.pago.form.monto_pagado || 0)
      return diferencia > 0 ? diferencia : 0
    },
    /**
     * Color de la fila: rojo si está pendiente y vencida, amarillo si es parcial, verde si está
     * pagada, nada si es pendiente pero todavía no venció (no hay nada que reclamar).
     * @param {Object} cuota
     * @returns {string}
     */
    clase_fila(cuota) {
      if (cuota.estado === 'pagada') {
        return 'table-success'
      }
      if (cuota.estado === 'parcial') {
        return 'table-warning'
      }
      if (cuota.estado === 'pendiente' && this.esta_vencida(cuota)) {
        return 'table-danger'
      }
      return ''
    },
    /**
     * Clases del badge de estado, con los mismos colores que la mensualidad.
     * @param {Object} cuota
     * @returns {string}
     */
    clase_badge(cuota) {
      if (cuota.estado === 'pagada') {
        return 'text-bg-success'
      }
      if (cuota.estado === 'parcial') {
        return 'text-bg-warning border border-danger'
      }
      return 'text-bg-danger'
    },
    /**
     * Texto del badge de estado.
     * @param {Object} cuota
     * @returns {string}
     */
    texto_badge(cuota) {
      if (cuota.estado === 'pagada') {
        return 'Pagada'
      }
      if (cuota.estado === 'parcial') {
        return 'Parcial · faltan ' + format_monto_con_moneda(this.faltante(cuota), cuota.moneda)
      }
      return 'Pendiente'
    },
    /**
     * Abre o cierra el formulario de pago de una cuota, prefijado con lo que falta y la fecha de
     * hoy. Cierra la edición si estaba abierta: un formulario a la vez.
     * @param {Object} cuota
     */
    alternar_pago(cuota) {
      if (this.pago.id === cuota.id) {
        this.pago.id = null
        return
      }
      this.edicion.id = null
      this.factura.id = null
      this.pago = {
        id: cuota.id,
        form: {
          monto_pagado: this.faltante(cuota) > 0 ? this.faltante(cuota) : '',
          fecha_pago: hoy_iso(),
          observacion: '',
          completa: false,
        },
      }
    },
    /**
     * POST client/{id}/licencias/{cuotaId}/pago. El backend acumula el pago y recalcula el
     * estado; después se avisa al orquestador para que recargue las ventas (cambió lo cobrado de
     * la venta y, con eso, la comisión liberada).
     * @param {Object} cuota
     */
    registrar_pago(cuota) {
      const self = this
      if (this.en_curso_id) {
        return
      }
      const f = this.pago.form
      self.en_curso_id = cuota.id
      api
        .post('/client/' + this.client_id + '/licencias/' + cuota.id + '/pago', {
          monto_pagado: Number(f.monto_pagado || 0),
          fecha_pago: f.fecha_pago || null,
          observacion: f.observacion || null,
          completa: !!f.completa,
        }, { silent_error: true })
        .then(function () {
          self.en_curso_id = null
          self.pago.id = null
          self.avisar('Pago registrado en la cuota ' + cuota.numero + '.')
          self.$emit('cambio')
        })
        .catch(function (error) {
          self.en_curso_id = null
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
    /**
     * Abre o cierra la edición inline de una cuota, precargada con sus valores.
     * @param {Object} cuota
     */
    alternar_edicion(cuota) {
      if (this.edicion.id === cuota.id) {
        this.edicion.id = null
        return
      }
      this.pago.id = null
      this.factura.id = null
      this.edicion = {
        id: cuota.id,
        form: {
          monto: cuota.monto,
          moneda: cuota.moneda || 'USD',
          periodo: cuota.periodo ? String(cuota.periodo).slice(0, 7) : '',
          vencimiento: cuota.vencimiento ? String(cuota.vencimiento).slice(0, 10) : '',
          observacion: cuota.observacion || '',
          estado: cuota.estado || 'pendiente',
        },
      }
    },
    /**
     * PUT client/{id}/licencias/{cuotaId}.
     * @param {Object} cuota
     */
    guardar_edicion(cuota) {
      const self = this
      if (this.en_curso_id) {
        return
      }
      const f = this.edicion.form
      self.en_curso_id = cuota.id
      api
        .put('/client/' + this.client_id + '/licencias/' + cuota.id, {
          monto: Number(f.monto || 0),
          /* Cuota de venta: va la moneda de la venta, nunca otra (la API igual la fuerza). */
          moneda: this.moneda_bloqueada(cuota) ? this.moneda_de(cuota) : (f.moneda || 'USD'),
          vencimiento: f.vencimiento || null,
          periodo: partes_de_periodo(f.periodo) ? f.periodo : null,
          observacion: f.observacion || null,
          /* El estado viaja solo si el operador lo cambió: sin estado explícito el backend lo
             recalcula contra lo pagado al cambiar el monto (bajar una cuota parcial por debajo
             de lo cobrado la deja pagada sola). Mandarlo siempre anulaba esa regla. */
          estado: f.estado && f.estado !== cuota.estado ? f.estado : null,
        }, { silent_error: true })
        .then(function () {
          self.en_curso_id = null
          self.edicion.id = null
          self.avisar('Cuota ' + cuota.numero + ' guardada.')
          self.$emit('cambio')
        })
        .catch(function (error) {
          self.en_curso_id = null
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
    /**
     * DELETE client/{id}/licencias/{cuotaId}, previa confirmación.
     * @param {Object} cuota
     */
    eliminar(cuota) {
      const self = this
      if (this.en_curso_id) {
        return
      }
      const confirmado = window.confirm(
        '¿Eliminar la cuota ' + cuota.numero + ' de ' + format_monto_con_moneda(cuota.monto, cuota.moneda) + '?'
      )
      if (!confirmado) {
        return
      }
      self.en_curso_id = cuota.id
      api
        .delete('/client/' + this.client_id + '/licencias/' + cuota.id, { silent_error: true })
        .then(function () {
          self.en_curso_id = null
          self.avisar('Cuota eliminada.')
          self.$emit('cambio')
        })
        .catch(function (error) {
          self.en_curso_id = null
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
    /**
     * Acción de factura de la fila ('facturar', 'verificar', 'pdf' o null). Mientras corre un
     * request sobre la cuota, una factura «enviando» no ofrece nada (evita la doble acción).
     * @param {Object} cuota
     * @returns {string|null}
     */
    accion(cuota) {
      return accion_de_factura(cuota, this.en_curso_id === cuota.id)
    },
    /**
     * Número de comprobante con el formato fiscal: punto de venta de 4 dígitos y número de 8.
     * @param {Object} factura objeto `factura` de la cuota
     * @returns {string}
     */
    numero_de_comprobante(factura) {
      return String(factura.punto_venta || 0).padStart(4, '0') + '-' + String(factura.cbte_numero || 0).padStart(8, '0')
    },
    /**
     * Abre o cierra el formulario de factura de una cuota. Cierra pago y edición: un formulario a la vez.
     * @param {Object} cuota
     */
    alternar_factura(cuota) {
      if (this.factura.id === cuota.id) {
        this.factura.id = null
        return
      }
      this.pago.id = null
      this.edicion.id = null
      this.factura = { id: cuota.id, error: '' }
    },
    /**
     * Avisa el resultado de una emisión o verificación (`{ok, ya_facturado, incierta, error_message,
     * factura}`) y devuelve el mensaje de error si ARCA no la autorizó ni quedó pendiente de verificar
     * o de reenviar.
     * @param {Object} cuota
     * @param {Object} resultado cuerpo de la respuesta 200 de la API
     * @returns {string} vacío si se autorizó, quedó incierta o quedó reenviable
     */
    avisar_resultado(cuota, resultado) {
      const datos = resultado || {}
      if (datos.ok) {
        const numero = datos.factura ? ' ' + this.numero_de_comprobante(datos.factura) : ''
        this.avisar((datos.ya_facturado ? 'La cuota ' + cuota.numero + ' ya tenía la Factura C' : 'Factura C') + numero + ' autorizada.')
        return ''
      }
      if (datos.incierta) {
        this.avisar('ARCA todavía no confirmó la factura de la cuota ' + cuota.numero + '. Probá «Verificar» en unos minutos.', 'warning')
        return ''
      }
      if (datos.factura && datos.factura.estado === 'reenviable') {
        // No es un rechazo: el número no quedó registrado y la fila ofrece reenviar el mismo comprobante.
        // Si la API explica por qué no se pudo reenviar, ese motivo reemplaza al texto genérico.
        if (datos.error_message) {
          this.avisar(datos.error_message, 'warning')
          return ''
        }
        this.avisar('ARCA confirmó que la factura de la cuota ' + cuota.numero + ' no quedó registrada. Usá «Reenviar» para mandar el mismo comprobante.', 'warning')
        return ''
      }
      return datos.error_message || 'ARCA no autorizó la factura.'
    },
    /**
     * POST client/{id}/licencias/{cuotaId}/factura con el payload del formulario. Siempre se avisa
     * al orquestador para recargar: aunque falle la red, el intento pudo quedar guardado y la fila
     * tiene que pasar a «Verificar con ARCA»; un 422 de total desactualizado trae la cuota al día.
     * @param {Object} cuota
     * @param {{importe: number, descripcion?: string, cotizacion?: number}} payload
     */
    emitir_factura(cuota, payload) {
      const self = this
      if (this.en_curso_id) {
        return
      }
      self.en_curso_id = cuota.id
      self.factura.error = ''
      api
        .post('/client/' + this.client_id + '/licencias/' + cuota.id + '/factura', payload, { silent_error: true })
        .then(function (response) {
          self.en_curso_id = null
          const error = self.avisar_resultado(cuota, response.data)
          if (error) {
            self.factura.error = error
          } else {
            self.factura.id = null
          }
          self.$emit('cambio')
        })
        .catch(function (error) {
          self.en_curso_id = null
          self.factura.error = resolve_error_message(error)
          self.avisar(self.factura.error, 'danger')
          self.$emit('cambio')
        })
    },
    /**
     * POST client/{id}/cuota-factura/{invoiceId}/reconciliar: consulta a ARCA si el intento
     * original quedó autorizado. Nunca emite otro comprobante.
     * @param {Object} cuota
     */
    verificar_factura(cuota) {
      const self = this
      if (this.en_curso_id || !cuota.factura) {
        return
      }
      self.en_curso_id = cuota.id
      api
        .post('/client/' + this.client_id + '/cuota-factura/' + cuota.factura.id + '/reconciliar', {}, { silent_error: true })
        .then(function (response) {
          self.en_curso_id = null
          const error = self.avisar_resultado(cuota, response.data)
          if (error) {
            self.avisar(error, 'danger')
          }
          self.$emit('cambio')
        })
        .catch(function (error) {
          self.en_curso_id = null
          self.avisar(resolve_error_message(error), 'danger')
          self.$emit('cambio')
        })
    },
    /**
     * Reenvía un intento `reenviable` por POST client/{id}/licencias/{cuotaId}/factura con
     * `{importe: importe_total}`, previa confirmación con ese total. La API reutiliza el comprobante
     * íntegro del intento (número, fecha, documento, cotización y descripción). Recarga siempre:
     * aunque falle la red, el reenvío pudo quedar en curso y la fila tiene que pasar a Verificar.
     * @param {Object} cuota
     */
    reenviar_factura(cuota) {
      const self = this
      if (this.en_curso_id) {
        return
      }
      const payload = armar_payload_de_reenvio(cuota)
      if (!payload) {
        self.avisar('La factura de la cuota ' + cuota.numero + ' no tiene un total guardado para reenviar. Recargá la pantalla.', 'danger')
        return
      }
      if (!window.confirm(confirmacion_de_reenvio(cuota))) {
        return
      }
      self.en_curso_id = cuota.id
      api
        .post('/client/' + this.client_id + '/licencias/' + cuota.id + '/factura', payload, { silent_error: true })
        .then(function (response) {
          self.en_curso_id = null
          const error = self.avisar_resultado(cuota, response.data)
          if (error) {
            self.avisar(error, 'danger')
          }
          self.$emit('cambio')
        })
        .catch(function (error) {
          self.en_curso_id = null
          self.avisar(resolve_error_message(error), 'danger')
          self.$emit('cambio')
        })
    },
    /**
     * GET client/{id}/cuota-factura/{invoiceId}/pdf (autenticado) y lo abre en otra pestaña para
     * verlo o imprimirlo. La pestaña se abre ANTES del request, dentro del click, porque después de
     * una espera el navegador la bloquea como ventana emergente; si igual la bloquea, el PDF se
     * descarga. Un error del endpoint llega como JSON dentro de un Blob y se lee para mostrarlo.
     * @param {Object} factura objeto `factura` de la cuota
     */
    ver_pdf(factura) {
      const self = this
      if (this.abriendo_pdf_id) {
        return
      }
      // Pestaña reservada en el click; null si el navegador bloquea ventanas emergentes.
      const pestana = window.open('', '_blank')
      self.abriendo_pdf_id = factura.id
      api
        .get('/client/' + this.client_id + '/cuota-factura/' + factura.id + '/pdf', { responseType: 'blob', silent_error: true })
        .then(function (response) {
          const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
          if (pestana) {
            pestana.location.href = url
          } else {
            const enlace = document.createElement('a')
            enlace.href = url
            enlace.setAttribute('download', 'factura_c_' + self.numero_de_comprobante(factura) + '.pdf')
            document.body.appendChild(enlace)
            enlace.click()
            enlace.remove()
            self.avisar('El navegador bloqueó la pestaña nueva: el PDF se descargó.', 'warning')
          }
          // La pestaña necesita la URL mientras carga; se libera después de un rato.
          window.setTimeout(function () { window.URL.revokeObjectURL(url) }, 60000)
        })
        .catch(function (error) {
          if (pestana) {
            pestana.close()
          }
          return self.mensaje_de_error_pdf(error).then(function (mensaje) {
            self.avisar(mensaje, 'danger')
          })
        })
        .then(function () {
          self.abriendo_pdf_id = null
        })
    },
    /**
     * Mensaje de un error del PDF: con `responseType: 'blob'` el JSON de un 404/422 llega como Blob.
     * @param {*} error
     * @returns {Promise<string>}
     */
    mensaje_de_error_pdf(error) {
      const generico = 'No se pudo abrir el PDF de la factura.'
      const data = error && error.response ? error.response.data : null
      if (!(data instanceof Blob)) {
        return Promise.resolve(error && error.response ? resolve_error_message(error) : generico)
      }
      return data.text()
        .then(function (texto) {
          const cuerpo = JSON.parse(texto)
          return (cuerpo && (cuerpo.message || cuerpo.error_message)) || generico
        })
        .catch(function () {
          return generico
        })
    },
  },
}
</script>

<style scoped lang="scss">
/* La fila cuyo formulario (pago o edición) está abierto debajo de la tabla, para que se vea cuál es. */
.cuotas-tabla__fila--abierta > td:first-child {
	box-shadow: inset 3px 0 0 #0d6efd;
}

/* El badge "Parcial · faltan USD 300" no se parte en dos renglones. */
.cuotas-tabla__badge {
	font-weight: 500;
	white-space: nowrap;
}
</style>
