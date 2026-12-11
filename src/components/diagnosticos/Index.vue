<template>
  <div class="diagnosticos-index">
    <div class="d-flex align-items-center mb-2">
      <resumen-de-diagnosticos class="flex-grow-1" :resumen="resumen" :filtros="filtros" @update:filtros="cambiar_filtros" />
      <button type="button" class="btn btn-outline-secondary btn-sm ms-2 align-self-start" :disabled="cargando" title="Volver a cargar" @click="cargar">
        <i class="bi bi-arrow-clockwise" aria-hidden="true" />
      </button>
    </div>

    <filtros-de-diagnosticos class="mb-3" :filtros="filtros" @update:filtros="cambiar_filtros" />

    <div v-if="error" class="alert alert-danger py-2 small d-flex flex-wrap align-items-center justify-content-between gap-2">
      <span>{{ error }}</span>
      <button type="button" class="btn btn-outline-danger btn-sm" :disabled="cargando" @click="cargar">Reintentar</button>
    </div>

    <div v-if="cargando && !ya_respondio" class="text-center py-4">
      <span class="spinner-border spinner-border-sm text-primary" role="status" aria-hidden="true" />
      <p class="text-muted small mt-2 mb-0">Cargando diagnósticos...</p>
    </div>

    <lista-de-diagnosticos
      v-else
      :cuestionarios="cuestionarios"
      :pagina="pagina"
      :ultima_pagina="ultima_pagina"
      :total="total"
      :por_pagina="por_pagina"
      :cargando="cargando"
      @ver="abrir_detalle"
      @paginar="ir_a_pagina"
    />

    <base-modal v-model:show="detalle_abierto" title="Diagnóstico web" size="lg">
      <detalle-del-diagnostico :cuestionario="elegido" @cerrar="detalle_abierto = false" />
    </base-modal>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import BaseModal from '@/components/ui/BaseModal.vue'
import { armar_parametros, mensaje_de_error_del_listado } from '@/utils/diagnosticos'
import ResumenDeDiagnosticos from './ResumenDeDiagnosticos.vue'
import FiltrosDeDiagnosticos from './FiltrosDeDiagnosticos.vue'
import ListaDeDiagnosticos from './ListaDeDiagnosticos.vue'
import DetalleDelDiagnostico from './DetalleDelDiagnostico.vue'

/**
 * Orquestador del módulo «Diagnósticos web» (misión diagnosticos-admin, 10/12/2026). Guarda el estado
 * (filtros, página, respuesta del servidor), pide `GET cuestionarios` y reparte los datos a los
 * subcomponentes. Cambiar un filtro vuelve a la página 1. Si llega una respuesta vieja (porque cambió un
 * filtro mientras viajaba) se descarta con un número de pedido.
 */
export default {
  name: 'DiagnosticosIndex',
  components: { ResumenDeDiagnosticos, FiltrosDeDiagnosticos, ListaDeDiagnosticos, DetalleDelDiagnostico, BaseModal },
  data() {
    return {
      /** Filtros vigentes. */
      filtros: { q: '', desde: '', hasta: '', resultado: '', con_reunion: false, incluir_ensayos: false },
      /** Registros de la página actual. */
      cuestionarios: [],
      /** Resumen por resultado de la respuesta (null hasta que llega). */
      resumen: null,
      /** Página actual. */
      pagina: 1,
      /** Última página. */
      ultima_pagina: 1,
      /** Total de registros con los filtros vigentes. */
      total: 0,
      /** Registros por página que informó el servidor. */
      por_pagina: 25,
      /** Hay un pedido en vuelo. */
      cargando: false,
      /** Ya llegó al menos una respuesta (para no tapar la lista con el spinner al recargar). */
      ya_respondio: false,
      /** Mensaje de error del último pedido ('' si salió bien). */
      error: '',
      /** Número del último pedido hecho: sirve para descartar respuestas viejas. */
      numero_de_pedido: 0,
      /** El modal de detalle está abierto. */
      detalle_abierto: false,
      /** Registro que muestra el detalle. */
      elegido: null,
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    /**
     * Pide la página actual con los filtros vigentes y vuelca la respuesta en el estado.
     */
    cargar() {
      const self = this
      /** Número de este pedido: si cuando llega ya hay otro más nuevo, se ignora. */
      const numero = ++this.numero_de_pedido
      this.cargando = true
      this.error = ''
      api.get('cuestionarios', { params: armar_parametros(this.filtros, this.pagina) })
        .then(function (respuesta) {
          if (numero !== self.numero_de_pedido) {
            return
          }
          /** Cuerpo de la respuesta (C6: lista, paginado y resumen). */
          const datos = respuesta.data || {}
          self.cuestionarios = datos.cuestionarios || []
          self.resumen = datos.resumen || null
          self.pagina = datos.pagina || 1
          self.ultima_pagina = datos.ultima_pagina || 1
          self.total = datos.total || 0
          self.por_pagina = datos.por_pagina || 25
          self.ya_respondio = true
          self.cargando = false
        })
        .catch(function (falla) {
          if (numero !== self.numero_de_pedido) {
            return
          }
          // Un 422 trae el motivo en «errores» (p. ej. Hasta anterior a Desde): se muestra ese; si no, el mensaje común.
          self.error = mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
          self.cargando = false
        })
    },
    /**
     * Aplica filtros nuevos: vuelve a la página 1 y recarga.
     *
     * @param {Object} filtros Filtros nuevos.
     */
    cambiar_filtros(filtros) {
      this.filtros = filtros
      this.pagina = 1
      this.cargar()
    },
    /**
     * Va a otra página con los mismos filtros.
     *
     * @param {number} pagina Página destino.
     */
    ir_a_pagina(pagina) {
      this.pagina = pagina
      this.cargar()
    },
    /**
     * Abre el detalle de un registro.
     *
     * @param {Object} fila Registro del listado.
     */
    abrir_detalle(fila) {
      this.elegido = fila
      this.detalle_abierto = true
    },
  },
}
</script>
