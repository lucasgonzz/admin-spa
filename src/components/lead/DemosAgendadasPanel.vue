<template>
  <div v-if="show" class="card mt-3 mb-3">
    <div class="card-body">
      <div class="d-flex align-items-center justify-content-between mb-3">
        <h6 class="card-title mb-0">
          <i class="bi bi-calendar-check me-1" />
          Demos agendadas
        </h6>
        <!-- Botón para refrescar la lista manualmente -->
        <button
          type="button"
          class="btn btn-outline-secondary btn-sm"
          title="Actualizar lista de demos agendadas"
          aria-label="Actualizar lista de demos agendadas"
          :disabled="loading_demos_agendadas"
          @click="load_demos_agendadas"
        >
          <i class="bi bi-arrow-clockwise" aria-hidden="true" />
        </button>
      </div>

      <!-- Estado de carga -->
      <p v-if="loading_demos_agendadas" class="text-muted small mb-0">Cargando demos...</p>

      <!-- Sin demos en ninguno de los tres grupos -->
      <p
        v-else-if="!demos_por_dia.length && !demos_en_curso_por_dia.length && !demos_pasadas_por_dia.length"
        class="text-muted small mb-0"
      >
        No hay demos agendadas.
      </p>

      <!-- Tres columnas en desktop; apilado en móvil -->
      <div v-else class="demos-grupos-grid">
        <!-- Grupo: demos pendientes (fecha futura o hoy antes del inicio) -->
        <div class="demos-grupo-column">
          <h6 class="small fw-semibold text-primary mb-3">
            <i class="bi bi-clock me-1" />
            Próximas
          </h6>
          <p
            v-if="!demos_por_dia.length"
            class="text-muted small mb-0"
          >
            Sin demos próximas.
          </p>
          <div
            v-for="day_group in demos_por_dia"
            :key="'proxima-' + day_group.date_key"
            class="mb-4"
          >
            <div class="d-flex align-items-center flex-wrap gap-1 mb-2 demos-agendadas-day-heading">
              <span class="badge bg-primary me-2">
                {{ day_group.is_today ? 'Hoy' : 'Próximo' }}
              </span>
              <h6 class="mb-0 small fw-semibold">{{ day_group.heading }}</h6>
              <span class="text-muted small ms-2">({{ day_group.leads.length }})</span>
            </div>

            <div class="table-responsive demos-agendadas-table-wrap">
              <table class="table table-sm table-hover mb-0 demos-agendadas-table">
                <thead class="table-light">
                  <tr>
                    <th class="small">Etapa</th>
                    <th class="small">Hora inicio</th>
                    <th class="small">Llamar a las</th>
                    <th class="small">Cliente (demo)</th>
                    <th class="small">Lead</th>
                    <th class="small">Empresa</th>
                    <th class="small">Estado setup</th>
                    <th class="small">Resumen IA</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="lead in day_group.leads"
                    :key="lead.id"
                    class="demos-agendadas-row"
                    role="button"
                    tabindex="0"
                    @click="on_demo_row_click(lead)"
                    @keydown.enter="on_demo_row_click(lead)"
                  >
                    <td class="small">
                      <span class="badge" :class="demo_lifecycle_badge(lead).class">{{ demo_lifecycle_badge(lead).label }}</span>
                    </td>
                    <td class="small">{{ lead.demo_start_time || '—' }}</td>
                    <td class="small fw-semibold text-primary">{{ calc_llamar_a_las(lead) }}</td>
                    <td class="small">{{ demo_client_label(lead) }}</td>
                    <td class="small">{{ lead.contact_name || '(sin nombre)' }}</td>
                    <td class="small">{{ lead.company_name || '—' }}</td>
                    <td class="small">
                      <span
                        class="badge"
                        :class="demo_setup_badge_class(lead.demo_setup_status)"
                      >{{ lead.demo_setup_status || '—' }}</span>
                    </td>
                    <td class="small">
                      <span v-if="lead.demo_summary" class="badge bg-success">
                        <i class="bi bi-stars me-1" /> Disponible
                      </span>
                      <span v-else class="text-muted">Pendiente</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Grupo: demos en curso (hoy, entre inicio y fin estimado) -->
        <div class="demos-grupo-column">
          <h6 class="small fw-semibold text-success mb-3">
            <i class="bi bi-play-circle me-1" />
            En curso
          </h6>
          <p
            v-if="!demos_en_curso_por_dia.length"
            class="text-muted small mb-0"
          >
            Sin demos en curso.
          </p>
          <div
            v-for="day_group in demos_en_curso_por_dia"
            :key="'curso-' + day_group.date_key"
            class="mb-4"
          >
            <div class="d-flex align-items-center flex-wrap gap-1 mb-2 demos-agendadas-day-heading">
              <span class="badge bg-success me-2">En curso</span>
              <h6 class="mb-0 small fw-semibold">{{ day_group.heading }}</h6>
              <span class="text-muted small ms-2">({{ day_group.leads.length }})</span>
            </div>

            <div class="table-responsive demos-agendadas-table-wrap">
              <table class="table table-sm table-hover mb-0 demos-agendadas-table">
                <thead class="table-light">
                  <tr>
                    <th class="small">Etapa</th>
                    <th class="small">Hora inicio</th>
                    <th class="small">Llamar a las</th>
                    <th class="small">Cliente (demo)</th>
                    <th class="small">Lead</th>
                    <th class="small">Empresa</th>
                    <th class="small">Estado setup</th>
                    <th class="small">Resumen IA</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="lead in day_group.leads"
                    :key="lead.id"
                    class="demos-agendadas-row"
                    role="button"
                    tabindex="0"
                    @click="on_demo_row_click(lead)"
                    @keydown.enter="on_demo_row_click(lead)"
                  >
                    <td class="small">
                      <span class="badge" :class="demo_lifecycle_badge(lead).class">{{ demo_lifecycle_badge(lead).label }}</span>
                    </td>
                    <td class="small">{{ lead.demo_start_time || '—' }}</td>
                    <td class="small fw-semibold text-primary">{{ calc_llamar_a_las(lead) }}</td>
                    <td class="small">{{ demo_client_label(lead) }}</td>
                    <td class="small">{{ lead.contact_name || '(sin nombre)' }}</td>
                    <td class="small">{{ lead.company_name || '—' }}</td>
                    <td class="small">
                      <span
                        class="badge"
                        :class="demo_setup_badge_class(lead.demo_setup_status)"
                      >{{ lead.demo_setup_status || '—' }}</span>
                    </td>
                    <td class="small">
                      <span v-if="lead.demo_summary" class="badge bg-success">
                        <i class="bi bi-stars me-1" /> Disponible
                      </span>
                      <span v-else class="text-muted">Pendiente</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Grupo: demos ya realizadas (fecha pasada o hoy con fin superado) -->
        <div class="demos-grupo-column">
          <h6 class="small fw-semibold text-muted mb-3">
            <i class="bi bi-clock-history me-1" />
            Realizadas
          </h6>
          <p
            v-if="!demos_pasadas_por_dia.length"
            class="text-muted small mb-0"
          >
            Sin demos realizadas.
          </p>
          <div
            v-for="day_group in demos_pasadas_por_dia"
            :key="'pasada-' + day_group.date_key"
            class="mb-4"
          >
            <div class="d-flex align-items-center flex-wrap gap-1 mb-2 demos-agendadas-day-heading">
              <span class="badge bg-light text-secondary border me-2">Realizada</span>
              <h6 class="mb-0 small fw-semibold">{{ day_group.heading }}</h6>
              <span class="text-muted small ms-2">({{ day_group.leads.length }})</span>
            </div>

            <div class="table-responsive demos-agendadas-table-wrap">
              <table class="table table-sm table-hover mb-0 demos-agendadas-table">
                <thead class="table-light">
                  <tr>
                    <th class="small">Etapa</th>
                    <th class="small">Hora inicio</th>
                    <th class="small">Llamar a las</th>
                    <th class="small">Cliente (demo)</th>
                    <th class="small">Lead</th>
                    <th class="small">Empresa</th>
                    <th class="small">Estado setup</th>
                    <th class="small">Resumen IA</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="lead in day_group.leads"
                    :key="lead.id"
                    class="demos-agendadas-row"
                    role="button"
                    tabindex="0"
                    @click="on_demo_row_click(lead)"
                    @keydown.enter="on_demo_row_click(lead)"
                  >
                    <td class="small">
                      <span class="badge" :class="demo_lifecycle_badge(lead).class">{{ demo_lifecycle_badge(lead).label }}</span>
                    </td>
                    <td class="small">{{ lead.demo_start_time || '—' }}</td>
                    <td class="small fw-semibold text-primary">{{ calc_llamar_a_las(lead) }}</td>
                    <td class="small">{{ demo_client_label(lead) }}</td>
                    <td class="small">{{ lead.contact_name || '(sin nombre)' }}</td>
                    <td class="small">{{ lead.company_name || '—' }}</td>
                    <td class="small">
                      <span
                        class="badge"
                        :class="demo_setup_badge_class(lead.demo_setup_status)"
                      >{{ lead.demo_setup_status || '—' }}</span>
                    </td>
                    <td class="small">
                      <span v-if="lead.demo_summary" class="badge bg-success">
                        <i class="bi bi-stars me-1" /> Disponible
                      </span>
                      <span v-else class="text-muted">Pendiente</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import api from '@/utils/axios'
