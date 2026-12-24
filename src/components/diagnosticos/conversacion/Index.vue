<template>
  <!--
    Orquestador de «Ver conversación de WhatsApp» de un diagnóstico (misión diagnostico-whatsapp-auto, SPA-1). Monta el
    panel lateral de conversaciones del lead con la conversación del diagnóstico como fuente propia (el panel sólo
    muestra los mensajes) y le pone los envíos por WhatsApp Web al final del hilo y, debajo, la sugerencia y el
    compositor. Acá viven el estado y los pedidos; los tres sub-componentes sólo pintan y emiten.
  -->
  <conversation-sidebar
    ref="panel"
    :fuente_url="url"
    :titulo="titulo"
    :stack_level="0"
    @close="$emit('cerrar')"
    @cargado="al_cargar"
  >
    <!-- Pedir la sugerencia es siempre a mano: no se arma sola cuando entra un mensaje. -->
    <template #acciones_del_encabezado>
      <!-- Sólo «Tuvo reunión»: «Bueno» / «No sirve» se manejan desde la tabla. -->
      <marca-del-diagnostico :cuestionario="registro_para_marcar" compacto sin_marca con_reunion @marcado="al_marcar" @reunion="al_marcar" />
      <!-- Fecha de la reunión (U3): abre el formulario debajo del encabezado. -->
      <button
        type="button"
        class="btn btn-outline-secondary btn-sm"
        :class="{ active: editando_la_fecha }"
        :aria-pressed="editando_la_fecha ? 'true' : 'false'"
        title="Fecha de la reunión"
        aria-label="Fecha de la reunión"
        @click="editando_la_fecha = !editando_la_fecha"
      >
        <i class="bi bi-calendar-event" aria-hidden="true" />
      </button>
      <!-- Grabación de la videollamada con el bot (U4): abre el panel debajo del encabezado. Por debajo de 576 px no se muestra: quitaba lugar al nombre del lead
           (en 360 y 390 px quedaba cortado); en teléfono el bot se manda desde el detalle del diagnóstico. -->
      <button
        type="button"
        class="btn btn-outline-secondary btn-sm d-none d-sm-inline-flex"
        :class="{ active: viendo_la_grabacion }"
        :aria-pressed="viendo_la_grabacion ? 'true' : 'false'"
        title="Grabación de la videollamada"
        aria-label="Grabación de la videollamada"
        @click="viendo_la_grabacion = !viendo_la_grabacion"
      >
        <i class="bi bi-camera-video" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="btn btn-outline-primary btn-sm conv-diag__pedir"
        :disabled="sugiriendo || enviando"
        title="Pedir sugerencia"
        aria-label="Pedir sugerencia"
        @click="sugerir"
      >
        <span v-if="sugiriendo" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
        <i v-else class="bi bi-stars" aria-hidden="true" />
        <span class="visually-hidden">{{ sugiriendo ? 'Generando…' : 'Pedir sugerencia' }}</span>
      </button>
    </template>

    <!-- La reunión y su link, siempre a la vista (no scrollea con los mensajes). -->
    <template #debajo_del_encabezado>
      <franja-de-la-reunion
        v-if="muestra_la_reunion"
        ref="franja"
        :reunion="registro_para_marcar.reunion || null"
        :invitacion="invitacion"
        :soporta_invitacion="soporta_invitacion"
        :aviso="aviso_de_la_invitacion"
        @preparar="abrir_la_invitacion"
      />
    </template>

    <!-- Los envíos que no salieron («No se mandó: …») van sólo al inicio de la conversación, no al final. -->
    <template #inicio_del_hilo>
      <!-- Fecha de la reunión editable a mano: no le manda nada al lead. -->
      <div v-if="editando_la_fecha" class="conv-diag__fecha">
        <fecha-de-la-reunion :cuestionario="registro_para_marcar" @guardada="al_guardar_la_fecha" />
      </div>
      <!-- Grabación de la videollamada con el bot de Recall (U4). -->
      <div v-if="viendo_la_grabacion" class="conv-diag__fecha">
        <grabacion-de-la-reunion :cuestionario="registro_para_marcar" @actualizada="al_actualizar_la_grabacion" />
      </div>
      <!-- Qué pasó con Meta al marcar: va acá porque en tablet y teléfono el panel tapa el aviso del módulo. Se puede cerrar. -->
      <div v-if="aviso_de_marca" class="alert alert-info py-2 small d-flex align-items-start justify-content-between gap-2 conv-diag__aviso-marca" role="status">
        <span>{{ aviso_de_marca }}</span>
        <button type="button" class="btn-close btn-sm" aria-label="Cerrar aviso" @click="aviso_de_marca = ''"></button>
      </div>
      <div v-if="envios_omitidos.length" class="conv-diag__envios">
        <envio-por-whatsapp-web
          v-for="envio in envios_omitidos"
          :key="envio.id"
          :envio="envio"
          :ocupado="envio_ocupado === envio.id"
          @cancelar="cambiar_envio($event, 'cancelar')"
          @reenviar="reenviar_envio"
          @reprogramar="cambiar_envio($event, 'reprogramar')"
        />
      </div>
    </template>

    <template #final_del_hilo>
      <div v-if="envios_del_final.length" class="conv-diag__envios">
        <envio-por-whatsapp-web
          v-for="envio in envios_del_final"
          :key="envio.id"
          :envio="envio"
          :ocupado="envio_ocupado === envio.id"
          @cancelar="cambiar_envio($event, 'cancelar')"
          @reenviar="reenviar_envio"
          @reprogramar="cambiar_envio($event, 'reprogramar')"
        />
      </div>
    </template>

    <template #pie>
      <div class="conv-diag__pie">
        <p v-if="aviso" class="conv-diag__aviso">{{ aviso }}</p>
        <p v-if="error_de_la_sugerencia" class="conv-diag__error">{{ error_de_la_sugerencia }}</p>
        <p v-if="error_de_envio_de_tarjeta" class="conv-diag__error">{{ error_de_envio_de_tarjeta }}</p>

        <sugerencia-de-respuesta
          v-if="sugiriendo || (sugerencia && (sugerencia.estado === 'lista' || sugerencia.estado === 'fallida'))"
          :sugerencia="sugerencia"
          :generando="sugiriendo"
          :ocupado="enviando"
          :error="error_de_envio_de_sugerencia"
          @enviar="enviar_sugerencia"
          @otra="sugerir"
          @descartar="descartar_sugerencia"
        />

        <composer-de-whatsapp
          ref="composer"
          :ventana="ventana"
          :worker="worker"
          :enviando="enviando"
          :error="error_de_envio_del_composer"
          @enviar="enviar_desde_composer"
          @audio="enviar_audio"
        />
      </div>
    </template>
  </conversation-sidebar>

  <!-- Panel de la invitación por mail, encima de la conversación. -->
  <invitacion-a-la-reunion
    v-if="invitando"
    :cuestionario_id="cuestionario.id"
    @cerrar="cerrar_la_invitacion"
    @enviada="al_enviar_la_invitacion"
    @cambio_la_reunion="al_cambiar_la_reunion"
  />
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import ConversationSidebar from '@/components/pipeline/conversation-sidebar/Index.vue'
import { mensaje_de_error_del_listado } from '@/utils/diagnosticos'
import { nuevo_op, op_para_reintento, texto_de_confirmacion_de_reenvio, texto_de_encolado, url_de_la_conversacion } from '@/utils/conversacion_diagnostico'
import EnvioPorWhatsappWeb from './EnvioPorWhatsappWeb.vue'
import SugerenciaDeRespuesta from './SugerenciaDeRespuesta.vue'
import ComposerDeWhatsapp from './ComposerDeWhatsapp.vue'
import FechaDeLaReunion from '../FechaDeLaReunion.vue'
import GrabacionDeLaReunion from '../GrabacionDeLaReunion.vue'
import MarcaDelDiagnostico from '../MarcaDelDiagnostico.vue'
import FranjaDeLaReunion from './FranjaDeLaReunion.vue'
import InvitacionALaReunion from './InvitacionALaReunion.vue'

