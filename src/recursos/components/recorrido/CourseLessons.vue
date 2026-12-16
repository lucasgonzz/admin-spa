<template>
  <section class="course-lessons" aria-label="Curso actual">
    <div class="course-heading">
      <strong>{{ course.nombre }}</strong>
      <span>Lección {{ position }} de {{ course.videos.length }}</span>
    </div>
    <p v-if="course.goal">{{ course.goal }}</p>
    <p v-if="tip" class="course-tip">{{ tip }}</p>
    <details>
      <summary>Ver temario</summary>
      <ol>
        <li v-for="video in course.videos" :key="video.codigo">
          <button
            type="button"
            :aria-current="video.codigo === estado.actual ? 'step' : null"
            @click="abrir_video(video.codigo, course.nro)"
          >
            <span>{{ video.titulo }}</span>
            <span v-if="estado.usuario && terminado(video)" class="course-done">✓ Visto</span>
            <span class="course-duration">{{ mmss(video.duracion) }}</span>
          </button>
          <p v-if="video.codigo !== estado.actual && course.tips && course.tips[video.codigo]">{{ course.tips[video.codigo] }}</p>
        </li>
      </ol>
    </details>
  </section>
</template>

<script>
import { estado, abrir_video, terminado } from '../../estado'
import { mmss } from '../../utiles'

/** Temario del curso, con una guía breve para la lección que se está viendo. */
export default {
  name: 'CourseLessons',
  props: {
    /** Curso publicado con las lecciones disponibles en el orden didáctico. */
    course: { type: Object, required: true },
  },
  data() {
    return { estado }
  },
  computed: {
    /** Número de lección visible, contando solo las publicadas. @returns {number} */
    position() {
      return this.course.videos.findIndex(video => video.codigo === this.estado.actual) + 1
    },
    /** Consejo específico de la lección, si hay uno. @returns {string} */
    tip() {
      return this.course.tips?.[this.estado.actual] || ''
    },
  },
  methods: { abrir_video, terminado, mmss },
}
</script>