import { cached_get, MAX_AGE_SETTINGS } from '@/common-vue/helpers/request_cache_helper'

/**
 * Status del lead que representan el ciclo de vida completo de una demo agendada, desde que se
 * agenda hasta que se confirma realizada. Se usa para traer todos los leads relevantes del panel
 * "Demos agendadas" en una sola consulta (antes solo se pedía 'demo_agendada', por lo que un lead
 * desaparecía del panel apenas el ciclo automatizado le cambiaba el status).
 */
const DEMO_LIFECYCLE_STATUSES = [
  'demo_agendada',
  'ingresando_demo',
  'demo_en_curso',
  'demo_pendiente_de_ingreso',
  'demo_pendiente_de_terminar',
  'demo_realizada',
]

/**
 * Subconjunto de status que indica que la demo ya arrancó pero todavía no se confirmó su fin.
 * Se usa para clasificar leads en el grupo "En curso" (solo para días anteriores a hoy; las
 * demos de hoy en este rango de status van al grupo "Hoy" de Próximas).
 */
const EN_CURSO_LIFECYCLE_STATUSES = [
  'ingresando_demo',
  'demo_en_curso',
  'demo_pendiente_de_ingreso',
  'demo_pendiente_de_terminar',
]

/**
 * Panel «Demos agendadas» del módulo de Leads (próximas, en curso y realizadas).
 *
 * Se mudó TAL CUAL desde `views/Leads.vue` en la misión leads-estilo-soporte: la vista de Leads
 * pasó a ser lista + conversación y el panel vive ahora en el resumen de la derecha
 * (`LeadsOverview.vue`). La lógica de clasificación y de carga no cambió.
 *
 * Props:
 *   show {Boolean} - true muestra el panel; la primera vez que se muestra carga los datos.
 *
 * Eventos:
 *   open-lead - clic (o Enter) en una fila: el padre abre el modal del lead.
 */