/** Cada cuántos milisegundos la conversación abierta vuelve a pedir mensajes nuevos y el estado de los envíos (20 s). */
const REFRESCO_EN_MS = 20000

/**
 * Conversación de WhatsApp de un diagnóstico, dentro del módulo Diagnósticos. Guarda lo que devuelve
 * `GET cuestionarios/{id}/conversacion` además de los mensajes (ventana de 24 h, primer contacto, envíos por WhatsApp Web,
 * sugerencia y estado del worker), lo refresca cada 20 s mientras está abierta y hace los pedidos de enviar texto o audio,
 * pedir/descartar una sugerencia y cancelar, reenviar a mano o reprogramar un envío. Contrato: `.mision/PLAN.md`, MC-2 (C1).
 *
 * Se monta con `v-if` desde el módulo: existir = estar abierta. Lo que el servidor no manda (API más vieja o más nueva)
 * queda con un valor por defecto: sin `ventana` se la considera cerrada y sin `worker` no se avisa nada.
 */
export default {
  name: 'ConversacionDelDiagnostico',
  components: { ConversationSidebar, EnvioPorWhatsappWeb, SugerenciaDeRespuesta, ComposerDeWhatsapp, FechaDeLaReunion, GrabacionDeLaReunion, MarcaDelDiagnostico, FranjaDeLaReunion, InvitacionALaReunion },
  props: {
    /** Registro del listado (al menos `id`; con `contacto` el título lleva el nombre sin esperar la respuesta). */
    cuestionario: { type: Object, required: true },
  },
  emits: ['cerrar', 'marcado'],
  data() {
    return {
      /** Está abierto el formulario de la fecha de la reunión (se abre con el botón del calendario del encabezado). */
      editando_la_fecha: false,
      /** Está abierto el panel de la grabación de la videollamada (se abre con el botón de la cámara del encabezado). */
      viendo_la_grabacion: false,
      /** Mensaje de lo que pasó con Meta en el último cambio de marca ('' si nada); se ve dentro del panel. */
      aviso_de_marca: '',
      /** Registro presentado que informó la última respuesta del servidor (con `marca` y `reunion`); null hasta que llega. */
      registro_del_servidor: null,
      /** Contacto que informó la última respuesta del servidor (para el título cuando el listado no lo trae). */
      contacto_del_servidor: null,
      /** Ventana de 24 h: `{abierta, vence_at}`. Hasta que llega la respuesta se la considera cerrada. */
      ventana: { abierta: false, vence_at: null },
      /** Envío del primer contacto automático (null si no hubo). */
      primer_contacto: null,
      /** Envíos que Lucas mandó con la ventana cerrada, el más nuevo al final. */
      envios_web: [],
      /** true si la conversación ya tiene algún mensaje (de cualquiera de los dos): se avisa antes de reenviar. */
      hay_charla: false,
      /** Última sugerencia (lista o fallida) o null. */
      sugerencia: null,
      /** Estado del worker de WhatsApp Web (null si la API no lo informa). */
      worker: null,
      /** true mientras se manda un mensaje o un audio. */
      enviando: false,
      /** true mientras se arma una sugerencia. */
      sugiriendo: false,
      /** Id del envío que se está cancelando, reenviando o reprogramando (null si ninguno). */
      envio_ocupado: null,
      /** Último intento de envío que no terminó bien: `{op, burbujas}`, para reintentar con el mismo `op`. */
      intento_anterior: null,
      /** Aviso de éxito del último envío ('' si no hay). */
      aviso: '',
      /** Error del último envío hecho desde el compositor. */
      error_de_envio_del_composer: '',
      /** Error del último envío hecho desde la sugerencia. */
      error_de_envio_de_sugerencia: '',
      /** Error de pedir o descartar la sugerencia. */
      error_de_la_sugerencia: '',
      /** Error de cancelar, reenviar o reprogramar un envío. */
      error_de_envio_de_tarjeta: '',
      /** Bloque `invitacion` de la conversación (`ultima`, `sala_cuenta`); null si la API todavía no lo manda. */
      invitacion: null,
      /** Está abierto el panel de la invitación. */
      invitando: false,
      /** Resultado del último envío de la invitación ('' si no hay). */
      aviso_de_la_invitacion: '',
      /** Temporizador del refresco periódico. */
      temporizador: null,
    }
  },
  computed: {
    /** URL de la conversación (contrato C1). */
    url() {
      return url_de_la_conversacion(this.cuestionario.id)
    },
    /** Título del panel: sólo el nombre o negocio del lead (el panel ya es la conversación de WhatsApp; así entra en 390 px junto al calendario). */
    titulo() {
      /** Contacto del listado o, si no está, el de la respuesta del servidor. */
      const contacto = this.cuestionario.contacto || this.contacto_del_servidor || {}
      /** Nombre a mostrar (vacío si no hay ninguno). */
      const nombre = contacto.nombre || contacto.negocio || ''
      return nombre || 'WhatsApp del diagnóstico'
    },
    /** Registro para los botones de marca: el del servidor (siempre al día) o, antes de que llegue, el que se abrió. */
    registro_para_marcar() {
      return this.registro_del_servidor || this.cuestionario
    },
    /** La API informa invitaciones: sin la clave no se muestra ningún botón de invitación. */
    soporta_invitacion() {
      return this.invitacion !== null
    },
    /** La franja se muestra cuando ya se sabe algo de la reunión (del listado o de la conversación). */
    muestra_la_reunion() {
      return this.soporta_invitacion || this.registro_para_marcar.reunion !== undefined
    },
    /** Todos los envíos por WhatsApp Web en orden: el primer contacto y después los manuales. */
    envios() {
      return (this.primer_contacto ? [this.primer_contacto] : []).concat(this.envios_web)
    },
    /** Envíos que no salieron porque no hacía falta (ya escrito, el lead escribió primero, duplicado): van al inicio. */
    envios_omitidos() {
      return this.envios.filter(function (envio) {
        return typeof envio.estado === 'string' && envio.estado.indexOf('omitido_') === 0
      })
    },
    /** Resto de los envíos: los que salieron o están en camino, al final del hilo. */
    envios_del_final() {
      return this.envios.filter(function (envio) {
        return !(typeof envio.estado === 'string' && envio.estado.indexOf('omitido_') === 0)
      })
    },
  },
  mounted() {
    const self = this
    // Mientras está abierta se vuelve a pedir la conversación cada 20 s (mensajes nuevos, estado de los envíos).
    this.temporizador = setInterval(function () {
      self.refrescar()
    }, REFRESCO_EN_MS)
  },
  beforeUnmount() {
    if (this.temporizador) {
      clearInterval(this.temporizador)
      this.temporizador = null
    }
  },
  methods: {
    /**
     * Refresco periódico en silencio: no se hace con la pestaña oculta ni mientras hay un envío o una sugerencia en vuelo
     * (la respuesta de ese pedido ya trae el estado nuevo y el refresco lo pisaría), ni con el panel de la invitación abierto.
     */
    refrescar() {
      if (document.hidden || this.enviando || this.sugiriendo || this.invitando || this.envio_ocupado !== null) {
        return
      }
      this.recargar_panel()
    },
    /**
     * Se marcó o se cambió «Tuvo reunión» desde el encabezado: muestra el mensaje de Meta dentro del panel y avisa al módulo
     * (que recarga la lista y los contadores).
     *
     * @param {{mensaje: (string|undefined)}} datos Lo que emitió la marca.
     */
    al_marcar(datos) {
      this.aviso_de_marca = datos && datos.mensaje ? datos.mensaje : ''
      this.$emit('marcado', datos)
    },
    /**
     * Se guardó la fecha de la reunión desde el formulario del encabezado: el formulario ya muestra su propio mensaje (y el aviso del calendario),
     * así que sólo se le avisa al módulo para que recargue la lista y se vuelve a leer la conversación (trae el registro con la fecha nueva).
     *
     * @param {{cuestionario: (Object|null)}} datos Lo que emitió el formulario.
     */
    al_guardar_la_fecha(datos) {
      this.$emit('marcado', { cuestionario: datos ? datos.cuestionario : null, mensaje: '' })
      this.recargar_panel()
    },
    /**
     * Cambió la grabación de la videollamada (se mandó el bot o cambió de estado): sólo se le avisa al módulo para que recargue la lista; el panel de la
     * grabación ya se actualiza solo.
     *
     * @param {{cuestionario: (Object|null)}} datos Lo que emitió el panel.
     */
    al_actualizar_la_grabacion(datos) {
      this.$emit('marcado', { cuestionario: datos ? datos.cuestionario : null, mensaje: '' })
    },
    /** Abre el panel de la invitación. */
    abrir_la_invitacion() {
      this.aviso_de_la_invitacion = ''
      this.invitando = true
    },
    /** Cierra el panel y devuelve el foco al botón de la franja. */
    cerrar_la_invitacion() {
      const self = this
      this.invitando = false
      this.$nextTick(function () {
        if (self.$refs.franja) {
          self.$refs.franja.enfocar_accion()
        }
      })
    },
    /**
     * Salió la invitación: cierra, lo dice en la franja, vuelve a leer la conversación y avisa al módulo.
     *
     * @param {{mensaje: string, cuestionario: (Object|null)}} datos Lo que emitió el panel.
     */
    al_enviar_la_invitacion(datos) {
      this.cerrar_la_invitacion()
      this.aviso_de_la_invitacion = datos.mensaje
      this.recargar_panel()
      this.$emit('marcado', { cuestionario: datos.cuestionario, mensaje: datos.mensaje })
    },
    /**
     * El envío falló pero pudo haber cambiado la reunión (o la sala): se refresca sin cerrar el panel.
     *
     * @param {{cuestionario: (Object|null)}} datos Lo que emitió el panel.
     */
    al_cambiar_la_reunion(datos) {
      this.recargar_panel()
      if (datos.cuestionario) {
        this.$emit('marcado', { cuestionario: datos.cuestionario, mensaje: '' })
      }
    },
    /** Le pide al panel que vuelva a leer la conversación sin vaciarla ni mostrar errores. */
    recargar_panel() {
      /** Panel montado (no existe un instante antes de montarse). */
      const panel = this.$refs.panel
      if (panel) {
        panel.recargar({ silencioso: true })
      }
    },
    /**
     * Guarda lo que trae la respuesta de la conversación además de los mensajes (el panel emite `cargado` en cada lectura).
     *
     * @param {Object} datos Cuerpo de `GET cuestionarios/{id}/conversacion`.
     */
    al_cargar(datos) {
      /** Cuerpo de la respuesta (vacío si vino algo raro). */
      const cuerpo = datos || {}
      this.ventana = cuerpo.ventana || { abierta: false, vence_at: null }
      this.primer_contacto = cuerpo.primer_contacto || null
      this.envios_web = Array.isArray(cuerpo.envios_web) ? cuerpo.envios_web : []
      this.hay_charla = Array.isArray(cuerpo.mensajes) && cuerpo.mensajes.length > 0
      this.worker = cuerpo.worker || null
      this.invitacion = cuerpo.invitacion || null
      this.contacto_del_servidor = cuerpo.cuestionario && cuerpo.cuestionario.contacto ? cuerpo.cuestionario.contacto : null
      this.registro_del_servidor = cuerpo.cuestionario && cuerpo.cuestionario.id ? cuerpo.cuestionario : null
      // Un pedido de sugerencia en vuelo manda: su respuesta es la que vale; la del refresco se toma sólo si no hay uno.
      if (!this.sugiriendo) {
        this.sugerencia = cuerpo.sugerencia || null
      }
    },
    /**
     * Motivo legible de un pedido fallido: primero el de `errores` (422 de validación) y si no el mensaje común.
     *
     * @param {Object} falla Error de axios.
     * @returns {string}
     */
    mensaje_de(falla) {
      return mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
    },
    /**
     * Código de error que manda la API en el cuerpo (`{message, code}`), o '' si no hay.
     *
     * @param {Object} falla Error de axios.
     * @returns {string}
     */
    codigo_de(falla) {
      return falla && falla.response && falla.response.data && falla.response.data.code ? falla.response.data.code : ''
    },
    /**
     * Manda burbujas de texto (de la sugerencia editada o del compositor). Un reintento del mismo texto reusa el `op`, así
     * el servidor no lo manda dos veces aunque la primera respuesta se haya perdido.
     *
     * @param {string[]} burbujas Burbujas a enviar (1 a 6).
     * @param {number|null} sugerencia_id Id de la sugerencia de la que salieron (null si las escribió Lucas).
     * @param {string} origen `composer` o `sugerencia`: dónde se muestra el error y qué se limpia si sale bien.
     */
    enviar_burbujas(burbujas, sugerencia_id, origen) {
      const self = this
      if (this.enviando) {
        return
      }
      /** `op` de este envío: el del intento anterior si es el mismo texto. */
      const op = op_para_reintento(this.intento_anterior, burbujas)
      this.intento_anterior = { op: op, burbujas: burbujas }
      /** Cuerpo del pedido (contrato C1, punto 3). */
      const cuerpo = { burbujas: burbujas, op: op }
      if (sugerencia_id) {
        cuerpo.sugerencia_id = sugerencia_id
      }
      this.enviando = true
      this.aviso = ''
      this.error_de_envio_del_composer = ''
      this.error_de_envio_de_sugerencia = ''
      api.post(this.url + '/enviar', cuerpo, { silent_error: true })
        .then(function (respuesta) {
          self.enviando = false
          self.intento_anterior = null
          // 202 = quedó en la cola de WhatsApp Web (ventana cerrada); 200 = salió por WhatsApp. Fuera de la franja
          // 08:30–21:30 el 202 trae `programado_para` futuro y el aviso dice a qué hora sale.
          self.aviso = respuesta.status === 202
            ? texto_de_encolado(respuesta.data && respuesta.data.envio, new Date())
            : 'Mensaje enviado.'
          if (origen === 'sugerencia') {
            self.sugerencia = null
          } else if (self.$refs.composer) {
            self.$refs.composer.limpiar()
          }
          self.recargar_panel()
        })
        .catch(function (falla) {
          self.enviando = false
          // Mismo `op` con otro contenido: ese intento ya no sirve, el próximo arranca de cero.
          if (self.codigo_de(falla) === 'op_con_otro_contenido') {
            self.intento_anterior = null
          }
          const mensaje = self.mensaje_de(falla)
          if (origen === 'sugerencia') {
            self.error_de_envio_de_sugerencia = mensaje
          } else {
            self.error_de_envio_del_composer = mensaje
          }
        })
    },
    /**
     * Envío de lo escrito en el compositor.
     *
     * @param {string[]} burbujas Burbujas del compositor.
     */
    enviar_desde_composer(burbujas) {
      this.enviar_burbujas(burbujas, null, 'composer')
    },
    /**
     * Envío de la sugerencia editada.
     *
     * @param {{burbujas: string[], sugerencia_id: (number|null)}} datos Burbujas editadas y id de la sugerencia.
     */
    enviar_sugerencia(datos) {
      this.enviar_burbujas(datos.burbujas, datos.sugerencia_id, 'sugerencia')
    },
    /**
     * Manda un audio grabado (sólo posible con la ventana abierta). Cada grabación lleva su propio `op`.
     *
     * @param {Blob} blob Audio ogg/opus grabado por el mixin.
     */
    enviar_audio(blob) {
      const self = this
      /** Formulario multipart del contrato C1 (punto 4). */
      const formulario = new FormData()
      formulario.append('audio', blob, 'audio.ogg')
      formulario.append('op', nuevo_op())
      this.enviando = true
      this.aviso = ''
      this.error_de_envio_del_composer = ''
      api.post(this.url + '/audio', formulario, { headers: { 'Content-Type': 'multipart/form-data' }, silent_error: true })
        .then(function () {
          self.enviando = false
          self.aviso = 'Audio enviado.'
          self.recargar_panel()
        })
        .catch(function (falla) {
          self.enviando = false
          self.error_de_envio_del_composer = self.mensaje_de(falla)
        })
    },
    /**
     * Pide una respuesta sugerida. Si ya hay una lista, la nueva la reemplaza («Otra sugerencia»). La IA puede tardar
     * hasta un minuto, por eso se muestra «Armando la respuesta sugerida…».
     */
    sugerir() {
      const self = this
      if (this.sugiriendo || this.enviando) {
        return
      }
      this.sugiriendo = true
      this.error_de_la_sugerencia = ''
      this.aviso = ''
      api.post(this.url + '/sugerencia', { reemplazar: !!(this.sugerencia && this.sugerencia.estado === 'lista') }, { silent_error: true })
        .then(function (respuesta) {
          self.sugiriendo = false
          self.sugerencia = (respuesta.data && respuesta.data.sugerencia) || null
        })
        .catch(function (falla) {
          self.sugiriendo = false
          self.error_de_la_sugerencia = self.mensaje_de(falla)
          // Si ya se estaba generando otra (409), el refresco la trae cuando termine.
          if (self.codigo_de(falla) === 'sugerencia_en_curso') {
            self.recargar_panel()
          }
        })
    },
    /** Descarta la sugerencia lista (queda registrada como descartada y el cuadro desaparece). */
    descartar_sugerencia() {
      const self = this
      if (!this.sugerencia || this.enviando) {
        return
      }
      /** Sugerencia que se descarta (por si el refresco cambia `this.sugerencia` mientras viaja el pedido). */
      const descartada = this.sugerencia
      this.error_de_la_sugerencia = ''
      api.post(this.url + '/sugerencia/' + descartada.id + '/descartar', {}, { silent_error: true })
        .then(function () {
          if (self.sugerencia && self.sugerencia.id === descartada.id) {
            self.sugerencia = null
          }
        })
        .catch(function (falla) {
          self.error_de_la_sugerencia = self.mensaje_de(falla)
          // 409 no vigente: ya no estaba lista; se vuelve a leer para mostrar el estado real.
          self.recargar_panel()
        })
    },
    /**
     * Cancela o vuelve a programar un envío por WhatsApp Web.
     *
     * @param {Object} envio Objeto `Envio` de la tarjeta.
     * @param {string} accion `cancelar` o `reprogramar`.
     */
    cambiar_envio(envio, accion) {
      const self = this
      if (this.envio_ocupado !== null) {
        return
      }
      this.envio_ocupado = envio.id
      this.error_de_envio_de_tarjeta = ''
      api.post('/cuestionarios/' + this.cuestionario.id + '/envios-web/' + envio.id + '/' + accion, {}, { silent_error: true })
        .then(function () {
          self.envio_ocupado = null
          self.recargar_panel()
        })
        .catch(function (falla) {
          self.envio_ocupado = null
          self.error_de_envio_de_tarjeta = self.mensaje_de(falla)
          self.recargar_panel()
        })
    },
    /**
     * «Enviar estos mensajes»: manda por WhatsApp Web lo de una tarjeta que no salió. Es un envío real, así que antes se
     * confirma cuando puede duplicar o contradecir algo (ver `texto_de_confirmacion_de_reenvio`). Usa la misma ruta que
     * «Volver a programar» con `forzar: true`; con `envio_ocupado` un segundo click no hace otro pedido.
     *
     * @param {Object} envio Objeto `Envio` de la tarjeta.
     */
    reenviar_envio(envio) {
      const self = this
      if (this.envio_ocupado !== null) {
        return
      }
      /** Pregunta que corresponde al estado ('' = no hace falta confirmar). */
      const pregunta = texto_de_confirmacion_de_reenvio(envio, this.hay_charla)
      if (pregunta !== '' && !window.confirm(pregunta)) {
        return
      }
      this.envio_ocupado = envio.id
      this.aviso = ''
      this.error_de_envio_de_tarjeta = ''
      api.post('/cuestionarios/' + this.cuestionario.id + '/envios-web/' + envio.id + '/reprogramar', { forzar: true }, { silent_error: true })
        .then(function (respuesta) {
          self.envio_ocupado = null
          // Sale ya, salvo fuera de la franja 08:30–21:30: el aviso dice a qué hora según lo que contestó el servidor.
          self.aviso = texto_de_encolado(respuesta.data && respuesta.data.envio, new Date())
          self.recargar_panel()
        })
        .catch(function (falla) {
          self.envio_ocupado = null
          self.error_de_envio_de_tarjeta = self.mensaje_de(falla)
          self.recargar_panel()
        })
    },
  },
}
</script>

