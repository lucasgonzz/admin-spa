<template>
  <!--
    Ficha de una oportunidad (GET pipeline-opportunities/{id}).

    Arriba el sujeto con su contacto: teléfono, mail y un link a WhatsApp que SOLO abre la app
    (https://wa.me/<dígitos>): el sistema no manda ningún mensaje. Después dónde está (pipeline,
    etapa, días), responsable y próxima acción editables, una nota nueva (con canal y fecha
    opcional), la videollamada del closer si el sujeto es un lead y la tiene, y el historial
    completo, de lo más nuevo a lo más viejo.

    Se abre desde el tablero, el listado, la agenda y la pestaña "Pipelines" del cliente/lead (en
    ese caso encima del modal del cliente, con `stack_level` 1). Cada vez que cambia la
    oportunidad se re-inicializa todo: no queda nada de la anterior.

    Misión embudo-juan-pipeline (E1): si el sujeto es un lead, la ficha tiene «Registrar llamada» y la
    lista «Llamadas» de ese lead (las cargadas a mano y las que el agente asentó desde un audio de
    Juan, E1b, rotuladas «por audio de Juan»). Con el perfil «Sólo Leads» se esconden borrar y el
    responsable, que el backend le niega.
  -->
  <base-modal
    :show="show"
    :title="modal_title"
    size="lg"
    :stack_level="stack_level"
    @close="$emit('close')"
  >
    <div v-if="loading && !opportunity" class="text-center py-5" role="status" aria-live="polite">
      <span class="spinner-border text-primary" aria-hidden="true" />
      <p class="text-muted small mt-2 mb-0">Cargando oportunidad…</p>
    </div>

    <div v-else-if="load_error" class="alert alert-danger mb-0">{{ load_error }}</div>

    <div v-else-if="opportunity" class="pl-ficha">
      <!-- Sujeto y contacto (el nombre ya es el título del modal) -->
      <section class="pl-ficha__block">
        <div class="pl-ficha__subject">
          <p v-if="subject.secondary" class="pl-ficha__secondary mb-0">{{ subject.secondary }}</p>
          <div class="pl-ficha__tags">
            <subject-type-badge :type="opportunity.subject_type" />
            <span v-if="opportunity.subject_type === 'client' && subject.is_active === false" class="pl-ficha__tag">Inactivo</span>
            <span v-if="subject.status_label" class="pl-ficha__tag">{{ subject.status_label }}</span>
          </div>
        </div>
        <p v-if="subject.missing" class="small text-danger mt-2 mb-0">
          El {{ opportunity.subject_type === 'lead' ? 'lead' : 'cliente' }} ya no existe: la oportunidad quedó como historia.
        </p>
        <div class="pl-ficha__contact">
          <a v-if="phone_link" :href="phone_link" class="pl-ficha__contact-item">
            <i class="bi bi-telephone" aria-hidden="true" />{{ subject.phone }}
          </a>
          <a
            v-if="wa_link"
            :href="wa_link"
            target="_blank"
            rel="noopener noreferrer"
            class="pl-ficha__contact-item pl-ficha__contact-item--wa"
            title="Abre WhatsApp con este número. El sistema no manda nada."
          >
            <i class="bi bi-whatsapp" aria-hidden="true" />Abrir WhatsApp
          </a>
          <a v-if="subject.email" :href="'mailto:' + subject.email" class="pl-ficha__contact-item">
            <i class="bi bi-envelope" aria-hidden="true" />{{ subject.email }}
          </a>
          <span v-if="!subject.phone && !subject.email && !subject.missing" class="text-muted small">
            Sin teléfono ni mail cargados.
          </span>
        </div>
      </section>

      <!-- Dónde está -->
      <section class="pl-ficha__block">
        <dl class="pl-ficha__facts">
          <div class="pl-ficha__fact">
            <dt>Pipeline</dt>
            <dd>{{ pipeline_name }}</dd>
          </div>
          <div class="pl-ficha__fact">
            <dt>Etapa</dt>
            <dd class="pl-ficha__stage">
              <stage-tag :stage="opportunity.stage" show_type />
              <span class="text-muted small">{{ days_text }}</span>
            </dd>
          </div>
          <div v-if="is_closed" class="pl-ficha__fact">
            <dt>Cerrada</dt>
            <dd>
              {{ format_datetime(opportunity.closed_at) || '—' }}
              <template v-if="opportunity.lost_reason"> · {{ opportunity.lost_reason }}</template>
            </dd>
          </div>
          <div class="pl-ficha__fact">
            <dt>Alta</dt>
            <dd>{{ format_datetime(opportunity.created_at) || '—' }}</dd>
          </div>
        </dl>
      </section>

      <!--
        Prueba gratuita (misión ficha-lead-prueba): sólo para un lead. Días, fecha de fin y link del sistema; el perfil
        «Sólo Leads» ve los valores y carga el link, pero no cambia días ni fecha. Al guardar la ficha se recarga.
      -->
      <prueba-en-ficha
        v-if="opportunity.subject_type === 'lead' && opportunity.lead_id && !subject.missing"
        :key="'prueba-' + opportunity.lead_id"
        :lead_id="opportunity.lead_id"
        :solo_lectura="es_perfil_solo_leads"
        @cambiada="load(true)"
      />

      <!-- Responsable y próxima acción -->
      <section class="pl-ficha__block pl-ficha__grid" :class="{ 'pl-ficha__grid--single': es_perfil_solo_leads }">
        <div v-if="!es_perfil_solo_leads">
          <label class="form-label mb-1" for="pl-ficha-owner">Responsable</label>
          <select
            id="pl-ficha-owner"
            :key="'owner-' + owner_select_key"
            class="form-select"
            :value="owner_value"
            :disabled="saving_owner"
            @change="change_owner($event.target.value)"
          >
            <option value="">Sin responsable</option>
            <option v-for="admin in owner_options" :key="admin.id" :value="String(admin.id)">{{ admin.name }}</option>
          </select>
        </div>

        <div>
          <p class="form-label mb-1">Próxima acción</p>
          <p v-if="is_closed" class="text-muted small mb-0">Está cerrada: no lleva próxima acción.</p>

          <div v-else-if="!editing_next" class="pl-ficha__next">
            <next-action-text :opportunity="opportunity" />
            <button type="button" class="btn btn-link btn-sm p-0" @click="start_edit_next">
              {{ opportunity.next_action_at ? 'Cambiar' : 'Agregar' }}
            </button>
          </div>

          <div v-else class="pl-ficha__next-edit">
            <div class="pl-ficha__next-inputs">
              <input
                v-model="next_form.date"
                type="date"
                class="form-control form-control-sm"
                :class="{ 'is-invalid': !!next_error('next_action_at') }"
                aria-label="Fecha de la próxima acción"
              />
              <input
                v-model="next_form.time"
                type="time"
                class="form-control form-control-sm"
                aria-label="Hora (opcional)"
                title="Hora (opcional)"
              />
            </div>
            <input
              v-model="next_form.note"
              type="text"
              class="form-control form-control-sm mt-2"
              :class="{ 'is-invalid': !!next_error('next_action_note') }"
              placeholder="Qué hay que hacer"
              aria-label="Nota de la próxima acción"
            />
            <div v-if="next_error('next_action_at')" class="invalid-feedback d-block">{{ next_error('next_action_at') }}</div>
            <div v-if="next_error('next_action_note')" class="invalid-feedback d-block">{{ next_error('next_action_note') }}</div>
            <div class="d-flex flex-wrap gap-2 mt-2">
              <button type="button" class="btn btn-primary btn-sm" :disabled="saving_next" @click="save_next(false)">
                {{ saving_next ? 'Guardando…' : 'Guardar' }}
              </button>
              <button
                v-if="opportunity.next_action_at"
                type="button"
                class="btn btn-outline-secondary btn-sm"
                :disabled="saving_next"
                @click="save_next(true)"
              >
                Quitar
              </button>
              <button type="button" class="btn btn-link btn-sm" :disabled="saving_next" @click="editing_next = false">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Nota nueva -->
      <section class="pl-ficha__block">
        <label class="form-label mb-1" for="pl-ficha-note">Agregar nota</label>
        <textarea
          id="pl-ficha-note"
          v-model="note_form.body"
          rows="2"
          class="form-control"
          :class="{ 'is-invalid': !!note_error('body') }"
          placeholder="Qué se habló, qué quedó pendiente…"
        />
        <div v-if="note_error('body')" class="invalid-feedback d-block">{{ note_error('body') }}</div>
        <div class="pl-ficha__note-options">
          <select
            v-model="note_form.channel"
            class="form-select form-select-sm"
            :class="{ 'is-invalid': !!note_error('channel') }"
            aria-label="Canal"
          >
            <option value="">Sin canal</option>
            <option v-for="channel in channels" :key="channel.value" :value="channel.value">{{ channel.label }}</option>
          </select>
          <input
            v-model="note_form.occurred_at"
            type="datetime-local"
            class="form-control form-control-sm"
            :class="{ 'is-invalid': !!note_error('occurred_at') }"
            aria-label="Cuándo pasó (vacío = ahora)"
            title="Cuándo pasó. Vacío = ahora."
          />
          <button type="button" class="btn btn-outline-primary btn-sm" :disabled="saving_note" @click="add_note">
            {{ saving_note ? 'Guardando…' : 'Agregar nota' }}
          </button>
        </div>
        <div v-if="note_error('channel')" class="invalid-feedback d-block">{{ note_error('channel') }}</div>
        <div v-if="note_error('occurred_at')" class="invalid-feedback d-block">{{ note_error('occurred_at') }}</div>
      </section>

      <!--
        Videollamada (misión embudo-lead-pipelines, 13/10/2026).

        🔴 `call` viene SOLO en la ficha y SOLO para sujetos lead: es la llamada del closer
        (`lead_calls`) de ese lead. En el tablero, los listados y la agenda la clave no existe, y
        una API vieja no la manda nunca — por eso todo el bloque cuelga de `v-if="call"` y no de
        `subject_type`.
      -->
      <section v-if="call" class="pl-ficha__block">
        <h6 class="pl-ficha__heading">Videollamada</h6>
        <div class="pl-ficha__call-meta">
          <span class="pl-ficha__call-when">{{ call_when }}</span>
          <span v-if="call_estado_label" class="pl-ficha__tag">{{ call_estado_label }}</span>
          <a
            v-if="call.meet_url"
            :href="call.meet_url"
            target="_blank"
            rel="noopener noreferrer"
            class="pl-ficha__call-link"
          >
            <i class="bi bi-camera-video" aria-hidden="true" />Abrir Meet
          </a>
        </div>
        <p v-if="!call.call_summary && !call.transcript" class="text-muted small mb-2">La transcripción de la llamada todavía no está disponible.</p>
        <call-summary-panel v-if="call_summary_para_panel" :call_summary="call_summary_para_panel" />
        <!--
          La última llamada todavía no tiene resumen pero una anterior sí (caso típico de «En
          seguimiento» con una segunda llamada agendada): se muestra el de esa, rotulado, para que
          Tomás llegue a la segunda llamada sabiendo qué se habló en la primera.
        -->
        <div v-if="call.previous_summary && call.previous_summary.call_summary" class="mt-3">
          <p class="small text-secondary mb-2">Resumen de la llamada anterior<span v-if="previous_when"> ({{ previous_when }})</span></p>
          <call-summary-panel :call_summary="call.previous_summary.call_summary" />
        </div>
        <!-- La ficha de la oportunidad no tiene la conversación ni el resumen de la demo: eso está en el lead. -->
        <router-link v-if="lead_link" :to="lead_link" class="pl-ficha__call-link mt-2">
          <i class="bi bi-person-lines-fill" aria-hidden="true" />Ver el lead
        </router-link>
      </section>

      <!--
        Videos y transcripciones que grabó el bot (misión videollamada-grabar-video): sólo para un lead y fuera de «Videollamada», que depende
        de `call`. Las transcripciones que ya se leen arriba (última y anterior) se omiten. Sin nada grabado no se ve.
      -->
      <videos-de-la-videollamada
        v-if="opportunity.subject_type === 'lead' && opportunity.lead_id"
        :key="'videos-' + opportunity.lead_id"
        class="pl-ficha__block"
        :lead_id="opportunity.lead_id"
        :con_transcripciones="true"
        :omitir_llamada_id="llamadas_con_transcripcion_a_la_vista"
      />

      <!--
        Próximo contacto acordado (misión leads-referidos-compromisos, E2): sólo para un lead. Juan lo ve, lo reprograma y lo cancela.
      -->
      <compromiso-vigente v-if="opportunity && opportunity.subject_type === 'lead' && opportunity.lead_id" ref="compromiso_vigente" :lead_id="opportunity.lead_id" />

      <!--
        Diagnóstico web (misión formulario-calificacion-leads): resultado y respuestas del cuestionario de la
        landing, sólo para un lead. La tarjeta se oculta sola si no hay cuestionarios o la API es vieja (404).
      -->
      <cuestionario-card v-if="opportunity && opportunity.subject_type === 'lead' && opportunity.lead_id" :lead-id="opportunity.lead_id" />

      <!--
        Cómo llegó (misión leads-referidos-compromisos, E1): sólo para un lead que NO llegó por un anuncio ni por la
        web (referido, WhatsApp de Lucas, llamada). Juan lo lee antes de llamar: de dónde vino, quién lo recomendó y
        lo que ya se habló. Viene de GET lead/{id}; si el pedido falla o el lead es común, el bloque no se muestra.
      -->
      <section v-if="como_llego" class="pl-ficha__block">
        <h6 class="pl-ficha__heading">Cómo llegó</h6>
        <p class="pl-calls__line mb-1"><strong>{{ como_llego.origen_label }}</strong><template v-if="como_llego.referido"> · referido por {{ como_llego.referido }}</template></p>
        <details v-if="como_llego.contexto" class="pl-calls__transcript">
          <summary>Ver lo que ya se habló</summary>
          <p class="pl-ficha__prewrap">{{ como_llego.contexto }}</p>
        </details>
      </section>

      <!--
        Llamadas del lead (misión embudo-juan-pipeline). Vienen de GET lead/{id}/llamadas, las últimas
        20. Si la API es vieja (404) o el pedido falla, la lista queda vacía y el bloque no se muestra.
        `origen = audio_juan` son las que el agente cargó desde un audio de Juan (E1b): se rotulan y
        dicen quién las cargó; la transcripción completa se despliega a pedido.
      -->
      <section v-if="llamadas.length" class="pl-ficha__block">
        <h6 class="pl-ficha__heading">Llamadas</h6>
        <ul class="pl-calls">
          <li v-for="llamada in llamadas" :key="llamada.id" class="pl-calls__item">
            <p class="pl-calls__head">
              <strong>{{ llamada_titulo(llamada) }}</strong>
              <span v-if="llamada.origen === 'audio_juan'" class="pl-ficha__tag">por audio de Juan</span>
            </p>
            <p v-if="llamada.cotizado" class="pl-calls__line">Cotizado: {{ llamada.cotizado }}</p>
            <p v-if="llamada.motivo" class="pl-calls__line">Motivo: {{ llamada.motivo }}</p>
            <p v-if="llamada.proxima_llamada_at" class="pl-calls__line">Volver a llamar: {{ format_datetime(llamada.proxima_llamada_at) }}</p>
            <p v-if="llamada.notas" class="pl-calls__notes">{{ llamada.notas }}</p>
            <details v-if="llamada.transcripcion" class="pl-calls__transcript">
              <summary>Ver la transcripción</summary>
              <p>{{ llamada.transcripcion }}</p>
            </details>
            <!-- La grabación de la llamada (E3): estado, resumen, transcripción plegada, «Reintentar» y, si no hay o quedó cortada, «Subir la grabación». También la usa Juan. -->
            <grabacion-de-llamada :llamada="llamada" :lead_id="opportunity.lead_id" @cambio="on_grabacion_cambio" />
            <p class="pl-calls__meta">
              {{ llamada.admin && llamada.admin.name ? llamada.admin.name : 'Sin operador' }}
              <template v-if="llamada.cargada_por && llamada.cargada_por.name"> · cargada por {{ llamada.cargada_por.name }}</template>
              · {{ format_datetime(llamada.created_at) }}
            </p>
          </li>
        </ul>
      </section>

      <!--
        Conversaciones de WhatsApp (misión wa-conversaciones-lead): un botón por canal (agente de leads, soporte,
        Mi WhatsApp) y «Todo junto». Cada uno abre el panel lateral de sólo lectura. Sin la API nueva no se muestra.
      -->
      <conversation-channels
        v-if="opportunity"
        :opportunity_id="opportunity_id"
        :refresh_key="activities.length"
        @cargado="conversation_summary = $event"
        @abrir="open_conversation"
      />

      <!-- Historial -->
      <section class="pl-ficha__block pl-ficha__block--last">
        <h6 class="pl-ficha__heading">Historial</h6>
        <p v-if="!activities.length" class="text-muted small mb-0">Sin actividad todavía.</p>
        <ol v-else class="pl-timeline">
          <li v-for="activity in activities" :key="activity.id" class="pl-timeline__item">
            <span class="pl-timeline__icon" aria-hidden="true">
              <i class="bi" :class="activity_icon(activity)" />
            </span>
            <div class="pl-timeline__body">
              <div class="pl-timeline__head">
                <span class="pl-timeline__title">{{ activity_title(activity) }}</span>
                <button
                  v-if="activity.type === 'note'"
                  type="button"
                  class="btn btn-link btn-sm p-0 pl-timeline__delete"
                  title="Borrar esta nota"
                  aria-label="Borrar esta nota"
                  :disabled="deleting_activity_id === activity.id"
                  @click="delete_note(activity)"
                >
                  <i class="bi bi-trash" aria-hidden="true" />
                </button>
              </div>
              <p v-if="activity_change_text(activity)" class="pl-timeline__change mb-1">{{ activity_change_text(activity) }}</p>
              <p v-if="activity.body" class="pl-timeline__text mb-1">{{ activity.body }}</p>
              <dl v-if="activity_values(activity).length" class="pl-timeline__values mb-1">
                <div v-for="(item, index) in activity_values(activity)" :key="index" class="pl-timeline__value">
                  <dt>{{ item.label }}</dt>
                  <dd>{{ item.text }}</dd>
                </div>
              </dl>
              <p class="pl-timeline__meta mb-0">
                {{ activity.admin && activity.admin.name ? activity.admin.name : 'Sistema' }}
                · {{ format_datetime(activity.occurred_at) }}
              </p>
            </div>
          </li>
        </ol>
      </section>
    </div>

    <!-- Mover desde la ficha: se abre encima (el modal se teletransporta al body igual). -->
    <move-modal
      v-if="move.show && opportunity"
      :key="'ficha-move-' + move.key"
      :show="true"
      :opportunity="opportunity"
      :pipeline="opportunity.pipeline"
      :stack_level="stack_level + 1"
      @close="move.show = false"
      @moved="on_moved"
      @rule-error="load(true)"
    />

    <!-- Registrar llamada desde la ficha: se abre encima, como el de mover. -->
    <registrar-llamada-modal
      v-if="llamada_modal.show && puede_registrar_llamada"
      :key="'ficha-llamada-' + llamada_modal.key"
      :show="true"
      :lead_id="opportunity.lead_id"
      :lead_name="modal_title"
      :stack_level="stack_level + 1"
      @close="llamada_modal.show = false"
      @registrada="on_call_registered"
    />

    <!-- Panel lateral de la conversación: encima de esta ficha (su z-index sale de stack_level). -->
    <conversation-sidebar
      v-if="conversation_canal"
      :opportunity_id="opportunity_id"
      :canal="conversation_canal"
      :resumen="conversation_summary"
      :stack_level="stack_level"
      @close="conversation_canal = null"
    />

    <template #footer>
      <div class="d-flex w-100 align-items-center flex-wrap gap-2">
        <button
          v-if="opportunity && !es_perfil_solo_leads"
          type="button"
          class="btn btn-outline-danger"
          :disabled="deleting"
          @click="delete_opportunity"
        >
          {{ deleting ? 'Borrando…' : 'Borrar' }}
        </button>
        <div class="ms-auto d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-secondary" @click="$emit('close')">Cerrar</button>
          <button
            v-if="puede_registrar_llamada"
            type="button"
            class="btn btn-outline-primary"
            @click="open_llamada"
          >
            <i class="bi bi-telephone-plus me-1" aria-hidden="true" />Registrar llamada
          </button>
          <button
            v-if="opportunity"
            type="button"
            class="btn btn-primary"
            :disabled="!opportunity.pipeline"
            @click="open_move"
          >
            <i class="bi bi-arrow-left-right me-1" aria-hidden="true" />Mover
          </button>
        </div>
      </div>
    </template>
  </base-modal>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import BaseModal from '@/components/ui/BaseModal.vue'