export default {
  name: 'DemosAgendadasPanel',
  props: {
    /** Visibilidad del panel (la maneja el botón del resumen). */
    show: { type: Boolean, default: false },
  },
  emits: ['open-lead'],
  data() {
    return {
      /** Demos próximas agrupadas por fecha (ascendente), cada ítem con date_key, heading y leads. */
      demos_por_dia: [],
      /** Demos en curso hoy (inicio pasado, fin no alcanzado), misma estructura que demos_por_dia. */
      demos_en_curso_por_dia: [],
      /** Demos ya realizadas agrupadas por fecha (descendente), misma estructura que demos_por_dia. */
      demos_pasadas_por_dia: [],
      /** Indica si la carga del panel de demos está en curso. */
      loading_demos_agendadas: false,
      /** Duración de la demo en minutos (leída desde settings al abrir el panel). */
      duracion_minutos: 60,
    }
  },
  watch: {
    /**
     * Al mostrarse por primera vez (o si todavía no trajo nada) carga settings y leads.
     * @returns {void}
     */
    show(value) {
      if (value) {
        this.ensure_loaded()
      }
    },
  },
  mounted() {
    if (this.show) {
      this.ensure_loaded()
    }
  },
  methods: {
    /**
     * Carga los datos sólo si el panel está vacío (como hacía el toggle de Leads.vue).
     * @returns {void}
     */
    ensure_loaded() {
      if (!this.demos_por_dia.length && !this.demos_en_curso_por_dia.length && !this.demos_pasadas_por_dia.length) {
        this.load_demos_settings_and_leads()
      }
    },
    /**
     * Fila del panel de demos: pide al padre abrir el modal del lead.
     * @param {Object} lead
     * @returns {void}
     */
    on_demo_row_click(lead) {
      this.$emit('open-lead', lead)
    },
    /**
     * Carga primero la duración configurada y luego la lista de demos (próximas y realizadas).
     * @returns {void}
     */
    load_demos_settings_and_leads() {
      const self = this
      /* GET duración configurada para calcular "Llamar a las". Cacheado: acá solo se lee, y el
         PUT de /cuenta#lead-demo-settings invalida la entrada. */
      cached_get('/settings/lead-demo', { max_age_ms: MAX_AGE_SETTINGS }).then(function (data) {
        if (data && data.duracion_minutos) {
          self.duracion_minutos = parseInt(data.duracion_minutos, 10) || 60
        }
        self.load_demos_agendadas()
      }).catch(function () {
        /* Si falla el GET de settings, usar default de 60 minutos y cargar igual. */
        self.load_demos_agendadas()
      })
    },
    /**
     * Devuelve la fecha de hoy en formato YYYY-MM-DD para comparar con demo_date.
     * @returns {string}
     */
    get_today_str() {
      const today = new Date()
      return today.getFullYear()
        + '-' + String(today.getMonth() + 1).padStart(2, '0')
        + '-' + String(today.getDate()).padStart(2, '0')
    },
    /**
     * Normaliza demo_date del lead a YYYY-MM-DD (ignora hora/timezone).
     * @param {Object} lead Lead con demo_date.
     * @returns {string|null}
     */
    parse_demo_date_key(lead) {
      if (!lead || !lead.demo_date) {
        return null
      }
      return (lead.demo_date + '').substring(0, 10)
    },
    /**
     * Agrupa leads por demo_date y ordena días y horas según el criterio indicado.
     * @param {Array} leads Lista de leads con demo_date.
     * @param {boolean} sort_dates_asc true = fechas ascendente; false = descendente (más reciente primero).
     * @returns {Array} Grupos { date_key, heading, is_today, leads }.
     */
    build_demos_day_groups(leads, sort_dates_asc) {
      const self = this
      const today_str = self.get_today_str()
      const groups_map = {}

      leads.forEach(function (lead) {
        const date_key = self.parse_demo_date_key(lead)
        if (!date_key) {
          return
        }
        if (!groups_map[date_key]) {
          groups_map[date_key] = []
        }
        groups_map[date_key].push(lead)
      })

      const date_keys = Object.keys(groups_map)
      date_keys.sort(function (a, b) {
        if (sort_dates_asc) {
          return a.localeCompare(b)
        }
        return b.localeCompare(a)
      })

      const grouped = []
      date_keys.forEach(function (date_key) {
        const day_leads = groups_map[date_key].slice()
        /* Dentro del día: próximas por hora ascendente; realizadas por hora descendente. */
        day_leads.sort(function (a, b) {
          const ta = a.demo_start_time || ''
          const tb = b.demo_start_time || ''
          if (sort_dates_asc) {
            return ta.localeCompare(tb)
          }
          return tb.localeCompare(ta)
        })
        grouped.push({
          date_key: date_key,
          heading: self.format_day_heading(date_key),
          is_today: date_key === today_str,
          leads: day_leads,
        })
      })

      return grouped
    },
    /**
     * Carga todos los leads del ciclo de vida de la demo (cualquier status relevante), clasifica
     * por demo_date + status real, y agrupa por fecha para el panel del header.
     * Las demos de hoy (cualquier status) van a Próximas; las de días anteriores se dividen
     * entre "En curso" (status intermedio sin confirmar fin) y "Realizadas" (resto).
     * @returns {void}
     */
    load_demos_agendadas() {
      const self = this
      self.loading_demos_agendadas = true
      api
        .get('/lead', { params: { status: DEMO_LIFECYCLE_STATUSES.join(',') } })
        .then(function (res) {
          let leads = (res.data && res.data.models)
            ? res.data.models
            : (Array.isArray(res.data) ? res.data : [])

          /* Conservar solo leads con demo_date válida. */
          leads = leads.filter(function (l) {
            return !!self.parse_demo_date_key(l)
          })

          const today_str = self.get_today_str()

          /*
           * Clasificación en tres grupos, basada en demo_date + status real del lead:
           * - Próximas: hoy (CUALQUIER status, para que una demo en curso o recién realizada nunca
           *   "desaparezca") + días futuros.
           * - En curso: días anteriores a hoy cuyo status sigue en un estado intermedio sin
           *   confirmar fin (caso borde: demo que quedó trabada sin cerrarse).
           * - Realizadas: días anteriores a hoy con status demo_realizada, o cualquier otro status
           *   viejo no resuelto (el día ya pasó, no tiene sentido seguir mostrándolo como pendiente).
           */
          const proximas_leads = []
          const en_curso_leads = []
          const realizadas_leads = []

          leads.forEach(function (lead) {
            const date_key = self.parse_demo_date_key(lead)

            if (date_key >= today_str) {
              proximas_leads.push(lead)
              return
            }

            if (EN_CURSO_LIFECYCLE_STATUSES.indexOf(lead.status) >= 0) {
              en_curso_leads.push(lead)
              return
            }

            realizadas_leads.push(lead)
          })

          self.demos_por_dia = self.build_demos_day_groups(proximas_leads, true)
          self.demos_en_curso_por_dia = self.build_demos_day_groups(en_curso_leads, true)
          self.demos_pasadas_por_dia = self.build_demos_day_groups(realizadas_leads, false)
        })
        .catch(function () {
          self.demos_por_dia = []
          self.demos_en_curso_por_dia = []
          self.demos_pasadas_por_dia = []
        })
        .then(function () {
          self.loading_demos_agendadas = false
        })
    },
    /**
     * Formatea el encabezado de un día con nombre de la semana y fecha DD/MM/YYYY.
     * @param {string} date_key Fecha en formato YYYY-MM-DD.
     * @returns {string}
     */
    format_day_heading(date_key) {
      if (!date_key) {
        return '—'
      }
      const parts = date_key.split('-')
      if (parts.length !== 3) {
        return date_key
      }
      const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
      const local_date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
      const weekday = weekdays[local_date.getDay()] || ''
      const label = parts[2] + '/' + parts[1] + '/' + parts[0]
      return weekday + ' ' + label
    },
    /**
     * Etiqueta legible del cliente/demo asignada al lead.
     * Prioriza target_client y cae al catálogo demo (erp_spa_url).
     * @param {Object} lead Lead con relaciones target_client y demo.
     * @returns {string}
     */
    demo_client_label(lead) {
      if (!lead) {
        return '—'
      }
      const target_client = lead.target_client
      if (target_client) {
        const company_name = (target_client.company_name || '').trim()
        if (company_name) {
          return company_name
        }
        const client_name = (target_client.name || '').trim()
        if (client_name) {
          return client_name
        }
      }
      if (lead.demo && lead.demo.erp_spa_url) {
        return lead.demo.erp_spa_url
      }
      return '—'
    },
    /**
     * Calcula la hora estimada para llamar al lead: inicio de demo + duración.
     * @param {Object} lead Lead con demo_start_time.
     * @returns {string} Hora formateada HH:MM o '—' si no se puede calcular.
     */
    calc_llamar_a_las(lead) {
      if (!lead.demo_start_time) {
        return '—'
      }
      const match = (lead.demo_start_time + '').match(/(\d{1,2}):(\d{2})/)
      if (!match) {
        return '—'
      }
      const total_minutes = parseInt(match[1], 10) * 60 + parseInt(match[2], 10) + this.duracion_minutos
      const hours = Math.floor(total_minutes / 60)
      const mins = total_minutes % 60
      return String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0')
    },
    /**
     * Devuelve label y clase de badge según la etapa del ciclo de vida de la demo
     * (pendiente / en curso / realizada), a partir del status real del lead.
     * @param {Object} lead Lead con campo status.
     * @returns {{label: string, class: string}}
     */
    demo_lifecycle_badge(lead) {
      const status = lead && lead.status
      if (status === 'demo_realizada') {
        return { label: 'Realizada', class: 'bg-light text-secondary border' }
      }
      if (EN_CURSO_LIFECYCLE_STATUSES.indexOf(status) >= 0) {
        return { label: 'En curso', class: 'bg-success' }
      }
      return { label: 'Pendiente', class: 'bg-primary' }
    },
    /**
     * Devuelve la clase CSS del badge según el estado del demo setup.
     *
     * 🔴 `sin_confirmar` comparte el amarillo con `ejecutandose`, y no cae al gris del `return` de
     * abajo. Los dos estados significan lo mismo para el que mira la lista: hay una corrida viva y
     * no se sabe cómo terminó. Con el gris se veía idéntico a `pendiente` —o sea, a un setup que
     * nunca corrió— en las tres listas, que es la lectura exactamente opuesta a la real. Es la
     * misma decisión que ya toma `lead/extra-props/Index.vue`, donde `sin_confirmar` mapea a
     * 'running' para ocultar el botón de volver a dispararlo.
     *
     * @param {string|null} status Estado del setup.
     * @returns {string} Clase Bootstrap para el badge.
     */
    demo_setup_badge_class(status) {
      if (status === 'exitoso') return 'bg-success'
      if (status === 'ejecutandose' || status === 'sin_confirmar') return 'bg-warning text-dark'
      if (status === 'fallido') return 'bg-danger'
      return 'bg-secondary'
    },
  },
}
</script>

<style scoped>
/* Filas clickeables del panel de demos agendadas (misma UX que la lista de chats). */
.demos-agendadas-row {
  cursor: pointer;
}

/* Contenedor con scroll horizontal cuando la tabla no entra en pantallas angostas. */
.demos-agendadas-table-wrap {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

/* Ancho mínimo para mantener columnas legibles y forzar scroll horizontal en móvil. */
.demos-agendadas-table {
  min-width: 48rem;
  white-space: nowrap;
}

/* Grid responsive: tres columnas en desktop, apilado en móvil. */
.demos-grupos-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 768px) {
  .demos-grupos-grid {
    grid-template-columns: 1fr 1fr 1fr;
  }
}
</style>
