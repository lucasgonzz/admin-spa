<template>
  <div class="implementation-settings-section">
    <p class="text-muted small mb-3">
      El admin seleccionado se asigna automáticamente a cada nueva implementación que se inicie,
      y es quien figura como responsable en los mensajes de WhatsApp enviados al cliente.
    </p>

    <!-- Estado: cargando datos iniciales -->
    <p v-if="loading || loading_file_wait || loading_employees_wait" class="text-muted small mb-0">Cargando…</p>

    <!-- Formulario: visible una vez cargado -->
    <template v-else>
      <!-- Campo: admin asignado por defecto -->
      <div class="row g-2 align-items-end mb-3">
        <div class="col-sm-6">
          <label class="form-label small" for="impl_assigned_admin">Admin asignado por defecto</label>
          <!-- Select de admins disponibles; se precarga la opción actualmente configurada -->
          <select
            id="impl_assigned_admin"
            v-model="local_admin_id"
            class="form-select form-select-sm"
            :disabled="loading_admins || saving"
          >
            <option :value="null">— Sin asignar —</option>
            <option
              v-for="admin in admins"
              :key="admin.id"
              :value="admin.id"
            >
              {{ admin.name }}
            </option>
          </select>
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_admins || saving || !can_save"
            @click="on_save"
          >
            {{ saving ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Campo: segundos de espera antes de procesar archivos recibidos (Etapa 4) -->
      <div class="row g-2 align-items-end mb-3">
        <div class="col-sm-6">
          <label class="form-label small" for="impl_file_wait_seconds">
            Segundos de espera antes de procesar archivos recibidos
          </label>
          <!-- Input numérico; al expirar el timer sin nuevos archivos, se procesa lo acumulado -->
          <input
            id="impl_file_wait_seconds"
            v-model.number="local_file_wait_seconds"
            type="number"
            class="form-control form-control-sm"
            min="1"
            max="120"
            :disabled="saving_file_wait"
          />
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="saving_file_wait || !can_save_file_wait"
            @click="on_save_file_wait"
          >
            {{ saving_file_wait ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para el campo de espera de archivos -->
      <p v-if="saved_file_wait_message" class="text-success small mt-2 mb-0">{{ saved_file_wait_message }}</p>
      <p v-else-if="error_file_wait_message" class="text-danger small mt-2 mb-0">{{ error_file_wait_message }}</p>

      <!-- Campo: segundos de espera antes de confirmar lista de empleados (Etapa 1) -->
      <div class="row g-2 align-items-end">
        <div class="col-sm-6">
          <label class="form-label small" for="impl_employees_wait_seconds">
            Segundos de espera antes de confirmar lista de empleados
          </label>
          <!-- Input numérico; al expirar el timer sin nuevos mensajes, se pregunta si terminó la carga -->
          <input
            id="impl_employees_wait_seconds"
            v-model.number="local_employees_wait_seconds"
            type="number"
            class="form-control form-control-sm"
            min="1"
            max="120"
            :disabled="saving_employees_wait"
          />
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="saving_employees_wait || !can_save_employees_wait"
            @click="on_save_employees_wait"
          >
            {{ saving_employees_wait ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para el campo de espera de empleados -->
      <p v-if="saved_employees_wait_message" class="text-success small mt-2 mb-0">{{ saved_employees_wait_message }}</p>
      <p v-else-if="error_employees_wait_message" class="text-danger small mt-2 mb-0">{{ error_employees_wait_message }}</p>

      <!-- Mensajes de estado para el selector de admin -->
      <p v-if="saved_message" class="text-success small mt-2 mb-0">{{ saved_message }}</p>
      <p v-else-if="error_message" class="text-danger small mt-2 mb-0">{{ error_message }}</p>

      <!-- Campo: URL base del formulario de configuración del cliente -->
      <div class="row g-2 align-items-end mt-3 mb-3">
        <div class="col-sm-8">
          <label class="form-label small" for="impl_form_url">
            URL base del formulario (se agrega /{token} al final)
          </label>
          <!-- Input de texto con la URL base del formulario público del cliente -->
          <input
            id="impl_form_url"
            v-model="local_form_url"
            type="text"
            class="form-control form-control-sm"
            placeholder="https://app.comerciocity.com/configuracion"
            :disabled="loading_form_url || saving_form_url"
          />
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_form_url || saving_form_url || !can_save_form_url"
            @click="on_save_form_url"
          >
            {{ saving_form_url ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la URL del formulario -->
      <p v-if="saved_form_url_message" class="text-success small mt-2 mb-3">{{ saved_form_url_message }}</p>
      <p v-else-if="error_form_url_message" class="text-danger small mt-2 mb-3">{{ error_form_url_message }}</p>

      <!-- Campo: minutos de delay entre envío del formulario y primer contacto de WhatsApp -->
      <div class="row g-2 align-items-end mb-3">
        <div class="col-sm-6">
          <label class="form-label small" for="impl_form_contact_delay">
            Minutos entre el envío del formulario y el primer mensaje de WhatsApp de Martín
          </label>
          <!-- Input numérico en minutos; se convierte a segundos al enviar -->
          <input
            id="impl_form_contact_delay"
            v-model.number="local_form_contact_delay_minutes"
            type="number"
            class="form-control form-control-sm"
            min="0"
            :disabled="loading_form_contact_delay || saving_form_contact_delay"
          />
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_form_contact_delay || saving_form_contact_delay || !can_save_form_contact_delay"
            @click="on_save_form_contact_delay"
          >
            {{ saving_form_contact_delay ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para el delay de contacto -->
      <p v-if="saved_form_contact_delay_message" class="text-success small mt-2 mb-0">{{ saved_form_contact_delay_message }}</p>
      <p v-else-if="error_form_contact_delay_message" class="text-danger small mt-2 mb-0">{{ error_form_contact_delay_message }}</p>

      <!-- Google (búsqueda de imágenes): API key y cuota, para clientes reales y para demos -->
      <h6 class="mt-3 mb-2">Google (búsqueda de imágenes)</h6>

      <!-- Campo: API key de Google para clientes nuevos (reales) -->
      <div class="row g-2 align-items-end mb-1">
        <div class="col-sm-8">
          <label class="form-label small" for="impl_google_api_key_default">
            API key de Google para clientes nuevos (users.google_custom_search_api_key)
          </label>
          <!-- Input de texto (no password): panel interno, Lucas necesita ver la key cargada -->
          <input
            id="impl_google_api_key_default"
            v-model="local_google_api_key_default"
            type="text"
            class="form-control form-control-sm"
            :disabled="loading_google_api_key_default || saving_google_api_key_default"
          />
          <small class="text-muted d-block">
            Si queda vacío se usa la key que empresa-api tiene hardcodeada como respaldo. El valor se aplica solo a los setups nuevos: los clientes ya creados conservan la key que recibieron.
          </small>
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_google_api_key_default || saving_google_api_key_default || !can_save_google_api_key_default"
            @click="on_save_google_api_key_default"
          >
            {{ saving_google_api_key_default ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la API key de clientes -->
      <p v-if="saved_google_api_key_default_message" class="text-success small mt-2 mb-0">{{ saved_google_api_key_default_message }}</p>
      <p v-else-if="error_google_api_key_default_message" class="text-danger small mt-2 mb-0">{{ error_google_api_key_default_message }}</p>

      <!-- Campo: cuota de Google por defecto para nuevos usuarios reales -->
      <div class="row g-2 align-items-end mt-3 mb-3">
        <div class="col-sm-6">
          <label class="form-label small" for="impl_google_cuota_default">
            Búsquedas de Google por día por defecto para nuevos usuarios (users.google_cuota)
          </label>
          <!-- Input numérico; se aplica al crear el User real en el user-setup -->
          <input
            id="impl_google_cuota_default"
            v-model.number="local_google_cuota_default"
            type="number"
            class="form-control form-control-sm"
            min="0"
            :disabled="loading_google_cuota_default || saving_google_cuota_default"
          />
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_google_cuota_default || saving_google_cuota_default || !can_save_google_cuota_default"
            @click="on_save_google_cuota_default"
          >
            {{ saving_google_cuota_default ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la cuota de Google (clientes) -->
      <p v-if="saved_google_cuota_default_message" class="text-success small mt-2 mb-0">{{ saved_google_cuota_default_message }}</p>
      <p v-else-if="error_google_cuota_default_message" class="text-danger small mt-2 mb-0">{{ error_google_cuota_default_message }}</p>

      <!-- Nota: por qué API key y cuota de demos están separadas de las de clientes reales -->
      <small class="text-muted d-block mt-2">
        La cuota diaria de búsquedas de Google es por API key: si demos y clientes comparten la misma key, las demos se comen la cuota de los clientes que pagan. Por eso hay una key y una cuota independientes para las demos.
      </small>

      <!-- Campo: API key de Google para demos -->
      <div class="row g-2 align-items-end mt-3 mb-1">
        <div class="col-sm-8">
          <label class="form-label small" for="impl_google_api_key_demo">
            API key de Google para demos
          </label>
          <!-- Input de texto (no password): panel interno, Lucas necesita ver la key cargada -->
          <input
            id="impl_google_api_key_demo"
            v-model="local_google_api_key_demo"
            type="text"
            class="form-control form-control-sm"
            :disabled="loading_google_api_key_demo || saving_google_api_key_demo"
          />
          <small class="text-muted d-block">
            Si queda vacío se usa la key que empresa-api tiene hardcodeada como respaldo. El valor se aplica solo a los setups nuevos: los clientes ya creados conservan la key que recibieron.
          </small>
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_google_api_key_demo || saving_google_api_key_demo || !can_save_google_api_key_demo"
            @click="on_save_google_api_key_demo"
          >
            {{ saving_google_api_key_demo ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la API key de demos -->
      <p v-if="saved_google_api_key_demo_message" class="text-success small mt-2 mb-0">{{ saved_google_api_key_demo_message }}</p>
      <p v-else-if="error_google_api_key_demo_message" class="text-danger small mt-2 mb-0">{{ error_google_api_key_demo_message }}</p>

      <!-- Campo: cuota de Google por día para demos -->
      <div class="row g-2 align-items-end mt-3 mb-3">
        <div class="col-sm-6">
          <label class="form-label small" for="impl_google_cuota_demo">
            Búsquedas de Google por día para demos (users.google_cuota)
          </label>
          <!-- Input numérico; se aplica al crear el User de demo -->
          <input
            id="impl_google_cuota_demo"
            v-model.number="local_google_cuota_demo"
            type="number"
            class="form-control form-control-sm"
            min="0"
            :disabled="loading_google_cuota_demo || saving_google_cuota_demo"
          />
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_google_cuota_demo || saving_google_cuota_demo || !can_save_google_cuota_demo"
            @click="on_save_google_cuota_demo"
          >
            {{ saving_google_cuota_demo ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la cuota de Google (demos) -->
      <p v-if="saved_google_cuota_demo_message" class="text-success small mt-2 mb-0">{{ saved_google_cuota_demo_message }}</p>
      <p v-else-if="error_google_cuota_demo_message" class="text-danger small mt-2 mb-0">{{ error_google_cuota_demo_message }}</p>

      <!-- Serper (búsqueda de imágenes): clave de la cuenta de Serper, para clientes nuevos y para demos -->
      <h6 class="mt-3 mb-2">Serper (búsqueda de imágenes)</h6>

      <!-- Nota: qué hace la clave y cuál es su respaldo del lado de empresa-api -->
      <small class="text-muted d-block mb-2">
        Con una clave de Serper, la búsqueda de imágenes del sistema va por Serper; sin ninguna, va por Google. La clave viaja en el user-setup y en el demo-setup, y el sistema la usa antes que la SERPER_API_KEY de su .env.
      </small>

      <!-- Campo: clave de Serper para clientes nuevos (reales) -->
      <div class="row g-2 align-items-end mb-1">
        <div class="col-sm-8">
          <label class="form-label small" for="impl_serper_api_key_default">
            Clave de Serper para clientes nuevos
          </label>
          <!-- Input de texto (no password): panel interno, mismo criterio que las keys de Google -->
          <input
            id="impl_serper_api_key_default"
            v-model="local_serper_api_key_default"
            type="text"
            class="form-control form-control-sm"
            :disabled="loading_serper_api_key_default || saving_serper_api_key_default"
          />
          <small class="text-muted d-block">
            Si queda vacía, cada sistema usa la SERPER_API_KEY de su .env. El valor se aplica a los setups nuevos. Además, cada noche viaja a todos los clientes como respaldo: la usan sólo si no tienen otra clave.
          </small>
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_serper_api_key_default || saving_serper_api_key_default || !can_save_serper_api_key_default"
            @click="on_save_serper_api_key_default"
          >
            {{ saving_serper_api_key_default ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la clave de Serper de clientes -->
      <p v-if="saved_serper_api_key_default_message" class="text-success small mt-2 mb-0">{{ saved_serper_api_key_default_message }}</p>
      <p v-else-if="error_serper_api_key_default_message" class="text-danger small mt-2 mb-0">{{ error_serper_api_key_default_message }}</p>

      <!-- Campo: clave de Serper para demos (vacía = las demos usan la de clientes) -->
      <div class="row g-2 align-items-end mt-3 mb-1">
        <div class="col-sm-8">
          <label class="form-label small" for="impl_serper_api_key_demo">
            Clave de Serper para demos (si queda vacía, las demos usan la de clientes)
          </label>
          <!-- Input de texto (no password): panel interno, mismo criterio que las keys de Google -->
          <input
            id="impl_serper_api_key_demo"
            v-model="local_serper_api_key_demo"
            type="text"
            class="form-control form-control-sm"
            :disabled="loading_serper_api_key_demo || saving_serper_api_key_demo"
          />
          <small class="text-muted d-block">
            Si también queda vacía la de clientes, la demo usa la SERPER_API_KEY de su .env.
          </small>
        </div>

        <div class="col-auto">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="loading_serper_api_key_demo || saving_serper_api_key_demo || !can_save_serper_api_key_demo"
            @click="on_save_serper_api_key_demo"
          >
            {{ saving_serper_api_key_demo ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </div>

      <!-- Mensajes de estado para la clave de Serper de demos -->
      <p v-if="saved_serper_api_key_demo_message" class="text-success small mt-2 mb-0">{{ saved_serper_api_key_demo_message }}</p>
      <p v-else-if="error_serper_api_key_demo_message" class="text-danger small mt-2 mb-0">{{ error_serper_api_key_demo_message }}</p>

      <!-- Credenciales de prueba de Zipnova y de Mercado Pago de las demos (cifradas, nunca se muestran) -->
      <DemoCredentialsSettings
        :initial_zipnova="credenciales_demo_lote.zipnova"
        :initial_mercadopago="credenciales_demo_lote.mercadopago"
      />
    </template>
  </div>
</template>

<script>
import api from '@/utils/axios'
import DemoCredentialsSettings from './DemoCredentialsSettings.vue'

/**
 * Devuelve el cuerpo de un setting: del lote si vino en el lote, o del GET de a uno si no.
 *
 * Es lo que hace que el lote sea un cambio de ORIGEN y no de forma: `admin-api` devuelve cada
 * entrada del lote con exactamente el mismo cuerpo que devuelve su ruta individual, así que el
 * `.then` de cada loader es el mismo en los dos caminos, con su mismo fallback y su mismo mensaje
 * de error.
 *
 * 🔴 Nada de esto pasa por el caché de `request_cache_helper`: esta pantalla GUARDA estos
 * settings, así que lo que lee para el formulario tiene que ser lo que hay en el servidor ahora,
 * no lo que alguien leyó hace un rato.
 *
 * @param {Object|null} bundle Objeto `settings` de GET /settings/implementation, o null.
 * @param {string} clave Clave de este setting dentro del lote.
 * @param {string} ruta Ruta del GET de a uno, para cuando no hay lote.
 * @param {Object} [opciones] Config de axios para el GET de a uno (p. ej. `silent_error_statuses`).
 * @returns {Promise<Object>} Cuerpo del setting.
 */
function traer_setting(bundle, clave, ruta, opciones) {
  if (bundle && bundle[clave]) {
    return Promise.resolve(bundle[clave])
  }
  return api.get(ruta, opciones).then(function (res) {
    return res.data
  })
}

/**
 * Config del GET de a uno de las dos claves de Serper.
 *
 * Contra un admin-api anterior a las claves de Serper, sus rutas no existen: el lote no las trae,
 * el GET de respaldo da 404 y cada campo ya muestra su propio error en línea. El toast global
 * sumaba un segundo aviso del mismo hecho —dos, uno por campo—, así que el 404/405 va callado.
 * Cualquier otro error (un 500) sigue avisando, como en el resto de los campos. Es el criterio que
 * `utils/axios.js` documenta para un endpoint que puede no existir todavía.
 *
 * @type {Object}
 */
const OPCIONES_DEL_GET_DE_SERPER = { silent_error_statuses: [404, 405] }

/**
 * Mensaje que se muestra cuando una clave de Serper no tiene el formato esperado. Lo comparten
 * los dos campos de Serper (clientes y demos), así el texto no puede quedar distinto en uno y otro.
 *
 * @type {string}
 */
const MENSAJE_FORMATO_SERPER =
  'La clave no tiene el formato de una clave de Serper (entre 32 y 64 letras y números, sin espacios ni símbolos). Fijate que no se haya cortado al copiarla.'

/**
 * Mensaje cuando en un campo de Serper se pega una API key de Google (empiezan con "AIza"). Es el
 * mismo texto que devuelve admin-api (ImplementationSettingsController::MENSAJE_CLAVE_DE_GOOGLE_EN_SERPER).
 *
 * @type {string}
 */
const MENSAJE_CLAVE_DE_GOOGLE_EN_SERPER =
  'Eso parece una clave de Google (empieza con AIza), no de Serper. Las de Google van en el bloque de Google.'

/**
 * Mensaje de error para mostrar cuando falla el PUT de una clave de Serper.
 *
 * Prioriza el error del campo (`errors.api_key[0]`): en un 422, Laravel 8 pone en `message` el
 * genérico "The given data was invalid." y el motivo real —por ejemplo, que es una clave de
 * Google— viaja en `errors`. Si no hay error de campo, cae a `message` y después a un texto fijo.
 *
 * @param {Object} err Error de axios.
 * @returns {string} Mensaje para el operador.
 */
function mensaje_de_error_al_guardar(err) {
  const data = err && err.response && err.response.data

  if (data && data.errors && data.errors.api_key && data.errors.api_key.length) {
    return data.errors.api_key[0]
  }

  return (data && data.message) || 'No se pudo guardar.'
}

/**
 * Sección en Cuenta: configuración global del flujo de implementaciones.
 *
 * Gestiona tres settings independientes:
 * - Admin asignado por defecto: GET/PUT /settings/implementation-assigned-admin
 * - Segundos de espera antes de procesar archivos (Etapa 4): GET/PUT /settings/implementation-file-wait
 * - Segundos de espera antes de confirmar lista de empleados (Etapa 1): GET/PUT /settings/implementation-employees-wait
 * - Cuota de Google por defecto (clientes reales): GET/PUT /settings/implementation-google-cuota-default
 * - API key de Google para clientes nuevos: GET/PUT /settings/implementation-google-api-key-default
 * - API key de Google para demos: GET/PUT /settings/implementation-google-api-key-demo
 * - Cuota de Google por día para demos: GET/PUT /settings/implementation-google-cuota-demo
 * - Clave de Serper para clientes nuevos: GET/PUT /settings/implementation-serper-api-key-default
 * - Clave de Serper para demos: GET/PUT /settings/implementation-serper-api-key-demo
 * - Credenciales de prueba de Zipnova y de Mercado Pago de las demos: las maneja el subcomponente
 *   DemoCredentialsSettings (GET/PUT/POST probar de /settings/implementation-zipnova-demo y
 *   /settings/implementation-mercadopago-demo).
 *
 * Al montar, los once valores se leen con un solo `GET /settings/implementation`. Los GET de a
 * uno de la lista de arriba siguen existiendo y son el respaldo: ver `load_settings()`. Los PUT no
 * cambian — cada campo se guarda por su ruta.
 */
export default {
  name: 'ImplementationSettingsSection',

  components: {
    DemoCredentialsSettings,
  },

  data() {
    return {
      /**
       * Entradas del lote que le tocan al bloque de credenciales de prueba de las demos
       * (Zipnova y Mercado Pago). Solo traen estado y colas, nunca los valores. Con null el bloque
       * hace su propio GET: es el respaldo contra un admin-api sin el lote o sin esta función.
       */
      credenciales_demo_lote: { zipnova: null, mercadopago: null },
      /**
       * ID del admin seleccionado en el select (valor local editable).
       * null = sin asignar.
       */
      local_admin_id: null,

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (admin asignado).
       */
      stored_admin_id: null,

      /**
       * Lista de admins disponibles para el select.
       */
      admins: [],

      /**
       * Indicador de carga del setting de admin asignado (GET /settings/...).
       */
      loading: true,

      /**
       * Indicador de carga del listado de admins (GET /admin).
       */
      loading_admins: true,

      /**
       * Indica que hay un PUT del admin asignado en curso.
       */
      saving: false,

      /**
       * Mensaje de éxito tras guardar el admin asignado.
       */
      saved_message: '',

      /**
       * Mensaje de error para el campo de admin asignado.
       */
      error_message: '',

      /**
       * Segundos de espera configurados localmente (valor editable por el admin).
       * Rango: 1–120. Valor inicial del servidor poblado en load_file_wait_setting().
       */
      local_file_wait_seconds: 15,

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (espera de archivos).
       */
      stored_file_wait_seconds: 15,

      /**
       * Indicador de carga del setting de espera de archivos.
       */
      loading_file_wait: true,

      /**
       * Indica que hay un PUT del setting de espera en curso.
       */
      saving_file_wait: false,

      /**
       * Mensaje de éxito tras guardar los segundos de espera.
       */
      saved_file_wait_message: '',

      /**
       * Mensaje de error para el campo de segundos de espera.
       */
      error_file_wait_message: '',

      /**
       * Segundos de espera configurados localmente antes de confirmar lista de empleados (Etapa 1).
       * Rango: 1–120. Valor inicial del servidor poblado en load_employees_wait_setting().
       */
      local_employees_wait_seconds: 30,

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (espera de empleados).
       */
      stored_employees_wait_seconds: 30,

      /**
       * Indicador de carga del setting de espera de empleados.
       */
      loading_employees_wait: true,

      /**
       * Indica que hay un PUT del setting de espera de empleados en curso.
       */
      saving_employees_wait: false,

      /**
       * Mensaje de éxito tras guardar los segundos de espera de empleados.
       */
      saved_employees_wait_message: '',

      /**
       * Mensaje de error para el campo de segundos de espera de empleados.
       */
      error_employees_wait_message: '',

      /**
       * URL base del formulario de configuración del cliente (valor local editable).
       * Se agrega /{token} al final para construir el link de cada cliente.
       */
      local_form_url: '',

      /**
       * URL guardada en el servidor para detectar cambios sin guardar.
       */
      stored_form_url: '',

      /**
       * Indicador de carga del setting de URL del formulario.
       */
      loading_form_url: true,

      /**
       * Indica que hay un PUT del setting de URL en curso.
       */
      saving_form_url: false,

      /**
       * Mensaje de éxito tras guardar la URL del formulario.
       */
      saved_form_url_message: '',

      /**
       * Mensaje de error para el campo de URL del formulario.
       */
      error_form_url_message: '',

      /**
       * Minutos de delay entre el envío del formulario y el primer contacto de WhatsApp (valor local editable).
       * Se convierte a segundos al persistir en la API.
       */
      local_form_contact_delay_minutes: 0,

      /**
       * Valor guardado en el servidor (en minutos) para detectar cambios sin guardar.
       */
      stored_form_contact_delay_minutes: 0,

      /**
       * Indicador de carga del setting de delay de contacto.
       */
      loading_form_contact_delay: true,

      /**
       * Indica que hay un PUT del setting de delay en curso.
       */
      saving_form_contact_delay: false,

      /**
       * Mensaje de éxito tras guardar el delay de contacto.
       */
      saved_form_contact_delay_message: '',

      /**
       * Mensaje de error para el campo de delay de contacto.
       */
      error_form_contact_delay_message: '',

      /**
       * Cuota de Google configurada localmente para nuevos usuarios reales (valor editable).
       * Se aplica a users.google_cuota al ejecutar el user-setup real en empresa-api.
       */
      local_google_cuota_default: 100,

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (cuota de Google).
       */
      stored_google_cuota_default: 100,

      /**
       * Indicador de carga del setting de cuota de Google.
       */
      loading_google_cuota_default: true,

      /**
       * Indica que hay un PUT de la cuota de Google en curso.
       */
      saving_google_cuota_default: false,

      /**
       * Mensaje de éxito tras guardar la cuota de Google.
       */
      saved_google_cuota_default_message: '',

      /**
       * Mensaje de error para el campo de cuota de Google.
       */
      error_google_cuota_default_message: '',

      /**
       * API key de Google configurada localmente para nuevos usuarios reales (valor editable).
       * Si queda vacía, empresa-api usa una key hardcodeada de respaldo. Se aplica solo a setups nuevos.
       */
      local_google_api_key_default: '',

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (API key de clientes).
       */
      stored_google_api_key_default: '',

      /**
       * Indicador de carga del setting de API key de clientes.
       */
      loading_google_api_key_default: true,

      /**
       * Indica que hay un PUT de la API key de clientes en curso.
       */
      saving_google_api_key_default: false,

      /**
       * Mensaje de éxito tras guardar la API key de clientes.
       */
      saved_google_api_key_default_message: '',

      /**
       * Mensaje de error para el campo de API key de clientes (incluye el error de formato local).
       */
      error_google_api_key_default_message: '',

      /**
       * API key de Google configurada localmente para las demos (valor editable).
       * Separada de la de clientes reales para que las demos no consuman la cuota de los que pagan.
       */
      local_google_api_key_demo: '',

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (API key de demos).
       */
      stored_google_api_key_demo: '',

      /**
       * Indicador de carga del setting de API key de demos.
       */
      loading_google_api_key_demo: true,

      /**
       * Indica que hay un PUT de la API key de demos en curso.
       */
      saving_google_api_key_demo: false,

      /**
       * Mensaje de éxito tras guardar la API key de demos.
       */
      saved_google_api_key_demo_message: '',

      /**
       * Mensaje de error para el campo de API key de demos (incluye el error de formato local).
       */
      error_google_api_key_demo_message: '',

      /**
       * Cuota de Google configurada localmente para nuevos usuarios de demo (valor editable).
       * Hoy hardcodeada en 100 en empresa-api; con esto queda configurable.
       */
      local_google_cuota_demo: 100,

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (cuota de demos).
       */
      stored_google_cuota_demo: 100,

      /**
       * Indicador de carga del setting de cuota de demos.
       */
      loading_google_cuota_demo: true,

      /**
       * Indica que hay un PUT de la cuota de demos en curso.
       */
      saving_google_cuota_demo: false,

      /**
       * Mensaje de éxito tras guardar la cuota de demos.
       */
      saved_google_cuota_demo_message: '',

      /**
       * Mensaje de error para el campo de cuota de demos.
       */
      error_google_cuota_demo_message: '',

      /**
       * Clave de Serper configurada localmente para nuevos usuarios reales (valor editable).
       * Si queda vacía, cada sistema usa la SERPER_API_KEY de su .env. Se aplica solo a setups nuevos.
       */
      local_serper_api_key_default: '',

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (clave de Serper de clientes).
       */
      stored_serper_api_key_default: '',

      /**
       * Indicador de carga del setting de clave de Serper de clientes.
       */
      loading_serper_api_key_default: true,

      /**
       * Indica que hay un PUT de la clave de Serper de clientes en curso.
       */
      saving_serper_api_key_default: false,

      /**
       * Mensaje de éxito tras guardar la clave de Serper de clientes.
       */
      saved_serper_api_key_default_message: '',

      /**
       * Mensaje de error para el campo de clave de Serper de clientes (incluye el error de formato local).
       */
      error_serper_api_key_default_message: '',

      /**
       * Clave de Serper configurada localmente para las demos (valor editable).
       * Si queda vacía, admin-api les manda a las demos la de clientes: hay una sola cuenta de
       * Serper, así que separarlas es opcional.
       */
      local_serper_api_key_demo: '',

      /**
       * Valor guardado en el servidor para detectar cambios sin guardar (clave de Serper de demos).
       */
      stored_serper_api_key_demo: '',

      /**
       * Indicador de carga del setting de clave de Serper de demos.
       */
      loading_serper_api_key_demo: true,

      /**
       * Indica que hay un PUT de la clave de Serper de demos en curso.
       */
      saving_serper_api_key_demo: false,

      /**
       * Mensaje de éxito tras guardar la clave de Serper de demos.
       */
      saved_serper_api_key_demo_message: '',

      /**
       * Mensaje de error para el campo de clave de Serper de demos (incluye el error de formato local).
       */
      error_serper_api_key_demo_message: '',
    }
  },

  computed: {
    /**
     * Habilita el botón Guardar del admin asignado solo si el valor local difiere del guardado.
     *
     * @returns {boolean}
     */
    can_save() {
      return this.local_admin_id !== this.stored_admin_id
    },

    /**
     * Habilita el botón Guardar de los segundos de espera solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_file_wait() {
      return this.local_file_wait_seconds !== this.stored_file_wait_seconds
    },

    /**
     * Habilita el botón Guardar de los segundos de espera de empleados solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_employees_wait() {
      return this.local_employees_wait_seconds !== this.stored_employees_wait_seconds
    },

    /**
     * Habilita el botón Guardar de la URL del formulario solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_form_url() {
      return this.local_form_url !== this.stored_form_url
    },

    /**
     * Habilita el botón Guardar del delay de contacto solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_form_contact_delay() {
      return this.local_form_contact_delay_minutes !== this.stored_form_contact_delay_minutes
    },

    /**
     * Habilita el botón Guardar de la cuota de Google solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_google_cuota_default() {
      return this.local_google_cuota_default !== this.stored_google_cuota_default
    },

    /**
     * Habilita el botón Guardar de la API key de clientes solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_google_api_key_default() {
      return this.local_google_api_key_default !== this.stored_google_api_key_default
    },

    /**
     * Habilita el botón Guardar de la API key de demos solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_google_api_key_demo() {
      return this.local_google_api_key_demo !== this.stored_google_api_key_demo
    },

    /**
     * Habilita el botón Guardar de la cuota de demos solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_google_cuota_demo() {
      return this.local_google_cuota_demo !== this.stored_google_cuota_demo
    },

    /**
     * Habilita el botón Guardar de la clave de Serper de clientes solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_serper_api_key_default() {
      return this.local_serper_api_key_default !== this.stored_serper_api_key_default
    },

    /**
     * Habilita el botón Guardar de la clave de Serper de demos solo si el valor cambió.
     *
     * @returns {boolean}
     */
    can_save_serper_api_key_demo() {
      return this.local_serper_api_key_demo !== this.stored_serper_api_key_demo
    },
  },

  mounted() {
    /* Cargar todos los settings al montar el componente. */
    this.load_admins()
    this.load_settings()
  },

  methods: {
    /**
     * Trae los once settings de la pantalla con UN request, y si no puede, con los once GET de a
     * uno.
     *
     * Antes salían nueve GET al montar, uno por setting, todos contra la misma tabla.
     * `GET /settings/implementation` los devuelve juntos.
     *
     * 🔴 El respaldo de a uno se queda. El endpoint del lote es nuevo, y admin-api y admin-spa no
     * llegan juntos a producción: contra una API todavía sin la ruta esto sería un 404 y la
     * pantalla quedaría vacía. Con el respaldo, ninguna de las dos mitades rompe sola.
     *
     * Y el respaldo entra con CUALQUIER error, no solo con el 404 de sondeo: el lote acá es una
     * optimización pura —el mismo dato, del mismo lado—, así que si por lo que sea no llega, el
     * camino de siempre hace exactamente lo que hacía, con sus mismos errores en pantalla. Por eso
     * el lote va con `silent_error`: el aviso al operador, si corresponde, lo da el camino que
     * efectivamente se usó, y no se duplica.
     *
     * @returns {void}
     */
    load_settings() {
      const self = this

      api
        .get('/settings/implementation', { silent_error: true })
        .then(function (res) {
          self.apply_settings((res.data && res.data.settings) || null)
        })
        .catch(function () {
          self.apply_settings(null)
        })
    },

    /**
     * Reparte el lote entre los once loaders. Con `bundle` en null, cada uno hace su propio GET.
     *
     * Son los mismos once métodos en los dos caminos a propósito: el valor por defecto de cada
     * campo, su indicador de carga y su mensaje de error viven en un solo lugar y no se pueden
     * desincronizar entre el lote y el respaldo.
     *
     * Contra un admin-api anterior a las claves de Serper, el lote no las trae: sus dos loaders caen
     * al GET de a uno, que da 404, y cada campo muestra su propio error en línea, sin toast y sin
     * tocar a los demás (ver OPCIONES_DEL_GET_DE_SERPER).
     *
     * @param {Object|null} bundle Objeto `settings` de la respuesta en lote, o null.
     * @returns {void}
     */
    apply_settings(bundle) {
      // El bloque de credenciales de las demos se arma solo (ver DemoCredentialsSettings): acá solo
      // se le pasan las dos entradas del lote, o null para que haga su propio GET de respaldo.
      this.credenciales_demo_lote = {
        zipnova: (bundle && bundle['implementation-zipnova-demo']) || null,
        mercadopago: (bundle && bundle['implementation-mercadopago-demo']) || null,
      }

      this.load_setting(bundle)
      this.load_file_wait_setting(bundle)
      this.load_employees_wait_setting(bundle)
      this.load_form_url_setting(bundle)
      this.load_form_contact_delay_setting(bundle)
      this.load_google_cuota_default_setting(bundle)
      this.load_google_api_key_default_setting(bundle)
      this.load_google_api_key_demo_setting(bundle)
      this.load_google_cuota_demo_setting(bundle)
      this.load_serper_api_key_default_setting(bundle)
      this.load_serper_api_key_demo_setting(bundle)
    },

    /**
     * Carga la lista de admins para poblar el select.
     *
     * Va por el módulo `admin` del store en vez de hacer su propio `GET /admin`: es la misma
     * lista que ya pidió /tareas o las plantillas de tareas, y este era el tercer pedido de lo
     * mismo (el segundo dentro de /cuenta).
     *
     * @returns {void}
     */
    load_admins() {
      const self = this
      self.loading_admins = true

      this.$store
        .dispatch('admin/fetch_admins')
        .then(function (admins) {
          self.admins = admins || []
        })
        .catch(function () {
          self.admins = []
        })
        .then(function () {
          self.loading_admins = false
        })
    },

    /**
     * Carga el setting actual del admin asignado: del lote, o de
     * GET /settings/implementation-assigned-admin si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_setting(bundle) {
      const self = this
      self.loading = true
      self.error_message = ''

      traer_setting(bundle, 'implementation-assigned-admin', '/settings/implementation-assigned-admin')
        .then(function (data) {
          /** ID del admin actualmente configurado; puede ser null si no hay uno asignado. */
          const admin_id = data && data.admin_id != null ? data.admin_id : null
          self.local_admin_id  = admin_id
          self.stored_admin_id = admin_id
        })
        .catch(function () {
          self.error_message = 'No se pudo cargar la configuración.'
        })
        .then(function () {
          self.loading = false
        })
    },

    /**
     * Carga el setting de segundos de espera: del lote, o de
     * GET /settings/implementation-file-wait si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_file_wait_setting(bundle) {
      const self = this
      self.loading_file_wait = true
      self.error_file_wait_message = ''

      traer_setting(bundle, 'implementation-file-wait', '/settings/implementation-file-wait')
        .then(function (data) {
          /** Valor de segundos retornado por el servidor; fallback a 15. */
          const seconds = data && data.seconds != null ? data.seconds : 15
          self.local_file_wait_seconds  = seconds
          self.stored_file_wait_seconds = seconds
        })
        .catch(function () {
          self.error_file_wait_message = 'No se pudo cargar la configuración de espera.'
        })
        .then(function () {
          self.loading_file_wait = false
        })
    },

    /**
     * Guarda el admin seleccionado via PUT /settings/implementation-assigned-admin.
     *
     * @returns {void}
     */
    on_save() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_message = ''
      self.error_message = ''

      if (self.local_admin_id == null) {
        self.error_message = 'Seleccioná un admin antes de guardar.'
        return
      }

      self.saving = true

      api
        .put('/settings/implementation-assigned-admin', { admin_id: self.local_admin_id })
        .then(function (res) {
          /** ID confirmado por el servidor tras persistir. */
          const saved_id = res.data && res.data.admin_id != null ? res.data.admin_id : self.local_admin_id
          self.local_admin_id  = saved_id
          self.stored_admin_id = saved_id
          self.saved_message   = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_message = msg
        })
        .then(function () {
          self.saving = false
        })
    },

    /**
     * Guarda los segundos de espera via PUT /settings/implementation-file-wait.
     *
     * Valida localmente que el valor esté entre 1 y 120 antes de enviar la solicitud.
     *
     * @returns {void}
     */
    on_save_file_wait() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_file_wait_message = ''
      self.error_file_wait_message = ''

      /** Validación local del rango permitido. */
      const seconds = parseInt(self.local_file_wait_seconds, 10)

      if (isNaN(seconds) || seconds < 1 || seconds > 120) {
        self.error_file_wait_message = 'El valor debe estar entre 1 y 120 segundos.'
        return
      }

      self.saving_file_wait = true

      api
        .put('/settings/implementation-file-wait', { seconds: seconds })
        .then(function (res) {
          /** Valor confirmado por el servidor. */
          const saved_seconds = res.data && res.data.seconds != null ? res.data.seconds : seconds
          self.local_file_wait_seconds  = saved_seconds
          self.stored_file_wait_seconds = saved_seconds
          self.saved_file_wait_message  = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_file_wait_message = msg
        })
        .then(function () {
          self.saving_file_wait = false
        })
    },

    /**
     * Carga el setting de segundos de espera de empleados: del lote, o de
     * GET /settings/implementation-employees-wait si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_employees_wait_setting(bundle) {
      const self = this
      self.loading_employees_wait = true
      self.error_employees_wait_message = ''

      traer_setting(bundle, 'implementation-employees-wait', '/settings/implementation-employees-wait')
        .then(function (data) {
          /** Valor de segundos retornado por el servidor; fallback a 30. */
          const seconds = data && data.seconds != null ? data.seconds : 30
          self.local_employees_wait_seconds  = seconds
          self.stored_employees_wait_seconds = seconds
        })
        .catch(function () {
          self.error_employees_wait_message = 'No se pudo cargar la configuración de espera de empleados.'
        })
        .then(function () {
          self.loading_employees_wait = false
        })
    },

    /**
     * Guarda los segundos de espera de empleados via PUT /settings/implementation-employees-wait.
     *
     * Valida localmente que el valor esté entre 1 y 120 antes de enviar la solicitud.
     *
     * @returns {void}
     */
    on_save_employees_wait() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_employees_wait_message = ''
      self.error_employees_wait_message = ''

      /** Validación local del rango permitido. */
      const seconds = parseInt(self.local_employees_wait_seconds, 10)

      if (isNaN(seconds) || seconds < 1 || seconds > 120) {
        self.error_employees_wait_message = 'El valor debe estar entre 1 y 120 segundos.'
        return
      }

      self.saving_employees_wait = true

      api
        .put('/settings/implementation-employees-wait', { seconds: seconds })
        .then(function (res) {
          /** Valor confirmado por el servidor. */
          const saved_seconds = res.data && res.data.seconds != null ? res.data.seconds : seconds
          self.local_employees_wait_seconds  = saved_seconds
          self.stored_employees_wait_seconds = saved_seconds
          self.saved_employees_wait_message  = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_employees_wait_message = msg
        })
        .then(function () {
          self.saving_employees_wait = false
        })
    },

    /**
     * Carga la URL base del formulario: del lote, o de GET /settings/implementation-form-url si
     * no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_form_url_setting(bundle) {
      const self = this
      self.loading_form_url      = true
      self.error_form_url_message = ''

      traer_setting(bundle, 'implementation-form-url', '/settings/implementation-form-url')
        .then(function (data) {
          /** URL retornada por el servidor; fallback a cadena vacía. */
          const url = data && data.url != null ? data.url : ''
          self.local_form_url  = url
          self.stored_form_url = url
        })
        .catch(function () {
          self.error_form_url_message = 'No se pudo cargar la URL del formulario.'
        })
        .then(function () {
          self.loading_form_url = false
        })
    },

    /**
     * Guarda la URL del formulario via PUT /settings/implementation-form-url.
     *
     * @returns {void}
     */
    on_save_form_url() {
      const self = this

      self.saving_form_url        = true
      self.saved_form_url_message = ''
      self.error_form_url_message = ''

      api
        .put('/settings/implementation-form-url', { url: self.local_form_url })
        .then(function (res) {
          /** URL confirmada por el servidor. */
          const saved_url = res.data && res.data.url != null ? res.data.url : self.local_form_url
          self.local_form_url  = saved_url
          self.stored_form_url = saved_url
          self.saved_form_url_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_form_url_message = msg
        })
        .then(function () {
          self.saving_form_url = false
        })
    },

    /**
     * Carga el delay de contacto post-formulario: del lote, o de
     * GET /settings/implementation-form-contact-delay si no vino en el lote.
     * El servidor almacena el valor en segundos; se convierte a minutos para la UI.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_form_contact_delay_setting(bundle) {
      const self = this
      self.loading_form_contact_delay      = true
      self.error_form_contact_delay_message = ''

      traer_setting(
        bundle,
        'implementation-form-contact-delay',
        '/settings/implementation-form-contact-delay'
      )
        .then(function (data) {
          /** Segundos retornados por el servidor; convertir a minutos para el input. */
          const seconds = data && data.seconds != null ? data.seconds : 0
          const minutes = Math.round(seconds / 60)
          self.local_form_contact_delay_minutes  = minutes
          self.stored_form_contact_delay_minutes = minutes
        })
        .catch(function () {
          self.error_form_contact_delay_message = 'No se pudo cargar el delay de contacto.'
        })
        .then(function () {
          self.loading_form_contact_delay = false
        })
    },

    /**
     * Guarda el delay de contacto via PUT /settings/implementation-form-contact-delay.
     * Convierte minutos a segundos antes de enviar al servidor.
     *
     * @returns {void}
     */
    on_save_form_contact_delay() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_form_contact_delay_message = ''
      self.error_form_contact_delay_message = ''

      /** Validación: el valor debe ser un número no negativo. */
      const minutes = parseInt(self.local_form_contact_delay_minutes, 10)

      if (isNaN(minutes) || minutes < 0) {
        self.error_form_contact_delay_message = 'El valor debe ser 0 o más minutos.'
        return
      }

      self.saving_form_contact_delay = true

      /* Convertir minutos a segundos para la API */
      const seconds = minutes * 60

      api
        .put('/settings/implementation-form-contact-delay', { seconds: seconds })
        .then(function (res) {
          /** Segundos confirmados por el servidor; reconvertir a minutos. */
          const saved_seconds = res.data && res.data.seconds != null ? res.data.seconds : seconds
          const saved_minutes = Math.round(saved_seconds / 60)
          self.local_form_contact_delay_minutes  = saved_minutes
          self.stored_form_contact_delay_minutes = saved_minutes
          self.saved_form_contact_delay_message  = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_form_contact_delay_message = msg
        })
        .then(function () {
          self.saving_form_contact_delay = false
        })
    },

    /**
     * Carga la cuota de Google configurada: del lote, o de
     * GET /settings/implementation-google-cuota-default si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_google_cuota_default_setting(bundle) {
      const self = this
      self.loading_google_cuota_default = true
      self.error_google_cuota_default_message = ''

      traer_setting(
        bundle,
        'implementation-google-cuota-default',
        '/settings/implementation-google-cuota-default'
      )
        .then(function (data) {
          /** Cuota retornada por el servidor; fallback a 100. */
          const cuota = data && data.cuota != null ? data.cuota : 100
          self.local_google_cuota_default  = cuota
          self.stored_google_cuota_default = cuota
        })
        .catch(function () {
          self.error_google_cuota_default_message = 'No se pudo cargar la cuota de Google.'
        })
        .then(function () {
          self.loading_google_cuota_default = false
        })
    },

    /**
     * Guarda la cuota de Google via PUT /settings/implementation-google-cuota-default.
     *
     * Valida localmente que el valor sea un entero mayor o igual a 0.
     *
     * @returns {void}
     */
    on_save_google_cuota_default() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_google_cuota_default_message = ''
      self.error_google_cuota_default_message = ''

      const cuota = parseInt(self.local_google_cuota_default, 10)

      if (isNaN(cuota) || cuota < 0) {
        self.error_google_cuota_default_message = 'El valor debe ser 0 o más.'
        return
      }

      self.saving_google_cuota_default = true

      api
        .put('/settings/implementation-google-cuota-default', { cuota: cuota })
        .then(function (res) {
          const saved_cuota = res.data && res.data.cuota != null ? res.data.cuota : cuota
          self.local_google_cuota_default  = saved_cuota
          self.stored_google_cuota_default = saved_cuota
          self.saved_google_cuota_default_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_google_cuota_default_message = msg
        })
        .then(function () {
          self.saving_google_cuota_default = false
        })
    },

    /**
     * Valida localmente que un valor de API key de Google tenga el formato esperado
     * (`AIza` + 35 caracteres alfanuméricos/`-`/`_`). Un valor vacío es válido (se usa el
     * respaldo hardcodeado de empresa-api).
     *
     * @param {string} value Valor a validar.
     * @returns {boolean} true si el formato es válido o el valor está vacío.
     */
    is_valid_google_api_key_format(value) {
      if (!value) {
        return true
      }

      return /^AIza[0-9A-Za-z\-_]{35}$/.test(value)
    },

    /**
     * Carga la API key de Google para clientes reales: del lote, o de
     * GET /settings/implementation-google-api-key-default si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_google_api_key_default_setting(bundle) {
      const self = this
      self.loading_google_api_key_default = true
      self.error_google_api_key_default_message = ''

      traer_setting(
        bundle,
        'implementation-google-api-key-default',
        '/settings/implementation-google-api-key-default'
      )
        .then(function (data) {
          /** API key retornada por el servidor; fallback a cadena vacía. */
          const api_key = data && data.api_key != null ? data.api_key : ''
          self.local_google_api_key_default  = api_key
          self.stored_google_api_key_default = api_key
        })
        .catch(function () {
          self.error_google_api_key_default_message = 'No se pudo cargar la API key de clientes.'
        })
        .then(function () {
          self.loading_google_api_key_default = false
        })
    },

    /**
     * Guarda la API key de Google de clientes reales via PUT /settings/implementation-google-api-key-default.
     * Valida el formato localmente antes de enviar el request.
     *
     * @returns {void}
     */
    on_save_google_api_key_default() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_google_api_key_default_message = ''
      self.error_google_api_key_default_message = ''

      if (!self.is_valid_google_api_key_format(self.local_google_api_key_default)) {
        self.error_google_api_key_default_message =
          'La key no tiene el formato de una API key de Google (empieza con AIza y tiene 39 caracteres). Fijate que no se haya cortado al copiarla.'
        return
      }

      self.saving_google_api_key_default = true

      api
        .put('/settings/implementation-google-api-key-default', { api_key: self.local_google_api_key_default })
        .then(function (res) {
          /** API key confirmada por el servidor. */
          const saved_api_key = res.data && res.data.api_key != null ? res.data.api_key : self.local_google_api_key_default
          self.local_google_api_key_default  = saved_api_key
          self.stored_google_api_key_default = saved_api_key
          self.saved_google_api_key_default_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_google_api_key_default_message = msg
        })
        .then(function () {
          self.saving_google_api_key_default = false
        })
    },

    /**
     * Carga la API key de Google para demos: del lote, o de
     * GET /settings/implementation-google-api-key-demo si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_google_api_key_demo_setting(bundle) {
      const self = this
      self.loading_google_api_key_demo = true
      self.error_google_api_key_demo_message = ''

      traer_setting(
        bundle,
        'implementation-google-api-key-demo',
        '/settings/implementation-google-api-key-demo'
      )
        .then(function (data) {
          /** API key retornada por el servidor; fallback a cadena vacía. */
          const api_key = data && data.api_key != null ? data.api_key : ''
          self.local_google_api_key_demo  = api_key
          self.stored_google_api_key_demo = api_key
        })
        .catch(function () {
          self.error_google_api_key_demo_message = 'No se pudo cargar la API key de demos.'
        })
        .then(function () {
          self.loading_google_api_key_demo = false
        })
    },

    /**
     * Guarda la API key de Google de demos via PUT /settings/implementation-google-api-key-demo.
     * Valida el formato localmente antes de enviar el request.
     *
     * @returns {void}
     */
    on_save_google_api_key_demo() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_google_api_key_demo_message = ''
      self.error_google_api_key_demo_message = ''

      if (!self.is_valid_google_api_key_format(self.local_google_api_key_demo)) {
        self.error_google_api_key_demo_message =
          'La key no tiene el formato de una API key de Google (empieza con AIza y tiene 39 caracteres). Fijate que no se haya cortado al copiarla.'
        return
      }

      self.saving_google_api_key_demo = true

      api
        .put('/settings/implementation-google-api-key-demo', { api_key: self.local_google_api_key_demo })
        .then(function (res) {
          /** API key confirmada por el servidor. */
          const saved_api_key = res.data && res.data.api_key != null ? res.data.api_key : self.local_google_api_key_demo
          self.local_google_api_key_demo  = saved_api_key
          self.stored_google_api_key_demo = saved_api_key
          self.saved_google_api_key_demo_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_google_api_key_demo_message = msg
        })
        .then(function () {
          self.saving_google_api_key_demo = false
        })
    },

    /**
     * Carga la cuota de Google para demos: del lote, o de
     * GET /settings/implementation-google-cuota-demo si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_google_cuota_demo_setting(bundle) {
      const self = this
      self.loading_google_cuota_demo = true
      self.error_google_cuota_demo_message = ''

      traer_setting(
        bundle,
        'implementation-google-cuota-demo',
        '/settings/implementation-google-cuota-demo'
      )
        .then(function (data) {
          /** Cuota retornada por el servidor; fallback a 100. */
          const cuota = data && data.cuota != null ? data.cuota : 100
          self.local_google_cuota_demo  = cuota
          self.stored_google_cuota_demo = cuota
        })
        .catch(function () {
          self.error_google_cuota_demo_message = 'No se pudo cargar la cuota de demos.'
        })
        .then(function () {
          self.loading_google_cuota_demo = false
        })
    },

    /**
     * Guarda la cuota de Google de demos via PUT /settings/implementation-google-cuota-demo.
     *
     * Valida localmente que el valor sea un entero mayor o igual a 0.
     *
     * @returns {void}
     */
    on_save_google_cuota_demo() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_google_cuota_demo_message = ''
      self.error_google_cuota_demo_message = ''

      const cuota = parseInt(self.local_google_cuota_demo, 10)

      if (isNaN(cuota) || cuota < 0) {
        self.error_google_cuota_demo_message = 'El valor debe ser 0 o más.'
        return
      }

      self.saving_google_cuota_demo = true

      api
        .put('/settings/implementation-google-cuota-demo', { cuota: cuota })
        .then(function (res) {
          const saved_cuota = res.data && res.data.cuota != null ? res.data.cuota : cuota
          self.local_google_cuota_demo  = saved_cuota
          self.stored_google_cuota_demo = saved_cuota
          self.saved_google_cuota_demo_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          const msg =
            (err.response && err.response.data && err.response.data.message) ||
            'No se pudo guardar.'
          self.error_google_cuota_demo_message = msg
        })
        .then(function () {
          self.saving_google_cuota_demo = false
        })
    },

    /**
     * Valida localmente que una clave de Serper tenga el formato esperado: entre 32 y 64 letras y
     * números, sin espacios ni símbolos. Es la misma regla que aplica admin-api al guardar, así el
     * error aparece acá y no como un 422. Un valor vacío es válido: borra la clave y el sistema cae
     * a su respaldo.
     *
     * @param {string} value Valor a validar, ya recortado.
     * @returns {boolean} true si el formato es válido o el valor está vacío.
     */
    is_valid_serper_api_key_format(value) {
      if (!value) {
        return true
      }

      return /^[A-Za-z0-9]{32,64}$/.test(value)
    },

    /**
     * Indica si un valor parece una API key de Google (empiezan con "AIza"): viven en el bloque de
     * al lado y se pegan acá por error. Se chequea ANTES del formato porque una key de Google sin
     * "-" ni "_" son 39 letras y números y pasaría el formato de Serper. Misma regla que admin-api.
     *
     * @param {string} value Valor a revisar, ya recortado.
     * @returns {boolean} true si empieza con "AIza".
     */
    is_google_api_key(value) {
      return /^AIza/.test(value || '')
    },

    /**
     * Carga la clave de Serper para clientes reales: del lote, o de
     * GET /settings/implementation-serper-api-key-default si no vino en el lote.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_serper_api_key_default_setting(bundle) {
      const self = this
      self.loading_serper_api_key_default = true
      self.error_serper_api_key_default_message = ''

      traer_setting(
        bundle,
        'implementation-serper-api-key-default',
        '/settings/implementation-serper-api-key-default',
        OPCIONES_DEL_GET_DE_SERPER
      )
        .then(function (data) {
          /** Clave retornada por el servidor; fallback a cadena vacía. */
          const api_key = data && data.api_key != null ? data.api_key : ''
          self.local_serper_api_key_default  = api_key
          self.stored_serper_api_key_default = api_key
        })
        .catch(function () {
          self.error_serper_api_key_default_message = 'No se pudo cargar la clave de Serper de clientes.'
        })
        .then(function () {
          self.loading_serper_api_key_default = false
        })
    },

    /**
     * Guarda la clave de Serper de clientes reales via PUT /settings/implementation-serper-api-key-default.
     * Recorta los espacios de los costados y, antes de enviar el request, frena localmente una API
     * key de Google y un formato inválido.
     *
     * @returns {void}
     */
    on_save_serper_api_key_default() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_serper_api_key_default_message = ''
      self.error_serper_api_key_default_message = ''

      /** Clave sin espacios a los costados: al copiarla del panel de Serper suele venir con uno pegado. */
      const api_key = (self.local_serper_api_key_default || '').trim()

      if (self.is_google_api_key(api_key)) {
        self.error_serper_api_key_default_message = MENSAJE_CLAVE_DE_GOOGLE_EN_SERPER
        return
      }

      if (!self.is_valid_serper_api_key_format(api_key)) {
        self.error_serper_api_key_default_message = MENSAJE_FORMATO_SERPER
        return
      }

      self.saving_serper_api_key_default = true

      api
        .put('/settings/implementation-serper-api-key-default', { api_key: api_key })
        .then(function (res) {
          /** Clave confirmada por el servidor. */
          const saved_api_key = res.data && res.data.api_key != null ? res.data.api_key : api_key
          self.local_serper_api_key_default  = saved_api_key
          self.stored_serper_api_key_default = saved_api_key
          self.saved_serper_api_key_default_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          self.error_serper_api_key_default_message = mensaje_de_error_al_guardar(err)
        })
        .then(function () {
          self.saving_serper_api_key_default = false
        })
    },

    /**
     * Carga la clave de Serper para demos: del lote, o de
     * GET /settings/implementation-serper-api-key-demo si no vino en el lote.
     *
     * Muestra la clave GUARDADA para demos, no la efectiva: si está vacía, el campo queda vacío
     * aunque las demos estén recibiendo la de clientes. Es a propósito, para que guardar el
     * formulario sin tocar nada no copie la de clientes como clave propia de las demos.
     *
     * @param {Object|null} [bundle] Objeto `settings` del lote.
     * @returns {void}
     */
    load_serper_api_key_demo_setting(bundle) {
      const self = this
      self.loading_serper_api_key_demo = true
      self.error_serper_api_key_demo_message = ''

      traer_setting(
        bundle,
        'implementation-serper-api-key-demo',
        '/settings/implementation-serper-api-key-demo',
        OPCIONES_DEL_GET_DE_SERPER
      )
        .then(function (data) {
          /** Clave retornada por el servidor; fallback a cadena vacía. */
          const api_key = data && data.api_key != null ? data.api_key : ''
          self.local_serper_api_key_demo  = api_key
          self.stored_serper_api_key_demo = api_key
        })
        .catch(function () {
          self.error_serper_api_key_demo_message = 'No se pudo cargar la clave de Serper de demos.'
        })
        .then(function () {
          self.loading_serper_api_key_demo = false
        })
    },

    /**
     * Guarda la clave de Serper de demos via PUT /settings/implementation-serper-api-key-demo.
     * Recorta los espacios de los costados y, antes de enviar el request, frena localmente una API
     * key de Google y un formato inválido.
     *
     * @returns {void}
     */
    on_save_serper_api_key_demo() {
      const self = this

      // Antes de validar: un "Configuración guardada." de un guardado anterior no puede tapar el
      // error de validación de abajo (el template muestra primero el mensaje de éxito).
      self.saved_serper_api_key_demo_message = ''
      self.error_serper_api_key_demo_message = ''

      /** Clave sin espacios a los costados: al copiarla del panel de Serper suele venir con uno pegado. */
      const api_key = (self.local_serper_api_key_demo || '').trim()

      if (self.is_google_api_key(api_key)) {
        self.error_serper_api_key_demo_message = MENSAJE_CLAVE_DE_GOOGLE_EN_SERPER
        return
      }

      if (!self.is_valid_serper_api_key_format(api_key)) {
        self.error_serper_api_key_demo_message = MENSAJE_FORMATO_SERPER
        return
      }

      self.saving_serper_api_key_demo = true

      api
        .put('/settings/implementation-serper-api-key-demo', { api_key: api_key })
        .then(function (res) {
          /** Clave confirmada por el servidor. */
          const saved_api_key = res.data && res.data.api_key != null ? res.data.api_key : api_key
          self.local_serper_api_key_demo  = saved_api_key
          self.stored_serper_api_key_demo = saved_api_key
          self.saved_serper_api_key_demo_message = 'Configuración guardada.'
        })
        .catch(function (err) {
          self.error_serper_api_key_demo_message = mensaje_de_error_al_guardar(err)
        })
        .then(function () {
          self.saving_serper_api_key_demo = false
        })
    },
  },
}
</script>
