<template>
  <!--
    Link del sistema del lead (misión ficha-lead-prueba): el link cargado a mano es el principal («Sistema del lead»);
    la URL de la instancia de prueba se muestra debajo si existe y es distinta. El botón «Cargar link del sistema»
    aparece sólo si el lead está haciendo la prueba. Un lead sin id (cliente sin lead) no renderiza nada.
  -->
  <div v-if="prueba && prueba.lead_id" class="prueba-link">
    <div v-if="prueba.installed_system_url && !editando" class="prueba-link__fila">
      <span class="small text-muted flex-shrink-0">Sistema del lead:</span>
      <a
        class="prueba-link__a small"
        :href="prueba.installed_system_url"
        target="_blank"
        rel="noopener noreferrer"
        :title="prueba.installed_system_url"
      >{{ prueba.installed_system_url }}</a>
    </div>

    <div v-if="instancia_distinta" class="prueba-link__fila">
      <span class="small text-muted flex-shrink-0">Instancia de prueba:</span>
      <a class="prueba-link__a small" :href="prueba.url" target="_blank" rel="noopener noreferrer" :title="prueba.url">{{ prueba.url }}</a>
    </div>

    <!-- Campo en línea para cargar o cambiar el link -->
    <div v-if="editando" class="mt-2">
      <label class="form-label small fw-semibold mb-1" :for="id_campo">Link donde tiene instalado su sistema</label>
      <input
        :id="id_campo"
        v-model="texto"
        type="url"
        inputmode="url"
        class="form-control form-control-sm"
        placeholder="https://..."
        :disabled="saving"
        @keyup.enter="guardar"
      />
      <p v-if="error" class="small text-danger mt-1 mb-0">{{ error }}</p>
      <div class="prueba-link__botones mt-2">
        <button type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="guardar">
          {{ saving ? 'Guardando...' : 'Guardar' }}
        </button>
        <button type="button" class="btn btn-outline-secondary btn-sm" :disabled="saving" @click="cancelar">Cancelar</button>
      </div>
    </div>

    <div v-else class="prueba-link__botones mt-2">
      <button v-if="!prueba.installed_system_url && puede_cargar" type="button" class="btn btn-outline-primary btn-sm" @click="abrir">
        Cargar link del sistema
      </button>
      <template v-if="prueba.installed_system_url">
        <button type="button" class="btn btn-outline-secondary btn-sm" @click="abrir">Cambiar</button>
        <button type="button" class="btn btn-outline-danger btn-sm" :disabled="saving" @click="quitar">Quitar</button>
      </template>
      <p v-if="error" class="small text-danger mb-0 w-100">{{ error }}</p>
    </div>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { puede_cargar_link, validar_link } from '@/utils/prueba_vencimiento'

/**
 * Link del sistema del lead: muestra, carga, cambia y quita `installed_system_url`.
 *
 * Props: `prueba` (JSON de GET .../prueba). Evento: `guardado(payload)` con la respuesta 200 de
 * `PUT /lead/{lead_id}/prueba/link`. Valida localmente con los mismos textos del backend antes de pedir.
 */
export default {
  name: 'PruebaLinkDelSistema',
  props: {
    prueba: { type: Object, default: null },
  },
  emits: ['guardado'],
  data() {
    return {
      // true mientras se muestra el campo para escribir el link.
      editando: false,
      // Texto del campo.
      texto: '',
      saving: false,
      error: '',
    }
  },
  computed: {
    puede_cargar() {
      return puede_cargar_link(this.prueba)
    },
    /** La instancia se muestra aparte sólo si existe y no es el mismo link ya cargado. */
    instancia_distinta() {
      return !!(this.prueba && this.prueba.url && this.prueba.url !== this.prueba.installed_system_url)
    },
    id_campo() {
      return 'prueba-link-' + (this.prueba ? this.prueba.lead_id : '0')
    },
  },
  methods: {
    /** Abre el campo con el link actual (si hay). */
    abrir() {
      this.texto = this.prueba.installed_system_url || ''
      this.error = ''
      this.editando = true
    },
    cancelar() {
      this.editando = false
      this.error = ''
    },
    /** Valida y guarda el link escrito. */
    guardar() {
      const revision = validar_link(this.texto)
      if (!revision.ok) {
        this.error = revision.mensaje
        return
      }
      this.enviar(revision.valor, 'Link del sistema guardado.')
    },
    /** Borra el link cargado. */
    quitar() {
      this.enviar(null, 'Link del sistema quitado.')
    },
    /**
     * PUT del link (null borra).
     *
     * @param {string|null} valor Link normalizado o null.
     * @param {string} aviso Texto del toast de éxito.
     */
    enviar(valor, aviso) {
      const self = this
      self.saving = true
      self.error = ''
      api
        .put('/lead/' + this.prueba.lead_id + '/prueba/link', { installed_system_url: valor }, { silent_error: true })
        .then(function (res) {
          self.saving = false
          self.editando = false
          window.dispatchEvent(new CustomEvent('admin-spa-toast', { detail: { message: aviso, variant: 'success' } }))
          self.$emit('guardado', res.data || {})
        })
        .catch(function (error) {
          self.saving = false
          self.error = resolve_error_message(error)
        })
    },
  },
}
</script>

<style scoped>
.prueba-link__fila {
  display: flex;
  gap: 0.35rem;
  min-width: 0;
}

/* El link largo se corta con elipsis: nunca genera scroll horizontal. */
.prueba-link__a {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prueba-link__botones {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

@media (max-width: 575.98px) {
  .prueba-link__botones .btn {
    width: 100%;
  }
}
</style>
