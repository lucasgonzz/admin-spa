<template>
  <!--
    Sección «Prueba gratuita» de la ficha del lead en el tablero (misión ficha-lead-prueba): estado, días y fecha de
    fin editables (o sólo lectura para el perfil «Sólo Leads») y el link del sistema. Si el lead no está en prueba ni
    tiene link, o si el pedido falla, no pinta nada.
  -->
  <section v-if="visible" class="pl-ficha__block prueba-en-ficha">
    <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
      <h3 class="h6 mb-0">Prueba gratuita</h3>
      <span class="badge" :class="badge_class">{{ badge_label }}</span>
      <span v-if="prueba.en_prueba && prueba.vence_el" class="small text-muted">
        Termina el {{ fecha_legible(prueba.vence_el) }} ({{ prueba.trial_days }} {{ prueba.trial_days === 1 ? 'día' : 'días' }})
      </span>
    </div>

    <prueba-vencimiento-editor
      v-if="prueba.en_prueba && prueba.estado !== 'prueba_borrada'"
      :prueba="prueba"
      :ruta="ruta"
      :solo_lectura="!editable"
      @guardado="al_guardar"
    />
    <p v-else-if="prueba.haciendo_prueba && !prueba.en_prueba" class="small text-muted mb-2">
      Este lead figura en prueba sin un sistema de prueba del admin: no hay días ni fecha para editar.
    </p>

    <prueba-link-del-sistema :prueba="prueba" @guardado="al_guardar" />
  </section>
</template>

<script>
import api from '@/utils/axios'
import PruebaVencimientoEditor from '@/components/prueba/PruebaVencimientoEditor.vue'
import PruebaLinkDelSistema from '@/components/prueba/PruebaLinkDelSistema.vue'
import { fecha_legible, mostrar_en_ficha, puede_editar_vencimiento } from '@/utils/prueba_vencimiento'

/**
 * Sección «Prueba gratuita» de la ficha del tablero. Pide `GET /lead/{lead_id}/prueba` al abrirse (silencioso).
 *
 * Props: `lead_id` y `solo_lectura` (perfil «Sólo Leads»: ve los valores y carga el link, no cambia días ni fecha).
 * Eventos: `cambiada` cuando se guardó algo (la ficha recarga su estado). Al guardar dispara además en `window` el
 * evento `admin-spa-prueba-actualizada` `{lead_id, client_id}` para que la solapa «Prueba» de abajo se recargue.
 */
export default {
  name: 'PruebaEnFicha',
  components: { PruebaVencimientoEditor, PruebaLinkDelSistema },
  props: {
    lead_id: { type: Number, required: true },
    solo_lectura: { type: Boolean, default: false },
  },
  emits: ['cambiada'],
  data() {
    return {
      // Respuesta de GET /lead/{id}/prueba (null mientras carga o si falló).
      prueba: null,
    }
  },
  computed: {
    ruta() {
      return '/lead/' + this.lead_id + '/prueba'
    },
    visible() {
      return mostrar_en_ficha(this.prueba)
    },
    editable() {
      return puede_editar_vencimiento(this.prueba, this.solo_lectura)
    },
    badge_label() {
      if (!this.prueba) {
        return ''
      }
      if (this.prueba.estado === 'prueba_vencida') {
        return 'Prueba vencida'
      }
      if (this.prueba.estado === 'prueba_borrada') {
        return 'Prueba borrada'
      }
      return 'Prueba activa'
    },
    badge_class() {
      if (!this.prueba || this.prueba.estado === 'prueba_borrada') {
        return 'bg-secondary'
      }
      return this.prueba.estado === 'prueba_vencida' ? 'bg-warning text-dark' : 'bg-success'
    },
  },
  watch: {
    lead_id() {
      this.cargar()
    },
  },
  mounted() {
    this.cargar()
  },
  methods: {
    fecha_legible(dia) {
      return fecha_legible(dia)
    },
    /** Pide la prueba del lead; si falla (por ejemplo 403/404) la sección queda oculta. */
    cargar() {
      const self = this
      self.prueba = null
      api
        .get(this.ruta, { silent_error: true })
        .then(function (res) {
          self.prueba = res.data || null
        })
        .catch(function () {
          self.prueba = null
        })
    },
    /**
     * Se guardó algo (días/fecha o link): actualiza la copia, avisa a la solapa «Prueba» y a la ficha.
     *
     * @param {Object} payload Respuesta 200 del PUT (mismo cuerpo que el GET).
     */
    al_guardar(payload) {
      if (payload && typeof payload === 'object') {
        this.prueba = payload
      }
      window.dispatchEvent(new CustomEvent('admin-spa-prueba-actualizada', {
        detail: { lead_id: this.lead_id, client_id: this.prueba ? this.prueba.client_id || null : null },
      }))
      this.$emit('cambiada')
    },
  },
}
</script>
