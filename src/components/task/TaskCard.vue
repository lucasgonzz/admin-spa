<template>
  <!--
    Tarjeta individual de tarea.
    Muestra título, contenido, subtareas y datos del admin asignado.
    Es draggable para reordenamiento por drag & drop dentro de la columna.
    Emite eventos para editar, eliminar y cambiar estado de realización.
  -->
  <div
    class="task-card card shadow-sm"
    :class="{
      'task-card--done': task.is_done,
      'task-card--dragging': is_dragging,
      'task-card--drag-over': is_drag_over,
      'task-card--not-draggable': !draggable_enabled,
    }"
    :draggable="draggable_enabled"
    @dragstart="draggable_enabled ? $emit('dragstart', $event) : null"
    @dragend="draggable_enabled ? $emit('dragend', $event) : null"
    @dragover.prevent="draggable_enabled ? $emit('dragover', $event) : null"
    @drop.prevent="draggable_enabled ? $emit('drop', $event) : null"
    @dragenter.prevent
  >
    <div class="card-body task-card__body">

      <!-- Cabecera: checkbox de realizada + título + acciones -->
      <div class="d-flex align-items-start gap-2 mb-1">
        <!-- Checkbox para marcar como realizada -->
        <div class="flex-shrink-0 pt-1">
          <input
            type="checkbox"
            class="form-check-input task-card__done-check"
            :checked="task.is_done"
            :title="task.is_done ? 'Marcar como pendiente' : 'Marcar como realizada'"
            @change="$emit('toggle-done', task)"
          />
        </div>

        <!-- Título de la tarea: ya no se tacha cuando está realizada (pedido de Lucas,
             para que se pueda leer bien qué se hizo); el atenuado general lo da
             la clase task-card--done en la tarjeta completa. -->
        <div class="flex-grow-1 min-w-0">
          <p class="mb-0 fw-semibold task-card__title">
            {{ task.title }}
          </p>

          <!-- Alerta de lead: solo visible en tareas creadas automáticamente por Claude -->
          <div
            v-if="task.lead"
            class="task-card__lead-alert"
            :title="'Alerta generada por la conversación con este lead'"
          >
            <i class="bi bi-robot" />
            <span>Lead: {{ task.lead.contact_name || task.lead.company_name || 'Sin nombre' }}</span>
          </div>

          <!-- Badges de origen de la simulación del embudo: escalado de un lead y Excel para importar -->
          <div v-if="task.created_via === 'lead_alert'" class="task-card__escalado-badge">
            <i class="bi bi-exclamation-triangle-fill" />
            <span>Escalado</span>
          </div>
          <div v-if="task.created_via === 'lead_excel'" class="task-card__origin-badge">
            <i class="bi bi-file-earmark-excel" />
            <span>Excel para importar</span>
          </div>

          <!-- Badge de origen: solo para tareas creadas automáticamente por Claude -->
          <div v-if="task.created_via === 'claude'" class="task-card__origin-badge">
            <i class="bi bi-stars" />
            <span>Creada por Claude</span>
          </div>
        </div>

        <!-- Indicador de arrastre: oculto cuando el drag & drop está deshabilitado
             por un filtro de responsable activo. -->
        <div
          v-if="draggable_enabled"
          class="flex-shrink-0 task-card__drag-handle text-muted"
          title="Arrastrar para reordenar"
        >
          <i class="bi bi-grip-vertical" />
        </div>

        <!-- Botón editar -->
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary flex-shrink-0 task-card__action-btn"
          title="Editar tarea"
          @click="$emit('edit', task)"
        >
          <i class="bi bi-pencil" />
        </button>

        <!-- Botón eliminar -->
        <button
          type="button"
          class="btn btn-sm btn-outline-danger flex-shrink-0 task-card__action-btn"
          title="Eliminar tarea"
          @click="$emit('delete', task)"
        >
          <i class="bi bi-trash" />
        </button>
      </div>

      <!-- Contenido descriptivo (si existe): limitado a 3 líneas con line-clamp
           para que la tarjeta compacta no se desborde. -->
      <p
        v-if="task.content"
        class="task-card__content text-secondary small mb-2 ms-4"
      >
        {{ task.content }}
      </p>

      <!-- Lista de subtareas (todos) -->
      <ul v-if="has_todos" class="list-unstyled mb-2 ms-4">
        <li
          v-for="(todo, index) in task.todos"
          :key="index"
          class="d-flex align-items-center gap-2 mb-1"
        >
          <input
            type="checkbox"
            class="form-check-input mt-0 flex-shrink-0"
            :checked="todo.done"
            @change="on_toggle_todo(index, $event)"
          />
          <span
            class="small"
            :class="{ 'text-decoration-line-through text-muted': todo.done }"
          >
            {{ todo.text }}
          </span>
        </li>
      </ul>

      <!-- Progreso de subtareas (si hay) -->
      <div v-if="has_todos" class="ms-4 mb-2">
        <div class="progress" style="height: 4px;">
          <div
            class="progress-bar"
            :style="{ width: todos_progress_pct + '%' }"
            :class="todos_progress_pct === 100 ? 'bg-success' : 'bg-primary'"
          />
        </div>
        <span class="text-muted" style="font-size: 0.7rem;">
          {{ todos_done_count }}/{{ task.todos.length }} subtareas
        </span>
      </div>

      <!-- Footer: admins responsables y timestamp -->
      <div class="d-flex align-items-center justify-content-between ms-4 mt-1 flex-wrap gap-1">
        <!-- Responsables: un badge por cada admin asignado -->
        <div class="d-flex flex-wrap gap-1">
          <span
            v-for="admin in assigned_admins_list"
            :key="admin.id"
            class="badge bg-secondary small"
          >
            <i class="bi bi-person-fill me-1" />{{ admin.name }}
          </span>
          <span
            v-if="assigned_admins_list.length === 0"
            class="text-muted small"
            title="La puede tomar cualquiera"
          >
            Sin asignar
          </span>
        </div>

        <!-- Admin que creó la tarea + hace cuánto (tooltip con la fecha exacta) -->
        <span
          v-if="task.created_by_admin"
          class="text-muted small"
          :title="task.created_at"
        >
          Creado por {{ task.created_by_admin.name }}<template v-if="created_time_ago"> · {{ created_time_ago }}</template>
        </span>
      </div>

      <!-- Trazabilidad de realizadas: quién la marcó y hace cuánto -->
      <div v-if="task.is_done && done_line_text" class="ms-4 mt-1">
        <span class="task-card__done-trace text-muted small" :title="task.done_at">
          {{ done_line_text }}
        </span>
      </div>

    </div>
  </div>
