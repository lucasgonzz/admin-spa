<template>
  <!--
    Panel de la invitación a la reunión (misión invitacion-reunion-diagnostico): la IA lee la charla, Lucas revisa mail,
    día, hora y duración, mira cómo queda el mail y recién entonces lo manda. Se monta con `v-if`; va un nivel encima
    del panel de la conversación (stack_level 1), así Esc lo cierra primero.
  -->
  <base-modal :show="true" title="Invitación a la reunión" size="xl" :stack_level="1" @close="intentar_cerrar">
    <div class="invitacion">
      <!-- Leyendo la charla: esqueleto mientras responde la IA. -->
      <div v-if="leyendo" class="invitacion__esqueleto placeholder-glow" role="status" aria-live="polite">
        <p class="text-muted mb-3">
          <span class="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          Leyendo la charla…
        </p>
        <span v-for="ancho in ['col-9', 'col-6', 'col-8', 'col-4']" :key="ancho" class="placeholder d-block mb-3" :class="ancho" aria-hidden="true" />
      </div>

      <!-- El pedido falló (red o servidor): se reintenta o se completa a mano. -->
      <div v-else-if="fallo_de_lectura" class="alert alert-warning mb-0" role="alert">
        <p class="mb-2">No se pudo leer la charla. {{ fallo_de_lectura }}</p>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary btn-sm invitacion__boton" @click="preparar">Reintentar</button>
          <button type="button" class="btn btn-outline-secondary btn-sm invitacion__boton" @click="completar_a_mano">Completar a mano</button>
        </div>
      </div>

      <div v-else class="invitacion__columnas">
        <form class="invitacion__formulario" novalidate @submit.prevent="enviar">
          <fieldset class="row g-2" :disabled="enviando">
            <p v-for="texto in avisos.ia" :key="texto" class="col-12 invitacion__aviso" role="status">{{ texto }}</p>

            <div class="col-12">
              <label :for="id_del_campo('email')" class="form-label mb-1">Mail</label>
              <input
                :id="id_del_campo('email')"
                ref="email"
                v-model="formulario.email"
                type="email"
                class="form-control"
                :class="{ 'is-invalid': errores.email }"
                autocomplete="off"
              />
              <p v-if="errores.email" class="invitacion__error" role="alert">{{ errores.email }}</p>
              <p v-for="texto in avisos.email" :key="texto" class="invitacion__aviso">{{ texto }}</p>
            </div>

            <div class="col-6">
              <label :for="id_del_campo('fecha')" class="form-label mb-1">Día</label>
              <input :id="id_del_campo('fecha')" ref="fecha" v-model="formulario.fecha" type="date" class="form-control" :class="{ 'is-invalid': errores.fecha }" />
            </div>
            <div class="col-6">
              <label :for="id_del_campo('hora')" class="form-label mb-1">Hora</label>
              <input :id="id_del_campo('hora')" ref="hora" v-model="formulario.hora" type="time" class="form-control" :class="{ 'is-invalid': errores.fecha }" />
            </div>
            <div v-if="errores.fecha || avisos.fecha || frase" class="col-12 mt-0">
              <p v-if="errores.fecha" class="invitacion__error" role="alert">{{ errores.fecha }}</p>
              <p v-for="texto in avisos.fecha" :key="texto" class="invitacion__aviso">{{ texto }}</p>
              <p v-if="frase" class="invitacion__ayuda">En la charla: “{{ frase }}”</p>
            </div>

            <div class="col-12">
              <label :for="id_del_campo('duracion')" class="form-label mb-1">Duración</label>
              <select :id="id_del_campo('duracion')" v-model="formulario.duracion_minutos" class="form-select">
                <option v-for="minutos in duraciones" :key="minutos" :value="minutos">{{ minutos }} minutos</option>
              </select>
              <p v-if="errores.duracion_minutos" class="invitacion__error" role="alert">{{ errores.duracion_minutos }}</p>
            </div>

            <div class="col-12 col-sm-6">
              <label :for="id_del_campo('nombre')" class="form-label mb-1">Nombre</label>
              <input :id="id_del_campo('nombre')" ref="nombre" v-model="formulario.nombre" type="text" class="form-control" maxlength="40" />
              <p v-for="texto in avisos.nombre" :key="texto" class="invitacion__aviso">{{ texto }}</p>
            </div>
            <div class="col-12 col-sm-6">
              <label :for="id_del_campo('negocio')" class="form-label mb-1">Negocio</label>
              <input :id="id_del_campo('negocio')" v-model="formulario.negocio" type="text" class="form-control" maxlength="120" />
            </div>

            <!-- Sala de la videollamada: la que ya existe, la que se crea al enviar o el link pegado a mano. -->
            <div class="col-12 invitacion__sala" aria-live="polite">
              <template v-if="sala.modo === 'existente'">
                <p class="mb-1">Se usa la sala que ya tiene esta reunión</p>
                <p class="invitacion__ayuda invitacion__link">{{ sala.meet_url }}</p>
              </template>
              <p v-else-if="sala.modo === 'google'" class="mb-0">
                La sala de Meet se crea al enviar<template v-if="sala.cuenta">, con {{ sala.cuenta }}</template>.
              </p>
              <template v-else>
                <label :for="id_del_campo('meet')" class="form-label mb-1">Link de la sala</label>
                <input
                  :id="id_del_campo('meet')"
                  ref="meet"
                  v-model="formulario.meet_url"
                  type="url"
                  class="form-control"
                  :class="{ 'is-invalid': errores.meet_url }"
                  placeholder="https://meet.google.com/…"
                />
                <p v-if="errores.meet_url" class="invitacion__error" role="alert">{{ errores.meet_url }}</p>
                <p v-for="texto in avisos.sala" :key="texto" class="invitacion__aviso">{{ texto }}</p>
                <a class="invitacion__enlace" href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer">
                  Crear una sala en Google Meet
                </a>
                <router-link v-if="falta_calendario" class="invitacion__enlace" to="/usuarios-admin" target="_blank">
                  Para que se cree sola, conectá tu Google Calendar en Usuarios
                </router-link>
              </template>
            </div>
          </fieldset>
        </form>

        <!-- Vista previa del mail, tal como la arma la API. -->
        <div class="invitacion__previa">
          <p class="invitacion__asunto" aria-live="polite">{{ previa ? previa.asunto : 'Vista previa del mail' }}</p>
          <p v-if="previa && previa.sala_pendiente" class="invitacion__ayuda">El link de la sala se agrega al enviar.</p>
          <p v-if="error_de_previa" class="invitacion__aviso" role="status">{{ error_de_previa }}</p>
          <iframe v-else-if="previa" class="invitacion__mail" sandbox="" :srcdoc="previa.html" title="Vista previa del mail" />
          <p v-else class="invitacion__ayuda" role="status">Armando la vista previa…</p>
        </div>
      </div>
    </div>

    <template #footer>
      <p v-if="error_general" class="w-100 invitacion__error" role="alert">{{ error_general }}</p>
      <button type="button" class="btn btn-secondary invitacion__boton" :disabled="enviando" @click="intentar_cerrar">Cancelar</button>
      <button type="button" class="btn btn-primary invitacion__boton" :disabled="!habilitado" @click="enviar">
        <span v-if="enviando" class="spinner-border spinner-border-sm me-1" aria-hidden="true" />
        {{ enviando ? 'Enviando…' : 'Enviar invitación' }}
      </button>
    </template>
  </base-modal>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import BaseModal from '@/components/ui/BaseModal.vue'
