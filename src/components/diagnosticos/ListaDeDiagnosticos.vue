<template>
  <div class="diagnosticos-lista">
    <p v-if="!cuestionarios.length && !cargando" class="text-muted small my-4 text-center">
      Nadie completó el diagnóstico con estos filtros.
    </p>

    <!-- Escritorio (>= 992 px): tabla con las columnas del módulo. -->
    <div v-if="cuestionarios.length" class="d-none d-lg-block table-responsive">
      <table class="table table-sm table-hover align-middle mb-0">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Nombre / Negocio</th>
            <th>WhatsApp</th>
            <th>Último mensaje</th>
            <th>Resultado</th>
            <th>Reunión</th>
            <th>Lead</th>
            <th class="text-end">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="fila in cuestionarios" :key="fila.id"
            class="diagnosticos-lista__fila"
            :class="{ 'diagnosticos-lista__fila--sin-ver': fila_sin_ver(fila) }"
            tabindex="0"
            @click="$emit('abrir', fila)"
            @keydown.enter.self="$emit('abrir', fila)"
          >
            <td class="text-nowrap small">{{ fecha(fila) }}</td>
            <td>
              <div class="fw-semibold text-break">{{ fila.contacto.nombre || '—' }}</div>
              <div class="small text-muted text-break">{{ fila.contacto.negocio || '—' }}</div>
              <span v-if="fila.ensayo" class="badge text-bg-light border">Ensayo</span>
              <span v-for="marca in marcas(fila)" :key="marca" class="badge ms-1" :class="clase_de_la_marca(marca)">{{ marca }}</span>
              <div v-if="ventana_de_meta(fila)" class="small text-muted mt-1">{{ ventana_de_meta(fila) }}</div>
              <router-link
                v-if="escribio_al_principal(fila) && ficha(fila)"
                class="badge text-bg-danger text-decoration-none mt-1 d-inline-block"
                :to="ficha(fila)"
                @click.stop
                @keydown.enter.stop
              >{{ escribio_al_principal(fila) }}</router-link>
            </td>
            <td class="text-nowrap small">{{ fila.contacto.whatsapp || '—' }}</td>
            <td class="text-nowrap small" :class="{ 'diagnosticos-lista__texto-sin-ver': fila_sin_ver(fila) }" :title="fila.whatsapp && fila.whatsapp.ultimo_mensaje_at ? fecha_del_ultimo_mensaje(fila) : ''">{{ texto_del_ultimo_mensaje(fila) }}</td>
            <td>
              <span class="diagnosticos-badge" :class="clase_del_resultado(fila.resultado)">{{ fila.resultado_label || fila.resultado }}</span>
              <div v-if="fila.motivo_label" class="small text-muted">{{ fila.motivo_label }}</div>
            </td>
            <td class="small">{{ texto_reunion(fila) || '—' }}</td>
            <td class="small">{{ texto_del_lead(fila.lead) }}</td>
            <td class="text-end text-nowrap">
              <marca-del-diagnostico class="d-inline-block align-middle me-1" :cuestionario="fila" @marcado="$emit('marcado', $event)" />
              <button type="button" class="btn btn-outline-primary btn-sm" @click.stop="$emit('ver', fila)" @keydown.enter.stop>Ver respuestas</button>
              <a
                v-if="enlace(fila)"
                class="btn btn-success btn-sm ms-1"
                :href="enlace(fila)"
                target="_blank"
                rel="noopener"
                @click.stop
                @keydown.enter.stop
              >WhatsApp</a>
              <router-link v-if="ficha(fila)" class="btn btn-outline-secondary btn-sm ms-1" :to="ficha(fila)" @click.stop @keydown.enter.stop>Ficha</router-link>
              <button
                type="button"
                class="btn btn-outline-danger btn-sm ms-1"
                title="Eliminar diagnóstico"
                aria-label="Eliminar diagnóstico"
                @click.stop="$emit('eliminar', fila)"
                @keydown.enter.stop
              ><i class="bi bi-trash" aria-hidden="true" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Teléfono y tablet (< 992 px): una tarjeta por registro con lo mismo apilado. -->
    <div v-if="cuestionarios.length" class="d-lg-none">
      <div v-for="fila in cuestionarios" :key="fila.id" class="card mb-2 diagnosticos-lista__fila"
        :class="{ 'diagnosticos-lista__fila--sin-ver': fila_sin_ver(fila) }"
        tabindex="0"
        @click="$emit('abrir', fila)"
        @keydown.enter.self="$emit('abrir', fila)"
      >
        <div class="card-body py-2 px-3">
          <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
            <span class="diagnosticos-badge" :class="clase_del_resultado(fila.resultado)">{{ fila.resultado_label || fila.resultado }}</span>
            <span v-if="fila.ensayo" class="badge text-bg-light border">Ensayo</span>
            <span v-for="marca in marcas(fila)" :key="marca" class="badge" :class="clase_de_la_marca(marca)">{{ marca }}</span>
            <span class="small text-muted ms-auto">{{ fecha(fila) }}</span>
          </div>
          <div class="fw-semibold text-break">{{ fila.contacto.nombre || '—' }}</div>
          <div class="small text-muted text-break">{{ fila.contacto.negocio || '—' }}</div>
          <div v-if="fila.motivo_label" class="small text-muted">{{ fila.motivo_label }}</div>
          <div class="small mt-1">{{ fila.contacto.whatsapp || '—' }}</div>
          <div v-if="fila.whatsapp && fila.whatsapp.ultimo_mensaje_at" class="small" :class="fila_sin_ver(fila) ? 'diagnosticos-lista__texto-sin-ver' : 'text-muted'" :title="fecha_del_ultimo_mensaje(fila)">Último mensaje: {{ texto_del_ultimo_mensaje(fila) }}<span v-if="fila_sin_ver(fila)"> · sin ver</span></div>
          <div v-if="texto_reunion(fila)" class="small">{{ texto_reunion(fila) }}</div>
          <div class="small text-muted">{{ texto_del_lead(fila.lead) }}</div>
          <div v-if="ventana_de_meta(fila)" class="small text-muted">{{ ventana_de_meta(fila) }}</div>
          <router-link
            v-if="escribio_al_principal(fila) && ficha(fila)"
            class="badge text-bg-danger text-decoration-none mt-1 d-inline-block"
            :to="ficha(fila)"
            @click.stop
            @keydown.enter.stop
          >{{ escribio_al_principal(fila) }}</router-link>
          <marca-del-diagnostico class="mt-2" :cuestionario="fila" @marcado="$emit('marcado', $event)" />
          <div class="d-flex flex-wrap gap-2 mt-2">
            <button type="button" class="btn btn-outline-primary diagnosticos-lista__accion" @click.stop="$emit('ver', fila)" @keydown.enter.stop>Ver respuestas</button>
            <a
              v-if="enlace(fila)"
              class="btn btn-success diagnosticos-lista__accion"
              :href="enlace(fila)"
              target="_blank"
              rel="noopener"
              @click.stop
              @keydown.enter.stop
            >WhatsApp</a>
            <router-link v-if="ficha(fila)" class="btn btn-outline-secondary diagnosticos-lista__accion" :to="ficha(fila)" @click.stop @keydown.enter.stop>Ficha</router-link>
            <button
              type="button"
              class="btn btn-outline-danger diagnosticos-lista__accion"
              title="Eliminar diagnóstico"
              aria-label="Eliminar diagnóstico"
              @click.stop="$emit('eliminar', fila)"
                @keydown.enter.stop
            ><i class="bi bi-trash" aria-hidden="true" /></button>
          </div>
        </div>
      </div>
    </div>

    <view-pagination
      :page="pagina"
      :total_pages="ultima_pagina"
      :total_results="total"
      :per_page="por_pagina"
      :loading="cargando"
      @paginate="$emit('paginar', $event)"
    />
  </div>
