<template>
  <div class="container-fluid px-0 py-4 cobranzas-vista">
    <!-- Encabezado -->
    <div class="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
      <div>
        <h2 class="h4 mb-0">Mensualidades</h2>
        <p class="text-muted small mb-0 mt-1">
          Un renglón por cliente, un color por mes: verde pagó, amarillo hay factura sin pago, rojo ni una cosa ni la otra.
        </p>
      </div>

      <div class="d-flex flex-wrap align-items-end gap-2">
        <div>
          <label class="form-label small text-muted mb-1 d-block">Orden</label>
          <select v-model="orden" class="form-select form-select-sm" @change="on_orden_change">
            <option value="carga">Orden de carga</option>
            <option value="sin_pago">Sin pago primero</option>
            <option value="sin_factura">Sin factura primero</option>
          </select>
        </div>
        <div>
          <label class="form-label small text-muted mb-1 d-block">Buscar</label>
          <input v-model="busqueda" type="search" class="form-control form-control-sm" placeholder="Cliente" />
        </div>
        <button type="button" class="btn btn-outline-primary btn-sm" :disabled="loading" title="Volver a cargar" @click="cargar">
          <span v-if="loading" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          <i v-else class="bi bi-arrow-clockwise"></i>
        </button>
      </div>
    </div>

    <!-- ============================================================ -->
    <!-- Cotización del dólar blue del paquete de IA (mensualidad-     -->
    <!-- paquete-ia): una línea compacta con el valor vigente y su     -->
    <!-- origen; «Editar» abre el campo manual abajo, en la misma      -->
    <!-- tarjeta. Vale solo para ese cargo, no para otras cotizaciones. -->
    <!-- ============================================================ -->
    <div v-if="cargado_alguna_vez && !load_error && cotizacion_ia.informada" class="cobranzas-cotizacion mb-3" role="group" aria-labelledby="cotizacion-ia-titulo">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <span id="cotizacion-ia-titulo" class="small fw-semibold">Dólar del paquete de IA</span>
        <span v-if="cotizacion_ia.valor !== null" class="fw-semibold">${{ formatear_cotizacion(cotizacion_ia.valor) }}</span>
        <span v-else class="badge text-bg-warning">Sin cotización</span>
        <span class="text-muted small">
          {{ texto_origen(cotizacion_ia) }}<template v-if="cotizacion_ia.valor !== null && cotizacion_ia.fecha"> · {{ formatear_fecha_hora(cotizacion_ia.fecha) }}</template>
        </span>
        <button
          v-if="!cotizacion_editando"
          type="button"
          class="btn btn-outline-secondary btn-sm ms-md-auto"
          aria-controls="cotizacion-ia-editor"
          @click="abrir_edicion_cotizacion"
        >
          <i class="bi bi-pencil me-1" aria-hidden="true"></i>Editar
        </button>
      </div>
      <p v-if="cotizacion_ia.valor === null" class="small text-danger-emphasis mb-0 mt-1">
        No hay cotización disponible: a los clientes con paquete de IA no se les calcula el cargo hasta que haya una. Ingresala a mano si hace falta.
      </p>

      <form v-if="cotizacion_editando" id="cotizacion-ia-editor" class="row g-2 align-items-start mt-1" novalidate @submit.prevent="guardar_cotizacion(false)">
        <div class="col-12 col-sm-auto">
          <label for="cotizacion-ia-valor" class="form-label small text-muted mb-1">Pesos por dólar</label>
          <div class="input-group input-group-sm">
            <span class="input-group-text">$</span>
            <input
              id="cotizacion-ia-valor"
              ref="cotizacion_input"
              v-model="cotizacion_texto"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              class="form-control"
              :class="{ 'is-invalid': cotizacion_error }"
              :disabled="cotizacion_guardando"
              :aria-invalid="cotizacion_error ? 'true' : 'false'"
              aria-describedby="cotizacion-ia-ayuda cotizacion-ia-error"
              placeholder="1500,00"
            />
          </div>
        </div>
        <div class="col-12 col-sm-auto d-flex flex-wrap gap-2 align-self-end">
          <button type="submit" class="btn btn-primary btn-sm" :disabled="cotizacion_guardando">
            <span v-if="cotizacion_guardando" class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
            Guardar
          </button>
          <button
            v-if="cotizacion_ia.origen === 'manual'"
            type="button"
            class="btn btn-outline-secondary btn-sm"
            :disabled="cotizacion_guardando"
            @click="guardar_cotizacion(true)"
          >
            Volver a automática
          </button>
          <button type="button" class="btn btn-link btn-sm" :disabled="cotizacion_guardando" @click="cerrar_edicion_cotizacion">Cancelar</button>
        </div>
        <div class="col-12">
          <div id="cotizacion-ia-ayuda" class="form-text mt-0">Positivo, hasta dos decimales. Se usa solo para el cargo del paquete de IA.</div>
          <div id="cotizacion-ia-error" class="small text-danger" role="alert">{{ cotizacion_error }}</div>
        </div>
      </form>
    </div>

    <!-- ============================================================ -->
    <!-- Tira de meses: un botón por mes del rango, los seleccionados  -->
    <!-- en oscuro. El más reciente de los seleccionados es el mes de  -->
    <!-- referencia (punto debajo): manda el color de la fila, las     -->
    <!-- cifras y las acciones. La selección se guarda por usuario.    -->
    <!-- ============================================================ -->
    <div class="cobranzas-meses mb-3">
      <button
        v-for="mes in meses_del_rango"
        :key="mes"
        type="button"
        class="btn btn-sm cobranzas-meses__btn"
        :class="[
          esta_seleccionado(mes) ? 'btn-dark' : 'btn-outline-secondary',
          { 'cobranzas-meses__btn--referencia': mes === mes_referencia, 'cobranzas-meses__btn--actual': mes === mes_corriente_actual },
        ]"
        :title="etiqueta_larga(mes) + (mes === mes_referencia ? ' · mes de referencia' : '')"
        @click="alternar_mes(mes)"
      >
        {{ etiqueta_corta(mes) }}
      </button>
    </div>

    <!-- Pagos registrados por el agente: la tarjeta pide su propio listado (GET cobranzas/pagos-por-revisar),
         separado de la tabla. Facturar reusa emitir_factura con el período del pago. -->
    <pagos-por-revisar
      ref="pagos_por_revisar"
      @emitir-factura="on_emitir_factura_de_pago"
      @abrir-cliente="on_abrir_cliente_de_pago"
    />

    <!-- Carga inicial -->
    <div v-if="loading && !cargado_alguna_vez" class="text-center py-5">
      <span class="spinner-border text-primary" role="status" aria-hidden="true" />
      <p class="text-muted mt-2">Cargando mensualidades...</p>
    </div>

    <!-- Error de carga -->
    <div v-else-if="load_error" class="alert alert-danger">
      {{ load_error }}
    </div>

    <div v-else>
      <!-- ============================================================ -->
      <!-- Las cuatro tarjetas del mes de referencia. Cobrado y Falta    -->
      <!-- cobrar son las que más información llevan: ancho completo en  -->
      <!-- teléfono, la mitad en tablet y un tercio en escritorio (xl).  -->
      <!-- Pendientes y Facturadas, que son solo un conteo, van juntas   -->
      <!-- en una tercera celda: lado a lado (de a mitad) hasta lg y     -->
      <!-- apiladas en xl, para no dejar dos tarjetas altas y vacías.    -->
      <!-- ============================================================ -->
      <div class="row g-2 g-md-3 mb-3">
        <!-- Cobrado: dos números. Arriba lo que corresponde al mes de referencia (se haya cobrado
             cuando se haya cobrado); abajo el total con meses anteriores, que suma además lo
             cobrado de deudas de meses anteriores. Con la API vieja (sin `resumen`) el primero
             cae al cálculo local y el segundo muestra «—». -->
        <div class="col-12 col-md-6 col-xl-4">
          <div class="card h-100 cobranzas-cifra cobranzas-cifra--success">
            <div class="card-body py-3">
              <p class="cobranzas-cifra__rotulo mb-1">Cobrado · {{ etiqueta_larga(mes_rotulo) }}</p>
              <p class="cobranzas-cifra__subrotulo mb-0">Correspondiente al mes</p>
              <p class="cobranzas-cifra__valor mb-0">{{ format_plata(cobrado_del_mes) }}</p>
              <p class="cobranzas-cifra__pie mb-0">{{ cifras.pagados }} {{ cifras.pagados === 1 ? 'cliente pagó' : 'clientes pagaron' }}</p>
              <!-- Total con meses anteriores: lo cobrado POR el mes más lo que entró DURANTE el mes por
                   deudas de meses anteriores. No es la caja estricta por fecha (lo del mes se cuenta
                   por el período al que se imputó), por eso el rótulo no dice «caja» y la ayuda
                   explica qué suma. -->
              <div class="cobranzas-cifra__bloque cobranzas-cifra__bloque--success">
                <p
                  class="cobranzas-cifra__subrotulo mb-0"
                  title="Lo cobrado por el mes de referencia, más lo que entró durante ese mes por deudas de meses anteriores"
                >
                  Total, con meses anteriores
                </p>
                <p class="cobranzas-cifra__valor mb-0">{{ plata_o_guion(resumen_vista.cobrado.total) }}</p>
                <p v-if="resumen_vista.cobrado.de_anteriores !== null" class="cobranzas-cifra__pie mb-0">
                  {{ detalle_cobrado_anteriores(resumen_vista.cobrado) }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Falta cobrar: el total que se debe hasta el mes de referencia y, debajo, de dónde sale:
             deudas de meses anteriores y deuda del mes. Con la API vieja todo muestra «—». -->
        <div class="col-12 col-md-6 col-xl-4">
          <div class="card h-100 cobranzas-cifra cobranzas-cifra--danger">
            <div class="card-body py-3">
              <p class="cobranzas-cifra__rotulo mb-1">Falta cobrar · {{ etiqueta_larga(mes_rotulo) }}</p>
              <p class="cobranzas-cifra__valor mb-0" :class="{ 'text-danger': resumen_vista.falta_cobrar.total > 0 }">{{ plata_o_guion(resumen_vista.falta_cobrar.total) }}</p>
              <p class="cobranzas-cifra__pie mb-0">entre deudas anteriores y del mes</p>
              <!-- Las dos partes del total -->
              <div class="cobranzas-cifra__bloque cobranzas-cifra__bloque--danger">
                <div class="cobranzas-cifra__fila">
                  <div class="cobranzas-cifra__fila-texto">
                    <span class="cobranzas-cifra__fila-rotulo">Deudas anteriores</span>
                    <span v-if="detalle_deuda_anterior(resumen_vista.falta_cobrar)" class="cobranzas-cifra__pie d-block mt-0">{{ detalle_deuda_anterior(resumen_vista.falta_cobrar) }}</span>
                  </div>
                  <span class="cobranzas-cifra__fila-monto">{{ plata_o_guion(resumen_vista.falta_cobrar.de_anteriores) }}</span>
                </div>
                <div class="cobranzas-cifra__fila">
                  <div class="cobranzas-cifra__fila-texto">
                    <span class="cobranzas-cifra__fila-rotulo">Del mes de {{ etiqueta_larga(mes_rotulo) }}</span>
                    <span v-if="detalle_deuda_del_mes(resumen_vista.falta_cobrar)" class="cobranzas-cifra__pie d-block mt-0">{{ detalle_deuda_del_mes(resumen_vista.falta_cobrar) }}</span>
                  </div>
                  <span class="cobranzas-cifra__fila-monto">{{ plata_o_guion(resumen_vista.falta_cobrar.del_mes) }}</span>
                </div>
              </div>
              <!-- Aviso: hay meses que se deben pero sin precio cargado; no están en el total -->
              <p v-if="resumen_vista.falta_cobrar.sin_monto > 0" class="cobranzas-cifra__aviso mb-0">
                <i class="bi bi-exclamation-triangle text-warning-emphasis me-1"></i>{{ texto_sin_monto(resumen_vista.falta_cobrar.sin_monto) }}
              </p>
            </div>
          </div>
        </div>

        <!-- Pendientes y Facturadas sin pago: sin cambios en lo que muestran (cálculo local sobre la
             tabla). Comparten una celda con su propio flex: en fila hasta lg (cada una la mitad,
             igual que las otras dos tarjetas de arriba) y en columna en xl (una sobre otra). -->
        <div class="col-12 col-xl-4">
          <div class="cobranzas-cifras-chicas d-flex flex-row flex-xl-column gap-2 gap-md-3 h-100">
            <div class="card cobranzas-cifra cobranzas-cifra--danger">
              <div class="card-body py-3">
                <p class="cobranzas-cifra__rotulo mb-1">Pendientes</p>
                <p class="cobranzas-cifra__valor mb-0" :class="{ 'text-danger': cifras.pendientes > 0 }">{{ cifras.pendientes }}</p>
                <p class="cobranzas-cifra__pie mb-0">sin factura ni pago</p>
              </div>
            </div>
            <div class="card cobranzas-cifra cobranzas-cifra--warning">
              <div class="card-body py-3">
                <p class="cobranzas-cifra__rotulo mb-1">Facturadas sin pago</p>
                <p class="cobranzas-cifra__valor mb-0" :class="{ 'text-warning-emphasis': cifras.facturadas > 0 }">{{ cifras.facturadas }}</p>
                <p class="cobranzas-cifra__pie mb-0">{{ cifras.parciales }} {{ cifras.parciales === 1 ? 'pago parcial' : 'pagos parciales' }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <p v-if="clientes_visibles.length === 0" class="text-muted small fst-italic mb-0">
        {{ busqueda ? 'Ningún cliente coincide con la búsqueda.' : 'No hay clientes cargados.' }}
      </p>

      <!-- ============================================================ -->
      <!-- La tabla. Click en la fila abre el modal del cliente; la     -->
      <!-- celda de acciones corta el click para que apretar un botón   -->
      <!-- no abra el modal además de hacer lo suyo.                    -->
      <!-- ============================================================ -->
      <div v-else class="table-responsive cobranzas-tabla-wrap" :class="{ 'cobranzas-tabla-wrap--actualizando': loading }">
        <table class="table table-sm table-hover align-middle mb-0 cobranzas-tabla">
          <thead>
            <tr>
              <th>Cliente</th>
              <th class="text-end">Monto mensual</th>
              <th class="text-end">Empleados</th>
              <th>Última act. oficial</th>
              <th
                v-for="mes in meses_columnas"
                :key="'th-' + mes"
                class="text-center text-nowrap cobranzas-tabla__mes"
                :class="{ 'cobranzas-tabla__ref': mes === mes_referencia }"
              >
                {{ etiqueta_larga(mes) }}
              </th>
              <th class="text-end text-nowrap">Acciones · {{ etiqueta_larga(mes_referencia) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="cliente in clientes_visibles"
              :key="cliente.id"
              :class="clase_fila(cliente)"
              class="cobranzas-tabla__fila"
              @click="abrir_cliente(cliente)"
            >
              <td>
                <div class="d-flex align-items-center gap-2">
                  <span class="fw-semibold">{{ cliente.nombre || 'Cliente #' + cliente.id }}</span>
                  <span v-if="cliente.is_active === false" class="badge text-bg-light text-muted border">inactivo</span>
                  <!-- No usa el sistema y no se le cobra: sus meses no cuentan como deuda. La API
                       vieja no manda la clave y el badge no aparece. -->
                  <span
                    v-if="cliente.no_paga_mensualidad"
                    class="badge text-bg-secondary"
                    title="No usa el sistema: no se le cobra mensualidad y no suma en lo que falta cobrar."
                  >no paga</span>
                  <!-- Sistema bloqueado desde el admin (misión cobranza-sincronia-y-bloqueo, 30/11/2026): el check
                       «Bloquear sistema» de su mensualidad está guardado. Se aplica en el sistema del cliente
                       con «Enviar al sistema del cliente». La API vieja no manda la clave y el badge no aparece. -->
                  <span
                    v-if="cliente.bloquear_sistema"
                    class="badge text-bg-danger"
                    title="Sistema bloqueado: sus usuarios no pueden ingresar (se aplica al enviar al sistema del cliente)."
                  >bloqueado</span>
                </div>
                <div v-if="cliente.name && cliente.name !== cliente.nombre" class="cobranzas-tabla__nota">{{ cliente.name }}</div>
                <div v-if="cliente.cobranzas_observaciones" class="cobranzas-tabla__nota" :title="cliente.cobranzas_observaciones">
                  <i class="bi bi-sticky me-1"></i>{{ primera_linea(cliente.cobranzas_observaciones) }}
                </div>
              </td>
              <td class="text-end text-nowrap">
                {{ cliente.total_mensualidad !== null && cliente.total_mensualidad !== undefined ? format_plata(cliente.total_mensualidad) : '—' }}
                <!-- Desglose del paquete de IA: segunda línea; sin cotización el total no es confiable y se marca. -->
                <span
                  v-if="desglose_de(cliente)"
                  class="cobranzas-tabla__nota d-block"
                  :class="{ 'text-danger-emphasis fw-semibold': desglose_de(cliente).sin_cotizacion }"
                >{{ desglose_de(cliente).texto }}</span>
              </td>
              <td class="text-end">{{ cliente.cantidad_empleados !== null && cliente.cantidad_empleados !== undefined ? cliente.cantidad_empleados : '—' }}</td>
              <td class="text-nowrap">
                <template v-if="cliente.actualizacion && !cliente.actualizacion.sin_oficial">
                  <span>{{ formatear_fecha(cliente.actualizacion.ultima_oficial_fecha) }}</span>
                  <span class="cobranzas-tabla__nota d-block">{{ texto_hace_meses(cliente.actualizacion.ultima_oficial_fecha) }}</span>
                  <span v-if="cliente.actualizacion.vencida" class="badge text-bg-danger">Vencida</span>
                  <span
                    v-else-if="cliente.actualizacion.dias_restantes !== null && cliente.actualizacion.dias_restantes !== undefined && cliente.actualizacion.dias_restantes <= 30"
                    class="badge text-bg-warning"
                  >Vence en {{ cliente.actualizacion.dias_restantes }} días</span>
                </template>
                <span v-else class="badge text-bg-secondary">Sin registrar</span>
              </td>
              <td
                v-for="mes in meses_columnas"
                :key="cliente.id + '-' + mes"
                class="text-center cobranzas-tabla__mes"
                :class="{ 'cobranzas-tabla__ref': mes === mes_referencia }"
              >
                <estado-mensualidad-badge :estado_de="estado_de(cliente, mes)" />
              </td>
              <td class="text-end text-nowrap" @click.stop>
                <div class="d-flex flex-wrap gap-1 justify-content-end cobranzas-acciones">
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm cobranzas-accion"
                    :title="titulo_emitir(cliente)"
                    :disabled="hay_accion_en_curso(cliente) || !puede_facturar(cliente) || falta_cotizacion_ia(cliente)"
                    @click="emitir_factura(cliente)"
                  >
                    <span v-if="accion_en_curso[cliente.id] === 'factura'" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                    <template v-else><i class="bi bi-receipt me-1"></i>Emitir factura</template>
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm cobranzas-accion"
                    title="Registrar pago del mes de referencia"
                    :disabled="hay_accion_en_curso(cliente)"
                    @click="abrir_registrar_pago(cliente)"
                  >
                    <i class="bi bi-cash-coin me-1"></i>Registrar pago
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm cobranzas-accion"
                    title="Traer la cantidad de empleados del sistema del cliente"
                    :disabled="hay_accion_en_curso(cliente)"
                    @click="traer_empleados(cliente)"
                  >
                    <span v-if="accion_en_curso[cliente.id] === 'empleados'" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                    <template v-else><i class="bi bi-people me-1"></i>Traer empleados</template>
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm cobranzas-accion"
                    :title="factura_de_referencia(cliente) ? 'Enviar por WhatsApp la factura de ' + etiqueta_larga(mes_referencia) : 'Todavía no hay factura de este mes para enviar'"
                    :disabled="hay_accion_en_curso(cliente) || !factura_de_referencia(cliente)"
                    @click="enviar_por_whatsapp(cliente)"
                  >
                    <span v-if="accion_en_curso[cliente.id] === 'whatsapp'" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                    <template v-else><i class="bi bi-whatsapp me-1"></i>Enviar WhatsApp</template>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal del cliente (Mensualidad + Licencias). Al cerrarlo se recarga la tabla: adentro se
         pudo registrar un pago, marcar un mes sin cargo o cambiar precios. -->
    <cliente-modal
      :show="modal_cliente.show"
      :cliente="modal_cliente.cliente"
      pestana_inicial="mensualidad"
      @update:show="modal_cliente.show = $event"
      @close="on_modal_cliente_cerrado"
    />

    <!-- Modal de registrar pago, directo desde la fila -->
    <registrar-pago-modal
      :show="modal_pago.show"
      :cliente="modal_pago.cliente"
      :periodo="modal_pago.periodo"
      :monto_esperado="modal_pago.monto_esperado"
      :stack_level="0"
      @update:show="modal_pago.show = $event"
      @saved="on_pago_guardado"
    />
  </div>
</template>

<script>
import api, { admin_api_origin, resolve_error_message } from '@/utils/axios'
import ClienteModal from '@/components/cobranzas/ClienteModal.vue'
import RegistrarPagoModal from '@/components/cobranzas/RegistrarPagoModal.vue'
import PagosPorRevisar from '@/components/cobranzas/PagosPorRevisar.vue'
import EstadoMensualidadBadge from '@/components/cobranzas/EstadoMensualidadBadge.vue'
import { etiqueta_corta, etiqueta_larga, formatear_fecha, lista_de_meses, mes_corriente, sumar_meses, texto_hace_meses } from '@/components/cobranzas/meses'
import { format_plata } from '@/components/cobranzas/plata'
import {
  desglose_paquete,
  formatear_cotizacion,
  monto_esperado_para_pago,
  normalizar_cotizacion,
  texto_origen,
  validar_cotizacion_manual,
} from '@/components/cobranzas/cotizacion_ia'

/** Tope de meses seleccionables a la vez: el mismo que valida el backend (CobranzasController). */
const MAXIMO_MESES = 24

/**
 * Cobranzas › Mensualidades (misión modulo-cobranzas, 18/9/2026).
 *
 * Emula la planilla "ComercioCity administracion.xlsx" que Lucas venía llevando a mano: un
 * renglón por cliente, una columna por mes, y el color de la fila según cómo está el mes de
 * referencia. Lee `GET cobranzas/mensualidades?meses=...`, que arma la tabla para TODOS los
 * clientes en tres consultas (facturas, filas de período y pagos), así que no le pega a ninguna
 * instancia de cliente; lo único que sí sale hacia afuera es "Traer empleados", y eso lo hace
 * el backend contra la empresa-api de ese cliente.
 *
 * Arriba de la tabla, cuatro tarjetas del mes de referencia: «Cobrado» (lo que corresponde al mes
 * y el total con lo cobrado de meses anteriores), «Falta cobrar» (deudas
 * anteriores + deuda del mes), «Pendientes» y «Facturadas sin pago». Las dos de plata salen del
 * `resumen` que manda el backend junto con la tabla; si la API es una versión anterior y no lo
 * manda, «Cobrado» cae a la suma local de la tabla y lo que no se puede calcular muestra «—».
 *
 * La selección de meses y el orden se guardan por admin (`PUT cobranzas/preferencias`), con un
 * debounce corto para que tocar tres meses seguidos no mande tres PUT ni tres GET.
 */
export default {
  name: 'ViewCobranzasMensualidades',
  components: { ClienteModal, RegistrarPagoModal, EstadoMensualidadBadge, PagosPorRevisar },
  data() {
    return {
      // true mientras se consulta la tabla.
      loading: false,
      // true una vez que se cargó al menos una vez (para no tapar la pantalla en cada recarga).
      cargado_alguna_vez: false,
      // Mensaje de error de la carga (null = sin error).
      load_error: null,
      // Meses seleccionados (`YYYY-MM`), guardados por usuario. Siempre queda al menos uno.
      meses_seleccionados: [mes_corriente()],
      // Orden de la tabla: `carga` | `sin_pago` | `sin_factura`. Guardado por usuario.
      orden: 'carga',
      // Filtro local por nombre.
      busqueda: '',
      // Filas de la tabla, tal como las devuelve el backend (`tabla_mensualidades`).
      clientes: [],
      // Rango de meses que ofrece la tira: `{desde, hasta}` del backend.
      rango: { desde: '', hasta: '' },
      // Resumen de la cobranza que arma el backend para el mes de referencia (`resumen` de la
      // respuesta de la tabla): `{mes_referencia, cobrado: {...}, falta_cobrar: {...}}`. Vale null
      // hasta que responde la primera carga y también con una API vieja que todavía no manda esa
      // clave: en ese caso las tarjetas caen al cálculo local o muestran «—», sin romperse.
      resumen: null,
      // Cotización del dólar del paquete de IA (`cotizacion_ia` de la tabla), ya normalizada.
      cotizacion_ia: normalizar_cotizacion(null),
      // Edición manual de la cotización: abierta/cerrada, texto tipeado (se conserva si falla el PUT),
      // guardado en curso y mensaje del último fallo.
      cotizacion_editando: false,
      cotizacion_texto: '',
      cotizacion_guardando: false,
      cotizacion_error: '',
      // Mes corriente según el backend (cae al del navegador hasta que responda).
      mes_corriente_actual: mes_corriente(),
      // Acción corriendo por cliente: `{[client_id]: 'factura' | 'pago' | 'empleados'}`.
      accion_en_curso: {},
      // Timer del debounce de guardar preferencias + recargar.
      timer_preferencias: null,
      // Número de la última carga pedida: una respuesta vieja que llega tarde no pisa a la nueva.
      secuencia_carga: 0,
      // true si en la ráfaga de clicks en curso cambió algún mes (hay que recargar la tabla).
      recarga_pendiente: false,
      // Estado del modal del cliente.
      modal_cliente: { show: false, cliente: null },
      // Estado del modal de registrar pago.
      modal_pago: { show: false, cliente: null, periodo: '', monto_esperado: null },
    }
  },
  computed: {
    /**
     * Meses de la tira: todo el rango que devolvió el backend (desde el primer mes de
     * mensualidad de algún cliente hasta tres meses adelante). Si todavía no respondió, doce
     * meses atrás hasta tres adelante, para que la tira exista desde el primer render.
     * @returns {string[]}
     */
    meses_del_rango() {
      const desde = this.rango.desde || sumar_meses(this.mes_corriente_actual, -12)
      const hasta = this.rango.hasta || sumar_meses(this.mes_corriente_actual, 3)
      const meses = lista_de_meses(desde, hasta)
      /* Un mes seleccionado que quedó fuera del rango (preferencia vieja) se suma igual, para que
         el operador vea qué tiene marcado y pueda destildarlo. */
      this.meses_seleccionados.forEach(function (mes) {
        if (meses.indexOf(mes) === -1) {
          meses.push(mes)
        }
      })
      return meses.slice().sort()
    },
    /**
     * Meses seleccionados en orden cronológico, que son las columnas de la tabla.
     * @returns {string[]}
     */
    meses_columnas() {
      return this.meses_seleccionados.slice().sort()
    },
    /**
     * El mes de referencia: el más reciente de los seleccionados. Comparar los strings
     * `YYYY-MM` alcanza porque el formato ordena solo.
     * @returns {string}
     */
    mes_referencia() {
      const columnas = this.meses_columnas
      return columnas.length ? columnas[columnas.length - 1] : this.mes_corriente_actual
    },
    /**
     * Filas filtradas por la búsqueda y ordenadas según `orden`.
     * @returns {Array<Object>}
     */
    clientes_visibles() {
      const self = this
      const termino = String(this.busqueda || '').trim().toLowerCase()
      const filtrados = this.clientes.filter(function (cliente) {
        if (!termino) {
          return true
        }
        const texto = [cliente.nombre, cliente.name, cliente.company_name].join(' ').toLowerCase()
        return texto.indexOf(termino) !== -1
      })
      return filtrados.slice().sort(function (a, b) {
        const rango_a = self.rango_de_orden(a)
        const rango_b = self.rango_de_orden(b)
        if (rango_a !== rango_b) {
          return rango_a - rango_b
        }
        return Number(a.id) - Number(b.id)
      })
    },
    /**
     * Las cifras del mes de referencia, sobre TODOS los clientes (no solo los filtrados): son
     * el estado de la cobranza del mes, no de la búsqueda.
     * @returns {{cobrado: number, pagados: number, pendientes: number, facturadas: number, parciales: number}}
     */
    cifras() {
      const self = this
      const acumulado = { cobrado: 0, pagados: 0, pendientes: 0, facturadas: 0, parciales: 0 }
      this.clientes.forEach(function (cliente) {
        const estado = self.estado_de(cliente, self.mes_referencia)
        if (!estado) {
          return
        }
        acumulado.cobrado += Number(estado.monto_pagado || 0)
        if (estado.estado === 'pagado') {
          acumulado.pagados++
        } else if (estado.estado === 'pendiente') {
          acumulado.pendientes++
        } else if (estado.estado === 'facturado') {
          acumulado.facturadas++
        } else if (estado.estado === 'parcial') {
          acumulado.parciales++
        }
      })
      return acumulado
    },
    /**
     * El `resumen` del backend normalizado para la plantilla: SIEMPRE devuelve los dos bloques
     * (`cobrado` y `falta_cobrar`) con todas sus claves, y cada valor es un número o null. Así la
     * plantilla nunca lee una propiedad de algo indefinido, ni con la API vieja (`resumen` null),
     * ni con una respuesta a medias. Un null significa «no lo sé» y la tarjeta lo muestra como «—».
     * @returns {{
     *   mes_referencia: (string|null),
     *   cobrado: {del_mes: (number|null), de_anteriores: (number|null), total: (number|null), clientes_de_anteriores: (number|null)},
     *   falta_cobrar: {del_mes: (number|null), de_anteriores: (number|null), total: (number|null), clientes_del_mes: (number|null), clientes_de_anteriores: (number|null), meses_de_anteriores: (number|null), sin_monto: (number|null)}
     * }}
     */
    resumen_vista() {
      const self = this
      const resumen = this.resumen && typeof this.resumen === 'object' ? this.resumen : {}
      const cobrado = resumen.cobrado && typeof resumen.cobrado === 'object' ? resumen.cobrado : {}
      const falta = resumen.falta_cobrar && typeof resumen.falta_cobrar === 'object' ? resumen.falta_cobrar : {}
      return {
        mes_referencia: resumen.mes_referencia ? String(resumen.mes_referencia) : null,
        cobrado: {
          del_mes: self.numero_o_null(cobrado.del_mes),
          de_anteriores: self.numero_o_null(cobrado.de_anteriores),
          total: self.numero_o_null(cobrado.total),
          clientes_de_anteriores: self.numero_o_null(cobrado.clientes_de_anteriores),
        },
        falta_cobrar: {
          del_mes: self.numero_o_null(falta.del_mes),
          de_anteriores: self.numero_o_null(falta.de_anteriores),
          total: self.numero_o_null(falta.total),
          clientes_del_mes: self.numero_o_null(falta.clientes_del_mes),
          clientes_de_anteriores: self.numero_o_null(falta.clientes_de_anteriores),
          meses_de_anteriores: self.numero_o_null(falta.meses_de_anteriores),
          sin_monto: self.numero_o_null(falta.sin_monto),
        },
      }
    },
    /**
     * El mes que rotula las tarjetas de plata. Si el backend mandó `resumen`, manda SU mes de
     * referencia: los montos y el rótulo salen de la misma respuesta y nunca se contradicen, ni
     * siquiera en el instante entre tocar la tira de meses y que llegue la recarga. Sin `resumen`
     * (API vieja o primera carga) se usa el mes de referencia local.
     * @returns {string} `YYYY-MM`
     */
    mes_rotulo() {
      return this.resumen_vista.mes_referencia || this.mes_referencia
    },
    /**
     * Lo cobrado que corresponde al mes de referencia. Con `resumen` es `cobrado.del_mes` del
     * backend; sin él (API vieja) cae al cálculo local de siempre (`cifras.cobrado`, la suma del
     * monto pagado de la celda del mes), que es exactamente la misma definición.
     * @returns {number}
     */
    cobrado_del_mes() {
      const del_mes = this.resumen_vista.cobrado.del_mes
      return del_mes === null ? this.cifras.cobrado : del_mes
    },
  },
  mounted() {
    this.cargar_preferencias()
  },
  beforeUnmount() {
    /* Si hay un guardado pendiente al irse de la pantalla, se manda ya: si no, la preferencia
       del último click se pierde. */
    if (this.timer_preferencias) {
      clearTimeout(this.timer_preferencias)
      this.timer_preferencias = null
      this.guardar_preferencias()
    }
  },
  methods: {
    etiqueta_corta,
    etiqueta_larga,
    formatear_fecha,
    texto_hace_meses,
    format_plata,
    formatear_cotizacion,
    texto_origen,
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
     * Primera línea de las observaciones, para la nota debajo del nombre (el resto va al title).
     * @param {string} texto
     * @returns {string}
     */
    primera_linea(texto) {
      return String(texto || '').split('\n')[0]
    },
    /**
     * Convierte un valor del `resumen` en número, o null si no hay un número usable (clave
     * ausente, null, texto vacío o algo que no se puede leer como número). Distingue «no vino»
     * de «cero», que son cosas distintas: un cero es un dato; un null es «mostrar —».
     * @param {*} valor
     * @returns {number|null}
     */
    numero_o_null(valor) {
      if (valor === null || valor === undefined || valor === '') {
        return null
      }
      const numero = Number(valor)
      return Number.isFinite(numero) ? numero : null
    },
    /**
     * Monto en pesos para una tarjeta, o «—» si el valor no está disponible (null).
     * @param {number|null} valor
     * @returns {string}
     */
    plata_o_guion(valor) {
      return valor === null || valor === undefined ? '—' : format_plata(valor)
    },
    /**
     * Cantidad con su unidad en singular o plural: `1 cliente`, `3 clientes`.
     * @param {number} cantidad
     * @param {string} singular
     * @param {string} plural
     * @returns {string}
     */
    texto_cantidad(cantidad, singular, plural) {
      return cantidad + ' ' + (cantidad === 1 ? singular : plural)
    },
    /**
     * Apertura del total cobrado: cuánto de lo que entró en el mes era de meses anteriores y de
     * cuántos clientes. Se llama solo cuando `cobrado.de_anteriores` está disponible.
     * @param {{de_anteriores: number, clientes_de_anteriores: (number|null)}} cobrado bloque `cobrado` de `resumen_vista`
     * @returns {string}
     */
    detalle_cobrado_anteriores(cobrado) {
      if (!(cobrado.de_anteriores > 0)) {
        return 'sin cobros de meses anteriores'
      }
      const clientes = cobrado.clientes_de_anteriores
      return 'incluye ' + format_plata(cobrado.de_anteriores) + ' cobrados de meses anteriores' +
        (clientes ? ' · ' + this.texto_cantidad(clientes, 'cliente', 'clientes') : '')
    },
    /**
     * Subtítulo de la fila «Deudas anteriores» de la tarjeta Falta cobrar: de cuántos meses y de
     * cuántos clientes es la deuda. Texto vacío si el backend no mandó esos conteos (API vieja).
     * @param {{meses_de_anteriores: (number|null), clientes_de_anteriores: (number|null)}} falta bloque `falta_cobrar` de `resumen_vista`
     * @returns {string}
     */
    detalle_deuda_anterior(falta) {
      if (falta.meses_de_anteriores === null || falta.clientes_de_anteriores === null) {
        return ''
      }
      if (falta.meses_de_anteriores === 0) {
        return 'sin deudas'
      }
      return this.texto_cantidad(falta.meses_de_anteriores, 'mes', 'meses') + ' de ' +
        this.texto_cantidad(falta.clientes_de_anteriores, 'cliente', 'clientes')
    },
    /**
     * Subtítulo de la fila «Del mes» de la tarjeta Falta cobrar: cuántos clientes deben el mes de
     * referencia. Texto vacío si el backend no mandó el conteo (API vieja).
     * @param {{clientes_del_mes: (number|null)}} falta bloque `falta_cobrar` de `resumen_vista`
     * @returns {string}
     */
    detalle_deuda_del_mes(falta) {
      if (falta.clientes_del_mes === null) {
        return ''
      }
      if (falta.clientes_del_mes === 0) {
        return 'sin deudas'
      }
      return this.texto_cantidad(falta.clientes_del_mes, 'cliente', 'clientes')
    },
    /**
     * Aviso de la tarjeta Falta cobrar cuando hay meses que se deben pero no se pueden valuar
     * porque el cliente no tiene precios cargados: esos meses NO están en el total, que por eso
     * es un piso y no la cifra exacta.
     * @param {number} cantidad meses sin monto (> 0)
     * @returns {string}
     */
    texto_sin_monto(cantidad) {
      if (cantidad === 1) {
        return 'Hay 1 mes de un cliente sin precio cargado que no está sumado: el total es un piso.'
      }
      return 'Hay ' + cantidad + ' meses de clientes sin precio cargado que no están sumados: el total es un piso.'
    },
    /**
     * `estado_de` de un cliente para un mes (o null si el backend no lo mandó).
     * @param {Object} cliente
     * @param {string} mes `YYYY-MM`
     * @returns {Object|null}
     */
    estado_de(cliente, mes) {
      if (!cliente || !cliente.meses) {
        return null
      }
      return cliente.meses[mes] || null
    },
    /**
     * true si el mes está seleccionado.
     * @param {string} mes
     * @returns {boolean}
     */
    esta_seleccionado(mes) {
      return this.meses_seleccionados.indexOf(mes) !== -1
    },
    /**
     * Alterna un mes de la tira. Nunca deja la selección vacía: sin mes de referencia la tabla
     * no tiene sentido. Después programa el guardado y la recarga.
     * @param {string} mes
     */
    /**
     * Un comprobante fiscal es irreversible: no se ofrece para un mes anterior al inicio del
     * cliente ni para uno que todavía no llegó (la tira muestra tres meses hacia adelante).
     * @param {Object} cliente
     * @returns {boolean}
     */
    puede_facturar(cliente) {
      const estado = this.estado_de(cliente, this.mes_referencia).estado
      return estado !== 'futuro' && estado !== 'no_aplica'
    },
    /**
     * Título del botón «Emitir factura» según por qué está o no disponible.
     * @param {Object} cliente
     * @returns {string}
     */
    titulo_emitir(cliente) {
      if (!this.puede_facturar(cliente)) {
        return 'No se factura un mes que no aplica o todavía no llegó'
      }
      if (this.falta_cotizacion_ia(cliente)) {
        return 'No se puede facturar: falta la cotización del dólar del paquete de IA'
      }
      return 'Emitir factura del mes de referencia'
    },
    /**
     * true si el cliente tiene el paquete de IA elegible pero sin cotización: la API rechazaría la
     * factura, así que el botón se deshabilita con el motivo en vez de dejar probar y fallar.
     * @param {Object} cliente
     * @returns {boolean}
     */
    falta_cotizacion_ia(cliente) {
      const desglose = this.desglose_de(cliente)
      return !!desglose && desglose.sin_cotizacion
    },
    /**
     * Desglose del paquete de IA de una fila (segunda línea del total mensual) o null.
     * @param {Object} cliente
     * @returns {{texto: string, sin_cotizacion: boolean}|null}
     */
    desglose_de(cliente) {
      return desglose_paquete(cliente.paquete_ia, format_plata)
    },
    /**
     * Fecha de la cotización para mostrar; si el texto no es una fecha válida se muestra tal cual.
     * @param {string} valor
     * @returns {string}
     */
    formatear_fecha_hora(valor) {
      const fecha = new Date(valor)
      if (Number.isNaN(fecha.getTime())) {
        return String(valor)
      }
      return fecha.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    },
    /**
     * Abre el campo manual precargado con la cotización vigente y le da el foco.
     */
    abrir_edicion_cotizacion() {
      const self = this
      const valor = this.cotizacion_ia.valor
      this.cotizacion_texto = valor !== null ? String(valor).replace('.', ',') : ''
      this.cotizacion_error = ''
      this.cotizacion_editando = true
      this.$nextTick(function () {
        if (self.$refs.cotizacion_input) {
          self.$refs.cotizacion_input.focus()
        }
      })
    },
    /**
     * Cierra el campo manual sin guardar.
     */
    cerrar_edicion_cotizacion() {
      this.cotizacion_editando = false
      this.cotizacion_error = ''
    },
    /**
     * PUT cobranzas/cotizacion-ia: guarda el valor manual (validado acá antes de pedir) o, con
     * `automatica`, manda null para volver al promedio de la API. Con éxito toma la cotización que
     * devuelve el backend, cierra el campo y recarga la tabla (cambian los totales). Con fallo deja
     * el campo abierto con lo tipeado y el mensaje del backend, para corregir y reintentar.
     * @param {boolean} automatica true para volver a la cotización automática
     */
    guardar_cotizacion(automatica) {
      const self = this
      if (this.cotizacion_guardando) {
        return
      }
      let valor = null
      if (!automatica) {
        const validacion = validar_cotizacion_manual(this.cotizacion_texto)
        if (!validacion.ok) {
          this.cotizacion_error = validacion.error
          return
        }
        valor = validacion.valor
      }
      this.cotizacion_guardando = true
      this.cotizacion_error = ''
      api
        .put('/cobranzas/cotizacion-ia', { valor: valor }, { silent_error: true })
        .then(function (res) {
          self.cotizacion_guardando = false
          self.cotizacion_ia = normalizar_cotizacion(res.data && res.data.cotizacion_ia)
          self.cotizacion_editando = false
          self.avisar(automatica ? 'Cotización automática restablecida.' : 'Cotización guardada.')
          self.cargar()
        })
        .catch(function (error) {
          self.cotizacion_guardando = false
          self.cotizacion_error = resolve_error_message(error)
        })
    },
    alternar_mes(mes) {
      const indice = this.meses_seleccionados.indexOf(mes)
      if (indice !== -1) {
        if (this.meses_seleccionados.length === 1) {
          return
        }
        this.meses_seleccionados.splice(indice, 1)
      } else {
        // Mismo tope que el backend (422 pasado ese número): se frena acá, con aviso, y no con
        // una tabla tapada por el error.
        if (this.meses_seleccionados.length >= MAXIMO_MESES) {
          this.avisar('Se pueden ver hasta ' + MAXIMO_MESES + ' meses a la vez.', 'warning')
          return
        }
        this.meses_seleccionados.push(mes)
      }
      this.programar_guardado(true)
    },
    /**
     * Cambio de orden: se guarda (con el mismo debounce) pero no hace falta recargar, el orden
     * es local.
     */
    on_orden_change() {
      this.programar_guardado(false)
    },
    /**
     * Debounce de ~400 ms: un solo PUT (y un solo GET si cambiaron los meses) por ráfaga de
     * clicks. La recarga se acumula en una bandera y no en el argumento del último llamado: si
     * en la misma ráfaga se toca un mes y después el orden, la tabla tiene que recargar igual.
     * @param {boolean} recargar si además de guardar hay que volver a pedir la tabla
     */
    programar_guardado(recargar) {
      const self = this
      this.recarga_pendiente = this.recarga_pendiente || !!recargar
      if (this.timer_preferencias) {
        clearTimeout(this.timer_preferencias)
      }
      this.timer_preferencias = setTimeout(function () {
        self.timer_preferencias = null
        const hay_que_recargar = self.recarga_pendiente
        self.recarga_pendiente = false
        self.guardar_preferencias()
        if (hay_que_recargar) {
          self.cargar()
        }
      }, 400)
    },
    /**
     * GET cobranzas/preferencias → meses y orden del admin (con default si no tiene nada
     * guardado), y recién después la tabla. Si falla, se sigue con el default local: la
     * preferencia es una comodidad, no un requisito.
     */
    cargar_preferencias() {
      const self = this
      api
        .get('/cobranzas/preferencias', { silent_error: true })
        .then(function (res) {
          const data = res.data || {}
          if (Array.isArray(data.meses) && data.meses.length) {
            self.meses_seleccionados = data.meses.slice()
          }
          if (data.orden) {
            self.orden = String(data.orden)
          }
        })
        .catch(function () {
          /* Sin preferencias: mes corriente y orden de carga, que ya son los defaults. */
        })
        .then(function () {
          self.cargar()
        })
    },
    /**
     * PUT cobranzas/preferencias. Si falla se avisa en amarillo y la tabla sigue: lo que se ve
     * es correcto, lo único que no pasa es que se recuerde para la próxima.
     */
    guardar_preferencias() {
      const self = this
      api
        .put('/cobranzas/preferencias', {
          meses: self.meses_seleccionados.slice().sort(),
          orden: self.orden,
        }, { silent_error: true })
        .catch(function () {
          self.avisar('No se pudo guardar la selección de meses; la tabla sigue igual.', 'warning')
        })
    },
    /**
     * GET cobranzas/mensualidades?meses=… → la tabla entera, más el `resumen` (cobrado y falta
     * cobrar del mes de referencia) que alimenta las dos tarjetas de plata.
     */
    cargar() {
      const self = this
      /* Dos cargas pueden solaparse (el debounce de la tira y la recarga al cerrar el modal) y
         llegar en orden invertido: solo la última pedida escribe en pantalla. */
      const secuencia = ++self.secuencia_carga
      self.loading = true
      self.load_error = null
      api
        .get('/cobranzas/mensualidades', {
          params: { meses: self.meses_seleccionados.slice().sort().join(',') },
          silent_error: true,
        })
        .then(function (res) {
          if (secuencia !== self.secuencia_carga) {
            return
          }
          const data = res.data || {}
          self.clientes = Array.isArray(data.clientes) ? data.clientes : []
          /* El resumen se asigna junto con las filas y dentro del chequeo de secuencia de arriba:
             así una respuesta vieja que llega tarde no pisa los montos de la nueva. Con una API
             anterior a esta clave no viene, y queda en null (las tarjetas lo manejan). */
          self.resumen = data.resumen || null
          self.cotizacion_ia = normalizar_cotizacion(data.cotizacion_ia)
          if (data.rango) {
            self.rango = { desde: data.rango.desde || '', hasta: data.rango.hasta || '' }
          }
          if (data.mes_corriente) {
            self.mes_corriente_actual = String(data.mes_corriente)
          }
          self.loading = false
          self.cargado_alguna_vez = true
          self.enfocar_mes_referencia()
        })
        .catch(function (error) {
          if (secuencia !== self.secuencia_carga) {
            return
          }
          self.load_error = resolve_error_message(error)
          self.loading = false
        })
    },
    /**
     * Lleva la tira hasta el mes de referencia: con la planilla importada arranca en ago-2025 y
     * en teléfono entran seis botones, así que el mes corriente quedaba fuera de vista en cada
     * carga.
     * @returns {void}
     */
    enfocar_mes_referencia() {
      const self = this
      this.$nextTick(function () {
        const boton = self.$el && self.$el.querySelector ? self.$el.querySelector('.cobranzas-meses__btn--referencia') : null
        if (boton && typeof boton.scrollIntoView === 'function') {
          boton.scrollIntoView({ inline: 'center', block: 'nearest' })
        }
      })
    },
    /**
     * Rango numérico de una fila para el orden elegido, según el estado del mes de referencia.
     *  - `sin_pago`: facturado 0, parcial 1, pendiente 2, pagado 3, sin_cargo 4, resto 5.
     *  - `sin_factura`: pendiente 0, parcial 1, facturado 2, pagado 3, sin_cargo 4, resto 5.
     *  - `carga`: todos iguales (queda el id).
     * @param {Object} cliente
     * @returns {number}
     */
    rango_de_orden(cliente) {
      if (this.orden === 'carga') {
        return 0
      }
      const estado = this.estado_de(cliente, this.mes_referencia)
      const clave = estado ? estado.estado : null
      const tabla = this.orden === 'sin_pago'
        ? { facturado: 0, parcial: 1, pendiente: 2, pagado: 3, sin_cargo: 4 }
        : { pendiente: 0, parcial: 1, facturado: 2, pagado: 3, sin_cargo: 4 }
      return clave in tabla ? tabla[clave] : 5
    },
    /**
     * Color de la fila según el mes de referencia.
     * @param {Object} cliente
     * @returns {string}
     */
    clase_fila(cliente) {
      const estado = this.estado_de(cliente, this.mes_referencia)
      const clave = estado ? estado.estado : null
      if (clave === 'pagado') {
        return 'table-success'
      }
      if (clave === 'facturado' || clave === 'parcial') {
        return 'table-warning'
      }
      if (clave === 'pendiente') {
        return 'table-danger'
      }
      return ''
    },
    /**
     * true si hay una acción corriendo para ese cliente (deshabilita sus tres botones).
     * @param {Object} cliente
     * @returns {boolean}
     */
    hay_accion_en_curso(cliente) {
      return !!this.accion_en_curso[cliente.id]
    },
    /**
     * Marca o limpia la acción en curso de un cliente (reasignando el objeto para la reactividad).
     * @param {Object} cliente
     * @param {string|null} accion
     */
    marcar_accion(cliente, accion) {
      const copia = Object.assign({}, this.accion_en_curso)
      if (accion) {
        copia[cliente.id] = accion
      } else {
        delete copia[cliente.id]
      }
      this.accion_en_curso = copia
    },
    /**
     * Objeto mínimo del cliente para los modales: `{id, name, company_name}`.
     * @param {Object} cliente fila de la tabla
     * @returns {Object}
     */
    cliente_para_modal(cliente) {
      return { id: cliente.id, name: cliente.name, company_name: cliente.company_name }
    },
    /**
     * Click en la fila: abre el modal del cliente en Mensualidad.
     * @param {Object} cliente
     */
    abrir_cliente(cliente) {
      this.modal_cliente = { show: true, cliente: this.cliente_para_modal(cliente) }
    },
    /**
     * Se cerró el modal del cliente: se recarga la tabla, adentro pudo cambiar cualquier cosa.
     */
    on_modal_cliente_cerrado() {
      this.modal_cliente.show = false
      this.cargar()
      this.refrescar_tarjeta_pagos()
    },
    /**
     * Recarga la tarjeta de pagos registrados por el agente (si ya está montada).
     */
    refrescar_tarjeta_pagos() {
      const tarjeta = this.$refs.pagos_por_revisar
      if (tarjeta && typeof tarjeta.cargar === 'function') {
        tarjeta.cargar()
      }
    },
    /**
     * Fila de la tabla para un cliente de la tarjeta (tiene los datos fiscales que usa el confirm);
     * si no está cargada (otro filtro o búsqueda) se arma uno mínimo con lo que manda la tarjeta.
     * @param {{id: number|null, nombre: string}} cliente
     * @returns {Object|null} null si la tarjeta no trae id de cliente
     */
    cliente_de_tarjeta(cliente) {
      if (!cliente || !cliente.id) {
        return null
      }
      const fila = this.clientes.find(function (c) { return c.id === cliente.id })
      return fila || { id: cliente.id, nombre: cliente.nombre, name: cliente.nombre, company_name: null }
    },
    /**
     * La tarjeta pidió abrir la ficha del cliente de un pago.
     * @param {{id: number|null, nombre: string}} cliente
     */
    on_abrir_cliente_de_pago(cliente) {
      const fila = this.cliente_de_tarjeta(cliente)
      if (fila) {
        this.abrir_cliente(fila)
      }
    },
    /**
     * La tarjeta pidió facturar un pago: se emite el período DEL PAGO, no el mes de referencia.
     * @param {Object} pago
     */
    on_emitir_factura_de_pago(pago) {
      const cliente = this.cliente_de_tarjeta({
        id: (pago.cliente && pago.cliente.id) || pago.client_id,
        nombre: pago.cliente && (pago.cliente.nombre || pago.cliente.company_name || pago.cliente.name),
      })
      if (!cliente || !pago.periodo) {
        this.avisar('No se puede facturar: falta el cliente o el período del pago.', 'danger')
        return
      }
      this.emitir_factura(cliente, pago.periodo)
    },
    /**
     * Emitir la Factura C del mes de referencia (POST client/{id}/emitir-factura). Confirmación
     * obligatoria: es un comprobante fiscal real e irreversible.
     * @param {Object} cliente
     * @param {string} [periodo] período a facturar (AAAA-MM); por defecto el mes de referencia
     */
    emitir_factura(cliente, periodo) {
      const self = this
      // Período efectivo: el del pago si viene de la tarjeta, si no el mes de referencia de la vista.
      const periodo_a_facturar = periodo || this.mes_referencia
      if (this.hay_accion_en_curso(cliente)) {
        return
      }
      // 🔴 Sin monto en el confirm() (hallazgo del chequeo independiente, 18/9/2026): el backend
      // sincroniza empleados ANTES de facturar (punto E del plan), así que el total que termina
      // facturado puede no coincidir con lo que admin tiene cargado en este momento, si cambió
      // la cantidad de empleados desde la última sincronización. Prometerle acá un número que
      // después no coincide es peor que no prometer ninguno — es un comprobante fiscal
      // irreversible; el monto real se muestra recién en el toast de éxito, con `importe_total`.
      const confirmado = window.confirm(
        '¿Emitir la factura de la mensualidad de ' + (cliente.nombre || 'este cliente') +
        ' (' + etiqueta_larga(periodo_a_facturar) + ')' +
        // Con el flag guardado la factura sale sin CUIT; una API vieja no manda la clave (= false).
        (cliente.facturar_consumidor_final ? ' a Consumidor final (sin CUIT)' : '') + '? ' +
        'El total se recalcula con los empleados actualizados del cliente' +
        (cliente.paquete_ia ? ' y, si el paquete de IA sigue activo, con su cargo a la cotización vigente' : '') +
        ' antes de facturar; el importe definitivo se informa al emitir. ' +
        'Genera un comprobante fiscal real e irreversible.'
      )
      if (!confirmado) {
        return
      }
      self.marcar_accion(cliente, 'factura')
      api
        .post('/client/' + cliente.id + '/emitir-factura', { periodo: periodo_a_facturar }, { silent_error: true })
        .then(function (res) {
          const data = res.data || {}
          self.marcar_accion(cliente, null)
          if (data.ok) {
            // La tarjeta de pagos del agente deja de mostrar «falta facturar» de este pago.
            self.refrescar_tarjeta_pagos()
            // `importe_total` es lo que efectivamente facturó AFIP (ya con los empleados
            // sincronizados): acá sí es un hecho consumado, a diferencia del monto que se sacó
            // del confirm() de arriba.
            self.avisar(data.ya_facturado
              ? etiqueta_larga(periodo_a_facturar) + ' de ' + cliente.nombre + ' ya estaba facturado.'
              : 'Factura emitida a ' + cliente.nombre + ' por ' + format_plata(data.importe_total) + ' (CAE ' + data.cae + ').')
          } else {
            self.avisar(data.error_message || 'No se pudo emitir la factura.', 'danger')
          }
          self.cargar()
        })
        .catch(function (error) {
          self.marcar_accion(cliente, null)
          const data = error && error.response && error.response.data
          self.avisar((data && data.error_message) || resolve_error_message(error), 'danger')
        })
    },
    /**
     * Abre el modal de registrar pago para el mes de referencia, con el esperado del mes (o el
     * total de la mensualidad si el mes no tiene fila).
     * @param {Object} cliente
     */
    abrir_registrar_pago(cliente) {
      const estado = this.estado_de(cliente, this.mes_referencia)
      // Sin cotización y con paquete de IA elegible el total de la fila es solo la base: no se precarga.
      const esperado = monto_esperado_para_pago(estado, cliente)
      this.modal_pago = {
        show: true,
        cliente: this.cliente_para_modal(cliente),
        periodo: this.mes_referencia,
        monto_esperado: esperado,
      }
    },
    /**
     * El modal registró el pago: se recarga la tabla (cambian la fila y las cifras).
     */
    on_pago_guardado() {
      this.cargar()
    },
    /**
     * Traer la cantidad de empleados del sistema del cliente
     * (POST client/{id}/mensualidad/sincronizar-empleados). El backend contesta 200 siempre y
     * dice si el cliente lo soporta.
     * @param {Object} cliente
     */
    traer_empleados(cliente) {
      const self = this
      if (this.hay_accion_en_curso(cliente)) {
        return
      }
      self.marcar_accion(cliente, 'empleados')
      api
        .post('/client/' + cliente.id + '/mensualidad/sincronizar-empleados', {}, { silent_error: true })
        .then(function (res) {
          const data = res.data || {}
          self.marcar_accion(cliente, null)
          if (!data.soportado) {
            self.avisar(data.error || (cliente.nombre + ' todavía no soporta la sincronización.'), 'warning')
            return
          }
          self.avisar(
            'Empleados actualizados para ' + cliente.nombre + ': ' + data.cantidad_empleados +
            '. El total mensual se actualiza en la tabla.'
          )
          self.cargar()
        })
        .catch(function (error) {
          self.marcar_accion(cliente, null)
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
    /**
     * La factura del mes de referencia de este cliente, o null si todavía no se facturó (o el
     * backend no mandó estado para ese mes). Fuente única para habilitar "Enviar WhatsApp" y para
     * sacar el `invoiceId` al clickearlo: así el botón y la acción nunca se desincronizan sobre
     * qué factura están mirando.
     * @param {Object} cliente
     * @returns {Object|null} `{id, cbte_numero, punto_venta, cae}` o null
     */
    factura_de_referencia(cliente) {
      const estado = this.estado_de(cliente, this.mes_referencia)
      return estado && estado.factura ? estado.factura : null
    },
    /**
     * "Enviar WhatsApp" de la factura del mes de referencia (pedido 10). A diferencia de "Ver PDF"
     * (que usa un token de un solo uso, `pdf-access-token` + `pdf-view`), acá se pide un link
     * PÚBLICO Y DURABLE (`link-whatsapp` + `pdf-publico`): se puede reabrir después, desde
     * cualquier dispositivo — es justo lo que hace falta para mandarlo por WhatsApp, donde el
     * cliente lo abre más tarde y no en el momento del click.
     *
     * 🔴 El teléfono NO se normaliza acá (hallazgo del chequeo independiente, 18/9/2026): el
     * `.replace(/\D/g, '')` que usa `build_whatsapp_href()` de CloserLeadCard.vue asume que el
     * teléfono ya viene con el +54 9 adelante, y `clients.phone` no lo garantiza. El backend
     * manda `cliente.phone_whatsapp` YA normalizado con el normalizador canónico del proyecto
     * (o `null` si no pudo); acá se lee tal cual, sin tocarlo.
     * @param {Object} cliente
     */
    enviar_por_whatsapp(cliente) {
      const self = this
      if (this.hay_accion_en_curso(cliente)) {
        return
      }
      const factura = this.factura_de_referencia(cliente)
      if (!factura) {
        return
      }
      const digitos = cliente.phone_whatsapp
      if (!digitos) {
        // `phone_whatsapp` en null es "no hay a quién escribirle" desde la perspectiva del
        // operador, sea porque el cliente no tiene teléfono cargado o porque el backend no pudo
        // normalizarlo — mismo aviso para los dos casos, la causa técnica no le sirve a Lucas acá.
        self.avisar('Este cliente no tiene teléfono cargado.', 'warning')
        return
      }
      self.marcar_accion(cliente, 'whatsapp')
      api
        .post('/client/' + cliente.id + '/factura/' + factura.id + '/link-whatsapp', {}, { silent_error: true })
        .then(function (res) {
          self.marcar_accion(cliente, null)
          const token = res.data && res.data.token
          if (!token) {
            self.avisar('No se pudo generar el link de la factura.', 'danger')
            return
          }
          // Ruta pública registrada fuera del grupo `admin` (sin Sanctum), igual criterio que
          // `pdf-view` en MensualidadTab.vue: se arma con `admin_api_origin()` porque no vive
          // bajo el prefijo /api/admin del cliente axios compartido.
          const url_pdf =
            admin_api_origin() +
            '/api/client/' + cliente.id +
            '/factura/' + factura.id +
            '/pdf-publico/' + token
          const mensaje = 'Hola, te acercamos la factura del mes de ' + etiqueta_larga(self.mes_referencia) + ': ' + url_pdf
          window.open('https://wa.me/' + digitos + '?text=' + encodeURIComponent(mensaje), '_blank')
        })
        .catch(function (error) {
          self.marcar_accion(cliente, null)
          self.avisar(resolve_error_message(error), 'danger')
        })
    },
  },
}
</script>

<style scoped>
/* 🔴 Los `.row` de Bootstrap traen margen horizontal negativo (-.5rem por lado con `g-3`); adentro
   de un contenedor sin padding horizontal la fila se sale 8px por la derecha (medido en Tokens).
   Se le devuelve al contenedor el padding que el gutter espera. */
.cobranzas-vista {
  padding-left: 0.5rem;
  padding-right: 0.5rem;
}

/* Cotización del paquete de IA: tarjeta compacta, una línea en escritorio y apilada en teléfono. */
.cobranzas-cotizacion {
  border: 1px solid var(--bs-border-color);
  border-radius: 0.5rem;
  background: var(--bs-tertiary-bg);
  padding: 0.5rem 0.75rem;
}

/* Tira de meses: una sola línea con scroll horizontal cuando no entran (en teléfono, siempre).
   Nunca se achica la tipografía para que entren: se desplaza, igual que la serie de Tokens. */
.cobranzas-meses {
  display: flex;
  flex-wrap: nowrap;
  gap: 0.25rem;
  overflow-x: auto;
  padding-bottom: 0.5rem;
  scrollbar-width: thin;
}

.cobranzas-meses__btn {
  flex: 0 0 auto;
  position: relative;
  white-space: nowrap;
  min-width: 3.5rem;
}

/* El mes de referencia lleva un punto debajo; el corriente, un borde apenas más marcado. */
.cobranzas-meses__btn--referencia::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 3px;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 50%;
  background: currentColor;
}

.cobranzas-meses__btn--actual:not(.btn-dark) {
  border-color: #6c757d;
  color: #212529;
}

/* Contraste de las tarjetas (pedido 1, 18/9/2026): cada una toma el color semántico que ya usa
   el resto del módulo para ese mismo concepto (filas de la tabla, EstadoMensualidadBadge) — las
   variables `subtle` de Bootstrap 5.3 en vez de hex propios, para consistencia gratis con el
   resto del admin y con los mismos badges de este módulo. */
.cobranzas-cifra {
  border-radius: 0.75rem;
  border: 1px solid transparent;
}

.cobranzas-cifra--success {
  background-color: var(--bs-success-bg-subtle);
  border-color: var(--bs-success-border-subtle);
}

.cobranzas-cifra--danger {
  background-color: var(--bs-danger-bg-subtle);
  border-color: var(--bs-danger-border-subtle);
}

.cobranzas-cifra--warning {
  background-color: var(--bs-warning-bg-subtle);
  border-color: var(--bs-warning-border-subtle);
}

.cobranzas-cifra__rotulo {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #6c757d;
}

.cobranzas-cifra__valor {
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.cobranzas-cifra__pie {
  font-size: 0.75rem;
  color: #6c757d;
  margin-top: 0.25rem;
}

/* Tarjetas «Cobrado» y «Falta cobrar» (16/10/2026): llevan más de un dato, así que tienen un
   segundo nivel de texto y un bloque separado por una línea fina del color de la tarjeta. Todo
   reusa la paleta `subtle` de arriba; no hay colores nuevos. */

/* Título chico de un número dentro de la tarjeta («Correspondiente al mes», «Total, con meses
   anteriores»): más suave que el rótulo en mayúsculas de arriba, para que el número sea lo que manda. */
.cobranzas-cifra__subrotulo {
  font-size: 0.75rem;
  color: #6c757d;
}

/* Bloque secundario de la tarjeta (el segundo número, o el desglose): arranca con una línea fina
   del color de borde de la tarjeta, así se lee como una segunda parte del mismo dato. */
.cobranzas-cifra__bloque {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid transparent;
}

.cobranzas-cifra__bloque--success {
  border-top-color: var(--bs-success-border-subtle);
}

.cobranzas-cifra__bloque--danger {
  border-top-color: var(--bs-danger-border-subtle);
}

/* Fila del desglose de «Falta cobrar»: el texto a la izquierda (puede partirse en dos renglones
   si la tarjeta es angosta) y el monto a la derecha, que nunca se corta ni se parte. El
   `min-width: 0` deja que el texto se achique en vez de empujar el monto fuera de la tarjeta. */
.cobranzas-cifra__fila {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
}

.cobranzas-cifra__fila + .cobranzas-cifra__fila {
  margin-top: 0.5rem;
}

.cobranzas-cifra__fila-texto {
  flex: 1 1 auto;
  min-width: 0;
}

.cobranzas-cifra__fila-rotulo {
  font-size: 0.875rem;
  font-weight: 500;
}

.cobranzas-cifra__fila-monto {
  flex: 0 0 auto;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}

/* Celda que junta Pendientes y Facturadas sin pago: las dos tarjetas se reparten el espacio por
   partes iguales (`flex: 1 1 0`), tanto lado a lado como apiladas, y el `min-width: 0` deja que
   la de la derecha se achique en teléfono en vez de ensanchar la página. */
.cobranzas-cifras-chicas > .cobranzas-cifra {
  flex: 1 1 0;
  min-width: 0;
}

/* Aviso de «hay meses sin precio cargado que no están sumados». */
.cobranzas-cifra__aviso {
  font-size: 0.75rem;
  margin-top: 0.75rem;
}

.cobranzas-tabla-wrap {
  border: 1px solid #ededf0;
  border-radius: 0.75rem;
  /* 🔴 Hallazgo del chequeo independiente (18/9/2026): `.table-responsive` de Bootstrap ya trae
     `overflow-x: auto`, pero se declara también acá, explícito, para no depender del orden de
     carga entre este `<style scoped>` y el CSS global de Bootstrap. `overflow-y: hidden` es el
     que recorta las esquinas redondeadas de la tabla (antes lo hacía `overflow: hidden` en
     `.table`, ver `.cobranzas-tabla` más abajo) — tiene que ser DOS declaraciones separadas: un
     `overflow: hidden` acá (shorthand) pisaría el `overflow-x: auto` y mataría el scroll
     horizontal entero. */
  overflow-x: auto;
  overflow-y: hidden;
}

/* 🔴 Cancela el `overflow: hidden` global de `.table` (`_app.sass`, TODAS las tablas del admin)
   para ESTA tabla puntual. Con ese `overflow: hidden` puesto, la propia `<table>` queda como un
   scrollport intermedio que nunca scrollea (el que scrollea es `.cobranzas-tabla-wrap`, de
   arriba) — y un ancestro con `overflow` distinto de `visible` que no sea el contenedor que
   scrollea de verdad corta la cadena de `position: sticky` para todo lo de adentro. Por eso
   ninguna columna quedaba fija: no era un problema de `left`/`z-index`, era este `overflow` de
   más. `table-layout: fixed` es la otra mitad del arreglo: con el layout automático que trae una
   tabla por default, el `width` de una columna es apenas una sugerencia que el navegador puede
   ignorar según el contenido — con `fixed`, el `width` del `<th>` de la primera fila manda de
   verdad, así que ahora hace falta declararlo en TODAS las columnas (ver las reglas de abajo),
   no solo en las que quedan fijas: una columna sin `width` se reparte el espacio sobrante de
   forma pareja entre todas las que tampoco lo tengan, que tampoco es lo que se quiere para los
   meses (que sean angostos y parejos, no elásticos según cuántos estén seleccionados). */
.cobranzas-tabla {
  overflow: visible;
  table-layout: fixed;
}

/* Mientras se recarga la tabla no se tapa: se atenúa apenas, para que no salte. */
.cobranzas-tabla-wrap--actualizando {
  opacity: 0.6;
  transition: opacity 0.15s ease-out;
}

/* Headers con más contraste (pedido 2, 18/9/2026): el fondo #444 sale de la regla global
   `.table > thead > tr > th` de _app.sass (no se toca, es de TODO el admin); acá lo que se
   arregla es el gris de bajo contraste que este archivo le pisaba encima con `color`. */
.cobranzas-tabla th {
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #fff;
  font-weight: 600;
  border-bottom-width: 1px;
  white-space: nowrap;
  /* Por encima de cualquier celda fija del body (ver "Columnas fijas" más abajo). Va acá y no en
     una regla `thead th` aparte: un selector con `:nth-child` tiene más especificidad que
     `thead th` y le hubiera ganado a un z-index puesto ahí, aunque viniera después en el
     archivo — con un solo lugar que lo setea, no hay dos reglas peleando por z-index. */
  z-index: 3;
}

.cobranzas-tabla td {
  font-size: 0.875rem;
  /* Ídem: por debajo del header, ver el comentario de arriba. Sin efecto en las celdas que no
     son sticky (z-index no hace nada sin `position` distinto de `static`). */
  z-index: 2;
}

.cobranzas-tabla__fila {
  cursor: pointer;
}

/* La columna del mes de referencia se distingue apenas del resto: es la que manda el color.
   Va por la variable de acento y no por `background-color`: la clase scoped le ganaría al
   fondo de `table-danger`/`table-success` y la celda que decide el color quedaría gris. */
.cobranzas-tabla__ref {
  --bs-table-accent-bg: rgba(0, 0, 0, 0.03);
}

.cobranzas-tabla__nota {
  font-size: 0.7rem;
  color: #8a8a8f;
}

/* ============================================================ */
/* Columnas fijas / scrolleables (pedido 5, 18/9/2026). Las      */
/* cuatro columnas de antes de los meses quedan fijas a la       */
/* izquierda, y Acciones fija a la derecha (va después de los    */
/* meses en el DOM); solo los meses scrollean dentro de          */
/* `.table-responsive`. El fondo NO se pisa a mano: cada celda ya */
/* tiene `background-color: var(--bs-table-bg)` por la regla de  */
/* Bootstrap, y esa variable la setea `table-success`/`-warning`/ */
/* `-danger` puesta en el <tr> (`clase_fila`) — hereda hacia las  */
/* celdas hijas aunque no tengan la clase puesta directamente.    */
/* Con `table-layout: fixed` (ver `.cobranzas-tabla` más arriba)  */
/* el `width` de acá manda de verdad, así que TODAS las columnas  */
/* lo necesitan, no solo las fijas — una sin `width` se reparte   */
/* el espacio sobrante parejo con las demás que tampoco lo        */
/* tengan, y ahí los meses quedarían elásticos según cuántos      */
/* estén seleccionados en vez de angostos y parejos.              */
/* Medidas verificadas contra una reproducción real en Chromium   */
/* (getBoundingClientRect antes/después de scrollear, ver informe */
/* de esta misión): Cliente 200px, Monto mensual 130px, Empleados */
/* 80px, Última act. 160px, cada mes 130px, Acciones 300px (los   */
/* cuatro botones con texto entran de a dos por fila, dos filas). */
/* Monto mensual subió de 110 a 130px (tercera vuelta del chequeo */
/* independiente, 18/9/2026): el header "MONTO MENSUAL" en        */
/* mayúscula mide 116px reales y perdía la última letra contra la */
/* columna de al lado. El `left` de las dos columnas siguientes    */
/* está encadenado a este ancho — se corrigen las dos.             */
/* ============================================================ */
.cobranzas-tabla th:nth-child(1),
.cobranzas-tabla td:nth-child(1) {
  position: sticky;
  left: 0;
  width: 200px;
}

.cobranzas-tabla th:nth-child(2),
.cobranzas-tabla td:nth-child(2) {
  position: sticky;
  left: 200px;
  width: 130px;
}

.cobranzas-tabla th:nth-child(3),
.cobranzas-tabla td:nth-child(3) {
  position: sticky;
  left: 330px;
  width: 80px;
}

.cobranzas-tabla th:nth-child(4),
.cobranzas-tabla td:nth-child(4) {
  position: sticky;
  left: 410px;
  width: 160px;
}

/* Columnas de mes: NO son `:nth-child` (la posición varía según cuántos meses estén
   seleccionados), así que van por esta clase que el template les pone a todas por igual. Sin
   `position: sticky`: son justamente las que sí tienen que scrollear. */
.cobranzas-tabla__mes {
  width: 130px;
}

.cobranzas-tabla th:last-child,
.cobranzas-tabla td:last-child {
  position: sticky;
  right: 0;
  width: 300px;
}

@media (max-width: 1365.98px) {
  /* 🔴 Tercera vuelta del chequeo independiente (18/9/2026): con datos reales sembrados, en
     TABLET (768–1024px) el bloque fijo completo (Cliente + Monto + Empleados + Última act. +
     Acciones ≈ 850px de "presupuesto") no le dejaba aire a NINGÚN mes — a 820px los cinco meses
     sembrados quedaban completamente invisibles, la fila saltaba directo de "Última act." a
     "Acciones". Este bloque (antes acotado a `max-width: 575.98px`, solo teléfono) se probó y
     confirmó funcionando ahí — la solución más simple y más segura, dado que ya van dos vueltas
     de números que no sobrevivieron al navegador real, es ENSANCHARLO para que cubra todo lo que
     no sea escritorio, en vez de inventar un tercer estado intermedio sin probar. El corte queda
     justo debajo de los ≥1366px que este proyecto usa como piso de "escritorio" (regla 17 del
     contexto maestro): así el mismo bloque que ya funciona en 375px pasa a aplicarse también en
     768px y en 1024px, sin ningún ancho nuevo sin verificar en el medio.

     Queda fija SOLO "Cliente" (angosta, con ellipsis) y TODO el resto —Monto, Empleados, Última
     act. y Acciones— vuelve a scrollear junto con los meses, en su mismo ancho de siempre (no
     hace falta tocar `width` en esas: alcanza con soltar el `position`, `table-layout: fixed` ya
     les da un ancho estable). Así queda un mes entero visible por vez en cualquier punto del
     rango, y Acciones se alcanza scrolleando hasta el final. */
  .cobranzas-tabla th:nth-child(2),
  .cobranzas-tabla td:nth-child(2),
  .cobranzas-tabla th:nth-child(3),
  .cobranzas-tabla td:nth-child(3),
  .cobranzas-tabla th:nth-child(4),
  .cobranzas-tabla td:nth-child(4),
  .cobranzas-tabla th:last-child,
  .cobranzas-tabla td:last-child {
    position: static;
  }

  .cobranzas-tabla th:nth-child(1),
  .cobranzas-tabla td:nth-child(1) {
    width: 110px;
  }

  .cobranzas-tabla td:nth-child(1) .fw-semibold {
    display: inline-block;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }
}

/* Botones ícono + texto (pedido 8): ya no son cuadrados de ancho fijo como cuando eran
   ícono-solo, fluyen con el contenido. El contenedor `.cobranzas-acciones` (flex-wrap) evita
   que los cuatro se claven en una sola línea angosta. */
.cobranzas-accion {
  white-space: nowrap;
}

@media (max-width: 575.98px) {
  .cobranzas-acciones {
    flex-direction: column;
    align-items: stretch;
  }
}

@media (max-width: 575.98px) {
  .cobranzas-cifra__valor {
    font-size: 1.25rem;
  }
}
</style>