// 🔴 Compartido con la pestaña Resumen del lead, que es su primer uso: acá se consume tal cual.
import CallSummaryPanel from '@/components/lead/resumen/CallSummaryPanel.vue'
import CompromisoVigente from '@/components/lead/CompromisoVigente.vue'
import CuestionarioCard from '@/components/lead/CuestionarioCard.vue'
import PruebaEnFicha from '@/components/prueba/PruebaEnFicha.vue'
import ConversationChannels from '@/components/pipeline/ConversationChannels.vue'
import ConversationSidebar from '@/components/pipeline/conversation-sidebar/Index.vue'
import GrabacionDeLlamada from '@/components/lead/GrabacionDeLlamada.vue'
import VideosDeLaVideollamada from '@/components/lead/VideosDeLaVideollamada.vue'
import MoveModal from '@/components/pipeline/MoveModal.vue'
import RegistrarLlamadaModal from '@/components/lead/RegistrarLlamadaModal.vue'
import NextActionText from '@/components/pipeline/NextActionText.vue'
import StageTag from '@/components/pipeline/StageTag.vue'
import SubjectTypeBadge from '@/components/pipeline/SubjectTypeBadge.vue'
import { es_solo_leads } from '@/utils/solo_leads'
import { llamadas_ya_mostradas } from '@/utils/videos_de_videollamada'
import { ORIGENES } from '@/utils/alta_externa'
import {
  first_error,
  format_field_value,
  show_toast,
  tel_url,
  validation_errors,
  whatsapp_url,
} from '@/components/pipeline/pipeline_helpers'
import {
  build_next_action_value,
  datetime_local_to_api,
  format_datetime,
  split_for_inputs,
} from '@/utils/pipeline_dates'