<style scoped>
/* Pie del panel: lo que está debajo de los mensajes (avisos, sugerencia y compositor). Si crece, se desplaza solo. */
.conv-diag__pie {
  flex: 0 0 auto;
  max-height: 65vh;
  max-height: 65dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-bg-primary, #fff);
}
/* Botón del header: no se encoge y es sólo el ícono en todos los anchos (el texto queda como visually-hidden, más title y aria-label) para dejarle lugar al título y a la marca. */
.conv-diag__pedir {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  white-space: nowrap;
}
/* Formulario de la fecha de la reunión: una tarjeta suave arriba del hilo. */
.conv-diag__fecha {
  margin: 0 0 0.5rem;
  padding: 0.75rem;
  background: var(--bs-tertiary-bg, #f8f9fa);
  border-radius: 0.5rem;
}
/* Aviso de Meta: queda pegado arriba del hilo mientras se desplaza. */
.conv-diag__aviso-marca {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0 0 0.5rem;
}
.conv-diag__aviso,
.conv-diag__error {
  margin: 0;
  padding: 0.4rem 0.75rem;
  font-size: 0.82rem;
}
.conv-diag__aviso {
  color: #0a6b3d;
  background: #e6f4ea;
}
.conv-diag__error {
  color: #b02a37;
  background: #fdecea;
}
</style>
