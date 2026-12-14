<template>
  <!-- Resumen de arriba del recorrido: cuánto lleva visto y el botón grande para seguir. -->
  <div class="resumen-recorrido">
    <!-- Con sesión y algo por ver. -->
    <template v-if="con_sesion && siguiente">
      <p class="rr-avance">
        <!-- Cada número va con su etiqueta en un span propio: al angostar la pantalla, flex-wrap los baja enteros. -->
        <span class="rr-cuenta">
          <b>{{ vistos }} de {{ total }}</b> {{ total === 1 ? 'video visto' : 'videos vistos' }}
        </span>
        <span class="barra rr-barra" aria-hidden="true"><i :style="{ width: porcentaje + '%' }" /></span>
        <span class="rr-cuenta">
          <b>{{ minutos_vistos }} de {{ minutos_totales }}</b> {{ etiqueta_minutos }}
        </span>
      </p>
      <button type="button" class="rr-boton" @click="$emit('continuar')">
        <span class="rr-accion">{{ hay_avance ? 'Continuar' : 'Empezar' }}</span>
        <span class="rr-destino">{{ curso_nombre }} · {{ video_titulo }}</span>
        <i class="rr-flecha" aria-hidden="true">→</i>
      </button>
    </template>

    <!-- Con sesión y todo visto: las dos cuentas (sólo si hay catálogo) y el mensaje de finalización de siempre. -->
    <template v-else-if="con_sesion">
      <p v-if="total > 0" class="rr-avance">
        <span class="rr-cuenta">
          <b>{{ vistos }} de {{ total }}</b> {{ total === 1 ? 'video visto' : 'videos vistos' }}
        </span>
        <span class="rr-cuenta">
          <b>{{ minutos_vistos }} de {{ minutos_totales }}</b> {{ etiqueta_minutos }}
        </span>
      </p>
      <p class="rr-listo">
        <span aria-hidden="true">✓</span> Completaste todos los cursos. Podés volver a cualquier video cuando quieras.
      </p>
    </template>

    <!-- Sin sesión: no hay avance que mostrar, sólo por dónde empezar. -->
    <template v-else>
      <button v-if="siguiente" type="button" class="rr-boton" @click="$emit('continuar')">
        <span class="rr-accion">Empezar por el curso {{ curso_numero }}</span>
        <span class="rr-destino">{{ curso_nombre }}</span>
        <i class="rr-flecha" aria-hidden="true">→</i>
      </button>
      <p class="linea-invitado">{{ linea_invitado }}</p>
    </template>
  </div>
</template>

<script>
import { LINEA_INVITADO, recortar } from '../../utiles'

/** Formato de los minutos: español de Argentina (coma decimal) con hasta un decimal. */
const FORMATO_MINUTOS = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

/**
 * Pasa segundos a minutos escritos en es-AR con hasta un decimal (140 s → "2,3").
 * @param {number} segundos Segundos ya sumados: se redondea una sola vez, sobre el total.
 * @returns {string}
 */
function formatear_minutos(segundos) {
  return FORMATO_MINUTOS.format((Number(segundos) || 0) / 60)
}

/**
 * Resumen del recorrido: "n de 379 videos vistos" con barra, "X de Y minutos vistos" y el botón principal "Continuar" / "Empezar" que lleva al
 * video donde seguir. Sin sesión muestra "Empezar por el curso N" y la línea de invitado. Con todo completo, un
 * mensaje y ningún botón.
 */
export default {
  name: 'ResumenRecorrido',
  props: {
    /** true si hay sesión. */
    con_sesion: { type: Boolean, default: false },
    /** Videos terminados en todo el centro. */
    vistos: { type: Number, default: 0 },
    /** Videos en todo el centro. */
    total: { type: Number, default: 0 },
    /** Segundos vistos en todo el centro (un video terminado cuenta entero; uno a medias, su fracción). */
    segundos_vistos: { type: Number, default: 0 },
    /** Segundos que duran todos los videos del centro. */
    segundos_totales: { type: Number, default: 0 },
    /** Curso al que lleva el botón (`{ nro, nombre }`), o null si no hay nada por ver. */
    curso: { type: Object, default: null },
    /** Video al que lleva el botón (el que está a medias o el siguiente sin ver), o null. */
    siguiente: { type: Object, default: null },
    /** true si ya hay algo visto o empezado (dice "Continuar" y no "Empezar"). */
    hay_avance: { type: Boolean, default: false },
  },
  emits: ['continuar'],
  computed: {
    /**
     * Porcentaje de videos vistos (0–100).
     * @returns {number}
     */
    porcentaje() {
      return this.total > 0 ? Math.round((this.vistos / this.total) * 100) : 0
    },
    /**
     * Minutos vistos, en es-AR con hasta un decimal.
     * @returns {string}
     */
    minutos_vistos() {
      return formatear_minutos(this.segundos_vistos)
    },
    /**
     * Minutos de todos los videos, en es-AR con hasta un decimal.
     * @returns {string}
     */
    minutos_totales() {
      return formatear_minutos(this.segundos_totales)
    },
    /**
     * Etiqueta de la cuenta de minutos: singular sólo si el total es exactamente un minuto.
     * @returns {string}
     */
    etiqueta_minutos() {
      return this.minutos_totales === '1' ? 'minuto visto' : 'minutos vistos'
    },
    /**
     * Nombre del curso del botón.
     * @returns {string}
     */
    curso_nombre() {
      return this.curso ? this.curso.nombre : ''
    },
    /**
     * Número del curso del botón.
     * @returns {number|string}
     */
    curso_numero() {
      return this.curso ? this.curso.nro : ''
    },
    /**
     * Título del video del botón, recortado para que no desborde.
     * @returns {string}
     */
    video_titulo() {
      return this.siguiente ? recortar(this.siguiente.titulo, 60) : ''
    },
    /**
     * Línea que invita a entrar para guardar el avance.
     * @returns {string}
     */
    linea_invitado() {
      return LINEA_INVITADO
    },
  },
}
</script>