/**
 * Íconos de las notas según el canal. Solo el ícono: la etiqueta sale del catálogo del back, y un
 * canal que no esté acá cae al ícono genérico.
 */
const CHANNEL_ICONS = {
  call: 'bi-telephone',
  whatsapp: 'bi-whatsapp',
  meeting: 'bi-camera-video',
  email: 'bi-envelope',
  in_person: 'bi-people',
  other: 'bi-chat-left-text',
}

/**
 * Ordena el historial de lo más nuevo a lo más viejo (una nota puede cargarse con fecha pasada).
 *
 * @param {Array<Object>} list
 * @returns {Array<Object>}
 */
function sort_activities(list) {
  return list.slice().sort(function (a, b) {
    const a_when = String(a.occurred_at || '')
    const b_when = String(b.occurred_at || '')
    if (a_when !== b_when) {
      return a_when < b_when ? 1 : -1
    }
    return Number(b.id) - Number(a.id)
  })
}

/**
 * Etiquetas de respaldo de los tipos de actividad del historial (las de `PipelineActivity::TYPE_LABELS`): el
 * perfil «Sólo Leads» no recibe `activity_types` en el meta y el título saldría crudo («owner», «next_action»).
 */
const ETIQUETAS_DE_ACTIVIDAD = {
  created: 'Alta',
  stage_change: 'Cambio de etapa',
  note: 'Nota',
  next_action: 'Próxima acción',
  owner: 'Responsable',
}

