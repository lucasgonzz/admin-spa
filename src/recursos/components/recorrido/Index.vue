<template>
  <section class="recorrido" aria-labelledby="recorrido-titulo">
    <header class="recorrido-cabecera">
      <!-- Foco de destino al volver al recorrido (Escape o "← Recorrido"): tabindex -1, no entra en el orden de tab. -->
      <h2 id="recorrido-titulo" ref="titulo" tabindex="-1">Cursos para empezar</h2>
      <p class="recorrido-bajada">Elegí un curso para conocer un módulo paso a paso. Para resolver una tarea puntual, buscá el video en la <strong>Bitácora</strong>.</p>
      <resumen-recorrido
        :con_sesion="con_sesion"
        :vistos="vistos_totales"
        :total="videos_totales"
        :segundos_vistos="segundos_vistos_totales"
        :segundos_totales="segundos_totales"
        :curso="curso_destacado"
        :siguiente="video_destacado"
        :hay_avance="hay_avance"
        @continuar="continuar"
      />
    </header>

    <!-- Las tarjetas van en el orden de los cursos (0, 1, 2…): el teclado y el lector de pantalla siguen el camino aunque
         la fila par se vea de derecha a izquierda. La posición en la grilla la pone la serpentina. -->
    <ol class="recorrido-grilla" role="list" ref="grilla" :style="{ '--columnas': columnas }">
      <li
        v-for="(c, i) in cursos_con_avance"
        :key="c.nro"
        class="recorrido-item"
        :class="clases_del_item(c, i)"
        :style="{ gridRow: casilleros[i].fila, gridColumn: casilleros[i].columna, '--i': i }"
      >
        <tarjeta-curso
          :curso="{ nro: c.nro, nombre: c.nombre }"
          :vistos="c.vistos"
          :total="c.total"
          :segundos="c.segundos"
          :con_sesion="con_sesion"
          :situacion="c.situacion"
          :empezado="c.empezado"
          @abrir="abrir_curso"
        />
      </li>
    </ol>
  </section>
</template>

<script>
import ResumenRecorrido from './ResumenRecorrido.vue'
import TarjetaCurso from './TarjetaCurso.vue'
import { estado, terminado, fraccion, abrir_curso, guided_courses } from '../../estado'
import { contar_vistos, curso_en_curso, columnas_para_ancho, serpentina, video_para_continuar } from '../../recorrido'

/**
 * Pantalla del recorrido (misión recursos-roadmap-cursos): se ve en el panel derecho cuando no hay ningún video abierto.
 * Los cursos introductorios van en serpentina (la fila 1 de izquierda a derecha, la 2 de
 * derecha a izquierda…) unidos por flechas que se pintan de verde cuando el curso de origen está completo.
 *
 * Es el orquestador: calcula el avance de cada curso con las funciones puras de `recorrido.js` y se lo pasa a
 * `ResumenRecorrido` y a cada `TarjetaCurso`. Las flechas son un adorno CSS de cada ítem (clases `conector-*`): como la
 * bajada entre filas cae siempre en la misma columna, no hace falta medir el DOM.
 */
