<template>
  <!--
    Detalle de una misión de la bandeja «Para Lucas» (misión local-detalle-mision): el pedido del cliente (mensajes en
    lectura) y «Lo que se va a mandar a construir» (el prompt de la misión) en un textarea editable mientras la misión
    siga pendiente. GET /local/misiones/{id}/detalle y PUT /local/misiones/{id}/prompt. Es un panel lateral que ocupa
    el escenario (como PanelMisiones), sin tapar la cabecera; en el teléfono ocupa todo el ancho.
  -->
  <aside class="dm" role="dialog" aria-label="Detalle de la misión">
    <header class="dm__cabecera">
      <h3 class="dm__titulo">Detalle de la misión</h3>
      <button type="button" class="dm__cerrar" aria-label="Cerrar detalle" @click="$emit('cerrar')">
        <i class="bi bi-x-lg" aria-hidden="true" />
      </button>
    </header>

    <div v-if="cargando" class="dm__estado" role="status">
      <span class="spinner-border spinner-border-sm" aria-hidden="true" />
      <span>Cargando el detalle…</span>
    </div>

    <div v-else-if="!detalle" class="dm__cuerpo">
      <p class="dm__error" role="alert">{{ error_carga || 'No se pudo cargar el detalle.' }}</p>
      <button type="button" class="dm__boton" @click="cargar">Reintentar</button>
    </div>

    <div v-else class="dm__cuerpo">
      <section class="dm__bloque" aria-label="Cliente y asunto">
        <p class="dm__linea"><b>Cliente:</b> {{ detalle.cliente ? detalle.cliente.nombre : 'Sin cliente asociado' }}</p>
        <p class="dm__linea"><b>Asunto:</b> {{ detalle.asunto || 'Sin asunto' }}</p>
        <p class="dm__linea dm__linea--suave">
          Misión de {{ detalle.mission_type === 'bug' ? 'corrección' : 'funcionalidad' }} · ticket #{{ detalle.ticket_id }}
        </p>
      </section>

      <section class="dm__bloque" aria-label="Pedido del cliente">
        <h4 class="dm__subtitulo">Pedido del cliente</h4>
        <p v-if="mensajes.length === 0" class="dm__vacio">El ticket no tiene mensajes del cliente.</p>
        <ol v-else class="dm__mensajes">
          <li v-for="m in mensajes" :key="'dm-m-' + m.id" class="dm__mensaje">
            <span v-if="m.creado_at" class="dm__fecha">{{ formatear_fecha(m.creado_at) }}</span>
            <p class="dm__mensaje-texto">{{ m.texto }}</p>
          </li>
        </ol>
      </section>

      <section class="dm__bloque" aria-label="Lo que se va a mandar a construir">
        <h4 class="dm__subtitulo"><label :for="id_texto">Lo que se va a mandar a construir</label></h4>
        <p v-if="!detalle.editable" class="dm__aviso" role="status">
          <i class="bi bi-lock" aria-hidden="true" />
          {{ detalle.motivo_no_editable || 'Esta misión ya no se puede editar.' }}
        </p>
        <textarea
          :id="id_texto"
          v-model="texto"
          class="dm__texto"
          rows="14"
          spellcheck="false"
          :readonly="!detalle.editable || guardando"
          :maxlength="MAXIMO_LETRAS"
        />
        <p class="dm__contador">{{ texto.length }} / {{ MAXIMO_LETRAS }}</p>

        <p v-if="error" class="dm__error" role="alert">{{ error }}</p>
        <p v-if="guardado" class="dm__ok" role="status">
          <i class="bi bi-check-circle" aria-hidden="true" />
          Guardado.
        </p>

        <div class="dm__acciones">
          <button type="button" class="dm__boton dm__boton--principal" :disabled="!puede_guardar" @click="guardar">
            <span v-if="guardando" class="spinner-border spinner-border-sm" aria-hidden="true" />
            {{ guardando ? 'Guardando…' : 'Guardar cambios' }}
          </button>
          <button type="button" class="dm__boton" :disabled="!hay_cambios || guardando" @click="descartar">
            Descartar cambios
          </button>
          <button v-if="conflicto" type="button" class="dm__boton dm__boton--aviso" :disabled="guardando" @click="cargar">
            Recargar el detalle
          </button>
        </div>
      </section>
    </div>
  </aside>
</template>

<script>
import api from '@/utils/axios'

/** Tope de letras del prompt: el mismo que valida el servidor. */
const MAXIMO_LETRAS = 60000

