<template>
  <div class="diagnosticos-index">
    <!-- Pestañas Nuevos · Buenos · No sirven con su contador; la elegida queda en la dirección (?pestana=). -->
    <pestanas-de-diagnosticos class="mb-3" :pestana="filtros.pestana" :contadores="pestanas" :sin_ver="pestanas_sin_ver" @update:pestana="cambiar_pestana" />

    <div class="d-flex align-items-center mb-2">
      <resumen-de-diagnosticos class="flex-grow-1" :resumen="resumen" :filtros="filtros" @update:filtros="cambiar_filtros" />
      <button type="button" class="btn btn-outline-secondary btn-sm ms-2 align-self-start" :disabled="cargando" title="Volver a cargar" @click="cargar">
        <i class="bi bi-arrow-clockwise" aria-hidden="true" />
      </button>
    </div>

    <filtros-de-diagnosticos class="mb-3" :filtros="filtros" @update:filtros="cambiar_filtros" />

    <!-- Qué pasó con Meta después de marcar (la fila ya salió de la pestaña, por eso el aviso vive acá). -->
    <div v-if="aviso_de_marca" class="alert alert-info py-2 small d-flex align-items-start justify-content-between gap-2" role="status">
      <span>{{ aviso_de_marca }}</span>
      <button type="button" class="btn-close btn-sm" aria-label="Cerrar aviso" @click="aviso_de_marca = ''"></button>
    </div>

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
      @abrir="abrir_fila"
      @ver="abrir_detalle"
      @eliminar="eliminar"
      @paginar="ir_a_pagina"
      @marcado="al_marcar"
    />

    <base-modal v-model:show="detalle_abierto" title="Diagnóstico web" size="lg">
      <detalle-del-diagnostico
        :cuestionario="elegido"
        :conversacion_habilitada="conversacion_habilitada"
        @cerrar="detalle_abierto = false"
        @ver_conversacion="abrir_conversacion"
        @marcado="al_marcar"
      />
    </base-modal>

    <!-- Conversación de WhatsApp: panel lateral encima del detalle (z-index 1060 > 1055), también desde ?conversacion=<id>. -->
    <!-- :key remonta el panel al cambiar de diagnóstico: no mezcla teléfonos ni manda lo escrito para el anterior. -->
    <conversacion-del-diagnostico
      v-if="conversacion_elegida"
      :key="conversacion_elegida.id"
      :cuestionario="conversacion_elegida"
      @cerrar="cerrar_conversacion"
      @marcado="al_marcar"
    />
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import BaseModal from '@/components/ui/BaseModal.vue'
import { armar_parametros, mensaje_de_error_del_listado, normalizar_pestana, texto_de_confirmacion_de_eliminar } from '@/utils/diagnosticos'
import PestanasDeDiagnosticos from './PestanasDeDiagnosticos.vue'
import ResumenDeDiagnosticos from './ResumenDeDiagnosticos.vue'
import FiltrosDeDiagnosticos from './FiltrosDeDiagnosticos.vue'
import ListaDeDiagnosticos from './ListaDeDiagnosticos.vue'
import DetalleDelDiagnostico from './DetalleDelDiagnostico.vue'
import ConversacionDelDiagnostico from './conversacion/Index.vue'
import { accion_al_tocar_la_fila, cuestionario_del_query } from '@/utils/conversacion_diagnostico'

/**
 * Orquestador del módulo «Diagnósticos web» (misión diagnosticos-admin, 10/12/2026). Guarda el estado
 * (filtros, página, respuesta del servidor), pide `GET cuestionarios` y reparte los datos a los
 * subcomponentes. Cambiar un filtro o de pestaña (Nuevos · Buenos · No sirven) vuelve a la página 1. Si llega una respuesta vieja (porque cambió un
 * filtro mientras viajaba) se descarta con un número de pedido.
 */