import {
  DURACIONES,
  aviso_de_exito,
  cuerpo_de_la_vista_previa,
  cuerpo_del_envio,
  errores_por_campo,
  falta_conectar_calendario,
  leer_preparada,
  preparar_intento,
  puede_enviar,
  se_conserva_la_op,
} from '@/utils/invitacion_reunion'

/** Cuánto se espera después del último cambio para pedir la vista previa. */
const MS_DE_ESPERA_DE_LA_PREVIA = 500

/** Aviso cuando no se sabe cómo terminó el envío. */
const TEXTO_DE_RESPUESTA_PERDIDA = 'No llegó la respuesta del servidor: no sabemos si la invitación salió. ' +
  'Si volvés a apretar «Enviar invitación» sin cambiar nada, no se manda dos veces.'

/**
 * Invitación por mail a la reunión de un diagnóstico. Nada sale sin apretar «Enviar invitación». El formulario se llena
 * una vez, con lo que devuelve `preparar`, y después sólo lo toca Lucas.
 */
export default {
  name: 'InvitacionALaReunion',
  components: { BaseModal },
  props: {
    /** Id del diagnóstico. */
    cuestionario_id: { type: [Number, String], required: true },
  },
  emits: ['cerrar', 'enviada', 'cambio_la_reunion'],
  data() {
    /** Formulario vacío hasta que llega la lectura. */
    const vacia = leer_preparada(null)
    return {
      duraciones: DURACIONES,
      /** Se está pidiendo `preparar`. */
      leyendo: true,
      /** Motivo por el que no se pudo leer la charla ('' si se pudo). */
      fallo_de_lectura: '',
      /** Datos que Lucas revisa y manda. */
      formulario: vacia.formulario,
      /** Cómo se consigue la sala: `{modo, meet_url, cuenta}`. */
      sala: vacia.sala,
      /** Avisos de la lectura, agrupados por campo. */
      avisos: {},
      /** Frase del chat de la que salió el día y la hora. */
      frase: '',
      /** Hay un envío en vuelo (no se puede cerrar). */
      enviando: false,
      /** Errores de validación por campo. */
      errores: {},
      /** Error que no corresponde a un campo. */
      error_general: '',
      /** Intento que quedó sin respuesta (`{op, firma}`), para reintentar con la misma `op`. */
      intento: null,
      /** Última vista previa: `{asunto, html, sala_pendiente}`. */
      previa: null,
      /** Por qué no hay vista previa ('' si no hubo error). */
      error_de_previa: '',
      /** Número del pedido de vista previa vigente: descarta las respuestas viejas. */
      pedido_de_previa: 0,
      /** Espera antes de pedir la vista previa. */
      temporizador_de_previa: null,
    }
  },
  computed: {
    /** Base de los pedidos del diagnóstico. */
    url() {
      return '/cuestionarios/' + this.cuestionario_id
    },
    /** No hay calendario conectado: se ofrece conectarlo. */
    falta_calendario() {
      return falta_conectar_calendario(this.avisos)
    },
    /** «Enviar invitación» se puede apretar. */
    habilitado() {
      return !this.leyendo && this.fallo_de_lectura === '' && puede_enviar(this.formulario, this.sala.modo, this.enviando)
    },
    /** Lo que se le manda a la vista previa, como texto: cambia sólo si cambia algo que se ve en el mail. */
    huella_de_la_previa() {
      return this.leyendo || this.fallo_de_lectura ? '' : JSON.stringify(cuerpo_de_la_vista_previa(this.formulario, this.sala))
    },
  },
  watch: {
    huella_de_la_previa(huella) {
      if (huella !== '') {
        this.programar_previa(huella)
      }
    },
    /** Lucas cambió un dato: los errores del intento anterior ya no corresponden. */
    formulario: {
      deep: true,
      handler() {
        this.errores = {}
        this.error_general = ''
      },
    },
  },
  created() {
    this.preparar()
  },
  beforeUnmount() {
    clearTimeout(this.temporizador_de_previa)
    this.pedido_de_previa++
  },
  methods: {
    /**
     * Id único de un campo.
     *
     * @param {string} campo Nombre corto.
     * @returns {string}
     */
    id_del_campo(campo) {
      return 'invitacion-' + this.cuestionario_id + '-' + campo
    },
    /** Pide a la API que lea la charla. No escribe nada ni toca Google. */
    preparar() {
      const self = this
      this.leyendo = true
      this.fallo_de_lectura = ''
      api.post(this.url + '/invitacion/preparar', {}, { silent_error: true })
        .then(function (respuesta) {
          self.cargar(respuesta.data)
        })
        .catch(function (falla) {
          self.leyendo = false
          self.fallo_de_lectura = resolve_error_message(falla)
        })
    },
    /** La lectura falló y Lucas sigue igual: formulario vacío y link pegado a mano. */
    completar_a_mano() {
      this.fallo_de_lectura = ''
      this.cargar(null)
    },
    /**
     * Llena el formulario y pone el foco en el primer campo vacío.
     *
     * @param {Object|null} respuesta Cuerpo de `preparar` (null = a mano).
     */
    cargar(respuesta) {
      /** Formulario, sala, avisos y frase. */
      const leida = leer_preparada(respuesta)
      this.formulario = leida.formulario
      this.sala = leida.sala
      this.avisos = leida.avisos
      this.frase = leida.frase
      this.leyendo = false
      this.$nextTick(this.enfocar_primer_vacio)
    },
    /** Foco en el primer campo vacío; si están todos, en el mail. */
    enfocar_primer_vacio() {
      const self = this
      /** Campos en el orden del formulario (`meet` sólo existe en modo «pegar»). */
      const orden = ['email', 'fecha', 'hora', 'nombre', 'meet']
      /** Primer campo visible sin valor. */
      const vacio = orden.filter(function (nombre) {
        return self.$refs[nombre] && self.$refs[nombre].value === ''
      })[0]
      /** Control a enfocar. */
      const control = self.$refs[vacio || 'email']
      if (control) {
        control.focus()
      }
    },
    /**
     * Pide la vista previa un rato después del último cambio. Numerar el pedido ya en el cambio descarta también la
     * respuesta que esté viajando.
     *
     * @param {string} huella Cuerpo del pedido, en JSON.
     */
    programar_previa(huella) {
      const self = this
      clearTimeout(this.temporizador_de_previa)
      this.pedido_de_previa++
      /** Número de este pedido. */
      const pedido = this.pedido_de_previa
      this.temporizador_de_previa = setTimeout(function () {
        api.post(self.url + '/invitacion/vista-previa', JSON.parse(huella), { silent_error: true })
          .then(function (respuesta) {
            if (pedido !== self.pedido_de_previa) {
              return
            }
            self.previa = respuesta.data
            self.error_de_previa = ''
          })
          .catch(function (falla) {
            if (pedido !== self.pedido_de_previa) {
              return
            }
            self.previa = null
            self.error_de_previa = Object.values(errores_por_campo(falla)).join(' ') || resolve_error_message(falla)
          })
      }, MS_DE_ESPERA_DE_LA_PREVIA)
    },
    /** Cierra el panel, salvo que haya un envío en vuelo. */
    intentar_cerrar() {
      if (!this.enviando) {
        this.$emit('cerrar')
      }
    },
    /** Manda la invitación. */
    enviar() {
      const self = this
      if (!this.habilitado) {
        return
      }
      /** Datos del envío. */
      const cuerpo = cuerpo_del_envio(this.formulario, this.sala.modo)
      this.intento = preparar_intento(this.intento, cuerpo)
      this.enviando = true
      this.errores = {}
      this.error_general = ''
      api.post(this.url + '/invitacion/enviar', Object.assign({ op: this.intento.op }, cuerpo), { silent_error: true })
        .then(function (respuesta) {
          self.enviando = false
          self.intento = null
          self.$emit('enviada', { mensaje: aviso_de_exito(respuesta.data), cuestionario: respuesta.data.cuestionario || null })
        })
        .catch(function (falla) {
          self.enviando = false
          self.al_fallar(falla)
        })
    },
    /**
     * Muestra el error del envío y deja el panel listo para reintentar.
     *
     * @param {Object} falla Error de axios.
     */
    al_fallar(falla) {
      /** Cuerpo de la respuesta, si llegó. */
      const datos = (falla.response && falla.response.data) || {}
      /** Código propio de la API. */
      const codigo = datos.code || ''
      if (!se_conserva_la_op(falla)) {
        this.intento = null
      }
      this.errores = errores_por_campo(falla)
      if (codigo === '' && se_conserva_la_op(falla)) {
        this.error_general = TEXTO_DE_RESPUESTA_PERDIDA
        // Puede haber salido: se vuelve a leer la conversación para que la franja muestre lo que quedó.
        this.$emit('cambio_la_reunion', { cuestionario: null })
        return
      }
      if (codigo !== '') {
        this.error_general = datos.message || resolve_error_message(falla)
      } else if (this.errores.op) {
        this.error_general = this.errores.op
      } else if (Object.keys(this.errores).length === 0) {
        this.error_general = resolve_error_message(falla)
      }
      if (codigo === 'sala_no_disponible') {
        this.sala = { modo: 'pegar', meet_url: null, cuenta: null }
      }
      if (codigo === 'mail_no_enviado') {
        // La reunión y la sala quedaron guardadas: el próximo intento usa esa sala.
        /** Link que quedó guardado. */
        const link = datos.cuestionario && datos.cuestionario.reunion ? datos.cuestionario.reunion.meet_url : null
        if (link) {
          this.sala = { modo: 'existente', meet_url: link, cuenta: null }
        }
        this.$emit('cambio_la_reunion', { cuestionario: datos.cuestionario || null })
      }
    },
  },
}
</script>

