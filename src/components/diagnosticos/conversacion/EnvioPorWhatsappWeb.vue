<template>
  <div class="conv-envio" :class="'conv-envio--' + tono">
    <div class="conv-envio__cabecera">
      <strong class="conv-envio__estado">{{ etiqueta }}</strong>
      <span class="conv-envio__origen">{{ origen_texto }}</span>
    </div>
    <p v-if="horario" class="conv-envio__horario">{{ horario }}</p>

    <!-- Las burbujas tal como van a salir (o como salieron), una por mensaje. -->
    <ul class="conv-envio__burbujas">
      <li v-for="(burbuja, indice) in burbujas" :key="indice" class="conv-envio__burbuja">{{ burbuja }}</li>
    </ul>

    <p v-if="avance_texto" class="conv-envio__detalle">{{ avance_texto }}</p>
    <p v-if="envio.detalle" class="conv-envio__detalle">{{ envio.detalle }}</p>

    <div v-if="puede_cancelar || puede_reenviar || puede_reprogramar || puede_copiar" class="conv-envio__acciones">
      <button v-if="puede_cancelar" type="button" class="btn btn-outline-danger btn-sm conv-envio__accion" :disabled="ocupado" @click="$emit('cancelar', envio)">
        Cancelar
      </button>
      <button v-if="puede_reenviar" type="button" class="btn btn-primary btn-sm conv-envio__accion" :disabled="ocupado" @click="$emit('reenviar', envio)">
        Enviar estos mensajes
      </button>
      <button v-if="puede_reprogramar" type="button" class="btn btn-outline-primary btn-sm conv-envio__accion" :disabled="ocupado" @click="$emit('reprogramar', envio)">
        Volver a programar
      </button>
      <button v-if="puede_copiar" type="button" class="btn btn-outline-secondary btn-sm conv-envio__accion" @click="copiar">
        {{ copiado ? 'Copiado' : 'Copiar texto' }}
      </button>
    </div>
  </div>
</template>

<script>
import { etiqueta_del_envio, puede_reenviar, texto_para_copiar } from '@/utils/conversacion_diagnostico'
import { formatear_fecha_argentina } from '@/utils/fecha_argentina'
import { copy_text_to_clipboard } from '@/utils/version_notification_clipboard'

/**
 * Tarjeta de un envío por WhatsApp Web dentro del hilo de la conversación: el primer contacto, la confirmación automática
 * de la videollamada o un mensaje que Lucas mandó con la ventana de 24 h cerrada. Muestra el estado, el horario,
 * las burbujas y los botones que corresponden al estado: Cancelar (programado), Enviar estos mensajes (no salió o no
 * sabemos si salió y la API lo marca `reenviable`) y Copiar texto (vencido, incierto o fallo, para mandarlo a mano).
 * «Volver a programar» (vencido o fallo) queda sólo para la API que todavía no manda `reenviable`: los dos botones nunca
 * conviven. No pide nada: emite `cancelar`, `reenviar` y `reprogramar` y el orquestador hace el pedido.
 */
