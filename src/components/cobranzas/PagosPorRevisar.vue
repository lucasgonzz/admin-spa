<template>
  <div class="card mb-3 pagos-por-revisar">
    <div class="card-header d-flex flex-wrap align-items-center gap-2">
      <h2 class="h6 mb-0 me-auto">
        <i class="bi bi-patch-check me-1" aria-hidden="true" />
        Pagos registrados por el agente
        <span v-if="pagos.length" class="badge text-bg-secondary ms-1">{{ pagos.length }}</span>
      </h2>
      <!-- Filtro por `estado` del listado: lo que falta revisar, lo observado y lo verificado que aún no se facturó. -->
      <div class="btn-group btn-group-sm" role="group" aria-label="Estado de la revisión">
        <button
          v-for="opcion in estados"
          :key="opcion.valor"
          type="button"
          class="btn"
          :class="estado === opcion.valor ? 'btn-primary' : 'btn-outline-primary'"
          @click="cambiar_estado(opcion.valor)"
        >{{ opcion.etiqueta }}</button>
      </div>
      <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="cargando" @click="cargar">
        <i class="bi bi-arrow-clockwise" aria-hidden="true" /> Actualizar
      </button>
    </div>

    <div class="card-body">
      <div v-if="cargando && !pagos.length" class="text-muted small">Cargando pagos...</div>
      <div v-else-if="error_carga" class="alert alert-danger small mb-0">
        {{ error_carga }}
        <button type="button" class="btn btn-link btn-sm p-0 ms-1" @click="cargar">Reintentar</button>
      </div>
      <div v-else-if="!pagos.length" class="text-muted small">No hay pagos por revisar</div>

      <!-- Una tarjeta por pago (en teléfono se apila; sin tabla ancha). -->
      <div v-else class="row g-3">
        <div v-for="pago in pagos" :key="pago.id" class="col-12 col-xl-6">
          <div class="border rounded p-3 h-100">
            <div class="d-flex flex-wrap justify-content-between gap-2">
              <div>
                <div class="fw-semibold">{{ nombre_cliente(pago) }}</div>
                <div class="text-muted small">
                  {{ etiqueta_larga(pago.periodo) }}
                  <span v-if="pago.fecha_pago"> · pagó el {{ formatear_fecha(pago.fecha_pago) }}</span>
                  <span v-if="pago.support_ticket_id"> · ticket #{{ pago.support_ticket_id }}</span>
                </div>
              </div>
              <span class="badge align-self-start" :class="clase_estado(pago)">{{ texto_estado(pago) }}</span>
            </div>

            <!-- Importe del comprobante contra lo esperado: lo que la persona tiene que cotejar. -->
            <dl class="row small mb-2 mt-2">
              <dt class="col-5 col-sm-4 fw-normal text-muted">Importe</dt>
              <dd class="col-7 col-sm-8 mb-1 fw-semibold text-nowrap">{{ plata(pago.monto) }}</dd>
              <dt class="col-5 col-sm-4 fw-normal text-muted">Esperado</dt>
              <dd class="col-7 col-sm-8 mb-1 text-nowrap">
                {{ plata(esperado_de(pago)) }}
                <i
                  v-if="coincide(pago) === false"
                  class="bi bi-exclamation-triangle-fill text-danger ms-1"
                  title="No coincide con lo esperado"
                />
              </dd>
              <dt class="col-5 col-sm-4 fw-normal text-muted">Cartel</dt>
              <dd class="col-7 col-sm-8 mb-1">
                {{ texto_cartel(pago) }}
                <span v-if="texto_sync(pago)" class="badge ms-1" :class="clase_sync(pago)">{{ texto_sync(pago) }}</span>
              </dd>
              <dt v-if="pago.vencimiento_adelantado" class="col-5 col-sm-4 fw-normal text-muted">Vencimiento</dt>
              <dd v-if="pago.vencimiento_adelantado" class="col-7 col-sm-8 mb-1">
                Adelantado de {{ formatear_fecha(pago.vencimiento_adelantado.de || pago.vencimiento_adelantado.desde) }}
                a {{ formatear_fecha(pago.vencimiento_adelantado.a || pago.vencimiento_adelantado.hasta) }}
              </dd>
              <dt v-if="pago.referencia_operacion" class="col-5 col-sm-4 fw-normal text-muted">Referencia</dt>
              <dd v-if="pago.referencia_operacion" class="col-7 col-sm-8 mb-1 text-break">{{ pago.referencia_operacion }}</dd>
              <dt v-if="pago.revision_nota" class="col-5 col-sm-4 fw-normal text-muted">Nota</dt>
              <dd v-if="pago.revision_nota" class="col-7 col-sm-8 mb-1">{{ pago.revision_nota }}</dd>
              <dt class="col-5 col-sm-4 fw-normal text-muted">Factura</dt>
              <dd class="col-7 col-sm-8 mb-0">{{ pago.falta_facturar ? 'Falta emitir' : 'Emitida' }}</dd>
            </dl>

            <!-- Comprobante: se baja con el token como blob; el visor usa una dirección local del navegador. -->
            <div v-if="pago.tiene_comprobante" class="mb-2">
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary"
                :disabled="visor.cargando && visor.pago_id === pago.id"
                @click="ver_comprobante(pago)"
              >
                <i class="bi bi-image me-1" aria-hidden="true" />
                {{ visor.pago_id === pago.id && visor.abierto ? 'Ocultar comprobante' : 'Ver comprobante' }}
              </button>
              <div v-if="visor.pago_id === pago.id && visor.error" class="small text-danger mt-1">{{ visor.error }}</div>
              <div v-if="visor.pago_id === pago.id && visor.abierto" class="mt-2">
                <iframe v-if="visor.es_pdf" :src="visor.objeto" class="w-100 border rounded visor-comprobante" title="Comprobante" />
                <img v-else :src="visor.objeto" alt="Comprobante del pago" class="img-fluid border rounded visor-comprobante" />
              </div>
            </div>
            <div v-else class="small text-muted mb-2">Sin comprobante adjunto.</div>

            <!-- Observar pide una nota: se escribe acá mismo y se confirma. -->
            <div v-if="observando_id === pago.id" class="mb-2">
              <textarea
                v-model="nota"
                class="form-control form-control-sm"
                rows="2"
                maxlength="500"
                placeholder="Qué hay que revisar de este pago"
              />
              <div class="d-flex gap-2 mt-2">
                <button type="button" class="btn btn-warning btn-sm" :disabled="!nota.trim() || ocupado(pago)" @click="revisar(pago, 'observado')">Guardar observación</button>
                <button type="button" class="btn btn-outline-secondary btn-sm" @click="cancelar_observar">Cancelar</button>
              </div>
            </div>

            <div class="d-flex flex-wrap gap-2">
              <template v-if="revision_abierta(pago)">
                <button type="button" class="btn btn-success btn-accion" :disabled="ocupado(pago)" @click="revisar(pago, 'verificado')">
                  <i class="bi bi-check-lg me-1" aria-hidden="true" />Verificar
                </button>
                <button type="button" class="btn btn-outline-warning btn-accion" :disabled="ocupado(pago)" @click="empezar_observar(pago)">
                  <i class="bi bi-flag me-1" aria-hidden="true" />Observar
                </button>
              </template>
              <!-- Facturar es un acto humano aparte: el padre reusa su emitir_factura con el período DEL PAGO. -->
              <button
                v-if="puede_facturar(pago)"
                type="button"
                class="btn btn-primary btn-accion"
                :disabled="ocupado(pago)"
                @click="emitir_factura(pago)"
              >
                <i class="bi bi-receipt me-1" aria-hidden="true" />Emitir factura
              </button>
              <button
                type="button"
                class="btn btn-outline-secondary btn-accion"
                @click="$emit('abrir-cliente', cliente_de(pago))"
              >Abrir cliente</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { etiqueta_larga, formatear_fecha } from '@/components/cobranzas/meses'
