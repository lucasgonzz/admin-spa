<template>
  <!--
    Filtros del listado: búsqueda (nombre, negocio, teléfono o mail), rango de fechas, resultado y ensayos.
    La búsqueda se aplica con Enter o al salir del campo (sin un pedido por cada tecla).
  -->
  <div class="diagnosticos-filtros row g-2 align-items-end">
    <div class="col-12 col-md-6 col-xl-4">
      <label class="form-label small text-muted mb-1" for="diagnosticos-q">Buscar</label>
      <input
        id="diagnosticos-q"
        v-model="texto"
        type="search"
        class="form-control form-control-sm"
        maxlength="80"
        placeholder="Nombre, negocio, teléfono o mail"
        @keyup.enter="aplicar_texto"
        @blur="aplicar_texto"
      />
    </div>
    <div class="col-6 col-md-3 col-xl-2">
      <label class="form-label small text-muted mb-1" for="diagnosticos-desde">Desde</label>
      <input id="diagnosticos-desde" type="date" class="form-control form-control-sm" :value="filtros.desde" @change="cambiar('desde', $event.target.value)" />
    </div>
    <div class="col-6 col-md-3 col-xl-2">
      <label class="form-label small text-muted mb-1" for="diagnosticos-hasta">Hasta</label>
      <input id="diagnosticos-hasta" type="date" class="form-control form-control-sm" :value="filtros.hasta" @change="cambiar('hasta', $event.target.value)" />
    </div>
    <div class="col-6 col-md-4 col-xl-2">
      <label class="form-label small text-muted mb-1" for="diagnosticos-resultado">Resultado</label>
      <select id="diagnosticos-resultado" class="form-select form-select-sm" :value="filtros.resultado" @change="cambiar('resultado', $event.target.value)">
        <option value="">Todos</option>
        <option value="calificado">Calificados</option>
        <option value="tibio">Tibios</option>
        <option value="descalificado">Descalificados</option>
      </select>
    </div>
    <div class="col-6 col-md-4 col-xl-2">
      <div class="form-check mb-1">
        <input id="diagnosticos-ensayos" type="checkbox" class="form-check-input" :checked="filtros.incluir_ensayos" @change="cambiar('incluir_ensayos', $event.target.checked)" />
        <label class="form-check-label small" for="diagnosticos-ensayos">Incluir ensayos</label>
      </div>
    </div>
  </div>
</template>

<script>
/**
 * Barra de filtros del módulo Diagnósticos. Es controlada: no guarda los filtros, recibe `filtros` y emite
 * `update:filtros` con una copia modificada (el orquestador vuelve a la página 1 y recarga).
 */
export default {
  name: 'FiltrosDeDiagnosticos',
  props: {
    /** Filtros vigentes: `q`, `desde`, `hasta`, `resultado`, `con_reunion`, `incluir_ensayos`. */
    filtros: { type: Object, required: true },
  },
  emits: ['update:filtros'],
  data() {
    return {
      /** Texto del campo de búsqueda, que se aplica recién con Enter o al salir del campo. */
      texto: this.filtros.q || '',
    }
  },
  watch: {
    /** Si desde afuera cambia la búsqueda (p. ej. al limpiar), el campo la sigue. */
    'filtros.q'(nuevo) {
      this.texto = nuevo || ''
    },
  },
  methods: {
    /**
     * Emite los filtros con un campo cambiado.
     *
     * @param {string} campo  Nombre del filtro.
     * @param {*}      valor  Valor nuevo.
     */
    cambiar(campo, valor) {
      /** Copia de los filtros para no mutar la prop. */
      const nuevos = Object.assign({}, this.filtros)
      nuevos[campo] = valor
      this.$emit('update:filtros', nuevos)
    },
    /** Aplica el texto de búsqueda sólo si cambió (evita un pedido de más al salir del campo sin tocar nada). */
    aplicar_texto() {
      if ((this.filtros.q || '') !== this.texto.trim()) {
        this.cambiar('q', this.texto.trim())
      }
    },
  },
}
</script>
