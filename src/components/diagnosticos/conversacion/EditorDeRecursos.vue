<template>
  <!--
    Editor del catálogo de recursos (misión diagnostico-embudo-propio, U5): alta, baja y orden. Se abre en línea dentro del compositor, así que cada
    recurso apila sus campos (título, url, tipo) para entrar en los 440 px del panel lateral y en teléfono. Guarda la lista completa con
    `PUT cuestionarios/recursos` y avisa con `guardado` (la lista que devolvió la API) o `cerrar`.
  -->
  <div class="conv-editor border bg-body p-2 mt-2">
    <p class="fw-semibold mb-2">Editar recursos</p>

    <p v-if="!lista.length" class="small text-muted">No hay recursos. Agregá el primero.</p>

    <div v-for="(recurso, indice) in lista" :key="recurso.clave" class="conv-editor__recurso border-bottom pb-2 mb-2">
      <label class="form-label small mb-1" :for="'recurso-titulo-' + recurso.clave">Título</label>
      <input
        :id="'recurso-titulo-' + recurso.clave"
        v-model="recurso.titulo"
        type="text"
        class="form-control mb-1"
        maxlength="80"
        placeholder="Ej: Nuestra web"
      />
      <label class="form-label small mb-1" :for="'recurso-url-' + recurso.clave">Link (https://)</label>
      <input
        :id="'recurso-url-' + recurso.clave"
        v-model="recurso.url"
        type="url"
        class="form-control mb-1"
        maxlength="500"
        placeholder="https://"
      />
      <label class="form-label small mb-1" :for="'recurso-tipo-' + recurso.clave">Tipo</label>
      <select :id="'recurso-tipo-' + recurso.clave" v-model="recurso.tipo" class="form-select mb-1">
        <option v-for="tipo in tipos" :key="tipo.clave" :value="tipo.clave">{{ tipo.texto }}</option>
      </select>
      <div class="d-flex flex-wrap gap-1">
        <button type="button" class="btn btn-outline-secondary btn-sm conv-editor__boton" :disabled="indice === 0" aria-label="Subir recurso" title="Subir" @click="mover(indice, -1)">
          <i class="bi bi-arrow-up" aria-hidden="true" />
        </button>
        <button type="button" class="btn btn-outline-secondary btn-sm conv-editor__boton" :disabled="indice === lista.length - 1" aria-label="Bajar recurso" title="Bajar" @click="mover(indice, 1)">
          <i class="bi bi-arrow-down" aria-hidden="true" />
        </button>
        <button type="button" class="btn btn-outline-danger btn-sm conv-editor__boton ms-auto" aria-label="Quitar recurso" title="Quitar" @click="quitar(indice)">
          <i class="bi bi-trash" aria-hidden="true" />
          <span class="ms-1">Quitar</span>
        </button>
      </div>
    </div>

    <button type="button" class="btn btn-outline-primary btn-sm conv-editor__boton mb-2" :disabled="lista.length >= maximo" @click="agregar">
      <i class="bi bi-plus-lg" aria-hidden="true" />
      <span class="ms-1">Agregar recurso</span>
    </button>

    <ul v-if="errores.length" class="small text-danger ps-3 mb-2">
      <li v-for="(mensaje, posicion) in errores" :key="posicion">{{ mensaje }}</li>
    </ul>
    <p v-if="error" class="small text-danger mb-2">{{ error }}</p>

    <div class="d-flex gap-2">
      <button type="button" class="btn btn-primary btn-sm conv-editor__boton" :disabled="guardando" @click="guardar">
        <span v-if="guardando" class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
        Guardar
      </button>
      <button type="button" class="btn btn-outline-secondary btn-sm conv-editor__boton" :disabled="guardando" @click="$emit('cerrar')">Cancelar</button>
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { errores_de_recursos, LIMITES_DE_RECURSOS, mover_recurso, TIPOS_DE_RECURSO } from '@/utils/conversacion_diagnostico'

/** Contador para dar una clave estable a cada fila mientras se edita (los recursos nuevos todavía no tienen id). */
let contador_de_claves = 0

/**
 * Editor del catálogo de recursos para nutrir al lead (misión diagnostico-embudo-propio, U5): alta, baja y orden sobre una copia local; recién
 * «Guardar» manda la lista completa. Valida con las mismas reglas que la API antes de pedir.
 */
export default {
  name: 'EditorDeRecursos',
  props: {
    /** Lista vigente `[{id, titulo, url, tipo}]`; el editor trabaja sobre una copia. */
    recursos: { type: Array, default: function () { return [] } },
  },
  emits: ['guardado', 'cerrar'],
  data() {
    const self_copia = this.recursos.map(function (recurso) {
      contador_de_claves += 1
      return { clave: 'r' + contador_de_claves, id: recurso.id, titulo: recurso.titulo, url: recurso.url, tipo: recurso.tipo }
    })
    return {
      /** Copia editable de la lista. */
      lista: self_copia,
      /** Tipos para el selector. */
      tipos: TIPOS_DE_RECURSO,
      /** Máximo de ítems. */
      maximo: LIMITES_DE_RECURSOS.items,
      /** Errores de validación locales. */
      errores: [],
      /** Error del pedido ('' si no hubo). */
      error: '',
      /** Hay un pedido en vuelo. */
      guardando: false,
    }
  },
  methods: {
    /** Suma un recurso vacío al final. */
    agregar() {
      contador_de_claves += 1
      this.lista.push({ clave: 'r' + contador_de_claves, id: '', titulo: '', url: 'https://', tipo: 'otro' })
    },
    /**
     * Saca un recurso de la lista.
     *
     * @param {number} indice Posición del recurso.
     */
    quitar(indice) {
      this.lista.splice(indice, 1)
    },
    /**
     * Sube (-1) o baja (1) un recurso.
     *
     * @param {number} indice Posición del recurso.
     * @param {number} sentido -1 sube, 1 baja.
     */
    mover(indice, sentido) {
      this.lista = mover_recurso(this.lista, indice, sentido)
    },
    /** Valida y guarda la lista completa con `PUT cuestionarios/recursos`. */
    guardar() {
      const self = this
      if (this.guardando) {
        return
      }
      this.errores = errores_de_recursos(this.lista)
      this.error = ''
      if (this.errores.length) {
        return
      }
      const cuerpo = this.lista.map(function (recurso) {
        return { id: recurso.id || undefined, titulo: recurso.titulo.trim(), url: recurso.url.trim(), tipo: recurso.tipo }
      })
      this.guardando = true
      api.put('cuestionarios/recursos', { recursos: cuerpo }, { silent_error: true })
        .then(function (respuesta) {
          self.guardando = false
          self.$emit('guardado', (respuesta.data && respuesta.data.recursos) || [])
        })
        .catch(function (falla) {
          self.guardando = false
          const errores_de_la_api = falla && falla.response && falla.response.data && falla.response.data.errores
          if (Array.isArray(errores_de_la_api) && errores_de_la_api.length) {
            self.errores = errores_de_la_api
          } else {
            self.error = resolve_error_message(falla)
          }
        })
    },
  },
}
</script>

<style scoped>
/* El editor se desplaza solo si la lista es larga: así no empuja el compositor fuera de la pantalla. */
.conv-editor {
  max-height: 60vh;
  overflow-y: auto;
}
/* En teléfono el botón flotante verde global (abajo a la izquierda) taparía «Guardar»: se deja aire al final del editor. */
@media (max-width: 575.98px) {
  .conv-editor {
    padding-bottom: 4.5rem !important;
  }
}
/* Botones de 44 px de alto en teléfono para que se toquen con el dedo. */
@media (max-width: 767.98px) {
  .conv-editor__boton {
    min-height: 44px;
  }
}
</style>
