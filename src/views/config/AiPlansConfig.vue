<template>
  <div class="container-fluid px-0 py-4" style="max-width: 1080px">
    <!-- Encabezado -->
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
      <div>
        <h2 class="h4 mb-1">Paquetes de IA para el chat</h2>
        <p class="text-muted small mb-0">
          Cada paquete tiene un precio mensual fijo en pesos ($) y un saldo mensual en dólares (US$)
          para el uso de IA. Los topes de tokens por mes y de interacciones por día se le envían al
          sistema del cliente cuando se le asigna el paquete. Un tope vacío significa
          <strong>sin límite</strong>, salvo las búsquedas por código de barras: vacío es el defecto de
          30 por día. Un cliente con una versión anterior ignora el tope de gasto y sigue con el de
          tokens.
        </p>
      </div>
      <button
        v-if="!loading && !load_error"
        type="button"
        class="btn btn-primary"
        @click="abrir_alta"
      >
        Nuevo paquete
      </button>
    </div>

    <!-- Carga inicial -->
    <div v-if="loading" class="text-center py-5">
      <span class="spinner-border text-primary" role="status" aria-hidden="true" />
      <p class="text-muted mt-2">Cargando paquetes…</p>
    </div>

    <!-- Error de carga -->
    <div v-else-if="load_error" class="alert alert-danger">{{ load_error }}</div>

    <template v-else>
      <!-- ============================================================ -->
      <!-- Formulario de alta / edición. Aparece encima de la lista al   -->
      <!-- tocar "Nuevo paquete" o "Editar": sin modal, para no depender  -->
      <!-- del JS de Bootstrap.                                           -->
      <!-- ============================================================ -->
      <div v-if="mostrando_form" class="card mb-4">
        <div class="card-header bg-white">
          <strong>{{ editando_id ? 'Editar paquete' : 'Nuevo paquete' }}</strong>
        </div>
        <div class="card-body">
          <div class="row g-3">
            <!-- Nombre: es lo que ve el dueño en el footer del panel de IA de su empresa. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold">Nombre</label>
              <input
                v-model="form.nombre"
                type="text"
                class="form-control"
                placeholder="Ej: Básico, Intermedio, Pro"
              />
            </div>

            <!-- Mensualidad fija en pesos (misión saldo-mensual-agentes): opcional; si está, manda sobre el precio en USD. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold" for="ai-plan-precio-ars">Mensualidad fija (ARS)</label>
              <div class="input-group">
                <span class="input-group-text">$</span>
                <input
                  id="ai-plan-precio-ars"
                  v-model="form.precio_ars"
                  type="number"
                  min="0"
                  step="0.01"
                  class="form-control"
                  placeholder="Sin mensualidad fija"
                />
              </div>
              <div class="form-text">
                Si la cargás, se cobra este importe y no se usa el dólar. Si la dejás vacía, se cobra el precio en USD a la cotización de Cobranzas.
              </div>
            </div>

            <!-- Precio mensual en dólares. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold">Precio (USD/mes)</label>
              <div class="input-group">
                <span class="input-group-text">US$</span>
                <input
                  v-model="form.precio_usd"
                  type="number"
                  min="0"
                  step="0.01"
                  class="form-control"
                  placeholder="0"
                />
              </div>
            </div>

            <!-- Tope de gasto del mes en dólares (misión plan-ia-por-gasto, 2/11/2026). Vacío o 0 = sin
                 tope de gasto, y el sistema del cliente sigue con el de tokens. Con un valor, manda
                 éste: lo que se limita es la plata, porque un token no cuesta lo mismo en cada modelo. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold" for="ai-plan-tope-gasto">Tope de gasto mensual (USD)</label>
              <div class="input-group">
                <span class="input-group-text">US$</span>
                <input
                  id="ai-plan-tope-gasto"
                  v-model="form.tope_gasto_usd_mensual"
                  type="number"
                  min="0"
                  step="0.01"
                  class="form-control"
                  placeholder="Sin tope"
                />
              </div>
              <div class="form-text small">Si lo cargás, reemplaza al tope de tokens.</div>
            </div>

            <!-- Tope de tokens del mes. Vacío = sin tope (el cliente no corta). -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold">Tope de tokens por mes</label>
              <input
                v-model="form.tope_tokens_mensual"
                type="number"
                min="0"
                step="1"
                class="form-control"
                placeholder="Sin tope"
              />
              <div class="form-text small">Dejalo vacío para no poner límite.</div>
            </div>

            <!-- Tope de interacciones del día. Vacío = sin tope. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold">Tope de interacciones por día</label>
              <input
                v-model="form.tope_interacciones_diarias"
                type="number"
                min="0"
                step="1"
                class="form-control"
                placeholder="Sin tope"
              />
              <div class="form-text small">Dejalo vacío para no poner límite.</div>
            </div>

            <!-- Tope de búsquedas por código de barras (con búsqueda web) por día, por negocio
                 (misión asistente-fotos-barras-y-compras, 24/9/2026). A diferencia de los otros dos
                 topes, vacío NO es "sin límite": cada búsqueda web se paga aparte, así que el sistema
                 del cliente aplica su defecto de 30 por día. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold">Búsquedas por código de barras por día</label>
              <input
                v-model="form.tope_busquedas_web_diarias"
                type="number"
                min="0"
                step="1"
                class="form-control"
                placeholder="30"
              />
              <div class="form-text small">Vacío = 30.</div>
            </div>

            <!-- Orden: define cómo se listan y aparecen en el select del cliente. -->
            <div class="col-md-6">
              <label class="form-label small mb-1 fw-semibold">Orden</label>
              <input
                v-model="form.orden"
                type="number"
                step="1"
                class="form-control"
                placeholder="0"
              />
              <div class="form-text small">Menor número, más arriba en la lista.</div>
            </div>

            <!-- Activo: un paquete inactivo no aparece para elegir en la ficha del cliente. -->
            <div class="col-md-6 d-flex align-items-end">
              <div class="form-check form-switch mb-2">
                <input
                  id="ai-plan-activo"
                  v-model="form.activo"
                  class="form-check-input"
                  type="checkbox"
                />
                <label class="form-check-label fw-semibold" for="ai-plan-activo">
                  {{ form.activo ? 'Activo' : 'Inactivo' }}
                </label>
              </div>
            </div>
          </div>

          <div class="d-flex justify-content-end gap-2 mt-4">
            <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="cerrar_form">
              Cancelar
            </button>
            <button type="button" class="btn btn-primary" :disabled="saving" @click="guardar">
              {{ saving ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Lista vacía -->
      <div v-if="paquetes.length === 0" class="alert alert-warning">
        Todavía no hay ningún paquete de IA cargado. Creá el primero con "Nuevo paquete".
      </div>

      <!-- ============================================================ -->
      <!-- Lista de paquetes.                                            -->
      <!-- ============================================================ -->
      <div v-else class="card">
        <div class="ai-plans-wrap">
          <table class="table table-hover align-middle mb-0 ai-plans-table">
            <thead>
              <!-- Los <wbr> dejan cortar el encabezado después de la barra: con la columna del tope de
                   gasto, a 820px la tabla se pasaba 31px y «Dar de baja» quedaba tapado por el scroll. -->
              <tr>
                <th>Nombre</th>
                <th class="text-end">Precio</th>
                <th class="text-end">Tope gasto/<wbr>mes</th>
                <th class="text-end">Tope tokens/<wbr>mes</th>
                <th class="text-end">Tope interacciones/<wbr>día</th>
                <th class="text-end">Búsquedas código de barras/día</th>
                <th class="text-center">Estado</th>
                <th class="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="paquete in paquetes_ordenados" :key="paquete.id" :class="{ 'text-muted': !paquete.activo }">
                <td class="fw-semibold" data-label="Nombre">{{ paquete.nombre }}</td>
                <td class="text-end ai-plans-importe" data-label="Precio">{{ precio_del_paquete_visible(paquete) }}</td>
                <td class="text-end ai-plans-importe" data-label="Tope gasto/mes">{{ tope_gasto_visible(paquete.tope_gasto_usd_mensual) }}</td>
                <td class="text-end" data-label="Tope tokens/mes">{{ tope_visible(paquete.tope_tokens_mensual) }}</td>
                <td class="text-end" data-label="Tope interacciones/día">{{ tope_visible(paquete.tope_interacciones_diarias) }}</td>
                <td class="text-end" data-label="Búsquedas código de barras/día">{{ tope_busquedas_visible(paquete.tope_busquedas_web_diarias) }}</td>
                <td class="text-center" data-label="Estado">
                  <span class="badge" :class="paquete.activo ? 'bg-success' : 'bg-secondary'">
                    {{ paquete.activo ? 'Activo' : 'Inactivo' }}
                  </span>
                </td>
                <td class="text-end ai-plans-acciones" data-label="Acciones">
                  <div class="btn-group btn-group-sm" role="group">
                    <button type="button" class="btn btn-outline-secondary" @click="abrir_edicion(paquete)">
                      Editar
                    </button>
                    <button
                      type="button"
                      class="btn"
                      :class="paquete.activo ? 'btn-outline-danger' : 'btn-outline-success'"
                      :disabled="cambiando_estado_id === paquete.id"
                      @click="alternar_activo(paquete)"
                    >
                      <span
                        v-if="cambiando_estado_id === paquete.id"
                        class="spinner-border spinner-border-sm me-1"
                        role="status"
                        aria-hidden="true"
                      />
                      {{ paquete.activo ? 'Dar de baja' : 'Reactivar' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- ============================================================ -->
    <!-- Costo por consulta de las búsquedas en internet (Serper),     -->
    <!-- misión serper-cobro-por-negocio. Cada consulta se suma al      -->
    <!-- gasto del mes del paquete del negocio. Con un admin-api viejo  -->
    <!-- (404/405) el bloque no se muestra.                             -->
    <!-- ============================================================ -->
    <div v-if="serper_precio" class="card mt-4">
      <div class="card-header bg-white">
        <strong>Búsquedas en internet (Serper)</strong>
      </div>
      <div class="card-body">
        <div class="row g-3 align-items-end">
          <div class="col-12 col-sm-6 col-md-4">
            <label for="serper-precio-input" class="form-label small mb-1 fw-semibold">Costo por consulta (USD)</label>
            <input
              id="serper-precio-input"
              v-model="serper_precio_input"
              type="number"
              step="0.0001"
              min="0"
              max="1"
              inputmode="decimal"
              class="form-control"
              :class="{ 'is-invalid': serper_precio_error }"
              :disabled="serper_guardando"
              @keyup.enter="guardar_serper_precio"
            />
            <div v-if="serper_precio_error" class="invalid-feedback d-block">{{ serper_precio_error }}</div>
          </div>
          <div class="col-12 col-sm-6 col-md-auto d-flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-primary"
              :disabled="serper_guardando"
              @click="guardar_serper_precio"
            >
              <span v-if="serper_guardando" class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
              Guardar
            </button>
            <button
              v-if="!serper_precio.es_por_defecto"
              type="button"
              class="btn btn-outline-secondary"
              :disabled="serper_guardando"
              @click="restaurar_serper_precio"
            >
              Volver al valor por defecto
            </button>
          </div>
        </div>
        <p class="text-muted small mb-0 mt-2">
          Por defecto US$ 0,001 (US$ 1 cada 1.000). Cada consulta se suma al gasto del mes del paquete
          del negocio.
        </p>
      </div>
    </div>

    <p class="text-muted small mt-4 mb-0">
      Los paquetes de imágenes de abajo son para los planes que todavía usan el esquema anterior.
    </p>
    <AiImagePlansConfig />
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import AiImagePlansConfig from './AiImagePlansConfig.vue'
import { costo_por_consulta_valido } from '@/components/client/tokens/serper_del_mes'
import { precio_del_paquete_visible } from '@/components/client/tokens/imagenes_del_mes'

/**
 * Configuración de paquetes de IA (planes de suscripción) del admin.
 *
 * CRUD a mano contra el AiPlanController del admin-api (misión foto-sucursal-y-asistente-configurable,
 * 17/9/2026), imitando las otras pantallas de configuración a mano del admin (ComerciocityAfipConfig,
 * DemoMediaConfig) en vez del ResourceView genérico, porque este recurso expone endpoints JSON
 * directos y no pasa por el sistema de `meta` del modelo.
 *
 * Cada paquete define el nombre, el precio en dólares y los dos topes (tokens/mes e
 * interacciones/día) que después se le empujan a la instancia del cliente al asignárselo desde su
 * ficha (solapa Tokens). Un tope vacío/0 significa SIN tope: el sistema del cliente nunca corta.
 *
 * El tercer tope, búsquedas por código de barras por día (24/9/2026), viaja igual pero con otra
 * lectura del vacío/0: ahí es el DEFECTO de 30 que aplica el sistema del cliente, no "sin tope".
 *
 * El cuarto, el tope de gasto mensual en dólares (misión plan-ia-por-gasto, 2/11/2026), se lee como
 * los dos primeros: vacío/0 es SIN tope de gasto. Con un valor, del lado del cliente reemplaza al tope
 * de tokens, que acá se sigue cargando porque conviven hasta que las dos puntas estén desplegadas.
 *
 * Rutas asumidas (el admin-api las construye en paralelo; confirmar contra routes/api.php):
 *   GET    /api/admin/ai-plan        -> lista
 *   POST   /api/admin/ai-plan        -> alta
 *   PUT    /api/admin/ai-plan/{id}   -> edición (y baja lógica: activo=false)
 * La baja es lógica vía `activo` (no se borra la fila), tal como pide el contrato: se resuelve con
 * un PUT que invierte `activo`, sin depender de un DELETE cuya semántica (soft delete vs marca) no
 * está especificada.
 */
export default {
  name: 'ViewAiPlansConfig',
  components: { AiImagePlansConfig },

  data() {
    return {
      /** Paquetes tal como los devuelve el backend. */
      paquetes: [],

      /** true mientras corre el GET inicial. */
      loading: false,

      /** Mensaje de error de la carga inicial (null = sin error). */
      load_error: null,

      /** true mientras se muestra el formulario de alta/edición. */
      mostrando_form: false,

      /** id del paquete en edición, o null cuando el form es un alta. */
      editando_id: null,

      /** true mientras se guarda (POST/PUT). */
      saving: false,

      /** id del paquete cuyo estado activo se está alternando (null = ninguno). */
      cambiando_estado_id: null,

      /**
       * Precio por consulta de Serper tal como lo devuelve GET settings/serper-precio:
       * { usd_por_consulta, por_defecto, es_por_defecto }. null = admin-api viejo (404/405) o todavía
       * sin cargar: el bloque no se muestra.
       */
      serper_precio: null,

      /** Texto del input del costo por consulta. */
      serper_precio_input: '',

      /** Mensaje de validación bajo el input (vacío = sin error). */
      serper_precio_error: '',

      /** true mientras se guarda el costo por consulta. */
      serper_guardando: false,

      /** Campos del formulario de alta/edición. Los topes van como texto: '' = sin tope. */
      form: {
        nombre: '',
        precio_ars: '',
        precio_usd: '',
        tope_gasto_usd_mensual: '',
        tope_tokens_mensual: '',
        tope_interacciones_diarias: '',
        tope_busquedas_web_diarias: '',
        orden: 0,
        activo: true,
      },
    }
  },

  computed: {
    /**
     * Paquetes ordenados por `orden` y, a igualdad, por nombre. El backend probablemente ya los
     * ordena, pero ordenar acá también deja la lista estable tras una baja/reactivación sin
     * recargar en un orden distinto.
     * @returns {Array<Object>}
     */
    paquetes_ordenados() {
      return this.paquetes.slice().sort(function (a, b) {
        const orden_a = Number(a.orden || 0)
        const orden_b = Number(b.orden || 0)
        if (orden_a !== orden_b) {
          return orden_a - orden_b
        }
        return String(a.nombre || '').localeCompare(String(b.nombre || ''))
      })
    },
  },

  mounted() {
    this.cargar()
    this.cargar_serper_precio()
  },

  methods: {
    /**
     * Trae el costo por consulta de Serper (GET settings/serper-precio). Un 404/405 (admin-api viejo)
     * o cualquier otro error deja `serper_precio` en null y el bloque oculto: no es un error de la pantalla.
     * @returns {void}
     */
    cargar_serper_precio() {
      const self = this
      api
        .get('/settings/serper-precio', { silent_error: true })
        .then(function (res) {
          self.aplicar_serper_precio(res.data)
        })
        .catch(function () {
          self.serper_precio = null
        })
    },

    /**
     * Toma la respuesta del contrato `{usd_por_consulta, por_defecto, es_por_defecto}` y carga el input.
     * Una respuesta sin `usd_por_consulta` numérico se trata como "no soportado" (bloque oculto).
     * @param {Object|null} cuerpo
     * @returns {void}
     */
    aplicar_serper_precio(cuerpo) {
      if (!cuerpo || cuerpo.usd_por_consulta === undefined || cuerpo.usd_por_consulta === null) {
        this.serper_precio = null
        return
      }
      this.serper_precio = cuerpo
      this.serper_precio_input = String(cuerpo.usd_por_consulta)
      this.serper_precio_error = ''
    },

    /**
     * Valida el input (0 a 1) y guarda el costo por consulta con PUT settings/serper-precio.
     * @returns {void}
     */
    guardar_serper_precio() {
      if (!costo_por_consulta_valido(this.serper_precio_input)) {
        this.serper_precio_error = 'Cargá un número entre 0 y 1 (por ejemplo 0,001).'
        return
      }
      this.enviar_serper_precio(Number(this.serper_precio_input), 'Costo por consulta guardado.')
    },

    /**
     * Vuelve al valor por defecto: PUT con `usd_por_consulta: null`.
     * @returns {void}
     */
    restaurar_serper_precio() {
      this.enviar_serper_precio(null, 'Costo por consulta restaurado al valor por defecto.')
    },

    /**
     * PUT settings/serper-precio con el valor dado y recarga el bloque con lo que devuelve el servidor.
     * @param {number|null} valor null = volver al valor por defecto.
     * @param {string} mensaje Texto del aviso de éxito.
     * @returns {void}
     */
    enviar_serper_precio(valor, mensaje) {
      const self = this
      self.serper_guardando = true
      self.serper_precio_error = ''
      api
        .put('/settings/serper-precio', { usd_por_consulta: valor }, { silent_error: true })
        .then(function (res) {
          self.serper_guardando = false
          self.aplicar_serper_precio(res.data)
          window.dispatchEvent(new CustomEvent('admin-spa-toast', {
            detail: { message: mensaje, variant: 'success' },
          }))
        })
        .catch(function (error) {
          self.serper_guardando = false
          self.serper_precio_error = resolve_error_message(error)
        })
    },

    /**
     * Trae la lista de paquetes (GET /ai-plan), tolerando varias formas de envoltura de la
     * respuesta (array plano, {data}, {ai_plans}, {planes}).
     * @returns {void}
     */
    cargar() {
      const self = this
      self.loading = true
      self.load_error = null
      api
        .get('/ai-plan', { silent_error: true })
        .then(function (res) {
          self.paquetes = self.extraer_lista(res.data)
          self.loading = false
        })
        .catch(function (error) {
          self.load_error = resolve_error_message(error)
          self.loading = false
        })
    },

    /**
     * Normaliza la lista de paquetes desde el cuerpo de la respuesta, sea cual sea la envoltura
     * que elija el backend.
     * @param {*} cuerpo
     * @returns {Array<Object>}
     */
    extraer_lista(cuerpo) {
      if (Array.isArray(cuerpo)) {
        return cuerpo
      }
      if (cuerpo && Array.isArray(cuerpo.data)) {
        return cuerpo.data
      }
      if (cuerpo && Array.isArray(cuerpo.ai_plans)) {
        return cuerpo.ai_plans
      }
      if (cuerpo && Array.isArray(cuerpo.planes)) {
        return cuerpo.planes
      }
      return []
    },

    /**
     * Abre el formulario en modo alta, con los valores por defecto.
     * @returns {void}
     */
    abrir_alta() {
      this.editando_id = null
      this.form = {
        nombre: '',
        precio_ars: '',
        precio_usd: '',
        tope_gasto_usd_mensual: '',
        tope_tokens_mensual: '',
        tope_interacciones_diarias: '',
        tope_busquedas_web_diarias: '',
        orden: 0,
        activo: true,
      }
      this.mostrando_form = true
    },

    /**
     * Abre el formulario en modo edición, precargado con un paquete.
     * @param {Object} paquete
     * @returns {void}
     */
    abrir_edicion(paquete) {
      this.editando_id = paquete.id
      this.form = {
        nombre: paquete.nombre || '',
        precio_ars: paquete.precio_ars === null || paquete.precio_ars === undefined ? '' : String(paquete.precio_ars),
        precio_usd: paquete.precio_usd === null || paquete.precio_usd === undefined ? '' : String(paquete.precio_usd),
        tope_gasto_usd_mensual: this.tope_a_input(paquete.tope_gasto_usd_mensual),
        tope_tokens_mensual: this.tope_a_input(paquete.tope_tokens_mensual),
        tope_interacciones_diarias: this.tope_a_input(paquete.tope_interacciones_diarias),
        tope_busquedas_web_diarias: this.tope_a_input(paquete.tope_busquedas_web_diarias),
        orden: Number(paquete.orden || 0),
        activo: !!paquete.activo,
      }
      this.mostrando_form = true
    },

    /**
     * Cierra el formulario sin guardar.
     * @returns {void}
     */
    cerrar_form() {
      this.mostrando_form = false
      this.editando_id = null
    },

    /**
     * Convierte un tope del backend a lo que va en el input: null/0 se muestra vacío (sin tope).
     * @param {number|null} valor
     * @returns {string}
     */
    tope_a_input(valor) {
      if (valor === null || valor === undefined || Number(valor) === 0) {
        return ''
      }
      return String(valor)
    },

    /**
     * Convierte un input de tope al valor que viaja al backend: vacío -> null (sin tope).
     * @param {string} valor
     * @returns {number|null}
     */
    tope_a_payload(valor) {
      if (valor === '' || valor === null || valor === undefined) {
        return null
      }
      const numero = Number(valor)
      return isNaN(numero) ? null : numero
    },

    /**
     * Guarda el formulario: POST si es alta, PUT si es edición. Al terminar recarga la lista
     * completa (más simple y consistente que parsear la respuesta del store/update).
     * @returns {void}
     */
    guardar() {
      const self = this
      if (!String(this.form.nombre || '').trim()) {
        window.dispatchEvent(new CustomEvent('admin-spa-toast', {
          detail: { message: 'El nombre del paquete es obligatorio.', variant: 'danger' },
        }))
        return
      }

      const payload = {
        nombre: String(this.form.nombre).trim(),
        precio_ars: this.form.precio_ars === '' || this.form.precio_ars === null ? null : Number(this.form.precio_ars),
        precio_usd: this.form.precio_usd === '' || this.form.precio_usd === null ? 0 : Number(this.form.precio_usd),
        tope_gasto_usd_mensual: this.tope_a_payload(this.form.tope_gasto_usd_mensual),
        tope_tokens_mensual: this.tope_a_payload(this.form.tope_tokens_mensual),
        tope_interacciones_diarias: this.tope_a_payload(this.form.tope_interacciones_diarias),
        tope_busquedas_web_diarias: this.tope_a_payload(this.form.tope_busquedas_web_diarias),
        orden: Number(this.form.orden || 0),
        activo: !!this.form.activo,
      }

      self.saving = true
      const peticion = this.editando_id
        ? api.put('/ai-plan/' + this.editando_id, payload)
        : api.post('/ai-plan', payload)

      peticion
        .then(function () {
          self.saving = false
          self.mostrando_form = false
          self.editando_id = null
          self.cargar()
          window.dispatchEvent(new CustomEvent('admin-spa-toast', {
            detail: { message: 'Paquete guardado.', variant: 'success' },
          }))
        })
        .catch(function (error) {
          self.saving = false
          window.dispatchEvent(new CustomEvent('admin-spa-toast', {
            detail: { message: resolve_error_message(error), variant: 'danger' },
          }))
        })
    },

    /**
     * Baja lógica / reactivación: hace un PUT con el paquete y `activo` invertido, sin borrar la
     * fila (el contrato pide baja lógica vía `activo`). Al terminar recarga la lista.
     * @param {Object} paquete
     * @returns {void}
     */
    alternar_activo(paquete) {
      const self = this
      this.cambiando_estado_id = paquete.id
      const payload = {
        nombre: paquete.nombre,
        precio_ars: paquete.precio_ars === null || paquete.precio_ars === undefined ? null : Number(paquete.precio_ars),
        precio_usd: paquete.precio_usd === null || paquete.precio_usd === undefined ? 0 : Number(paquete.precio_usd),
        tope_gasto_usd_mensual: this.tope_a_payload(this.tope_a_input(paquete.tope_gasto_usd_mensual)),
        tope_tokens_mensual: this.tope_a_payload(this.tope_a_input(paquete.tope_tokens_mensual)),
        tope_interacciones_diarias: this.tope_a_payload(this.tope_a_input(paquete.tope_interacciones_diarias)),
        tope_busquedas_web_diarias: this.tope_a_payload(this.tope_a_input(paquete.tope_busquedas_web_diarias)),
        orden: Number(paquete.orden || 0),
        activo: !paquete.activo,
      }
      api
        .put('/ai-plan/' + paquete.id, payload)
        .then(function () {
          self.cambiando_estado_id = null
          self.cargar()
          window.dispatchEvent(new CustomEvent('admin-spa-toast', {
            detail: {
              message: payload.activo ? 'Paquete reactivado.' : 'Paquete dado de baja.',
              variant: 'success',
            },
          }))
        })
        .catch(function (error) {
          self.cambiando_estado_id = null
          window.dispatchEvent(new CustomEvent('admin-spa-toast', {
            detail: { message: resolve_error_message(error), variant: 'danger' },
          }))
        })
    },

    /**
     * Precio de un paquete para la tabla: «$ 25.000» con mensualidad fija en pesos, «US$ x» si no.
     * @param {Object} paquete
     * @returns {string}
     */
    precio_del_paquete_visible(paquete) {
      return precio_del_paquete_visible(paquete)
    },

    /**
     * Precio en dólares, listo para mostrar.
     * @param {number|null} valor
     * @returns {string}
     */
    precio_visible(valor) {
      const numero = Number(valor || 0)
      return 'US$ ' + numero.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },

    /**
     * Tope, listo para mostrar. null/0 se lee como "Sin tope" (no como el número 0, que sería un
     * corte inmediato).
     * @param {number|null} valor
     * @returns {string}
     */
    tope_visible(valor) {
      if (valor === null || valor === undefined || Number(valor) === 0) {
        return 'Sin tope'
      }
      return Number(valor).toLocaleString('es-AR')
    },

    /**
     * Tope de gasto mensual, listo para mostrar: null/0 se lee como "Sin tope" y el resto en dólares.
     * @param {number|string|null} valor
     * @returns {string}
     */
    tope_gasto_visible(valor) {
      if (valor === null || valor === undefined || Number(valor) === 0) {
        return 'Sin tope'
      }
      return this.precio_visible(valor)
    },

    /**
     * Tope de búsquedas por código de barras, listo para mostrar. A diferencia de `tope_visible`,
     * null/0 NO es "Sin tope": el sistema del cliente aplica su defecto de 30 por día.
     * @param {number|null} valor
     * @returns {string}
     */
    tope_busquedas_visible(valor) {
      if (valor === null || valor === undefined || Number(valor) === 0) {
        return '30 (defecto)'
      }
      return Number(valor).toLocaleString('es-AR')
    },
  },
}
</script>

<style scoped>
.ai-plans-wrap {
  overflow-x: auto;
}
.ai-plans-importe {
  white-space: nowrap;
}

/* Teléfono: cada fila pasa a lista apilada, con el nombre de cada dato a la izquierda, sin scroll horizontal. */
@media (max-width: 767.98px) {
  .ai-plans-wrap {
    overflow-x: visible;
  }
  .ai-plans-table thead {
    display: none;
  }
  .ai-plans-table tbody tr {
    display: block;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--bs-border-color);
  }
  .ai-plans-table tbody td {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.25rem 0;
    border: 0;
    text-align: right !important;
  }
  .ai-plans-table tbody td[data-label]::before {
    content: attr(data-label);
    font-size: 0.8rem;
    font-weight: 600;
    text-align: left;
    color: var(--bs-secondary-color);
  }
  .ai-plans-table tbody td.ai-plans-acciones {
    justify-content: flex-end;
    padding-top: 0.5rem;
  }
  .ai-plans-table tbody td.ai-plans-acciones::before {
    display: none;
  }
}
</style>