</template>

<script>
import ViewPagination from '@/common-vue/components/view/Pagination.vue'
import { clase_del_resultado, texto_de_la_reunion } from '@/utils/cuestionario_lead'
import { enlace_de_whatsapp, ruta_de_la_ficha, texto_de_la_ventana_de_meta, texto_del_lead } from '@/utils/diagnosticos'
import { formatear_fecha_argentina } from '@/utils/fecha_argentina'
import { fila_sin_ver, hace_del_ultimo_mensaje, marcas_de_whatsapp, texto_del_ultimo_mensaje, texto_escribio_al_principal } from '@/utils/conversacion_diagnostico'
import MarcaDelDiagnostico from './MarcaDelDiagnostico.vue'

/**
 * Lista de diagnósticos: tabla en escritorio y tarjetas en teléfono/tablet. No pide nada: recibe la página
 * ya cargada y emite `abrir` (tocar la fila: la conversación de WhatsApp), `ver` (abrir el detalle), `eliminar`, `paginar` (cambiar de página)
 * y `marcado` (Lucas marcó Bueno / No sirve: el módulo recarga la lista y los contadores). En «Nuevos» cada fila muestra el resultado de
 * la pre-calificación (badge + motivo) y cuántos días quedan para avisarle a Meta si resulta ser bueno.
 * Los botones y enlaces de la fila frenan el clic y el Enter (`.stop`) para no abrir la conversación; la fila sólo abre con Enter si el foco está en ella (`.self`).
 */
