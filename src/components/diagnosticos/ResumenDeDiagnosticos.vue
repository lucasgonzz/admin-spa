<template>
  <!--
    Resumen del listado: cinco tarjetas clicables que además sirven de filtro rápido. «Todos» limpia el
    resultado y la reunión; Calificados / Tibios / Descalificados fijan el resultado; «Con reunión» alterna
    el filtro de reunión. Debajo, cuántas personas distintas hay (una persona puede completarlo dos veces).
  -->
  <div class="diagnosticos-resumen">
    <div class="row g-2">
      <div v-for="tarjeta in tarjetas" :key="tarjeta.clave" class="col-6 col-md-4 col-xl">
        <button
          type="button"
          class="diagnosticos-resumen__tarjeta w-100 text-start"
          :class="{ 'diagnosticos-resumen__tarjeta--activa': esta_activa(tarjeta.clave) }"
          :aria-pressed="esta_activa(tarjeta.clave) ? 'true' : 'false'"
          @click="elegir(tarjeta.clave)"
        >
          <span class="diagnosticos-resumen__cantidad d-block">{{ tarjeta.cantidad }}</span>
          <span class="diagnosticos-resumen__texto d-block">{{ tarjeta.texto }}</span>
        </button>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0">{{ texto_de_personas }}</p>
  </div>
</template>

<script>
import { tarjetas_del_resumen } from '@/utils/diagnosticos'

/**
 * Tarjetas del resumen del módulo Diagnósticos. No pide nada: recibe el `resumen` del listado y los filtros
 * vigentes, y avisa con `update:filtros` el filtro nuevo (el orquestador vuelve a la página 1 y recarga).
 */
export default {
  name: 'ResumenDeDiagnosticos',
  props: {
    /** Bloque `resumen` de la respuesta (null mientras no llegó). */
    resumen: { type: Object, default: null },
    /** Filtros vigentes (se usan para marcar la tarjeta activa). */
    filtros: { type: Object, required: true },
  },
  emits: ['update:filtros'],
  computed: {
    /** Las cinco tarjetas con su cantidad. */
    tarjetas() {
      return tarjetas_del_resumen(this.resumen)
    },
    /** Leyenda de personas distintas («5 personas distintas»). */
    texto_de_personas() {
      /** Cantidad de teléfonos distintos del resumen (0 si no hay). */
      const personas = this.resumen && Number.isFinite(Number(this.resumen.personas)) ? Number(this.resumen.personas) : 0
      return personas + (personas === 1 ? ' persona distinta' : ' personas distintas')
    },
  },
  methods: {
    /**
     * Dice si la tarjeta es el filtro vigente.
     *
     * @param {string} clave Clave de la tarjeta.
     * @returns {boolean}
     */
    esta_activa(clave) {
      if (clave === 'total') {
        return !this.filtros.resultado && !this.filtros.con_reunion
      }
      if (clave === 'con_reunion') {
        return !!this.filtros.con_reunion
      }
      return this.filtros.resultado === clave
    },
    /**
     * Aplica la tarjeta como filtro y avisa al orquestador.
     *
     * @param {string} clave Clave de la tarjeta tocada.
     */
    elegir(clave) {
      /** Copia de los filtros para no mutar la prop. */
      const nuevos = Object.assign({}, this.filtros)
      if (clave === 'total') {
        nuevos.resultado = ''
        nuevos.con_reunion = false
      } else if (clave === 'con_reunion') {
        nuevos.con_reunion = !nuevos.con_reunion
      } else {
        nuevos.resultado = nuevos.resultado === clave ? '' : clave
      }
      this.$emit('update:filtros', nuevos)
    },
  },
}
</script>

<style scoped>
.diagnosticos-resumen__tarjeta {
  border: 1px solid var(--bs-border-color, #dee2e6);
  border-radius: 0.5rem;
  background: var(--bs-body-bg, #fff);
  padding: 0.6rem 0.75rem;
  min-height: 44px;
  cursor: pointer;
}
.diagnosticos-resumen__tarjeta:hover {
  border-color: #6c757d;
}
.diagnosticos-resumen__tarjeta--activa {
  border-color: #0d6efd;
  box-shadow: 0 0 0 1px #0d6efd;
}
.diagnosticos-resumen__cantidad {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.1;
}
.diagnosticos-resumen__texto {
  font-size: 0.8rem;
  color: #6c757d;
}
</style>