import { format_monto_con_moneda } from '@/components/cobranzas/plata'
import { pedir_comprobante } from '@/components/cobranzas/comprobante'

/** Textos de `cartel_resultado.motivo` (motivos cerrados del backend). */
const MOTIVOS_CARTEL = {
  ok: 'Se le saca al actualizar la página',
  sin_fecha_cargada: 'El cliente no tenía fecha de vencimiento cargada',
  candado_ya_adelantado: 'Ese mes ya había adelantado el vencimiento',
  cliente_no_respondio: 'El sistema del cliente no respondió',
  version_vieja_del_cliente: 'El cliente tiene una versión vieja',
  fecha_no_confirmada: 'El cliente no confirmó la fecha nueva',
  sigue_vencido_tras_adelantar: 'Sigue vencido aunque se adelantó un mes',
  sistema_bloqueado: 'El sistema del cliente está bloqueado',
}

/**
 * Tarjeta «Pagos registrados por el agente» de Cobranzas › Mensualidades (misión
 * pagos-mensualidades-martin).
 *
 * El agente registra el pago (importe cotejado por el servidor + comprobante privado) y deja el
 * pago «pendiente»; acá una PERSONA lo cota, lo verifica u observa y, si corresponde, emite la
 * factura. El componente no factura por su cuenta: avisa al padre con `emitir-factura` y el padre
 * usa su `emitir_factura(cliente, periodo)` de siempre, así la lógica fiscal no se duplica.
 *
 * Eventos: `emitir-factura` (pago), `abrir-cliente` (cliente), `revisado` (pago, estado) y
 * `cargado` (cantidad de pagos). Observar un pago NO retrocede el vencimiento que adelantó el
 * agente: se corrige a mano, como hoy.
 */