export default {
  name: 'ListaDeDiagnosticos',
  components: { ViewPagination, MarcaDelDiagnostico },
  props: {
    /** Registros de la página actual (forma de C5 más `lead_id` y `lead`). */
    cuestionarios: { type: Array, default: () => [] },
    /** Página actual (1 en adelante). */
    pagina: { type: Number, default: 1 },
    /** Última página. */
    ultima_pagina: { type: Number, default: 1 },
    /** Total de registros con los filtros vigentes. */
    total: { type: Number, default: 0 },
    /** Registros por página. */
    por_pagina: { type: Number, default: 25 },
    /** Hay un pedido en vuelo. */
    cargando: { type: Boolean, default: false },
  },
  emits: ['ver', 'paginar', 'abrir', 'eliminar', 'marcado'],
  methods: {
    hace_del_ultimo_mensaje,
    /** Texto «Vos · hace 2 días» / «Lead · hace 3 h» del último mensaje (función pura de utils). */
    texto_del_ultimo_mensaje,
    /** true si el lead tiene un mensaje que Lucas todavía no vio (la fila se resalta en rojo). */
    fila_sin_ver,
    /**
     * Fecha y hora exacta del último mensaje (para el tooltip de la columna).
     *
     * @param {Object} fila Registro del listado.
     * @returns {string} Fecha en hora argentina.
     */
    fecha_del_ultimo_mensaje(fila) {
      return new Date(fila.whatsapp.ultimo_mensaje_at).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })
    },
    clase_del_resultado,
    texto_del_lead,
    /**
     * Fecha del envío en hora argentina.
     *
     * @param {Object} fila Registro del listado.
     * @returns {string}
     */
    fecha(fila) {
      return formatear_fecha_argentina(fila.created_at) || '—'
    },
    /**
     * Marcas de WhatsApp del registro («Respondió», «Sugerencia lista», «Mandalo vos», «Programado»); vacío si la API no manda el bloque.
     *
     * @param {Object} fila Registro del listado.
     * @returns {string[]}
     */
    marcas(fila) {
      return marcas_de_whatsapp(fila)
    },
    /**
     * Marca «Escribió al número principal (N)» (misión diagnostico-embudo-propio, U2): el lead del diagnóstico ya no aparece en Leads, así que se avisa acá
     * si tiene mensajes entrantes sin leer en el número principal (el badge lleva a la ficha). '' si no hay.
     *
     * @param {Object} fila Registro del listado.
     * @returns {string}
     */
    escribio_al_principal(fila) {
      return texto_escribio_al_principal(fila)
    },
    /**
     * Color del badge de una marca: «Mandalo vos» es una alerta (rojo), «Sugerencia lista» pide atención (ámbar),
     * «Programado» es neutra (gris) y «Respondió» es informativa (azul).
     *
     * @param {string} marca Texto de la marca.
     * @returns {string} Clases de Bootstrap.
     */
    clase_de_la_marca(marca) {
      if (marca === 'Mandalo vos') {
        return 'text-bg-danger'
      }
      if (marca === 'Programado') {
        return 'text-bg-secondary'
      }
      return marca === 'Sugerencia lista' ? 'text-bg-warning' : 'text-bg-primary'
    },
    /**
     * Texto de la reunión que pidió ('' si no pidió).
     *
     * @param {Object} fila Registro del listado.
     * @returns {string}
     */
    texto_reunion(fila) {
      return texto_de_la_reunion(fila.reunion)
    },
    /**
     * Enlace de WhatsApp del contacto ('' si no hay teléfono usable).
     *
     * @param {Object} fila Registro del listado.
     * @returns {string}
     */
    enlace(fila) {
      return enlace_de_whatsapp(fila.contacto ? fila.contacto.whatsapp : '')
    },
    /**
     * Ubicación de la ficha del lead (null si el registro no tiene lead).
     *
     * @param {Object} fila Registro del listado.
     * @returns {Object|null}
     */
    ficha(fila) {
      return ruta_de_la_ficha(fila.lead)
    },
    /**
     * Días que quedan para avisarle a Meta que el lead fue bueno («Quedan N días…» / «Fuera de la ventana de Meta»); '' si ya tiene marca.
     *
     * @param {Object} fila Registro del listado.
     * @returns {string}
     */
    ventana_de_meta(fila) {
      return texto_de_la_ventana_de_meta(fila, new Date())
    },
  },
}
</script>