export default {
  name: 'EnvioPorWhatsappWeb',
  props: {
    /** Objeto `Envio` del contrato C1 (id, origen, estado, burbujas, programado_para, enviado_at, …). */
    envio: { type: Object, required: true },
    /** true mientras se está cancelando, reenviando o reprogramando este envío (deshabilita los botones). */
    ocupado: { type: Boolean, default: false },
  },
  emits: ['cancelar', 'reenviar', 'reprogramar'],
  data() {
    return {
      /** true unos segundos después de copiar el texto, para mostrar «Copiado». */
      copiado: false,
      /** Temporizador que apaga «Copiado». */
      temporizador_copiado: null,
    }
  },
  computed: {
    /** Estado del envío (vacío si falta). */
    estado() {
      return this.envio && this.envio.estado ? this.envio.estado : ''
    },
    /** Texto del estado, el mismo que fijan los tests de `etiqueta_del_envio`. */
    etiqueta() {
      return etiqueta_del_envio(this.envio)
    },
    /** Color de la tarjeta: ok (salió), pendiente (en camino), atencion (hay que mirarlo o mandarlo a mano) o neutro. */
    tono() {
      if (this.estado === 'enviado') {
        return 'ok'
      }
      if (this.estado === 'programado' || this.estado === 'reclamado') {
        return 'pendiente'
      }
      if (this.estado === 'vencido' || this.estado === 'incierto' || this.estado === 'fallo' || this.estado === 'no_tiene_whatsapp') {
        return 'atencion'
      }
      return 'neutro'
    },
    /** De dónde salió el envío. */
    origen_texto() {
      switch (this.envio?.origen) {
        case 'primer_contacto':
          return 'Primer contacto automático'
        case 'confirmacion_reunion':
          return 'Confirmación automática de videollamada'
        default:
          return 'Mensaje tuyo por WhatsApp Web'
      }
    },
    /** Fecha y hora más relevante: la de envío si salió y, si no, la programada. */
    horario() {
      if (!this.envio) {
        return ''
      }
      return formatear_fecha_argentina(this.envio.enviado_at) || formatear_fecha_argentina(this.envio.programado_para) || ''
    },
    /** Burbujas del envío (vacío si la API no las mandó). */
    burbujas() {
      return this.envio && Array.isArray(this.envio.burbujas) ? this.envio.burbujas : []
    },
    /** Cuántas burbujas llegaron a salir cuando no salieron todas (envío incierto o fallado a medias). */
    avance_texto() {
      /** Burbujas que el worker llegó a escribir. */
      const salieron = Number(this.envio && this.envio.burbujas_enviadas) || 0
      if (salieron > 0 && salieron < this.burbujas.length) {
        return 'Salieron ' + salieron + ' de ' + this.burbujas.length + ' mensajes.'
      }
      return ''
    },
    /** Se puede cancelar mientras está programado (la API manda `cancelable`; sin el campo se deduce del estado). */
    puede_cancelar() {
      return this.envio.cancelable === undefined ? this.estado === 'programado' : this.envio.cancelable === true
    },
    /** Se puede mandar a mano lo que no salió (la API decide cuáles con `reenviable`; sin el campo, no se ofrece). */
    puede_reenviar() {
      return puede_reenviar(this.envio)
    },
    /**
     * «Volver a programar», sólo con la API vieja (sin `reenviable`): si venció o falló (según `reprogramable` o, sin ese
     * campo, el estado). Con `reenviable` presente lo reemplaza «Enviar estos mensajes».
     */
    puede_reprogramar() {
      if (this.envio.reenviable !== undefined) {
        return false
      }
      return this.envio.reprogramable === undefined ? (this.estado === 'vencido' || this.estado === 'fallo') : this.envio.reprogramable === true
    },
    /** Se ofrece copiar el texto cuando hay que mandarlo a mano o revisar antes de reenviar. */
    puede_copiar() {
      return (this.estado === 'vencido' || this.estado === 'incierto' || this.estado === 'fallo') && this.burbujas.length > 0
    },
  },
  beforeUnmount() {
    if (this.temporizador_copiado) {
      clearTimeout(this.temporizador_copiado)
    }
  },
  methods: {
    /** Copia las burbujas (separadas por una línea en blanco) al portapapeles y muestra «Copiado» un momento. */
    copiar() {
      const self = this
      copy_text_to_clipboard(texto_para_copiar(this.envio))
        .then(function () {
          self.copiado = true
          self.temporizador_copiado = setTimeout(function () {
            self.copiado = false
          }, 2000)
        })
        .catch(function () {
          self.copiado = false
        })
    },
  },
}
</script>

<style scoped>
/* Tarjeta centrada en el hilo, distinta de las burbujas de WhatsApp. */
.conv-envio {
  margin: 0.6rem 0;
  padding: 0.6rem 0.75rem;
  font-size: 0.85rem;
  background: #fff;
  border: 1px solid var(--color-border-secondary, #dee2e6);
  border-left-width: 4px;
  border-radius: 8px;
}
.conv-envio--ok {
  border-left-color: #198754;
}
.conv-envio--pendiente {
  border-left-color: #0d6efd;
}
.conv-envio--atencion {
  border-left-color: #b7791f;
  background: #fffaf0;
}
.conv-envio--neutro {
  border-left-color: #6c757d;
}
.conv-envio__cabecera {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
}
.conv-envio__origen,
.conv-envio__horario,
.conv-envio__detalle {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6c757d);
}
.conv-envio__burbujas {
  margin: 0.4rem 0;
  padding: 0;
  list-style: none;
}
.conv-envio__burbuja {
  margin-bottom: 0.25rem;
  padding: 0.3rem 0.5rem;
  background: #f1f3f5;
  border-radius: 6px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.conv-envio__acciones {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.5rem;
}
/* Botones de 44 px de alto en teléfono para que se toquen con el dedo. */
@media (max-width: 767.98px) {
  .conv-envio__accion {
    min-height: 44px;
  }
}
</style>