export default {
  name: 'ElLocalDetalleMision',
  props: {
    /** Id de la misión (support_codex_missions.id), NO el del ticket. */
    mission_id: { type: [Number, String], required: true },
  },
  emits: ['cerrar', 'guardado'],
  data() {
    return {
      /** Tope de letras expuesto a la plantilla. */
      MAXIMO_LETRAS,
      /** Última respuesta buena del servidor (null mientras no hay). */
      detalle: null,
      /** Texto del textarea (lo que el usuario está editando). */
      texto: '',
      /** true mientras el GET está en vuelo. */
      cargando: true,
      /** true mientras el PUT está en vuelo. */
      guardando: false,
      /** true después de un guardado correcto, hasta que se vuelva a editar. */
      guardado: false,
      /** Mensaje de error del guardado. */
      error: '',
      /** Mensaje de error de la carga. */
      error_carga: '',
      /** true si el 409 fue porque la misión cambió: se ofrece recargar. */
      conflicto: false,
      /** Evita aplicar la respuesta de un pedido viejo si el panel cambió de misión o se cerró. */
      pedido_vigente: 0,
    }
  },
  computed: {
    /** Id único del textarea (accesibilidad). */
    id_texto() {
      return 'dm-texto-' + this.mission_id
    },
    /** Mensajes del cliente, en el orden en que llegan (cronológico). */
    mensajes() {
      return this.detalle && Array.isArray(this.detalle.pedido_cliente) ? this.detalle.pedido_cliente : []
    },
    /** true si el texto editado difiere del que está guardado. */
    hay_cambios() {
      return !!this.detalle && this.texto !== this.detalle.mission
    },
    /** El botón «Guardar cambios» sólo sirve con cambios, texto no vacío y misión editable. */
    puede_guardar() {
      return !!this.detalle && this.detalle.editable === true && this.hay_cambios && this.texto.trim() !== '' && !this.guardando
    },
  },
  watch: {
    /** Otra misión: se vuelve a cargar. */
    mission_id() {
      this.cargar()
    },
    /** Al editar se apaga el «Guardado» y el error anterior. */
    texto() {
      // Si el texto coincide con lo guardado (carga, guardado o descarte) no se toca el «Guardado».
      if (this.hay_cambios) {
        this.guardado = false
        if (!this.conflicto) {
          this.error = ''
        }
      }
    },
  },
  mounted() {
    this.cargar()
  },
  beforeUnmount() {
    // Invalida cualquier pedido en vuelo.
    this.pedido_vigente++
  },
  methods: {
    /**
     * Trae el detalle de la misión y reinicia lo que se estaba editando.
     */
    cargar() {
      const self = this
      const pedido = ++this.pedido_vigente
      this.cargando = true
      this.error = ''
      this.error_carga = ''
      this.conflicto = false
      this.guardado = false
      return api
        .get('/local/misiones/' + encodeURIComponent(this.mission_id) + '/detalle', { silent_error: true })
        .then(function (respuesta) {
          if (pedido !== self.pedido_vigente) {
            return
          }
          self.aplicar(respuesta.data)
          self.cargando = false
        })
        .catch(function (e) {
          if (pedido !== self.pedido_vigente) {
            return
          }
          self.detalle = null
          self.cargando = false
          self.error_carga = self.mensaje_de_error(e, 'No se pudo cargar el detalle. Probá de nuevo.')
        })
    },
    /**
     * Guarda el prompt editado mandando el sha que se estaba editando (el servidor rechaza si cambió).
     */
    guardar() {
      if (!this.puede_guardar) {
        return
      }
      const self = this
      const pedido = ++this.pedido_vigente
      this.guardando = true
      this.error = ''
      this.conflicto = false
      this.guardado = false
      const url = '/local/misiones/' + encodeURIComponent(this.mission_id) + '/prompt'
      return api
        .put(url, { mission: this.texto, mission_sha256: this.detalle.mission_sha256 }, { silent_error: true })
        .then(function (respuesta) {
          if (pedido !== self.pedido_vigente) {
            return
          }
          self.aplicar(respuesta.data)
          self.guardando = false
          self.guardado = true
          self.$emit('guardado', { mission_id: self.mission_id })
        })
        .catch(function (e) {
          if (pedido !== self.pedido_vigente) {
            return
          }
          self.guardando = false
          const estado = e && e.response ? e.response.status : 0
          self.conflicto = estado === 409
          self.error = self.mensaje_de_error(e, 'No se pudo guardar. Probá de nuevo.')
        })
    },
    /**
     * Antes de cerrar o cambiar de misión: si hay texto sin guardar pide confirmación.
     * Lo llama Index.vue (por ref) en cada camino que desmonta el panel.
     *
     * @returns {boolean} true si se puede seguir (sin cambios o el usuario aceptó descartar); false si canceló.
     */
    confirmar_descarte() {
      if (!this.hay_cambios) {
        return true
      }
      return window.confirm('Hay cambios sin guardar. ¿Descartarlos?')
    },
    /** Vuelve el textarea al texto guardado. */
    descartar() {
      if (this.detalle) {
        this.texto = this.detalle.mission
        this.error = ''
        this.conflicto = false
      }
    },
    /**
     * Toma la respuesta del servidor como la versión vigente.
     *
     * @param {Object} datos Cuerpo de GET detalle o PUT prompt.
     */
    aplicar(datos) {
      if (!datos || typeof datos.mission !== 'string') {
        throw new Error('respuesta sin misión')
      }
      this.detalle = datos
      this.texto = datos.mission
    },
    /**
     * Mensaje para mostrar: el `message` del servidor si lo hay (409/422), si no el de respaldo.
     *
     * @param {Object} e Error de axios.
     * @param {string} respaldo Texto por defecto.
     * @returns {string}
     */
    mensaje_de_error(e, respaldo) {
      const respuesta = e && e.response
      if (respuesta && respuesta.status === 404) {
        return 'Esta misión ya no existe o no se puede ver desde El local.'
      }
      if (respuesta && respuesta.data) {
        if (respuesta.data.message) {
          return respuesta.data.message
        }
        // 422 de Laravel sin message: primer error de campo.
        const errores = respuesta.data.errors
        if (errores && typeof errores === 'object') {
          const claves = Object.keys(errores)
          if (claves.length && errores[claves[0]] && errores[claves[0]][0]) {
            return errores[claves[0]][0]
          }
        }
      }
      return respaldo
    },
    /**
     * Fecha corta en hora argentina.
     *
     * @param {string} iso Fecha ISO8601.
     * @returns {string}
     */
    formatear_fecha(iso) {
      const fecha = new Date(iso)
      if (isNaN(fecha.getTime())) {
        return ''
      }
      return fecha.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    },
  },
}
</script>

