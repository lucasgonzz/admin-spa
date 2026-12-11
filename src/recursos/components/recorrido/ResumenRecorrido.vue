<template>
  <!-- Resumen de arriba del recorrido: cuánto lleva visto y el botón grande para seguir. -->
  <div class="resumen-recorrido">
    <!-- Con sesión y algo por ver. -->
    <template v-if="con_sesion && siguiente">
      <p class="rr-avance">
        <b>{{ vistos }} de {{ total }}</b> {{ total === 1 ? 'video visto' : 'videos vistos' }}
        <span class="barra rr-barra" aria-hidden="true"><i :style="{ width: porcentaje + '%' }" /></span>
      </p>
      <button type="button" class="rr-boton" @click="$emit('continuar')">
        <span class="rr-accion">{{ hay_avance ? 'Continuar' : 'Empezar' }}</span>
        <span class="rr-destino">{{ curso_nombre }} · {{ video_titulo }}</span>
        <i class="rr-flecha" aria-hidden="true">→</i>
      </button>
    </template>

    <!-- Con sesión y todo visto. -->
    <p v-else-if="con_sesion" class="rr-listo">
      <span aria-hidden="true">✓</span> Completaste todos los cursos. Podés volver a cualquier video cuando quieras.
    </p>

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

/**
 * Resumen del recorrido: "n de 379 videos vistos" con barra y el botón principal "Continuar" / "Empezar" que lleva al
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