/**
 * Ficha de la oportunidad.
 */
export default {
  name: 'PipelineOpportunityModal',
  components: { BaseModal, CallSummaryPanel, CompromisoVigente, CuestionarioCard, ConversationChannels, ConversationSidebar, GrabacionDeLlamada, MoveModal, PruebaEnFicha, RegistrarLlamadaModal, NextActionText, StageTag, SubjectTypeBadge, VideosDeLaVideollamada },
  props: {
    /** Visibilidad del modal. */
    show: { type: Boolean, default: true },
    /** Oportunidad a mostrar. */
    opportunity_id: { type: [Number, String], required: true },
    /** Nivel de apilamiento (1 cuando se abre encima del modal del cliente/lead). */
    stack_level: { type: Number, default: 0 },
  },
  emits: ['close', 'changed', 'deleted', 'registrada'],
  data() {
    return this.initial_state()
  },
  computed: {
    /**
     * true para el perfil «Sólo Leads» (Juan): no puede borrar la oportunidad ni cambiar el responsable.
     * La decisión es de `solo_leads.js`.
     * @returns {boolean}
     */
    es_perfil_solo_leads() {
      return es_solo_leads(this.$store.state.auth.admin)
    },
    /**
     * true si se puede registrar una llamada desde la ficha: la oportunidad es de un lead que todavía
     * existe y sigue abierta (en una cerrada, el tablero tampoco ofrece el botón).
     * @returns {boolean}
     */
    puede_registrar_llamada() {
      const opportunity = this.opportunity
      if (!opportunity || opportunity.subject_type !== 'lead' || !opportunity.lead_id || this.subject.missing) {
        return false
      }
      return !this.is_closed
    },
    /** @returns {Object} */
    subject() {
      return (this.opportunity && this.opportunity.subject) || {}
    },
    /** @returns {string} */
    modal_title() {
      if (!this.opportunity) {
        return 'Oportunidad'
      }
      return this.subject.name || 'Oportunidad'
    },
    /** @returns {string} */
    pipeline_name() {
      const pipeline = this.opportunity && this.opportunity.pipeline
      if (!pipeline) {
        return '—'
      }
      return pipeline.archived_at ? pipeline.name + ' (archivado)' : pipeline.name
    },
    /** @returns {boolean} */
    is_closed() {
      const stage = this.opportunity && this.opportunity.stage
      return !!stage && stage.type !== 'open'
    },
    /** @returns {string} */
    days_text() {
      const days = Number(this.opportunity && this.opportunity.days_in_stage)
      if (isNaN(days)) {
        return ''
      }
      return '· ' + days + (days === 1 ? ' día' : ' días') + ' en la etapa'
    },
    /** @returns {string} */
    phone_link() {
      return tel_url(this.subject.phone)
    },
    /** @returns {string} */
    wa_link() {
      return whatsapp_url(this.subject.phone)
    },
    /** @returns {Array<Object>} */
    channels() {
      return this.$store.state.pipeline.meta.channels || []
    },
    /** @returns {Array<Object>} */
    admins() {
      return this.$store.state.pipeline.admins || []
    },
    /**
     * Operadores del selector. Si el responsable actual ya no está en la lista (un admin dado de
     * baja), se agrega igual para que el selector lo muestre en vez de quedar en blanco.
     * @returns {Array<Object>}
     */
    owner_options() {
      const list = this.admins.slice()
      const owner = this.opportunity && this.opportunity.owner
      if (owner && owner.id && !list.some(function (a) { return Number(a.id) === Number(owner.id) })) {
        list.push(owner)
      }
      return list
    },
    /** @returns {string} */
    owner_value() {
      const id = this.opportunity && this.opportunity.owner_admin_id
      return id === null || id === undefined ? '' : String(id)
    },
    /**
     * La videollamada del closer, o null. Solo la ficha la trae, y solo para sujetos lead: con una
     * API vieja la clave no existe (`undefined`) y el bloque entero no se muestra.
     * @returns {Object|null}
     */
    call() {
      return (this.opportunity && this.opportunity.call) || null
    },
    /**
     * Lo que se le pasa a `CallSummaryPanel`: el resumen si existe; si no, la transcripción cruda
     * envuelta como `transcripcion_completa`, así el panel muestra solo el bloque plegable con
     * "Copiar". Es el caso normal desde que las llamadas ya no se resumen; la API manda
     * `transcript` justamente para eso. Sin ninguna de las dos, null.
     * @returns {Object|string|null}
     */
    call_summary_para_panel() {
      if (!this.call) {
        return null
      }
      if (this.call.call_summary) {
        /* Un resumen viejo puede no traer `transcripcion_completa`: se completa con la cruda. */
        const resumen = this.call.call_summary
        if (typeof resumen === 'object' && !resumen.transcripcion_completa && this.call.transcript) {
          return Object.assign({}, resumen, { transcripcion_completa: this.call.transcript })
        }
        return resumen
      }
      if (this.call.transcript) {
        return { transcripcion_completa: this.call.transcript }
      }
      return null
    },
    /** Ids de las llamadas cuya transcripción ya se lee arriba (no se repiten en la lista). */
    llamadas_con_transcripcion_a_la_vista() {
      return llamadas_ya_mostradas(this.call)
    },
    /**
     * Fecha de la llamada anterior cuyo resumen se muestra, o '' si no hay.
     * @returns {string}
     */
    previous_when() {
      const prev = this.call && this.call.previous_summary
      if (!prev) {
        return ''
      }
      return format_datetime(prev.scheduled_at) || format_datetime(prev.started_at) || ''
    },
    /**
     * Cuándo fue (o va a ser) la llamada: lo agendado, y si no hay, cuándo arrancó de verdad.
     * Un guión antes que un hueco, igual que el resto de la ficha.
     * @returns {string}
     */
    call_when() {
      if (!this.call) {
        return '—'
      }
      return format_datetime(this.call.scheduled_at) || format_datetime(this.call.started_at) || '—'
    },
    /**
     * Estado de la llamada en castellano. Un valor que no conozcamos se muestra crudo: si el back
     * suma un estado, es mejor que se vea a que desaparezca.
     * @returns {string}
     */
    call_estado_label() {
      const estado = this.call && this.call.estado
      if (estado === 'completada') {
        return 'Hecha'
      }
      if (estado === 'pendiente') {
        return 'Pendiente'
      }
      return estado === null || estado === undefined ? '' : String(estado)
    },
    /**
     * Destino del link "Ver el lead", o null si no hay a dónde ir (sin `lead_id`, o el lead ya se
     * borró y la oportunidad quedó como historia: mandar a `?lead_id=` de algo inexistente abriría
     * un modal vacío).
     * @returns {Object|null}
     */
    lead_link() {
      const lead_id = this.opportunity && this.opportunity.lead_id
      if (!lead_id || this.subject.missing) {
        return null
      }
      return { name: 'leads', query: { lead_id: String(lead_id) } }
    },
  },
  watch: {
    /** Otra oportunidad: todo de cero y se vuelve a cargar. */
    opportunity_id: function (new_id, old_id) {
      if (String(new_id) !== String(old_id)) {
        Object.assign(this.$data, this.initial_state())
        this.load(false)
      }
    },
  },
  created() {
    this.$store.dispatch('pipeline/fetch_meta')
    // El perfil «Sólo Leads» no puede listar admins (403) y no ve el selector de responsable.
    if (!this.es_perfil_solo_leads) {
      this.$store.dispatch('pipeline/fetch_admins')
    }
    this.load(false)
  },
  methods: {
    format_datetime,

    /**
     * Estado inicial completo de la ficha (también se usa para limpiarla al cambiar de oportunidad).
     * @returns {Object}
     */
    initial_state() {
      return {
        /** Oportunidad cargada (con `pipeline` completo y el contacto del sujeto). */
        opportunity: null,
        /** Historial, de lo más nuevo a lo más viejo. */
        activities: [],
        loading: false,
        load_error: null,
        /** Cambio de responsable en curso. */
        saving_owner: false,
        /** Se incrementa para volver el selector al valor guardado si el PUT falla. */
        owner_select_key: 0,
        /** Edición de la próxima acción. */
        editing_next: false,
        next_form: { date: '', time: '', note: '' },
        next_errors: {},
        saving_next: false,
        /** Nota nueva. */
        note_form: { body: '', channel: '', occurred_at: '' },
        note_errors: {},
        saving_note: false,
        /** Nota que se está borrando. */
        deleting_activity_id: null,
        /** Borrado de la oportunidad. */
        deleting: false,
        /** Modal de mover abierto desde la ficha. */
        move: { show: false, key: 0 },
        /** Modal «Registrar llamada» abierto desde la ficha. */
        llamada_modal: { show: false, key: 0 },
        /** Llamadas del lead, de la más nueva a la más vieja (`GET lead/{id}/llamadas`). */
        llamadas: [],
        /** Cómo llegó el lead si es de otro medio: `{origen_label, referido, contexto}`; null si es un lead común. */
        como_llego: null,
        /** Canal abierto en el panel lateral de conversaciones de WhatsApp (null = cerrado). */
        conversation_canal: null,
        /** Resumen por canal que cargó `ConversationChannels` (lo usa el panel para sus pestañas). */
        conversation_summary: null,
      }
    },

    /**
     * Abre el panel lateral de conversaciones de WhatsApp con el canal elegido.
     *
     * @param {string} canal lead, soporte, personal o todo.
     */
    open_conversation(canal) {
      this.conversation_canal = canal
    },

    /**
     * GET pipeline-opportunities/{id}. Con `silent` no muestra el spinner (recarga en segundo plano
     * después de borrar una nota) y avisa al padre con la versión nueva.
     *
     * @param {boolean} silent
     * @returns {Promise}
     */
    load(silent) {
      const self = this
      const id = this.opportunity_id
      if (!id) {
        return Promise.resolve()
      }
      if (!silent) {
        this.loading = true
        this.load_error = null
      }
      return api
        .get('/pipeline-opportunities/' + id)
        .then(function (res) {
          if (String(id) !== String(self.opportunity_id)) {
            return
          }
          const data = res.data || {}
          self.opportunity = data.opportunity || null
          self.activities = sort_activities(Array.isArray(data.activities) ? data.activities : [])
          self.loading = false
          self.load_llamadas()
          self.load_como_llego()
          if (silent && self.opportunity) {
            self.$emit('changed', self.opportunity)
          }
        })
        .catch(function (error) {
          if (String(id) !== String(self.opportunity_id)) {
            return
          }
          self.loading = false
          if (!silent) {
            self.load_error = resolve_error_message(error)
          }
        })
    },

    /**
     * Pide las llamadas del lead (sólo si la oportunidad es de un lead). Es información de apoyo: si
     * falla (por ejemplo, una API que todavía no la tiene) la lista queda como estaba y no se avisa.
     */
    load_llamadas() {
      const self = this
      const opportunity = this.opportunity
      if (!opportunity || opportunity.subject_type !== 'lead' || !opportunity.lead_id) {
        return
      }
      const lead_id = opportunity.lead_id
      api
        .get('/lead/' + lead_id + '/llamadas', {
          // Contra un admin-api que todavía no tiene la ruta (404) la lista simplemente no se muestra;
          // un 500 sí sigue avisando. `silent_error_statuses` lo lee el interceptor de axios.
          silent_error_statuses: [404, 405],
        })
        .then(function (res) {
          if (!self.opportunity || Number(self.opportunity.lead_id) !== Number(lead_id)) {
            return
          }
          const data = res.data || {}
          self.llamadas = Array.isArray(data.models) ? data.models : []
        })
        .catch(function () {
          return null
        })
    },

    /**
     * Pide el lead para armar «Cómo llegó» (sólo si la oportunidad es de un lead). Es información de apoyo: si falla
     * o el lead no es de otro medio, el bloque no se muestra y no se avisa.
     */
    load_como_llego() {
      const self = this
      const opportunity = this.opportunity
      if (!opportunity || opportunity.subject_type !== 'lead' || !opportunity.lead_id) {
        return
      }
      const lead_id = opportunity.lead_id
      /* Etiquetas de los orígenes externos (las mismas de `utils/alta_externa.js`) y de los que calcula el sistema. */
      const etiquetas = { anuncio_whatsapp: 'Anuncio de WhatsApp', landing: 'Web', instagram: 'Instagram' }
      ORIGENES.forEach(function (origen) {
        etiquetas[origen.value] = origen.label
      })
      api
        .get('/lead/' + lead_id, { silent_error_statuses: [404, 405] })
        .then(function (res) {
          if (!self.opportunity || Number(self.opportunity.lead_id) !== Number(lead_id)) {
            return
          }
          const lead = (res.data && res.data.model) || {}
          const cliente = lead.referido_por_client || null
          const nombre_cliente = cliente ? (cliente.company_name && cliente.company_name !== cliente.name ? cliente.name + ' (' + cliente.company_name + ')' : cliente.name) : ''
          const referido = nombre_cliente || lead.referido_por_texto || ''
          const contexto = lead.contexto_previo || ''
          const es_externo = ORIGENES.some(function (origen) {
            return origen.value === lead.origen
          })
          /* Se muestra si llegó por otro medio o si, aun con origen real (anuncio, web), se le completó quién lo refirió o lo ya hablado. */
          if (!es_externo && !referido && !contexto) {
            self.como_llego = null
            return
          }
          self.como_llego = {
            origen_label: etiquetas[lead.origen] || 'Sin dato',
            referido: referido,
            contexto: contexto,
          }
        })
        .catch(function () {
          return null
        })
    },

    /**
     * Título de una llamada en la lista: si atendió y cómo terminó, o «No atendió».
     *
     * @param {Object} llamada Llamada de `GET lead/{id}/llamadas`.
     * @returns {string}
     */
    llamada_titulo(llamada) {
      if (!llamada.atendio) {
        return 'No atendió'
      }
      return 'Atendió · ' + (llamada.resultado_label || llamada.resultado || 'sin resultado')
    },

    /**
     * Una grabación terminó de transcribirse (o se reintentó): puede haber dejado un compromiso nuevo, así que se vuelven a leer el
     * compromiso vigente y las llamadas.
     */
    on_grabacion_cambio() {
      if (this.$refs.compromiso_vigente) {
        this.$refs.compromiso_vigente.cargar()
      }
      this.load_llamadas()
    },

    /** Abre el modal «Registrar llamada» encima de la ficha. */
    open_llamada() {
      this.llamada_modal = { show: true, key: this.llamada_modal.key + 1 }
    },

    /**
     * La llamada quedó registrada: la ficha toma la tarjeta ya movida, recarga el historial (la llamada
     * deja una nota) y las llamadas, y le avisa al tablero para que cambie de columna y recargue
     * «Mis tareas».
     *
     * @param {{ llamada: (Object|null), oportunidad: (Object|null) }} payload
     */
    on_call_registered(payload) {
      this.llamada_modal = { show: false, key: this.llamada_modal.key }
      this.apply_opportunity(payload && payload.oportunidad)
      this.load(true)
      /* La llamada pudo cumplir, reemplazar o crear el compromiso: se vuelve a leer para no mostrar el viejo. */
      if (this.$refs.compromiso_vigente) {
        this.$refs.compromiso_vigente.cargar()
      }
      this.$emit('registrada', payload)
    },

    /**
     * Aplica la oportunidad que devolvió una escritura. El back devuelve en move, notas y PUT la
     * misma forma completa de la ficha (contacto del sujeto y `pipeline` con sus etapas), así que
     * normalmente reemplaza todo. Si alguna respuesta llegara sin el pipeline o sin el contacto, se
     * conservan los de la ficha en vez de dejarla sin etapas para mover o sin teléfono.
     *
     * @param {Object|null} updated
     */
    apply_opportunity(updated) {
      if (!updated) {
        return
      }
      const current = this.opportunity || {}
      const merged = Object.assign({}, current, updated)
      if (!updated.pipeline || !Array.isArray(updated.pipeline.stages)) {
        merged.pipeline = current.pipeline
      }
      const current_subject = current.subject || {}
      const subject = Object.assign({}, current_subject, updated.subject || {})
      if (!subject.phone && current_subject.phone) {
        subject.phone = current_subject.phone
      }
      if (!subject.email && current_subject.email) {
        subject.email = current_subject.email
      }
      merged.subject = subject
      this.opportunity = merged
      this.$emit('changed', merged)
    },

    /**
     * Suma actividades nuevas al historial sin duplicar.
     *
     * @param {Array<Object>} new_activities
     */
    add_activities(new_activities) {
      const list = Array.isArray(new_activities) ? new_activities.filter(Boolean) : []
      if (!list.length) {
        return
      }
      const ids = list.map(function (a) { return Number(a.id) })
      const rest = this.activities.filter(function (a) {
        return ids.indexOf(Number(a.id)) === -1
      })
      this.activities = sort_activities(rest.concat(list))
    },

    /**
     * @param {string} key
     * @returns {string}
     */
    next_error(key) {
      return first_error(this.next_errors, key)
    },

    /**
     * @param {string} key
     * @returns {string}
     */
    note_error(key) {
      return first_error(this.note_errors, key)
    },

    /**
     * PUT con el responsable nuevo ("" = sin responsable).
     *
     * @param {string} value
     */
    change_owner(value) {
      const self = this
      if (!this.opportunity) {
        return
      }
      this.saving_owner = true
      api
        .put('/pipeline-opportunities/' + this.opportunity.id, {
          owner_admin_id: value === '' ? null : Number(value),
        })
        .then(function (res) {
          const data = res.data || {}
          self.saving_owner = false
          self.apply_opportunity(data.opportunity)
          self.add_activities(data.activities)
          show_toast('Responsable actualizado.')
        })
        .catch(function () {
          self.saving_owner = false
          // El selector vuelve a mostrar el responsable guardado.
          self.owner_select_key = self.owner_select_key + 1
        })
    },

    /**
     * Abre la edición de la próxima acción con los valores actuales.
     */
    start_edit_next() {
      const split = split_for_inputs(this.opportunity.next_action_at)
      this.next_form = { date: split.date, time: split.time, note: this.opportunity.next_action_note || '' }
      this.next_errors = {}
      this.editing_next = true
    },

    /**
     * PUT de la próxima acción: `Y-m-d` sin hora, `Y-m-d H:i` con hora, o null para quitarla.
     *
     * @param {boolean} clear true = quitar la próxima acción.
     */
    save_next(clear) {
      const self = this
      if (!this.opportunity || this.saving_next) {
        return
      }
      const payload = clear
        ? { next_action_at: null, next_action_note: null }
        : {
          next_action_at: build_next_action_value(this.next_form.date, this.next_form.time),
          next_action_note: this.next_form.note.trim() !== '' ? this.next_form.note.trim() : null,
        }
      this.saving_next = true
      this.next_errors = {}
      api
        .put('/pipeline-opportunities/' + this.opportunity.id, payload)
        .then(function (res) {
          const data = res.data || {}
          self.saving_next = false
          self.editing_next = false
          self.apply_opportunity(data.opportunity)
          self.add_activities(data.activities)
          show_toast(clear ? 'Próxima acción quitada.' : 'Próxima acción guardada.')
        })
        .catch(function (error) {
          self.saving_next = false
          self.next_errors = validation_errors(error)
        })
    },

    /**
     * POST de una nota. El canal y la fecha son opcionales (sin fecha = ahora); que la fecha no
     * sea futura lo valida el back.
     */
    add_note() {
      const self = this
      if (!this.opportunity || this.saving_note) {
        return
      }
      const payload = { body: this.note_form.body.trim() }
      if (this.note_form.channel) {
        payload.channel = this.note_form.channel
      }
      const occurred_at = datetime_local_to_api(this.note_form.occurred_at)
      if (occurred_at) {
        payload.occurred_at = occurred_at
      }
      this.saving_note = true
      this.note_errors = {}
      api
        .post('/pipeline-opportunities/' + this.opportunity.id + '/notes', payload)
        .then(function (res) {
          const data = res.data || {}
          self.saving_note = false
          self.note_form = { body: '', channel: '', occurred_at: '' }
          self.add_activities([data.activity])
          self.apply_opportunity(data.opportunity)
          show_toast('Nota agregada.')
        })
        .catch(function (error) {
          self.saving_note = false
          self.note_errors = validation_errors(error)
        })
    },

    /**
     * DELETE de una nota (el back solo deja borrar notas; el historial de etapas no se borra).
     * Después se recarga la ficha en segundo plano para que la "última actividad" quede al día.
     *
     * @param {Object} activity
     */
    delete_note(activity) {
      const self = this
      if (!activity || this.deleting_activity_id) {
        return
      }
      if (!window.confirm('¿Borrar esta nota del historial?')) {
        return
      }
      this.deleting_activity_id = activity.id
      api
        .delete('/pipeline-activities/' + activity.id)
        .then(function () {
          self.deleting_activity_id = null
          self.activities = self.activities.filter(function (a) {
            return Number(a.id) !== Number(activity.id)
          })
          show_toast('Nota borrada.')
          self.load(true)
        })
        .catch(function () {
          self.deleting_activity_id = null
        })
    },

    /**
     * DELETE de la oportunidad (con todo su historial), previa confirmación.
     */
    delete_opportunity() {
      const self = this
      if (!this.opportunity || this.deleting) {
        return
      }
      const pipeline = this.opportunity.pipeline ? ' en «' + this.opportunity.pipeline.name + '»' : ''
      const ok = window.confirm(
        '¿Borrar la oportunidad de «' + (this.subject.name || (this.opportunity.subject_type === 'lead' ? 'este lead' : 'este cliente')) + '»' + pipeline + '? '
        + 'Se borra también todo su historial.'
      )
      if (!ok) {
        return
      }
      const id = this.opportunity.id
      this.deleting = true
      api
        .delete('/pipeline-opportunities/' + id)
        .then(function () {
          self.deleting = false
          show_toast('Oportunidad borrada.')
          self.$emit('deleted', id)
        })
        .catch(function () {
          self.deleting = false
        })
    },

    /**
     * Abre el modal de mover con una key nueva (estado limpio).
     */
    open_move() {
      this.move = { show: true, key: this.move.key + 1 }
    },

    /**
     * Resultado del modal de mover: `{ opportunity, activity }`.
     *
     * @param {Object} payload
     */
    on_moved(payload) {
      this.move = { show: false, key: this.move.key }
      this.editing_next = false
      this.add_activities([payload && payload.activity])
      this.apply_opportunity(payload && payload.opportunity)
      const stage = this.opportunity && this.opportunity.stage
      show_toast(stage ? 'Pasó a «' + stage.name + '».' : 'Oportunidad movida.')
    },

    /**
     * Ícono de una actividad del historial.
     *
     * @param {Object} activity
     * @returns {string}
     */
    activity_icon(activity) {
      if (activity.type === 'created') {
        return 'bi-plus-circle'
      }
      if (activity.type === 'stage_change') {
        return 'bi-arrow-right-circle'
      }
      if (activity.type === 'next_action') {
        return 'bi-calendar-event'
      }
      if (activity.type === 'owner') {
        return 'bi-person-check'
      }
      if (activity.type === 'note') {
        return CHANNEL_ICONS[activity.channel] || 'bi-chat-left-text'
      }
      return 'bi-dot'
    },

    /**
     * Título de una actividad: el cambio de etapa con sus nombres (foto, no referencia viva), el
     * canal de una nota, o la etiqueta del tipo que publica el back.
     *
     * @param {Object} activity
     * @returns {string}
     */
    activity_title(activity) {
      const label_for_meta = this.$store.getters['pipeline/label_for']
      /* Con el valor crudo (sin etiqueta en el meta) cae a la de respaldo. */
      const label_for = function (group, value) {
        const label = label_for_meta(group, value)
        return group === 'activity_types' && label === value && ETIQUETAS_DE_ACTIVIDAD[value] ? ETIQUETAS_DE_ACTIVIDAD[value] : label
      }
      if (activity.type === 'stage_change') {
        return (activity.from_stage_name || '—') + ' → ' + (activity.to_stage_name || '—')
      }
      if (activity.type === 'created') {
        return activity.to_stage_name ? 'Alta en «' + activity.to_stage_name + '»' : label_for('activity_types', 'created')
      }
      if (activity.type === 'note' && activity.channel) {
        return label_for('activity_types', 'note') + ' · ' + label_for('channels', activity.channel)
      }
      return label_for('activity_types', activity.type)
    },

    /**
     * "de → a" legible de los cambios de próxima acción y de responsable (`data = {from, to}`).
     *
     * @param {Object} activity
     * @returns {string}
     */
    activity_change_text(activity) {
      const data = activity.data
      if (!data || Array.isArray(data) || typeof data !== 'object') {
        return ''
      }
      if (activity.type === 'next_action') {
        const from = data.from ? format_datetime(data.from) : 'sin fecha'
        const to = data.to ? format_datetime(data.to) : 'sin fecha'
        return from + ' → ' + to + (data.note ? ' · ' + data.note : '')
      }
      if (activity.type === 'owner') {
        return (data.from || 'Sin responsable') + ' → ' + (data.to || 'Sin responsable')
      }
      return ''
    },

    /**
     * Valores que se cargaron al entrar a la etapa (`data = [{key, label, type, value}]`).
     *
     * @param {Object} activity
     * @returns {Array<{label: string, text: string}>}
     */
    activity_values(activity) {
      if (!Array.isArray(activity.data)) {
        return []
      }
      return activity.data.map(function (item) {
        return {
          label: item.label || item.key || '',
          text: format_field_value(item.type, item.value),
        }
      })
    },
  },
}
</script>