export default {
  name: 'Recorrido',
  components: { ResumenRecorrido, TarjetaCurso },
  data() {
    return {
      /** Estado compartido de la página. */
      estado: estado,
      /** Cuántas tarjetas por fila entran en el ancho actual (1 hasta que se mide). */
      columnas: 1,
    }
  },
  computed: {
    /**
     * true si hay sesión (sin sesión no se muestra avance: decisión de Lucas).
     * @returns {boolean}
     */
    con_sesion() {
      return !!this.estado.usuario
    },
    /**
     * Cursos del catálogo, en el orden del recorrido.
     * @returns {Array<Object>}
     */
    cursos() {
      return guided_courses.value
    },
    /**
     * Número del curso con una lección a medias o del primero no completo, o null si no hay sesión o ya están todos completos.
     * @returns {number|null}
     */
    nro_en_curso() {
      if (!this.con_sesion) return null
      /** Primero se ofrece retomar un video a medias, incluso si se empezó por otro módulo. */
      const started = this.cursos.find(course => course.videos.some(video => !this.es_terminado(video) && this.es_empezado(video)))
      return started ? started.nro : curso_en_curso(this.cursos, this.es_terminado)
    },
    /**
     * Cada curso con su avance y su situación (`completo`, `en_curso`, `empezado`, `pendiente`, `neutro`).
     * @returns {Array<Object>}
     */
    cursos_con_avance() {
      /** Cursos con el avance calculado. */
      const salida = []
      this.cursos.forEach((c) => {
        /** Videos vistos y total. */
        const cuenta = contar_vistos(c.videos, this.es_terminado)
        /** true si hay un video a medias. */
        const empezado = this.con_sesion && c.videos.some((v) => !this.es_terminado(v) && this.es_empezado(v))
        /** Situación de la tarjeta. */
        let situacion = 'neutro'
        if (this.con_sesion) {
          if (cuenta.total > 0 && cuenta.vistos === cuenta.total) {
            situacion = 'completo'
          } else if (c.nro === this.nro_en_curso) {
            situacion = 'en_curso'
          } else if (cuenta.vistos > 0 || empezado) {
            situacion = 'empezado'
          } else {
            situacion = 'pendiente'
          }
        }
        salida.push({
          nro: c.nro,
          nombre: c.nombre,
          vistos: cuenta.vistos,
          total: cuenta.total,
          segundos: c.videos.reduce(function (suma, v) {
            return suma + (Number(v.duracion) || 0)
          }, 0),
          segundos_vistos: this.segundos_vistos_de(c.videos),
          empezado: empezado,
          situacion: situacion,
        })
      })
      return salida
    },
    /**
     * Lugar de cada tarjeta en la grilla y hacia dónde sale su flecha.
     * @returns {Array<Object>}
     */
    casilleros() {
      return serpentina(this.cursos_con_avance.length, this.columnas)
    },
    /**
     * Videos terminados en los cursos.
     * @returns {number}
     */
    vistos_totales() {
      return this.cursos_con_avance.reduce(function (suma, c) {
        return suma + c.vistos
      }, 0)
    },
    /**
     * Videos en los cursos.
     * @returns {number}
     */
    videos_totales() {
      return this.cursos_con_avance.reduce(function (suma, c) {
        return suma + c.total
      }, 0)
    },
    /**
     * Segundos vistos en los cursos (se suman segundos; recién el resumen los pasa a minutos).
     * @returns {number}
     */
    segundos_vistos_totales() {
      return this.cursos_con_avance.reduce(function (suma, c) {
        return suma + c.segundos_vistos
      }, 0)
    },
    /**
     * Segundos que duran todos los videos de los cursos.
     * @returns {number}
     */
    segundos_totales() {
      return this.cursos_con_avance.reduce(function (suma, c) {
        return suma + c.segundos
      }, 0)
    },
    /**
     * Curso al que lleva el botón de arriba: el curso en curso con sesión; el primero sin sesión.
     * @returns {Object|null}
     */
    curso_destacado() {
      /** Número a buscar. */
      const nro = this.con_sesion ? this.nro_en_curso : this.cursos.length ? this.cursos[0].nro : null
      return (
        this.cursos.find(function (c) {
          return c.nro === nro
        }) || null
      )
    },
    /**
     * Video al que lleva el botón de arriba: el que está a medias o, si no, el primero sin ver del curso destacado.
     * Sin sesión, el primero del curso.
     * @returns {Object|null}
     */
    video_destacado() {
      if (!this.curso_destacado) {
        return null
      }
      if (!this.con_sesion) {
        return this.curso_destacado.videos[0] || null
      }
      return video_para_continuar(this.curso_destacado.videos, this.es_terminado, this.es_empezado)
    },
    /**
     * true si ya hay algo visto o empezado en el centro (dice "Continuar" y no "Empezar").
     * @returns {boolean}
     */
    hay_avance() {
      return this.cursos_con_avance.some(function (c) {
        return c.vistos > 0 || c.empezado
      })
    },
  },
  mounted() {
    this.medir()
    if (typeof ResizeObserver === 'function' && this.$refs.grilla) {
      this.observador = new ResizeObserver(this.medir)
      this.observador.observe(this.$refs.grilla)
    } else {
      window.addEventListener('resize', this.medir)
    }
  },
  beforeUnmount() {
    if (this.observador) {
      this.observador.disconnect()
    } else {
      window.removeEventListener('resize', this.medir)
    }
  },
  methods: {
    /** Abre el temario seleccionado en vez de toda la carpeta. @param {number} nro */
    abrir_curso(nro) {
      abrir_curso(nro, true)
    },
    /**
     * Terminado, sólo con sesión (sin sesión no hay avance).
     * @param {Object} v
     * @returns {boolean}
     */
    es_terminado(v) {
      return this.con_sesion && terminado(v)
    },
    /**
     * Empezado (visto más del 1 %) y todavía no terminado, sólo con sesión.
     * @param {Object} v
     * @returns {boolean}
     */
    es_empezado(v) {
      return this.con_sesion && fraccion(v) > 0.01
    },
    /**
     * Segundos vistos de una lista de videos: uno terminado (criterio de `terminado()`) suma su duración entera y uno
     * a medias, la fracción de `fraccion()` sobre SU duración. Sin sesión no hay avance: 0.
     * @param {Array<Object>} videos Videos del curso.
     * @returns {number}
     */
    segundos_vistos_de(videos) {
      if (!this.con_sesion) {
        return 0
      }
      /** Segundos acumulados. */
      let suma = 0
      videos.forEach((v) => {
        /** Duración del video en segundos. */
        const duracion = Number(v.duracion) || 0
        suma += this.es_terminado(v) ? duracion : duracion * fraccion(v)
      })
      return suma
    },
    /**
     * Mide el ancho de la grilla y elige cuántas tarjetas por fila entran.
     * @returns {void}
     */
    medir() {
      if (this.$refs.grilla) {
        this.columnas = columnas_para_ancho(this.$refs.grilla.clientWidth)
      }
    },
    /**
     * Clases de un ítem: hacia dónde sale su flecha y si va verde (el curso de origen está completo y hay sesión).
     * @param {Object} c Curso con avance.
     * @param {number} i Posición en el recorrido.
     * @returns {Array<string>}
     */
    clases_del_item(c, i) {
      /** Hacia dónde sale la flecha, o null en la última tarjeta. */
      const conector = this.casilleros[i] ? this.casilleros[i].conector : null
      /** Clases del ítem. */
      const clases = []
      if (conector) {
        clases.push('conector-' + conector)
        if (c.situacion === 'completo') {
          clases.push('conector-ok')
        }
      }
      return clases
    },
    /**
     * Lleva al video del botón de arriba (abre el curso destacado en su próximo video).
     * @returns {void}
     */
    continuar() {
      if (this.curso_destacado) {
        this.abrir_curso(this.curso_destacado.nro)
      }
    },
    /**
     * Deja el foco en el título del recorrido (al volver con Escape o con el botón, el foco no se pierde en el body).
     * @returns {void}
     */
    enfocar_titulo() {
      if (this.$refs.titulo) {
        this.$refs.titulo.focus({ preventScroll: true })
      }
    },
  },
}
</script>
