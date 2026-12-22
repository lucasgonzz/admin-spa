<template>
  <!--
    Marca manual de un diagnóstico: «Bueno» / «No sirve» (el activo resaltado; apretarlo otra vez quita la marca) y, si se pide,
    el interruptor «Tuvo reunión». Marcar Bueno le avisa a Meta que el lead fue bueno (lo hace la API); acá se muestra qué pasó.
    Se usa en la fila (tabla y tarjeta), en el detalle y en el encabezado de la conversación (modo compacto, sólo íconos y
    sin «Bueno» / «No sirve»: eso Lucas lo maneja desde la tabla).
  -->
  <div class="diagnosticos-marca" :class="{ 'diagnosticos-marca--compacta': compacto }" @click.stop @keydown.enter.stop>
    <div class="d-flex flex-wrap align-items-center gap-1">
      <div v-if="!sin_marca" class="btn-group" role="group" aria-label="Marcar el diagnóstico">
        <button
          type="button"
          class="btn btn-sm diagnosticos-marca__boton"
          :class="marca === 'bueno' ? 'btn-success' : 'btn-outline-success'"
          :aria-pressed="marca === 'bueno' ? 'true' : 'false'"
          :disabled="ocupado"
          title="Bueno: le avisa a Meta que este lead fue bueno"
          aria-label="Bueno"
          @click="tocar('bueno')"
        >
          <i class="bi bi-hand-thumbs-up" aria-hidden="true" />
          <span v-if="!compacto" class="ms-1">Bueno</span>
        </button>
        <button
          type="button"
          class="btn btn-sm diagnosticos-marca__boton"
          :class="marca === 'no_sirve' ? 'btn-danger' : 'btn-outline-danger'"
          :aria-pressed="marca === 'no_sirve' ? 'true' : 'false'"
          :disabled="ocupado"
          title="No sirve: lo saca del seguimiento"
          aria-label="No sirve"
          @click="tocar('no_sirve')"
        >
          <i class="bi bi-hand-thumbs-down" aria-hidden="true" />
          <span v-if="!compacto" class="ms-1">No sirve</span>
        </button>
      </div>

      <!-- Tuvo reunión: botón con ícono en el encabezado angosto; interruptor con texto en el detalle. -->
      <button
        v-if="con_reunion && compacto"
        type="button"
        class="btn btn-sm diagnosticos-marca__boton"
        :class="reunion_hecha ? 'btn-primary' : 'btn-outline-primary'"
        :aria-pressed="reunion_hecha ? 'true' : 'false'"
        :disabled="ocupado"
        title="Tuvo reunión"
        aria-label="Tuvo reunión"
        @click="cambiar_reunion"
      >
        <i class="bi bi-calendar-check" aria-hidden="true" />
      </button>
      <div v-else-if="con_reunion" class="form-check form-switch mb-0 ms-2">
        <input
          :id="'reunion-realizada-' + fila_vigente.id"
          type="checkbox"
          class="form-check-input"
          role="switch"
          :checked="reunion_hecha"
          :disabled="ocupado"
          @change="cambiar_reunion"
        />
        <label class="form-check-label" :for="'reunion-realizada-' + fila_vigente.id">Tuvo reunión</label>
      </div>
    </div>

    <p v-if="mostrar_mensaje && error" class="diagnosticos-marca__texto text-danger mb-0 mt-1">{{ error }}</p>
    <p v-else-if="mostrar_mensaje && mensaje" class="diagnosticos-marca__texto text-muted mb-0 mt-1">{{ mensaje }}</p>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import {
  aviso_de_meta_al_cambiar_marca,
  debe_conservar_registro,
  marca_al_tocar,
  mensaje_de_error_del_listado,
  reunion_realizada,
  texto_de_meta,
  valor_de_la_marca,
} from '@/utils/diagnosticos'

/**
 * Botones «Bueno» / «No sirve» e interruptor «Tuvo reunión» de un diagnóstico (misión diagnostico-embudo-propio, U1).
 * Hace sus propios pedidos (`PUT cuestionarios/{id}/marca` y `PUT cuestionarios/{id}/reunion-realizada`), guarda el registro
 * que devuelve la API para seguir mostrando lo vigente y avisa al orquestador con `marcado` / `reunion` para que recargue
 * la lista y los contadores (la fila sale de la pestaña al marcarla). El mensaje de Meta lo muestra el orquestador en un
 * aviso de la pantalla; este componente lo repite en el lugar sólo con `mostrar_mensaje` (detalle y conversación, que tapan la lista).
 */