<style scoped>
.pl-ficha__block {
  padding-bottom: 1rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--color-border-secondary);
}

.pl-ficha__block--last {
  border-bottom: 0;
  margin-bottom: 0;
  padding-bottom: 0;
}

.pl-ficha__subject {
  display: flex;
  align-items: center;
  gap: 0.4rem 0.75rem;
  flex-wrap: wrap;
}

.pl-ficha__secondary {
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: 0.9rem;
  word-break: break-word;
}

.pl-ficha__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  align-items: center;
}

.pl-ficha__tag {
  font-size: 0.68rem;
  font-weight: 600;
  line-height: 1;
  padding: 0.2rem 0.45rem;
  border-radius: 999px;
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.pl-ficha__contact {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 0.75rem;
}

.pl-ficha__contact-item {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.9rem;
  text-decoration: none;
  word-break: break-all;
}

.pl-ficha__contact-item--wa {
  color: #198754;
}

.pl-ficha__facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: 0.75rem 1.5rem;
  margin: 0;
}

.pl-ficha__fact dt {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.045em;
  color: var(--color-text-secondary);
  margin-bottom: 0.15rem;
}

.pl-ficha__fact dd {
  margin: 0;
  font-size: 0.9rem;
  min-width: 0;
}

.pl-ficha__stage {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.pl-ficha__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 1rem 1.5rem;
}

