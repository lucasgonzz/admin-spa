<template>
  <!--
    Menú «Recursos» del compositor (misión diagnostico-embudo-propio, U5): lista la landing, Instagram y los testimonios para nutrir al lead.
    Elegir uno emite `insertar` con `titulo\nurl`; este componente NUNCA manda nada: Lucas revisa el borrador y aprieta Enviar.
    El panel se abre en línea (no flota) para que entre en los 440 px del panel lateral y en teléfono, y se desplaza si la lista es larga.
    El botón vive dentro de la píldora del compositor; el panel y el editor se dibujan en `destino` (arriba de la píldora, a todo el ancho).
  -->
  <div class="conv-recursos">
    <button
      type="button"
      class="btn btn-sm btn-outline-secondary conv-composer__icono"
      :class="{ active: abierto }"
      :aria-expanded="abierto ? 'true' : 'false'"
      title="Recursos para nutrir al lead"
      aria-label="Recursos"
      @click="alternar"
    >
      <i class="bi bi-link-45deg" aria-hidden="true" />
    </button>

    <!-- Sin `destino` se dibuja acá mismo. -->
    <teleport :to="destino || 'body'" :disabled="!destino">
      <div v-if="abierto" class="conv-recursos__panel border bg-body p-2" role="menu">
        <p v-if="cargando" class="small text-muted mb-1">Cargando…</p>
        <p v-if="error" class="small text-danger mb-1">{{ error }}</p>
        <p v-if="!cargando && !error && !recursos.length" class="small text-muted mb-1">No hay recursos cargados.</p>

        <ul v-if="recursos.length" class="list-unstyled mb-1 conv-recursos__lista">
          <li v-for="recurso in recursos" :key="recurso.id">
            <button type="button" class="btn btn-link text-start conv-recursos__item" role="menuitem" @click="elegir(recurso)">
              <span class="conv-recursos__titulo">{{ recurso.titulo }}</span>
              <span class="small text-muted conv-recursos__url">{{ recurso.url }}</span>
            </button>
          </li>
        </ul>

        <button type="button" class="btn btn-link btn-sm p-0" @click="editando = true">Editar recursos</button>
      </div>

      <editor-de-recursos v-if="editando" :recursos="recursos" @guardado="al_guardar" @cerrar="editando = false" />
    </teleport>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { texto_del_recurso } from '@/utils/conversacion_diagnostico'
import EditorDeRecursos from './EditorDeRecursos.vue'

/**
 * Menú «Recursos» del compositor de la conversación de un diagnóstico (misión diagnostico-embudo-propio, U5).
 * Carga el catálogo con `GET cuestionarios/recursos` la primera vez que se abre y emite `insertar` (con el texto `titulo\nurl`) al elegir un
 * ítem. No emite `enviar` ni manda nada: el compositor lo agrega al borrador y Lucas lo manda a mano. «Editar recursos» abre el editor.
 */
export default {
  name: 'RecursosDelCompositor',
  components: { EditorDeRecursos },
  props: {
    /** Elemento donde se dibujan el panel y el editor (null: en el lugar). */
    destino: { type: Object, default: null },
  },
  emits: ['insertar'],
  data() {
    return {
      /** El panel está abierto. */
      abierto: false,
      /** Lista de recursos `[{id, titulo, url, tipo}]`. */
      recursos: [],
      /** Ya se pidió la lista (no se vuelve a pedir en cada apertura). */
      cargado: false,
      /** Hay un pedido en vuelo. */
      cargando: false,
      /** Error de la carga ('' si no hubo). */
      error: '',
      /** El editor está abierto. */
      editando: false,
    }
  },
  methods: {
    /** Abre o cierra el panel; la primera vez trae la lista. */
    alternar() {
      this.abierto = !this.abierto
      if (this.abierto && !this.cargado) {
        this.cargar()
      }
    },
    /** Trae el catálogo de la API. */
    cargar() {
      const self = this
      this.cargando = true
      this.error = ''
      api.get('cuestionarios/recursos', { silent_error: true })
        .then(function (respuesta) {
          self.cargando = false
          self.cargado = true
          self.recursos = (respuesta.data && respuesta.data.recursos) || []
        })
        .catch(function (falla) {
          self.cargando = false
          self.error = resolve_error_message(falla)
        })
    },
    /**
     * Elige un recurso: avisa con `insertar` y cierra el panel (el compositor lo agrega al borrador).
     *
     * @param {{titulo: string, url: string}} recurso Ítem elegido.
     */
    elegir(recurso) {
      this.$emit('insertar', texto_del_recurso(recurso))
      this.abierto = false
    },
    /**
     * El editor guardó: se queda con la lista nueva y lo cierra.
     *
     * @param {Array} recursos Lista guardada que devolvió la API.
     */
    al_guardar(recursos) {
      this.recursos = recursos || []
      this.cargado = true
      this.editando = false
    },
  },
}
</script>

<style scoped>
.conv-recursos {
  flex: 0 0 auto;
}
.conv-recursos__lista {
  max-height: 40vh;
  overflow-y: auto;
}
.conv-recursos__item {
  display: block;
  width: 100%;
  padding: 0.35rem 0.25rem;
  text-decoration: none;
  overflow-wrap: anywhere;
}
.conv-recursos__titulo {
  display: block;
}
.conv-recursos__url {
  display: block;
}
/* Ítems de 44 px de alto en teléfono para que se toquen con el dedo. */
@media (max-width: 767.98px) {
  .conv-recursos__item {
    min-height: 44px;
  }
}
</style>