export default {
  name: 'DiagnosticosIndex',
  components: {
    PestanasDeDiagnosticos, ResumenDeDiagnosticos, FiltrosDeDiagnosticos, ListaDeDiagnosticos, DetalleDelDiagnostico, ConversacionDelDiagnostico, BaseModal,
  },
  data() {
    return {
      /** Filtros vigentes. La pestaña arranca en la de la dirección (`?pestana=`) o en «nuevos». */
      filtros: {
        pestana: normalizar_pestana(this.$route ? this.$route.query.pestana : null),
        q: '', desde: '', hasta: '', resultado: '', con_reunion: false, incluir_ensayos: false,
      },
      /** Contadores de las pestañas (`{nuevos, buenos, no_sirven}`); null hasta que llega la respuesta. */
      pestanas: null,
      /** Bloque `pestanas_sin_ver` del listado: leads con mensaje sin ver por pestaña (null si la API no lo manda). */
      pestanas_sin_ver: null,
      /** Qué pasó con Meta en la última marca (se muestra arriba de la lista; '' si nada). */
      aviso_de_marca: '',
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
      /** El admin puede ver la conversación de WhatsApp (lo informa el listado; sin el campo, false y no hay botón). */
      conversacion_habilitada: false,
      /** Registro (al menos `{id}`) cuya conversación está abierta; null con el panel cerrado. */
      conversacion_elegida: null,
      /** Id pedido por `?conversacion=` que espera la primera respuesta del listado para saber si se puede abrir. */
      conversacion_pendiente: null,
      /** Id del diagnóstico que se está eliminando (null si ninguno): evita el doble clic. */
      eliminando: null,
    }
  },
  watch: {
    /** Llegó otro `?conversacion=` con el módulo ya abierto (p. ej. al tocar una notificación): se abre esa conversación. */
    '$route.query.conversacion'() {
      this.leer_conversacion_del_query()
    },
    /** Atrás/adelante del navegador (o un link con otra `?pestana=`): se pasa a esa pestaña. */
    '$route.query.pestana'(valor) {
      /** Pestaña de la dirección ya validada. */
      const pestana = normalizar_pestana(valor)
      if (pestana !== this.filtros.pestana) {
        this.aplicar_pestana(pestana)
      }
    },
  },
  mounted() {
    this.leer_conversacion_del_query()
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
          self.pestanas = datos.pestanas || null
          self.pestanas_sin_ver = datos.pestanas_sin_ver || null
          self.pagina = datos.pagina || 1
          self.ultima_pagina = datos.ultima_pagina || 1
          self.total = datos.total || 0
          self.por_pagina = datos.por_pagina || 25
          self.conversacion_habilitada = datos.conversacion_habilitada === true
          self.ya_respondio = true
          self.cargando = false
          self.abrir_conversacion_pendiente()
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
     * Cambia de pestaña (Nuevos · Buenos · No sirven): la deja en la dirección para que sobreviva a recargar la página.
     *
     * @param {string} pestana `nuevos`, `buenos` o `no_sirven`.
     */
    cambiar_pestana(pestana) {
      this.aplicar_pestana(pestana)
      if (this.$route && this.$route.query.pestana !== pestana) {
        this.$router.replace({ path: this.$route.path, query: Object.assign({}, this.$route.query, { pestana: pestana }) })
      }
    },
    /**
     * Aplica la pestaña: vuelve a la página 1, cierra el aviso de la marca anterior y recarga.
     *
     * @param {string} pestana `nuevos`, `buenos` o `no_sirven`.
     */
    aplicar_pestana(pestana) {
      this.filtros = Object.assign({}, this.filtros, { pestana: pestana })
      this.pagina = 1
      this.aviso_de_marca = ''
      this.cargar()
    },
    /**
     * Se marcó (Bueno / No sirve / sin marca) o se cambió «Tuvo reunión» en la fila, el detalle o la conversación: el registro
     * sale o entra en una pestaña, así que se recargan la lista y los contadores. Si el detalle está abierto con ese registro,
     * se actualiza con lo que devolvió la API. El mensaje de Meta queda arriba de la lista.
     *
     * @param {{cuestionario: Object, mensaje: (string|undefined)}} datos Registro nuevo y texto de lo que pasó con Meta.
     */
    al_marcar(datos) {
      if (datos && datos.cuestionario && this.elegido && this.elegido.id === datos.cuestionario.id) {
        this.elegido = Object.assign({}, this.elegido, datos.cuestionario)
      }
      this.aviso_de_marca = datos && datos.mensaje ? datos.mensaje : ''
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
     * Toma el id de `?conversacion=<id>` (link de la notificación de «respuesta sugerida»): si el listado ya dijo que se
     * puede ver la conversación la abre y si no queda pendiente hasta que llegue la primera respuesta.
     */
    leer_conversacion_del_query() {
      /** Id del query o null si no hay o no es un id. */
      const id = cuestionario_del_query(this.$route ? this.$route.query : null)
      if (id === null) {
        return
      }
      this.conversacion_pendiente = id
      if (this.ya_respondio) {
        this.abrir_conversacion_pendiente()
      }
    },
    /** Abre la conversación pendiente del query sólo si el admin tiene acceso; si no, el link se ignora y se limpia. */
    abrir_conversacion_pendiente() {
      if (this.conversacion_pendiente === null) {
        return
      }
      /** Id pendiente, que se consume acá. */
      const id = this.conversacion_pendiente
      this.conversacion_pendiente = null
      if (this.conversacion_habilitada) {
        this.conversacion_elegida = { id: id }
      } else {
        this.limpiar_query_de_la_conversacion()
      }
    },
    /**
     * Abre la conversación de WhatsApp de un registro (botón del detalle). El detalle queda debajo.
     *
     * @param {Object} fila Registro del listado.
     */
    abrir_conversacion(fila) {
      this.conversacion_elegida = fila
    },
    /** Cierra la conversación, saca `?conversacion=` de la dirección y recarga la lista (cambian las marcas). */
    cerrar_conversacion() {
      this.conversacion_elegida = null
      this.limpiar_query_de_la_conversacion()
      this.cargar()
    },
    /** Quita `conversacion` del query para que recargar la página no vuelva a abrir el panel. */
    limpiar_query_de_la_conversacion() {
      if (!this.$route || !this.$route.query || this.$route.query.conversacion === undefined) {
        return
      }
      /** Query sin `conversacion`. */
      const query = Object.assign({}, this.$route.query)
      delete query.conversacion
      this.$router.replace({ path: this.$route.path, query: query })
    },
    /**
     * Tocar una fila: abre la conversación de WhatsApp si el admin tiene acceso y, si no, el detalle de siempre.
     *
     * @param {Object} fila Registro del listado.
     */
    abrir_fila(fila) {
      if (accion_al_tocar_la_fila(this.conversacion_habilitada) === 'conversacion') {
        this.abrir_conversacion(fila)
      } else {
        this.abrir_detalle(fila)
      }
    },
    /**
     * Elimina un diagnóstico (borrado lógico en la API) después de confirmar. Si el panel o el detalle abiertos son de ese
     * diagnóstico se cierran, y la lista se recarga. Un error se muestra en la alerta roja del módulo.
     *
     * @param {Object} fila Registro del listado.
     */
    eliminar(fila) {
      const self = this
      if (this.eliminando !== null || !window.confirm(texto_de_confirmacion_de_eliminar(fila))) {
        return
      }
      this.eliminando = fila.id
      this.error = ''
      api.delete('cuestionarios/' + fila.id, { silent_error: true })
        .then(function () {
          self.eliminando = null
          if (self.conversacion_elegida && self.conversacion_elegida.id === fila.id) {
            self.conversacion_elegida = null
            self.limpiar_query_de_la_conversacion()
          }
          if (self.elegido && self.elegido.id === fila.id) {
            self.detalle_abierto = false
          }
          self.cargar()
        })
        .catch(function (falla) {
          self.eliminando = null
          self.error = resolve_error_message(falla)
          // 404: ya se eliminó desde otra pestaña; se recarga para que la fila desaparezca.
          if (falla && falla.response && falla.response.status === 404) {
            self.cargar()
          }
        })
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