/* Sin la columna del responsable (perfil «Sólo Leads») la próxima acción ocupa todo el ancho. */
.pl-ficha__grid--single {
  grid-template-columns: minmax(0, 1fr);
}

.pl-calls {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pl-calls__item {
  min-width: 0;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--color-border-secondary);
  border-radius: 10px;
}

.pl-calls__item p {
  margin: 0;
}

.pl-calls__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.88rem;
}

.pl-calls__line {
  font-size: 0.82rem;
}

.pl-calls__notes {
  margin-top: 0.25rem !important;
  font-size: 0.85rem;
  white-space: pre-wrap;
  word-break: break-word;
}

/* Lo que ya se habló con un lead de otro medio: conserva los saltos de línea que cargó quien lo dio de alta. */
.pl-ficha__prewrap {
  white-space: pre-wrap;
  word-break: break-word;
}

.pl-calls__transcript {
  margin-top: 0.3rem;
  font-size: 0.8rem;
  color: var(--color-text-secondary);
}

.pl-calls__transcript p {
  margin-top: 0.3rem;
  white-space: pre-wrap;
  word-break: break-word;
}

.pl-calls__meta {
  margin-top: 0.3rem !important;
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}

@media (max-width: 575.98px) {
  .pl-ficha__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.pl-ficha__next {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  min-height: var(--toolbar-control-h);
  font-size: 0.9rem;
}

.pl-ficha__next-inputs {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 7.5rem);
  gap: 0.5rem;
}