</template>

<script>
import { time_ago } from '@/utils/relative_time'

/**
 * Tarjeta visual de una tarea individual.
 * Soporta drag & drop delegando los eventos al componente padre (TaskColumn).
 * Las subtareas se actualizan emitiendo 'update-todos' con el array modificado.
 */
export default {
  name: 'TaskCard',

  props: {
    /**
     * Objeto tarea con todos los campos: title, content, todos, is_done,
     * created_by_admin, assigned_admin, etc.
     */
    task: {
      type: Object,
      required: true,
    },
    /**
     * True cuando esta tarjeta está siendo arrastrada.
     */
    is_dragging: {
      type: Boolean,
      default: false,
    },
    /**
     * True cuando otra tarjeta está sobre esta durante un drag.
     */
    is_drag_over: {
      type: Boolean,
      default: false,
    },
    /**
     * Si es false, la tarjeta no es arrastrable (filtro de responsable activo
     * en la vista): se oculta el ícono de agarre y el cursor pasa a 'default'.
     */
    draggable_enabled: {
      type: Boolean,
      default: true,
    },
  },

  emits: ['edit', 'delete', 'toggle-done', 'update-todos', 'dragstart', 'dragend', 'dragover', 'drop'],

  computed: {
    /**
     * True si la tarea tiene al menos una subtarea.
     */
    has_todos() {
      return Array.isArray(this.task.todos) && this.task.todos.length > 0
    },

    /**
     * Cantidad de subtareas marcadas como done.
     */
    todos_done_count() {
      if (!this.has_todos) return 0
      return this.task.todos.filter(function (t) { return t.done }).length
    },

    /**
     * Porcentaje de avance de subtareas (0–100).
     */
    todos_progress_pct() {
      if (!this.has_todos) return 0
      return Math.round((this.todos_done_count / this.task.todos.length) * 100)
    },

    /**
     * Lista de admins responsables de la tarea, para renderizar un badge por cada uno.
     * Defensivo: si no viene `assigned_admins` (caché vieja), cae al legacy singular.
     */
    assigned_admins_list() {
      if (Array.isArray(this.task.assigned_admins)) {
        return this.task.assigned_admins
      }
      if (this.task.assigned_admin) {
        return [this.task.assigned_admin]
      }
      return []
    },

    /**
     * Texto "hace cuánto" para la fecha de creación de la tarea.
     * Vacío si `created_at` no viene o no es parseable (time_ago ya lo contempla).
     */
    created_time_ago() {
      return time_ago(this.task.created_at)
    },

    /**
     * Línea de trazabilidad para tareas realizadas: quién la marcó y hace cuánto.
     * - Si hay `done_by_admin` y `done_at`: "Realizada por {nombre} · hace N".
     * - Si `done_by_admin` es null pero hay `done_at` (tareas históricas migradas): "Realizada · hace N".
     * - Si tampoco hay `done_at`: no se muestra nada (string vacío).
     */
    done_line_text() {
      const ago = time_ago(this.task.done_at)

      // Sin fecha de realización utilizable: no hay línea que mostrar.
      if (!ago) {
        return ''
      }

      if (this.task.done_by_admin && this.task.done_by_admin.name) {
        return 'Realizada por ' + this.task.done_by_admin.name + ' · ' + ago
      }

      return 'Realizada · ' + ago
    },
  },

  methods: {
    /**
     * Alterna el estado 'done' de una subtarea individual y emite 'update-todos'
     * con el array actualizado para que el padre lo persista.
     *
     * @param {number} index  Posición de la subtarea en el array.
     * @param {Event}  event  Evento change del checkbox.
     */
    on_toggle_todo(index, event) {
      // Clonar para no mutar la prop directamente.
      const updated_todos = this.task.todos.map(function (t, i) {
        return i === index ? { text: t.text, done: event.target.checked } : { text: t.text, done: t.done }
      })
      this.$emit('update-todos', { task: this.task, todos: updated_todos })
    },
  },
}
</script>

