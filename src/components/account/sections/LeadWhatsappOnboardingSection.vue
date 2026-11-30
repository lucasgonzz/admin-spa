<template>
  <div class="lead-whatsapp-onboarding-section">
    <p class="text-muted small mb-3">
      Cuando un lead nuevo escribe por WhatsApp, el sistema envía primero el mensaje automático (respuesta
      inmediata) y, tras la demora configurada, el mensaje de bienvenida con la presentación de ComercioCity.
      Tras la segunda respuesta del lead, la sugerencia de Claude se pide tras la demora de sugerencia IA
      (cada mensaje nuevo reinicia el contador; 0 = consulta inmediata).
      <template v-if="form.mensajes_sin_aprobacion">
        Con «Mensajes a leads sin aprobación» prendido, todo mensaje a un lead sale solo, por WhatsApp y al
        instante, sin esperar tu confirmación: la verificación de mensajes, su demora de auto-envío y el envío
        automático del motor de compromisos sólo rigen con el interruptor apagado.
      </template>
      <template v-else>
        Esa sugerencia se envía por WhatsApp automáticamente y al instante, salvo que el lead tenga activada la
        verificación de mensajes —sola, por la opción de abajo al entrar al tramo de agenda, o porque la
        activaste vos desde la conversación—, en cuyo caso espera tu aprobación y usa como respaldo la demora de
        auto-envío de abajo. Con la verificación apagada en el lead, todo lo que sugiere Claude sale solo.
      </template>
      Usá <code>{{ placeholder_nombre }}</code> en las variantes «con nombre» para personalizar el saludo.
    </p>

    <div v-if="loading" class="text-muted small">Cargando…</div>

    <template v-else>
      <!-- Flujo de entrada nuevo (E2): interruptor, apagado por defecto. -->
      <div class="mb-3">
        <div class="form-check form-switch">
          <input
            id="lead_flujo_entrada_activo"
            v-model="form.flujo_entrada_activo"
            type="checkbox"
            class="form-check-input"
            role="switch"
            :disabled="saving"
            @change="on_input_change"
          />
          <label class="form-check-label small fw-semibold" for="lead_flujo_entrada_activo">
            Flujo de entrada nuevo (dos caminos)
          </label>
        </div>
        <p class="form-text small text-muted mb-0">
          Con esto prendido, todo lead nuevo recibe la presentación y las dos formas de arrancar; el link va a pedido.
        </p>
      </div>

      <!-- Textos de los anuncios: el sistema no los trata como pregunta del lead. -->
      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_flujo_textos_precargados">Textos precargados de los anuncios</label>
        <textarea
          id="lead_flujo_textos_precargados"
          v-model="form.flujo_textos_precargados"
          class="form-control form-control-sm"
          rows="3"
          :disabled="saving"
          @input="on_input_change"
        />
        <p class="form-text small text-muted mb-0">
          Los mensajes que WhatsApp deja escritos al tocar un anuncio, uno por línea. Un lead que escribe
          uno de estos textos tal cual no se toma como una pregunta.
        </p>
      </div>

      <!-- Mensajes a leads sin aprobación (misión simulacion-embudo-perfiles, 29/11/2026): prendido por defecto.
           Prendido, ningún mensaje a un lead espera tu confirmación; apagado vuelve el comportamiento anterior. -->
      <div class="mb-3 border rounded p-3">
        <div class="form-check form-switch mb-1">
          <input
            id="lead_mensajes_sin_aprobacion"
            v-model="form.mensajes_sin_aprobacion"
            type="checkbox"
            class="form-check-input"
            role="switch"
            :disabled="saving"
            @change="on_input_change"
          />
          <label class="form-check-label small fw-semibold" for="lead_mensajes_sin_aprobacion">
            Mensajes a leads sin aprobación
          </label>
        </div>
        <p class="form-text small text-muted mb-0">
          Prendido, los mensajes de Martín a los leads salen solos, sin esperar tu confirmación. Si un lead pide hablar
          con una persona, se te escala (aparece en rojo y primero en la lista de chats). Apagado, vuelve a la
          verificación de antes.
        </p>
      </div>

      <!-- Compromisos de contacto y leads de otros medios (misión leads-referidos-compromisos, E2): los tres interruptores nacen apagados. -->
      <div class="mb-3 border rounded p-3">
        <p class="small fw-semibold mb-2">Compromisos de contacto</p>
        <p class="form-text small text-muted mb-2">
          Un compromiso es el próximo contacto acordado con un lead (Juan lo llama el viernes, Martín le escribe el martes).
          Mientras hay uno vigente, el lead no recibe los seguimientos automáticos genéricos; a la hora, el sistema revisa si
          cambió algo y ejecuta lo acordado o lo re-evalúa.
        </p>

        <div class="form-check form-switch mb-2">
          <input
            id="lead_compromisos_activo"
            v-model="form.compromisos_activo"
            type="checkbox"
            class="form-check-input"
            role="switch"
            :disabled="saving"
            @change="on_input_change"
          />
          <label class="form-check-label small fw-semibold" for="lead_compromisos_activo">
            Motor de compromisos
          </label>
        </div>

        <div class="form-check form-switch mb-2">
          <input
            id="lead_compromisos_deteccion_ia"
            v-model="form.compromisos_deteccion_ia"
            type="checkbox"
            class="form-check-input"
            role="switch"
            :disabled="saving || !form.compromisos_activo"
            @change="on_input_change"
          />
          <label class="form-check-label small fw-semibold" for="lead_compromisos_deteccion_ia">
            Detectar con IA lo que el lead dice por WhatsApp («el martes te escribo»)
          </label>
        </div>

        <div class="form-check form-switch mb-2">
          <input
            id="lead_compromisos_envio_automatico"
            v-model="form.compromisos_envio_automatico"
            type="checkbox"
            class="form-check-input"
            role="switch"
            :disabled="saving || !form.compromisos_activo || form.mensajes_sin_aprobacion"
            @change="on_input_change"
          />
          <label class="form-check-label small fw-semibold" for="lead_compromisos_envio_automatico">
            Enviar solos los mensajes del motor
          </label>
        </div>
        <p class="form-text small text-muted mb-2">
          Con el interruptor «Mensajes a leads sin aprobación» prendido, los mensajes del motor salen solos y este
          ajuste no rige. Con el interruptor apagado: si este queda apagado, los mensajes de Martín quedan como
          sugerencia para que los apruebes en la conversación.
        </p>

        <div class="mb-2">
          <label class="form-label small fw-semibold" for="lead_compromiso_plantilla">Plantilla para retomar con la ventana de 24 h cerrada</label>
          <input
            id="lead_compromiso_plantilla"
            v-model="form.compromiso_plantilla"
            type="text"
            class="form-control form-control-sm"
            maxlength="120"
            :disabled="saving"
            @input="on_input_change"
          />
        </div>

        <div>
          <label class="form-label small fw-semibold" for="lead_referido_plantilla">Plantilla del primer contacto a un referido</label>
          <input
            id="lead_referido_plantilla"
            v-model="form.referido_plantilla"
            type="text"
            class="form-control form-control-sm"
            maxlength="120"
            placeholder="Sin plantilla: el alta no manda ningún WhatsApp"
            :disabled="saving"
            @input="on_input_change"
          />
        </div>
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_auto_with_name">Mensaje automático (con nombre)</label>
        <textarea
          id="lead_auto_with_name"
          v-model="form.auto_message_with_name"
          class="form-control form-control-sm"
          rows="2"
          :disabled="saving"
          @input="on_input_change"
        />
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_auto_without_name">Mensaje automático (sin nombre)</label>
        <textarea
          id="lead_auto_without_name"
          v-model="form.auto_message_without_name"
          class="form-control form-control-sm"
          rows="2"
          :disabled="saving"
          @input="on_input_change"
        />
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_ai_suggestion_delay">Demora antes de pedir sugerencia IA (segundos)</label>
        <input
          id="lead_ai_suggestion_delay"
          v-model.number="form.ai_suggestion_delay_seconds"
          type="number"
          class="form-control form-control-sm"
          style="max-width: 8rem"
          :min="ai_suggestion_delay_min"
          :max="ai_suggestion_delay_max"
          :disabled="saving"
          @input="on_input_change"
        />
        <p class="form-text small text-muted mb-0">
          Tras el 2.º mensaje del lead: espera este tiempo sin nuevos mensajes antes de llamar a Claude.
          Entre {{ ai_suggestion_delay_min }} y {{ ai_suggestion_delay_max }} segundos (por defecto 60).
          0 = consulta a Claude de inmediato tras el último mensaje. Cada mensaje nuevo del lead reinicia el contador.
        </p>
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_verificacion_agendamiento_auto_send_delay">
          Demora de auto-envío para mensajes que requieren verificación (minutos)
        </label>
        <input
          id="lead_verificacion_agendamiento_auto_send_delay"
          v-model.number="form.verificacion_agendamiento_auto_send_delay_minutes"
          type="number"
          class="form-control form-control-sm"
          style="max-width: 8rem"
          :min="verificacion_agendamiento_auto_send_delay_min"
          :disabled="saving || form.mensajes_sin_aprobacion"
          @input="on_input_change"
        />
        <p v-if="form.mensajes_sin_aprobacion" class="form-text small text-warning-emphasis mb-1">
          Con «Mensajes a leads sin aprobación» prendido nada espera tu aprobación: este ajuste sólo rige con el
          interruptor apagado.
        </p>
        <p class="form-text small text-muted mb-0">
          Es el único control de demora del sistema. Cuando un mensaje que arma Claude queda marcado para
          verificación —porque el lead tiene activada la verificación de mensajes (la prendió sola el
          interruptor de abajo al entrar al tramo de agenda, o la activaste vos desde la conversación), o
          porque el sistema detectó un problema en ese mensaje— queda esperando tu aprobación en el panel.
          Que Claude se muestre inseguro ya no alcanza: con la verificación apagada en el lead, sale solo. Si nadie lo aprueba dentro de estos minutos,
          se envía solo, como red de seguridad para que el lead no se enfríe. Los mensajes que NO quedan
          marcados se envían al instante, sin esperar: eso incluye los que agendan o cancelan una demo,
          confirman ingreso o marcan no ingreso, si el lead no tiene la verificación activada (ni por el
          interruptor de abajo ni a mano) — se aplican en el momento, sin pasar por acá. La única excepción
          que nunca se auto-envía (espera tu OK sí o sí, sin importar esta demora ni el interruptor de
          abajo) es la de leads derivados a intervención humana. Poné un valor alto (por ejemplo varias
          horas) si querés que, en la práctica, ningún mensaje marcado para verificación salga sin que lo
          revises. Mínimo {{ verificacion_agendamiento_auto_send_delay_min }} minutos (por defecto 30). Sin
          límite superior.
        </p>
      </div>

      <div class="mb-3">
        <div class="form-check">
          <input
            id="lead_auto_activar_verificacion_al_solicitar_disponibilidad"
            v-model="form.auto_activar_verificacion_al_solicitar_disponibilidad"
            type="checkbox"
            class="form-check-input"
            :disabled="saving || form.mensajes_sin_aprobacion"
            @change="on_input_change"
          />
          <label class="form-check-label small" for="lead_auto_activar_verificacion_al_solicitar_disponibilidad">
            Activar sola la verificación de mensajes cuando el lead entra al tramo de agenda
          </label>
        </div>
        <p v-if="form.mensajes_sin_aprobacion" class="form-text small text-warning-emphasis mb-1">
          Con «Mensajes a leads sin aprobación» prendido, ningún mensaje queda esperando verificación: esta opción
          sólo rige con el interruptor apagado.
        </p>
        <p class="form-text small text-muted mb-0">
          Si está activado (por defecto), todo lead que pasa a «Solicita disponibilidad» —o entra directo a un estado posterior del tramo— queda marcado solo
          para verificación: desde ese momento, cada mensaje que arma Claude para ese lead espera tu
          aprobación, y las acciones que agendan o cancelan la demo, confirman ingreso o marcan no ingreso
          también esperan tu OK antes de aplicarse. Es el único momento en que se activa sola, y una sola
          vez, al entrar; si después lo apagás desde la conversación, queda apagado y todo lo que sugiere
          Claude para ese lead sale solo, aunque el lead siga en el tramo de agenda. Si está desactivado, ningún lead se marca
          solo, y esas acciones se aplican en el momento —incluido el efecto real sobre el calendario del
          closer— sin que las revises antes. En los dos casos podés activar o desactivar la verificación
          lead por lead desde el botón del escudo en su conversación: eso no depende de esta opción, y
          siempre gana. Desactivar esta opción tampoco desmarca a los leads que ya quedaron marcados.
        </p>
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_welcome_delay">Demora antes del mensaje de bienvenida (segundos)</label>
        <input
          id="lead_welcome_delay"
          v-model.number="form.welcome_delay_seconds"
          type="number"
          class="form-control form-control-sm"
          style="max-width: 8rem"
          :min="delay_min"
          :max="delay_max"
          :disabled="saving"
          @input="on_input_change"
        />
        <p class="form-text small text-muted mb-0">
          Entre {{ delay_min }} y {{ delay_max }} segundos (por defecto 60).
          0 = envío inmediato del mensaje de bienvenida tras el automático.
        </p>
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_welcome_with_name">Mensaje de bienvenida (con nombre)</label>
        <textarea
          id="lead_welcome_with_name"
          v-model="form.welcome_message_with_name"
          class="form-control form-control-sm"
          rows="6"
          :disabled="saving"
          @input="on_input_change"
        />
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold" for="lead_welcome_without_name">Mensaje de bienvenida (sin nombre)</label>
        <textarea
          id="lead_welcome_without_name"
          v-model="form.welcome_message_without_name"
          class="form-control form-control-sm"
          rows="6"
          :disabled="saving"
          @input="on_input_change"
        />
      </div>

      <button
        type="button"
        class="btn btn-primary btn-sm"
        :disabled="saving || !can_save"
        @click="on_save"
      >
        {{ saving ? 'Guardando…' : 'Guardar' }}
      </button>

      <p v-if="saved_message" class="text-success small mt-2 mb-0">{{ saved_message }}</p>
      <p v-else-if="error_message" class="text-danger small mt-2 mb-0">{{ error_message }}</p>
    </template>
  </div>