export default {
  name: 'PagosPorRevisar',
  emits: ['emitir-factura', 'abrir-cliente', 'revisado', 'cargado'],
  data() {
    return {
      /** Opciones del filtro `estado` del listado. */
      estados: [
        { valor: 'pendiente', etiqueta: 'Pendientes' },
        { valor: 'observado', etiqueta: 'Observados' },
        { valor: 'verificado_sin_factura', etiqueta: 'Verificados sin factura' },
      ],
      /** Filtro activo. */
      estado: 'pendiente',
      /** Pagos del listado. */
      pagos: [],
      cargando: false,
      error_carga: '',
      /** Id del pago con una revisión en curso (evita doble click). */
      guardando_id: null,
      /** Id del pago al que se le está escribiendo una observación, y el texto. */
      observando_id: null,
      nota: '',
      /** Visor del comprobante: sólo uno abierto a la vez; `objeto` es una dirección local (blob). */
      visor: { pago_id: null, abierto: false, cargando: false, error: '', objeto: '', es_pdf: false },
    }
  },
  created() {
    // No reactivos: numeran los pedidos del listado y avisan si el componente ya se fue.
    this.pedido_actual = 0
    this.desmontado = false
  },
  mounted() {
    this.cargar()
  },
  beforeUnmount() {
    this.desmontado = true
    this.pedido_actual += 1
    this.cerrar_visor()
  },
  methods: {
    etiqueta_larga,
    formatear_fecha,
    /**
     * Monto en pesos o guion si no hay dato.
     * @param {number|string|null} valor
     * @returns {string}
     */
    plata(valor) {
      return valor === null || valor === undefined || valor === '' ? '—' : format_monto_con_moneda(valor, 'ARS')
    },
    /**
     * Nombre a mostrar del cliente del pago.
     * @param {Object} pago
     * @returns {string}
     */
    nombre_cliente(pago) {
      // El backend manda `cliente` como texto (nombre a mostrar) y el id en `client_id`.
      if (typeof pago.cliente === 'string' && pago.cliente) {
        return pago.cliente
      }
      const c = pago.cliente || {}
      return c.nombre || c.company_name || c.name || 'Cliente #' + (c.id || pago.client_id || '')
    },
    /**
     * Cliente del pago como objeto `{ id, nombre }`, sea cual sea la forma en que lo mande el backend.
     * @param {Object} pago
     * @returns {{id: number|null, nombre: string}}
     */
    cliente_de(pago) {
      const c = pago.cliente && typeof pago.cliente === 'object' ? pago.cliente : {}
      return { id: c.id || pago.client_id || null, nombre: this.nombre_cliente(pago) }
    },
    /**
     * Esperado del mes: el backend lo manda en centavos (`importe_esperado_centavos`).
     * @param {Object} pago
     * @returns {number|string|null}
     */
    esperado_de(pago) {
      if (pago.importe_esperado_centavos !== undefined && pago.importe_esperado_centavos !== null) {
        return pago.importe_esperado_centavos / 100
      }
      return pago.monto_esperado !== undefined ? pago.monto_esperado : pago.importe_esperado
    },
    /**
     * Estado de la sincronización con el cliente (`cartel_resultado.sincronizacion`); '' si no hay dato.
     * @param {Object} pago
     * @returns {string}
     */
    texto_sync(pago) {
      const s = pago.cartel_resultado && pago.cartel_resultado.sincronizacion
      const textos = { confirmada: 'Sincronizado', en_curso: 'Sincronizando', incierta: 'Sync incierta: revisar' }
      return textos[s] || ''
    },
    clase_sync(pago) {
      const s = pago.cartel_resultado && pago.cartel_resultado.sincronizacion
      return s === 'confirmada' ? 'text-bg-success' : s === 'incierta' ? 'text-bg-danger' : 'text-bg-secondary'
    },
    /**
     * true/false si el importe coincide con lo esperado; null si no se puede saber.
     * @param {Object} pago
     * @returns {boolean|null}
     */
    coincide(pago) {
      const esperado = this.esperado_de(pago)
      if (esperado === null || esperado === undefined || pago.monto === null || pago.monto === undefined) {
        return null
      }
      return Math.round(Number(pago.monto) * 100) === Math.round(Number(esperado) * 100)
    },
    /**
     * Texto del motivo del cartel guardado por el backend.
     * @param {Object} pago
     * @returns {string}
     */
    texto_cartel(pago) {
      const r = pago.cartel_resultado
      if (!r) {
        return 'Sin dato'
      }
      return MOTIVOS_CARTEL[r.motivo] || r.motivo || (r.removible ? 'Se le saca' : 'No se le saca todavía')
    },
    texto_estado(pago) {
      if (pago.revision_estado === 'observado') {
        return 'Observado'
      }
      return pago.revision_estado === 'verificado' ? 'Verificado' : 'Por revisar'
    },
    clase_estado(pago) {
      if (pago.revision_estado === 'observado') {
        return 'text-bg-warning'
      }
      return pago.revision_estado === 'verificado' ? 'text-bg-success' : 'text-bg-secondary'
    },
    /**
     * Verificar / Observar sólo aplican mientras la revisión no está cerrada como verificada.
     * @param {Object} pago
     * @returns {boolean}
     */
    revision_abierta(pago) {
      return pago.revision_estado !== 'verificado'
    },
    /**
     * «Emitir factura» sólo en un pago verificado al que todavía le falta la factura.
     * @param {Object} pago
     * @returns {boolean}
     */
    puede_facturar(pago) {
      return pago.revision_estado === 'verificado' && !!pago.falta_facturar
    },
    ocupado(pago) {
      return this.guardando_id === pago.id
    },
    cambiar_estado(valor) {
      if (valor === this.estado) {
        return
      }
      this.estado = valor
      this.cerrar_visor()
      this.cancelar_observar()
      this.cargar()
    },
    /**
     * GET del listado filtrado por `estado`. El backend devuelve los ítems en `pagos`.
     */
    cargar() {
      const self = this
      // Sólo vale el último pedido: una respuesta (o error) atrasada de otro filtro o de una recarga previa se descarta.
      const pedido = ++self.pedido_actual
      self.cargando = true
      self.error_carga = ''
      api
        .get('/cobranzas/pagos-por-revisar', { params: { estado: self.estado }, silent_error: true })
        .then(function (res) {
          if (self.desmontado || pedido !== self.pedido_actual) {
            return
          }
          const data = res.data || {}
          self.pagos = Array.isArray(data.pagos) ? data.pagos : []
          self.cargando = false
          self.$emit('cargado', self.pagos.length)
        })
        .catch(function (error) {
          if (self.desmontado || pedido !== self.pedido_actual) {
            return
          }
          self.cargando = false
          // 404/405: el Admin se despliega escalonado y la ruta puede no estar todavía; no es una falla permanente.
          const status = error && error.response && error.response.status
          self.error_carga = status === 404 || status === 405
            ? 'Esta lista todavía no está disponible: el sistema se está actualizando. Probá de nuevo en unos minutos.'
            : resolve_error_message(error)
        })
    },
    /**
     * Señal para el padre (vía `ref`): vuelve a pedir el listado, p. ej. cuando una factura del período se autorizó.
     */
    recargar() {
      this.cargar()
    },
    empezar_observar(pago) {
      this.observando_id = pago.id
      this.nota = ''
    },
    cancelar_observar() {
      this.observando_id = null
      this.nota = ''
    },
    /**
     * PUT de la revisión (sólo humanos: el backend rechaza a un agente con 403 `solo_humano`).
     * @param {Object} pago
     * @param {'verificado'|'observado'} estado
     */
    revisar(pago, estado) {
      const self = this
      const cliente_id = (pago.cliente && pago.cliente.id) || pago.client_id
      if (self.guardando_id !== null || !cliente_id) {
        return
      }
      self.guardando_id = pago.id
      api
        .put('/client/' + cliente_id + '/mensualidad/pagos/' + pago.id + '/revision', {
          estado,
          nota: estado === 'observado' ? self.nota.trim() : null,
        }, { silent_error: true })
        .then(function () {
          self.guardando_id = null
          self.cancelar_observar()
          self.avisar(estado === 'verificado' ? 'Pago verificado.' : 'Pago observado.', 'success')
          self.$emit('revisado', pago, estado)
          self.cargar()
        })
        .catch(function (error) {
          self.guardando_id = null
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
    /**
     * Pide al padre facturar el período DEL PAGO (no el mes que esté mirando la vista).
     * @param {Object} pago
     */
    emitir_factura(pago) {
      this.$emit('emitir-factura', pago)
    },
    /**
     * Abre (o cierra) el comprobante: lo baja autenticado como blob y lo muestra con una dirección local.
     * @param {Object} pago
     */
    ver_comprobante(pago) {
      const self = this
      const cliente_id = (pago.cliente && pago.cliente.id) || pago.client_id
      if (self.visor.pago_id === pago.id && self.visor.abierto) {
        self.cerrar_visor()
        return
      }
      self.cerrar_visor()
      self.visor.pago_id = pago.id
      self.visor.cargando = true
      pedir_comprobante(api, cliente_id, pago.id)
        .then(function (blob) {
          // Si mientras tanto se abrió otro pago, esta respuesta ya no importa.
          if (self.visor.pago_id !== pago.id) {
            return
          }
          self.visor.objeto = URL.createObjectURL(blob)
          self.visor.es_pdf = blob.type === 'application/pdf'
          self.visor.abierto = true
          self.visor.cargando = false
        })
        .catch(function () {
          if (self.visor.pago_id === pago.id) {
            self.visor.cargando = false
            self.visor.error = 'No se pudo abrir el comprobante.'
          }
        })
    },
    /**
     * Cierra el visor y libera la dirección local del blob.
     */
    cerrar_visor() {
      if (this.visor.objeto) {
        URL.revokeObjectURL(this.visor.objeto)
      }
      this.visor = { pago_id: null, abierto: false, cargando: false, error: '', objeto: '', es_pdf: false }
    },
    avisar(message, variant) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('admin-spa-toast', { detail: { message, variant } }))
      }
    },
  },
}
</script>

<style scoped>
.btn-accion {
  min-height: 40px;
}
.visor-comprobante {
  max-height: 70vh;
  min-height: 240px;
  object-fit: contain;
}
</style>