<style scoped>
/* Cursor de arrastre sobre la tarjeta completa. */
.task-card {
  cursor: grab;
  transition: opacity 0.15s, box-shadow 0.15s, transform 0.1s;
  border-left: 3px solid transparent;
}

/* Estilo mientras se arrastra esta tarjeta. */
.task-card--dragging {
  opacity: 0.45;
  cursor: grabbing;
}

/* Tarjeta no arrastrable (filtro de responsable activo): cursor normal, sin
   indicar que se puede agarrar. */
.task-card--not-draggable {
  cursor: default;
}

/* Indicador visual cuando otra tarjeta pasa por encima. */
.task-card--drag-over {
  border-left-color: #0d6efd;
  box-shadow: 0 0 0 2px rgba(13, 110, 253, 0.25);
}

/* Tareas realizadas: aspecto atenuado. */
.task-card--done {
  background: #f8f9fa;
  border-left-color: #6c757d;
}

/* Icono de agarre: solo visible en hover para no saturar el diseño. */
.task-card__drag-handle {
  opacity: 0;
  cursor: grab;
  transition: opacity 0.15s;
}

.task-card:hover .task-card__drag-handle {
  opacity: 1;
}

/* Botones de acción: solo visibles en hover. */
.task-card__action-btn {
  opacity: 0;
  transition: opacity 0.15s;
  padding: 0.15rem 0.35rem;
  font-size: 0.75rem;
}

.task-card:hover .task-card__action-btn {
  opacity: 1;
}

/* Cuerpo compacto: menos padding y fuente algo más chica para que entren
   tres tarjetas por fila sin desbordar (rediseño de grilla). */
.task-card__body {
  padding: 0.65rem 0.75rem;
  font-size: 0.9rem;
}

/* Título con truncado de texto largo. */
.task-card__title {
  word-break: break-word;
}

/* Contenido descriptivo: limitado a 3 líneas con elipsis (antes era max-height
   fijo), para que la tarjeta compacta no se desborde con textos largos. */
.task-card__content {
  white-space: pre-wrap;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Alerta de lead vinculado: badge discreto en ámbar con ícono de robot. */
.task-card__lead-alert {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.75rem;
  color: #f59e0b;
  margin-top: 4px;
  opacity: 0.85;
}

.task-card__lead-alert i {
  font-size: 0.8rem;
}

/* Badge de origen "Creada por Claude": mismo criterio visual discreto que la
   alerta de lead, en tono neutro para no competir con ella. */
.task-card__origin-badge {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.75rem;
  color: #6366f1;
  margin-top: 4px;
  opacity: 0.85;
}

.task-card__origin-badge i {
  font-size: 0.8rem;
}

/* Badge «Escalado» (created_via lead_alert): rojo, para que se vea que un lead pidió una persona.
   flex-wrap evita que desborde la tarjeta a 360 px. */
.task-card__escalado-badge {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  color: #dc3545;
  margin-top: 4px;
}

.task-card__escalado-badge i {
  font-size: 0.8rem;
}

/* Línea de trazabilidad de tareas realizadas (quién y cuándo la completó). */
.task-card__done-trace {
  display: inline-block;
  font-size: 0.75rem;
}
</style>