<style scoped>
/* El contenido scrollea solo: el encabezado y el pie del modal quedan siempre a la vista. */
.invitacion {
  max-height: calc(100vh - 200px);
  max-height: calc(100dvh - 200px);
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
}
.invitacion__columnas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}
@media (min-width: 992px) {
  .invitacion__columnas {
    grid-template-columns: 400px minmax(0, 1fr);
    align-items: start;
  }
}
/* `row` trae márgenes negativos: el relleno evita que el contorno del foco se corte. */
.invitacion__formulario {
  min-width: 0;
  padding: 0 0.25rem;
}
.invitacion__aviso,
.invitacion__error,
.invitacion__ayuda {
  margin: 0.25rem 0 0;
  font-size: 0.8rem;
}
.invitacion__aviso {
  color: #8a5300;
}
.invitacion__error {
  color: #b02a37;
}
.invitacion__ayuda {
  color: var(--color-text-secondary, #6c757d);
}
.invitacion__link {
  overflow-wrap: anywhere;
}
.invitacion__enlace {
  display: flex;
  align-items: center;
  min-height: 40px;
  font-size: 0.85rem;
}
.invitacion__previa {
  min-width: 0;
}
.invitacion__asunto {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.invitacion__mail {
  display: block;
  width: 100%;
  height: 560px;
  margin-top: 0.5rem;
  border: 1px solid var(--color-border-secondary, #dee2e6);
  border-radius: 0.5rem;
  background: #eef2fb;
}
.invitacion__boton {
  min-height: 40px;
}
</style>
