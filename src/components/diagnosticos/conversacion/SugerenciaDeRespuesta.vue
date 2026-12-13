<template>
  <div class="conv-sugerencia">
    <!-- Se está armando una sugerencia nueva: la IA puede tardar hasta un minuto. -->
    <p v-if="generando" class="conv-sugerencia__estado">
      <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
      Armando la respuesta sugerida… puede tardar hasta un minuto.
    </p>

    <!-- La última sugerencia no se pudo generar: se cuenta y se ofrece intentar de nuevo. -->
    <template v-else-if="sugerencia && sugerencia.estado === 'fallida'">
      <p class="conv-sugerencia__estado conv-sugerencia__estado--error">
        No se pudo armar la respuesta sugerida{{ sugerencia.error ? ': ' + sugerencia.error : '.' }}
      </p>
      <button type="button" class="btn btn-outline-primary btn-sm conv-sugerencia__boton" :disabled="ocupado" @click="$emit('otra')">
        Intentar de nuevo
      </button>
    </template>

    <!-- Sugerencia lista: las burbujas en un textarea para editarlas antes de mandar (línea en blanco = otro mensaje). -->
    <template v-else-if="sugerencia && sugerencia.estado === 'lista'">
      <label class="conv-sugerencia__titulo" :for="id_del_campo">
        Respuesta sugerida
        <span v-if="sugerencia.origen === 'automatica'" class="conv-sugerencia__origen">armada sola al llegar el mensaje</span>
      </label>
      <p v-if="sugerencia.razonamiento" class="conv-sugerencia__razon">{{ sugerencia.razonamiento }}</p>

      <ul v-if="advertencias.length" class="conv-sugerencia__advertencias">
        <li v-for="aviso in advertencias" :key="aviso.codigo">{{ aviso.texto }}</li>
      </ul>

      <textarea
        :id="id_del_campo"
        v-model="texto"
        class="form-control"
        rows="5"
        :disabled="ocupado"
        placeholder="Una línea en blanco separa un mensaje de otro."
      ></textarea>
      <p class="conv-sugerencia__pista">
        {{ burbujas.length }} {{ burbujas.length === 1 ? 'mensaje' : 'mensajes' }} · una línea en blanco separa uno de otro
      </p>
      <p v-if="de_mas" class="conv-sugerencia__aviso">Sólo se mandan los primeros 6 mensajes.</p>
      <p v-if="error" class="conv-sugerencia__error">{{ error }}</p>

      <div class="conv-sugerencia__acciones">
        <button type="button" class="btn btn-success conv-sugerencia__boton" :disabled="ocupado || !burbujas.length" @click="enviar">
          <span v-if="ocupado" class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
          Enviar
        </button>
        <button type="button" class="btn btn-outline-primary conv-sugerencia__boton" :disabled="ocupado" @click="$emit('otra')">
          Otra sugerencia
        </button>
        <button type="button" class="btn btn-outline-secondary conv-sugerencia__boton" :disabled="ocupado" @click="$emit('descartar')">
          Descartar
        </button>
      </div>
    </template>
  </div>
</template>

<script>
import { hay_burbujas_de_mas, separar_burbujas } from '@/utils/conversacion_diagnostico'

/**
 * Sugerencia de respuesta arriba del compositor (misión diagnostico-whatsapp-auto): las burbujas que propone la IA en un
 * textarea editable, las advertencias (precio fuera de lista, prueba gratuita, demasiadas burbujas) en ámbar y los botones
 * Enviar / Otra sugerencia / Descartar. Nada sale solo: Enviar manda lo que Lucas dejó escrito. No pide nada, sólo emite
 * `enviar` (con las burbujas y el id de la sugerencia), `otra` y `descartar`; el orquestador hace los pedidos.
 */
