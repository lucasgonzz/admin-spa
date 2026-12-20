<template>
  <!--
    Pestañas del módulo: Nuevos (entran todos los que completan el diagnóstico) · Buenos (los que Lucas marca) · No sirven
    (también marcados a mano). Cada una lleva su contador y, si hay leads con mensaje sin ver, un circulito rojo con esa cantidad. En teléfono la tira se desplaza hacia el costado sin cortar los números.
  -->
  <ul class="nav nav-tabs diagnosticos-pestanas flex-nowrap" role="tablist">
    <li v-for="item in pestanas" :key="item.clave" class="nav-item" role="presentation">
      <button
        type="button"
        role="tab"
        class="nav-link diagnosticos-pestanas__boton"
        :class="{ active: item.clave === pestana }"
        :aria-selected="item.clave === pestana ? 'true' : 'false'"
        @click="elegir(item.clave)"
      >
        {{ item.texto }}
        <span class="badge rounded-pill text-bg-secondary ms-1">{{ item.cantidad }}</span>
        <!-- Leads de la pestaña con un mensaje que Lucas todavía no vio: sólo si hay alguno. -->
        <span
          v-if="item.sin_ver > 0"
          class="badge rounded-pill text-bg-danger ms-1"
          :aria-label="item.sin_ver + ' sin ver'"
          :title="item.sin_ver + ' sin ver'"
        >{{ item.sin_ver }}</span>
      </button>
    </li>
  </ul>
</template>

<script>
import { pestanas_con_cantidad } from '@/utils/diagnosticos'

/**
 * Pestañas Nuevos · Buenos · No sirven del módulo Diagnósticos (misión diagnostico-embudo-propio, U1). No pide nada:
 * recibe la pestaña vigente y los contadores del listado y avisa con `update:pestana` la que se eligió.
 */
export default {
  name: 'PestanasDeDiagnosticos',
  props: {
    /** Pestaña vigente: `nuevos`, `buenos` o `no_sirven`. */
    pestana: { type: String, default: 'nuevos' },
    /** Bloque `pestanas` del listado (`{nuevos, buenos, no_sirven}`); null mientras no llegó. */
    contadores: { type: Object, default: null },
    /** Bloque `pestanas_sin_ver` del listado (`{nuevos, buenos, no_sirven}`): leads con mensaje sin ver por pestaña; null si la API no lo manda. */
    sin_ver: { type: Object, default: null },
  },
  emits: ['update:pestana'],
  computed: {
    /** Las tres pestañas con su contador. */
    pestanas() {
      return pestanas_con_cantidad(this.contadores, this.sin_ver)
    },
  },
  methods: {
    /**
     * Avisa la pestaña elegida (no hace nada si ya es la vigente).
     *
     * @param {string} clave `nuevos`, `buenos` o `no_sirven`.
     */
    elegir(clave) {
      if (clave !== this.pestana) {
        this.$emit('update:pestana', clave)
      }
    },
  },
}
</script>

<style scoped>
/* En teléfono la tira se desplaza hacia el costado en vez de partir los botones. */
.diagnosticos-pestanas {
  overflow-x: auto;
  overflow-y: hidden;
}
.diagnosticos-pestanas__boton {
  white-space: nowrap;
  min-height: 44px;
}
</style>