</template>

<script>
import api from '@/utils/axios'
import { cached_get, MAX_AGE_SETTINGS } from '@/common-vue/helpers/request_cache_helper'

/** Demora mínima del mensaje de bienvenida: 0 = inmediato (debe coincidir con admin-api). */
const DELAY_MIN_SECONDS = 0

/** Demora máxima del mensaje de bienvenida (debe coincidir con admin-api). */
const DELAY_MAX_SECONDS = 3600

/** Demora mínima antes de pedir sugerencia IA: 0 = inmediato (debe coincidir con admin-api). */
const AI_SUGGESTION_DELAY_MIN_SECONDS = 0

/** Demora máxima antes de pedir sugerencia IA (debe coincidir con admin-api). */
const AI_SUGGESTION_DELAY_MAX_SECONDS = 3600

/** Mínimo para auto-envío en tramo de agendamiento, en minutos: 0 = inmediato (debe coincidir con admin-api). */
const VERIFICACION_AGENDAMIENTO_AUTO_SEND_DELAY_MIN_MINUTES = 0

/**
 * Sección de cuenta: mensajes automáticos de onboarding WhatsApp para leads nuevos.
 */
export default {
  name: 'LeadWhatsappOnboardingSection',
  data() {
    return {
      /** Placeholder devuelto por la API para mostrar en la ayuda. */
      placeholder_nombre: '{nombre}',
      /** Límites de demora de bienvenida (sincronizados con backend). */
      delay_min: DELAY_MIN_SECONDS,
      delay_max: DELAY_MAX_SECONDS,
      /** Límites de demora antes de pedir sugerencia IA (sincronizados con backend). */
      ai_suggestion_delay_min: AI_SUGGESTION_DELAY_MIN_SECONDS,
      ai_suggestion_delay_max: AI_SUGGESTION_DELAY_MAX_SECONDS,
      /** Mínimo de demora en tramo de agendamiento (sin tope superior; sincronizado con backend). */
      verificacion_agendamiento_auto_send_delay_min: VERIFICACION_AGENDAMIENTO_AUTO_SEND_DELAY_MIN_MINUTES,
      /** Valores editables del formulario. */
      form: {
        auto_message_with_name: '',
        auto_message_without_name: '',
        welcome_message_with_name: '',
        welcome_message_without_name: '',
        welcome_delay_seconds: 60,
        ai_suggestion_delay_seconds: 60,
        verificacion_agendamiento_auto_send_delay_minutes: 30,
        auto_activar_verificacion_al_solicitar_disponibilidad: true,
        /* Flujo de entrada nuevo (E2): apagado por defecto. */
        flujo_entrada_activo: false,
        /* Textos precargados de los anuncios, uno por línea. */
        flujo_textos_precargados: '',
        /* Compromisos de contacto (E2): el motor, la detección con IA y el envío automático nacen apagados. */
        /* Mensajes a leads sin aprobación: prendido por defecto (decisión de Lucas, 29/11/2026). */
        mensajes_sin_aprobacion: true,
        compromisos_activo: false,
        compromisos_deteccion_ia: false,
        compromisos_envio_automatico: false,
        /* Plantilla de Meta para retomar con la ventana cerrada, y la del primer contacto a un referido (vacía = sin envío). */
        compromiso_plantilla: 'cc_coord_dia_acordado',
        referido_plantilla: '',
      },
      /** Snapshot persistido para detectar cambios. */
      stored_form: null,
      /** GET inicial en curso. */
      loading: true,
      /** PUT en curso. */
      saving: false,
      /** Mensaje de éxito tras guardar. */
      saved_message: '',
      /** Error de validación o API. */
      error_message: '',
    }
  },
  computed: {
    /**
     * Habilita guardar si hay cambios y la demora está en rango.
     *
     * @returns {boolean}
     */
    can_save() {
      if (!this.stored_form) {
        return false
      }
      const welcome_delay = parseInt(this.form.welcome_delay_seconds, 10)
      const ai_delay = parseInt(this.form.ai_suggestion_delay_seconds, 10)
      const verif_agendamiento_delay = parseInt(this.form.verificacion_agendamiento_auto_send_delay_minutes, 10)
      if (
        isNaN(welcome_delay) ||
        welcome_delay < this.delay_min ||
        welcome_delay > this.delay_max ||
        isNaN(ai_delay) ||
        ai_delay < this.ai_suggestion_delay_min ||
        ai_delay > this.ai_suggestion_delay_max ||
        isNaN(verif_agendamiento_delay) ||
        verif_agendamiento_delay < this.verificacion_agendamiento_auto_send_delay_min
      ) {
        return false
      }
      return JSON.stringify(this.form) !== JSON.stringify(this.stored_form)
    },
    /**
     * Indica si hay cambios sin guardar (para confirmación al salir de Cuenta).
     *
     * @returns {boolean}
     */
    has_unsaved_changes() {
      if (!this.stored_form || this.loading) {
        return false
      }
      return JSON.stringify(this.form) !== JSON.stringify(this.stored_form)
    },
  },
  mounted() {
    this.load_settings()
  },
  methods: {
    /**
     * Parsea segundos de demora permitiendo 0 (no usar `|| default` porque 0 es válido).
     *
     * @param {*} raw Valor crudo de la API.
     * @param {number} fallback Valor por defecto si el parseo falla.
     * @returns {number}
     */
    parse_delay_seconds(raw, fallback) {
      const parsed = parseInt(raw, 10)
      if (isNaN(parsed)) {
        return fallback
      }
      return parsed
    },

    /**
     * Copia un objeto de configuración al formulario local.
     *
     * @param {object} data Respuesta GET/PUT.
     * @returns {void}
     */
    apply_from_response(data) {
      const self = this
      const snapshot = {
        auto_message_with_name: (data && data.auto_message_with_name) || '',
        auto_message_without_name: (data && data.auto_message_without_name) || '',
        welcome_message_with_name: (data && data.welcome_message_with_name) || '',
        welcome_message_without_name: (data && data.welcome_message_without_name) || '',
        welcome_delay_seconds: self.parse_delay_seconds(
          data && data.welcome_delay_seconds,
          60
        ),
        ai_suggestion_delay_seconds: self.parse_delay_seconds(
          data && data.ai_suggestion_delay_seconds,
          60
        ),
        verificacion_agendamiento_auto_send_delay_minutes: self.parse_delay_seconds(
          data && data.verificacion_agendamiento_auto_send_delay_minutes,
          30
        ),
        /* Default true: si el campo faltara en la respuesta, "!!(data && data.x)" convertiría ese
         * default en false y el siguiente "Guardar" persistiría false sin que nadie lo tocara. */
        auto_activar_verificacion_al_solicitar_disponibilidad:
          data && typeof data.auto_activar_verificacion_al_solicitar_disponibilidad !== 'undefined'
            ? !!data.auto_activar_verificacion_al_solicitar_disponibilidad
            : true,
        /* Default false: una API vieja no manda la clave y un «Guardar» no debe prender el flujo. */
        flujo_entrada_activo:
          data && typeof data.flujo_entrada_activo !== 'undefined'
            ? !!data.flujo_entrada_activo
            : false,
        flujo_textos_precargados: (data && data.flujo_textos_precargados) || '',
        /* Default true: una API vieja no manda la clave y un «Guardar» no debe apagar los mensajes sin aprobación. */
        mensajes_sin_aprobacion:
          data && typeof data.mensajes_sin_aprobacion !== 'undefined' ? !!data.mensajes_sin_aprobacion : true,
        /* Default false: una API vieja no manda las claves y un «Guardar» no debe prender el motor. */
        compromisos_activo: data && typeof data.compromisos_activo !== 'undefined' ? !!data.compromisos_activo : false,
        compromisos_deteccion_ia: data && typeof data.compromisos_deteccion_ia !== 'undefined' ? !!data.compromisos_deteccion_ia : false,
        compromisos_envio_automatico:
          data && typeof data.compromisos_envio_automatico !== 'undefined' ? !!data.compromisos_envio_automatico : false,
        compromiso_plantilla: (data && data.compromiso_plantilla) || 'cc_coord_dia_acordado',
        referido_plantilla: (data && data.referido_plantilla) || '',
      }
      self.form = JSON.parse(JSON.stringify(snapshot))
      self.stored_form = JSON.parse(JSON.stringify(snapshot))
      if (data && data.placeholder_nombre) {
        self.placeholder_nombre = data.placeholder_nombre
      }
    },

    /**
     * GET /settings/lead-whatsapp-onboarding.
     *
     * @returns {void}
     */
    load_settings() {
      const self = this
      self.loading = true
      self.error_message = ''
      /* `force`: esta sección es la que GUARDA estos textos, así que siempre lee del servidor.
         Va por cached_get igual para dejar la entrada al día: los que solo leen este setting
         (Agente y la vista de conversación) pueden engancharse al valor sin volver a pedirlo. */
      cached_get('/settings/lead-whatsapp-onboarding', { max_age_ms: MAX_AGE_SETTINGS, force: true })
        .then(function (data) {
          self.apply_from_response(data)
        })
        .catch(function () {
          self.error_message = 'No se pudo cargar la configuración.'
        })
        .then(function () {
          self.loading = false
        })
    },

    /**
     * Limpia mensajes de estado al editar campos.
     *
     * @returns {void}
     */
    on_input_change() {
      this.saved_message = ''
      this.error_message = ''
    },

    /**
     * PUT /settings/lead-whatsapp-onboarding.
     *
     * @returns {void}
     */
    on_save() {
      const self = this
      const welcome_delay = parseInt(self.form.welcome_delay_seconds, 10)
      const ai_delay = parseInt(self.form.ai_suggestion_delay_seconds, 10)
      if (isNaN(welcome_delay) || welcome_delay < self.delay_min || welcome_delay > self.delay_max) {
        self.error_message =
          'La demora del mensaje de bienvenida debe estar entre ' +
          self.delay_min +
          ' y ' +
          self.delay_max +
          ' segundos.'
        return
      }
      if (
        isNaN(ai_delay) ||
        ai_delay < self.ai_suggestion_delay_min ||
        ai_delay > self.ai_suggestion_delay_max
      ) {
        self.error_message =
          'La demora de sugerencia IA debe estar entre ' +
          self.ai_suggestion_delay_min +
          ' y ' +
          self.ai_suggestion_delay_max +
          ' segundos.'
        return
      }

      const verif_agendamiento_delay = parseInt(self.form.verificacion_agendamiento_auto_send_delay_minutes, 10)
      if (
        isNaN(verif_agendamiento_delay) ||
        verif_agendamiento_delay < self.verificacion_agendamiento_auto_send_delay_min
      ) {
        self.error_message =
          'La demora de auto-envío en agendamiento debe ser mayor o igual a ' +
          self.verificacion_agendamiento_auto_send_delay_min +
          ' minutos.'
        return
      }

      const placeholder = self.placeholder_nombre
      if (self.form.auto_message_with_name.indexOf(placeholder) === -1) {
        self.error_message = 'El mensaje automático con nombre debe incluir ' + placeholder + '.'
        return
      }
      if (self.form.welcome_message_with_name.indexOf(placeholder) === -1) {
        self.error_message = 'El mensaje de bienvenida con nombre debe incluir ' + placeholder + '.'
        return
      }

      self.saving = true
      self.saved_message = ''
      self.error_message = ''

      api
        .put('/settings/lead-whatsapp-onboarding', {
          auto_message_with_name: self.form.auto_message_with_name,
          auto_message_without_name: self.form.auto_message_without_name,
          welcome_message_with_name: self.form.welcome_message_with_name,
          welcome_message_without_name: self.form.welcome_message_without_name,
          welcome_delay_seconds: welcome_delay,
          ai_suggestion_delay_seconds: ai_delay,
          verificacion_agendamiento_auto_send_delay_minutes: verif_agendamiento_delay,
          auto_activar_verificacion_al_solicitar_disponibilidad: !!self.form.auto_activar_verificacion_al_solicitar_disponibilidad,
          flujo_entrada_activo: !!self.form.flujo_entrada_activo,
          flujo_textos_precargados: self.form.flujo_textos_precargados,
          mensajes_sin_aprobacion: !!self.form.mensajes_sin_aprobacion,
          compromisos_activo: !!self.form.compromisos_activo,
          compromisos_deteccion_ia: !!self.form.compromisos_deteccion_ia,
          compromisos_envio_automatico: !!self.form.compromisos_envio_automatico,
          compromiso_plantilla: self.form.compromiso_plantilla,
          referido_plantilla: self.form.referido_plantilla,
        })
        .then(function (res) {
          self.apply_from_response(res.data)
          self.saved_message = 'Configuración guardada.'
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
  },
}
</script>