<style scoped>
/* Panel lateral: ocupa el escenario a la derecha sin tapar la cabecera (igual que PanelMisiones). */
.dm {
  position: absolute;
  top: 12px;
  right: 0;
  bottom: 0;
  width: min(560px, 100%);
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: rgba(16, 28, 40, 0.98);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  color: #dce4f0;
  font-size: 13px;
  z-index: 6;
}
.dm__cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 8px 6px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}
.dm__titulo {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #fff;
}
.dm__cerrar {
  border: 0;
  background: transparent;
  color: #b9c4d6;
  padding: 6px 8px;
  border-radius: 8px;
}
.dm__cerrar:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}
.dm__estado {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 14px;
  color: #aab9cf;
}
.dm__cuerpo {
  display: grid;
  gap: 12px;
  align-content: start;
  padding: 12px 14px 16px;
  overflow-y: auto;
  min-height: 0;
}
.dm__bloque {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.dm__linea {
  margin: 0;
  color: #fff;
  overflow-wrap: anywhere;
}
.dm__linea--suave {
  color: #8fa0b8;
  font-size: 12px;
}
.dm__subtitulo {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #a9d2ff;
}
.dm__vacio {
  margin: 0;
  color: #8fa0b8;
}
.dm__mensajes {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
  max-height: 240px;
  overflow-y: auto;
}
.dm__mensaje {
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.06);
  min-width: 0;
}
.dm__fecha {
  display: block;
  font-size: 11px;
  color: #8fa0b8;
  margin-bottom: 2px;
}
.dm__mensaje-texto {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #e5edf8;
  line-height: 1.4;
}
.dm__aviso {
  margin: 0;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(250, 126, 6, 0.12);
  border: 1px solid rgba(250, 126, 6, 0.5);
  color: #fdba74;
  overflow-wrap: anywhere;
}
.dm__texto {
  width: 100%;
  min-height: 220px;
  max-height: 60vh;
  resize: vertical;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.3);
  color: #fff;
  font: 12.5px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dm__texto:focus-visible {
  outline: 2px solid var(--ell-azul, #0b84f8);
  outline-offset: 1px;
}
.dm__texto[readonly] {
  opacity: 0.8;
}
.dm__contador {
  margin: 0;
  text-align: right;
  font-size: 11px;
  color: #8fa0b8;
}
.dm__error {
  margin: 0;
  color: #ffc5c5;
  overflow-wrap: anywhere;
}
.dm__ok {
  margin: 0;
  color: #86efac;
}
.dm__acciones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.dm__boton {
  padding: 6px 12px;
  border: 1px solid #50647d;
  border-radius: 6px;
  background: transparent;
  color: #e5edf8;
}
.dm__boton:enabled:hover {
  background: #304156;
  color: #fff;
}
.dm__boton:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.dm__boton--principal {
  background: linear-gradient(90deg, var(--ell-azul, #0b84f8), var(--ell-violeta, #3a31fc));
  border-color: transparent;
  color: #fff;
}
.dm__boton--principal:enabled:hover {
  background: linear-gradient(90deg, var(--ell-azul, #0b84f8), var(--ell-violeta, #3a31fc));
  filter: brightness(1.1);
}
.dm__boton--aviso {
  border-color: rgba(250, 126, 6, 0.7);
  color: #fdba74;
}

/* Teléfono: todo el ancho, sin bordes laterales y botones en columna. */
@media (max-width: 599px) {
  .dm {
    border-radius: 12px;
  }
  .dm__acciones {
    flex-direction: column;
  }
  .dm__boton {
    width: 100%;
    padding: 10px 12px;
  }
  .dm__texto {
    min-height: 180px;
  }
}
</style>