<style scoped>
.diagnosticos-badge {
  display: inline-block;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  color: #fff;
}
.cuestionario-badge--calificado {
  background: #198754;
}
.cuestionario-badge--tibio {
  background: #b7791f;
}
.cuestionario-badge--descalificado,
.cuestionario-badge--desconocido {
  background: #6c757d;
}
/* La fila entera se toca para abrir la conversación. */
.diagnosticos-lista__fila {
  cursor: pointer;
}
/*
 * Fila con mensaje del lead sin ver: fondo rojo suave y borde rojo. Usa las variables de Bootstrap 5.3 (`--bs-danger-*`),
 * que cambian solas con el tema claro/oscuro, así el texto mantiene contraste en los dos. En la tabla se pinta el fondo de
 * las celdas con `--bs-table-bg` (si no, el fondo de la celda lo pisa); en la tarjeta, el fondo y el borde de la card.
 */
.diagnosticos-lista__fila--sin-ver {
  --bs-table-bg: var(--bs-danger-bg-subtle);
  --bs-table-hover-bg: var(--bs-danger-bg-subtle);
  --bs-table-color: var(--bs-body-color);
  background-color: var(--bs-danger-bg-subtle);
  border-color: var(--bs-danger-border-subtle);
}
.card.diagnosticos-lista__fila--sin-ver {
  border-left: 4px solid var(--bs-danger);
}
/* Texto del último mensaje cuando está sin ver: rojo y en negrita (color de énfasis del tema, legible en claro y oscuro). */
.diagnosticos-lista__texto-sin-ver {
  color: var(--bs-danger-text-emphasis);
  font-weight: 700;
}
/* Botones de las tarjetas: al menos 44 px de alto para el dedo. */
.diagnosticos-lista__accion {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
</style>
