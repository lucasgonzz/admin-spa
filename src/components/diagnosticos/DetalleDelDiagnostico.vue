<template>
  <div v-if="cuestionario" class="diagnosticos-detalle small">
    <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
      <span class="diagnosticos-badge" :class="clase_del_resultado(cuestionario.resultado)">{{ cuestionario.resultado_label || cuestionario.resultado }}</span>
      <span v-if="cuestionario.ensayo" class="badge text-bg-light border">Ensayo</span>
      <span class="text-muted ms-auto">{{ fecha }}</span>
    </div>
    <p v-if="cuestionario.motivo_label" class="mb-2">{{ cuestionario.motivo_label }}</p>

    <!-- Marca manual (Bueno / No sirve) y «Tuvo reunión»: se muestra acá qué pasó con Meta porque el modal tapa la lista. -->
    <marca-del-diagnostico
      class="mb-3"
      :cuestionario="cuestionario"
      con_reunion
      mostrar_mensaje
      @marcado="$emit('marcado', $event)"
      @reunion="$emit('marcado', $event)"
    />
    <p v-if="ventana_de_meta" class="text-muted mb-2">{{ ventana_de_meta }}</p>

    <h6 class="mt-3">Respuestas</h6>
    <ul class="list-unstyled mb-3">
      <li v-for="(item, indice) in cuestionario.respuestas" :key="indice" class="mb-1">
        <span class="text-muted">{{ item.pregunta }}</span><br />
        <strong class="text-break">{{ item.respuesta }}</strong>
      </li>
    </ul>

    <h6>Contacto</h6>
    <ul class="list-unstyled mb-3">
      <li><span class="text-muted">Nombre:</span> {{ cuestionario.contacto.nombre || '—' }}</li>
      <li><span class="text-muted">Negocio:</span> {{ cuestionario.contacto.negocio || '—' }}</li>
      <li><span class="text-muted">WhatsApp:</span> {{ cuestionario.contacto.whatsapp || '—' }}</li>
      <li class="text-break"><span class="text-muted">Mail:</span> {{ cuestionario.contacto.email || '—' }}</li>
    </ul>

    <p v-if="reunion_texto" class="mb-2">
      {{ reunion_texto }}
      <a v-if="cuestionario.reunion && cuestionario.reunion.meet_url" :href="cuestionario.reunion.meet_url" target="_blank" rel="noopener">Abrir Meet</a>
    </p>

    <!-- Fecha de la reunión editable a mano (U3): no le manda nada al lead. -->
    <h6 class="mt-3">Fecha de la reunión</h6>
    <fecha-de-la-reunion class="mb-3" :cuestionario="cuestionario" @guardada="$emit('marcado', $event)" />

    <!-- Bot de transcripción de la videollamada (U4): transcribe y resume la reunión. -->
    <h6 class="mt-3">Grabación de la videollamada</h6>
    <grabacion-de-la-reunion class="mb-3" :cuestionario="cuestionario" @actualizada="$emit('marcado', $event)" />

    <p class="mb-2"><span class="text-muted">Lead:</span> {{ texto_del_lead(cuestionario.lead) }}</p>
    <p class="mb-3 text-break"><span class="text-muted">Atribución:</span> {{ atribucion_texto }}</p>

    <div class="d-flex flex-wrap gap-2">
      <a v-if="enlace" class="btn btn-success diagnosticos-detalle__accion" :href="enlace" target="_blank" rel="noopener">WhatsApp</a>
      <button
        v-if="conversacion_habilitada"
        type="button"
        class="btn btn-primary diagnosticos-detalle__accion"
        @click="$emit('ver_conversacion', cuestionario)"
      >Ver conversación de WhatsApp</button>
      <router-link v-if="ficha" class="btn btn-outline-secondary diagnosticos-detalle__accion" :to="ficha" @click="$emit('cerrar')">Ficha del lead</router-link>
    </div>
  </div>
</template>

<script>
import { clase_del_resultado, texto_de_la_reunion } from '@/utils/cuestionario_lead'
import { enlace_de_whatsapp, ruta_de_la_ficha, texto_de_la_ventana_de_meta, texto_del_lead } from '@/utils/diagnosticos'
import { formatear_fecha_argentina } from '@/utils/fecha_argentina'
import FechaDeLaReunion from './FechaDeLaReunion.vue'
import GrabacionDeLaReunion from './GrabacionDeLaReunion.vue'
import MarcaDelDiagnostico from './MarcaDelDiagnostico.vue'

/**
 * Detalle de un diagnóstico (dentro del modal): resultado, las respuestas con sus textos legibles (vienen del
 * servidor, no se duplican acá), contacto, reunión, atribución, estado del lead y los botones de WhatsApp y ficha. Arriba lleva la
 * marca manual (Bueno / No sirve), «Tuvo reunión», la fecha de la reunión editable y la grabación de la videollamada con el bot; al cambiar algo avisa con `marcado` para que el módulo recargue lista y contadores.
 */
export default {
  name: 'DetalleDelDiagnostico',
  components: { FechaDeLaReunion, GrabacionDeLaReunion, MarcaDelDiagnostico },
  props: {
    /** Registro del listado (forma de C5 más `lead_id` y `lead`); null si no hay uno elegido. */
    cuestionario: { type: Object, default: null },
    /** true si el admin puede ver la conversación de WhatsApp (viene del listado; sin el campo, no se muestra el botón). */
    conversacion_habilitada: { type: Boolean, default: false },
  },
  emits: ['cerrar', 'ver_conversacion', 'marcado'],
  computed: {
    /** Fecha del envío en hora argentina. */
    fecha() {
      return this.cuestionario ? formatear_fecha_argentina(this.cuestionario.created_at) || '—' : ''
    },
    /** Texto de la reunión ('' si no pidió). */
    reunion_texto() {
      return this.cuestionario ? texto_de_la_reunion(this.cuestionario.reunion) : ''
    },
    /** Días que quedan para avisarle a Meta que fue bueno ('' si ya tiene marca o no hay fecha). */
    ventana_de_meta() {
      return this.cuestionario ? texto_de_la_ventana_de_meta(this.cuestionario, new Date()) : ''
    },
    /** Enlace de WhatsApp ('' si no hay teléfono usable). */
    enlace() {
      return this.cuestionario ? enlace_de_whatsapp(this.cuestionario.contacto && this.cuestionario.contacto.whatsapp) : ''
    },
    /** Ubicación de la ficha del lead (null sin lead). */
    ficha() {
      return this.cuestionario ? ruta_de_la_ficha(this.cuestionario.lead) : null
    },
    /** Atribución (UTM, campaña, anuncio) en una línea «clave: valor · …» o «Sin atribución». */
    atribucion_texto() {
      /** Bloque de atribución del registro (objeto vacío si no hay). */
      const atribucion = (this.cuestionario && this.cuestionario.atribucion) || {}
      /** Pares «clave: valor» con valor. */
      const partes = []
      Object.keys(atribucion).forEach(function (clave) {
        if (atribucion[clave]) {
          partes.push(clave + ': ' + atribucion[clave])
        }
      })
      return partes.length ? partes.join(' · ') : 'Sin atribución'
    },
  },
  methods: {
    clase_del_resultado,
    texto_del_lead,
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
/* Botones del detalle: al menos 44 px de alto en teléfono para el dedo. */
@media (max-width: 767.98px) {
  .diagnosticos-detalle__accion {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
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
</style>