export default {
  name: 'MarcaDelDiagnostico',
  props: {
    /** Registro del listado (necesita `id`; usa `marca`, `meta_lead_bueno` y `reunion`). */
    cuestionario: { type: Object, required: true },
    /** Versión angosta: sólo íconos (encabezado de la conversación). */
    compacto: { type: Boolean, default: false },
    /** Oculta «Bueno» / «No sirve» (encabezado de la conversación). */
    sin_marca: { type: Boolean, default: false },
    /** Muestra también el interruptor «Tuvo reunión». */
    con_reunion: { type: Boolean, default: false },
    /** Repite acá el mensaje de lo que pasó con Meta (en la fila no: lo muestra el módulo). */
    mostrar_mensaje: { type: Boolean, default: false },
  },
  emits: ['marcado', 'reunion'],
  data() {
    return {
      /** Registro que devolvió la API después del último cambio (null: vale el de la prop). */
      registro_nuevo: null,
      /** Momento (ms) en que se guardó `registro_nuevo`, para saber cuánto hace que se hizo el cambio. */
      cambio_en: 0,
      /** Hay un pedido en vuelo (evita el doble toque). */
      ocupado: false,
      /** Texto de lo que pasó con Meta en el último cambio. */
      mensaje: '',
      /** Error del último pedido. */
      error: '',
    }
  },
  computed: {
    /** Registro vigente: el que devolvió la API si ya hubo un cambio acá, si no el de la prop. */
    fila_vigente() {
      return this.registro_nuevo || this.cuestionario
    },
    /** Marca vigente (`bueno`, `no_sirve` o null). */
    marca() {
      return valor_de_la_marca(this.fila_vigente)
    },
    /** La reunión ya está marcada como realizada. */
    reunion_hecha() {
      return reunion_realizada(this.fila_vigente)
    },
  },
  watch: {
    /**
     * Llegó otro registro del servidor (recarga de la lista o refresco de 20 s de la conversación): vale ése, salvo que todavía no
     * refleje lo que se acaba de guardar acá (una lectura vieja no tiene que borrar la marca recién puesta).
     *
     * @param {Object} servidor Registro nuevo de la prop.
     */
    cuestionario(servidor) {
      if (!debe_conservar_registro(this.registro_nuevo, servidor, Date.now() - this.cambio_en)) {
        this.registro_nuevo = null
      }
    },
  },
  methods: {
    /**
     * Toca «Bueno» o «No sirve»: guarda la marca (o la quita si era la activa) y muestra qué pasó con Meta.
     *
     * @param {string} tocada `bueno` o `no_sirve`.
     */
    tocar(tocada) {
      const self = this
      if (this.ocupado) {
        return
      }
      /** Marca que va a quedar. */
      const nueva = marca_al_tocar(this.marca, tocada)
      /** Aviso de que Meta ya recibió un Bueno que se está quitando o cambiando ('' si no corresponde). */
      const aviso = aviso_de_meta_al_cambiar_marca(this.fila_vigente, nueva)
      this.ocupado = true
      this.error = ''
      this.mensaje = ''
      api.put('cuestionarios/' + this.fila_vigente.id + '/marca', { marca: nueva }, { silent_error: true })
        .then(function (respuesta) {
          /** Cuerpo de la respuesta: `{cuestionario, meta: {estado, mensaje}}`. */
          const datos = respuesta.data || {}
          self.ocupado = false
          if (datos.cuestionario) {
            self.registro_nuevo = Object.assign({}, self.fila_vigente, datos.cuestionario)
            self.cambio_en = Date.now()
          }
          /** Texto final: lo que pasó con Meta (sólo al marcar Bueno) y, si hace falta, el aviso de que no se retira. */
          const partes = []
          if (nueva === 'bueno') {
            partes.push(texto_de_meta(datos.meta))
          }
          partes.push(aviso)
          self.mensaje = partes.filter(function (texto) { return texto !== '' }).join(' ')
          self.$emit('marcado', { cuestionario: self.registro_nuevo || self.fila_vigente, meta: datos.meta || null, mensaje: self.mensaje })
        })
        .catch(function (falla) {
          self.ocupado = false
          self.error = mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
        })
    },
    /** Cambia «Tuvo reunión»: pide lo contrario de lo vigente. Marcarla le suma la etapa a Meta (lo hace la API). */
    cambiar_reunion() {
      const self = this
      if (this.ocupado) {
        return
      }
      this.ocupado = true
      this.error = ''
      this.mensaje = ''
      api.put('cuestionarios/' + this.fila_vigente.id + '/reunion-realizada', { realizada: !this.reunion_hecha }, { silent_error: true })
        .then(function (respuesta) {
          /** Cuerpo de la respuesta: `{cuestionario, meta}`. */
          const datos = respuesta.data || {}
          self.ocupado = false
          if (datos.cuestionario) {
            self.registro_nuevo = Object.assign({}, self.fila_vigente, datos.cuestionario)
            self.cambio_en = Date.now()
          }
          // El mensaje de Meta de la reunión (o nada si la API manda null / sin_aviso).
          self.mensaje = texto_de_meta(datos.meta)
          self.$emit('reunion', { cuestionario: self.registro_nuevo || self.fila_vigente, meta: datos.meta || null, mensaje: self.mensaje })
        })
        .catch(function (falla) {
          self.ocupado = false
          self.error = mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
        })
    },
  },
}
</script>

<style scoped>
/* Botones al menos de 44 px de alto en pantallas táctiles (tarjetas del teléfono y la tablet). */
@media (max-width: 991.98px) {
  .diagnosticos-marca:not(.diagnosticos-marca--compacta) .diagnosticos-marca__boton {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
}
.diagnosticos-marca--compacta {
  flex: 0 0 auto;
}
.diagnosticos-marca__texto {
  font-size: 0.8rem;
}
</style>