export default {
  name: 'SugerenciaDeRespuesta',
  props: {
    /** Objeto `Sugerencia` del contrato C1 (id, estado, origen, burbujas, razonamiento, advertencias, error) o null. */
    sugerencia: { type: Object, default: null },
    /** true mientras se manda lo editado (deshabilita los botones). */
    ocupado: { type: Boolean, default: false },
    /** true mientras se arma una sugerencia nueva. */
    generando: { type: Boolean, default: false },
    /** Mensaje del último envío fallido ('' si no hubo). */
    error: { type: String, default: '' },
  },
  emits: ['enviar', 'otra', 'descartar'],
  data() {
    return {
      /** Texto editable: las burbujas separadas por una línea en blanco. */
      texto: this.texto_inicial(),
    }
  },
  computed: {
    /** Id del textarea (único por sugerencia) para enlazar la etiqueta. */
    id_del_campo() {
      return 'conv-sugerencia-' + (this.sugerencia ? this.sugerencia.id : 'nueva')
    },
    /** Burbujas que saldrían con el texto actual. */
    burbujas() {
      return separar_burbujas(this.texto)
    },
    /** true si escribió más burbujas de las que se pueden mandar juntas. */
    de_mas() {
      return hay_burbujas_de_mas(this.texto)
    },
    /** Advertencias de la sugerencia (vacío si la API no las manda). */
    advertencias() {
      return this.sugerencia && Array.isArray(this.sugerencia.advertencias) ? this.sugerencia.advertencias : []
    },
  },
  watch: {
    /** Llegó otra sugerencia (otro id): se descarta lo editado de la anterior y se muestra el texto nuevo. */
    'sugerencia.id'() {
      this.texto = this.texto_inicial()
    },
  },
  methods: {
    /**
     * Texto con el que arranca el textarea: las burbujas de la sugerencia separadas por una línea en blanco.
     *
     * @returns {string}
     */
    texto_inicial() {
      return this.sugerencia && Array.isArray(this.sugerencia.burbujas) ? this.sugerencia.burbujas.join('\n\n') : ''
    },
    /** Emite lo que quedó escrito para que se mande, con el id de la sugerencia de la que salió. */
    enviar() {
      if (!this.burbujas.length) {
        return
      }
      this.$emit('enviar', { burbujas: this.burbujas, sugerencia_id: this.sugerencia ? this.sugerencia.id : null })
    },
  },
}
</script>

<style scoped>
.conv-sugerencia {
  padding: 0.6rem 0.75rem;
  background: #fff8e1;
  border-bottom: 1px solid #f0e2b0;
}
.conv-sugerencia__titulo {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.85rem;
  font-weight: 600;
}
.conv-sugerencia__origen {
  margin-left: 0.4rem;
  font-size: 0.72rem;
  font-weight: 400;
  color: var(--color-text-secondary, #6c757d);
}
.conv-sugerencia__razon,
.conv-sugerencia__pista {
  margin: 0 0 0.3rem;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6c757d);
}
.conv-sugerencia__pista {
  margin-top: 0.25rem;
}
.conv-sugerencia__advertencias {
  margin: 0 0 0.4rem;
  padding: 0.35rem 0.6rem 0.35rem 1.4rem;
  font-size: 0.8rem;
  color: #7a5200;
  background: #ffecb3;
  border-radius: 6px;
}
.conv-sugerencia__aviso {
  margin: 0 0 0.3rem;
  font-size: 0.78rem;
  color: #7a5200;
}
.conv-sugerencia__error,
.conv-sugerencia__estado--error {
  margin: 0 0 0.4rem;
  font-size: 0.82rem;
  color: #b02a37;
}
.conv-sugerencia__estado {
  margin: 0 0 0.4rem;
  font-size: 0.85rem;
}
.conv-sugerencia__acciones {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
/* Botones de 44 px de alto en teléfono para que se toquen con el dedo. */
@media (max-width: 767.98px) {
  .conv-sugerencia__boton {
    min-height: 44px;
  }
}
</style>
