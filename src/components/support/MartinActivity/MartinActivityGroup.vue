<template>
  <!--
    Línea plegada «N revisiones sin cambios»: junta las ejecuciones vacías consecutivas de Martín sobre
    un mismo objetivo. Plegada por defecto; al abrirla muestra el objetivo y una tarjeta por ejecución.
  -->
  <section class="martin-grupo" :class="{ 'martin-grupo--abierto': abierto }">
    <button
      type="button"
      class="martin-grupo-cabecera"
      :aria-expanded="abierto ? 'true' : 'false'"
      @click="abierto = !abierto">
      <i class="bi bi-arrow-repeat martin-grupo-icono" aria-hidden="true"></i>
      <span class="martin-grupo-titulo">{{ rotulo.title }}</span>
      <span class="martin-grupo-meta">{{ rotulo.range }}</span>
      <i class="bi martin-grupo-chevron" :class="abierto ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true"></i>
    </button>
    <div v-if="abierto" class="martin-grupo-cuerpo">
      <p v-if="group.objective" class="martin-grupo-objetivo mb-0">Objetivo: {{ group.objective }}</p>
      <martin-activity-card
        v-for="atencion in group.attentions"
        :key="'martin-' + atencion.run_id"
        :atencion="atencion" />
    </div>
  </section>
</template>

<script>
import MartinActivityCard from './MartinActivityCard.vue'
import { empty_group_label } from '@/utils/martin_activity_layout'

/**
 * Grupo plegado de revisiones vacías consecutivas de Martín (item `empty_group` de
 * `group_empty_attentions`).
 */
export default {
  name: 'MartinActivityGroup',
  components: { MartinActivityCard },
  props: {
    /**
     * Item `empty_group`: `{count, attentions, objective, origin, since, until}`.
     */
    group: {
      type: Object,
      required: true,
    },
  },
  data() {
    return {
      /** Grupo desplegado. */
      abierto: false,
    }
  },
  computed: {
    /**
     * Título y rango de fechas de la línea plegada.
     *
     * @returns {{title: string, range: string}}
     */
    rotulo() {
      return empty_group_label(this.group)
    },
  },
}
</script>

<style scoped lang="scss">
.martin-grupo {
	width: min(100%, 28rem);
	margin-top: 0.35rem;
	border: 1px solid var(--bs-border-color);
	border-radius: 10px;
	background: var(--bs-body-bg);
	box-shadow: 0 1px 1px rgba(0, 0, 0, 0.05);
	text-align: left;
}

.martin-grupo-cabecera {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 0.15rem 0.4rem;
	width: 100%;
	padding: 0.4rem 0.6rem;
	border: 0;
	border-radius: 10px;
	background: transparent;
	font-size: 0.8rem;
	text-align: left;
	color: var(--bs-body-color);

	&:hover,
	&:focus-visible {
		background: var(--bs-tertiary-bg);
	}
}

.martin-grupo-icono {
	color: var(--bs-secondary-color);
}

.martin-grupo-titulo {
	font-weight: 600;
}

.martin-grupo-meta {
	font-size: 0.72rem;
	color: var(--bs-secondary-color);
}

.martin-grupo-chevron {
	margin-left: auto;
	color: var(--bs-secondary-color);
}

.martin-grupo-cuerpo {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	padding: 0.5rem 0.6rem 0.6rem;
	border-top: 1px solid var(--bs-border-color);
}

.martin-grupo-objetivo {
	align-self: stretch;
	font-size: 0.72rem;
	color: var(--bs-secondary-color);
	overflow-wrap: anywhere;
}
</style>