.pl-ficha__note-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.pl-ficha__note-options > select {
  flex: 1 1 9rem;
  width: auto;
}

.pl-ficha__note-options > input {
  flex: 1 1 12rem;
  width: auto;
}

.pl-ficha__note-options > button {
  flex: 0 0 auto;
}

/*
  Videollamada: fecha, estado y el link a Meet en una línea que envuelve sola. En 360px los tres
  caen uno abajo del otro y nada empuja el ancho del modal.
*/
.pl-ficha__call-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem 0.75rem;
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
  min-width: 0;
}

.pl-ficha__call-when {
  min-width: 0;
  word-break: break-word;
}

.pl-ficha__call-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.9rem;
  text-decoration: none;
  /* El meet_url es largo y sin espacios: sin esto estira el modal en el teléfono. */
  word-break: break-word;
}

.pl-ficha__heading {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.045em;
  color: var(--color-text-secondary);
  margin-bottom: 0.75rem;
}

/* Historial: línea de tiempo sobria, ícono a la izquierda. */
.pl-timeline {
  list-style: none;
  padding: 0;
  margin: 0;
}

.pl-timeline__item {
  display: flex;
  gap: 0.75rem;
  padding: 0.6rem 0;
}

.pl-timeline__item + .pl-timeline__item {
  border-top: 1px solid var(--color-border-secondary);
}

