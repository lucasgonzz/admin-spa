<template>
  <!-- Tarjeta entera = un solo botón (se alcanza con teclado y se toca completa en el teléfono). Los estilos están
       en `estilos.css` (la hoja global del centro). -->
  <button
    type="button"
    class="tarjeta-curso"
    :class="['situacion-' + situacion, { 'con-imagen': mostrar_imagen }]"
    :aria-label="etiqueta"
    :aria-current="situacion === 'en_curso' ? 'step' : null"
    @click="$emit('abrir', curso.nro)"
  >
    <!-- Ilustración del curso, o el degradé de respaldo si no hay archivo (la imagen es decorativa: el nombre
         está en el texto). La caja tiene proporción fija, así que la tarjeta no salta cuando la imagen llega. -->
    <span class="tc-imagen" aria-hidden="true">
      <img
        v-if="mostrar_imagen"
        :src="ruta"
        alt=""
        loading="lazy"
        decoding="async"
        @error="falta_la_imagen = true"
      />
      <span v-else class="tc-respaldo" :style="{ '--tono': tono }">
        <b>{{ curso.nro }}</b>
      </span>
      <!-- Sello de curso completo. -->
      <span v-if="situacion === 'completo'" class="tc-sello">✓</span>
      <!-- Dónde seguir. -->
      <span v-else-if="situacion === 'en_curso'" class="tc-insignia">Seguís acá</span>
    </span>

    <span class="tc-cuerpo">
      <span class="tc-numero">Curso {{ curso.nro }}</span>
      <span class="tc-nombre">{{ curso.nombre }}</span>

      <!-- Con sesión: cuántos videos vistos y la barra. Sin sesión no hay avance (decisión de Lucas). -->
      <span v-if="con_sesion" class="tc-avance">
        <span class="tc-texto">{{ vistos }} de {{ total }} {{ total === 1 ? 'video visto' : 'videos vistos' }}</span>
        <span class="barra tc-barra" aria-hidden="true"><i :style="{ width: porcentaje + '%' }" /></span>
      </span>
      <span v-else class="tc-avance">
        <span class="tc-texto">{{ total }} {{ total === 1 ? 'video' : 'videos' }}<template v-if="duracion"> · {{ duracion }}</template></span>
      </span>

      <!-- Pie: el botón del curso en curso, o el estado de los demás. -->
      <span class="tc-pie">
        <span v-if="situacion === 'en_curso'" class="tc-accion">{{ vistos > 0 || empezado ? 'Continuar' : 'Empezar' }} <i aria-hidden="true">→</i></span>
        <span v-else-if="situacion === 'completo'" class="tc-estado ok">Completo</span>
        <span v-else-if="situacion === 'empezado'" class="tc-estado">En progreso</span>
        <span v-else-if="situacion === 'pendiente'" class="tc-estado">Más adelante</span>
        <span v-else class="tc-estado">Ver curso</span>
      </span>
    </span>
  </button>
</template>

<script>
import { tono_de_respaldo } from '../../recorrido'
import { imagen_del_curso } from '../../imagenes_cursos'
import { minutos_texto } from '../../utiles'

/**
 * Tarjeta de un curso del recorrido (una carpeta): ilustración arriba, número y nombre, "n de N videos vistos" con
 * barra y, según su situación, el sello de completo, la insignia "Seguís acá" con el botón "Continuar"/"Empezar", o un
 * estado suave ("Más adelante") para los cursos que vienen después del que está en curso. NUNCA bloquea el clic: los
 * cursos pendientes se pueden abrir igual.
 *
 * Situaciones (las calcula `Index.vue`):
 * - `completo`: todos los videos vistos (con sesión).
 * - `en_curso`: el primero no completo.
 * - `empezado`: otro curso con algo visto, que viene después del que está en curso.
 * - `pendiente`: otro curso sin nada visto, que viene después del que está en curso.
 * - `neutro`: sin sesión (no hay avance que mostrar).
 */
export default {
  name: 'TarjetaCurso',
  props: {
    /** Carpeta: `{ nro, nombre }`. */
    curso: { type: Object, required: true },
    /** Cuántos videos del curso están terminados. */
    vistos: { type: Number, default: 0 },
    /** Cuántos videos tiene el curso. */
    total: { type: Number, default: 0 },
    /** Segundos de material del curso (para "N videos · M min" sin sesión). */
    segundos: { type: Number, default: 0 },
    /** true si hay sesión (sin sesión no se muestra avance). */
    con_sesion: { type: Boolean, default: false },
    /** `completo` | `en_curso` | `empezado` | `pendiente` | `neutro`. */
    situacion: { type: String, default: 'neutro' },
    /** true si hay un video a medias en el curso (para decir "Continuar" y no "Empezar"). */
    empezado: { type: Boolean, default: false },
  },
  emits: ['abrir'],
  data() {
    return {
      /** true cuando el archivo de la ilustración no cargó (no existe: el servidor contesta el HTML de la app). */
      falta_la_imagen: false,
    }
  },
  computed: {
    /**
     * URL de la ilustración empaquetada en `assets/` (ver `imagenes_cursos.js`), o null si no hay para ese curso.
     * @returns {string|null}
     */
    ruta() {
      return imagen_del_curso(this.curso.nro)
    },
    /**
     * true si hay que dibujar la imagen (hay ruta y no falló).
     * @returns {boolean}
     */
    mostrar_imagen() {
      return !!this.ruta && !this.falta_la_imagen
    },
    /**
     * Matiz del degradé de respaldo.
     * @returns {number}
     */
    tono() {
      return tono_de_respaldo(this.curso.nro)
    },
    /**
     * Porcentaje de videos vistos (0–100).
     * @returns {number}
     */
    porcentaje() {
      return this.total > 0 ? Math.round((this.vistos / this.total) * 100) : 0
    },
    /**
     * "18 min" de material, o '' si no hay.
     * @returns {string}
     */
    duracion() {
      return minutos_texto(this.segundos)
    },
    /**
     * Nombre accesible del botón: lo que se lee sin ver la tarjeta.
     * @returns {string}
     */
    etiqueta() {
      /** Cuántos videos. */
      const videos = this.total + (this.total === 1 ? ' video' : ' videos')
      /** Avance, si hay sesión. */
      const avance = this.con_sesion ? this.vistos + ' de ' + this.total + (this.total === 1 ? ' video visto' : ' videos vistos') : videos
      /** Situación dicha en palabras. */
      const dicho = {
        completo: ', completo',
        en_curso: ', curso en curso: ' + (this.vistos > 0 || this.empezado ? 'continuar' : 'empezar'),
        empezado: ', en progreso',
        pendiente: ', más adelante',
        neutro: '',
      }[this.situacion]
      return 'Curso ' + this.curso.nro + ': ' + this.curso.nombre + ', ' + avance + (dicho || '')
    },
  },
}
</script>