.pl-timeline__icon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-hover);
  color: var(--color-text-secondary);
  font-size: 0.85rem;
}

.pl-timeline__body {
  flex: 1 1 auto;
  min-width: 0;
}

.pl-timeline__head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.pl-timeline__title {
  font-size: 0.9rem;
  font-weight: 600;
  min-width: 0;
  word-break: break-word;
}

.pl-timeline__delete {
  margin-left: auto;
  color: var(--color-text-secondary);
}

.pl-timeline__delete:hover {
  color: var(--bs-danger);
}

.pl-timeline__change {
  font-size: 0.85rem;
  color: var(--color-text-secondary);
}

.pl-timeline__text {
  font-size: 0.9rem;
  white-space: pre-wrap;
  word-break: break-word;
}

.pl-timeline__values {
  display: grid;
  gap: 0.15rem;
  margin: 0;
  font-size: 0.85rem;
}

.pl-timeline__value {
  display: flex;
  gap: 0.4rem;
  min-width: 0;
}

.pl-timeline__value dt {
  font-weight: 600;
  color: var(--color-text-secondary);
  flex: 0 0 auto;
}

.pl-timeline__value dt::after {
  content: ':';
}

.pl-timeline__value dd {
  margin: 0;
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.pl-timeline__meta {
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}
</style>
